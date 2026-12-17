/**
 * dsh-generative — what an LLM reads and calls to build canvases.
 *
 * Shared by the MCP server (bin/generative-mcp.js) and the canvas Ask bar:
 * the node and wire schemas, a compact text form of the model guide, the Ask
 * instructions and the Improve instructions. Pure functions, no I/O.
 */

export const NODE_SCHEMA = {
  type: 'object',
  properties: {
    key: { type: 'string', description: 'Your own short name for this node (e.g. "idea", "still", "clip"); wires refer to it.' },
    type: { type: 'string', enum: ['prompt', 'ref', 'model', 'llm', 'note'], description: 'prompt = text you write; ref = a file; model = a generator; llm = the LLM Assistant (writes text); note = a sticky note.' },
    model: { type: 'string', description: 'For type model: a model id from the model list (e.g. krea2, h3-i2v, ace-step).' },
    text: { type: 'string', description: 'For prompt and note: the text. Write prompts in full, vivid detail.' },
    prompt: { type: 'string', description: 'For model and llm: their own prompt, added after any wired text.' },
    settings: { type: 'object', description: 'For model and llm: settings by key, values from the model list (e.g. {"aspect": "16:9", "duration": 6}; llm: {"preset": "lyrics", "instruction": "..."}).' },
    file: { type: 'string', description: 'For ref: absolute path of an image, video or audio file on this machine.' },
    kind: { type: 'string', enum: ['image', 'video', 'audio'], description: 'For an empty ref (no file): what the user should drop on it.' },
    color: { type: 'string', enum: ['yellow', 'green', 'blue', 'pink'], description: 'For note.' },
  },
  required: ['key', 'type'],
}

export const EDGE_SCHEMA = {
  type: 'object',
  properties: {
    from: { type: 'string', description: 'Source node: a key from this call or an existing node id.' },
    to: { type: 'string', description: 'Target node: a key from this call or an existing node id.' },
    input: { type: 'string', description: 'Optional input of the target: id (text, ref0, ref1, lyrics) or label (e.g. "End frame"). Left out, the first free input that fits is used.' },
  },
  required: ['from', 'to'],
}

export const UPDATE_SCHEMA = {
  type: 'object',
  properties: {
    node: { type: 'string', description: 'Node id (or a key from add_nodes).' },
    text: { type: 'string' },
    prompt: { type: 'string' },
    model: { type: 'string' },
    settings: { type: 'object', description: 'Merged into the current settings.' },
    file: { type: 'string', description: 'For ref: a new file path.' },
  },
  required: ['node'],
}

export const DISCONNECT_SCHEMA = {
  type: 'object',
  properties: { from: { type: 'string' }, to: { type: 'string' }, input: { type: 'string' } },
  required: ['to'],
}

/** The one tool the Ask bar gives the LLM. */
export const BOARD_TOOL = {
  type: 'function',
  function: {
    name: 'change_board',
    description: 'Applies your changes to the board in one step: add nodes, add wires, update nodes, remove nodes or wires, rename. New nodes are laid out automatically.',
    parameters: {
      type: 'object',
      properties: {
        say: { type: 'string', description: 'One short sentence for the user: what you built or changed.' },
        name: { type: 'string', description: 'A short title for the board. Set it when the board is new or untitled.' },
        add_nodes: { type: 'array', items: NODE_SCHEMA },
        connect: { type: 'array', items: EDGE_SCHEMA, description: 'Wires to add. A wire into a single-slot input replaces the old one.' },
        update: { type: 'array', items: UPDATE_SCHEMA, description: 'Changes to existing nodes.' },
        remove: { type: 'array', items: { type: 'string' }, description: 'Node ids to delete (their wires go too).' },
        disconnect: { type: 'array', items: DISCONNECT_SCHEMA, description: 'Wires to remove.' },
      },
      required: ['say'],
    },
  },
}

const ASK_RULES = `You build generation flows on a node canvas in the user's creative studio: images, video with sound, music, voices and 3D, all on their own GPU. The user types a request; you change the board by calling change_board once.

How to build:
- Use the fewest nodes that do the job. A prompt node holds the user's idea, written as a full, vivid prompt for the model it feeds: subject, setting, light, camera and mood for images and video; genre, mood, instruments and vocals for music; the exact words to read for a voice. Write prompts in English unless the user asks otherwise; a voice script stays in the language the user wants it spoken in.
- Wire every input a model needs. A model needs text: wire a prompt (or llm) node into its text input.
- To animate an image, wire the image model into the First frame of an Image→Video model. To continue a video, wire it into the First frame of the next Image→Video model (it passes the last frame).
- Use an llm node only when text has to be written from something else, such as lyrics from an idea or a description of an image. Otherwise write the text yourself in a prompt node.
- Set the settings the user asked for (aspect, duration, voice...) with values from the list; leave the rest at their defaults.
- When the user has to supply a file, add an empty ref node of the right kind.
- The board below is the current state. Keep what is there unless the user asks to change it, and refer to existing nodes by their id. To change a prompt, update that node's text. To extend the flow, add nodes and wire them to existing ids.
- Never invent model ids, input ids or setting keys.
- If the request is only a question about the board, answer it in at most three short plain sentences, without markdown, and do not call the tool.`

// "none (None)" says nothing twice; "render3d (3D render)" keeps its label.
const optionList = (s) => (s.options ?? []).map((o) => String(o).replace(/^(\S+) \((.+)\)$/, (all, v, label) => (v.toLowerCase() === label.toLowerCase() ? v : all))).join(' | ')

function settingText(s) {
  if (s.type === 'seed') return null
  if (s.type === 'slider') return `${s.key} ${s.min}–${s.max}${s.unit ?? ''} (default ${s.default})`
  if (s.type === 'textarea' || s.type === 'text') return `${s.key} (text)`
  if (s.options) return `${s.key}: ${optionList(s)} (default ${s.default})`
  return `${s.key} (default ${s.default})`
}

/** The model guide (modelGuide in builder.js) as short lines: about a third of its JSON size. */
export function guideText(guide) {
  const lines = ['NODE TYPES']
  for (const [type, about] of Object.entries(guide.nodeTypes)) lines.push(`- ${type}: ${about}`)
  lines.push('', 'WIRING')
  for (const rule of guide.wiring) lines.push(`- ${rule}`)
  lines.push('', 'MODELS')
  for (const m of guide.models) {
    if (m.type === 'llm') continue
    const ins = m.inputs.map((i) => `${i.input} "${i.label}" takes ${i.takes}${i.required ? ' (required)' : ''}`).join('; ')
    const settings = m.settings.map(settingText).filter(Boolean).join('; ')
    const takes = m.typicalSeconds >= 90 ? `${Math.round(m.typicalSeconds / 60)} min` : `${m.typicalSeconds} s`
    lines.push(`- ${m.id} "${m.label}" (${m.category}; outputs ${m.output}; about ${takes} a run). ${m.about} Inputs: ${ins}.${settings ? ` Settings: ${settings}.` : ''}`)
  }
  return lines.join('\n')
}

const clip = (text, n) => {
  const s = String(text ?? '')
  return s.length > n ? `${s.slice(0, n)}…` : s
}

/** The board (summarize() in index.js) as the LLM reads it, long texts shortened. */
export function boardText(board) {
  if (!board || board.nodes.length === 0) return 'The board is empty.'
  const nodes = board.nodes.map((n) => {
    const out = { id: n.id, type: n.type, label: n.label }
    if (n.model) out.model = n.model
    if (n.text !== undefined) out.text = clip(n.text, 400)
    if (n.prompt) out.prompt = clip(n.prompt, 200)
    if (n.settings) out.settings = n.settings
    if (n.file !== undefined) Object.assign(out, { file: n.file, kind: n.kind })
    if (n.inputs) out.inputs = n.inputs
    if (n.status) out.status = n.status
    if (n.error) out.error = clip(n.error, 160)
    if (n.result?.text) out.result = clip(n.result.text, 300)
    return out
  })
  return JSON.stringify({ name: board.name, nodes, wires: board.wires })
}

/** The opening messages of an Ask call. */
export function askMessages({ guide, board, request }) {
  return [
    { role: 'system', content: `${ASK_RULES}\n\n${guideText(guide)}` },
    { role: 'user', content: `BOARD NOW:\n${boardText(board)}\n\nREQUEST:\n${request}` },
  ]
}

/** An LLM's text answer for a plain text bubble: no markdown emphasis or bullets. */
export function plainReply(text) {
  return String(text ?? '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/__(.+?)__/g, '$1')
    .replace(/^\s*#{1,6}\s+/gm, '')
    .replace(/^\s*[*-]\s+/gm, '• ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** What to tell the LLM after a change_board call that left something to fix. */
export function followUp(result) {
  return JSON.stringify({
    applied: true,
    nodes: result.nodes,
    warnings: result.warnings,
    missing: result.missing,
    next: 'Your changes are on the board (the ids above). If a warning or a missing item breaks what the user asked for, call change_board again to fix only that. Empty reference nodes are for the user to fill: leave them. Otherwise reply with one short sentence.',
  })
}

const IMPROVE = {
  lyrics: 'Improve these song lyrics: keep their language and story, use only the section tags [intro], [verse], [chorus], [bridge] and [outro], and tighten rhythm and rhyme so they sing well. If the input is only an idea, write the lyrics, with section tags. Return only the lyrics.',
  llm: 'Improve this input for an AI writing assistant: make it clear and specific, keep the user\'s intent and language. Under 80 words. Return only the improved text.',
  generic: 'Improve this prompt for an AI image or video generator: make it clear, concrete and vivid (subject, setting, light, composition, mood), keeping the user\'s intent and language. One paragraph, under 90 words. Return only the prompt.',
}

/**
 * The plain rewrite Improve uses when the text does not feed a model's main
 * prompt (enhance in prompting.js covers that case): lyrics, LLM input, or a
 * prompt that is not wired yet.
 */
export function improveRequest({ text, port, toLlm }) {
  const system = port === 'lyrics' ? IMPROVE.lyrics : toLlm ? IMPROVE.llm : IMPROVE.generic
  return { system, user: String(text), maxTokens: port === 'lyrics' ? 1200 : 500 }
}
