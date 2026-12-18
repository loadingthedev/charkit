// Torso garments and the neck. No body is modelled under clothes: each garment IS the
// surface there, so cloth can never poke through skin.
import { tone } from '../color.ts'
import type { TopConfig } from '../config.ts'
import { clamp, cos, lerp, sin, type Vec3 } from '../math.ts'
import { sym, type Mesh } from '../mesh.ts'
import { sweep, type SweepRadius } from '../shapes.ts'
import { Tube } from '../tube.ts'
import type { PartContext } from './context.ts'
import type { BodySkeleton } from './rig.ts'

// [landmark, height offset, halfWidth, front, back, fixed]. Heights are in H units
// relative to a landmark: 'h' hips, 's' shoulder line, 'm' halfway. Sizes are in H units;
// fixed rows ignore the fit.
type TopRow = [landmark: 'h' | 's' | 'm', d: number, halfWidth: number, front: number, back: number, fixed?: 1]

interface TopKind {
  hem: number
  // a darker band at the hem and cuffs
  band: boolean
  short?: boolean
  long?: boolean
  rows: TopRow[]
}

const TOPS: Record<string, TopKind> = {
  hoodie: {
    hem: -0.05,
    band: true,
    rows: [
      ['h', -0.05, 0.093, 0.069, 0.074],
      ['h', -0.016, 0.099, 0.075, 0.079],
      ['h', 0.012, 0.108, 0.085, 0.084],
      ['h', 0.075, 0.106, 0.083, 0.079],
      ['m', 0, 0.106, 0.08, 0.079],
      ['s', -0.058, 0.106, 0.076, 0.08],
      ['s', -0.014, 0.096, 0.066, 0.074],
      ['s', 0.02, 0.062, 0.052, 0.062],
      ['s', 0.04, 0.038, 0.038, 0.046],
    ],
  },
  tee: {
    hem: -0.03,
    band: false,
    short: true,
    rows: [
      ['h', -0.03, 0.094, 0.07, 0.073],
      ['h', 0.03, 0.096, 0.073, 0.075],
      ['h', 0.085, 0.097, 0.074, 0.075],
      ['m', 0, 0.099, 0.075, 0.075],
      ['s', -0.058, 0.102, 0.072, 0.076],
      ['s', -0.014, 0.093, 0.062, 0.07],
      ['s', 0.02, 0.06, 0.048, 0.058],
      ['s', 0.04, 0.038, 0.036, 0.044],
    ],
  },
  jumper: {
    hem: -0.04,
    band: true,
    rows: [
      ['h', -0.04, 0.094, 0.07, 0.074],
      ['h', -0.012, 0.099, 0.075, 0.078],
      ['h', 0.015, 0.104, 0.08, 0.08],
      ['h', 0.08, 0.103, 0.079, 0.078],
      ['m', 0, 0.103, 0.078, 0.077],
      ['s', -0.058, 0.104, 0.074, 0.078],
      ['s', -0.014, 0.095, 0.064, 0.072],
      ['s', 0.02, 0.061, 0.05, 0.06],
      ['s', 0.04, 0.038, 0.037, 0.045],
    ],
  },
  coat: {
    hem: -0.16,
    band: false,
    long: true,
    rows: [
      ['h', -0.16, 0.118, 0.092, 0.096],
      ['h', -0.08, 0.112, 0.088, 0.09],
      ['h', 0.0, 0.106, 0.083, 0.083],
      ['h', 0.075, 0.104, 0.081, 0.079],
      ['m', 0, 0.106, 0.08, 0.08],
      ['s', -0.058, 0.107, 0.077, 0.081],
      ['s', -0.014, 0.097, 0.067, 0.075],
      ['s', 0.02, 0.063, 0.053, 0.063],
      ['s', 0.04, 0.04, 0.04, 0.047],
    ],
  },
}

export interface TopResult {
  T: Tube
  // world height -> position along the torso tube
  tOf: (y: number) => number
  y0: number
  K: TopKind
}

export function top(M: Mesh, C: PartContext, S: BodySkeleton, o: TopConfig = {}): TopResult {
  const { H } = C
  const K = TOPS[o.type ?? 'hoodie']
  const col = C.pal.top
  const g = C.P.girth * (o.fit ?? 1)
  const W = C.W
  const y = ([k, d]: TopRow): number => (k === 'h' ? S.hips : k === 's' ? S.shY : (S.hips + S.shY) / 2 + 0.02 * H) + d * H
  const sx = S.ax / H
  // every top shares the same shoulder, so sleeves of any top fit
  const rows: TopRow[] = [
    ...K.rows.filter((r) => !(r[0] === 's' && r[1] > -0.03)),
    ['s', -0.004, sx * 1.07, 0.068, 0.076, 1],
    ['s', 0.03, sx * 0.97, 0.058, 0.068, 1],
    ['s', 0.047, sx * 0.56, 0.046, 0.056, 1],
    ['s', 0.06, 0.04, 0.038, 0.046, 1],
  ]
  const y0 = y(rows[0])
  const y1 = y(rows[rows.length - 1])
  const T = new Tube({
    a: [0, y0, 0],
    b: [0, y1, 0],
    u: [1, 0, 0],
    v: [0, 0, 1],
    n: 12,
    sq: 2.5,
    weight: W.torso,
    st: rows.map((r) => ({
      t: (y(r) - y0) / (y1 - y0),
      ru: r[2] * H * (r[5] ? 1 : g),
      vp: r[3] * H * (r[5] ? 1 : g),
      vn: r[4] * H * (r[5] ? 1 : g),
    })),
  })
  T.mesh(M, { color: (i) => (K.band && i === 0 ? tone(col, -0.055) : col), capA: true, capB: true, crease: 70 })
  const tOf = (yy: number): number => (yy - y0) / (y1 - y0)

  sym(M, (m) => {
    const short = K.short || o.sleeves === 'short'
    const x0 = S.ax - 0.022 * H
    const x1 = short ? S.ax + (S.fx - S.ax) * 0.62 : S.hx - 0.006 * H
    const L = x1 - x0
    const t = (x: number): number => (x - x0) / L
    // [x, radius, below, above]
    const st: [number, number, number, number?][] = short
      ? [
          [x0, 0.03, 0.034, 0.028],
          [S.ax + 0.006 * H, 0.045, 0.05, 0.038],
          [S.ax + 0.04 * H, 0.048, 0.052, 0.046],
          [x1 - 0.012 * H, 0.047, 0.049],
          [x1, 0.046, 0.048],
        ]
      : [
          [x0, 0.03, 0.034, 0.028],
          [S.ax + 0.006 * H, 0.045, 0.05, 0.038],
          [S.ax + 0.04 * H, 0.048, 0.052, 0.046],
          [S.ax + (S.fx - S.ax) * 0.55, 0.045, 0.047],
          [S.fx, 0.041, 0.043],
          [S.fx + (S.hx - S.fx) * 0.5, 0.041, 0.044],
          [x1 - 0.03 * H, 0.04, 0.043],
          [x1 - 0.024 * H, 0.034, 0.035],
          [x1, 0.033, 0.034],
        ]
    const sleeve = new Tube({
      a: [x0, S.shY, 0],
      b: [x1, S.shY, 0],
      u: [0, 0, 1],
      v: [0, 1, 0],
      n: 8,
      weight: W.arm('Left'),
      st: st.map(([x, r, rb, rt]) => ({ t: t(x), ru: r * H * g, vp: (rt ?? r) * H * g, vn: rb * H * g })),
    })
    sleeve.mesh(m, {
      color: (i) => (!short && K.band && i >= st.length - 2 ? tone(col, -0.055) : col),
      capA: true,
      capB: true,
      crease: 70,
    })
    if (short) {
      const arm = new Tube({
        a: [x1 - 0.01 * H, S.shY, 0],
        b: [S.hx, S.shY, 0],
        u: [0, 0, 1],
        v: [0, 1, 0],
        n: 8,
        weight: W.arm('Left'),
        st: [
          { t: 0, r: 0.034 * H },
          { t: (S.fx - x1) / (S.hx - x1 + 0.01 * H), r: 0.031 * H },
          { t: 0.9, r: 0.026 * H },
          { t: 1, r: 0.024 * H },
        ],
      })
      arm.mesh(m, { color: C.pal.skin, capB: true })
    }
  })

  const hoodie = (o.type ?? 'hoodie') === 'hoodie'
  if (o.hood ?? hoodie) {
    const cy = S.shY + 0.03 * H
    const pts: Vec3[] = []
    const rr: SweepRadius[] = []
    for (let i = 0; i <= 10; i++) {
      const a = lerp(-0.5, Math.PI + 0.5, i / 10)
      const k = sin(clamp((a + 0.5) / (Math.PI + 1)) * Math.PI)
      pts.push([
        cos(a) * 0.058 * H,
        cy + 0.012 * H * k - 0.012 * H * (1 - k),
        -sin(a) * 0.06 * H * (0.75 + 0.5 * k) + 0.01 * H,
      ])
      rr.push([(0.012 + 0.022 * k) * H, (0.014 + 0.02 * k) * H])
    }
    sweep(M, { pts, r: rr, n: 6, color: tone(col, -0.03), weight: (p) => C.W.spine(p), crease: 70 })
    for (const k of [1, -1]) {
      T.strip(M, {
        path: [
          [Math.PI / 2 - k * 0.2, tOf(S.shY - 0.0 * H)],
          [Math.PI / 2 - k * 0.18, tOf(S.shY - 0.075 * H)],
        ],
        width: 0.007 * H,
        color: tone(col, 0.08),
        off: 0.004,
      })
    }
  }
  if (o.pocket ?? hoodie) {
    T.patch(M, {
      t: tOf(S.hips + 0.045 * H),
      th: Math.PI / 2,
      hx: 0.058 * H,
      hy: 0.032 * H,
      color: tone(col, -0.035),
      off: 0.005,
      shape: [
        [-1, -1],
        [1, -1],
        [0.62, 1],
        [-0.62, 1],
      ],
      rings: 2,
      bulge: 0.004,
    })
  }
  if (o.buttons || o.type === 'coat') {
    const n = o.type === 'coat' ? 4 : 3
    T.strip(M, {
      path: [
        [Math.PI / 2, tOf(y0 + 0.01 * H)],
        [Math.PI / 2, tOf(S.shY - 0.08 * H)],
        [Math.PI / 2, tOf(S.shY - 0.0 * H)],
      ],
      width: 0.018 * H,
      color: tone(col, -0.04),
      off: 0.005 * H,
    })
    for (let i = 0; i < n; i++) {
      T.patch(M, {
        t: tOf(lerp(S.hips - 0.03 * H, S.shY - 0.05 * H, i / (n - 1))),
        th: Math.PI / 2 + 0.09,
        hx: 0.0095 * H,
        hy: 0.0095 * H,
        color: C.pal.button ?? tone(col, -0.16),
        off: 0.009 * H,
        segs: 6,
      })
    }
  }
  if (o.stripe) {
    const path = Array.from({ length: 25 }, (_, i): [number, number] => [(i / 24) * 2 * Math.PI, tOf(S.shY - 0.1 * H)])
    T.strip(M, { path, width: 0.03 * H, color: C.pal.accent, off: 0.004 * H })
  }
  C.coverY = y0
  C.hem = { ru: rows[0][2] * H * g, vp: rows[0][3] * H * g, vn: rows[0][4] * H * g }
  return { T, tOf, y0, K }
}

export function neck(M: Mesh, C: PartContext, S: BodySkeleton): void {
  const { H } = C
  new Tube({
    a: [0, S.shY + 0.035 * H, 0.004 * H],
    b: [0, S.chin + (0.05 * H * C.P.head) / 0.22, 0.008 * H],
    u: [1, 0, 0],
    v: [0, 0, 1],
    n: 8,
    weight: C.W.spine,
    st: [
      { t: 0, r: 0.034 * H },
      { t: 0.5, r: 0.029 * H },
      { t: 1, r: 0.029 * H },
    ],
  }).mesh(M, { color: tone(C.pal.skin, -0.025) })
}
