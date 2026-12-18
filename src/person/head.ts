// The head: a lofted skull with the face drawn onto its surface.
import { mixHex, tone, type Hex } from '../color.ts'
import type { FaceConfig, HeadConfig } from '../config.ts'
import { cos, lerp, sin, smooth, V } from '../math.ts'
import type { Mesh } from '../mesh.ts'
import { blob } from '../shapes.ts'
import { Tube } from '../tube.ts'
import { rigid } from '../weights.ts'
import type { PartContext } from './context.ts'
import type { BodySkeleton } from './rig.ts'

// Rows are [v, halfWidth, front, back] in head heights, v = 0 chin .. 1 crown.
type HeadRow = [v: number, halfWidth: number, front: number, back: number]

const HEADS: Record<string, HeadRow[]> = {
  round: [
    [0, 0.13, 0.2, 0.02],
    [0.05, 0.255, 0.315, 0.13],
    [0.14, 0.355, 0.395, 0.27],
    [0.27, 0.43, 0.44, 0.375],
    [0.42, 0.46, 0.455, 0.44],
    [0.58, 0.465, 0.46, 0.475],
    [0.72, 0.44, 0.43, 0.47],
    [0.85, 0.365, 0.35, 0.405],
    [0.95, 0.23, 0.22, 0.255],
    [1, 0.07, 0.07, 0.08],
  ],
  oval: [
    [0, 0.11, 0.19, 0.02],
    [0.06, 0.21, 0.3, 0.12],
    [0.16, 0.3, 0.37, 0.25],
    [0.3, 0.365, 0.41, 0.35],
    [0.45, 0.395, 0.425, 0.41],
    [0.6, 0.4, 0.43, 0.44],
    [0.74, 0.38, 0.4, 0.43],
    [0.86, 0.31, 0.32, 0.36],
    [0.95, 0.19, 0.2, 0.22],
    [1, 0.06, 0.06, 0.07],
  ],
  square: [
    [0, 0.2, 0.23, 0.03],
    [0.05, 0.32, 0.33, 0.15],
    [0.14, 0.4, 0.4, 0.29],
    [0.27, 0.44, 0.435, 0.38],
    [0.42, 0.455, 0.45, 0.44],
    [0.58, 0.46, 0.455, 0.47],
    [0.72, 0.44, 0.43, 0.465],
    [0.85, 0.375, 0.36, 0.41],
    [0.95, 0.25, 0.23, 0.27],
    [1, 0.08, 0.08, 0.09],
  ],
}

const HUMAN_ROWS: HeadRow[] = [
  [0, 0.1, 0.262, 0.0],
  [0.04, 0.16, 0.322, 0.08],
  [0.12, 0.235, 0.362, 0.17],
  [0.22, 0.295, 0.382, 0.26],
  [0.33, 0.338, 0.398, 0.34],
  [0.45, 0.362, 0.405, 0.4],
  [0.56, 0.375, 0.425, 0.44],
  [0.7, 0.37, 0.42, 0.46],
  [0.84, 0.32, 0.35, 0.41],
  [0.94, 0.21, 0.22, 0.26],
  [1, 0.06, 0.06, 0.07],
]

// Human head: a skull with a jaw and chin. jaw and cheek widen the lower and upper face.
function humanRows(jaw: number, cheek: number): HeadRow[] {
  return HUMAN_ROWS.map(([t, ru, vp, vn]) => [t, ru * lerp(jaw, cheek, smooth(0.12, 0.5, t)), vp, vn])
}

const JAW: Record<string, [jaw: number, cheek: number]> = {
  round: [1.14, 1.05],
  oval: [1, 1],
  square: [1.3, 1.04],
}

const BROW_TILT: Record<string, [number, number]> = {
  soft: [0, 0.012],
  raised: [0.02, 0.03],
  angry: [0.0, -0.03],
  sad: [0.0, 0.03],
}

const MOUTH_CURVE: Record<string, number> = { smile: 0.055, flat: 0, frown: -0.045, grin: 0.07, open: 0.03 }

// Face placement overrides the config doesn't expose.
type Face = FaceConfig & { eyeV?: number; eyeA?: number; noseV?: number; mouthV?: number }

export function head(M: Mesh, C: PartContext, S: BodySkeleton, o: HeadConfig = {}): Tube {
  const { H } = C
  const hh = H * C.P.head
  const w = rigid('Head')
  const zc = H * 0.012
  const sk = C.pal.skin
  const wide = o.width ?? 1
  const human = (o.style ?? 'human') === 'human'
  const rows = human ? humanRows(...JAW[o.shape ?? 'oval']) : HEADS[o.shape ?? 'round']
  const T = new Tube({
    a: [0, S.chin, zc],
    b: [0, H, zc],
    u: [1, 0, 0],
    v: [0, 0, 1],
    n: 16,
    sq: human ? 2.3 : 2.15,
    weight: w,
    st: rows.map(([t, ru, vp, vn]) => ({ t, ru: ru * hh * wide, vp: vp * hh, vn: vn * hh })),
  })
  T.mesh(M, { color: sk, capA: true, capB: true, crease: 80 })

  // angle from the front of the face to the tube's angle
  const th = (a: number): number => Math.PI / 2 - a
  const f: Face = o.face ?? {}
  const eyeV = f.eyeV ?? (human ? 0.435 : 0.4)
  const eyeA = f.eyeA ?? (human ? 0.41 : 0.43)
  const es = (f.eyeSize ?? 1) * hh
  const dark = f.eyeColor ?? '#2a211e'
  const lash = C.pal.lash ?? tone(C.pal.hair, -0.05)
  const browCol = C.pal.brow ?? tone(C.pal.hair, human ? -0.02 : 0.04)

  for (const k of [1, -1]) {
    if (human) {
      // almond eye: whites only show at the corners, a heavy upper lash line carries the shape
      const hx = 0.08 * es
      const hy = 0.05 * es
      const r = T.radius(eyeV, th(k * eyeA))
      const up = (x: number): number => (0.1 * (x + 1)) / 2 + (1 - x * x) ** 0.8
      const lo = (x: number): number => (0.1 * (x + 1)) / 2 - 0.62 * (1 - x * x)
      const A: [number, number][] = []
      for (let i = 0; i <= 8; i++) {
        const x = -1 + i / 4
        A.push([-k * x, up(x)])
      }
      for (let i = 7; i >= 1; i--) {
        const x = -1 + i / 4
        A.push([-k * x, lo(x)])
      }
      T.patch(M, { t: eyeV, th: th(k * eyeA), hx, hy, color: '#efe7dd', off: 0.0015, shape: A })
      T.patch(M, { t: eyeV + (0.16 * hy) / hh, th: th(k * (eyeA - 0.004)), hx: 0.04 * es, hy: 0.04 * es, color: dark, off: 0.003, segs: 10 })
      T.patch(M, { t: eyeV + (0.55 * hy) / hh, th: th(k * (eyeA + 0.03)), hx: 0.011 * es, hy: 0.012 * es, color: '#ffffff', off: 0.0045, segs: 6 })
      const lid: [number, number][] = []
      for (let i = 0; i <= 9; i++) {
        const x = -1.05 + (i / 9) * 2.4
        const v = x > 1 ? up(1) + (x - 1) * 0.5 : up(Math.max(x, -1)) + 0.12
        lid.push([th(k * eyeA) - (k * x * hx) / r, eyeV + (v * hy) / hh])
      }
      T.strip(M, { path: lid, width: 0.024 * es, color: lash, off: 0.0038, taper: 0.6 })
    } else {
      if (f.eyes !== 'dot') {
        T.patch(M, { t: eyeV, th: th(k * eyeA), hx: 0.074 * es, hy: 0.082 * es, color: '#f6f1ea', off: 0.0015, segs: 10 })
      }
      T.patch(M, { t: eyeV - 0.004, th: th(k * (eyeA - 0.012)), hx: 0.052 * es, hy: 0.07 * es, color: dark, off: 0.003, segs: 10 })
      T.patch(M, {
        t: eyeV + (0.03 * es) / hh,
        th: th(k * (eyeA - 0.012) + 0.045),
        hx: 0.015 * es,
        hy: 0.017 * es,
        color: '#ffffff',
        off: 0.0045,
        segs: 6,
      })
      const lid: [number, number][] = []
      for (let i = 0; i <= 6; i++) {
        const x = (i / 6) * 2 - 1
        lid.push([th(k * (eyeA + (x * 0.19 * es) / hh)), eyeV + ((0.078 - 0.036 * x * x - 0.008 * x) * es) / hh])
      }
      T.strip(M, { path: lid, width: 0.022 * es, color: lash, off: 0.0035, taper: 0.7 })
    }

    const bt = BROW_TILT[f.brows ?? 'soft']
    const bh = human ? 0.118 : 0.165
    const arc = human ? 0.008 : 0.018
    const brow: [number, number][] = []
    for (let i = 0; i <= 4; i++) {
      const x = i / 4
      const shape =
        f.brows === 'angry'
          ? x * 0.03 - 0.012
          : f.brows === 'sad'
            ? -x * 0.03 + 0.01
            : arc * sin(x * Math.PI) + (human ? x * 0.012 : 0)
      brow.push([th(k * (eyeA - (human ? 0.19 : 0.15) + x * (human ? 0.4 : 0.31))), eyeV + (bh * es) / hh + bt[0] + shape])
    }
    T.strip(M, { path: brow, width: (human ? 0.04 : 0.034) * hh, color: browCol, off: 0.003, taper: human ? 0.45 : 0.55 })

    if (f.blush !== false) {
      T.patch(M, {
        t: eyeV - (human ? 0.15 : 0.135),
        th: th(k * (eyeA + (human ? 0.2 : 0.24))),
        hx: (human ? 0.075 : 0.062) * hh,
        hy: (human ? 0.045 : 0.04) * hh,
        color: mixHex(sk, '#e9796b', human ? 0.24 : 0.38),
        off: 0.0012,
        segs: 8,
      })
    }
    if (f.ears !== false) {
      const c = T.at(eyeV - (human ? 0.07 : 0.03), th(k * (human ? 1.6 : 1.62)), -0.012 * hh)
      const e = human ? 1.15 : 1
      blob(M, { c, r: [0.032 * hh * e, 0.068 * hh * e, 0.045 * hh * e], color: sk, weight: w, detail: 1 })
      blob(M, {
        c: V.add(c, [k * 0.012 * hh, -0.004 * hh, 0.012 * hh]),
        r: [0.022 * hh, 0.042 * hh, 0.026 * hh],
        color: tone(sk, -0.07),
        weight: w,
        detail: 0,
      })
    }
  }

  if (human) {
    // nose: a wedge growing out of the brow line, widest at the tip, with a flat underside
    const nv = f.noseV ?? 0.3
    const a = T.at(eyeV - 0.055, th(0), -0.012 * hh)
    const b = T.at(nv - 0.04, th(0), -0.014 * hh)
    const d = V.norm(V.sub(b, a))
    const fw = V.norm(V.cross(d, [1, 0, 0]))
    const q = f.nose ?? 1
    const tip = (eyeV - 0.055 - nv) / (eyeV - 0.015 - nv)
    const noseRows: [number, number, number][] = [
      [0, 0.02, 0.008],
      [0.45, 0.032, 0.03 * q],
      [tip, 0.05, 0.066 * q],
      [tip + (1 - tip) * 0.55, 0.05, 0.05 * q],
      [1, 0.036, 0.014],
    ]
    new Tube({
      a,
      b,
      u: [1, 0, 0],
      v: fw,
      n: 8,
      sq: 1.7,
      weight: w,
      st: noseRows.map(([t, ru, vp]) => ({ t, ru: ru * hh, vp: vp * hh, vn: 0.012 * hh })),
    }).mesh(M, { color: (i) => (i >= 3 ? tone(sk, -0.05) : sk), capB: true, crease: 75 })
  } else {
    const nv = f.noseV ?? 0.285
    const c = T.at(nv, th(0), 0.006 * hh)
    blob(M, { c, r: [0.036 * hh, 0.03 * hh, 0.034 * hh], color: tone(sk, -0.035), weight: w, detail: 1 })
  }

  mouth(M, T, f, sk, hh, human, th)
  return T
}

function mouth(M: Mesh, T: Tube, f: Face, sk: Hex, hh: number, human: boolean, th: (a: number) => number): void {
  const mv = f.mouthV ?? (human ? 0.182 : 0.185)
  const kind = f.mouth ?? 'smile'
  const lip = f.lip ?? (human ? mixHex(sk, '#7a3d36', 0.62) : '#a9584c')
  const curve = MOUTH_CURVE[kind] * (human ? 0.6 : 1)
  const half = kind === 'grin' ? 0.21 : human ? 0.215 : 0.155
  const pts: [number, number][] = []
  for (let i = 0; i <= 8; i++) {
    const x = (i / 8) * 2 - 1
    pts.push([th(x * half), mv + curve * x * x])
  }
  if (kind === 'open' || kind === 'grin') {
    const hw = (kind === 'grin' ? 0.105 : 0.07) * hh
    const hy = (kind === 'grin' ? 0.05 : 0.06) * hh
    const D = Array.from({ length: 11 }, (_, i): [number, number] => {
      const x = Math.PI + (i / 10) * Math.PI
      return [cos(x), sin(x) + 0.55]
    })
    T.patch(M, { t: mv - 0.005, th: th(0), hx: hw, hy, color: '#5a2a28', off: 0.002, shape: D })
    if (kind === 'grin') {
      const band: [number, number][] = [
        [-1, -1],
        [1, -1],
        [1.05, 1],
        [-1.05, 1],
      ]
      T.patch(M, { t: mv - 0.005 + (0.36 * hy) / hh, th: th(0), hx: hw * 0.86, hy: hy * 0.2, color: '#f6f1ea', off: 0.0032, shape: band })
    } else {
      T.patch(M, { t: mv - 0.005 - (0.2 * hy) / hh, th: th(0), hx: hw * 0.55, hy: hy * 0.3, color: '#c9685f', off: 0.0032, segs: 8 })
    }
  } else {
    if (human) {
      T.patch(M, {
        t: mv - 0.024 + curve * 0.25,
        th: th(0),
        hx: 0.088 * hh,
        hy: 0.021 * hh,
        color: mixHex(sk, '#d4756a', 0.36),
        off: 0.0014,
        segs: 10,
      })
    }
    T.strip(M, { path: pts, width: (human ? 0.017 : 0.019) * hh, color: lip, off: 0.003, taper: human ? 0.9 : 0.75 })
  }
}

