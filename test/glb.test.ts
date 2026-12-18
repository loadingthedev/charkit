import { expect, test } from 'bun:test'
import fs from 'node:fs'
import path from 'node:path'
import { buildCharacter, buildGLB } from '../src/build.ts'
import { limitWeights, pose } from '../src/check.ts'
import type { CharacterConfig } from '../src/config.ts'
import { BONES } from '../src/skeleton.ts'

const cfg: CharacterConfig = JSON.parse(
  fs.readFileSync(path.join(import.meta.dir, '..', 'characters', 'pip.json'), 'utf8'),
)

interface Gltf {
  asset: { version: string; generator: string }
  nodes: { name: string }[]
  meshes: { primitives: { attributes: Record<string, number>; mode: number }[] }[]
  skins: { joints: number[]; inverseBindMatrices: number }[]
  accessors: { count: number; bufferView: number; type: string; componentType: number }[]
  bufferViews: { byteOffset: number; byteLength: number }[]
  buffers: { byteLength: number }[]
}

function parse(glb: Uint8Array): { json: Gltf; binLength: number } {
  const dv = new DataView(glb.buffer, glb.byteOffset, glb.byteLength)
  expect(dv.getUint32(0, true)).toBe(0x46546c67) // 'glTF'
  expect(dv.getUint32(4, true)).toBe(2)
  expect(dv.getUint32(8, true)).toBe(glb.byteLength)
  const jsonLength = dv.getUint32(12, true)
  expect(dv.getUint32(16, true)).toBe(0x4e4f534a) // 'JSON'
  const json = JSON.parse(new TextDecoder().decode(glb.subarray(20, 20 + jsonLength))) as Gltf
  const binHeader = 20 + jsonLength
  expect(dv.getUint32(binHeader + 4, true)).toBe(0x004e4942) // 'BIN\0'
  return { json, binLength: dv.getUint32(binHeader, true) }
}

test('the GLB writer emits a valid container with consistent accessors', () => {
  const { glb } = buildGLB(cfg)
  expect(glb.byteLength % 4).toBe(0)
  const { json, binLength } = parse(glb)
  expect(json.asset).toEqual({ version: '2.0', generator: 'charkit' })
  expect(json.buffers[0].byteLength).toBe(binLength)
  for (const v of json.bufferViews) expect(v.byteOffset + v.byteLength).toBeLessThanOrEqual(binLength)

  const skin = json.skins[0]
  expect(skin.joints.map((j) => json.nodes[j].name)).toEqual([...BONES])
  expect(json.accessors[skin.inverseBindMatrices].count).toBe(BONES.length)

  const size: Record<string, number> = { SCALAR: 1, VEC3: 3, VEC4: 4, MAT4: 16 }
  const bytes: Record<number, number> = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 }
  for (const prim of json.meshes[0].primitives) {
    const counts = Object.values(prim.attributes).map((a) => json.accessors[a].count)
    expect(new Set(counts).size).toBe(1)
    // non-indexed triangle list
    expect(prim.mode).toBe(4)
    expect(counts[0]).toBeGreaterThan(0)
    expect(counts[0] % 3).toBe(0)
  }
  for (const a of json.accessors) {
    const view = json.bufferViews[a.bufferView]
    expect(a.count * size[a.type] * bytes[a.componentType]).toBeLessThanOrEqual(view.byteLength)
  }
})

test('skinning at rest leaves every vertex where it is', () => {
  const { M, S } = buildCharacter(cfg)
  limitWeights(M)
  const rest = pose(S.J, { name: 'rest', times: [0], tracks: {} }, 0)
  let worst = 0
  for (const t of M.tris) {
    for (const v of t.v) {
      const p = rest(v)
      worst = Math.max(worst, Math.abs(p[0] - v.p[0]), Math.abs(p[1] - v.p[1]), Math.abs(p[2] - v.p[2]))
    }
  }
  expect(worst).toBeLessThan(1e-12)
})

test('weights are limited to four bones that sum to one', () => {
  const { M } = buildCharacter(cfg)
  limitWeights(M)
  for (const t of M.tris) {
    for (const v of t.v) {
      expect(v.w.length).toBeLessThanOrEqual(4)
      const sum = v.w.reduce((s, [, x]) => s + x, 0)
      expect(Math.abs(sum - 1)).toBeLessThan(1e-9)
    }
  }
})
