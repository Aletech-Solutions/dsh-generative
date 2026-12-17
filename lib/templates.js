/**
 * Starter boards for the Canvas view. Node and edge ids are local to each
 * template: the browser gives them fresh ids when it makes a canvas from one.
 *
 * Node types: prompt { text } · ref { path, kind } (path null = an empty drop
 * slot) · gen { tool, prompt, params } · llm { tool: 'llm', params } · note { text }.
 * Edges go from a node's `out` port to an input port: `text`, a text input
 * such as `lyrics`, or `ref0`/`ref1` for the tool's reference slots.
 */

const prompt = (id, x, y, text) => ({ id, type: 'prompt', x, y, data: { text } })
const gen = (id, x, y, tool, params = {}, text = '') => ({ id, type: 'gen', x, y, data: { tool, prompt: text, params } })
const llm = (id, x, y, preset, instruction = '') => ({ id, type: 'llm', x, y, data: { tool: 'llm', prompt: '', params: { preset, instruction } } })
const ref = (id, x, y, kind = 'image') => ({ id, type: 'ref', x, y, data: { path: null, kind, name: '' } })
const note = (id, x, y, text, color = 'yellow') => ({ id, type: 'note', x, y, data: { text, color } })
const edge = (from, to, toPort) => ({ id: `${from}-${to}-${toPort}`, from, fromPort: 'out', to, toPort })

export const TEMPLATES = [
  {
    id: 'image-to-video',
    name: 'Image → video → upscale',
    blurb: 'Make a still, animate it with sound, then upscale the clip.',
    nodes: [
      prompt('p1', 0, 0, 'A lone samurai under a red maple tree, falling leaves, golden hour, wide shot'),
      gen('g1', 330, 0, 'krea2', { aspect: '16:9' }),
      prompt('p2', 330, 420, 'The samurai slowly draws his sword as a gust lifts the leaves around him. Audio: wind through the branches, the soft ring of the blade, a distant temple bell.'),
      gen('g2', 700, 0, 'h3-i2v', { duration: 5 }),
      gen('g3', 1070, 0, 'upscale-video', { resolution: 720 }),
    ],
    edges: [edge('p1', 'g1', 'text'), edge('g1', 'g2', 'ref0'), edge('p2', 'g2', 'text'), edge('g2', 'g3', 'ref0')],
  },
  {
    id: 'shot-extension',
    name: 'Shot + continuation',
    blurb: 'A video feeds the next one with its last frame, so the second clip picks up where the first ends.',
    nodes: [
      prompt('p1', 0, 0, 'A red fox trots through fresh snow in a quiet pine forest at dawn, soft wind, crunching snow.'),
      gen('g1', 330, 0, 'h3-t2v', { aspect: '16:9', duration: 5 }),
      prompt('p2', 330, 400, 'The fox stops, lifts its head and listens, then leaps into the snow after a mouse. Audio: muffled thump, snow spray, a crow calls.'),
      gen('g2', 700, 0, 'h3-i2v', { duration: 5 }),
      note('n1', 700, 420, 'A video plugged into an image input passes its LAST frame. Chain more Image→Video nodes to keep extending the shot.'),
    ],
    edges: [edge('p1', 'g1', 'text'), edge('g1', 'g2', 'ref0'), edge('p2', 'g2', 'text')],
  },
  {
    id: 'song-and-cover',
    name: 'Song with cover art',
    blurb: 'One idea becomes lyrics, a song and its album cover.',
    nodes: [
      prompt('p1', 0, 120, 'a bittersweet song about leaving your hometown on the night train'),
      llm('l1', 330, 0, 'lyrics'),
      prompt('p2', 330, 330, 'indie folk, fingerpicked acoustic guitar, soft female vocals, warm tape saturation, 92 bpm'),
      gen('g1', 700, 0, 'ace-step', { duration: 90 }),
      llm('l2', 330, 560, 'image', 'An album cover for this song: one strong central image, no text.'),
      gen('g2', 700, 560, 'krea2', { aspect: '1:1' }),
    ],
    edges: [edge('p1', 'l1', 'text'), edge('l1', 'g1', 'lyrics'), edge('p2', 'g1', 'text'), edge('p1', 'l2', 'text'), edge('l2', 'g2', 'text')],
  },
  {
    id: 'product-to-3d',
    name: 'Product → cutout → 3D',
    blurb: 'Design an object, cut it out and turn it into a textured GLB.',
    nodes: [
      prompt('p1', 0, 0, 'A chunky retro walkie-talkie in mint green plastic with an orange antenna, studio product shot, plain grey background'),
      gen('g1', 330, 0, 'qwen-image', { aspect: '1:1' }),
      gen('g2', 700, 0, 'rmbg'),
      gen('g3', 1070, 0, 'image-3d'),
    ],
    edges: [edge('p1', 'g1', 'text'), edge('g1', 'g2', 'ref0'), edge('g2', 'g3', 'ref0')],
  },
  {
    id: 'characters-scene',
    name: 'Characters in a scene',
    blurb: 'Drop two character images and direct a scene with sound.',
    nodes: [
      ref('r1', 0, 0),
      ref('r2', 0, 300),
      prompt('p1', 0, 600, 'They walk through a night market, lanterns swaying; she laughs at a street vendor juggling oranges while he shakes his head with a grin.'),
      gen('g1', 330, 120, 'h3-r2v', { aspect: '16:9', duration: 6 }),
      note('n1', 700, 120, 'Drop an image (or drag one from Assets) onto each empty reference node, then press Run all.'),
    ],
    edges: [edge('r1', 'g1', 'ref0'), edge('r2', 'g1', 'ref1'), edge('p1', 'g1', 'text')],
  },
  {
    id: 'voiceover',
    name: 'Topic → voiceover',
    blurb: 'The LLM writes a 30-second script and Kokoro reads it.',
    nodes: [
      prompt('p1', 0, 0, 'why octopuses are the smartest invertebrates'),
      llm('l1', 330, 0, 'script'),
      gen('g1', 700, 0, 'kokoro', { voice: 'bm_fable' }),
    ],
    edges: [edge('p1', 'l1', 'text'), edge('l1', 'g1', 'text')],
  },
]
