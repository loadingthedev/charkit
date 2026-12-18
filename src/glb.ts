// Binary glTF 2.0 writer: one skinned mesh, vertex colours, two materials (solid and
// double-sided cards), and the clips as rotation tracks plus a hips translation track.
import type { Clip } from './clips.ts'
import { V, type Vec3 } from './math.ts'
import type { ShadedVertex } from './normals.ts'
import { BONES, PARENT } from './skeleton.ts'

const FLOAT = 5126
const UNSIGNED_BYTE = 5121
const ARRAY_BUFFER = 34962
const GLB_MAGIC = 0x46546c67
const CHUNK_JSON = 0x4e4f534a
const CHUNK_BIN = 0x004e4942

// Hip offsets in clips are authored for a 0.95 m hip height.
export const CLIP_HIP_HEIGHT = 0.95

type AccessorType = 'SCALAR' | 'VEC3' | 'VEC4' | 'MAT4'
const COMPONENTS: Record<AccessorType, number> = { SCALAR: 1, VEC3: 3, VEC4: 4, MAT4: 16 }

interface BufferView {
  buffer: number
  byteOffset: number
  byteLength: number
  target?: number
}

interface Accessor {
  bufferView: number
  componentType: number
  count: number
  type: AccessorType
  min?: number[]
  max?: number[]
}

interface GltfNode {
  name: string
  children?: number[]
  mesh?: number
  skin?: number
  translation?: Vec3
  rotation?: [number, number, number, number]
}

interface Sampler {
  input: number
  output: number
  interpolation: 'LINEAR'
}

interface Channel {
  sampler: number
  target: { node: number; path: 'rotation' | 'translation' }
}

export interface GlbInput {
  name: string
  // three consecutive vertices make one triangle
  verts: ShadedVertex[]
  // world rest position of every joint
  joints: Record<string, Vec3>
  clips?: Clip[]
  extraBones?: string[]
  extraParent?: Record<string, string>
}

export function writeGLB({ name, verts, joints, clips = [], extraBones = [], extraParent = {} }: GlbInput): Uint8Array {
  const bones: string[] = [...BONES, ...extraBones]
  const parent: Record<string, string> = { ...PARENT, ...extraParent }
  const boneIndex = new Map(bones.map((b, i) => [b, i]))
  const index = (bone: string): number => boneIndex.get(bone) as number
  const hips = index('Hips')

  const chunks: Uint8Array[] = []
  const views: BufferView[] = []
  const accessors: Accessor[] = []
  let offset = 0

  const push = (
    arr: Float32Array | Uint8Array,
    type: AccessorType,
    componentType: number,
    target?: number,
    minmax = false,
  ): number => {
    const bytes = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength)
    const pad = (4 - (bytes.length % 4)) % 4
    views.push({ buffer: 0, byteOffset: offset, byteLength: bytes.length, ...(target ? { target } : {}) })
    chunks.push(bytes, new Uint8Array(pad))
    offset += bytes.length + pad
    const per = COMPONENTS[type]
    const accessor: Accessor = { bufferView: views.length - 1, componentType, count: arr.length / per, type }
    if (minmax) {
      const min = Array<number>(per).fill(Infinity)
      const max = Array<number>(per).fill(-Infinity)
      for (let i = 0; i < arr.length; i++) {
        min[i % per] = Math.min(min[i % per], arr[i])
        max[i % per] = Math.max(max[i % per], arr[i])
      }
      accessor.min = min
      accessor.max = max
    }
    accessors.push(accessor)
    return accessors.length - 1
  }

  const primitives = []
  for (const two of [false, true]) {
    const vs = verts.filter((v) => v.two === two)
    if (!vs.length) continue
    const P = new Float32Array(vs.length * 3)
    const N = new Float32Array(vs.length * 3)
    const C = new Float32Array(vs.length * 3)
    const J = new Uint8Array(vs.length * 4)
    const W = new Float32Array(vs.length * 4)
    vs.forEach((v, i) => {
      P.set(v.p, i * 3)
      N.set(v.n, i * 3)
      C.set(v.col, i * 3)
      const summed = new Map<string, number>()
      for (const [b, w] of v.w) {
        if (!boneIndex.has(b)) throw new Error('unknown bone ' + b)
        summed.set(b, (summed.get(b) || 0) + w)
      }
      // glTF skins take four bones per vertex: keep the strongest, renormalised
      const ws = [...summed].sort((a, b) => b[1] - a[1]).slice(0, 4)
      const s = ws.reduce((a, [, w]) => a + w, 0) || 1
      ws.forEach(([b, w], k) => {
        J[i * 4 + k] = index(b)
        W[i * 4 + k] = w / s
      })
    })
    primitives.push({
      attributes: {
        POSITION: push(P, 'VEC3', FLOAT, ARRAY_BUFFER, true),
        NORMAL: push(N, 'VEC3', FLOAT, ARRAY_BUFFER),
        COLOR_0: push(C, 'VEC3', FLOAT, ARRAY_BUFFER),
        JOINTS_0: push(J, 'VEC4', UNSIGNED_BYTE, ARRAY_BUFFER),
        WEIGHTS_0: push(W, 'VEC4', FLOAT, ARRAY_BUFFER),
      },
      material: two ? 1 : 0,
      mode: 4,
    })
  }

  // Rest rotations are identity, so each inverse bind matrix is a translation.
  const ibm = new Float32Array(bones.length * 16)
  bones.forEach((b, i) => {
    const p = joints[b]
    ibm.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -p[0], -p[1], -p[2], 1], i * 16)
  })
  const ibmAccessor = push(ibm, 'MAT4', FLOAT)

  // nodes: 0 root, 1 mesh, 2.. bones
  const nodes: GltfNode[] = [
    { name, children: [1, 2 + hips] },
    { name: name + '-mesh', mesh: 0, skin: 0 },
  ]
  for (const b of bones) {
    const p = joints[b]
    const q: Vec3 = parent[b] ? joints[parent[b]] : [0, 0, 0]
    nodes.push({ name: b, translation: V.sub(p, q), rotation: [0, 0, 0, 1] })
  }
  bones.forEach((b, i) => {
    const kids = bones.map((c, k) => (parent[c] === b ? 2 + k : -1)).filter((k) => k >= 0)
    if (kids.length) nodes[2 + i].children = kids
  })

  const animations = clips.map((c) => {
    const timeAccessor = push(new Float32Array(c.times), 'SCALAR', FLOAT, undefined, true)
    const samplers: Sampler[] = []
    const channels: Channel[] = []
    for (const b of bones) {
      const track = c.tracks[b]
      if (!track) continue
      samplers.push({ input: timeAccessor, output: push(new Float32Array(track), 'VEC4', FLOAT), interpolation: 'LINEAR' })
      channels.push({ sampler: samplers.length - 1, target: { node: 2 + index(b), path: 'rotation' } })
    }
    if (c.hips) {
      const h = new Float32Array(c.hips.length)
      const rest = joints.Hips
      const k = rest[1] / CLIP_HIP_HEIGHT
      for (let i = 0; i < h.length; i += 3) {
        h[i] = rest[0] + c.hips[i] * k
        h[i + 1] = rest[1] + c.hips[i + 1] * k
        h[i + 2] = rest[2] + c.hips[i + 2] * k
      }
      samplers.push({ input: timeAccessor, output: push(h, 'VEC3', FLOAT), interpolation: 'LINEAR' })
      channels.push({ sampler: samplers.length - 1, target: { node: 2 + hips, path: 'translation' } })
    }
    return { name: c.name, samplers, channels }
  })

  const material = (two: boolean) => ({
    name: two ? 'cards' : 'body',
    pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], metallicFactor: 0, roughnessFactor: 0.9 },
    doubleSided: two,
  })
  // Key order matters: it is part of the file's bytes.
  const json = {
    asset: { version: '2.0', generator: 'charkit' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes,
    meshes: [{ name, primitives }],
    materials: [material(false), material(true)],
    skins: [{ joints: bones.map((_, i) => 2 + i), inverseBindMatrices: ibmAccessor, skeleton: 2 + hips }],
    accessors,
    bufferViews: views,
    buffers: [{ byteLength: offset }],
    ...(animations.length ? { animations } : {}),
  }

  const text = new TextEncoder().encode(JSON.stringify(json))
  const jsonPad = (4 - (text.length % 4)) % 4
  const jsonLength = text.length + jsonPad
  const binLength = offset
  const total = 12 + 8 + jsonLength + 8 + binLength
  const out = new Uint8Array(total)
  const view = new DataView(out.buffer)
  view.setUint32(0, GLB_MAGIC, true)
  view.setUint32(4, 2, true)
  view.setUint32(8, total, true)
  view.setUint32(12, jsonLength, true)
  view.setUint32(16, CHUNK_JSON, true)
  out.set(text, 20)
  out.fill(0x20, 20 + text.length, 20 + jsonLength)
  view.setUint32(20 + jsonLength, binLength, true)
  view.setUint32(24 + jsonLength, CHUNK_BIN, true)
  let at = 28 + jsonLength
  for (const chunk of chunks) {
    out.set(chunk, at)
    at += chunk.length
  }
  return out
}
