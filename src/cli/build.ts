// bun run build characters/<name>.json [--clips=idle,walk,run | all | none] [--out=dir]
// bun run build --list-clips
// Builds <out>/<name>.glb, runs the checks, and exits 1 if one fails.
import fs from 'node:fs'
import path from 'node:path'
import { buildGLB } from '../build.ts'
import { clipFiles, defaultClipsDir, loadClips, readClipFile, type Clip } from '../clips.ts'
import type { CharacterConfig } from '../config.ts'
import { validate } from '../schema.ts'

const argv = process.argv.slice(2)
const args = argv.filter((a) => !a.startsWith('--'))
const opt: Record<string, string | undefined> = Object.fromEntries(
  argv.filter((a) => a.startsWith('--')).map((a) => a.slice(2).split('=')),
)
const clipsDir = defaultClipsDir()

function stop(head: string, lines: string[]): never {
  console.log(head)
  for (const l of lines) console.log('  FAIL: ' + l)
  console.log('  checks FAILED')
  process.exit(1)
}

function message(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}

if ('list-clips' in opt) {
  for (const f of clipFiles(clipsDir)) console.log(`${f.padEnd(28)} ${readClipFile(clipsDir, f).name}`)
  process.exit(0)
}

const file = args[0]
let cfg: CharacterConfig
try {
  cfg = JSON.parse(fs.readFileSync(file as string, 'utf8'))
} catch (e) {
  stop(`${file}: cannot read config`, [message(e)])
}
const bad = validate(cfg)
if (bad.length) stop(`${cfg.name ?? file}: config rejected`, bad)

const dir = opt.out || 'out'
fs.mkdirSync(dir, { recursive: true })

let clips: Clip[] = []
if (opt.clips !== 'none' && !clipFiles(clipsDir).length) {
  console.log(`  note: no clips in ${clipsDir} (set CLIPS_DIR); building without animations`)
} else {
  try {
    clips = loadClips(opt.clips, clipsDir)
  } catch (e) {
    stop(`${cfg.name}: clips rejected`, [message(e)])
  }
}

const { glb, report: r, clips: written } = buildGLB(cfg, clips)
const out = path.join(dir, cfg.name + '.glb')
fs.writeFileSync(out, glb)
const worstClip = r.worst.clip ? ' in ' + r.worst.clip : ''
console.log(
  `${cfg.name}: ${r.tris} tris, ${r.height.toFixed(2)} m, ${written.length} clips, worst stretch ${r.worst.r.toFixed(1)}x${worstClip} -> ${out}`,
)
for (const w of r.warns) console.log('  warn: ' + w)
for (const f of r.fails) console.log('  FAIL: ' + f)
console.log(r.ok ? '  checks passed' : '  checks FAILED')
process.exit(r.ok ? 0 : 1)
