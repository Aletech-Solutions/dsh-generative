#!/usr/bin/env node
/**
 * test-missing-models - a tool whose model files ComfyUI lacks says so.
 *
 * FLUX.2 [dev] and Ideogram 4 declare the files they need (`models` in
 * tools.js). The host checks them against ComfyUI's /models lists, so:
 *
 *   - the status answer names what each tool is missing (the page shows it);
 *   - the model guide an LLM builds boards from leaves those tools out;
 *   - a run is refused with the file names before any job exists;
 *   - while ComfyUI is unreachable nothing counts as missing (unknown is not
 *     missing, so an outage never hides a tool);
 *   - with a skills folder that has no flux2 skill, FLUX.2 still runs from
 *     the workflow bundled with the plugin.
 *
 * usage: node tests/test-missing-models.mjs   (exit 0 all legs green, 1 named failure)
 */
import { spawnSync } from 'node:child_process'
import { mkdirSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const SCRATCH = join(HERE, '.scratch', `missing-${process.pid}`)
const SKILLS = join(SCRATCH, 'skills') // an empty skills folder
process.env.GENERATIVE_STATE_DIR = join(SCRATCH, 'state')
process.env.GENERATIVE_SKILLS_DIR = SKILLS
process.env.COMFY_URL = 'http://comfy.test'
process.env.GENERATIVE_LLM_URL = 'http://127.0.0.1:9/v1'
mkdirSync(SKILLS, { recursive: true })

let failures = 0
const want = (cond, msg) => { if (cond) return; failures += 1; console.log(`MISMATCH ${msg}`) }

// A fake ComfyUI that has everything the declared tools need and only part of Ideogram 4.
const LISTS = {
  diffusion_models: ['flux2_dev_fp8mixed.safetensors', 'ideogram4_int8_convrot.safetensors', 'sub/ideogram4_unconditional_int8_convrot.safetensors', 'minimax_music3_dit_fp16.safetensors'],
  text_encoders: ['mistral_3_small_flux2_fp8.safetensors', 'minimax_music3_text_encoder_pruned_int8_convrot.safetensors', 't5gemma_b_b_ul2.safetensors'],
  vae: ['flux2-vae.safetensors', 'minimax_music3_dav.safetensors', 'texture_fix_vae_for_qwen_image_1_and_krea_2_bf16.safetensors', 'texture_fix_vae_for_qwen_image_2.1_bf16.safetensors'],
  loras: ['qwen-image-2.1-outpaint-v2.safetensors'],
  checkpoints: ['stable_audio_3_medium_base.safetensors'],
}
const posted = []
globalThis.fetch = async (url, init = {}) => {
  const path = new URL(String(url)).pathname
  let body = {}
  if (path.startsWith('/models/')) body = LISTS[decodeURIComponent(path.slice(8))] ?? []
  else if (path === '/queue') body = { queue_running: [], queue_pending: [] }
  else if (path === '/system_stats') body = { devices: [{ name: 'cuda:0 Test GPU', vram_total: 1, vram_free: 1 }] }
  else if (path === '/prompt') {
    posted.push(JSON.parse(init.body).prompt)
    body = { prompt_id: `p${posted.length}`, number: 0, node_errors: {} }
  }
  return { ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) }
}

const ctx = { effect(fn) { fn() }, get() { return undefined }, webServer: { register(route) { ctx.route = route; return () => {} } } }
const plugin = await import('../lib/index.js')
plugin.apply(ctx)
async function request(url, json) {
  const req = { method: json === undefined ? 'GET' : 'POST', url, headers: { host: '127.0.0.1:3080' } }
  if (json !== undefined) {
    req.headers['content-type'] = 'application/json'
    req[Symbol.asyncIterator] = async function * () { yield Buffer.from(JSON.stringify(json)) }
  }
  const res = { writeHead(status) { this.status = status }, end(body) { this.body = body } }
  await ctx.route.handler(req, res)
  let parsed = null
  try { parsed = JSON.parse(res.body) } catch { parsed = null }
  return { status: res.status, body: parsed }
}

// The status names what is missing, with folders, and only for the tool that lacks it.
const status = await request('/generative/api/status')
const missing = status.body?.missing ?? {}
want(status.status === 200 && status.body?.online === true, `status answers online (got ${status.status} ${JSON.stringify(status.body)})`)
want(missing.flux2 === undefined, `FLUX.2 has every file and is not reported (got ${JSON.stringify(missing.flux2)})`)
want(JSON.stringify(missing.ideogram4) === JSON.stringify([
  'diffusion_models/ideogram4_unconditional_int8_convrot.safetensors',
  'text_encoders/qwen3vl_8b_fp8_scaled.safetensors',
  'loras/ideogram4_gray_screen_bypass.safetensors',
]), `Ideogram 4 lists exactly its missing files; a file in a subfolder is not the file the workflow loads (got ${JSON.stringify(missing.ideogram4)})`)
want(Object.keys(missing).every((id) => id === 'ideogram4'), `no tool without a declaration is reported (got ${Object.keys(missing).join(', ')})`)

// The model guide an LLM reads leaves the tool out; the others stay.
const guide = await request('/generative/api/models')
const ids = (guide.body?.models ?? []).map((m) => m.id)
want(!ids.includes('ideogram4') && ids.includes('flux2') && ids.includes('krea2'), `the LLM's model guide hides only what cannot run (got ${ids.join(', ')})`)

// A run is refused by name, before any job or graph exists.
const jobsBefore = (await request('/generative/api/jobs')).body.jobs.length
const refused = await request('/generative/api/run', { tool: 'ideogram4', prompt: 'a poster', params: {} })
want(refused.status === 400 && /Ideogram 4 needs these files/.test(refused.body?.error) && refused.body.error.includes('qwen3vl_8b_fp8_scaled.safetensors'),
  `a run of a tool with missing files is refused with their names (got ${refused.status} ${refused.body?.error})`)
want((await request('/generative/api/jobs')).body.jobs.length === jobsBefore && posted.length === 0, 'nothing was queued for the refused run')

// FLUX.2 runs from the bundled workflow although the skills folder has no flux2 skill.
const ok = await request('/generative/api/run', { tool: 'flux2', prompt: 'a red fox in snow', params: { aspect: '1:1', mode: 'quality', seed: 5 } })
await new Promise((r) => setTimeout(r, 50))
want(ok.status === 200 && ok.body?.jobs?.[0]?.status !== 'error', `FLUX.2 is accepted (got ${ok.status} ${ok.body?.error ?? ok.body?.jobs?.[0]?.error ?? ''})`)
want(posted.length === 1 && Object.values(posted[0]).some((n) => n.class_type === 'Flux2Scheduler') && posted[0]['9']?.inputs?.noise_seed === 5,
  `the bundled FLUX.2 graph was posted with the seed (posted ${posted.length})`)

rmSync(SCRATCH, { recursive: true, force: true })

// ComfyUI unreachable: nothing is reported missing and nothing is hidden (a child
// process, because the check is cached for a minute).
{
  const child = `
process.env.GENERATIVE_STATE_DIR = ${JSON.stringify(join(SCRATCH, 'state2'))}
process.env.COMFY_URL = 'http://127.0.0.1:9'
process.env.GENERATIVE_LLM_URL = 'http://127.0.0.1:9/v1'
const plugin = await import(${JSON.stringify(join(HERE, '..', 'lib', 'index.js'))})
let dispose = () => {}
const ctx = { effect(fn) { dispose = fn() || dispose }, get() { return undefined }, webServer: { register(route) { ctx.route = route; return () => {} } } }
plugin.apply(ctx)
const req = { method: 'GET', url: '/generative/api/models', headers: { host: '127.0.0.1:3080' } }
const res = { writeHead(status) { this.status = status }, end(body) { this.body = body } }
await ctx.route.handler(req, res)
dispose()
process.stdout.write(JSON.stringify({ ids: JSON.parse(res.body).models.map((m) => m.id) }) + '\\n', () => process.exit(0))
`
  const run = spawnSync(process.execPath, ['--input-type=module', '-e', child], { encoding: 'utf8', timeout: 30000 })
  let report = null
  try { report = JSON.parse((run.stdout || '').trim().split('\n').at(-1)) } catch { report = null }
  want(report !== null, `the child process reported (stderr: ${(run.stderr || '').slice(0, 200)})`)
  want(report?.ids?.includes('ideogram4') && report?.ids?.includes('flux2'), `with ComfyUI down no tool is hidden (got ${JSON.stringify(report?.ids)})`)
}

rmSync(SCRATCH, { recursive: true, force: true })
console.log(failures === 0 ? 'OK' : `MISMATCH ${failures} failure(s)`)
process.exit(failures === 0 ? 0 : 1)
