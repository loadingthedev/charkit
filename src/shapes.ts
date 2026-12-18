// Free-standing shapes: curved sweeps, low-poly balls and boxes.
import type { Color } from './color.ts'
import { cos, rng, sin, V, type Vec3 } from './math.ts'
import { vert, type Mesh, type TriOptions, type Vertex, type WeightSpec } from './mesh.ts'

export type SweepRadius = number | [number, number]

export interface SweepOptions {
  pts: Vec3[]
  // one radius for all points, one per point, or a function of the position 0..1
  // along the line; a [rx, ry] pair makes an elliptic section
  r: number | SweepRadius[] | ((t: number) => SweepRadius)
  n?: number
  color: Color | ((t: number) => Color)
  weight: WeightSpec
  flat?: boolean
  capA?: boolean
  capB?: boolean
  up?: Vec3
  crease?: number
  phase?: number
}

// Horns, tails, pigtails, straps.
export function sweep(M: Mesh, options: SweepOptions): void {
  const {
    pts,
    r,
    n = 6,
    color,
    weight,
    flat = false,
    capA = true,
    capB = true,
    up = [0, 1, 0],
    crease,
    phase = 0,
  } = options
  const g = M.newGroup(flat)
  const o: TriOptions = { group: g, flat, crease }
  const rings: Vertex[][] = []
  let prevU: Vec3 | undefined
  const last = pts.length - 1

  for (let i = 0; i < pts.length; i++) {
    const d = V.norm(V.sub(pts[Math.min(i + 1, last)], pts[Math.max(i - 1, 0)]))
    // carry the previous frame along the curve so the rings don't twist
    const u = prevU
      ? V.norm(V.sub(prevU, V.mul(d, V.dot(prevU, d))))
      : V.norm(V.cross(Math.abs(V.dot(up, d)) > 0.95 ? [1, 0, 0] : up, d))
    prevU = u
    const v = V.cross(d, u)
    const rr = typeof r === 'function' ? r(i / last) : Array.isArray(r) ? r[i] : r
    const [rx, ry] = Array.isArray(rr) ? rr : [rr, rr]
    const ring = Array.from({ length: n }, (_, j) => {
      const a = (j / n) * 2 * Math.PI + phase
      return vert(V.mad(V.mad(pts[i], u, cos(a) * rx), v, sin(a) * ry), weight)
    })
    rings.push(ring)
  }

  const col = (i: number): Color => (typeof color === 'function' ? color(i / last) : color)
  for (let i = 0; i < last; i++) {
    for (let j = 0; j < n; j++) {
      const j2 = (j + 1) % n
      M.quad(rings[i][j], rings[i][j2], rings[i + 1][j2], rings[i + 1][j], col(i), o)
    }
  }
  const cap = (i: number, flip: boolean): void => {
    const c = vert(pts[i], weight)
    for (let j = 0; j < n; j++) {
      const a = rings[i][j]
      const b = rings[i][(j + 1) % n]
      const capCol = col(Math.min(i, last - 1))
      if (flip) M.tri(c, b, a, capCol, { ...o, group: g + 0.5 })
      else M.tri(c, a, b, capCol, { ...o, group: g + 0.5 })
    }
  }
  if (capA) cap(0, true)
  if (capB) cap(last, false)
}

export interface BlobOptions {
  c: Vec3
  r: number | Vec3
  color: Color
  weight: WeightSpec
  // 0 = 20 faces, 1 = 80
  detail?: number
  flat?: boolean
  squash?: Vec3
  seed?: number
  rough?: number
}

// Low-poly ball or pebble: a subdivided icosahedron.
export function blob(M: Mesh, options: BlobOptions): void {
  const { c, r, color, weight, detail = 1, flat = false, squash = [1, 1, 1], seed = 0, rough = 0 } = options
  const t = (1 + Math.sqrt(5)) / 2
  const corners: Vec3[] = [
    [-1, t, 0],
    [1, t, 0],
    [-1, -t, 0],
    [1, -t, 0],
    [0, -1, t],
    [0, 1, t],
    [0, -1, -t],
    [0, 1, -t],
    [t, 0, -1],
    [t, 0, 1],
    [-t, 0, -1],
    [-t, 0, 1],
  ]
  const vs = corners.map((p) => V.norm(p))
  let fs: [number, number, number][] = [
    [0, 11, 5],
    [0, 5, 1],
    [0, 1, 7],
    [0, 7, 10],
    [0, 10, 11],
    [1, 5, 9],
    [5, 11, 4],
    [11, 10, 2],
    [10, 7, 6],
    [7, 1, 8],
    [3, 9, 4],
    [3, 4, 2],
    [3, 2, 6],
    [3, 6, 8],
    [3, 8, 9],
    [4, 9, 5],
    [2, 4, 11],
    [6, 2, 10],
    [8, 6, 7],
    [9, 8, 1],
  ]
  for (let d = 0; d < detail; d++) {
    const next: [number, number, number][] = []
    const midpoints = new Map<string, number>()
    const mid = (a: number, b: number): number => {
      const key = a < b ? a + '_' + b : b + '_' + a
      let index = midpoints.get(key)
      if (index === undefined) {
        vs.push(V.norm(V.add(vs[a], vs[b])))
        index = vs.length - 1
        midpoints.set(key, index)
      }
      return index
    }
    for (const [a, b, cc] of fs) {
      const ab = mid(a, b)
      const bc = mid(b, cc)
      const ca = mid(cc, a)
      next.push([a, ab, ca], [b, bc, ab], [cc, ca, bc], [ab, bc, ca])
    }
    fs = next
  }
  const R = rng(seed + 7)
  const rr: Vec3 = Array.isArray(r) ? r : [r, r, r]
  const P = vs.map((v) => {
    const k = 1 + (R() - 0.5) * rough
    const p: Vec3 = [
      c[0] + v[0] * rr[0] * squash[0] * k,
      c[1] + v[1] * rr[1] * squash[1] * k,
      c[2] + v[2] * rr[2] * squash[2] * k,
    ]
    return vert(p, weight)
  })
  const g = M.newGroup(flat)
  for (const [a, b, cc] of fs) M.tri(P[a], P[b], P[cc], color, { group: g, flat })
}

type BoxFace = 'bottom' | 'top' | 'front' | 'back' | 'right' | 'left'

export interface BoxOptions {
  c: Vec3
  // half sizes along the axes
  h: Vec3
  color: Color
  weight: WeightSpec
  ax?: [Vec3, Vec3, Vec3]
  // scale of the top face
  taper?: number
  flat?: boolean
  colors?: Partial<Record<BoxFace, Color>>
}

// Bevel-less box.
export function box(M: Mesh, options: BoxOptions): void {
  const {
    c,
    h,
    color,
    weight,
    ax = [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ],
    taper = 1,
    flat = true,
    colors,
  } = options
  const P: Vertex[] = []
  for (const sy of [-1, 1]) {
    for (const sz of [-1, 1]) {
      for (const sx of [-1, 1]) {
        const k = sy > 0 ? taper : 1
        P.push(vert(V.mad(V.mad(V.mad(c, ax[0], sx * h[0] * k), ax[1], sy * h[1]), ax[2], sz * h[2] * k), weight))
      }
    }
  }
  const g = M.newGroup(flat)
  const faces: [number, number, number, number, BoxFace][] = [
    [0, 1, 3, 2, 'bottom'],
    [4, 6, 7, 5, 'top'],
    [2, 3, 7, 6, 'front'],
    [1, 0, 4, 5, 'back'],
    [3, 1, 5, 7, 'right'],
    [0, 2, 6, 4, 'left'],
  ]
  faces.forEach(([a, b, cc, d, name], index) => {
    const col = colors?.[name] ?? color
    const n = V.cross(V.sub(P[b].p, P[a].p), V.sub(P[cc].p, P[a].p))
    const out = V.sub(V.mul(V.add(P[a].p, P[cc].p), 0.5), c)
    const o: TriOptions = { group: g + index * 0.1, flat }
    if (V.dot(n, out) >= 0) M.quad(P[a], P[b], P[cc], P[d], col, o)
    else M.quad(P[a], P[d], P[cc], P[b], col, o)
  })
}
