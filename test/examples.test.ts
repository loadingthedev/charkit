import { describe, expect, test } from 'bun:test'
import fs from 'node:fs'
import path from 'node:path'
import { buildGLB } from '../src/build.ts'
import type { CharacterConfig } from '../src/config.ts'
import { validate } from '../src/schema.ts'
import parityNone from './parity-none.json'

const dir = path.join(import.meta.dir, '..', 'characters')
const names = fs
  .readdirSync(dir)
  .filter((f) => f.endsWith('.json'))
  .map((f) => f.slice(0, -5))
  .sort()

function load(name: string): CharacterConfig {
  return JSON.parse(fs.readFileSync(path.join(dir, name + '.json'), 'utf8'))
}

function sha256(bytes: Uint8Array): string {
  return new Bun.CryptoHasher('sha256').update(bytes).digest('hex')
}

test('every example has a reference hash', () => {
  expect(names).toEqual(Object.keys(parityNone).sort())
})

describe.each(names)('%s', (name) => {
  test('validates, builds without clips, passes the checks and matches the reference bytes', () => {
    const cfg = load(name)
    expect(validate(cfg)).toEqual([])
    const { glb, report, clips } = buildGLB(cfg, [])
    expect(clips).toHaveLength(0)
    expect(report.fails).toEqual([])
    expect(report.ok).toBe(true)
    expect(sha256(glb)).toBe((parityNone as Record<string, string>)[name])
  })
})
