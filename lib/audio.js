/**
 * Even loudness for finished audio.
 *
 * The speech models hand back quiet files (we measured -21 and -25 LUFS), so clips
 * chained in one project jump in volume. This raises or lowers a whole file by one
 * fixed gain towards a target and keeps it under -1 dBFS. Music stops where its peaks
 * reach that ceiling, so its dynamics stay as the model made them. Speech may go up to
 * `squeeze` dB further, with a limiter catching only the peaks: a few loud syllables
 * would otherwise keep the whole clip quiet. Without ffmpeg the file stays as it is.
 */
import { spawn } from 'node:child_process'
import { rename, unlink } from 'node:fs/promises'
import { extname } from 'node:path'

export const PEAK_CEILING = -1

/** The gain in dB for a file, or 0 when it is silent, unreadable or close enough already. */
export function gainFor({ loudness, peak }, { target, squeeze = 0 }) {
  if (!Number.isFinite(loudness) || !Number.isFinite(peak) || loudness <= -69) return 0
  const gain = Math.min(target - loudness, PEAK_CEILING + squeeze - peak)
  return Math.abs(gain) < 1 ? 0 : Math.round(gain * 10) / 10
}

/** Reads the summary ffmpeg's ebur128 filter prints at the end. */
export function parseLoudness(stderr) {
  const summary = String(stderr).split('Summary:').pop()
  return {
    loudness: Number(summary.match(/\bI:\s*(-?[\d.]+) LUFS/)?.[1] ?? NaN),
    peak: Number(summary.match(/\bPeak:\s*(-?[\d.]+) dBFS/)?.[1] ?? NaN),
  }
}

function ffmpeg(args) {
  return new Promise((resolve, reject) => {
    let stderr = ''
    const child = spawn('ffmpeg', ['-nostdin', '-hide_banner', '-nostats', ...args], { stdio: ['ignore', 'ignore', 'pipe'] })
    child.stderr.on('data', (d) => { stderr = (stderr + d).slice(-20000) })
    child.on('error', reject)
    child.on('close', (code) => (code === 0 ? resolve(stderr) : reject(new Error(`ffmpeg exited ${code}`))))
  })
}

/** Levels `file` in place to { target, squeeze }. Returns the gain used; 0 when nothing was changed. */
export async function levelAudio(file, level) {
  const ext = extname(file).toLowerCase()
  const codec = { '.mp3': ['-c:a', 'libmp3lame', '-q:a', '0'], '.flac': ['-c:a', 'flac'], '.wav': ['-c:a', 'pcm_s16le'] }[ext]
  if (codec === undefined) return 0
  const tmp = `${file.slice(0, -ext.length)}.level${ext}`
  try {
    const gain = gainFor(parseLoudness(await ffmpeg(['-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-'])), level)
    if (gain === 0) return 0
    await ffmpeg(['-v', 'error', '-y', '-i', file, '-map', '0:a', '-af', level.squeeze ? `volume=${gain}dB,alimiter=limit=${PEAK_CEILING}dB:level=disabled` : `volume=${gain}dB`, ...codec, tmp])
    await rename(tmp, file)
    return gain
  } catch {
    await unlink(tmp).catch(() => {})
    return 0
  }
}
