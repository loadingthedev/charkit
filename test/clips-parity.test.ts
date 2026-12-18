// Runs only with CLIPS_DIR set to a folder holding the clips the reference files were built with.
import { describe, expect, test } from 'bun:test'
import fs from 'node:fs'
import path from 'node:path'
import { buildGLB } from '../src/build.ts'
import { loadClips } from '../src/clips.ts'
import type { CharacterConfig } from '../src/config.ts'
import parityDefault from './parity-default.json'

const clipsDir = process.env.CLIPS_DIR
const dir = path.join(import.meta.dir, '..', 'characters')

describe.skipIf(!clipsDir)('default clips', () => {
  test.each(Object.keys(parityDefault))('%s matches the reference bytes', (name) => {
    const cfg: CharacterConfig = JSON.parse(fs.readFileSync(path.join(dir, name + '.json'), 'utf8'))
    const { glb, report } = buildGLB(cfg, loadClips(undefined, clipsDir))
    expect(report.ok).toBe(true)
    const hash = new Bun.CryptoHasher('sha256').update(glb).digest('hex')
    expect(hash).toBe((parityDefault as Record<string, string>)[name])
  })
})
