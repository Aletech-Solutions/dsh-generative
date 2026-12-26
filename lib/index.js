/**
 * dsh-generative — host half.
 *
 * Routes (all behind the same loopback/same-origin fence as dsh-media-preview):
 *
 *   GET  /generative/api/catalog          tools and their form fields
 *   GET  /generative/api/status           ComfyUI reachability, queue, VRAM; the LLM server and model, the
 *                                         video UNET mode, and the model files each tool is missing
 *   GET  /generative/api/jobs             job list (newest first)
 *   POST /generative/api/run              { tool, prompt, params, refs[], llmModel? } -> jobs
 *   POST /generative/api/upload?name=     raw body -> { path }
 *   POST /generative/api/cancel|delete|favorite   { id }
 *   POST /generative/api/enhance          { tool, prompt, params, refs[], llmModel? } -> { prompt, params? } via the LLM server
 *   GET  /generative/api/llm-models       the LLM server: its address, the default model and the models it lists
 *   POST /generative/api/lastframe        { path } -> { path, kind } last frame of a video, as a PNG upload
 *   GET  /generative/api/canvas/list      saved canvases (meta only)
 *   GET  /generative/api/canvas/get?id=   one canvas document
 *   POST /generative/api/canvas/save      { canvas, base? } -> { ok, updatedAt }; 409 when `base` is stale
 *   POST /generative/api/canvas/delete    { id }
 *   POST /generative/api/canvas/build     { canvasId?, name?, nodes, edges, update, remove, disconnect, template?, replace? }
 *                                         make or change a canvas from a description (lib/builder.js)
 *   POST /generative/api/canvas/ask       { request, canvasId?, run?, llmModel? } the Ask bar: the configured LLM changes
 *                                         (or, without canvasId, makes) a canvas through lib/assistant.js
 *   POST /generative/api/improve          { text, tool?, port?, params?, refs?, llmModel? } -> { text, params?, for }
 *                                         rewrite a canvas text box for the input it feeds
 *   GET  /generative/api/canvas/summary?id=   a canvas as an assistant reads it: nodes, wires, status, results
 *   GET  /generative/api/canvas/focus     { id, at, by }: the canvas last opened by the user or built by an assistant
 *   POST /generative/api/canvas/focus     { id } the page reports the canvas it shows
 *   GET  /generative/api/models           the catalog as an assistant reads it (node types, ports, settings)
 *   POST /generative/api/flow/run         { canvasId, graph?, targets?, llmModel? } run canvas nodes in dependency order
 *                                         (without `graph`, the saved canvas runs)
 *   GET  /generative/api/flow/state?canvas=   per-node run state of a canvas, plus its revision
 *   POST /generative/api/flow/stop        { canvasId }
 *   GET  /generative/file?path=           serve an upload or output (Range-capable)
 *
 * Canvas flows run here, not in the browser, so a chain keeps going when the
 * page is closed. Jobs a flow starts carry { canvasId, nodeId } so the canvas
 * can find each node's results in the ordinary job list.
 *
 * Every LLM request (Enhance, Improve, Ask, the LLM Assistant node) names the
 * model the page picked (`llmModel`), else the configured default, else none,
 * so a server holding one model keeps choosing its own.
 *
 * Generation runs on ComfyUI from the bundled API workflows; Kokoro
 * TTS runs locally on CPU. Results are copied into OUT_DIR so they survive a
 * ComfyUI output cleanup and can be opened from chats.
 */
import { spawn } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { accessSync, constants as fsConstants, createReadStream, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { readdir, readFile, realpath, rename, stat, unlink, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, dirname, extname, isAbsolute, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { levelAudio } from './audio.js'
import { enhanceRequest, finishEnhance, stripChatter } from './prompting.js'
import { BOARD_TOOL, askMessages, followUp, improveRequest, plainReply } from './assistant.js'
import { applyDescription, checkGraph, modelGuide, nodeName, outputKindOf } from './builder.js'
import { TEMPLATES } from './templates.js'
import { adaptVideoUnet, defaultsOf, inputPortsOf, LLM_PRESETS, publicCatalog, seedFor, toolById, TOOLS } from './tools.js'

export const name = 'dsh-generative'
export const inject = ['webServer']

const HOME = homedir()
const PKG_DIR = fileURLToPath(new URL('..', import.meta.url))
// State lives under the harness home (`DSH_HOME`, `~/.dsh` without it), the one
// directory a dsh deployment guarantees to be writable: a service account's
// HOME may not be. GENERATIVE_STATE_DIR wins over both.
const HARNESS_HOME = process.env.DSH_HOME || join(HOME, '.dsh')
const STATE_DIR = process.env.GENERATIVE_STATE_DIR || join(HARNESS_HOME, 'generative')

/**
 * Settings: environment variables win, then <state dir>/config.json,
 * then defaults that assume ComfyUI and llama.cpp run on this machine.
 *   comfyUrl   ComfyUI server                      (COMFY_URL)
 *   llmUrl     OpenAI-compatible server for Enhance, Improve, Ask and the LLM node (GENERATIVE_LLM_URL)
 *   llmModel   model those requests name; empty = the server's own (GENERATIVE_LLM_MODEL)
 *   videoUnet  empty = the video UNET loaders as the workflows name them; 'gguf' = their Q5 GGUF
 *              variants through ComfyUI-GGUF, for a 16 GB card (GENERATIVE_VIDEO_UNET)
 *   audioLevel 'off' keeps speech and music as loud as the model made them; otherwise finished
 *              files are levelled with ffmpeg when it is installed (GENERATIVE_AUDIO_LEVEL)
 *   outDir     where finished files are copied     (GENERATIVE_OUT_DIR)
 *   skillsDir  optional: read <skill>/workflows/*.api.json from here instead
 *              of the workflows bundled with the plugin (GENERATIVE_SKILLS_DIR)
 */
function loadConfig() {
  let file = {}
  try {
    file = JSON.parse(readFileSync(join(STATE_DIR, 'config.json'), 'utf8'))
  } catch {}
  const pick = (env, key, def) => process.env[env] || file[key] || def
  const expand = (p) => (p ? p.replace(/^~(?=\/|$)/, HOME) : p)
  return {
    comfyUrl: pick('COMFY_URL', 'comfyUrl', 'http://127.0.0.1:8188').replace(/\/+$/, ''),
    llmUrl: pick('GENERATIVE_LLM_URL', 'llmUrl', 'http://127.0.0.1:8080/v1').replace(/\/+$/, ''),
    llmModel: String(pick('GENERATIVE_LLM_MODEL', 'llmModel', '')).trim().slice(0, 120),
    videoUnet: String(pick('GENERATIVE_VIDEO_UNET', 'videoUnet', '')).trim().toLowerCase(),
    audioLevel: String(pick('GENERATIVE_AUDIO_LEVEL', 'audioLevel', 'on')).trim().toLowerCase(),
    outDir: expand(pick('GENERATIVE_OUT_DIR', 'outDir', join(STATE_DIR, 'outputs'))),
    skillsDir: expand(pick('GENERATIVE_SKILLS_DIR', 'skillsDir', '')),
  }
}

const CONFIG = loadConfig()
const COMFY = CONFIG.comfyUrl
const LLM = CONFIG.llmUrl
const LLM_MODEL = CONFIG.llmModel
const VIDEO_UNET = CONFIG.videoUnet === 'gguf' ? 'gguf' : ''
const AUDIO_LEVEL = CONFIG.audioLevel !== 'off'
const UPLOAD_DIR = join(STATE_DIR, 'uploads')
const OUT_DIR = CONFIG.outDir
const JOBS_FILE = join(STATE_DIR, 'jobs.json')
const CANVAS_DIR = join(STATE_DIR, 'canvases')
const CANVAS_ID = /^[a-z0-9][a-z0-9-]{5,63}$/
const MAX_CANVAS_BYTES = 2 * 1024 * 1024
// uv is looked up where an account keeps its own binaries (its HOME, then the
// harness home), then on PATH.
const UV = [join(HOME, '.local', 'bin', 'uv'), join(HARNESS_HOME, '.local', 'bin', 'uv')].find((p) => existsSync(p)) ?? 'uv'
const KOKORO = join(PKG_DIR, 'scripts', 'kokoro_tts.py')
// Used as the voice process's HOME only when the account's own HOME is read-only (a service
// account): uv's cache, its Python and the ~340 MB of model files then live here.
const KOKORO_HOME = join(STATE_DIR, 'kokoro-home')
const MAX_UPLOAD = 512 * 1024 * 1024
const MAX_JOBS = 600

const TYPES = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.flac': 'audio/flac', '.ogg': 'audio/ogg', '.opus': 'audio/opus',
  '.glb': 'model/gltf-binary', '.ply': 'application/octet-stream', '.txt': 'text/plain; charset=utf-8',
}

export function kindOf(path) {
  const ext = extname(path).toLowerCase()
  if (['.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(ext)) return 'image'
  if (['.mp4', '.webm', '.mov', '.mkv'].includes(ext)) return 'video'
  if (['.mp3', '.wav', '.flac', '.ogg', '.opus', '.m4a'].includes(ext)) return 'audio'
  if (['.glb', '.gltf', '.ply', '.obj', '.fbx'].includes(ext)) return 'model'
  return 'file'
}

// ── request fence (same rules as dsh-media-preview) ─────────────────────────
const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]', '::1'])

function trusted(req, extraHosts) {
  const host = String(req.headers.host ?? '').toLowerCase()
  if (host === '') return false
  const hostname = host.replace(/:\d+$/, '')
  const ok = LOOPBACK.has(hostname) || hostname.startsWith('127.')
    || extraHosts.some((e) => e.toLowerCase() === host || e.toLowerCase() === hostname)
  if (!ok) return false
  const origin = String(req.headers.origin ?? '')
  if (origin !== '') {
    try {
      if (new URL(origin).host.toLowerCase() !== host) return false
    } catch {
      return false
    }
  }
  return String(req.headers['sec-fetch-site'] ?? '') !== 'cross-site'
}

function json(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
  res.end(JSON.stringify(body))
}

async function readBody(req, limit) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > limit) throw new Error('body too large')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

async function readJson(req) {
  if (!String(req.headers['content-type'] ?? '').includes('application/json')) throw new Error('expected application/json')
  return JSON.parse((await readBody(req, 4 * 1024 * 1024)).toString('utf8') || '{}')
}

/** Resolve a client-supplied path and require it to live in our own folders. */
async function ownedPath(raw) {
  if (typeof raw !== 'string' || raw === '') return null
  const expanded = raw.startsWith('~/') ? HOME + raw.slice(1) : raw
  let real
  try {
    real = await realpath(expanded)
  } catch {
    return null
  }
  const roots = await Promise.all([UPLOAD_DIR, OUT_DIR].map((dir) => realpath(dir).catch(() => dir)))
  return roots.some((root) => real.startsWith(root + '/')) ? real : null
}

async function serveFile(req, res, path) {
  let info
  try {
    info = await stat(path)
  } catch {
    return json(res, 404, { error: 'not found' })
  }
  if (!info.isFile()) return json(res, 404, { error: 'not found' })
  const size = info.size
  const head = {
    'content-type': TYPES[extname(path).toLowerCase()] ?? 'application/octet-stream',
    'accept-ranges': 'bytes',
    'cache-control': 'private, max-age=86400',
  }
  const url = new URL(req.url ?? '/', 'http://x')
  if (url.searchParams.get('download') === '1') head['content-disposition'] = `attachment; filename="${basename(path).replace(/"/g, '')}"`
  const m = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range ?? ''))
  if (m !== null && !(m[1] === '' && m[2] === '')) {
    let start = m[1] === '' ? Math.max(0, size - Number(m[2])) : Number(m[1])
    const end = m[1] === '' || m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1)
    if (!(start <= end && start < size)) {
      res.writeHead(416, { 'content-range': `bytes */${size}` })
      return res.end()
    }
    res.writeHead(206, { ...head, 'content-length': end - start + 1, 'content-range': `bytes ${start}-${end}/${size}` })
    return createReadStream(path, { start, end }).on('error', () => res.destroy()).pipe(res)
  }
  res.writeHead(200, { ...head, 'content-length': size })
  createReadStream(path).on('error', () => res.destroy()).pipe(res)
}

// ── ComfyUI client ──────────────────────────────────────────────────────────
async function comfy(path, init = {}, timeout = 15000) {
  const res = await fetch(COMFY + path, { ...init, signal: AbortSignal.timeout(timeout) })
  const text = await res.text()
  let body
  try {
    body = text === '' ? {} : JSON.parse(text)
  } catch {
    body = { raw: text }
  }
  if (!res.ok) {
    const err = new Error(comfyErrorText(body) || `ComfyUI ${res.status}`)
    err.details = body
    throw err
  }
  return body
}

function comfyErrorText(body) {
  if (body?.error?.message === undefined) return body?.raw?.slice(0, 300)
  const nodeErrors = Object.entries(body.node_errors ?? {}).map(([id, e]) =>
    `node ${id} (${e.class_type}): ${(e.errors ?? []).map((x) => x.details || x.message).join('; ')}`)
  return [body.error.message, ...nodeErrors].join(' — ')
}

const uploadCache = new Map()

/** Upload a local file into ComfyUI's input folder; content-hashed, so repeats are free. */
async function uploadToComfy(localPath) {
  const data = await readFile(localPath)
  const hash = createHash('sha1').update(data).digest('hex').slice(0, 16)
  const cached = uploadCache.get(hash)
  if (cached !== undefined) return cached
  const fileName = `gen_${hash}${extname(localPath).toLowerCase() || '.png'}`
  const form = new FormData()
  form.append('image', new Blob([data]), fileName)
  form.append('overwrite', 'true')
  const out = await comfy('/upload/image', { method: 'POST', body: form }, 120000)
  const value = out.subfolder ? `${out.subfolder}/${out.name}` : out.name
  uploadCache.set(hash, value)
  return value
}

/** rel is '<skill>/workflows/<file>': bundled as workflows/<skill>/<file>. */
async function loadWorkflow(rel) {
  const [skill, , file] = rel.split('/')
  const bundled = join(PKG_DIR, 'workflows', skill, file)
  // A skills folder overrides the bundled copy, file by file: a tool with no skill there
  // (FLUX.2, Ideogram 4) still runs from the workflow shipped with the plugin.
  const own = CONFIG.skillsDir ? join(CONFIG.skillsDir, rel) : null
  return JSON.parse(await readFile(own !== null && existsSync(own) ? own : bundled, 'utf8'))
}

// ── job store ───────────────────────────────────────────────────────────────
class Store {
  jobs = []
  #timer = null
  #waiters = new Map() // job id -> [resolve], settled when the job reaches a final state

  async load() {
    try {
      this.jobs = JSON.parse(await readFile(JOBS_FILE, 'utf8'))
    } catch {
      this.jobs = []
    }
  }

  save() {
    clearTimeout(this.#timer)
    this.#timer = setTimeout(async () => {
      const tmp = JOBS_FILE + '.tmp'
      await writeFile(tmp, JSON.stringify(this.jobs.slice(0, MAX_JOBS)))
      await rename(tmp, JOBS_FILE)
    }, 300)
  }

  get(id) {
    return this.jobs.find((job) => job.id === id)
  }

  add(job) {
    this.jobs.unshift(job)
    this.save()
  }

  patch(job, fields) {
    Object.assign(job, fields, { updatedAt: Date.now() })
    this.save()
    if (!ACTIVE.has(job.status)) {
      const waiting = this.#waiters.get(job.id)
      this.#waiters.delete(job.id)
      for (const resolve of waiting ?? []) resolve(job)
    }
  }

  /** Resolves with the job once it is done, failed or cancelled. */
  settled(job) {
    if (!ACTIVE.has(job.status)) return Promise.resolve(job)
    return new Promise((resolve) => {
      const list = this.#waiters.get(job.id) ?? []
      list.push(resolve)
      this.#waiters.set(job.id, list)
    })
  }
}

const ACTIVE = new Set(['submitting', 'queued', 'running'])

/** Can this account write under `home` (its cache folder when there is one)? */
function writable(home) {
  for (const dir of [join(home, '.cache'), home]) {
    if (!existsSync(dir)) continue
    try {
      accessSync(dir, fsConstants.W_OK)
      return true
    } catch {
      return false
    }
  }
  return false
}

/**
 * The environment of the Kokoro process. On a desktop it is the user's own, so
 * uv reuses its cache, its Pythons and the model files already downloaded. When
 * HOME is read-only (a dsh service account) the process gets `ownHome` instead.
 * uv's directory goes first on PATH when uv was found by absolute path (a bare
 * name leaves PATH alone: never the working directory).
 */
export function kokoroEnv(uv, ownHome, base = process.env) {
  const env = { ...base, UV_NO_PROGRESS: '1' }
  if (isAbsolute(uv)) env.PATH = `${dirname(uv)}:${base.PATH ?? ''}`
  if (!writable(base.HOME || HOME)) env.HOME = ownHome
  return env
}

/** uv runs the script from its committed lock only (`--frozen`): nothing is resolved at run
 *  time, so after the first run the tool needs no network. */
export function kokoroArgs(script, input, out) {
  return ['run', '--script', '--frozen', script, '--text', input.prompt, '--out', out,
    '--voice', String(input.params.voice || 'af_heart'), '--speed', String(Number(input.params.speed) || 1)]
}

/** The model an LLM request names: the page's choice for this request, else the
 *  configured default, else '' (no `model` field: a one-model server picks its own). */
export function pickLlmModel(raw) {
  const chosen = typeof raw === 'string' ? raw.trim().slice(0, 120) : ''
  return chosen !== '' ? chosen : LLM_MODEL
}

export function apply(ctx) {
  for (const dir of [STATE_DIR, UPLOAD_DIR, OUT_DIR, CANVAS_DIR]) mkdirSync(dir, { recursive: true })
  // Hosts dsh was told to trust (--trusted-host), read when a request is served,
  // never once here: a service may not exist yet when this plugin applies, and
  // dsh carries them in `webStartup` (newer) and `webRuntime` (0.2.0, plus LAN
  // addresses). Both lists are ones the user declared, so they are merged.
  // (Reported and first fixed in wizardeur/dsh-generative.)
  const trustedHosts = () => {
    const hosts = []
    for (const service of ['webStartup', 'webRuntime']) {
      try {
        const list = ctx.get(service)?.trustedHosts
        if (Array.isArray(list)) hosts.push(...list.map(String))
      } catch {}
    }
    return hosts
  }
  const store = new Store()
  const clientId = randomUUID()
  const titles = new Map() // prompt_id -> { nodeId: title }
  const graphs = new Map() // prompt_id -> submitted graph, kept for one out-of-memory retry
  let ws = null
  let wsTimer = null
  let reconcileTimer = null
  let disposed = false
  let kokoroBusy = false
  const aborts = new Map() // job id -> AbortController for LLM jobs
  const flows = new Map() // canvas id -> { nodes: { [nodeId]: { state, error?, jobIds?, token } }, promises: {} }
  const ready = store.load().then(() => {
    // Jobs that were mid-flight when dsh restarted get reconciled against /history.
    for (const job of store.jobs) if (job.status === 'submitting') store.patch(job, { status: 'error', error: 'Interrupted by a dsh restart' })
    for (const job of store.jobs) if (!job.promptId && ACTIVE.has(job.status)) store.patch(job, { status: 'error', error: 'Interrupted by a dsh restart' })
    schedule()
  })

  // ── progress socket ──────────────────────────────────────────────────────
  function connectSocket() {
    if (disposed || ws !== null || typeof WebSocket === 'undefined') return
    try {
      ws = new WebSocket(`${COMFY.replace(/^http/, 'ws')}/ws?clientId=${clientId}`)
    } catch {
      ws = null
      return
    }
    ws.addEventListener('message', (event) => {
      if (typeof event.data !== 'string') return
      let msg
      try {
        msg = JSON.parse(event.data)
      } catch {
        return
      }
      const data = msg.data ?? {}
      const job = data.prompt_id ? store.jobs.find((j) => j.promptId === data.prompt_id) : undefined
      if (job === undefined) return
      if (msg.type === 'execution_start') {
        store.patch(job, { status: 'running', startedAt: job.startedAt ?? Date.now(), queuePos: 0 })
      } else if (msg.type === 'executing' && data.node) {
        const title = titles.get(job.promptId)?.[data.node] ?? data.node
        store.patch(job, { status: 'running', startedAt: job.startedAt ?? Date.now(), stage: title, progress: null, nodesDone: (job.nodesDone ?? 0) + 1 })
      } else if (msg.type === 'progress') {
        job.status = 'running'
        job.progress = { value: data.value, max: data.max }
        job.updatedAt = Date.now()
      } else if (msg.type === 'execution_success' || msg.type === 'execution_error' || msg.type === 'execution_interrupted') {
        reconcile()
      }
    })
    const drop = () => {
      ws = null
      if (!disposed) wsTimer = setTimeout(connectSocket, 5000)
    }
    ws.addEventListener('close', drop)
    ws.addEventListener('error', () => {
      try {
        ws?.close()
      } catch {}
    })
  }

  // ── reconcile ComfyUI jobs against /queue and /history ───────────────────
  let reconciling = false
  async function reconcile() {
    if (reconciling) return
    reconciling = true
    try {
      const active = store.jobs.filter((j) => j.promptId && (j.status === 'queued' || j.status === 'running'))
      if (active.length === 0) return
      const queue = await comfy('/queue')
      const running = new Set((queue.queue_running ?? []).map((q) => q[1]))
      const pending = (queue.queue_pending ?? []).slice().sort((a, b) => a[0] - b[0]).map((q) => q[1])
      for (const job of active) {
        if (running.has(job.promptId)) {
          if (job.status !== 'running') store.patch(job, { status: 'running', startedAt: job.startedAt ?? Date.now(), queuePos: 0 })
          continue
        }
        const pos = pending.indexOf(job.promptId)
        if (pos !== -1) {
          if (job.queuePos !== pos + 1) store.patch(job, { status: 'queued', queuePos: pos + 1 })
          continue
        }
        const hist = await comfy(`/history/${job.promptId}`)
        const entry = hist[job.promptId]
        if (entry === undefined) {
          if (Date.now() - job.createdAt > 60000) store.patch(job, { status: 'error', error: 'ComfyUI lost this job (server restarted?)' })
          continue
        }
        await finishComfyJob(job, entry)
      }
    } catch {
      // Box unreachable: leave jobs as they are and try again next tick.
    } finally {
      reconciling = false
    }
  }

  async function finishComfyJob(job, entry) {
    const status = entry.status ?? {}
    if (status.status_str === 'error') {
      const err = (status.messages ?? []).find((m) => m[0] === 'execution_error')?.[1]
      const interrupted = (status.messages ?? []).some((m) => m[0] === 'execution_interrupted')
      const graph = graphs.get(job.promptId)
      // Models left resident by the previous job (e.g. ACE-Step before TripoSplat)
      // can starve the next one; unload everything and retry that job once.
      if (!interrupted && graph !== undefined && !job.oomRetried && /out of memory|OutOfMemory/i.test(String(err?.exception_message ?? ''))) {
        try {
          await comfy('/free', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ unload_models: true, free_memory: true }) })
          const out = await comfy('/prompt', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ prompt: graph, client_id: clientId }) }, 60000)
          titles.set(out.prompt_id, titles.get(job.promptId))
          graphs.set(out.prompt_id, graph)
          titles.delete(job.promptId)
          graphs.delete(job.promptId)
          store.patch(job, { status: 'queued', promptId: out.prompt_id, oomRetried: true, stage: 'Retrying after freeing VRAM', progress: null, queuePos: null })
          return
        } catch {}
      }
      graphs.delete(job.promptId)
      store.patch(job, {
        status: interrupted ? 'cancelled' : 'error',
        error: interrupted ? 'Cancelled' : err ? `${err.node_type ?? ''}: ${err.exception_message ?? 'failed'}`.trim() : 'Failed',
        finishedAt: Date.now(),
      })
      titles.delete(job.promptId)
      return
    }
    const items = []
    const texts = []
    for (const [nodeId, out] of Object.entries(entry.outputs ?? {})) {
      for (const value of Object.values(out)) {
        if (!Array.isArray(value)) continue
        for (const item of value) {
          if (typeof item === 'string' && item.trim() !== '') texts.push(item.trim())
          if (item && typeof item === 'object' && typeof item.filename === 'string' && item.type === 'output') items.push({ nodeId, ...item })
        }
      }
    }
    const tool = toolById(job.tool)
    if (tool?.output === 'text') {
      titles.delete(job.promptId)
      graphs.delete(job.promptId)
      store.patch(job, texts.length > 0
        ? { status: 'done', text: texts.join('\n\n'), finishedAt: Date.now(), progress: null, stage: null }
        : { status: 'error', error: 'No speech found', finishedAt: Date.now() })
      return
    }
    const day = new Date().toISOString().slice(0, 10)
    const dir = join(OUT_DIR, day)
    mkdirSync(dir, { recursive: true })
    const outputs = []
    for (const item of items) {
      const q = new URLSearchParams({ filename: item.filename, subfolder: item.subfolder ?? '', type: 'output' })
      try {
        const res = await fetch(`${COMFY}/view?${q}`, { signal: AbortSignal.timeout(300000) })
        if (!res.ok) continue
        const local = join(dir, `${job.id.slice(0, 8)}_${item.filename}`)
        await writeFile(local, Buffer.from(await res.arrayBuffer()))
        if (AUDIO_LEVEL && tool?.loudness && kindOf(local) === 'audio') await levelAudio(local, tool.loudness)
        outputs.push({ path: local, name: item.filename, kind: kindOf(local), node: titles.get(job.promptId)?.[item.nodeId] ?? item.nodeId })
      } catch {}
    }
    titles.delete(job.promptId)
    graphs.delete(job.promptId)
    store.patch(job, outputs.length > 0
      ? { status: 'done', outputs, finishedAt: Date.now(), progress: null, stage: null }
      : { status: 'error', error: 'Finished without output files', finishedAt: Date.now() })
  }

  function schedule() {
    clearInterval(reconcileTimer)
    reconcileTimer = setInterval(() => {
      if (store.jobs.some((j) => j.promptId && (j.status === 'queued' || j.status === 'running'))) {
        connectSocket()
        reconcile()
      }
    }, 2500)
  }

  // ── run ──────────────────────────────────────────────────────────────────
  async function submitComfy(job, tool, input) {
    try {
      const plan = tool.build(input)
      const prompt = await loadWorkflow(plan.workflow)
      if (VIDEO_UNET === 'gguf') adaptVideoUnet(prompt)
      for (const [nodeId, node] of Object.entries(plan.nodes ?? {})) prompt[nodeId] = structuredClone(node)
      for (const [nodeId, key, value] of plan.set) {
        if (prompt[nodeId] === undefined) throw new Error(`workflow ${plan.workflow} has no node ${nodeId}`)
        prompt[nodeId].inputs[key] = value
      }
      for (const [nodeId, key, local] of plan.images) {
        if (prompt[nodeId] === undefined) throw new Error(`workflow ${plan.workflow} has no node ${nodeId}`)
        prompt[nodeId].inputs[key] = await uploadToComfy(local)
      }
      const names = {}
      for (const [id, node] of Object.entries(prompt)) names[id] = node._meta?.title ?? node.class_type
      connectSocket()
      // ComfyUI applies /free between prompts, so a running job is not disturbed.
      if (plan.freeFirst) await comfy('/free', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ unload_models: true, free_memory: true }) })
      const out = await comfy('/prompt', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ prompt, client_id: clientId }) }, 60000)
      if (job.status === 'cancelled') {
        // Cancelled while it was uploading: take it straight back off the queue.
        await comfy('/queue', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ delete: [out.prompt_id] }) }).catch(() => {})
        return
      }
      titles.set(out.prompt_id, names)
      graphs.set(out.prompt_id, prompt)
      store.patch(job, { status: 'queued', promptId: out.prompt_id, workflow: plan.workflow, nodeCount: Object.keys(prompt).length, queuePos: null })
    } catch (error) {
      if (job.status !== 'cancelled') store.patch(job, { status: 'error', error: String(error?.message ?? error), finishedAt: Date.now() })
    }
  }

  async function runKokoro(job, input) {
    while (kokoroBusy) await new Promise((r) => setTimeout(r, 500))
    kokoroBusy = true
    store.patch(job, { status: 'running', startedAt: Date.now(), stage: 'Synthesising on CPU' })
    const dir = join(OUT_DIR, new Date().toISOString().slice(0, 10))
    mkdirSync(dir, { recursive: true })
    const out = join(dir, `${job.id.slice(0, 8)}_kokoro_${input.params.voice || 'af_heart'}.wav`)
    const args = kokoroArgs(KOKORO, input, out)
    const env = kokoroEnv(UV, KOKORO_HOME)
    if (env.HOME === KOKORO_HOME) mkdirSync(KOKORO_HOME, { recursive: true })
    await new Promise((resolve) => {
      let stderr = ''
      const child = spawn(UV, args, { stdio: ['ignore', 'ignore', 'pipe'], env })
      job.pid = child.pid
      child.stderr.on('data', (d) => {
        stderr = (stderr + d).slice(-2000)
      })
      child.on('error', (e) => {
        // A missing binary reports itself as a bare "spawn uv ENOENT": name what was looked for.
        const error = e.code === 'ENOENT' ? `uv not found (looked for ${UV}): install uv for the account dsh runs as` : String(e.message)
        store.patch(job, { status: 'error', error, finishedAt: Date.now() })
        resolve()
      })
      child.on('close', async (code) => {
        delete job.pid
        // The first error stands: the close event after a failed spawn carries only an exit code.
        if (job.status === 'cancelled' || job.status === 'error') return resolve()
        if (code === 0 && existsSync(out) && AUDIO_LEVEL) await levelAudio(out, toolById('kokoro').loudness)
        if (code === 0 && existsSync(out)) store.patch(job, { status: 'done', outputs: [{ path: out, name: basename(out), kind: 'audio' }], finishedAt: Date.now(), stage: null })
        else store.patch(job, { status: 'error', error: stderr.trim().split('\n').pop() || `kokoro exited ${code}`, finishedAt: Date.now() })
        resolve()
      })
    })
    kokoroBusy = false
  }

  async function runLlm(job, input) {
    const abort = new AbortController()
    aborts.set(job.id, abort)
    store.patch(job, { status: 'running', startedAt: Date.now(), stage: 'Writing' })
    try {
      const [, task] = LLM_PRESETS[input.params.preset] ?? LLM_PRESETS.image
      const extra = String(input.params.instruction ?? '').trim()
      const system = [task || 'Follow the instruction. Output only the result, no preamble.', extra].filter(Boolean).join('\n\nAlso: ')
      const user = input.prompt === '' ? 'Use the attached image(s).' : input.prompt
      const raw = await chat({ system, user, images: input.refs, maxTokens: 1200, signal: abort.signal, model: input.llmModel })
      const text = stripChatter(raw)
      if (text === '') throw new Error('The LLM returned nothing')
      store.patch(job, { status: 'done', text, finishedAt: Date.now(), stage: null })
    } catch (error) {
      if (job.status !== 'cancelled') store.patch(job, { status: 'error', error: String(error?.message ?? error), finishedAt: Date.now() })
    } finally {
      aborts.delete(job.id)
    }
  }

  /**
   * Queue a tool. `tags` ({ canvasId, nodeId }) mark jobs that a canvas flow
   * started, so the canvas can show them on their node.
   */
  async function run(body, tags = {}) {
    const tool = toolById(body.tool)
    if (tool === undefined) throw new Error('unknown tool')
    const prompt = String(body.prompt ?? '').trim()
    if (tool.promptOptional) {
      if (prompt === '' && !(Array.isArray(body.refs) && body.refs.length > 0)) throw new Error(`${tool.label} needs some input text or an image`)
    } else if (!tool.noPrompt && prompt === '') throw new Error('Write a prompt first')
    const refs = []
    for (const raw of Array.isArray(body.refs) ? body.refs : []) {
      const path = await ownedPath(raw)
      if (path === null) throw new Error(`reference not found: ${raw}`)
      refs.push(path)
    }
    const min = tool.refs?.min ?? 0
    const max = tool.refs?.max ?? 0
    if (refs.length < min) throw new Error(`${tool.label} needs ${min === 1 ? 'a reference' : `${min} references`}`)
    if (refs.length > max) refs.length = max
    // Only tools that declare their files wait on the check (Kokoro and the LLM never do).
    const lacking = tool.models ? (await missingModels())[tool.id] : undefined
    if (lacking) throw new Error(`${tool.label} needs these files on your ComfyUI, which does not have them: ${lacking.join(', ')}`)
    const params = { ...(body.params ?? {}) }
    const count = Math.max(1, Math.min(4, Number(params.count) || 1))
    seedFor(params.seed) // a typed seed outside the range is refused here, before any job exists
    const llmModel = pickLlmModel(body.llmModel)
    const batchId = randomUUID()
    const jobs = []
    for (let i = 0; i < count; i++) {
      const p = { ...params }
      p.seed = seedFor(p.seed, i)
      const job = {
        id: randomUUID(), batchId, tool: tool.id, cat: tool.cat, label: tool.label, prompt, params: p, refs,
        status: 'submitting', createdAt: Date.now(), updatedAt: Date.now(), eta: tool.eta, outputs: [], favorite: false,
        ...(tags.canvasId ? { canvasId: tags.canvasId, nodeId: tags.nodeId } : {}),
      }
      store.add(job)
      jobs.push(job)
    }
    for (const job of jobs) {
      const input = { prompt, params: job.params, refs, llmModel }
      if (tool.runner === 'kokoro') runKokoro(job, input)
      else if (tool.runner === 'llm') runLlm(job, input)
      else await submitComfy(job, tool, input)
    }
    return jobs
  }

  async function cancel(job) {
    if (toolById(job.tool)?.runner) {
      if (job.pid) process.kill(job.pid)
      aborts.get(job.id)?.abort()
      store.patch(job, { status: 'cancelled', error: 'Cancelled', finishedAt: Date.now() })
      return
    }
    if (job.status === 'queued') await comfy('/queue', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ delete: [job.promptId] }) }).catch(() => {})
    if (job.status === 'running') await comfy('/interrupt', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ prompt_id: job.promptId }) }).catch(() => {})
    store.patch(job, { status: 'cancelled', error: 'Cancelled', finishedAt: Date.now() })
  }

  async function remove(job) {
    if (ACTIVE.has(job.status)) await cancel(job)
    for (const out of job.outputs ?? []) await unlink(out.path).catch(() => {})
    store.jobs = store.jobs.filter((j) => j !== job)
    store.save()
  }

  async function enhance(body) {
    const tool = toolById(body.tool)
    if (tool === undefined) throw new Error('unknown tool')
    const refs = []
    for (const raw of Array.isArray(body.refs) ? body.refs : []) {
      const path = await ownedPath(typeof raw === 'string' ? raw : raw?.path)
      if (path !== null) refs.push({ path, kind: kindOf(path), name: typeof raw?.name === 'string' ? raw.name.slice(0, 80) : '' })
    }
    const input = { prompt: String(body.prompt ?? ''), params: body.params && typeof body.params === 'object' ? body.params : {}, refs }
    const req = enhanceRequest(tool, input)
    const raw = await chat({ system: req.system, user: req.user, images: req.images.map((r) => r.path), maxTokens: req.maxTokens, model: body.llmModel })
    return finishEnhance(tool, input, req.info, raw)
  }

  /** One chat completion on the configured OpenAI-compatible server, images attached when it takes them. */
  async function chat({ system, user, images: paths = [], maxTokens = 800, signal, model: raw }) {
    const model = pickLlmModel(raw)
    const images = []
    for (const path of paths) {
      if (kindOf(path) !== 'image') continue
      const info = await stat(path).catch(() => null)
      if (info === null || info.size > 12 * 1024 * 1024) continue
      const mime = TYPES[extname(path).toLowerCase()] ?? 'image/png'
      images.push({ type: 'image_url', image_url: { url: `data:${mime};base64,${(await readFile(path)).toString('base64')}` } })
    }
    const ask = (withImages) => llmPost({
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: withImages ? [...images, { type: 'text', text: user }] : user },
      ],
      max_tokens: maxTokens,
    }, signal, model)
    let res = await ask(images.length > 0)
    // A text-only model rejects image parts; retry without them rather than fail.
    if (!res.ok && images.length > 0) res = await ask(false)
    if (!res.ok) throw new Error(`Prompt helper unavailable (the LLM server answered ${res.status}${model ? ` for ${model}` : ''})`)
    const data = await res.json()
    const text = String(data.choices?.[0]?.message?.content ?? '')
    if (text.trim() === '') throw new Error(emptyAnswer(model))
    return text
  }

  /** An empty answer, said with what was asked: some servers (vLLM) answer a request
   *  without a model with 200 and an empty message. */
  function emptyAnswer(model) {
    return model
      ? `The LLM returned nothing (model ${model})`
      : 'The LLM returned nothing and no model is chosen: pick one next to Enhance, or set llmModel (GENERATIVE_LLM_MODEL)'
  }

  /** POST to the LLM server's chat completions, naming `model` when there is one; thinking
   *  off, as the answers are short and direct. A timeout names the server it waited on, so
   *  it can be told apart from other services on the same box. */
  function llmPost(body, signal, model = '', timeout = 180000) {
    const limit = AbortSignal.timeout(timeout)
    return fetch(`${LLM}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      signal: signal ? AbortSignal.any([signal, limit]) : limit,
      body: JSON.stringify({ temperature: 0.6, chat_template_kwargs: { enable_thinking: false }, ...(model ? { model } : {}), ...body }),
    }).catch((error) => {
      if (error?.name === 'TimeoutError' || (limit.aborted && !signal?.aborted)) throw new Error(`timeout: ${LLM} (no answer within ${timeout} ms)`)
      throw error
    })
  }

  /** The models the LLM server lists (`GET <llmUrl>/models`). A server that is down, slow
   *  or failing gives an empty list: the page then shows no picker. */
  async function llmModels() {
    try {
      const res = await fetch(`${LLM}/models`, { signal: AbortSignal.timeout(4000) })
      if (!res.ok) return []
      const data = await res.json()
      const list = Array.isArray(data?.data) ? data.data : []
      return [...new Set(list.map((m) => String(m?.id ?? '').trim().slice(0, 120)).filter((id) => id !== ''))].sort().slice(0, 100)
    } catch {
      return []
    }
  }

  /**
   * Tools whose declared model files (`models` in tools.js) ComfyUI does not
   * have: { toolId: ['folder/file', ...] }. ComfyUI's lists are kept for a
   * minute. While ComfyUI is unreachable nothing is reported missing (unknown
   * is not missing), so an outage never hides a tool.
   */
  let modelCheck = { at: 0, missing: {} }
  async function missingModels() {
    if (Date.now() - modelCheck.at < 60000) return modelCheck.missing
    const folders = new Map()
    for (const tool of TOOLS) for (const folder of Object.keys(tool.models ?? {})) folders.set(folder, null)
    try {
      await Promise.all([...folders.keys()].map(async (folder) => {
        const list = await comfy(`/models/${encodeURIComponent(folder)}`, {}, 4000)
        // Exact names, subfolder included: that is what ComfyUI's loaders validate against.
        folders.set(folder, new Set((Array.isArray(list) ? list : []).map((f) => String(f).replaceAll('\\', '/'))))
      }))
    } catch {
      modelCheck = { at: Date.now() - 50000, missing: {} } // try again in ~10 s
      return modelCheck.missing
    }
    const missing = {}
    for (const tool of TOOLS) {
      const lacking = Object.entries(tool.models ?? {}).flatMap(([folder, files]) => files.filter((f) => !folders.get(folder).has(f)).map((f) => `${folder}/${f}`))
      if (lacking.length > 0) missing[tool.id] = lacking
    }
    modelCheck = { at: Date.now(), missing }
    return missing
  }

  /** The model guide an LLM builds boards from, without tools it could not run. */
  async function guideForLlm() {
    return modelGuide(TEMPLATES, new Set(Object.keys(await missingModels())))
  }

  /**
   * Improve on a canvas text box: the text is rewritten for the input it
   * feeds. A model's main prompt gets that model's own format (enhance);
   * lyrics, LLM input and unwired text get a plain rewrite.
   */
  async function improve(body) {
    const text = String(body.text ?? '').trim()
    if (text === '') throw new Error('Write something first; Improve rewrites it')
    const tool = body.tool ? toolById(String(body.tool)) : undefined
    const port = String(body.port || 'text')
    if (tool !== undefined && tool.runner !== 'llm' && port === 'text') {
      const out = await enhance({ tool: tool.id, prompt: text, params: body.params, refs: body.refs, llmModel: body.llmModel })
      return { text: out.prompt, params: out.params ?? null, for: tool.label }
    }
    const req = improveRequest({ text, port, toLlm: tool?.runner === 'llm' })
    const raw = await chat({ system: req.system, user: req.user, maxTokens: req.maxTokens, model: body.llmModel })
    return { text: stripChatter(raw), params: null, for: port === 'lyrics' ? 'lyrics' : tool?.label ?? null }
  }

  /** A board title from a request, for when the LLM gives none: its first clause, up to ~6 words. */
  function titleOf(request) {
    const words = request.split(/[.!?\n,;:]/)[0].trim().split(/\s+/).slice(0, 6).join(' ')
    const title = words.replace(/^(please|can you|could you|make|create|build|i want|give me)\s+/i, '').replace(/^(a|an|the)\s+/i, '')
      .replace(/(\s+(and|or|with|then|of|to|for|a|an|the|in|on|my))+$/i, '')
    return title ? title[0].toUpperCase() + title.slice(1) : 'Untitled canvas'
  }

  /** Model and LLM nodes downstream of `ids`, the ids included: what a change there makes stale. */
  function downstreamRunnable(board, ids) {
    const seen = new Set(ids)
    const queue = [...ids]
    while (queue.length > 0) {
      const id = queue.shift()
      for (const w of board.wires) if (w.from === id && !seen.has(w.to)) {
        seen.add(w.to)
        queue.push(w.to)
      }
    }
    return board.nodes.filter((n) => seen.has(n.id) && (n.type === 'model' || n.type === 'llm')).map((n) => n.id)
  }

  /**
   * The canvas Ask bar: the configured LLM turns a request into board
   * changes through one tool (change_board), applied by buildCanvas. When the
   * builder warns, the LLM gets up to two more turns to fix it. Without a
   * canvasId a new canvas is made. With `run`, the changed part then runs.
   */
  async function askCanvas(body, signal) {
    const request = String(body.request ?? '').trim().slice(0, 4000)
    if (request === '') throw new Error('Describe what you want on the board')
    let canvasId = body.canvasId ? String(body.canvasId) : null
    if (canvasId !== null && !existsSync(canvasFile(canvasId))) throw new Error('unknown canvas')
    const board = canvasId === null ? null : await summarize(canvasId)
    const model = pickLlmModel(body.llmModel)
    const messages = askMessages({ guide: await guideForLlm(), board, request })
    const list = (v) => (Array.isArray(v) ? v : [])
    const touched = new Set()
    let last = null
    let created = false
    let added = 0
    let say = ''
    let reply = ''
    for (let turn = 0; turn < 3; turn++) {
      const res = await llmPost({ messages, tools: [BOARD_TOOL], max_tokens: 6000, temperature: 0.3 }, signal, model, 240000)
      if (!res.ok) throw new Error(`LLM unavailable (the server answered ${res.status}${model ? ` for ${model}` : ''})`)
      const msg = (await res.json()).choices?.[0]?.message
      if (!msg) throw new Error(emptyAnswer(model))
      // A first answer with neither a change nor a word is a failed request, not a choice.
      if (turn === 0 && !msg.tool_calls?.length && !String(msg.content ?? '').trim()) throw new Error(emptyAnswer(model))
      const call = msg.tool_calls?.[0]
      if (!call) {
        reply = plainReply(stripChatter(msg.content))
        break
      }
      messages.push({ role: 'assistant', content: msg.content ?? '', tool_calls: [call] })
      let args = null
      try {
        args = JSON.parse(call.function?.arguments || '{}')
      } catch {}
      if (args === null || typeof args !== 'object') {
        messages.push({ role: 'tool', tool_call_id: call.id, content: 'Error: the arguments were not valid JSON. Call change_board again.' })
        continue
      }
      signal?.throwIfAborted()
      let result
      try {
        result = await buildCanvas({
          canvasId: canvasId ?? undefined, name: args.name || (canvasId === null ? titleOf(request) : undefined), focus: false,
          nodes: list(args.add_nodes), edges: list(args.connect), update: list(args.update), remove: list(args.remove), disconnect: list(args.disconnect),
        })
      } catch (error) {
        messages.push({ role: 'tool', tool_call_id: call.id, content: `Error: ${error?.message ?? error}` })
        continue
      }
      if (canvasId === null) created = result.created
      canvasId = result.canvasId
      last = result
      added += result.added
      for (const id of Object.values(result.nodes)) touched.add(id)
      for (const u of list(args.update)) touched.add(result.nodes[u?.node] ?? String(u?.node))
      say = String(args.say ?? '').trim() || say
      const fixable = result.missing.filter((m) => !m.includes('the user has to drop a file'))
      if (result.warnings.length === 0 && fixable.length === 0) break
      messages.push({ role: 'tool', tool_call_id: call.id, content: followUp(result) })
    }
    if (last === null) return { canvasId, changed: false, reply: reply || 'The LLM did not change the board.' }
    let run = null
    if (body.run) {
      const now = await summarize(canvasId)
      const targets = created ? [] : downstreamRunnable(now, [...touched])
      run = created || targets.length > 0
        ? await runFlow({ canvasId, targets, llmModel: body.llmModel }).then(() => 'started', (e) => `not started: ${e?.message ?? e}`)
        : 'nothing changed that runs'
    }
    return {
      canvasId, created, name: last.name, changed: true, added,
      // Local models often skip `say`; fall back to a plain account of the change.
      say: say || reply || `${created ? 'Built' : 'Changed'} “${last.name}”${added ? `: ${added} node${added === 1 ? '' : 's'} added` : ''}.`,
      warnings: last.warnings, missing: last.missing, run, updatedAt: last.updatedAt,
    }
  }

  // ── last frame of a video (Extend, and video → image wires) ──────────────
  const frameJobs = new Map()
  async function lastFrame(videoPath) {
    const info = await stat(videoPath)
    const key = createHash('sha1').update(`${videoPath}:${info.mtimeMs}:${info.size}`).digest('hex').slice(0, 20)
    const out = join(UPLOAD_DIR, `lastframe_${key}.png`)
    if (existsSync(out)) return out
    if (!frameJobs.has(out)) {
      frameJobs.set(out, new Promise((resolve, reject) => {
        const tmp = `${out}.tmp.png`
        let stderr = ''
        // Decode only the last half second and keep overwriting one image: the final write is the last frame.
        const child = spawn('ffmpeg', ['-v', 'error', '-sseof', '-0.5', '-i', videoPath, '-update', '1', '-y', tmp], { stdio: ['ignore', 'ignore', 'pipe'] })
        child.stderr.on('data', (d) => {
          stderr = (stderr + d).slice(-800)
        })
        child.on('error', (e) => reject(new Error(e.code === 'ENOENT' ? 'ffmpeg is not installed on the dsh machine' : String(e.message))))
        child.on('close', async (code) => {
          if (code === 0 && existsSync(tmp)) {
            await rename(tmp, out)
            resolve(out)
          } else reject(new Error(`could not read the last frame: ${stderr.trim().split('\n').pop() || `ffmpeg exited ${code}`}`))
        })
      }).finally(() => frameJobs.delete(out)))
    }
    return frameJobs.get(out)
  }

  // ── canvases ─────────────────────────────────────────────────────────────
  // Every write bumps `updatedAt`, which doubles as the revision: the page
  // saves with the revision it loaded (`base`) and gets a 409 when an
  // assistant changed the canvas in between, so neither overwrites the other.
  const canvasFile = (id) => {
    if (typeof id !== 'string' || !CANVAS_ID.test(id)) throw new Error('bad canvas id')
    return join(CANVAS_DIR, `${id}.json`)
  }
  const revs = new Map() // canvas id -> updatedAt of the stored file
  const locks = new Map() // canvas id -> tail of its write queue
  let focus = { id: null, at: 0, by: null }

  function withLock(id, fn) {
    const next = (locks.get(id) ?? Promise.resolve()).catch(() => {}).then(fn)
    locks.set(id, next)
    next.catch(() => {}).finally(() => {
      if (locks.get(id) === next) locks.delete(id)
    })
    return next
  }

  async function readCanvas(id) {
    const file = canvasFile(id)
    if (!existsSync(file)) throw new Error(`no canvas ${id}`)
    const doc = JSON.parse(await readFile(file, 'utf8'))
    doc.nodes = Array.isArray(doc.nodes) ? doc.nodes : []
    doc.edges = Array.isArray(doc.edges) ? doc.edges : []
    revs.set(id, doc.updatedAt ?? 0)
    return doc
  }

  async function revOf(id) {
    if (revs.has(id)) return revs.get(id)
    try {
      return (await readCanvas(id)).updatedAt ?? 0
    } catch {
      return 0
    }
  }

  async function listCanvases() {
    const names = (await readdir(CANVAS_DIR).catch(() => [])).filter((n) => n.endsWith('.json'))
    const out = []
    for (const name of names) {
      try {
        const doc = JSON.parse(await readFile(join(CANVAS_DIR, name), 'utf8'))
        out.push({ id: doc.id, name: doc.name, updatedAt: doc.updatedAt, createdAt: doc.createdAt, nodeCount: (doc.nodes ?? []).length })
      } catch {}
    }
    return out.sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))
  }

  async function saveCanvas(doc, base) {
    if (!doc || typeof doc !== 'object') throw new Error('no canvas')
    const file = canvasFile(doc.id)
    return withLock(doc.id, async () => {
      const current = existsSync(file) ? await revOf(doc.id) : 0
      if (base !== undefined && base !== null && current !== 0 && Number(base) !== current) {
        const error = new Error('The canvas changed elsewhere (an assistant edited it)')
        error.status = 409
        error.rev = current
        throw error
      }
      const saved = await writeCanvas(doc, current)
      return { ok: true, updatedAt: saved.updatedAt }
    })
  }

  /** Write a canvas as is; callers hold its lock. */
  async function writeCanvas(doc, current = 0) {
    const file = canvasFile(doc.id)
    const clean = {
      id: doc.id,
      name: String(doc.name ?? 'Untitled canvas').slice(0, 120),
      createdAt: Number(doc.createdAt) || Date.now(),
      updatedAt: Math.max(Date.now(), current + 1),
      viewport: doc.viewport && typeof doc.viewport === 'object' ? doc.viewport : { x: 0, y: 0, zoom: 1 },
      nodes: Array.isArray(doc.nodes) ? doc.nodes.slice(0, 400) : [],
      edges: Array.isArray(doc.edges) ? doc.edges.slice(0, 1600) : [],
    }
    const text = JSON.stringify(clean)
    if (text.length > MAX_CANVAS_BYTES) throw new Error('canvas too large')
    await writeFile(`${file}.tmp`, text)
    await rename(`${file}.tmp`, file)
    revs.set(clean.id, clean.updatedAt)
    return clean
  }

  /** Make or change a canvas from a description (see lib/builder.js). */
  async function buildCanvas(body) {
    const creating = body.canvasId === undefined || body.canvasId === null || body.canvasId === ''
    const id = creating ? `cv-${Date.now().toString(36)}-${randomUUID().slice(0, 6)}` : String(body.canvasId)
    canvasFile(id)
    return withLock(id, async () => {
      const doc = creating
        ? { id, name: 'Untitled canvas', createdAt: Date.now(), viewport: { x: 0, y: 0, zoom: 1 }, nodes: [], edges: [] }
        : await readCanvas(id)
      if (body.name !== undefined && String(body.name).trim() !== '') doc.name = String(body.name).trim().slice(0, 120)
      const before = doc.nodes.length
      const result = await applyDescription(doc, body, { ownedPath, kindOf, templates: TEMPLATES })
      if (doc.nodes.length > 400) throw new Error('A canvas holds at most 400 nodes')
      // A board that was empty gets re-fitted by the page when it loads.
      if (before === 0 && doc.nodes.length > 0) doc.viewport = { x: 0, y: 0, zoom: 1 }
      const saved = await writeCanvas(doc, revs.get(id) ?? 0)
      if (body.focus !== false) focus = { id, at: Date.now(), by: 'assistant' }
      return {
        canvasId: id, name: saved.name, created: creating, updatedAt: saved.updatedAt,
        nodes: result.keys, added: result.added.length, warnings: result.warnings, missing: checkGraph(saved),
      }
    })
  }

  /** A canvas as an assistant reads it: plain nodes, wires, run status and results. */
  async function summarize(id) {
    const doc = await readCanvas(id)
    const states = flowState(id)
    const byId = new Map(doc.nodes.map((n) => [n.id, n]))
    const nodes = doc.nodes.map((node) => {
      const tool = node.type === 'gen' || node.type === 'llm' ? toolById(node.data?.tool) : undefined
      const ports = inputPortsOf(tool)
      const out = { id: node.id, type: node.type === 'gen' ? 'model' : node.type, label: nodeName(node) }
      if (node.type === 'gen') out.model = node.data?.tool ?? null
      if (node.type === 'prompt' || node.type === 'note') out.text = node.data?.text ?? ''
      if (node.type === 'ref') Object.assign(out, { file: node.data?.path ?? null, kind: node.data?.kind ?? 'image' })
      if (tool) {
        if (node.data?.prompt) out.prompt = node.data.prompt
        if (node.data?.params && Object.keys(node.data.params).length) out.settings = node.data.params
        const inputs = {}
        for (const p of ports) {
          const from = doc.edges.filter((e) => e.to === node.id && e.toPort === p.port && byId.has(e.from)).map((e) => e.from)
          inputs[`${p.port} (${p.label}, ${p.want}${p.required ? ', required' : ''})`] = from
        }
        out.inputs = inputs
        const mine = nodeJobs(id, node.id)
        const active = mine.find((j) => ACTIVE.has(j.status))
        const result = resultOf(id, node)
        const st = states[node.id]
        if (active) out.status = active.status === 'running' ? 'running' : 'queued'
        else if (st?.state === 'waiting') out.status = 'waiting for inputs'
        else if (st?.state === 'running') out.status = 'preparing'
        else if (st && ['error', 'skipped', 'cancelled'].includes(st.state) && (!result || st.at > (result.finishedAt ?? 0))) {
          out.status = st.state
          out.error = st.error
        } else out.status = result ? 'done' : (mine[0]?.status === 'error' ? 'error' : 'not run')
        if (out.status === 'error' && !out.error) out.error = mine[0]?.error
        if (result) out.result = result.text != null && !(result.outputs ?? []).length ? { text: result.text } : { files: (result.outputs ?? []).map((o) => o.path) }
      }
      out.output = outputKindOf(node)
      return out
    })
    return {
      id: doc.id, name: doc.name, updatedAt: doc.updatedAt, nodes,
      wires: doc.edges.filter((e) => byId.has(e.from) && byId.has(e.to)).map((e) => ({ from: e.from, to: e.to, input: e.toPort })),
      missing: checkGraph(doc),
    }
  }

  // ── canvas flows ─────────────────────────────────────────────────────────
  const RUNNABLE = new Set(['gen', 'llm'])

  function flowOf(canvasId) {
    let flow = flows.get(canvasId)
    if (flow === undefined) {
      flow = { nodes: {}, promises: {} }
      flows.set(canvasId, flow)
    }
    return flow
  }

  function nodeJobs(canvasId, nodeId) {
    return store.jobs.filter((j) => j.canvasId === canvasId && j.nodeId === nodeId)
  }

  /** The finished job a node hands downstream: its picked result, else the newest one. */
  function resultOf(canvasId, node) {
    const mine = nodeJobs(canvasId, node.id)
    const picked = node.data?.pick ? mine.find((j) => j.id === node.data.pick && j.status === 'done') : undefined
    if (picked) return picked
    const latest = mine[0]?.batchId
    return mine.find((j) => j.batchId === latest && j.status === 'done') ?? mine.find((j) => j.status === 'done') ?? null
  }

  /** What a source node gives an input that wants `want` (text, image, video or audio). */
  async function valueOf(canvasId, node, want) {
    const name = node.type === 'prompt' ? 'A prompt node' : node.type === 'ref' ? 'A reference node' : `"${toolById(node.data?.tool)?.label ?? 'node'}"`
    if (node.type === 'prompt') return { text: String(node.data?.text ?? '') }
    if (node.type === 'note') return { text: '' }
    let files
    if (node.type === 'ref') {
      const path = await ownedPath(node.data?.path)
      if (path === null) throw new Error(`${name} is empty: drop a file on it`)
      files = [{ path, kind: kindOf(path) }]
    } else {
      const job = resultOf(canvasId, node)
      if (job === null) throw new Error(`${name} has no result yet`)
      if (want === 'text') return { text: String(job.text ?? job.prompt ?? '') }
      files = job.outputs ?? []
    }
    if (want === 'text') throw new Error(`${name} does not give text`)
    const direct = files.find((o) => o.kind === want)
    if (direct) return { path: direct.path }
    const video = files.find((o) => o.kind === 'video')
    if (video && want === 'image') return { path: await lastFrame(video.path) }
    if (video && (want === 'audio')) return { path: video.path }
    throw new Error(`${name} has no ${want} to pass on`)
  }

  /** Prompt, params and reference paths for one runnable node, from its own data and its wires. */
  async function inputsOf(canvasId, graph, node, tool) {
    const byId = new Map(graph.nodes.map((n) => [n.id, n]))
    const incoming = graph.edges.filter((e) => e.to === node.id && byId.has(e.from))
      .sort((a, b) => (byId.get(a.from).y ?? 0) - (byId.get(b.from).y ?? 0))
    const params = { ...defaultsOf(tool), ...(node.data?.params ?? {}) }
    const texts = []
    const extra = {}
    const slots = []
    for (const e of incoming) {
      const src = byId.get(e.from)
      const textInput = (tool.textInputs ?? []).find((t) => t.port === e.toPort)
      if (e.toPort === 'text' || textInput) {
        const { text } = await valueOf(canvasId, src, 'text')
        if (text.trim() === '') continue
        if (textInput) (extra[textInput.param] ??= []).push(text.trim())
        else texts.push(text.trim())
      } else {
        const m = /^ref(\d+)$/.exec(String(e.toPort))
        if (m === null || Number(m[1]) >= (tool.refs?.max ?? 0)) continue
        slots[Number(m[1])] = (await valueOf(canvasId, src, tool.refs.accept)).path
      }
    }
    for (const [param, list] of Object.entries(extra)) params[param] = list.join('\n\n')
    for (let i = 0; i < (tool.refs?.min ?? 0); i++) {
      if (!slots[i]) throw new Error(`"${tool.label}" needs ${tool.refs.slots?.[i] ?? tool.refs.label ?? 'a reference'}: wire something into it`)
    }
    const own = String(node.data?.prompt ?? '').trim()
    return { prompt: [...texts, own].filter(Boolean).join('\n\n'), params, refs: slots.filter(Boolean) }
  }

  /**
   * Run canvas nodes. With `targets`, those nodes run plus any upstream node
   * that has no result yet; without, every generator on the board runs.
   * Independent branches go to ComfyUI together; a node starts once every
   * node it reads from has finished.
   */
  async function runFlow(body) {
    const canvasId = String(body.canvasId ?? '')
    canvasFile(canvasId)
    const source = body.graph && typeof body.graph === 'object' ? body.graph : await readCanvas(canvasId)
    const graph = {
      nodes: (Array.isArray(source.nodes) ? source.nodes : []).filter((n) => n && typeof n.id === 'string'),
      edges: (Array.isArray(source.edges) ? source.edges : []).filter((e) => e && typeof e.from === 'string' && typeof e.to === 'string'),
    }
    const byId = new Map(graph.nodes.map((n) => [n.id, n]))
    const flow = flowOf(canvasId)
    const busy = (id) => ['waiting', 'running'].includes(flow.nodes[id]?.state)
    const upstream = (id) => graph.edges.filter((e) => e.to === id).map((e) => e.from)
    const picked = new Set()
    if (Array.isArray(body.targets) && body.targets.length > 0) {
      const visit = (id, isTarget) => {
        const node = byId.get(id)
        if (node === undefined || picked.has(id) || !RUNNABLE.has(node.type)) return
        if (!isTarget && (busy(id) || resultOf(canvasId, node) !== null)) return
        picked.add(id)
        for (const from of upstream(id)) visit(from, false)
      }
      for (const id of body.targets) visit(String(id), true)
    } else {
      for (const node of graph.nodes) if (RUNNABLE.has(node.type)) picked.add(node.id)
    }
    for (const id of picked) {
      const tool = toolById(byId.get(id).data?.tool)
      if (tool === undefined) throw new Error('A node has no model selected')
      if (busy(id)) throw new Error(`"${tool.label}" is already running`)
    }
    // Topological order inside the picked set; anything left over sits on a loop.
    const order = []
    const left = new Set(picked)
    while (left.size > 0) {
      const ready = [...left].filter((id) => upstream(id).every((from) => !left.has(from)))
      if (ready.length === 0) throw new Error('The flow has a loop: remove a wire that feeds back')
      for (const id of ready) {
        left.delete(id)
        order.push(id)
      }
    }
    const token = randomUUID()
    for (const id of order) flow.nodes[id] = { state: 'waiting', token, at: Date.now() }
    const mark = (id, fields) => {
      if (flow.nodes[id]?.token === token) flow.nodes[id] = { ...flow.nodes[id], ...fields, at: Date.now() }
    }
    for (const id of order) {
      const deps = upstream(id).filter((from) => flow.promises[from] && (picked.has(from) || busy(from)))
      flow.promises[id] = (async () => {
        const ok = await Promise.all(deps.map((from) => flow.promises[from]))
        if (flow.nodes[id]?.token !== token || flow.nodes[id].state !== 'waiting') return false
        if (ok.some((v) => !v)) {
          mark(id, { state: 'skipped', error: 'An input before this node failed' })
          return false
        }
        const node = byId.get(id)
        const tool = toolById(node.data.tool)
        try {
          mark(id, { state: 'running' })
          const input = await inputsOf(canvasId, graph, node, tool)
          if (flow.nodes[id]?.token !== token || flow.nodes[id].state !== 'running') return false
          const jobs = await run({ tool: tool.id, prompt: input.prompt, params: input.params, refs: input.refs, llmModel: body.llmModel }, { canvasId, nodeId: id })
          mark(id, { jobIds: jobs.map((j) => j.id) })
          const done = await Promise.all(jobs.map((j) => store.settled(j)))
          if (flow.nodes[id]?.token === token && flow.nodes[id].state === 'cancelled') return false
          const good = done.some((j) => j.status === 'done')
          mark(id, good ? { state: 'done', error: null } : { state: done.every((j) => j.status === 'cancelled') ? 'cancelled' : 'error', error: done.find((j) => j.error)?.error ?? 'Failed' })
          return good
        } catch (error) {
          mark(id, { state: 'error', error: String(error?.message ?? error) })
          return false
        }
      })()
    }
    return flowState(canvasId)
  }

  function flowState(canvasId) {
    const flow = flows.get(canvasId)
    if (flow === undefined) return {}
    const out = {}
    for (const [id, s] of Object.entries(flow.nodes)) out[id] = { state: s.state, error: s.error ?? null, jobIds: s.jobIds ?? [], at: s.at }
    return out
  }

  async function stopFlow(canvasId) {
    const flow = flows.get(canvasId)
    if (flow === undefined) return
    for (const [id, s] of Object.entries(flow.nodes)) {
      if (s.state === 'waiting' || s.state === 'running') flow.nodes[id] = { ...s, state: 'cancelled', error: 'Stopped', at: Date.now() }
    }
    for (const job of store.jobs) if (job.canvasId === canvasId && ACTIVE.has(job.status)) await cancel(job)
  }

  async function status() {
    try {
      const [queue, stats] = await Promise.all([comfy('/queue', {}, 4000), comfy('/system_stats', {}, 4000)])
      const dev = stats.devices?.[0]
      return {
        online: true,
        comfy: COMFY,
        llm: { url: LLM, model: LLM_MODEL },
        videoUnet: VIDEO_UNET,
        missing: await missingModels(),
        running: (queue.queue_running ?? []).length,
        pending: (queue.queue_pending ?? []).length,
        gpu: dev ? { name: String(dev.name ?? '').replace(/^cuda:\d+\s*/, '').replace(/\s*:.*$/, ''), vramTotal: dev.vram_total, vramFree: dev.vram_free } : null,
      }
    } catch {
      return { online: false, comfy: COMFY, llm: { url: LLM, model: LLM_MODEL }, videoUnet: VIDEO_UNET, missing: {} }
    }
  }

  ctx.effect(() => () => {
    disposed = true
    clearInterval(reconcileTimer)
    clearTimeout(wsTimer)
    try {
      ws?.close()
    } catch {}
  }, 'dsh-generative: timers')

  ctx.effect(() => ctx.webServer.register({
    kind: 'prefix',
    path: '/generative',
    handler: async (req, res) => {
      if (!trusted(req, trustedHosts())) return json(res, 403, { error: 'forbidden' })
      await ready
      const url = new URL(req.url ?? '/', 'http://dsh.internal')
      const route = `${req.method} ${url.pathname}`
      try {
        switch (route) {
          case 'GET /generative/file': {
            const path = await ownedPath(url.searchParams.get('path'))
            return path === null ? json(res, 404, { error: 'not found' }) : serveFile(req, res, path)
          }
          case 'GET /generative/api/catalog':
            return json(res, 200, { ...publicCatalog(), templates: TEMPLATES, outDir: OUT_DIR })
          case 'GET /generative/api/status':
            return json(res, 200, await status())
          case 'GET /generative/api/jobs':
            return json(res, 200, { jobs: store.jobs, now: Date.now() })
          case 'POST /generative/api/run':
            return json(res, 200, { jobs: await run(await readJson(req)) })
          case 'POST /generative/api/upload': {
            const ext = extname(url.searchParams.get('name') ?? '').toLowerCase().replace(/[^.a-z0-9]/g, '') || '.png'
            const data = await readBody(req, MAX_UPLOAD)
            if (data.length === 0) throw new Error('empty upload')
            const hash = createHash('sha1').update(data).digest('hex').slice(0, 20)
            const path = join(UPLOAD_DIR, `${hash}${ext}`)
            if (!existsSync(path)) await writeFile(path, data)
            return json(res, 200, { path, kind: kindOf(path) })
          }
          case 'POST /generative/api/enhance':
            return json(res, 200, await enhance(await readJson(req)))
          case 'POST /generative/api/lastframe': {
            const path = await ownedPath((await readJson(req)).path)
            if (path === null || kindOf(path) !== 'video') throw new Error('not a video of yours')
            return json(res, 200, { path: await lastFrame(path), kind: 'image' })
          }
          case 'GET /generative/api/canvas/list':
            return json(res, 200, { canvases: await listCanvases() })
          case 'GET /generative/api/canvas/get': {
            const file = canvasFile(url.searchParams.get('id'))
            if (!existsSync(file)) return json(res, 404, { error: 'unknown canvas' })
            return json(res, 200, { canvas: await readCanvas(url.searchParams.get('id')) })
          }
          case 'POST /generative/api/canvas/save': {
            const body = await readJson(req)
            try {
              return json(res, 200, await saveCanvas(body.canvas, body.base))
            } catch (error) {
              if (error?.status === 409) return json(res, 409, { error: error.message, conflict: true, rev: error.rev })
              throw error
            }
          }
          case 'POST /generative/api/canvas/build':
            return json(res, 200, await buildCanvas(await readJson(req)))
          case 'POST /generative/api/canvas/ask': {
            const body = await readJson(req)
            // Cancel in the page closes the request: stop asking the LLM.
            const stop = new AbortController()
            res.on('close', () => {
              if (!res.writableEnded) stop.abort()
            })
            try {
              return json(res, 200, await askCanvas(body, stop.signal))
            } catch (error) {
              if (stop.signal.aborted) return undefined
              throw error
            }
          }
          case 'POST /generative/api/improve':
            return json(res, 200, await improve(await readJson(req)))
          case 'GET /generative/api/canvas/summary':
            return json(res, 200, await summarize(String(url.searchParams.get('id') || focus.id || '')))
          case 'GET /generative/api/canvas/focus': {
            let name = null
            if (focus.id) name = await readCanvas(focus.id).then((d) => d.name, () => null)
            return json(res, 200, { ...focus, name })
          }
          case 'POST /generative/api/canvas/focus': {
            const { id } = await readJson(req)
            canvasFile(id)
            focus = { id, at: Date.now(), by: 'user' }
            return json(res, 200, { ok: true })
          }
          case 'GET /generative/api/models':
            return json(res, 200, await guideForLlm())
          case 'GET /generative/api/llm-models':
            return json(res, 200, { url: LLM, model: LLM_MODEL, models: await llmModels() })
          case 'POST /generative/api/canvas/delete': {
            const { id } = await readJson(req)
            const file = canvasFile(id)
            await stopFlow(id)
            flows.delete(id)
            await withLock(id, () => unlink(file).catch(() => {}))
            revs.delete(id)
            if (focus.id === id) focus = { id: null, at: Date.now(), by: null }
            return json(res, 200, { ok: true })
          }
          case 'POST /generative/api/flow/run':
            return json(res, 200, { state: await runFlow(await readJson(req)) })
          case 'GET /generative/api/flow/state': {
            const id = url.searchParams.get('canvas')
            canvasFile(id)
            return json(res, 200, { state: flowState(id), rev: await revOf(id) })
          }
          case 'POST /generative/api/flow/stop': {
            const { canvasId } = await readJson(req)
            canvasFile(canvasId)
            await stopFlow(canvasId)
            return json(res, 200, { state: flowState(canvasId) })
          }
          case 'POST /generative/api/cancel':
          case 'POST /generative/api/delete':
          case 'POST /generative/api/favorite': {
            const body = await readJson(req)
            const job = store.get(body.id)
            if (job === undefined) return json(res, 404, { error: 'unknown job' })
            if (route.endsWith('cancel')) await cancel(job)
            else if (route.endsWith('delete')) await remove(job)
            else store.patch(job, { favorite: !job.favorite })
            return json(res, 200, { ok: true })
          }
          default:
            return json(res, 404, { error: 'not found' })
        }
      } catch (error) {
        return json(res, 400, { error: String(error?.message ?? error) })
      }
    },
  }), 'dsh-generative: routes')
}
