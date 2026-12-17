#!/usr/bin/env node
/**
 * Runs every tests/test-*.mjs in its own node process and prints one line per
 * file. Each test talks to fakes only (no ComfyUI, no LLM server, no network).
 *
 * usage: npm test   (or: node tests/run.mjs [name-filter])
 */
import { spawnSync } from 'node:child_process'
import { readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const filter = process.argv[2] ?? ''
const files = readdirSync(HERE).filter((f) => /^test-.*\.mjs$/.test(f) && f.includes(filter)).sort()
let failed = 0
for (const file of files) {
  const t0 = Date.now()
  const run = spawnSync(process.execPath, [join(HERE, file)], { encoding: 'utf8', timeout: 120000 })
  const ok = run.status === 0
  if (!ok) failed += 1
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${file} (${Date.now() - t0} ms)`)
  if (!ok) process.stdout.write((run.stdout || '') + (run.stderr || ''))
}
console.log(failed === 0 ? `all ${files.length} passed` : `${failed} of ${files.length} failed`)
process.exit(failed === 0 ? 0 : 1)
