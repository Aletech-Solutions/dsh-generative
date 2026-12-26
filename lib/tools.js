/**
 * Tool catalog for the Generative page.
 *
 * Each tool is pure data for the browser (label, blurb, refs, fields) plus a
 * host-only `build(input)` that picks one of the API workflows bundled in
 * workflows/<skill>/ (or <skillsDir>/<skill>/workflows when configured) and
 * lists the node inputs to set. Node ids are the ones those API files ship
 * with: if you re-export a workflow, keep its node ids or update this file.
 *
 * Canvas metadata per tool: `output` is the kind the tool produces (what its
 * output port carries), `refs.slots` names each reference input, and
 * `textInputs` adds extra text ports that fill a field (ACE-Step lyrics).
 * A plan may also carry `nodes` (extra API nodes merged into the workflow
 * before `set` runs) so one bundled workflow can grow an optional input.
 *
 * `models` ({ <ComfyUI models folder>: [file, ...] }) lists the files a tool
 * needs. index.js checks them against ComfyUI's /models lists: a tool whose
 * files are missing says so on the page, is left out of what an LLM may pick,
 * and is refused with the file names instead of failing on ComfyUI.
 */

const ASPECTS = ['1:1', '16:9', '9:16', '4:3', '3:4', '3:2', '2:3', '21:9']

/** ~1 MP sizes on a 32 px grid for the image models. */
const IMAGE_SIZE = {
  '1:1': [1024, 1024],
  '16:9': [1344, 768],
  '9:16': [768, 1344],
  '4:3': [1152, 896],
  '3:4': [896, 1152],
  '3:2': [1216, 832],
  '2:3': [832, 1216],
  '21:9': [1536, 640],
}

/** ResolutionSelector option strings on the box (H3 graphs). */
const H3_ASPECT = {
  '1:1': '1:1 (Square)',
  '2:3': '2:3 (Portrait Photo)',
  '3:2': '3:2 (Photo)',
  '3:4': '3:4 (Portrait Standard)',
  '4:3': '4:3 (Standard)',
  '9:16': '9:16 (Portrait Widescreen)',
  '16:9': '16:9 (Widescreen)',
  '21:9': '21:9 (Ultrawide)',
}

const STYLES = {
  none: '',
  cinematic: 'cinematic film still, anamorphic lens, dramatic lighting, rich colour grade, shallow depth of field',
  photoreal: 'photorealistic, natural light, 35mm photograph, high detail, realistic skin and materials',
  anime: 'anime style, clean cel shading, crisp line art, vibrant colours, detailed background',
  render3d: 'stylised 3D render, soft global illumination, subsurface scattering, octane look',
  pixel: 'pixel art, limited palette, crisp pixels, retro game sprite style',
  watercolor: 'watercolor painting, soft washes, paper texture, loose brush strokes',
  comic: 'comic book illustration, bold ink lines, halftone shading, dynamic composition',
  noir: 'film noir, black and white, hard shadows, venetian blind light, moody',
}

const STYLE_OPTIONS = [
  ['none', 'None'], ['cinematic', 'Cinematic'], ['photoreal', 'Photoreal'], ['anime', 'Anime'],
  ['render3d', '3D render'], ['pixel', 'Pixel art'], ['watercolor', 'Watercolor'], ['comic', 'Comic'], ['noir', 'Noir'],
]

const KOKORO_VOICES = [
  ['af_heart', 'Heart · US ♀ ★'], ['af_bella', 'Bella · US ♀ ★'], ['af_nicole', 'Nicole · US ♀ (whisper)'],
  ['am_michael', 'Michael · US ♂'], ['am_fenrir', 'Fenrir · US ♂'], ['am_puck', 'Puck · US ♂'],
  ['bf_emma', 'Emma · UK ♀'], ['bm_george', 'George · UK ♂'], ['bm_fable', 'Fable · UK ♂'],
  ['pf_dora', 'Dora · PT-BR ♀'], ['pm_alex', 'Alex · PT-BR ♂'],
  ['ef_dora', 'Dora · ES ♀'], ['ff_siwis', 'Siwis · FR ♀'], ['if_sara', 'Sara · IT ♀'],
  ['jf_alpha', 'Alpha · JA ♀'], ['zf_xiaobei', 'Xiaobei · ZH ♀'], ['hf_alpha', 'Alpha · HI ♀'],
]

const KEYS = ['C major', 'C minor', 'D major', 'D minor', 'E major', 'E minor', 'F major', 'F minor',
  'G major', 'G minor', 'A major', 'A minor', 'B major', 'B minor', 'F# minor', 'Bb major', 'Eb major']

const LANGS = [['en', 'English'], ['pt', 'Portuguese'], ['es', 'Spanish'], ['fr', 'French'], ['it', 'Italian'],
  ['de', 'German'], ['ja', 'Japanese'], ['ko', 'Korean'], ['zh', 'Chinese']]

/** Tasks for the canvas LLM Assistant node: the system prompt for each. */
export const LLM_PRESETS = {
  image: ['Image prompt', 'Turn the input into one rich text-to-image prompt: subject, setting, composition, lighting, lens, style and mood. One paragraph, under 90 words. Output only the prompt.'],
  video: ['Video prompt', 'Turn the input into a prompt for a video model that also makes sound: who is on screen and how they look, what happens over time, one camera move, the light, and what we hear (ambience, effects, any spoken line in quotes). One paragraph, under 130 words. Output only the prompt.'],
  lyrics: ['Song lyrics', 'Write song lyrics about the input. Use section tags on their own lines: [verse], [chorus], [bridge], [outro]. Two verses, a repeated chorus, short singable lines. Keep the language of the input. Output only the lyrics.'],
  style: ['Music style tags', 'Turn the input into a music style prompt for a song generator: genre, sub-genre, mood, tempo feel, key instruments, vocal type and production. Comma-separated tags, under 40 words. Output only the tags.'],
  script: ['Voiceover script', 'Write a voiceover script about the input, meant to be read aloud in about 30 seconds (75 words). Plain sentences with natural pacing, no stage directions, no headings. Keep the language of the input. Output only the script.'],
  caption: ['Song caption (Music 3)', 'Turn the input into a caption for MiniMax Music 3, as three paragraphs. "Global Metadata:" genre, BPM, key, how the emotion develops, production. "Vocal Details:" gender, timbre, delivery, language, harmonies. "Arrangement:" the instruments and what each section does. Under 220 words, in English. Output only the caption.'],
  dialogue: ['Acted dialogue (Drama 3)', 'Write a short acted scene about the input for Drama 3. One line per turn, each starting with <|speaker:0|>, <|speaker:1|>. Put sound cues where they land, such as [sighs], [laughs] or [pause], and wrap whispered words in <whisper>...</whisper>. At most one cue per sentence, always in English inside square brackets, never round parentheses. Under 100 words. Keep the language of the input. Output only the lines.'],
  spoken: ['Make it speakable', 'Rewrite the input so a voice can read it aloud: numbers, dates, prices, units, symbols and abbreviations as words, no markdown, no bullets, no emoji, sentences short enough for one breath. Keep the meaning and the language. Output only the text.'],
  voice: ['Voice description', 'Describe the voice this character or topic calls for, for a voice design model: gender, age, pitch, timbre, pace, accent, emotion and speaking style. One or two sentences in English, under 45 words. Output only the description.'],
  sfx: ['Sound effect prompt', 'Turn the input into one sound effect prompt: the source, the material, the action, the space and how it ends. One English sentence, under 40 words, no speech, no visual details. Output only the prompt.'],
  summary: ['Summarise', 'Summarise the input in a few plain sentences: the main point first, then what matters most. Keep names, numbers and the language of the input. Output only the summary.'],
  describe: ['Describe the image', 'Describe the attached image(s) as a precise text-to-image prompt that would recreate it: subject, clothing and colours, setting, composition, light, style. One paragraph, under 90 words. Output only the prompt.'],
  translate: ['Translate', 'Translate the input into natural English, or into the language an extra instruction names. Keep names and any text in quotes. Output only the translation.'],
  custom: ['Custom', ''],
}

/** Qwen3-TTS language options on the box (AILab_Qwen3TTSVoiceClone_Advanced). */
const CLONE_LANGS = ['Auto', 'English', 'Portuguese', 'Spanish', 'French', 'Italian', 'German', 'Japanese', 'Korean', 'Chinese', 'Russian']
const LANG_CODES = { English: 'en', Portuguese: 'pt', Spanish: 'es', French: 'fr', Italian: 'it', German: 'de', Japanese: 'ja', Korean: 'ko', Chinese: 'zh', Russian: 'ru' }

/** Drama 3 reads a trailing `[language: xx]` on a line as a hint and does not speak it. */
function withLanguageHint(text, language) {
  const code = LANG_CODES[language]
  if (code === undefined) return text
  return String(text).split('\n').map((line) => (line.trim() === '' || /\[language:/i.test(line) ? line : `${line} [language: ${code}]`)).join('\n')
}

// Decoders that remove the fine checkerboard the stock Qwen-Image and Krea 2 VAEs leave in flat areas.
const KREA_VAE = 'texture_fix_vae_for_qwen_image_1_and_krea_2_bf16.safetensors'
const QWEN_VAE = 'texture_fix_vae_for_qwen_image_2.1_bf16.safetensors'

const QWEN_LORAS = {
  none: null,
  consistency: { file: 'qwen-image-2.1-consistency.safetensors', strength: 1.0, trigger: '' },
  anything2real: {
    file: 'qwen-image-2.1-anything2real-characters.safetensors',
    strength: 0.7,
    trigger: 'photorealistic, transform the image to realistic photograph',
  },
  // Swaps clothes: image 1 is the person, image 2 the outfit.
  outfit: { file: 'qwen-image-2.1-outfit-swap.safetensors', strength: 1.0, trigger: '' },
  // Same character and place, the next shot.
  nextscene: { file: 'qwen-image-2.1-next-scene.safetensors', strength: 1.0, trigger: 'Next Scene:' },
  restore: {
    file: 'qwen-image-2.1-restore.safetensors',
    strength: 1.0,
    trigger: 'Restore the photo: remove blur, noise and compression artifacts and recover sharp, natural detail, keeping the same composition, people and colors.',
  },
  // The prompt is the view: "front-right quarter view, elevated shot".
  angles: { file: 'qwen-image-2.1-multiple-angles-v2.safetensors', strength: 0.9, trigger: '<mva>' },
  alpacas: { file: 'qwen-image-2.1-theseAlpacas-nsfw-v2.safetensors', strength: 0.8, trigger: 'nsfw' },
}

// How loud finished audio is made (LUFS, see lib/audio.js).
const SPEECH_LEVEL = { target: -16, squeeze: 5 }
const MUSIC_LEVEL = { target: -14 }

const f = {
  aspect: (def = '1:1') => ({ key: 'aspect', type: 'aspect', label: 'Aspect', options: ASPECTS, default: def }),
  count: () => ({ key: 'count', type: 'segment', label: 'Count', options: [[1, '1'], [2, '2'], [3, '3'], [4, '4']], default: 1 }),
  style: () => ({ key: 'style', type: 'select', label: 'Style', options: STYLE_OPTIONS, default: 'none' }),
  duration: (min, max, def) => ({ key: 'duration', type: 'slider', label: 'Duration', unit: 's', min, max, step: 1, default: def }),
  seed: () => ({ key: 'seed', type: 'seed', label: 'Seed', default: null }),
}

function withStyle(prompt, style) {
  const suffix = STYLES[style] ?? ''
  return suffix === '' ? prompt : `${prompt.trim().replace(/[.,]\s*$/, '')}, ${suffix}`
}

// The smallest seed ceiling among the nodes these workflows write to: the SeedVR2 upscaler
// takes an INT up to 4294967295, while a KSampler would take 2^64. A 48-bit random seed
// failed the upscaler's validation nearly every time, so every seed, random or typed, lives
// inside this range. (Found and fixed first in wizardeur/dsh-generative.)
export const SEED_MAX = 2 ** 32 - 1

export function rand() {
  return Math.floor(Math.random() * (SEED_MAX + 1))
}

/** The seed a job uses: the typed one, kept in [0, SEED_MAX] and advanced (wrapping at the
 *  ceiling) per image of a batch, or a random one. A typed seed outside the range is refused
 *  by name before anything reaches ComfyUI. */
export function seedFor(typed, index = 0) {
  if (typed === null || typed === undefined || typed === '') return rand()
  const value = Number(typed)
  if (!Number.isInteger(value) || value < 0 || value > SEED_MAX) {
    throw new Error(`Seed must be a whole number between 0 and ${SEED_MAX}`)
  }
  return (value + index) % (SEED_MAX + 1)
}

function seedOf(input) {
  const s = Number(input.params?.seed)
  return Number.isInteger(s) && s >= 0 && s <= SEED_MAX && input.params?.seed !== null && input.params?.seed !== '' ? s : rand()
}

// Ideogram 4 reads a JSON caption, and the per-field kind decides whether text renders: one
// brief spread over background + element became a full-canvas block of jumbled letters on
// 2 of 6 seeds, while one scene sentence with a text element and a separate object rendered
// a readable headline on 5 of 6 (measured by wizardeur, 2026-12-14, ComfyUI 0.48). The
// fields are the ones ComfyUI's "Build JSON Prompt (Ideogram)" node treats as mandatory.
const IDEOGRAM_MEDIUM = [
  [/(^|[^a-z])3d( |$|[-_])/i, '3d_render'], [/photo|realistic|realism|camera/i, 'photograph'],
  [/illustrat|drawing|sketch|cartoon|comic|poster|print/i, 'illustration'], [/paint|watercol|oil/i, 'painting'],
  [/vector|logo|icon|layout|graphic design/i, 'graphic_design'],
]
const IDEOGRAM_AESTHETICS = [
  [/warm|cozy|nostalgic|vintage|retro/i, 'warm, nostalgic'], [/moody|dark|noir|dramatic/i, 'moody, dramatic'],
  [/minimal|clean|simple/i, 'minimal, clean'], [/vibrant|bold|colourful|colorful/i, 'vibrant, bold'],
  [/soft|gentle|pastel|dreamy/i, 'soft, gentle'],
]
const IDEOGRAM_LIGHTING = [
  [/golden hour|sunset|sunrise/i, 'golden hour'], [/studio/i, 'studio lighting'], [/neon|night/i, 'neon night light'],
  [/overcast|diffuse|soft light/i, 'diffuse daylight'], [/dramatic|rim light|hard light/i, 'dramatic directional light'],
]
const firstMatch = (rules, text) => rules.find(([re]) => re.test(text))?.[1]

/**
 * A sentence prompt as the JSON caption Ideogram 4 reads: one scene sentence, the words to
 * typeset as text elements, then the treatment. Quoted words are typeset; unquoted ALL-CAPS
 * words only when the prompt asks for text, so a poster headline is not lost. A prompt that
 * already is a JSON caption goes through as it is.
 */
export function ideogramCaption(prompt, styleSuffix = '') {
  const text = String(prompt ?? '').trim()
  if (text.startsWith('{')) {
    try {
      if (JSON.parse(text)?.high_level_description) return text
    } catch {}
  }
  const quoted = [...text.matchAll(/"([^"]{1,120})"/g)].map((m) => m[1].trim())
  const wantsText = /\b(text|words?|type|headline|title|caption|lettering|logo|slogan|sign|banner|label)\b/i.test(text)
  const caps = wantsText
    ? [...text.matchAll(/(?<![A-Za-z0-9])([A-Z0-9][A-Z0-9 '&.-]{1,40})(?![A-Za-z0-9])/g)].map((m) => m[1].trim())
    : []
  const typeset = [...new Set([...quoted, ...caps])].filter((v) => v.length > 1)
  const scene = text.replace(/"[^"]*"/g, ' ').replace(/\s{2,}/g, ' ').trim()
  const treatment = [text, styleSuffix].filter(Boolean).join(', ')
  const elements = typeset.map((value) => ({
    type: 'text', text: value,
    desc: `The exact words "${value}", set as the picture's headline in a typeface that suits the scene.`,
  }))
  // One scene object, never a copy of the brief: a repeated sentence turns into letters everywhere.
  if (scene) elements.push({ type: 'obj', desc: scene })
  return JSON.stringify({
    high_level_description: text,
    style_description: {
      aesthetics: firstMatch(IDEOGRAM_AESTHETICS, treatment) ?? 'rich, atmospheric',
      lighting: firstMatch(IDEOGRAM_LIGHTING, treatment) ?? 'natural light',
      medium: firstMatch(IDEOGRAM_MEDIUM, treatment) ?? 'illustration',
    },
    compositional_deconstruction: { background: scene || text, elements },
  })
}

/** H3 ref2va wants the block format; wrap a plain prompt into it. */
function h3RefPrompt(prompt, refCount) {
  if (/^\s*REFERENCES\b/m.test(prompt)) return prompt
  const refs = ['Image 1 defines the main character - fully_preserved: same face, hair, outfit and colours.']
  if (refCount > 1) refs.push('Image 2 defines the second character - fully_preserved: same face, hair, outfit and colours.')
  return [
    'REFERENCES', ...refs,
    'SCENE', prompt.trim(),
    'CONSTRAINTS', 'No on-screen text, no extra characters, no subtitles.',
  ].join('\n')
}

export const TOOLS = [
  // ── Image ────────────────────────────────────────────────────────────────
  {
    id: 'krea2', cat: 'image', label: 'Krea 2 Turbo', badge: 'Fast', eta: 25, output: 'image',
    blurb: 'Stylised images in seconds. Add a reference to copy its style.',
    refs: { min: 0, max: 1, label: 'Style reference', accept: 'image' },
    placeholder: 'A lone samurai under a red maple tree, falling leaves, golden hour…',
    models: { vae: [KREA_VAE] },
    fields: [f.aspect(), f.style(), f.count(), f.seed()],
    build(input) {
      const [w, h] = IMAGE_SIZE[input.params.aspect] ?? IMAGE_SIZE['1:1']
      const prompt = withStyle(input.prompt, input.params.style)
      if (input.refs.length > 0) {
        return {
          workflow: 'krea2/workflows/krea2_style_reference.api.json',
          set: [['5', 'prompt', prompt], ['7', 'width', w], ['7', 'height', h], ['13', 'width', w], ['13', 'height', h], ['17', 'noise_seed', seedOf(input)]],
          images: [['11', 'image', input.refs[0]]],
        }
      }
      return {
        workflow: 'krea2/workflows/krea2_t2i.api.json',
        set: [['5', 'text', prompt], ['7', 'width', w], ['7', 'height', h], ['8', 'seed', seedOf(input)]],
        images: [],
      }
    },
  },
  {
    id: 'qwen-image', cat: 'image', label: 'Qwen-Image 2.1', badge: 'Best text', eta: 70, output: 'image',
    blurb: 'Follows the prompt closely and writes legible text. With references it edits them.',
    refs: { min: 0, max: 2, label: 'Images to edit', accept: 'image', slots: ['Image 1', 'Image 2'] },
    placeholder: 'A neon sign reading "OPEN 24H" above a rainy ramen shop… or, with an image: "make it night time"',
    models: { vae: [QWEN_VAE] },
    fields: [
      f.aspect(), f.style(),
      { key: 'lora', type: 'select', label: 'LoRA', default: 'none', options: [
        ['none', 'None'], ['consistency', 'Consistency (edits)'], ['anything2real', 'Anything2Real'],
        ['outfit', 'Outfit swap (person + clothes)'], ['nextscene', 'Next scene (same character)'],
        ['restore', 'Restore photo'], ['angles', 'Camera angle (photos)'], ['alpacas', 'TheseAlpacas v2 (NSFW)'],
      ] },
      f.count(), f.seed(),
    ],
    build(input) {
      const lora = QWEN_LORAS[input.params.lora] ?? null
      let prompt = withStyle(input.prompt, input.params.style)
      if (lora?.trigger) prompt = `${lora.trigger}${/[:.>]$/.test(lora.trigger) ? '' : ','} ${prompt}`
      // Anything2Real runs out of VRAM at 1024 on the 16 GB box; 768 works. The LoRA edit
      // workflows already fit the picture to 1 MP, and 0 keeps that frame, so nothing zooms.
      const res = input.params.lora === 'anything2real' ? 768 : lora && input.refs.length > 0 ? 0 : 1024
      const loraSet = lora ? [['20', 'lora_name', lora.file], ['20', 'strength_model', lora.strength]] : []
      const common = [['5', 'prompt', prompt], ['5', 'resolution', res], ['7', 'seed', seedOf(input)]]
      if (input.refs.length >= 2) {
        return {
          workflow: lora ? 'qwen-image/workflows/edit2_lora.api.json' : 'qwen-image/workflows/edit2.api.json',
          set: [...common, ...loraSet],
          images: [['10', 'image', input.refs[0]], ['11', 'image', input.refs[1]]],
        }
      }
      if (input.refs.length === 1) {
        return {
          workflow: lora ? 'qwen-image/workflows/edit_lora_fit.api.json' : 'qwen-image/workflows/edit.api.json',
          set: [...common, ...loraSet],
          images: [['10', 'image', input.refs[0]]],
        }
      }
      const [w, h] = IMAGE_SIZE[input.params.aspect] ?? IMAGE_SIZE['1:1']
      return {
        workflow: lora ? 'qwen-image/workflows/t2i_lora.api.json' : 'qwen-image/workflows/t2i.api.json',
        set: [...common, ...loraSet, ['6', 'width', w], ['6', 'height', h]],
        images: [],
      }
    },
  },
  {
    id: 'flux2', cat: 'image', label: 'FLUX.2 [dev]', badge: 'Dev', eta: 45, output: 'image',
    blurb: 'FLUX.2 dev: the Turbo LoRA for speed, or the full 20-step pass for detail.',
    refs: { min: 0, max: 0, label: '', accept: 'image' },
    placeholder: 'A lone astronaut resting on a red dune, Earth rising on the horizon, cinematic light…',
    models: {
      diffusion_models: ['flux2_dev_fp8mixed.safetensors'],
      text_encoders: ['mistral_3_small_flux2_fp8.safetensors'],
      vae: ['flux2-vae.safetensors'],
    },
    fields: [
      f.aspect(), f.style(),
      { key: 'mode', type: 'select', label: 'Pass', default: 'turbo', options: [
        ['turbo', 'Turbo (8 steps, LoRA)'], ['quality', 'Quality (20 steps)'],
      ] },
      f.count(), f.seed(),
    ],
    build(input) {
      const [w, h] = IMAGE_SIZE[input.params.aspect] ?? IMAGE_SIZE['1:1']
      const prompt = withStyle(input.prompt, input.params.style)
      const seed = seedOf(input)
      if (input.params.mode !== 'quality') {
        return {
          workflow: 'flux2/workflows/t2i_turbo.api.json',
          set: [['4', 'text', prompt], ['9', 'width', w], ['9', 'height', h], ['11', 'width', w], ['11', 'height', h], ['10', 'noise_seed', seed]],
          images: [],
        }
      }
      return {
        workflow: 'flux2/workflows/t2i_quality.api.json',
        set: [['4', 'text', prompt], ['8', 'width', w], ['8', 'height', h], ['10', 'width', w], ['10', 'height', h], ['9', 'noise_seed', seed]],
        images: [],
      }
    },
  },
  {
    // Default 9:16: at 1:1 this model answered with a flat grey frame on every seed measured
    // (6/6), while 2:3, 16:9 and 9:16 rendered. The grey-screen bypass LoRA at -0.5 on the
    // positive pass breaks most of the remaining grey frames (wizardeur, 2026-12-14).
    id: 'ideogram4', cat: 'image', label: 'Ideogram 4', badge: 'Text in image', eta: 90, output: 'image',
    blurb: 'Strong at legible text and layout, such as posters and signs. Local 8B weights; some seeds still come out grey, so try another seed.',
    refs: { min: 0, max: 0, label: '', accept: 'image' },
    placeholder: 'A vintage travel poster for the Dolomites, "ALTO ADIGE" in bold slab type at the top…',
    models: {
      diffusion_models: ['ideogram4_int8_convrot.safetensors', 'ideogram4_unconditional_int8_convrot.safetensors'],
      text_encoders: ['qwen3vl_8b_fp8_scaled.safetensors'],
      vae: ['flux2-vae.safetensors'],
      loras: ['ideogram4_gray_screen_bypass.safetensors'],
    },
    fields: [f.aspect('9:16'), f.style(), f.count(), f.seed()],
    build(input) {
      const [w, h] = IMAGE_SIZE[input.params.aspect] ?? IMAGE_SIZE['9:16']
      const prompt = ideogramCaption(input.prompt, STYLES[input.params.style])
      return {
        workflow: 'ideogram4/workflows/t2i.api.json',
        set: [['5', 'text', prompt], ['9', 'width', w], ['9', 'height', h], ['11', 'width', w], ['11', 'height', h], ['10', 'noise_seed', seedOf(input)]],
        images: [],
      }
    },
  },
  {
    id: 'upscale-image', cat: 'image', label: 'SeedVR2 Upscale', badge: 'Upscale', eta: 60, noPrompt: true, output: 'image',
    blurb: 'Sharp, detailed upscale of any image.',
    refs: { min: 1, max: 1, label: 'Image to upscale', accept: 'image' },
    fields: [{ key: 'resolution', type: 'segment', label: 'Short edge', options: [[1080, '1080'], [1536, '1536'], [2160, '2160']], default: 1536 }],
    build(input) {
      return {
        workflow: 'seedvr2-upscale/workflows/upscale_image.api.json',
        set: [['20', 'resolution', Number(input.params.resolution) || 1536], ['20', 'seed', seedOf(input)]],
        images: [['1', 'image', input.refs[0]]],
      }
    },
  },
  {
    id: 'outpaint', cat: 'image', label: 'Outpaint', badge: 'Expand', eta: 120, noPrompt: true, output: 'image',
    blurb: 'Continues a picture past its edges with Qwen-Image 2.1.',
    refs: { min: 1, max: 1, label: 'Image to expand', accept: 'image' },
    models: { vae: [QWEN_VAE], loras: ['qwen-image-2.1-outpaint-v2.safetensors'] },
    fields: [
      { key: 'sides', type: 'segment', label: 'Expand', options: [['wide', 'Left + right'], ['tall', 'Top + bottom'], ['all', 'All sides']], default: 'wide' },
      { key: 'amount', type: 'segment', label: 'Per side', options: [[128, '128 px'], [256, '256 px']], default: 256 },
      f.seed(),
    ],
    build(input) {
      const px = Number(input.params.amount) === 128 ? 128 : 256
      const x = input.params.sides === 'tall' ? 0 : px
      const y = input.params.sides === 'tall' || input.params.sides === 'all' ? px : 0
      return {
        workflow: 'qwen-image/workflows/outpaint.api.json',
        set: [['14', 'left', x], ['14', 'right', x], ['14', 'top', y], ['14', 'bottom', y], ['7', 'seed', seedOf(input)]],
        images: [['10', 'image', input.refs[0]]],
      }
    },
  },
  {
    id: 'rmbg', cat: 'image', label: 'Remove background', badge: 'Cutout', eta: 10, noPrompt: true, output: 'image',
    blurb: 'Transparent PNG cutout with BiRefNet.',
    refs: { min: 1, max: 1, label: 'Image', accept: 'image' },
    fields: [],
    build(input) {
      return { workflow: 'remove-background/workflows/rmbg.api.json', set: [], images: [['1', 'image', input.refs[0]]] }
    },
  },

  // ── Video ────────────────────────────────────────────────────────────────
  {
    id: 'h3-t2v', cat: 'video', label: 'FastH3 Text→Video', badge: 'Audio', eta: 420, output: 'video',
    blurb: 'Video with native sound from a prompt. 8 steps, up to 7 s at 0.9 MP.',
    refs: { min: 0, max: 0 },
    placeholder: 'A red fox trots through fresh snow in a quiet pine forest, soft wind, crunching snow…',
    fields: [f.aspect('16:9'), f.style(), f.duration(2, 7, 5), f.seed()],
    build(input) {
      return {
        workflow: 'minimax-h3-video/workflows/fasth3_t2v.api.json',
        set: [
          ['7', 'value', withStyle(input.prompt, input.params.style)],
          ['8', 'value', Math.min(7, Number(input.params.duration) || 5)],
          ['10', 'aspect_ratio', H3_ASPECT[input.params.aspect] ?? H3_ASPECT['16:9']],
          ['10', 'megapixels', 0.9],
          ['20', 'noise_seed', seedOf(input)],
        ],
        images: [],
      }
    },
  },
  {
    id: 'h3-i2v', cat: 'video', label: 'H3 Image→Video', badge: 'Audio', eta: 480, output: 'video',
    blurb: 'Animate a still: it becomes the exact first frame. Add an end frame and the clip lands on it.',
    refs: { min: 1, max: 2, label: 'Frames', accept: 'image', slots: ['First frame', 'End frame'] },
    placeholder: 'The character slowly turns toward the camera and smiles; wind in the hair…',
    fields: [
      { key: 'quality', type: 'segment', label: 'Model', options: [['fast', 'Fast · 8 steps'], ['quality', 'Quality · 20 steps']], default: 'fast' },
      f.duration(2, 10, 5), f.seed(),
    ],
    build(input) {
      // Only FL2VA is trained on first + last frame, so an end frame always uses it.
      const end = input.refs.length >= 2
      const fast = input.params.quality !== 'quality' && !end
      const dur = Number(input.params.duration) || 5
      const plan = {
        workflow: fast ? 'minimax-h3-video/workflows/fasth3_i2v.api.json' : 'minimax-h3-video/workflows/i2v_fl2va_int8.api.json',
        set: [['7', 'value', input.prompt], ['8', 'value', fast ? Math.min(7, dur) : dur], ['20', 'noise_seed', seedOf(input)]],
        images: [['11', 'image', input.refs[0]]],
      }
      if (end) {
        // The end frame is scaled to the first frame's exact size (node 14), as fl2v_orbit360 does.
        plan.nodes = {
          '15': { class_type: 'LoadImage', inputs: { image: 'last.png' }, _meta: { title: 'End Frame' } },
          '16': { class_type: 'ImageScale', inputs: { upscale_method: 'lanczos', width: ['14', 0], height: ['14', 1], crop: 'center', image: ['15', 0] }, _meta: { title: 'End Frame Size' } },
        }
        plan.set.push(['12', 'last_frame', ['16', 0]])
        plan.images.push(['15', 'image', input.refs[1]])
      }
      return plan
    },
  },
  {
    id: 'h3-r2v', cat: 'video', label: 'H3 Reference→Video', badge: 'Characters', eta: 600, output: 'video',
    blurb: 'Your characters in a new scene, with sound. Plain prompts are wrapped into the H3 block format.',
    refs: { min: 1, max: 2, label: 'Characters', accept: 'image', slots: ['Character 1', 'Character 2'] },
    placeholder: 'They walk through a night market, lanterns swaying, she laughs at a street vendor…',
    fields: [f.aspect('16:9'), f.duration(2, 15, 5), f.seed()],
    build(input) {
      const two = input.refs.length >= 2
      return {
        workflow: two ? 'minimax-h3-video/workflows/r2v_gguf_turbo_2ref.api.json' : 'minimax-h3-video/workflows/r2v_gguf_turbo.api.json',
        set: [
          ['7', 'value', h3RefPrompt(input.prompt, input.refs.length)],
          ['8', 'value', Number(input.params.duration) || 5],
          ['10', 'aspect_ratio', H3_ASPECT[input.params.aspect] ?? H3_ASPECT['16:9']],
          ['10', 'megapixels', 0.9],
          ['20', 'noise_seed', seedOf(input)],
        ],
        images: two ? [['11', 'image', input.refs[0]], ['41', 'image', input.refs[1]]] : [['11', 'image', input.refs[0]]],
      }
    },
  },
  {
    id: 'upscale-video', cat: 'video', label: 'SeedVR2 Video Upscale', badge: 'Upscale', eta: 900, noPrompt: true, output: 'video',
    blurb: 'Temporally stable upscale, keeps the audio.',
    refs: { min: 1, max: 1, label: 'Video', accept: 'video' },
    fields: [{ key: 'resolution', type: 'segment', label: 'Short edge', options: [[640, '640'], [720, '720'], [1080, '1080']], default: 720 }],
    build(input) {
      return {
        workflow: 'seedvr2-upscale/workflows/upscale_video.api.json',
        set: [['20', 'resolution', Number(input.params.resolution) || 720], ['20', 'seed', seedOf(input)]],
        images: [['1', 'file', input.refs[0]]],
      }
    },
  },

  // ── Audio ────────────────────────────────────────────────────────────────
  {
    id: 'ace-step', cat: 'audio', label: 'ACE-Step 1.5 Music', badge: 'Vocals', eta: 60, output: 'audio', loudness: MUSIC_LEVEL,
    textInputs: [{ port: 'lyrics', label: 'Lyrics', param: 'lyrics' }],
    blurb: 'Full songs with vocals, or instrumentals. Prompt = genre, mood and instruments.',
    refs: { min: 0, max: 0 },
    promptLabel: 'Sound',
    placeholder: 'dreamy synthwave pop, punchy drums, warm analog bass, female vocals, catchy chorus',
    fields: [
      { key: 'lyrics', type: 'textarea', label: 'Lyrics', default: '', placeholder: '[verse]\n…\n[chorus]\n…   (empty = instrumental)' },
      { key: 'model', type: 'segment', label: 'Model', options: [['xl', 'XL · best'], ['aio', 'Standard · lighter']], default: 'xl' },
      f.duration(10, 240, 60),
      { key: 'bpm', type: 'slider', label: 'BPM', min: 60, max: 180, step: 1, default: 120 },
      { key: 'key', type: 'select', label: 'Key', options: KEYS.map((k) => [k, k]), default: 'C major' },
      { key: 'language', type: 'select', label: 'Lyrics language', options: LANGS, default: 'en' },
      f.seed(),
    ],
    build(input) {
      const lyrics = String(input.params.lyrics ?? '').trim()
      return {
        workflow: input.params.model === 'aio' ? 'ace-step/workflows/ace_step_aio.api.json' : 'ace-step/workflows/ace_step_split.api.json',
        set: [
          ['5', 'tags', input.prompt],
          ['5', 'lyrics', lyrics === '' ? '[instrumental]' : lyrics],
          ['5', 'bpm', Number(input.params.bpm) || 120],
          ['5', 'keyscale', input.params.key || 'C major'],
          ['5', 'language', input.params.language || 'en'],
          ['4', 'value', Number(input.params.duration) || 60],
          ['3', 'seed', seedOf(input)],
        ],
        images: [],
      }
    },
  },
  {
    id: 'minimax-music3', cat: 'audio', label: 'MiniMax Music 3', badge: 'Full songs', eta: 350, output: 'audio', loudness: MUSIC_LEVEL,
    textInputs: [{ port: 'lyrics', label: 'Lyrics', param: 'lyrics' }],
    blurb: 'Complete songs up to 5 minutes. Describe the style, the voice and the arrangement; Enhance writes that caption for you.',
    refs: { min: 0, max: 0 },
    promptLabel: 'Song description',
    placeholder: 'Warm bossa nova, 90 BPM, soft female voice in Portuguese, nylon guitar and brushed drums, opening up in the chorus…',
    models: {
      diffusion_models: ['minimax_music3_dit_fp16.safetensors'],
      text_encoders: ['minimax_music3_text_encoder_pruned_int8_convrot.safetensors'],
      vae: ['minimax_music3_dav.safetensors'],
    },
    fields: [
      { key: 'lyrics', type: 'textarea', label: 'Lyrics', default: '', placeholder: '[Verse]\n…\n[Chorus]\n…   (empty = instrumental)' },
      { ...f.duration(10, 300, 60), label: 'Longest' },
      f.seed(),
    ],
    build(input) {
      const lyrics = String(input.params.lyrics ?? '').trim()
      return {
        workflow: 'minimax-music3/workflows/text_to_music.api.json',
        set: [
          ['5', 'caption', lyrics === '' && !/no vocals|instrumental/i.test(input.prompt) ? `${input.prompt}\n\nVocal Details: No vocals, instrumental only.` : input.prompt],
          ['5', 'lyrics', lyrics === '' ? '[Instrumental]' : lyrics],
          ['5', 'max_duration', Number(input.params.duration) || 60],
          ['4', 'seed', seedOf(input)],
        ],
        images: [],
      }
    },
  },
  {
    id: 'stable-audio', cat: 'audio', label: 'Sound effects', badge: 'Stable Audio 3', eta: 40, output: 'audio',
    blurb: 'Sound effects, ambience, single instrument sounds and instrumental beds from a description. No speech or singing.',
    refs: { min: 0, max: 0 },
    promptLabel: 'Sound',
    placeholder: 'heavy wooden door creaking open slowly in a stone hall…',
    models: { checkpoints: ['stable_audio_3_medium_base.safetensors'], text_encoders: ['t5gemma_b_b_ul2.safetensors'] },
    fields: [f.duration(1, 180, 5), f.count(), f.seed()],
    build(input) {
      const seconds = Number(input.params.duration) || 5
      // The model was trained on prompts that end with the length.
      const prompt = `${input.prompt.trim().replace(/[.,]\s*$/, '')}. Length: ${seconds} seconds`
      return {
        workflow: 'stable-audio3/workflows/text_to_audio.api.json',
        set: [['3', 'text', prompt], ['5', 'seconds', seconds], ['6', 'seed', seedOf(input)]],
        images: [],
      }
    },
  },
  {
    id: 'kokoro', cat: 'audio', label: 'Kokoro Voice', badge: 'Local CPU', eta: 15, local: true, runner: 'kokoro', output: 'audio', loudness: SPEECH_LEVEL,
    blurb: 'Narration and voiceover in 9 languages. Runs on the CPU, no GPU needed.',
    refs: { min: 0, max: 0 },
    promptLabel: 'Script',
    placeholder: 'Welcome back to the channel. Today we are building a game in one afternoon…',
    fields: [
      { key: 'voice', type: 'select', label: 'Voice', options: KOKORO_VOICES, default: 'af_heart' },
      { key: 'speed', type: 'slider', label: 'Speed', min: 0.7, max: 1.4, step: 0.05, default: 1.0, unit: '×' },
    ],
  },

  {
    id: 'voice-clone', cat: 'audio', label: 'Qwen3 Voice Clone', badge: 'Clone', eta: 90, output: 'audio', loudness: SPEECH_LEVEL,
    blurb: 'Any script in the voice from a 5-20 s sample (audio, or a video with speech).',
    refs: { min: 1, max: 1, label: 'Voice sample', accept: 'audio' },
    promptLabel: 'Script',
    placeholder: 'Olá! Essa é a minha voz clonada, rodando tudo localmente.',
    fields: [
      { key: 'language', type: 'select', label: 'Script language', options: CLONE_LANGS.map((l) => [l, l]), default: 'Auto' },
      { key: 'transcript', type: 'textarea', label: 'Sample transcript', default: '', placeholder: 'What the sample says, word for word (empty = Whisper transcribes it)' },
      { key: 'model', type: 'segment', label: 'Model', options: [['1.7B', '1.7B'], ['0.6B', '0.6B fast']], default: '1.7B' },
      { key: 'temperature', type: 'slider', label: 'Expressiveness', min: 0.5, max: 1.3, step: 0.05, default: 0.9 },
      f.seed(),
    ],
    build(input) {
      const transcript = String(input.params.transcript ?? '').trim()
      const set = [
        ['3', 'target_text', input.prompt],
        ['3', 'language', CLONE_LANGS.includes(input.params.language) ? input.params.language : 'Auto'],
        ['3', 'model_size', input.params.model === '0.6B' ? '0.6B' : '1.7B'],
        ['3', 'temperature', Number(input.params.temperature) || 0.9],
        ['3', 'seed', seedOf(input)],
      ]
      if (transcript !== '') set.push(['3', 'reference_text', transcript])
      return {
        // With a transcript the Whisper node is skipped; without one it fills reference_text.
        workflow: transcript === '' ? 'voice-clone/workflows/clone.api.json' : 'voice-clone/workflows/clone_transcript.api.json',
        set,
        images: [['1', 'audio', input.refs[0]]],
      }
    },
  },

  {
    id: 'voice-design', cat: 'audio', label: 'Voice Design', badge: 'New voice', eta: 35, output: 'audio', loudness: SPEECH_LEVEL,
    blurb: 'Describe a voice and it reads your script. Feed the result to Qwen3 Voice Clone to keep using that voice.',
    refs: { min: 0, max: 0 },
    promptLabel: 'Script',
    placeholder: 'Boa noite. Hoje eu vou contar a história de um farol que nunca apagava…',
    textInputs: [{ port: 'voice', label: 'Voice', param: 'voice' }],
    fields: [
      { key: 'voice', type: 'textarea', label: 'Voice', default: '', placeholder: 'A warm, low-pitched woman in her fifties, calm and close, slightly husky' },
      { key: 'language', type: 'select', label: 'Script language', options: CLONE_LANGS.map((l) => [l, l]), default: 'Auto' },
      { key: 'temperature', type: 'slider', label: 'Expressiveness', min: 0.5, max: 1.3, step: 0.05, default: 0.9 },
      f.seed(),
    ],
    build(input) {
      return {
        workflow: 'voice-clone/workflows/design.api.json',
        set: [
          ['3', 'text', input.prompt],
          ['3', 'instruct', String(input.params.voice ?? '').trim() || 'A clear, natural, friendly adult voice at a relaxed pace.'],
          ['3', 'language', CLONE_LANGS.includes(input.params.language) ? input.params.language : 'Auto'],
          ['3', 'temperature', Number(input.params.temperature) || 0.9],
          ['3', 'seed', seedOf(input)],
        ],
        images: [],
      }
    },
  },
  {
    id: 'transcribe', cat: 'audio', label: 'Transcribe', badge: 'Speech to text', eta: 20, noPrompt: true, output: 'text',
    blurb: 'Writes down what is said or sung in an audio file or a video, in 30 languages.',
    refs: { min: 1, max: 1, label: 'Audio or video', accept: 'audio' },
    fields: [
      { key: 'language', type: 'select', label: 'Language', options: CLONE_LANGS.map((l) => [l, l]), default: 'Auto' },
      { key: 'context', type: 'textarea', label: 'Names and terms', default: '', placeholder: 'Names, brands or the topic, to help it spell them (optional)' },
    ],
    build(input) {
      const language = CLONE_LANGS.includes(input.params.language) ? input.params.language : 'Auto'
      return {
        workflow: 'transcribe/workflows/transcribe.api.json',
        set: [['3', 'language', language === 'Auto' ? 'auto' : language], ['3', 'context', String(input.params.context ?? '').trim()]],
        images: [['1', 'audio', input.refs[0]]],
      }
    },
  },
  {
    id: 'drama3', cat: 'audio', label: 'Fish Drama 3', badge: 'Acting', eta: 120, output: 'audio', loudness: SPEECH_LEVEL,
    blurb: 'Acted speech and dialogue with cues like [sighs] or <whisper>. Add a sample to clone a voice.',
    refs: { min: 0, max: 1, label: 'Voice sample (optional)', accept: 'audio' },
    promptLabel: 'Script',
    placeholder: '[sighs] I told you this would happen. <whisper>Don\'t look now.</whisper> [laughs] Fine, you win.',
    fields: [
      { key: 'language', type: 'select', label: 'Language', options: CLONE_LANGS.map((l) => [l, l]), default: 'Auto' },
      { key: 'transcript', type: 'textarea', label: 'Sample transcript', default: '', placeholder: 'What the sample says, word for word (empty = Qwen3-ASR transcribes it)' },
      { key: 'speakers', type: 'select', label: 'Dialogue', options: [['one take per line', 'One take per line'], ['one take per line, hearing the line before', 'Hear the line before'], ['together', 'Whole scene together']], default: 'one take per line' },
      { key: 'temperature', type: 'slider', label: 'Expressiveness', min: 0.7, max: 1.3, step: 0.05, default: 1.0 },
      f.seed(),
    ],
    build(input) {
      const transcript = String(input.params.transcript ?? '').trim()
      const clone = input.refs.length > 0
      const language = CLONE_LANGS.includes(input.params.language) ? input.params.language : 'Auto'
      const set = [
        ['3', 'text', withLanguageHint(input.prompt, language)],
        ['3', 'speakers', input.params.speakers || 'one take per line'],
        ['3', 'temperature', Number(input.params.temperature) || 1.0],
        ['3', 'seed', seedOf(input)],
      ]
      if (clone && transcript !== '') set.push(['9', 'transcript', transcript])
      // The same language for the sample's transcription; Auto lets Qwen3-ASR detect it.
      if (clone && transcript === '') set.push(['8', 'language', language === 'Auto' ? 'auto' : language])
      return {
        // Without a sample the model invents a voice per seed; with one, Qwen3-ASR fills a missing transcript.
        workflow: !clone ? 'drama3-tts/workflows/tts.api.json' : transcript === '' ? 'drama3-tts/workflows/clone.api.json' : 'drama3-tts/workflows/clone_transcript.api.json',
        set,
        images: clone ? [['6', 'audio', input.refs[0]]] : [],
        // The experts take ~48 GB of the box's RAM; drop whatever the last job left loaded.
        freeFirst: true,
      }
    },
  },

  // ── 3D ───────────────────────────────────────────────────────────────────
  {
    id: 'text-3d', cat: '3d', label: 'Text→3D', badge: 'GLB', eta: 240, output: 'model',
    blurb: 'Z-Image concept → TripoSplat → textured mesh, splat and turntable.',
    refs: { min: 0, max: 0 },
    placeholder: 'a wooden treasure chest with iron bands',
    fields: [f.seed()],
    build(input) {
      const s = seedOf(input)
      return {
        workflow: 'triposplat-3d/workflows/text_to_3d.api.json',
        set: [['20', 'string_a', input.prompt], ['27', 'seed', s], ['10', 'seed', (s * 7 + 1) % (SEED_MAX + 1)]],
        images: [],
      }
    },
  },
  {
    id: 'image-3d', cat: '3d', label: 'Image→3D', badge: 'GLB', eta: 200, noPrompt: true, output: 'model',
    blurb: 'One object photo or render → textured mesh and turntable.',
    refs: { min: 1, max: 1, label: 'Object image', accept: 'image' },
    fields: [f.seed()],
    build(input) {
      return {
        workflow: 'triposplat-3d/workflows/image_to_3d.api.json',
        set: [['10', 'seed', seedOf(input)]],
        images: [['1', 'image', input.refs[0]]],
      }
    },
  },

  // ── Text (canvas only) ───────────────────────────────────────────────────
  {
    id: 'llm', cat: 'text', label: 'LLM Assistant', badge: 'Text', eta: 20, runner: 'llm', output: 'text', canvasOnly: true, promptOptional: true,
    blurb: 'Writes text with your local LLM: prompts, lyrics, scripts, image descriptions. Feed it text and images.',
    refs: { min: 0, max: 2, label: 'Images to look at', accept: 'image', slots: ['Image 1', 'Image 2'] },
    promptLabel: 'Input',
    placeholder: 'An idea, a rough prompt or a topic…',
    fields: [
      { key: 'preset', type: 'select', label: 'Task', options: Object.entries(LLM_PRESETS).map(([k, v]) => [k, v[0]]), default: 'image' },
      { key: 'instruction', type: 'textarea', label: 'Custom instruction', default: '', placeholder: 'Used when Task is Custom, else added to the task: "make it funny", "Portuguese"…' },
    ],
  },
]

export const CATEGORIES = [
  { id: 'image', label: 'Image' },
  { id: 'video', label: 'Video' },
  { id: 'audio', label: 'Audio' },
  { id: '3d', label: '3D' },
]

// A 16 GB card cannot keep the int8 video UNETs the bundled H3 workflows name (20-21 GB) in
// VRAM. The same pruned models exist as Q5 GGUF (13.9-16.3 GB), loaded by ComfyUI-GGUF's
// `UnetLoaderGGUF`. With GENERATIVE_VIDEO_UNET=gguf the host half rewrites every video
// graph before it is submitted; without the setting the graphs go as they are.
// (Contributed by wizardeur/dsh-generative.)
export const VIDEO_UNET_GGUF = {
  'fastvideo_fasth3_8step_v2_pruned_int8_convrot.safetensors': 'fastvideo_fasth3_8step_v2_pruned-Q5_K_M.gguf',
  'minimax_h3_fl2va_pruned_int8_convrot.safetensors': 'minimax_h3_fl2va_pruned-Q5_0.gguf',
}

/** Rewrite the video UNET loaders of a graph (in place) to ComfyUI-GGUF's loader.
 *  An `UNETLoader` naming one of the int8 files becomes `UnetLoaderGGUF` with its Q5 file;
 *  the ref2va `GGUFLoaderKJ` (KJNodes) becomes the same loader, so one node pack serves
 *  every video tool. Loaders that are not in the map are left alone. */
export function adaptVideoUnet(graph) {
  for (const node of Object.values(graph)) {
    if (node?.class_type === 'UNETLoader' && node.inputs?.unet_name in VIDEO_UNET_GGUF) {
      node.class_type = 'UnetLoaderGGUF'
      node.inputs = { unet_name: VIDEO_UNET_GGUF[node.inputs.unet_name] }
    } else if (node?.class_type === 'GGUFLoaderKJ') {
      node.class_type = 'UnetLoaderGGUF'
      node.inputs = { unet_name: node.inputs.model_name }
    }
  }
  return graph
}

/** Catalog as sent to the browser: everything but `build`. */
export function publicCatalog() {
  return {
    categories: CATEGORIES,
    tools: TOOLS.map(({ build, ...rest }) => rest),
  }
}

/** Field defaults of a tool, so a canvas node with partial params still runs. */
export function defaultsOf(tool) {
  const out = {}
  for (const field of tool.fields ?? []) out[field.key] = field.default
  return out
}

/**
 * Can an output of kind `from` feed an input that accepts `want`?
 * A video feeds an image input with its last frame and a voice input with its
 * sound; a 3D job feeds image or video inputs with its concept or turntable.
 */
export function canFeed(from, want) {
  if (from === want) return true
  if (from === 'video') return want === 'image' || want === 'audio'
  if (from === 'model') return want === 'image' || want === 'video'
  return false
}

/**
 * The input ports a canvas node of this tool shows, in order: the prompt
 * (`text`), extra text inputs (ACE-Step lyrics), then one port per reference
 * slot (`ref0`, `ref1`). lib/client.js draws the same list.
 */
export function inputPortsOf(tool) {
  if (!tool) return []
  const list = []
  if (!tool.noPrompt) list.push({ port: 'text', label: tool.promptLabel ?? 'Prompt', want: 'text', multi: true })
  for (const t of tool.textInputs ?? []) list.push({ port: t.port, label: t.label, want: 'text', multi: true })
  const r = tool.refs ?? {}
  for (let i = 0; i < (r.max ?? 0); i++) {
    const label = r.slots?.[i] ?? (r.max > 1 ? `${r.label ?? 'Reference'} ${i + 1}` : (r.label ?? 'Reference'))
    list.push({ port: `ref${i}`, label, want: r.accept ?? 'image', required: i < (r.min ?? 0) })
  }
  return list
}

export function toolById(id) {
  return TOOLS.find((tool) => tool.id === id)
}
