// Animation clips: JSON files named anim-<file-name>.json in a clips folder.
// { name, times[], tracks: { <Bone>: flat xyzw quaternions per frame }, hips: flat xyz per frame }
// Rotations are local to a T-pose rest with identity rest rotations; hips offsets
// are authored for a 0.95 m hip height and scaled to the character.
import fs from 'node:fs'
import path from 'node:path'

export interface Clip {
  // the clip's name inside the .glb (`Walk`, `Sit down`)
  name: string
  times: number[]
  tracks: Partial<Record<string, number[]>>
  hips?: number[]
  // A stretch fault in a core clip fails the build; in any other clip it only warns.
  core?: boolean
}

export const DEFAULT_CLIPS =
  'idle,walk,run,jog,sitting,sit-down,stand-up,talking,agree,head-shake,pick-up,jump-start,jump-in-air,phone-call,interact,pushing,crouch,dance'

export function defaultClipsDir(): string {
  return process.env.CLIPS_DIR ?? './clips'
}

// File names (without `anim-` and `.json`) of every clip in the folder, sorted.
export function clipFiles(dir: string = defaultClipsDir()): string[] {
  if (!fs.existsSync(dir)) return []
  return fs
    .readdirSync(dir)
    .filter((f) => f.startsWith('anim-') && f.endsWith('.json'))
    .map((f) => f.slice(5, -5))
    .sort()
}

export function readClipFile(dir: string, file: string): Clip {
  return JSON.parse(fs.readFileSync(path.join(dir, `anim-${file}.json`), 'utf8')) as Clip
}

// selection: comma-separated file names, 'all' or 'none'. Returns [] when the folder
// has no clips; throws on a name that isn't there.
export function loadClips(selection: string = DEFAULT_CLIPS, dir: string = defaultClipsDir()): Clip[] {
  if (selection === 'none') return []
  const have = clipFiles(dir)
  if (!have.length) return []
  const core = DEFAULT_CLIPS.split(',')
  const want = selection === 'all' ? have : selection.split(',')
  const missing = want.filter((w) => !have.includes(w))
  if (missing.length) {
    throw new Error(`unknown clip${missing.length > 1 ? 's' : ''}: ${missing.join(', ')}. Available: ${have.join(', ')}`)
  }
  return want.map((f) => {
    const d = readClipFile(dir, f)
    return { name: d.name, times: d.times, tracks: d.tracks, hips: d.hips, core: core.includes(f) }
  })
}
