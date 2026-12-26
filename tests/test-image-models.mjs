#!/usr/bin/env node
/**
 * test-image-models - the two text-to-image tools that run on local weights.
 *
 * FLUX.2 [dev] has two passes: the Turbo LoRA on a short 8-step schedule, and the
 * full 20-step dev pass with no LoRA. Ideogram 4 runs two UNETs (a conditional one
 * for the prompt and an unconditional one for CFG), its own scheduler and a
 * text-encoder type of its own. A wrong node id here writes a prompt into a node
 * that has no such input and ComfyUI rejects the whole graph.
 *
 * Adapted from wizardeur/dsh-generative (MIT), which added these two tools.
 *
 * usage: node tests/test-image-models.mjs   (exit 0 all legs green, 1 named failure)
 */
import { mkdirSync, readFileSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const SCRATCH = join(HERE, '.scratch', `image-models-${process.pid}`)
process.env.GENERATIVE_STATE_DIR = SCRATCH
process.env.COMFY_URL = 'http://127.0.0.1:9'
process.env.GENERATIVE_LLM_URL = 'http://127.0.0.1:9/v1'
mkdirSync(SCRATCH, { recursive: true })

let failures = 0
const want = (cond, msg) => { if (cond) return; failures += 1; console.log(`MISMATCH ${msg}`) }

/** A fresh copy of a bundled workflow, the way the host half loads it. */
const load = (rel) => {
  const [skill, , file] = rel.split('/')
  return JSON.parse(readFileSync(join(HERE, '..', 'workflows', skill, file), 'utf8'))
}

const { toolById, ideogramCaption } = await import('../lib/tools.js')
const input = (params) => ({ prompt: 'a red fox in snow', params: { aspect: '16:9', style: 'none', ...params }, refs: [] })

/** The graph as the host half submits it: the bundled file with the plan's writes applied. */
const applied = (plan) => {
  const graph = load(plan.workflow)
  for (const [id, key, value] of plan.set) {
    if (graph[id] === undefined) continue
    graph[id].inputs[key] = value
  }
  return graph
}

// Every node id and input a tool sets must exist in the graph it names.
const writesResolve = (label, plan) => {
  const graph = load(plan.workflow)
  for (const [id, key] of plan.set) {
    want(graph[id] !== undefined, `${label}: node ${id} exists in ${plan.workflow}`)
    if (graph[id] === undefined) continue
    want(Object.hasOwn(graph[id].inputs, key), `${label}: node ${id} (${graph[id].class_type}) has input '${key}'`)
  }
}

// FLUX.2: turbo picks the LoRA graph, quality picks the plain one; size and seed land on the loaders of that graph.
{
  const tool = toolById('flux2')
  const turbo = tool.build(input({ mode: 'turbo', seed: 7 }))
  const quality = tool.build(input({ mode: 'quality', seed: 7 }))
  want(turbo.workflow === 'flux2/workflows/t2i_turbo.api.json', `flux2 turbo -> turbo graph (got ${turbo.workflow})`)
  want(quality.workflow === 'flux2/workflows/t2i_quality.api.json', `flux2 quality -> quality graph (got ${quality.workflow})`)
  want(load(turbo.workflow)['2'].class_type === 'LoraLoaderModelOnly', 'flux2 turbo graph carries the Turbo LoRA node')
  want(!Object.values(load(quality.workflow)).some((n) => n.class_type === 'LoraLoaderModelOnly'), 'flux2 quality graph has no LoRA')
  const t = applied(turbo)
  const q = applied(quality)
  want(t['9'].inputs.width === 1344 && t['11'].inputs.height === 768, `flux2 turbo: 16:9 lands on the scheduler and the latent (got ${t['9'].inputs.width}x${t['11'].inputs.height})`)
  want(q['8'].inputs.width === 1344 && q['10'].inputs.height === 768, `flux2 quality: 16:9 lands on the scheduler and the latent (got ${q['8'].inputs.width}x${q['10'].inputs.height})`)
  want(t['10'].inputs.noise_seed === 7 && q['9'].inputs.noise_seed === 7, 'flux2: the typed seed lands on the noise node of either graph')
  want(t['4'].inputs.text === 'a red fox in snow' && q['4'].inputs.text === 'a red fox in snow', 'flux2: the prompt lands on the text encoder node')
  writesResolve('flux2 turbo', turbo)
  writesResolve('flux2 quality', quality)
}

// Ideogram 4: prompt, size and seed, against the two-UNET graph.
{
  const plan = toolById('ideogram4').build(input({ seed: 7 }))
  const graph = applied(plan)
  want(plan.workflow === 'ideogram4/workflows/t2i.api.json', `ideogram4 -> its graph (got ${plan.workflow})`)
  want(graph['1'].inputs.unet_name === 'ideogram4_int8_convrot.safetensors', 'ideogram4: conditional UNET is node 1')
  want(graph['2'].inputs.unet_name === 'ideogram4_unconditional_int8_convrot.safetensors', 'ideogram4: unconditional UNET is node 2')
  want(graph['8'].class_type === 'DualModelGuider' && graph['8'].inputs.model_negative?.[0] === '2', 'ideogram4: the guider takes the unconditional model for the negative pass')
  // A zeroed-out conditioning (no FluxGuidance) came out as a uniform grey frame: the positive pass
  // has to carry FluxGuidance, the way the ComfyUI template wires the model.
  want(graph['6'].class_type === 'FluxGuidance' && graph['8'].inputs.positive?.[0] === '6', 'ideogram4: the positive pass goes through FluxGuidance')
  want(graph['3'].inputs.type === 'ideogram4', 'ideogram4: the text encoder loads with type ideogram4')
  want(graph['9'].class_type === 'Ideogram4Scheduler' && graph['9'].inputs.mu === 0.0, 'ideogram4: its own scheduler with the v4 mu')
  // The conditional model goes through the grey-screen bypass LoRA at a negative strength; the
  // unconditional branch keeps the raw model (patching it is a no-op, Comfy-Org issue #14521).
  want(graph['16'].class_type === 'LoraLoaderModelOnly' && graph['16'].inputs.strength_model === -0.5, 'ideogram4: the bypass LoRA loads at -0.5')
  want(graph['8'].inputs.model?.[0] === '16' && graph['8'].inputs.model_negative?.[0] === '2', 'ideogram4: only the positive pass is patched')
  {
    // The form sends every field's default; a caller that omits aspect still gets the tool's own default.
    const field = toolById('ideogram4').fields.find((f) => f.key === 'aspect')
    want(field.default === '9:16', `ideogram4: the aspect field defaults to 9:16 (got ${field.default})`)
    const bare = toolById('ideogram4').build({ prompt: 'a red fox in snow', params: { aspect: field.default, style: 'none', seed: 7 }, refs: [] })
    const size = applied(bare)['9'].inputs
    want(size.width === 768 && size.height === 1344, `ideogram4: the default aspect renders 768x1344 (got ${size.width}x${size.height})`)
  }
  // Ideogram 4 reads a JSON caption, and the per-field kind decides whether text renders: one brief
  // spread over background + element became a full-canvas block of jumbled letters on 2 of 6 seeds
  // (measured 2026-12-14).
  const text = JSON.parse(graph['5'].inputs.text)
  want(text.high_level_description === 'a red fox in snow', 'ideogram4: the prompt lands on the text encoder node')
  for (const key of ['high_level_description', 'style_description', 'compositional_deconstruction']) {
    want(text[key] !== undefined, `ideogram4: the caption carries '${key}' (got ${Object.keys(text).join(', ')})`)
  }
  for (const key of ['aesthetics', 'lighting', 'medium']) {
    want(typeof text.style_description?.[key] === 'string' && text.style_description[key] !== '', `ideogram4: style_description.${key} is set`)
  }
  want(graph['9'].inputs.width === 1344 && graph['11'].inputs.height === 768, `ideogram4: 16:9 lands on the scheduler and the latent (got ${graph['9'].inputs.width}x${graph['11'].inputs.height})`)
  want(graph['10'].inputs.noise_seed === 7, 'ideogram4: the typed seed lands on the noise node')
  const quoted = JSON.parse(ideogramCaption('A poster for the Dolomites, "ALTO ADIGE" in bold slab type, warm cream palette'))
  const elements = quoted.compositional_deconstruction.elements
  want(elements[0]?.type === 'text' && elements[0].text === 'ALTO ADIGE', 'ideogram4: quoted words become the text element')
  want(!quoted.compositional_deconstruction.background.includes('ALTO ADIGE'), 'ideogram4: the text element is not repeated in the scene description')
  want(elements.length === 2 && elements[1].type === 'obj', 'ideogram4: the brief is one scene object, not a copy of the prompt in the background')
  const caps = JSON.parse(ideogramCaption('A vintage travel poster for the Dolomites, the words ALTO ADIGE across the top')).compositional_deconstruction.elements
  want(caps[0]?.type === 'text' && caps[0].text === 'ALTO ADIGE', 'ideogram4: unquoted caps become the headline when the prompt asks for words')
  const noCaps = JSON.parse(ideogramCaption('A poster in the style of NEW YORK street photography')).compositional_deconstruction.elements
  want(noCaps.every((e) => e.type !== 'text'), 'ideogram4: caps that are not asked for are not typeset')
  want(JSON.parse(ideogramCaption('a photo of a fox', 'photorealistic')).style_description.medium === 'photograph', 'ideogram4: a photo prompt asks for the photograph medium')
  writesResolve('ideogram4', plan)
}

// Each tool declares the files it needs, so the page can tell a missing model apart from a bug.
for (const id of ['flux2', 'ideogram4']) {
  const tool = toolById(id)
  const declared = Object.values(tool.models ?? {}).flat()
  for (const rel of tool.id === 'flux2' ? ['flux2/workflows/t2i_turbo.api.json', 'flux2/workflows/t2i_quality.api.json'] : ['ideogram4/workflows/t2i.api.json']) {
    const graph = load(rel)
    const named = Object.values(graph).flatMap((n) => ['unet_name', 'clip_name', 'vae_name', 'lora_name'].map((k) => n.inputs?.[k]).filter(Boolean))
    const optional = new Set(['Flux_2-Turbo-LoRA_comfyui.safetensors']) // the Turbo pass only; ComfyUI names it if missing
    want(named.every((file) => declared.includes(file) || optional.has(file)), `${id}: every file ${rel} loads is declared (missing ${named.filter((f) => !declared.includes(f) && !optional.has(f)).join(', ') || 'none'})`)
  }
}

// Qwen-Image LoRAs: one or two pictures go through the LoRA graph, with the frame kept (resolution 0).
{
  const tool = toolById('qwen-image')
  const plan = (lora, refs) => tool.build({ ...input({ lora, seed: 7 }), refs })
  const outfit = plan('outfit', ['me.png', 'coat.png'])
  want(outfit.workflow === 'qwen-image/workflows/edit2_lora.api.json', `qwen outfit with two pictures -> the two-picture LoRA graph (got ${outfit.workflow})`)
  const g = applied(outfit)
  want(g['20'].inputs.lora_name === 'qwen-image-2.1-outfit-swap.safetensors' && g['4'].inputs.model[0] === '20', 'qwen outfit: the LoRA is loaded and sits in the model chain')
  want(g['5'].inputs.resolution === 0, 'qwen outfit: the frame of image 1 is kept')
  for (const [n, load] of [['images.image_1', '10'], ['images.image_2', '11']]) {
    const fit = g[g['5'].inputs[n]?.[0]]
    want(fit?.class_type === 'ImageScaleToTotalPixels' && fit.inputs.image[0] === load, `qwen outfit: ${n} is picture ${load}, fitted to 1 MP`)
  }
  want(load(plan('consistency', ['a.png']).workflow)['12']?.class_type === 'ImageScaleToTotalPixels', 'qwen: a LoRA edit at resolution 0 uses the graph that fits the picture to 1 MP')
  want(plan('none', ['a.png', 'b.png']).workflow === 'qwen-image/workflows/edit2.api.json', 'qwen: two pictures without a LoRA keep the plain graph')
  want(applied(plan('nextscene', ['a.png']))['5'].inputs.prompt === 'Next Scene: a red fox in snow', 'qwen next scene: the prompt starts with the trigger')
  want(applied(plan('angles', ['a.png']))['5'].inputs.prompt === '<mva> a red fox in snow', 'qwen camera angle: the trigger comes first, with no comma')
  want(/people and colors\. a red fox/.test(applied(plan('restore', ['a.png']))['5'].inputs.prompt), 'qwen restore: the trained prompt comes first')
  want(applied(plan('anything2real', ['a.png']))['5'].inputs.resolution === 768, 'qwen anything2real stays at 768')
  for (const lora of ['consistency', 'outfit', 'nextscene', 'restore', 'angles']) for (const refs of [[], ['a.png'], ['a.png', 'b.png']]) writesResolve(`qwen ${lora} with ${refs.length} picture(s)`, plan(lora, refs))
}

// Outpaint: the grey border goes only on the chosen sides, and the model sees the padded picture.
{
  const tool = toolById('outpaint')
  const pads = (sides, amount) => {
    const plan = tool.build({ prompt: '', params: { sides, amount, seed: 7 }, refs: ['a.png'] })
    writesResolve(`outpaint ${sides}`, plan)
    const { left, right, top, bottom } = applied(plan)['14'].inputs
    return [left, right, top, bottom].join()
  }
  want(pads('wide', 256) === '256,256,0,0', 'outpaint wide pads left and right')
  want(pads('tall', 128) === '0,0,128,128', 'outpaint tall pads top and bottom')
  want(pads('all', 256) === '256,256,256,256', 'outpaint all pads every side')
  const g = load('qwen-image/workflows/outpaint.api.json')
  want(g['5'].inputs['images.image_1'][0] === '14' && g['14'].inputs.feathering === 0, 'outpaint: the model sees the padded picture with a hard edge')
  const files = Object.values(g).flatMap((n) => [n.inputs.vae_name, n.inputs.lora_name]).filter(Boolean)
  want(files.every((x) => [...tool.models.vae, ...tool.models.loras].includes(x)), `outpaint declares its decoder and LoRA (loads ${files.join(', ')})`)
}

rmSync(SCRATCH, { recursive: true, force: true })
if (failures > 0) {
  console.log(`FAILED ${failures}`)
  process.exit(1)
}
console.log('OK')
