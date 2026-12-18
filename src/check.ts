// Scripted checks on a built character: budget, weights, colours, floor contact, and how
// far every edge stretches in every clip (a torn or collapsed mesh shows up as a big ratio).
import type { Clip } from './clips.ts'
import { hexRgb } from './color.ts'
import type { CharacterConfig } from './config.ts'
import { CLIP_HIP_HEIGHT } from './glb.ts'
import { V, type Quat, type Vec3 } from './math.ts'
import type { Mesh, Vertex, Weights } from './mesh.ts'
import { BONES, PARENT, isBone, type BoneName, type Joints, type Skeleton } from './skeleton.ts'

function qmul(a: Quat, b: Quat): Quat {
  return [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ]
}

function qrot(q: Quat, v: Vec3): Vec3 {
  const u: Vec3 = [q[0], q[1], q[2]]
  const t = V.mul(V.cross(u, v), 2)
  return V.add(V.add(v, V.mul(t, q[3])), V.cross(u, t))
}

// Linear blend skinning of frame f of a clip: returns where a rest vertex ends up.
export function pose(J: Joints, clip: Clip, f: number): (v: Vertex) => Vec3 {
  const R = {} as Record<BoneName, Quat>
  const P = {} as Record<BoneName, Vec3>
  for (const b of BONES) {
    const track = clip.tracks[b]
    const q = (track ? track.slice(f * 4, f * 4 + 4) : [0, 0, 0, 1]) as Quat
    const par = PARENT[b]
    if (!par) {
      const k = J.Hips[1] / CLIP_HIP_HEIGHT
      R[b] = q
      P[b] = clip.hips
        ? [J.Hips[0] + clip.hips[f * 3] * k, J.Hips[1] + clip.hips[f * 3 + 1] * k, J.Hips[2] + clip.hips[f * 3 + 2] * k]
        : J.Hips
    } else {
      R[b] = qmul(R[par], q)
      P[b] = V.add(P[par], qrot(R[par], V.sub(J[b], J[par])))
    }
  }
  return (v) => {
    let o: Vec3 = [0, 0, 0]
    let s = 0
    for (const [b, w] of v.w) {
      const bone = b as BoneName
      o = V.mad(o, V.add(P[bone], qrot(R[bone], V.sub(v.p, J[bone]))), w)
      s += w
    }
    return V.mul(o, 1 / s)
  }
}

// Distinct vertices: solid ones, and those used only by two-sided cards.
function uniq(M: Mesh): { solid: Vertex[]; cards: Vertex[] } {
  const solid = new Set<Vertex>()
  const cards = new Set<Vertex>()
  for (const t of M.tris) for (const v of t.v) (t.two ? cards : solid).add(v)
  for (const v of solid) cards.delete(v)
  return { solid: [...solid], cards: [...cards] }
}

// glTF skins take 4 bones per vertex: trim here so the checks see the mesh that ships.
export function limitWeights(M: Mesh): void {
  const seen = new Set<Vertex>()
  for (const t of M.tris) {
    for (const v of t.v) {
      if (seen.has(v)) continue
      seen.add(v)
      const m = new Map<string, number>()
      for (const [b, w] of v.w) m.set(b, (m.get(b) || 0) + w)
      const ws = [...m].sort((a, b) => b[1] - a[1]).slice(0, 4)
      const s = ws.reduce((a, [, w]) => a + w, 0) || 1
      v.w = ws.map(([b, w]): [string, number] => [b, w / s])
    }
  }
}

// Clips were made for another body, so a foot or a belly can dip under the floor. Lift the
// hips on exactly the frames where that happens; jumps and frames already above the floor
// are untouched.
export function groundClips(M: Mesh, S: Skeleton, clips: Clip[], H: number): Clip[] {
  const { solid, cards } = uniq(M)
  const k = S.J.Hips[1] / CLIP_HIP_HEIGHT
  return clips.map((c) => {
    if (!c.hips) return c
    const hips = c.hips.slice()
    for (let f = 0; f < c.times.length; f++) {
      const sk = pose(S.J, c, f)
      let low = Infinity
      for (const v of solid) low = Math.min(low, sk(v)[1])
      // card tips may brush the floor
      for (const v of cards) low = Math.min(low, sk(v)[1] + 0.04 * H)
      if (low < 0) hips[f * 3 + 1] -= low / k
    }
    return { ...c, hips }
  })
}

// Which garment or part to look at for a stretch around this bone.
function part(b: string): string {
  if (/Foot|Toe/.test(b)) return 'shoes'
  if (/UpLeg|Leg/.test(b)) return 'bottom (or a long top)'
  if (/Arm|Shoulder|Hand/.test(b)) return 'sleeves'
  if (/Head|Neck/.test(b)) return 'head, hair or hat'
  return 'top or backpack'
}

const HEIGHT_RANGE: Record<string, [number, number]> = {
  kid: [1.0, 1.45],
  chibi: [0.8, 1.2],
  teen: [1.4, 1.8],
  adult: [1.5, 2.1],
}

const CHECKED_PALETTE_KEYS = ['skin', 'hair', 'top', 'bottom', 'shoe', 'accent', 'fur', 'furLow', 'drift', 'under', 'belly']

export interface CheckInput {
  cfg: CharacterConfig
  M: Mesh
  S: Skeleton
  clips: Clip[]
  budget?: number
}

export interface CheckReport {
  ok: boolean
  fails: string[]
  warns: string[]
  tris: number
  // rest height, floor to top
  height: number
  // largest edge stretch over all clips: ratio of posed to rest length
  worst: { r: number; clip?: string }
}

function strongestBone(w: Weights): string {
  return [...w].sort((x, y) => y[1] - x[1])[0][0]
}

export function check({ cfg, M, S, clips, budget = 6000 }: CheckInput): CheckReport {
  const fails: string[] = []
  const warns: string[] = []
  const T = M.tris
  const n = T.length
  const H = cfg.height
  if (n > budget) fails.push(`triangles ${n} over the ${budget} budget`)
  if (n < 600) fails.push(`only ${n} triangles: parts are missing`)
  if (T.some((t) => !t.col.every(Number.isFinite))) {
    fails.push('a colour is not a number: a palette key that a part needs is missing or misspelt')
  }

  const { solid, cards } = uniq(M)
  const verts = [...solid, ...cards]
  const used = new Set<string>()
  let lo = Infinity
  let hi = -Infinity
  for (const v of verts) {
    if (!v.p.every(Number.isFinite)) {
      fails.push('a vertex is not a number')
      break
    }
    lo = Math.min(lo, v.p[1])
    hi = Math.max(hi, v.p[1])
    const s = v.w.reduce((a, [, w]) => a + w, 0)
    if (!v.w.length || s < 0.5) {
      fails.push('a vertex has no bone weights')
      break
    }
    for (const [b, w] of v.w) {
      if (!isBone(b)) {
        fails.push('unknown bone ' + b)
        break
      }
      if (w / s > 0.05) used.add(b)
    }
  }
  if (Math.abs(lo) > 0.012 * H) fails.push(`feet are not on the ground at rest (lowest point y = ${lo.toFixed(3)} m)`)
  const idle = BONES.filter((b) => !used.has(b))
  if (idle.length) fails.push('bones that move nothing: ' + idle.join(', '))

  // distinct edges, so one bad edge is counted once however many triangles and frames share it
  const id = new Map(verts.map((v, i) => [v, i]))
  const E = new Map<number, [number, number, number]>()
  for (const t of T) {
    for (let e = 0; e < 3; e++) {
      const a = t.v[e]
      const b = t.v[(e + 1) % 3]
      const l0 = V.len(V.sub(a.p, b.p))
      if (l0 < 0.008 * H) continue
      const i = id.get(a) as number
      const j = id.get(b) as number
      E.set(i < j ? i * verts.length + j : j * verts.length + i, [i, j, l0])
    }
  }
  const edges = [...E.values()]

  let worst: CheckReport['worst'] = { r: 1 }
  for (const c of clips) {
    const frames = c.times.length
    const step = Math.max(1, Math.floor(frames / 10))
    const stretch = new Float32Array(edges.length).fill(1)
    let low = Infinity
    for (let f = 0; f < frames; f += step) {
      const sk = pose(S.J, c, f)
      const P = verts.map((v) => sk(v))
      for (let i = 0; i < solid.length; i++) low = Math.min(low, P[i][1])
      edges.forEach(([i, j, l0], e) => {
        const r = V.len(V.sub(P[i], P[j])) / l0
        if (r > stretch[e]) stretch[e] = r
      })
    }
    let bad = 0
    let top = 0
    stretch.forEach((r, e) => {
      if (r > 2.6) bad++
      if (r > stretch[top]) top = e
    })
    const cw = stretch[top]
    const say = c.core === false ? warns : fails
    if (cw > worst.r) worst = { r: cw, clip: c.name }
    if (cw > 2.6) {
      const [i, j] = edges[top]
      const a = verts[i]
      const b = strongestBone(a.w)
      const b2 = strongestBone(verts[j].w)
      const where = `at ${Math.round((a.p[1] / H) * 100)}% of the height, between ${b} and ${b2}: look at the ${part(b)}`
      if (bad > 5 || cw > 3.5) {
        say.push(`"${c.name}": ${bad} edges stretch past 2.6x (worst ${cw.toFixed(1)}x ${where})`)
      } else {
        warns.push(`"${c.name}": ${bad} edge${bad > 1 ? 's' : ''} stretch${bad > 1 ? '' : 'es'} ${cw.toFixed(1)}x ${where}`)
      }
    }
    if (low < -0.015 * H) say.push(`"${c.name}": the body goes ${(-low).toFixed(2)} m under the floor`)
  }

  const proportions = cfg.kind === 'creature' ? undefined : cfg.proportions
  const range = cfg.kind === 'creature' ? null : HEIGHT_RANGE[proportions ?? 'kid']
  if (range && (H < range[0] || H > range[1])) {
    warns.push(
      `height ${H} m is unusual for "${proportions ?? 'kid'}" proportions (${range[0]}–${range[1]} m)${proportions ? '' : ': set "proportions"'}`,
    )
  }

  // colour: a muted palette reads as designed; neon reads as a toy
  const cols: [string, unknown][] = Object.entries(cfg.palette ?? {})
    .filter(([k]) => CHECKED_PALETTE_KEYS.includes(k))
    .map(([k, h]) => ['palette.' + k, h])
  if (cfg.kind !== 'creature') {
    if (cfg.hat?.color) cols.push(['hat.color', cfg.hat.color])
    ;(cfg.extras ?? []).forEach((e, i) => e.color && cols.push([`extras[${i}].color`, e.color]))
  }
  for (const [k, h] of cols) {
    for (const hex of ([] as unknown[]).concat(h ?? [])) {
      if (typeof hex !== 'string' || hex[0] !== '#') continue
      const [r, g, b] = hexRgb(hex)
      const mxc = Math.max(r, g, b)
      const mn = Math.min(r, g, b)
      const l = (mxc + mn) / 2
      const s = mxc === mn ? 0 : (mxc - mn) / (1 - Math.abs(2 * l - 1))
      if (s > 0.78 && l > 0.25 && l < 0.8) warns.push(`${k} ${hex} is very saturated (${s.toFixed(2)}): mute it`)
    }
  }
  return { ok: !fails.length, fails, warns, tris: n, height: hi - lo, worst }
}
