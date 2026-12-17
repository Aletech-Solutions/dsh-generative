/**
 * Canvas building from a plain graph description, for assistants (the MCP
 * server in bin/generative-mcp.js) and anything else that wants to make or
 * change a canvas without drawing it.
 *
 * A description names nodes by a `key` of its own choosing and wires them by
 * those keys (or by the ids of nodes already on the canvas):
 *
 *   nodes:  [{ key, type: prompt|ref|model|llm|note, model?, text?, prompt?, settings?, file?, kind?, color? }]
 *   edges:  [{ from, to, input? }]          input = port id (text, ref0, lyrics) or its label ("End frame")
 *   update: [{ node, text?, prompt?, model?, settings?, file?, kind? }]
 *   remove: [node, ...]    disconnect: [{ from?, to, input? }]
 *
 * Everything is checked against the tool catalog: unknown models and
 * settings, wires between kinds that do not fit, loops and missing required
 * inputs come back as warnings instead of a broken board. New nodes without a
 * position are laid out left to right by dependency depth.
 */
import { randomUUID } from 'node:crypto'
import { canFeed, CATEGORIES, inputPortsOf, LLM_PRESETS, TOOLS, toolById } from './tools.js'

export const NODE_W = { prompt: 280, ref: 240, gen: 300, llm: 300, note: 220 }
export const NODE_H = { prompt: 190, ref: 230, gen: 380, llm: 330, note: 150 }
const COL = 390
const GAP = 36
const KINDS = ['image', 'video', 'audio']

const nodeId = () => `n${randomUUID().replace(/-/g, '').slice(0, 12)}`
const edgeId = () => `e${randomUUID().replace(/-/g, '').slice(0, 12)}`

/** A tool by id or label, case-insensitive ("krea2", "Krea 2 Turbo"). */
export function resolveTool(name) {
  if (name === undefined || name === null || name === '') return undefined
  const s = String(name).trim().toLowerCase()
  return toolById(String(name).trim()) ?? TOOLS.find((t) => t.id.toLowerCase() === s || t.label.toLowerCase() === s)
}

export function toolOfNode(node) {
  return node && (node.type === 'gen' || node.type === 'llm') ? toolById(node.data?.tool) : undefined
}

export function outputKindOf(node) {
  if (!node) return null
  if (node.type === 'prompt' || node.type === 'llm') return 'text'
  if (node.type === 'ref') return node.data?.kind ?? 'image'
  if (node.type === 'gen') return toolOfNode(node)?.output ?? null
  return null
}

export function nodeName(node) {
  if (!node) return '?'
  if (node.type === 'gen' || node.type === 'llm') return toolOfNode(node)?.label ?? 'Model'
  if (node.type === 'ref') return node.data?.name || 'Reference'
  return node.type === 'prompt' ? 'Prompt' : 'Note'
}

function normaliseType(spec) {
  const t = String(spec.type ?? '').trim().toLowerCase()
  const tool = spec.model ?? spec.tool
  if (t === '' && tool !== undefined) return String(tool).toLowerCase() === 'llm' ? 'llm' : 'gen'
  if (['model', 'gen', 'generator', 'tool'].includes(t)) return String(tool ?? '').toLowerCase() === 'llm' ? 'llm' : 'gen'
  if (['llm', 'assistant', 'llm assistant', 'text'].includes(t)) return 'llm'
  if (['prompt', 'text prompt'].includes(t)) return 'prompt'
  if (['ref', 'reference', 'file', 'upload', 'image', 'video', 'audio', 'asset'].includes(t)) return 'ref'
  if (['note', 'sticky', 'comment'].includes(t)) return 'note'
  return null
}

function coerce(field, value) {
  if (field.type === 'seed') {
    if (value === null || value === '' || value === 'random') return null
    return Number.isFinite(Number(value)) ? Math.floor(Number(value)) : undefined
  }
  if (field.type === 'slider') {
    const n = Number(value)
    if (!Number.isFinite(n)) return undefined
    const step = field.step || 1
    return Math.min(field.max, Math.max(field.min, Math.round(n / step) * step))
  }
  if (field.type === 'textarea') return String(value)
  if (field.type === 'aspect') return field.options.includes(String(value).trim()) ? String(value).trim() : undefined
  if (field.type === 'segment' || field.type === 'select') {
    const s = String(value).trim().toLowerCase()
    const hit = field.options.find((o) => String(o[0]).toLowerCase() === s || String(o[1]).toLowerCase() === s)
    return hit ? hit[0] : undefined
  }
  return value
}

function allowed(field) {
  if (field.type === 'slider') return `${field.min}-${field.max}`
  if (field.type === 'aspect') return field.options.join(', ')
  if (field.type === 'segment' || field.type === 'select') return field.options.map((o) => o[0]).join(', ')
  return field.type
}

/** Keep only settings the tool has, with values it accepts. */
function cleanSettings(tool, raw, warn, who) {
  const out = {}
  if (raw === undefined || raw === null) return out
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    warn(`${who}: settings must be an object`)
    return out
  }
  for (const [key, value] of Object.entries(raw)) {
    const field = (tool.fields ?? []).find((f) => f.key === key)
    if (field === undefined) {
      warn(`${who}: "${tool.label}" has no setting "${key}" (it has: ${(tool.fields ?? []).map((f) => f.key).join(', ') || 'none'})`)
      continue
    }
    const v = coerce(field, value)
    if (v === undefined) warn(`${who}: ${key}=${JSON.stringify(value)} is not allowed (use ${allowed(field)})`)
    else {
      if (field.type === 'slider' && v !== Number(value)) warn(`${who}: ${key} ${value} is out of range, set to ${v} (${allowed(field)})`)
      out[key] = v
    }
  }
  return out
}

/** Port of `node` that `portRef` names (id or label), or the best free one for `kind`. */
function choosePort(node, kind, edges, portRef) {
  const ports = inputPortsOf(toolOfNode(node))
  if (portRef !== undefined && portRef !== null && portRef !== '') {
    const s = String(portRef).trim().toLowerCase()
    return {
      ports,
      port: ports.find((p) => p.port.toLowerCase() === s || p.label.toLowerCase() === s)
        ?? (['prompt', 'text', 'input'].includes(s) ? ports.find((p) => p.port === 'text') : undefined)
        ?? (/^(ref|reference|image|slot)\s*(\d)$/.exec(s) ? ports.find((p) => p.port === `ref${Number(/(\d)$/.exec(s)[1]) - (s.startsWith('ref') ? 0 : 1)}`) : undefined),
      named: true,
    }
  }
  const fits = ports.filter((p) => canFeed(kind, p.want))
  const free = (p) => p.multi || !edges.some((e) => e.to === node.id && e.toPort === p.port)
  return { ports, port: fits.find((p) => p.want === kind && free(p)) ?? fits.find(free) ?? fits[0], named: false }
}

function wouldLoop(edges, from, to) {
  const stack = [to]
  const seen = new Set()
  while (stack.length > 0) {
    const id = stack.pop()
    if (id === from) return true
    if (seen.has(id)) continue
    seen.add(id)
    for (const e of edges) if (e.from === id) stack.push(e.to)
  }
  return false
}

/** Drop wires whose port is gone or whose kinds no longer fit (after a model or file change). */
export function pruneEdges(doc) {
  const byId = new Map(doc.nodes.map((n) => [n.id, n]))
  const dropped = []
  doc.edges = doc.edges.filter((e) => {
    const a = byId.get(e.from)
    const b = byId.get(e.to)
    const port = b ? inputPortsOf(toolOfNode(b)).find((p) => p.port === e.toPort) : undefined
    const ok = a !== undefined && port !== undefined && canFeed(outputKindOf(a), port.want)
    if (!ok && a && b) dropped.push(`${nodeName(a)} → ${nodeName(b)}`)
    return ok
  })
  return dropped
}

/** What is still missing before the board can run: required inputs and prompts. */
export function checkGraph(doc) {
  const out = []
  for (const node of doc.nodes) {
    const tool = toolOfNode(node)
    if (node.type === 'gen' && tool === undefined) {
      out.push(`${node.id}: no model chosen`)
      continue
    }
    if (tool === undefined) continue
    const into = doc.edges.filter((e) => e.to === node.id)
    for (const p of inputPortsOf(tool)) {
      if (p.required && !into.some((e) => e.toPort === p.port)) out.push(`${node.id} (${tool.label}): "${p.label}" is required and nothing is wired into it`)
    }
    const hasText = into.some((e) => e.toPort === 'text') || String(node.data?.prompt ?? '').trim() !== ''
    if (!tool.noPrompt && !tool.promptOptional && !hasText) out.push(`${node.id} (${tool.label}): no prompt; wire a Prompt or LLM node into it, or set its prompt`)
    if (tool.promptOptional && !hasText && !into.some((e) => e.toPort.startsWith('ref'))) out.push(`${node.id} (${tool.label}): needs some input text or an image`)
  }
  for (const node of doc.nodes) {
    if (node.type === 'prompt' && String(node.data?.text ?? '').trim() === '') out.push(`${node.id} (Prompt): empty`)
    if (node.type === 'ref' && !node.data?.path) out.push(`${node.id} (Reference): empty; the user has to drop a file on it`)
  }
  return out
}

function overlaps(a, b) {
  return a.x < b.x + b.w + GAP && a.x + a.w + GAP > b.x && a.y < b.y + b.h + GAP && a.y + a.h + GAP > b.y
}
const rectOf = (n) => ({ x: n.x, y: n.y, w: NODE_W[n.type] ?? 280, h: NODE_H[n.type] ?? 200 })

/**
 * Place `todo` nodes: columns by dependency depth (a source sits just left of
 * what it feeds), rows next to an upstream node when there is one, pushed
 * down until nothing overlaps. Nodes already on the board stay put.
 */
export function layout(doc, todo) {
  if (todo.length === 0) return
  const fresh = new Set(todo.map((n) => n.id))
  const others = doc.nodes.filter((n) => !fresh.has(n.id))
  const byId = new Map(doc.nodes.map((n) => [n.id, n]))
  const minX = others.length ? Math.min(...others.map((n) => n.x)) : 0
  const baseY = others.length ? Math.max(...others.map((n) => n.y + (NODE_H[n.type] ?? 200))) + 120 : 0
  const ups = (id) => doc.edges.filter((e) => e.to === id).map((e) => e.from).filter((x) => byId.has(x))
  const downs = (id) => doc.edges.filter((e) => e.from === id).map((e) => e.to).filter((x) => byId.has(x))
  const depth = new Map(others.map((n) => [n.id, Math.max(0, Math.round((n.x - minX) / COL))]))
  const visiting = new Set()
  const depthOf = (id) => {
    if (depth.has(id)) return depth.get(id)
    if (visiting.has(id)) return 0
    visiting.add(id)
    const u = ups(id)
    const v = u.length ? Math.max(...u.map((x) => depthOf(x) + 1)) : 0
    visiting.delete(id)
    depth.set(id, v)
    return v
  }
  for (const n of todo) depthOf(n.id)
  for (const n of todo) {
    if (ups(n.id).length > 0) continue
    const d = downs(n.id).map((x) => depth.get(x)).filter((v) => v !== undefined)
    if (d.length) depth.set(n.id, Math.max(0, Math.min(...d) - 1))
  }
  const placed = others.map(rectOf)
  const done = new Set(others.map((n) => n.id))
  const order = todo.map((n, i) => [n, i]).sort((a, b) => depth.get(a[0].id) - depth.get(b[0].id) || a[1] - b[1]).map((x) => x[0])
  for (const n of order) {
    const anchor = ups(n.id).map((x) => byId.get(x)).find((u) => done.has(u.id)) ?? downs(n.id).map((x) => byId.get(x)).find((u) => done.has(u.id))
    n.x = minX + depth.get(n.id) * COL
    n.y = anchor ? anchor.y : baseY
    const r = rectOf(n)
    while (placed.some((p) => overlaps(r, p))) r.y += 30
    n.y = Math.round(r.y)
    placed.push(r)
    done.add(n.id)
  }
}

/**
 * Apply a description to `doc` (mutated). `ownedPath` resolves a file to one
 * the host serves (or null). Returns { keys: {key: nodeId}, added, warnings }.
 */
export async function applyDescription(doc, body, { ownedPath, kindOf, templates = [] }) {
  const warnings = []
  const warn = (text) => warnings.push(text)
  const keys = {}
  const byRef = (ref) => {
    if (ref === undefined || ref === null) return undefined
    const s = String(ref)
    const id = keys[s] ?? s
    return doc.nodes.find((n) => n.id === id)
  }
  if (body.replace === true) {
    doc.nodes = []
    doc.edges = []
  }
  const fixed = new Set()
  const added = []

  if (body.template) {
    const tpl = templates.find((t) => t.id === body.template || t.name.toLowerCase() === String(body.template).toLowerCase())
    if (tpl === undefined) warn(`no template "${body.template}" (templates: ${templates.map((t) => t.id).join(', ')})`)
    else {
      // The template keeps its own layout, as a block under whatever is on the board.
      const map = {}
      const dx = doc.nodes.length ? Math.min(...doc.nodes.map((n) => n.x)) : 0
      const dy = doc.nodes.length ? Math.max(...doc.nodes.map((n) => n.y + (NODE_H[n.type] ?? 200))) + 160 : 0
      for (const n of tpl.nodes) {
        const copy = { id: nodeId(), type: n.type, x: n.x + dx, y: n.y + dy, data: structuredClone(n.data ?? {}) }
        map[n.id] = copy.id
        keys[n.id] = copy.id
        fixed.add(copy.id)
        added.push(copy)
      }
      doc.nodes.push(...added.filter((n) => fixed.has(n.id)))
      for (const e of tpl.edges) if (map[e.from] && map[e.to]) doc.edges.push({ id: edgeId(), from: map[e.from], fromPort: 'out', to: map[e.to], toPort: e.toPort })
    }
  }

  for (const ref of Array.isArray(body.remove) ? body.remove : []) {
    const node = byRef(ref)
    if (node === undefined) {
      warn(`remove: no node "${ref}"`)
      continue
    }
    doc.nodes = doc.nodes.filter((n) => n !== node)
    doc.edges = doc.edges.filter((e) => e.from !== node.id && e.to !== node.id)
  }

  async function fileData(spec, who) {
    const raw = spec.file ?? spec.path
    if (raw === undefined || raw === null || raw === '') return null
    const path = await ownedPath(String(raw))
    if (path === null) {
      warn(`${who}: file ${raw} is not in the Generative uploads or outputs (send local files through the MCP server, which uploads them)`)
      return null
    }
    const kind = kindOf(path)
    if (!KINDS.includes(kind)) {
      warn(`${who}: ${raw} is not an image, video or audio file`)
      return null
    }
    return { path, kind, name: String(spec.name ?? path.split('/').pop()).slice(0, 120) }
  }

  for (const [i, spec] of (Array.isArray(body.nodes) ? body.nodes : []).entries()) {
    if (!spec || typeof spec !== 'object') continue
    const who = `node ${spec.key ?? i + 1}`
    const type = normaliseType(spec)
    if (type === null) {
      warn(`${who}: unknown type "${spec.type}" (use prompt, ref, model, llm or note)`)
      continue
    }
    let data
    if (type === 'prompt') data = { text: String(spec.text ?? spec.prompt ?? '') }
    else if (type === 'note') data = { text: String(spec.text ?? ''), color: ['yellow', 'green', 'blue', 'pink'].includes(spec.color) ? spec.color : 'yellow' }
    else if (type === 'ref') {
      const file = await fileData(spec, who)
      data = file ?? { path: null, kind: KINDS.includes(spec.kind) ? spec.kind : 'image', name: '' }
    } else if (type === 'llm') {
      const tool = toolById('llm')
      const settings = { ...(spec.settings ?? spec.params ?? {}) }
      if (spec.task !== undefined && settings.preset === undefined) settings.preset = spec.task
      if (spec.instruction !== undefined && settings.instruction === undefined) settings.instruction = spec.instruction
      data = { tool: 'llm', prompt: String(spec.prompt ?? spec.text ?? ''), params: cleanSettings(tool, settings, warn, who) }
    } else {
      const tool = resolveTool(spec.model ?? spec.tool)
      if (tool === undefined || tool.canvasOnly) {
        warn(`${who}: unknown model "${spec.model ?? spec.tool ?? ''}" (models: ${TOOLS.filter((t) => !t.canvasOnly).map((t) => t.id).join(', ')}, or type "llm")`)
        continue
      }
      data = { tool: tool.id, prompt: String(spec.prompt ?? spec.text ?? ''), params: cleanSettings(tool, spec.settings ?? spec.params, warn, who) }
    }
    const node = { id: nodeId(), type, x: 0, y: 0, data }
    if (Number.isFinite(Number(spec.x)) && Number.isFinite(Number(spec.y)) && spec.x !== null && spec.y !== null) {
      node.x = Math.round(Number(spec.x))
      node.y = Math.round(Number(spec.y))
      fixed.add(node.id)
    }
    if (spec.key !== undefined && spec.key !== null) keys[String(spec.key)] = node.id
    doc.nodes.push(node)
    added.push(node)
  }

  for (const [i, u] of (Array.isArray(body.update) ? body.update : []).entries()) {
    const node = byRef(u?.node ?? u?.id ?? u?.key)
    const who = `update ${u?.node ?? u?.id ?? i + 1}`
    if (node === undefined) {
      warn(`${who}: no such node`)
      continue
    }
    const data = { ...node.data }
    if (node.type === 'prompt' || node.type === 'note') {
      if (u.text !== undefined || u.prompt !== undefined) data.text = String(u.text ?? u.prompt)
      if (node.type === 'note' && ['yellow', 'green', 'blue', 'pink'].includes(u.color)) data.color = u.color
    } else if (node.type === 'ref') {
      const file = await fileData(u, who)
      if (file) Object.assign(data, file)
      else if (KINDS.includes(u.kind) && !data.path) data.kind = u.kind
    } else {
      if (u.model !== undefined && node.type === 'gen') {
        const tool = resolveTool(u.model)
        if (tool === undefined || tool.canvasOnly) warn(`${who}: unknown model "${u.model}"`)
        else if (tool.id !== data.tool) Object.assign(data, { tool: tool.id, params: {}, pick: null })
      }
      if (u.prompt !== undefined || u.text !== undefined) data.prompt = String(u.prompt ?? u.text)
      const tool = toolById(data.tool)
      if (tool && (u.settings ?? u.params) !== undefined) data.params = { ...data.params, ...cleanSettings(tool, u.settings ?? u.params, warn, who) }
    }
    if (Number.isFinite(Number(u.x)) && Number.isFinite(Number(u.y)) && u.x !== null && u.y !== null) {
      node.x = Math.round(Number(u.x))
      node.y = Math.round(Number(u.y))
    }
    node.data = data
  }

  for (const [i, d] of (Array.isArray(body.disconnect) ? body.disconnect : []).entries()) {
    const to = byRef(d?.to)
    const from = d?.from !== undefined ? byRef(d.from) : undefined
    if (to === undefined && from === undefined) {
      warn(`disconnect ${i + 1}: name "to" (and optionally "from" / "input")`)
      continue
    }
    const port = to && d.input !== undefined ? choosePort(to, null, doc.edges, d.input).port : undefined
    const before = doc.edges.length
    doc.edges = doc.edges.filter((e) => !((!to || e.to === to.id) && (!from || e.from === from.id) && (!port || e.toPort === port.port)))
    if (doc.edges.length === before) warn(`disconnect ${i + 1}: no such wire`)
  }

  for (const [i, e] of (Array.isArray(body.edges) ? body.edges : []).entries()) {
    const who = `edge ${i + 1} (${e?.from} → ${e?.to})`
    const src = byRef(e?.from)
    const dst = byRef(e?.to)
    if (src === undefined || dst === undefined) {
      warn(`${who}: unknown node "${src === undefined ? e?.from : e?.to}"`)
      continue
    }
    if (src.id === dst.id) {
      warn(`${who}: a node cannot feed itself`)
      continue
    }
    const kind = outputKindOf(src)
    if (kind === null) {
      warn(`${who}: ${nodeName(src)} has no output`)
      continue
    }
    const { ports, port, named } = choosePort(dst, kind, doc.edges, e.input ?? e.port)
    if (ports.length === 0) {
      warn(`${who}: ${nodeName(dst)} takes no inputs`)
      continue
    }
    if (port === undefined) {
      warn(named
        ? `${who}: ${nodeName(dst)} has no input "${e.input ?? e.port}" (inputs: ${ports.map((p) => `${p.port} = ${p.label} (${p.want})`).join(', ')})`
        : `${who}: ${nodeName(dst)} has no input for ${kind} (inputs: ${ports.map((p) => `${p.label} (${p.want})`).join(', ')})`)
      continue
    }
    if (!canFeed(kind, port.want)) {
      warn(`${who}: ${nodeName(src)} gives ${kind} but "${port.label}" takes ${port.want}`)
      continue
    }
    if (wouldLoop(doc.edges, src.id, dst.id)) {
      warn(`${who}: would make a loop`)
      continue
    }
    doc.edges = doc.edges.filter((x) => !(x.to === dst.id && x.toPort === port.port && (!port.multi || x.from === src.id)))
    doc.edges.push({ id: edgeId(), from: src.id, fromPort: 'out', to: dst.id, toPort: port.port })
  }

  const dropped = pruneEdges(doc)
  if (dropped.length) warn(`wires removed because they no longer fit: ${dropped.join(', ')}`)
  layout(doc, added.filter((n) => !fixed.has(n.id) && doc.nodes.includes(n)))
  return { keys, added: added.filter((n) => doc.nodes.includes(n)), warnings }
}

/** Everything an assistant needs to know to describe a board, as plain data. */
/** `hide`: tool ids to leave out, such as tools whose model files ComfyUI lacks. */
export function modelGuide(templates = [], hide = new Set()) {
  const fieldInfo = (f) => {
    const out = { key: f.key, type: f.type, default: f.default }
    if (f.type === 'slider') Object.assign(out, { min: f.min, max: f.max, unit: f.unit })
    if (f.type === 'aspect') out.options = f.options
    if (f.type === 'segment' || f.type === 'select') out.options = f.options.map((o) => (String(o[0]) === String(o[1]) ? o[0] : `${o[0]} (${o[1]})`))
    return out
  }
  return {
    nodeTypes: {
      prompt: 'Text you write: { text }. Output: text.',
      ref: 'A file: { file: local path on the dsh machine } or, empty, { kind: image|video|audio } for the user to fill. Output: its kind.',
      model: 'A generator: { model: <id>, prompt?, settings? }. Inputs and output per model below. Its own prompt is added after any wired text.',
      llm: `The LLM Assistant writes text: { settings: { preset, instruction } }. Presets: ${Object.entries(LLM_PRESETS).map(([k, v]) => `${k} (${v[0]})`).join(', ')}. Inputs: text, plus up to 2 images to look at. Output: text.`,
      note: 'A sticky note for the user: { text, color? }. Never runs and takes no wires.',
    },
    wiring: [
      'A wire goes from a node\'s output to one input of another node. Name the input by id (text, ref0, ref1, lyrics) or by label; leave it out to take the first free input that fits.',
      'Kinds must fit: text → text inputs; image → image inputs; and so on.',
      'A video output into an image input passes the video\'s LAST frame: chain Image→Video nodes this way to continue a shot.',
      'A video output into an audio input passes its sound (a voice sample). A 3D result gives its concept image or turntable video.',
      'Several text wires into one text input are joined top to bottom. Reference inputs take one wire each.',
      'A node runs once everything wired into it has a result; independent branches queue together on the GPU.',
    ],
    categories: CATEGORIES.map((c) => c.id),
    models: TOOLS.filter((t) => !hide.has(t.id)).map((t) => ({
      id: t.id,
      type: t.runner === 'llm' ? 'llm' : 'model',
      category: t.cat,
      label: t.label,
      about: t.blurb,
      output: t.output,
      inputs: inputPortsOf(t).map((p) => ({ input: p.port, label: p.label, takes: p.want, ...(p.required ? { required: true } : {}) })),
      needsPrompt: !t.noPrompt && !t.promptOptional,
      settings: (t.fields ?? []).map(fieldInfo),
      typicalSeconds: t.eta,
    })),
    templates: templates.map((t) => ({ id: t.id, name: t.name, about: t.blurb })),
  }
}
