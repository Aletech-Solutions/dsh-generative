#!/usr/bin/env node
/**
 * test-audio-tools - music, sound effects, speech and transcription.
 *
 * Every node id a tool writes to must exist in its graph; an empty lyrics box means an
 * instrumental; a transcription comes back as text, not as a missing file; finished
 * audio is levelled without passing -1 dBFS; Enhance splits the
 * Music 3 reply into its caption and its lyrics.
 *
 * usage: node tests/test-audio-tools.mjs   (exit 0 all legs green, 1 named failure)
 */
import { spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const SCRATCH = join(HERE, '.scratch', `audio-${process.pid}`)
const STATE = join(SCRATCH, 'state')
process.env.GENERATIVE_STATE_DIR = STATE
process.env.COMFY_URL = 'http://comfy.test'
process.env.GENERATIVE_LLM_URL = 'http://127.0.0.1:9/v1'
mkdirSync(join(STATE, 'uploads'), { recursive: true })

let failures = 0
const want = (cond, msg) => { if (cond) return; failures += 1; console.log(`MISMATCH ${msg}`) }
const load = (rel) => {
  const [skill, , file] = rel.split('/')
  return JSON.parse(readFileSync(join(HERE, '..', 'workflows', skill, file), 'utf8'))
}

const { toolById } = await import('../lib/tools.js')
const { gainFor, parseLoudness, levelAudio } = await import('../lib/audio.js')
const { enhanceRequest, finishEnhance } = await import('../lib/prompting.js')

/** The graph with the plan's writes applied, after checking that each one lands. */
const graphOf = (id, input) => {
  const plan = toolById(id).build({ prompt: 'x', params: { seed: 7, ...input.params }, refs: input.refs ?? [], ...(input.prompt ? { prompt: input.prompt } : {}) })
  const graph = load(plan.workflow)
  for (const [node, key, value] of [...plan.set, ...plan.images]) {
    want(graph[node] !== undefined && Object.hasOwn(graph[node].inputs, key), `${id}: ${plan.workflow} has ${node}.${key}`)
    if (graph[node]) graph[node].inputs[key] = value
  }
  return graph
}

// Music.
{
  const song = graphOf('minimax-music3', { prompt: 'bossa nova', params: { lyrics: '[Verse]\nOi', duration: 90 } })
  want(song['5'].inputs.caption === 'bossa nova' && song['5'].inputs.lyrics === '[Verse]\nOi' && song['5'].inputs.max_duration === 90, 'music 3: caption, lyrics and length land on the song node')
  want(song['7'].inputs.seconds[0] === '5' && song['7'].inputs.seconds[1] === 1, 'music 3: the latent takes the length the model chose')
  const instrumental = graphOf('minimax-music3', { prompt: 'epic score', params: {} })
  want(instrumental['5'].inputs.lyrics === '[Instrumental]' && /No vocals/.test(instrumental['5'].inputs.caption), 'music 3: no lyrics means an instrumental, said in both inputs')
  want(graphOf('ace-step', { params: { model: 'xl' } })['1'].inputs.unet_name === 'acestep_v1.5_xl_turbo_bf16.safetensors', 'ace-step: XL loads the XL model')
  want(Object.values(graphOf('ace-step', { params: { model: 'aio' } })).some((n) => n.class_type === 'CheckpointLoaderSimple'), 'ace-step: Standard loads the all-in-one checkpoint')
}

// Sound effects, a designed voice, a transcription.
{
  const sfx = graphOf('stable-audio', { prompt: 'door slam.', params: { duration: 3 } })
  want(sfx['3'].inputs.text === 'door slam. Length: 3 seconds' && sfx['5'].inputs.seconds === 3, `stable audio: the prompt ends with the length (got ${sfx['3'].inputs.text})`)
  const voice = graphOf('voice-design', { prompt: 'Oi.', params: { voice: 'an old sailor', language: 'Portuguese' } })
  want(voice['3'].inputs.text === 'Oi.' && voice['3'].inputs.instruct === 'an old sailor' && voice['3'].inputs.language === 'Portuguese', 'voice design: script, description and language land')
  want(graphOf('voice-design', { params: { voice: ' ' } })['3'].inputs.instruct.length > 10, 'voice design: an empty description gets a neutral voice')
  want(graphOf('transcribe', { refs: ['a.wav'], params: { language: 'Auto' } })['3'].inputs.language === 'auto', 'transcribe: Auto is written the way the node spells it')
}

// Loudness: one gain, held under the peak ceiling.
{
  want(gainFor({ loudness: -21.1, peak: -10 }, { target: -16 }) === 5.1, 'level: a quiet file rises to the target')
  want(gainFor({ loudness: -25, peak: -4 }, { target: -16 }) === 3, 'level: the peak ceiling wins over the target')
  want(gainFor({ loudness: -23, peak: -4.5 }, { target: -16, squeeze: 5 }) === 7, 'level: speech may squeeze its peaks to reach the target')
  want(gainFor({ loudness: -30, peak: -4 }, { target: -16, squeeze: 5 }) === 8, 'level: but only by the given amount')
  want(gainFor({ loudness: -9, peak: 0 }, { target: -14 }) === -5, 'level: a loud file comes down')
  want(gainFor({ loudness: -16.4, peak: -5 }, { target: -16 }) === 0, 'level: close enough is left alone')
  want(gainFor({ loudness: -70, peak: -70 }, { target: -16 }) === 0 && gainFor(parseLoudness('garbage'), { target: -16 }) === 0, 'level: silence and unreadable files are left alone')
  if (spawnSync('ffmpeg', ['-version']).status === 0) {
    const file = join(SCRATCH, 'tone.wav')
    spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=3', '-af', 'volume=-20dB', file])
    const measure = () => parseLoudness(spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' }).stderr).loudness
    const before = measure()
    const gain = await levelAudio(file, { target: -16, squeeze: 5 })
    want(before < -30 && Math.abs(measure() - -16) < 0.6, `level: a real file lands on the target (from ${before} by ${gain} to ${measure()})`)
    const text = join(SCRATCH, 'notes.wav')
    writeFileSync(text, 'not audio')
    want(await levelAudio(text, { target: -16 }) === 0 && readFileSync(text, 'utf8') === 'not audio', 'level: a file ffmpeg cannot read stays as it was')
  } else console.log('note: ffmpeg is not installed, the levelling of a real file was not tested')
}

// Enhance.
{
  const tool = toolById('minimax-music3')
  const input = { prompt: 'uma bossa sobre o mar', params: { duration: 90 }, refs: [] }
  const req = enhanceRequest(tool, input)
  want(/CAPTION:/.test(req.system) && /90 seconds/.test(req.user), 'enhance music 3: asks for the caption shape and gives the length')
  const done = finishEnhance(tool, input, req.info, 'CAPTION:\nGlobal Metadata: bossa.\nVocal Details: soft.\nArrangement: guitar.\nLYRICS:\n[Verse]\nO mar')
  want(done.prompt === 'Global Metadata: bossa.\nVocal Details: soft.\nArrangement: guitar.' && done.params?.lyrics === '[Verse]\nO mar', `enhance music 3: caption and lyrics are split (got ${JSON.stringify(done)})`)
  const only = finishEnhance(tool, input, req.info, 'CAPTION:\nGlobal Metadata: bossa.\nArrangement: guitar.')
  want(only.prompt === 'Global Metadata: bossa.\nArrangement: guitar.' && only.params === undefined, 'enhance music 3: a caption alone keeps all its lines')
  for (const id of ['kokoro', 'voice-clone', 'voice-design', 'drama3']) {
    const speech = enhanceRequest(toolById(id), { prompt: 'Custa R$ 25 às 14h, não é?', params: {}, refs: [] })
    want(/numbers, dates/.test(speech.system) && !/write the prompt in English/.test(speech.user), `enhance ${id}: spells numbers out and keeps the language`)
  }
}

// A transcription through the host half: text in, no file, and silence is an error with a reason.
{
  let said = 'Olá, mundo.'
  globalThis.fetch = async (url) => {
    const path = new URL(String(url)).pathname
    let body = {}
    if (path === '/prompt') body = { prompt_id: `p-${said}`, number: 0, node_errors: {} }
    else if (path === '/queue') body = { queue_running: [], queue_pending: [] }
    else if (path.startsWith('/history')) body = { [`p-${said}`]: { status: { completed: true, status_str: 'success' }, outputs: { 4: { text: [said] } } } }
    else if (path === '/upload/image') body = { name: 'a.wav', subfolder: '' }
    return { ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) }
  }
  const ctx = { effect(fn) { fn() }, get() { return undefined }, webServer: { register(route) { ctx.route = route; return () => {} } } }
  const plugin = await import('../lib/index.js')
  plugin.apply(ctx)
  const request = async (url, json) => {
    const req = { method: json === undefined ? 'GET' : 'POST', url, headers: { host: '127.0.0.1:3080', 'content-type': 'application/json' } }
    if (json !== undefined) req[Symbol.asyncIterator] = async function * () { yield Buffer.from(JSON.stringify(json)) }
    const res = { writeHead(status) { this.status = status }, end(body) { this.body = body } }
    await ctx.route.handler(req, res)
    return JSON.parse(res.body)
  }
  const sample = join(STATE, 'uploads', 'a.wav')
  writeFileSync(sample, 'fake')
  const transcribe = async () => {
    const started = await request('/generative/api/run', { tool: 'transcribe', params: {}, refs: [sample] })
    const id = started.jobs?.[0]?.id
    want(id !== undefined, `transcribe: the job starts (got ${JSON.stringify(started)})`)
    for (let i = 0; i < 40; i++) {
      const { jobs = [] } = await request('/generative/api/jobs')
      const job = jobs.find((j) => j.id === id)
      if (job && ['done', 'error'].includes(job.status)) return job
      await new Promise((r) => setTimeout(r, 250))
    }
    return {}
  }
  const job = await transcribe()
  want(job.status === 'done' && job.text === 'Olá, mundo.' && job.outputs.length === 0, `transcribe: the words come back as text (got ${job.status} ${job.text ?? job.error})`)
  said = ''
  const silent = await transcribe()
  want(silent.status === 'error' && silent.error === 'No speech found', `transcribe: silence says so (got ${silent.status} ${silent.error})`)
}

rmSync(SCRATCH, { recursive: true, force: true })
if (failures > 0) {
  console.log(`FAILED ${failures}`)
  process.exit(1)
}
console.log('OK')
process.exit(0)
