#!/usr/bin/env node
/**
 * dsh-generative MCP server: lets an LLM build and run Generative canvas
 * flows from plain language. It speaks MCP over stdio (no dependencies) and
 * relays to the plugin's routes on the running dsh web server.
 *
 *   GENERATIVE_URL   dsh web server (default http://127.0.0.1:3080)
 *
 * The board updates live: a canvas open in Generative › Canvas reloads within
 * about two seconds of a change, and a newly built canvas opens there.
 */
import { readFile, stat } from 'node:fs/promises'
import { basename, isAbsolute, resolve } from 'node:path'
import { homedir } from 'node:os'
import { createInterface } from 'node:readline'

const BASE = (process.env.GENERATIVE_URL || 'http://127.0.0.1:3080').replace(/\/+$/, '')
const VERSION = '0.2.0'
const PROTOCOLS = ['2025-06-18', '2025-03-26', '2024-11-05']
const MAX_UPLOAD = 512 * 1024 * 1024

const INSTRUCTIONS = `Build image, video, music, voice and 3D generation flows on the user's dsh Generative canvas (their own GPU, through ComfyUI).
Workflow: call list_models once to learn the models, their inputs and settings; then create_canvas with nodes and wires that do what the user asked; tell the user what you built. Use edit_canvas to change a board (get_canvas first to see node ids and what is wired), and run_canvas only when the user wants it to generate.
A typical flow: a prompt node (the user's idea, written as a vivid prompt) wired into a model node; an llm node can write prompts, lyrics or scripts for downstream models; a video wired into an image input passes its last frame (continue a shot); ref nodes hold the user's files.
Open boards update live in Generative › Canvas, so the user watches the nodes appear.`

// ── HTTP to the plugin ───────────────────────────────────────────────────────
async function call(path, body) {
  const init = body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }
  let res
  try {
    res = await fetch(`${BASE}/generative/api/${path}`, { ...init, signal: AbortSignal.timeout(60000) })
  } catch (error) {
    throw new Error(`dsh is not answering at ${BASE} (${error.cause?.code ?? error.message}). Is dsh web running with the Generative plugin?`)
  }
  const text = await res.text()
  let data
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error(`unexpected reply from ${BASE} (HTTP ${res.status}): ${text.slice(0, 200)}`)
  }
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`)
  return data
}

/** Local files on reference nodes are uploaded first, so the plugin can serve them. */
async function uploadFiles(specs) {
  for (const spec of specs ?? []) {
    const raw = spec?.file ?? spec?.path
    if (typeof raw !== 'string' || raw === '' || raw.includes('/.dsh/generative/')) continue
    const path = raw.startsWith('~/') ? resolve(homedir(), raw.slice(2)) : isAbsolute(raw) ? raw : resolve(process.cwd(), raw)
    const info = await stat(path).catch(() => null)
    if (info === null || !info.isFile()) throw new Error(`file not found: ${raw}`)
    if (info.size > MAX_UPLOAD) throw new Error(`file too large (max 512 MB): ${raw}`)
    const res = await fetch(`${BASE}/generative/api/upload?name=${encodeURIComponent(basename(path))}`, {
      method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: await readFile(path), signal: AbortSignal.timeout(120000),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(`upload of ${raw} failed: ${data.error || res.status}`)
    spec.name ??= basename(path)
    spec.file = data.path
    delete spec.path
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const busy = (summary) => summary.nodes.some((n) => ['queued', 'running', 'waiting for inputs', 'preparing'].includes(n.status))

// ── tools ────────────────────────────────────────────────────────────────────
const NODE_SCHEMA = {
  type: 'object',
  properties: {
    key: { type: 'string', description: 'Your own short name for this node (e.g. "idea", "still", "clip"); wires refer to it.' },
    type: { type: 'string', enum: ['prompt', 'ref', 'model', 'llm', 'note'], description: 'prompt = text you write; ref = a file; model = a generator; llm = the LLM Assistant (writes text); note = a sticky note.' },
    model: { type: 'string', description: 'For type model: a model id from list_models (e.g. krea2, h3-i2v, ace-step).' },
    text: { type: 'string', description: 'For prompt and note: the text. Write prompts in full, vivid detail.' },
    prompt: { type: 'string', description: 'For model and llm: their own prompt, added after any wired text.' },
    settings: { type: 'object', description: 'For model and llm: settings by key, values from list_models (e.g. {"aspect": "16:9", "duration": 6}; llm: {"preset": "lyrics", "instruction": "..."}).' },
    file: { type: 'string', description: 'For ref: absolute path of an image, video or audio file on this machine; it is uploaded for you.' },
    kind: { type: 'string', enum: ['image', 'video', 'audio'], description: 'For an empty ref (no file): what the user should drop on it.' },
    color: { type: 'string', enum: ['yellow', 'green', 'blue', 'pink'], description: 'For note.' },
  },
  required: ['key', 'type'],
}
const EDGE_SCHEMA = {
  type: 'object',
  properties: {
    from: { type: 'string', description: 'Source node: a key from this call or an existing node id.' },
    to: { type: 'string', description: 'Target node: a key from this call or an existing node id.' },
    input: { type: 'string', description: 'Optional input of the target: id (text, ref0, ref1, lyrics) or label (e.g. "End frame"). Left out, the first free input that fits is used.' },
  },
  required: ['from', 'to'],
}

const TOOLS = [
  {
    name: 'list_models',
    description: 'Call this first. Lists the canvas node types, every model (its inputs and what each takes, its output, its settings with allowed values), the wiring rules and the starter templates.',
    inputSchema: { type: 'object', properties: {} },
    async run() {
      return call('models')
    },
  },
  {
    name: 'list_canvases',
    description: 'Lists the user\'s canvases (id, name, node count, last edit) and which one is open or was built last.',
    inputSchema: { type: 'object', properties: {} },
    async run() {
      const [{ canvases }, focus] = await Promise.all([call('canvas/list'), call('canvas/focus')])
      return { current: focus.id ? { id: focus.id, name: focus.name, by: focus.by } : null, canvases }
    },
  },
  {
    name: 'get_canvas',
    description: 'Reads one canvas: its nodes (ids, models, prompts, settings, what is wired into each input), run status and results (file paths, LLM text), plus what is still missing before it can run. Without canvas_id, reads the canvas the user has open (or built last).',
    inputSchema: { type: 'object', properties: { canvas_id: { type: 'string' } } },
    async run(args) {
      return call(`canvas/summary${args.canvas_id ? `?id=${encodeURIComponent(args.canvas_id)}` : ''}`)
    },
  },
  {
    name: 'create_canvas',
    description: 'Creates a new canvas from nodes and wires (laid out automatically) and opens it in the user\'s Generative › Canvas view. Returns the canvas id, the node id for each of your keys, warnings for anything that did not fit, and what is still missing. Set run to start generating right away (only when the user asked for results).',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'A short title for the board.' },
        nodes: { type: 'array', items: NODE_SCHEMA },
        edges: { type: 'array', items: EDGE_SCHEMA },
        template: { type: 'string', description: 'Only when the user asks for a starter template: its id from list_models, instead of nodes. Ignored when you give nodes.' },
        run: { type: 'boolean', description: 'Run the whole board after building it. Default false.' },
      },
      required: ['name'],
    },
    async run(args) {
      await uploadFiles(args.nodes)
      const own = Array.isArray(args.nodes) && args.nodes.length > 0
      const built = await call('canvas/build', { name: args.name, nodes: args.nodes ?? [], edges: args.edges ?? [], template: own ? undefined : args.template })
      if (own && args.template) built.warnings.unshift(`template "${args.template}" ignored: you described the nodes yourself (use a template alone, then edit_canvas, to combine them)`)
      if (args.run) built.run = await call('flow/run', { canvasId: built.canvasId }).then(() => 'started', (e) => `not started: ${e.message}`)
      return built
    },
  },
  {
    name: 'edit_canvas',
    description: 'Changes an existing canvas in one step: add nodes, add wires, update nodes (text, prompt, model, settings, file), remove nodes, remove wires, rename. Without canvas_id, edits the canvas the user has open (or built last). Call get_canvas first to see node ids. The user sees the change live and can undo it.',
    inputSchema: {
      type: 'object',
      properties: {
        canvas_id: { type: 'string' },
        name: { type: 'string', description: 'New title.' },
        add_nodes: { type: 'array', items: NODE_SCHEMA },
        connect: { type: 'array', items: EDGE_SCHEMA, description: 'Wires to add. A wire into a single-slot input replaces the old one.' },
        update: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              node: { type: 'string', description: 'Node id (or a key from add_nodes).' },
              text: { type: 'string' }, prompt: { type: 'string' }, model: { type: 'string' },
              settings: { type: 'object', description: 'Merged into the current settings.' },
              file: { type: 'string', description: 'For ref: a new file path.' },
            },
            required: ['node'],
          },
        },
        remove: { type: 'array', items: { type: 'string' }, description: 'Node ids to delete (their wires go too).' },
        disconnect: {
          type: 'array',
          items: { type: 'object', properties: { from: { type: 'string' }, to: { type: 'string' }, input: { type: 'string' } }, required: ['to'] },
        },
        run: { type: 'boolean', description: 'Run the nodes you added or updated afterwards (plus any input without a result). Default false.' },
      },
    },
    async run(args) {
      let id = args.canvas_id
      if (!id) {
        const focus = await call('canvas/focus')
        if (!focus.id) throw new Error('No canvas is open: pass canvas_id (see list_canvases) or use create_canvas')
        id = focus.id
      }
      await uploadFiles(args.add_nodes)
      await uploadFiles(args.update)
      const built = await call('canvas/build', {
        canvasId: id, name: args.name, nodes: args.add_nodes ?? [], edges: args.connect ?? [],
        update: args.update ?? [], remove: args.remove ?? [], disconnect: args.disconnect ?? [],
      })
      if (args.run) {
        const summary = await call(`canvas/summary?id=${encodeURIComponent(id)}`)
        const touched = new Set([...Object.values(built.nodes), ...(args.update ?? []).map((u) => built.nodes[u.node] ?? u.node)])
        const targets = summary.nodes.filter((n) => touched.has(n.id) && (n.type === 'model' || n.type === 'llm')).map((n) => n.id)
        built.run = targets.length
          ? await call('flow/run', { canvasId: id, targets }).then(() => `started ${targets.length} node(s)`, (e) => `not started: ${e.message}`)
          : 'nothing to run among the changed nodes'
      }
      return built
    },
  },
  {
    name: 'run_canvas',
    description: 'Generates: runs the whole canvas, or only the given nodes plus any input of theirs that has no result yet. Nodes run in dependency order on the user\'s GPU. With wait_seconds, waits (up to 600 s) and returns results; otherwise returns at once and get_canvas shows progress.',
    inputSchema: {
      type: 'object',
      properties: {
        canvas_id: { type: 'string', description: 'Default: the open canvas.' },
        nodes: { type: 'array', items: { type: 'string' }, description: 'Node ids to run. Default: every model and llm node.' },
        wait_seconds: { type: 'number', description: '0-600. Default 0.' },
      },
    },
    async run(args) {
      let id = args.canvas_id
      if (!id) id = (await call('canvas/focus')).id
      if (!id) throw new Error('No canvas is open: pass canvas_id')
      await call('flow/run', { canvasId: id, targets: args.nodes ?? [] })
      const wait = Math.max(0, Math.min(600, Number(args.wait_seconds) || 0))
      const until = Date.now() + wait * 1000
      let summary = await call(`canvas/summary?id=${encodeURIComponent(id)}`)
      while (wait > 0 && Date.now() < until && busy(summary)) {
        await sleep(3000)
        summary = await call(`canvas/summary?id=${encodeURIComponent(id)}`)
      }
      return { finished: !busy(summary), ...summary }
    },
  },
  {
    name: 'stop_canvas',
    description: 'Stops every running or waiting node on a canvas.',
    inputSchema: { type: 'object', properties: { canvas_id: { type: 'string' } } },
    async run(args) {
      const id = args.canvas_id || (await call('canvas/focus')).id
      if (!id) throw new Error('No canvas is open: pass canvas_id')
      await call('flow/stop', { canvasId: id })
      return { stopped: id }
    },
  },
]

// ── MCP over stdio (newline-delimited JSON-RPC 2.0) ──────────────────────────
function send(message) {
  process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`)
}

async function handle(msg) {
  const { id, method, params } = msg
  const reply = (result) => id !== undefined && send({ id, result })
  const fail = (code, message) => id !== undefined && send({ id, error: { code, message } })
  switch (method) {
    case 'initialize': {
      const asked = params?.protocolVersion
      return reply({
        protocolVersion: PROTOCOLS.includes(asked) ? asked : PROTOCOLS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'dsh-generative', version: VERSION },
        instructions: INSTRUCTIONS,
      })
    }
    case 'ping':
      return reply({})
    case 'tools/list':
      return reply({ tools: TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) })
    case 'tools/call': {
      const tool = TOOLS.find((t) => t.name === params?.name)
      if (tool === undefined) return fail(-32602, `unknown tool: ${params?.name}`)
      try {
        const result = await tool.run(params.arguments ?? {})
        return reply({ content: [{ type: 'text', text: JSON.stringify(result) }] })
      } catch (error) {
        return reply({ content: [{ type: 'text', text: `Error: ${error?.message ?? error}` }], isError: true })
      }
    }
    default:
      if (method?.startsWith('notifications/')) return undefined
      return fail(-32601, `method not found: ${method}`)
  }
}

const rl = createInterface({ input: process.stdin, crlfDelay: Infinity })
rl.on('line', (line) => {
  if (line.trim() === '') return
  let msg
  try {
    msg = JSON.parse(line)
  } catch {
    return send({ id: null, error: { code: -32700, message: 'parse error' } })
  }
  for (const one of Array.isArray(msg) ? msg : [msg]) {
    handle(one).catch((error) => process.stderr.write(`dsh-generative mcp: ${error?.stack ?? error}\n`))
  }
})
rl.on('close', () => process.exit(0))
