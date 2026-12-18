// Tube: a lofted surface you can also evaluate, so patches, strips and fur sit on it.
// a -> b is the axis; u, v span the cross-section.
import type { Color, Hex } from './color.ts'
import { clamp, cos, lerp, rng, sin, V, type Vec3 } from './math.ts'
import { vert, type Mesh, type TriOptions, type Vertex, type WeightFn, type WeightSpec, type Weights } from './mesh.ts'

// ru = half-width along u; vp / vn = depth toward +v / -v; du / dv shift the centre;
// sq = 2 round .. 6 boxy. r sets ru, vp and vn at once.
export interface StationInput {
  t: number
  r?: number
  ru?: number
  vp?: number
  vn?: number
  du?: number
  dv?: number
  sq?: number
}

export interface Station {
  t: number
  ru: number
  vp: number
  vn: number
  du: number
  dv: number
  sq: number
}

const STATION_KEYS = ['t', 'ru', 'vp', 'vn', 'du', 'dv', 'sq'] as const

export interface TubeOptions {
  a: Vec3
  b: Vec3
  u: Vec3
  v: Vec3
  st: StationInput[]
  // sides around the axis
  n?: number
  // Catmull-Rom rows inserted between stations
  sub?: number
  sq?: number
  weight: WeightSpec
}

export type RowColor = Color | ((row: number, t: number, col: number) => Color)

export interface TubeMeshOptions {
  color: RowColor
  capA?: boolean
  capB?: boolean
  flat?: boolean
  crease?: number
  two?: boolean
  weight?: WeightSpec
  from?: number
  to?: number
  skip?: (row: number, col: number) => boolean
}

export interface PatchOptions {
  t: number
  th: number
  hx: number
  hy: number
  off?: number
  color: Color
  // 'ellipse', or an outline of [x, y] points in units of (hx, hy), counter-clockwise
  shape?: 'ellipse' | [number, number][]
  segs?: number
  rot?: number
  weight?: WeightSpec
  rings?: number
  bulge?: number
  flat?: boolean
}

export interface StripOptions {
  // [th, t] points
  path: [number, number][]
  width: number
  off?: number
  color: Color
  weight?: WeightSpec
  taper?: number
}

export interface FurOptions {
  rows: number
  len: number
  width: number
  lift?: number
  colors: Hex[]
  seed?: number
  weight?: WeightSpec
  t0?: number
  t1?: number
  // 0: cards point toward t = 0; 1: toward t = 1
  toward?: number
  skip?: (t: number, th: number) => boolean
  jitter?: number
  tipLift?: number
  droop?: number
  drift?: Hex
}

function toStation(s: StationInput, sq: number): Station {
  return {
    t: s.t,
    ru: s.ru ?? s.r ?? NaN,
    vp: s.vp ?? s.r ?? NaN,
    vn: s.vn ?? s.vp ?? s.r ?? NaN,
    du: s.du ?? 0,
    dv: s.dv ?? 0,
    sq: s.sq ?? sq,
  }
}

export class Tube {
  a: Vec3
  b: Vec3
  u: Vec3
  v: Vec3
  n: number
  weight: WeightSpec
  L: number
  rows: Station[]
  grid: Vec3[][]
  private gridWeights?: Weights[][]

  constructor({ a, b, u, v, st, n = 12, sub = 0, sq = 2, weight }: TubeOptions) {
    this.a = a
    this.b = b
    this.u = V.norm(u)
    this.v = V.norm(v)
    this.n = n
    this.weight = weight
    this.L = V.len(V.sub(b, a))
    const stations = st.map((s) => toStation(s, sq)).sort((p, q) => p.t - q.t)
    let rows = stations
    if (sub) {
      rows = []
      for (let i = 0; i < stations.length - 1; i++) {
        const steps = i === stations.length - 2 ? sub + 1 : sub
        for (let k = 0; k < steps; k++) {
          const f = k / sub
          const p0 = stations[Math.max(0, i - 1)]
          const p1 = stations[i]
          const p2 = stations[i + 1]
          const p3 = stations[Math.min(stations.length - 1, i + 2)]
          const o = { ...p1 }
          for (const key of STATION_KEYS) {
            const m1 = (p2[key] - p0[key]) / 2
            const m2 = (p3[key] - p1[key]) / 2
            const f2 = f * f
            const f3 = f2 * f
            o[key] =
              (2 * f3 - 3 * f2 + 1) * p1[key] + (f3 - 2 * f2 + f) * m1 + (-2 * f3 + 3 * f2) * p2[key] + (f3 - f2) * m2
          }
          for (const key of ['ru', 'vp', 'vn'] as const) {
            o[key] = Math.max(o[key], Math.min(p1[key], p2[key]) * 0.98)
          }
          rows.push(o)
        }
      }
    }
    this.rows = rows
    this.grid = rows.map((s) => Array.from({ length: n }, (_, j) => this.raw(s, (j / n) * Math.PI * 2)))
  }

  centre(s: Station): Vec3 {
    return V.mad(V.mad(V.lerp(this.a, this.b, s.t), this.u, s.du), this.v, s.dv)
  }

  // Superellipse cross-section point at angle th.
  raw(s: Station, th: number): Vec3 {
    const cs = cos(th)
    const sn = sin(th)
    const e = 2 / s.sq
    const x = s.ru * Math.sign(cs) * Math.abs(cs) ** e
    const y = (sn >= 0 ? s.vp : s.vn) * Math.sign(sn) * Math.abs(sn) ** e
    return V.mad(V.mad(this.centre(s), this.u, x), this.v, y)
  }

  // Row i, fraction f to the next row, column j, fraction g to the next column.
  private locate(t: number, th: number): [i: number, f: number, j: number, g: number] {
    const R = this.rows
    let i = 0
    while (i < R.length - 2 && R[i + 1].t <= t) i++
    const f = clamp((t - R[i].t) / (R[i + 1].t - R[i].t || 1e-9), -1, 2)
    const tt = ((((th / (Math.PI * 2)) % 1) + 1) % 1) * this.n
    const j = Math.floor(tt) % this.n
    return [i, f, j, tt - Math.floor(tt)]
  }

  // Point on the faceted surface, pushed out along its normal by `off`.
  at(t: number, th: number, off = 0): Vec3 {
    const [i, f, j, g] = this.locate(t, th)
    const G = this.grid
    const j2 = (j + 1) % this.n
    const p = V.lerp(V.lerp(G[i][j], G[i][j2], g), V.lerp(G[i + 1][j], G[i + 1][j2], g), f)
    return off ? V.mad(p, this.normal(t, th), off) : p
  }

  normal(t: number, th: number): Vec3 {
    const [i, f, j, g] = this.locate(t, th)
    const G = this.grid
    const j2 = (j + 1) % this.n
    const dt = V.sub(V.lerp(G[i + 1][j], G[i + 1][j2], g), V.lerp(G[i][j], G[i][j2], g))
    const dth = V.sub(V.lerp(G[i][j2], G[i + 1][j2], f), V.lerp(G[i][j], G[i + 1][j], f))
    let n = V.norm(V.cross(dth, dt))
    const c = V.lerp(this.centre(this.rows[i]), this.centre(this.rows[i + 1]), f)
    const p = V.lerp(V.lerp(G[i][j], G[i][j2], g), V.lerp(G[i + 1][j], G[i + 1][j2], g), f)
    if (V.dot(n, V.sub(p, c)) < 0) n = V.mul(n, -1)
    return n
  }

  // Skin weights at a surface point, blended from the four surrounding grid points.
  weightAt(t: number, th: number): Weights {
    const weight = this.weight
    if (typeof weight !== 'function') return weight
    this.gridWeights ??= this.grid.map((r) => r.map((p) => weight(p)))
    const gw = this.gridWeights
    const [i, f0, j, g] = this.locate(t, th)
    const f = clamp(f0)
    const j2 = (j + 1) % this.n
    const m = new Map<string, number>()
    const corners: [Weights, number][] = [
      [gw[i][j], (1 - f) * (1 - g)],
      [gw[i][j2], (1 - f) * g],
      [gw[i + 1][j], f * (1 - g)],
      [gw[i + 1][j2], f * g],
    ]
    for (const [ws, k] of corners) {
      for (const [b, w] of ws) m.set(b, (m.get(b) || 0) + w * k)
    }
    return [...m].filter(([, w]) => w > 1e-3)
  }

  radius(t: number, th: number): number {
    const [i, f] = this.locate(t, th)
    return V.len(V.sub(this.at(t, th), V.lerp(this.centre(this.rows[i]), this.centre(this.rows[i + 1]), f)))
  }

  // Loft the rings into quads facing outward.
  mesh(M: Mesh, options: TubeMeshOptions): this {
    const {
      color,
      capA = false,
      capB = false,
      flat = false,
      crease,
      two,
      weight = this.weight,
      from = 0,
      to = this.rows.length - 1,
      skip,
    } = options
    const g = M.newGroup(flat)
    const o: TriOptions = { group: g, flat, crease, two }
    const P = this.grid.map((r) => r.map((p) => vert(p, weight)))
    const n = this.n
    const rowColor = (i: number, t: number, j: number): Color => (typeof color === 'function' ? color(i, t, j) : color)

    for (let i = from; i < to; i++) {
      for (let j = 0; j < n; j++) {
        if (skip && skip(i, j)) continue
        const j2 = (j + 1) % n
        const col = rowColor(i, (this.rows[i].t + this.rows[i + 1].t) / 2, j)
        const a = P[i][j]
        const b = P[i][j2]
        const c = P[i + 1][j2]
        const d = P[i + 1][j]
        const mid = V.mul(V.add(V.add(a.p, b.p), V.add(c.p, d.p)), 0.25)
        const out = V.sub(mid, V.lerp(this.centre(this.rows[i]), this.centre(this.rows[i + 1]), 0.5))
        const nn = V.cross(V.sub(b.p, a.p), V.sub(d.p, a.p))
        if (V.dot(nn, out) >= 0) M.quad(a, b, c, d, col, o)
        else M.quad(a, d, c, b, col, o)
      }
    }

    const cap = (i: number, dir: number): void => {
      const c = vert(this.centre(this.rows[i]), weight)
      const col = rowColor(Math.min(i, this.rows.length - 2), this.rows[i].t, 0)
      const ax = V.mul(V.sub(this.b, this.a), dir)
      for (let j = 0; j < n; j++) {
        const a = P[i][j]
        const b = P[i][(j + 1) % n]
        if (V.dot(V.cross(V.sub(a.p, c.p), V.sub(b.p, c.p)), ax) >= 0) M.tri(c, a, b, col, { ...o, group: g + 0.5 })
        else M.tri(c, b, a, col, { ...o, group: g + 0.5 })
      }
    }
    if (capA) cap(from, -1)
    if (capB) cap(to, 1)
    return this
  }

  // A flat shape lying on the surface. Centre (t, th); hx across, hy along the axis, metres.
  patch(M: Mesh, options: PatchOptions): void {
    const { t, th, hx, hy, off = 0.003, color, shape = 'ellipse', segs = 10, rot = 0, weight, rings = 1, bulge = 0, flat = false } =
      options
    const r = Math.max(this.radius(t, th), 1e-4)
    const cr = cos(rot)
    const sr = sin(rot)
    const pt = (x: number, y: number, k: number): Vertex => {
      const X = (x * cr - y * sr) * hx
      const Y = (x * sr + y * cr) * hy
      const tt = t + Y / this.L
      const ht = th + X / r
      return vert(this.at(tt, ht, off + bulge * k), weight ?? this.weightAt(tt, ht))
    }
    const outline: [number, number][] =
      shape === 'ellipse'
        ? Array.from({ length: segs }, (_, k) => [cos((k / segs) * 2 * Math.PI), sin((k / segs) * 2 * Math.PI)])
        : shape
    const g = M.newGroup(flat)
    const o: TriOptions = { group: g, flat }
    const c = pt(0, 0, 1)
    const n0 = this.normal(t, th)
    const face = (a: Vertex, b: Vertex, cc: Vertex): void => {
      if (V.dot(V.cross(V.sub(b.p, a.p), V.sub(cc.p, a.p)), n0) >= 0) M.tri(a, b, cc, color, o)
      else M.tri(a, cc, b, color, o)
    }
    let prev = [c]
    for (let q = 1; q <= rings; q++) {
      const f = q / rings
      const ring = outline.map(([x, y]) => pt(x * f, y * f, 1 - f * f))
      for (let k = 0; k < ring.length; k++) {
        const k2 = (k + 1) % ring.length
        if (q === 1) {
          face(c, ring[k], ring[k2])
        } else {
          face(prev[k], ring[k], ring[k2])
          face(prev[k], ring[k2], prev[k2])
        }
      }
      prev = ring
    }
  }

  // A ribbon along a path lying on the surface (brows, mouths, straps, zips).
  strip(M: Mesh, options: StripOptions): void {
    const { path, width, off = 0.003, color, weight, taper = 0 } = options
    const g = M.newGroup()
    const o: TriOptions = { group: g }
    const pts = path.map(([th, t]) => this.at(t, th, off))
    const L: Vertex[] = []
    const R: Vertex[] = []
    for (let i = 0; i < pts.length; i++) {
      const d = V.norm(V.sub(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)]))
      const nn = this.normal(path[i][1], path[i][0])
      const s = V.norm(V.cross(d, nn))
      const e = taper ? 1 - taper * Math.abs((i / (pts.length - 1)) * 2 - 1) ** 2 : 1
      const wi = weight ?? this.weightAt(path[i][1], path[i][0])
      L.push(vert(V.mad(pts[i], s, (width * e) / 2), wi))
      R.push(vert(V.mad(pts[i], s, (-width * e) / 2), wi))
    }
    for (let i = 0; i < pts.length - 1; i++) {
      const nn = this.normal(path[i][1], path[i][0])
      if (V.dot(V.cross(V.sub(R[i].p, L[i].p), V.sub(L[i + 1].p, L[i].p)), nn) >= 0) M.quad(L[i], R[i], R[i + 1], L[i + 1], color, o)
      else M.quad(L[i], L[i + 1], R[i + 1], R[i], color, o)
    }
  }

  // Rows of folded leaf cards pointing toward the t = 0 end (or t = 1 with toward = 1).
  // Fur, feathers, scales, leaves.
  fur(M: Mesh, options: FurOptions): void {
    const {
      rows,
      len,
      width,
      lift = 0.012,
      colors,
      seed = 1,
      weight,
      t0 = 0,
      t1 = 1,
      toward = 0,
      skip,
      jitter = 0.35,
      tipLift = 1.6,
      droop = 0,
      drift,
    } = options
    const R = rng(seed)
    const g = M.newGroup(true)
    const o: TriOptions = { group: g, flat: true, two: true }
    const dir = toward ? 1 : -1
    const axis = V.norm(V.mul(V.sub(this.b, this.a), dir))
    const down = V.norm(V.add(axis, [0, -droop, 0]))

    for (let i = 0; i < rows; i++) {
      const t = lerp(t1, t0, (i + 0.5) / rows) * (toward ? -1 : 1) + (toward ? t0 + t1 : 0)
      const circ = 2 * Math.PI * this.radius(t, 0) * 0.5 + 2 * Math.PI * this.radius(t, Math.PI / 2) * 0.5
      const per = Math.max(3, Math.round(circ / (width * 0.78)))
      for (let k = 0; k < per; k++) {
        const th = ((k + (i % 2) / 2 + (R() - 0.5) * jitter) / per) * Math.PI * 2
        if (skip && skip(t, th)) {
          // keep the random sequence of the cards that follow unchanged
          R()
          R()
          R()
          continue
        }
        const l = len * (0.75 + R() * 0.5)
        const w = width * (0.8 + R() * 0.4)
        const pick = R()
        const zone = sin(th * 2 + seed * 1.3) * cos(t * 4.2 + seed)
        const z2 = sin(th * 1.3 + 2 + seed) * sin(t * 3.1 + seed * 0.7)
        let col: Hex
        if (drift && z2 > 0.5 && pick > 0.2) col = drift
        else if (pick < 0.22) col = colors[Math.floor((pick / 0.22) * colors.length)]
        else col = colors[zone > 0.3 ? 2 % colors.length : zone < -0.3 ? 1 % colors.length : 0]

        const wt: Weights =
          weight === undefined
            ? this.weightAt(t, th)
            : typeof weight === 'function'
              ? (weight as WeightFn)(this.at(t, th))
              : weight
        // cards never dip under the floor
        const mk = (p: Vec3): Vertex => ({ p: [p[0], Math.max(p[1], 0.004), p[2]], w: wt })

        const top = this.at(t - (dir * l * 0.1) / this.L, th, lift * 0.2)
        const nn = this.normal(t, th)
        const mid = this.at(t + (dir * l * 0.1) / this.L, th, lift)
        const side = V.norm(V.cross(down, nn))
        const tipBase = V.mad(mid, down, l * 0.9)
        const a = mk(top)
        const b = mk(V.mad(mid, side, w / 2))
        const c = mk(V.mad(mid, side, -w / 2))
        const ctr = mk(V.mad(V.mad(mid, down, l * 0.12), nn, lift * 0.18))
        const d = mk(V.mad(tipBase, nn, lift * (tipLift - 1)))
        M.tri(a, b, ctr, col, o)
        M.tri(a, ctr, c, col, o)
        M.tri(b, d, ctr, col, o)
        M.tri(ctr, d, c, col, o)
      }
    }
  }
}
