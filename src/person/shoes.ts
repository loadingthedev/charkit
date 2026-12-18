// Shoes: a sole and an upper, laces, and an ankle strap on boots.
import { tone } from '../color.ts'
import type { ShoesConfig } from '../config.ts'
import { smooth } from '../math.ts'
import { sym, type Mesh, type WeightFn } from '../mesh.ts'
import { Tube } from '../tube.ts'
import { mixW } from '../weights.ts'
import type { PartContext } from './context.ts'
import type { BodySkeleton } from './rig.ts'

// Upper profile along the foot: [t, halfWidth, height] in H units.
const SNEAKER: [number, number, number][] = [
  [0, 0.02, 0.034],
  [0.07, 0.034, 0.058],
  [0.24, 0.039, 0.076],
  [0.42, 0.041, 0.06],
  [0.62, 0.043, 0.042],
  [0.82, 0.042, 0.034],
  [0.95, 0.033, 0.027],
  [1, 0.016, 0.016],
]
const BOOT: [number, number, number][] = [
  [0, 0.02, 0.06],
  [0.07, 0.034, 0.094],
  [0.24, 0.039, 0.118],
  [0.4, 0.041, 0.074],
  [0.62, 0.043, 0.046],
  [0.82, 0.042, 0.038],
  [0.95, 0.033, 0.03],
  [1, 0.016, 0.018],
]

export function shoes(M: Mesh, C: PartContext, S: BodySkeleton, o: ShoesConfig = {}): void {
  const { H } = C
  const col = C.pal.shoe
  const sole = C.pal.sole ?? '#e4ddcf'
  const kind = o.type ?? 'sneaker'
  const len = C.P.foot * 1.62 * H
  const boot = kind === 'boot'
  sym(M, (m) => {
    const x = S.lx + 0.004 * H
    const z0 = -len * 0.27
    const z1 = z0 + len
    const sh = 0.016 * H
    const w = C.W.foot('Left')
    // the back of the shoe follows the shin
    const wf: WeightFn = (p) =>
      mixW(w(p), C.W.leg('Left')(p), smooth(S.ay, S.ay + 0.05 * H, p[1]) * smooth(0.045 * H, 0.005 * H, p[2]))
    new Tube({
      a: [x, 0, z0 - 0.004 * H],
      b: [x, 0, z1 + 0.004 * H],
      u: [1, 0, 0],
      v: [0, 1, 0],
      n: 8,
      sq: 3.2,
      weight: wf,
      st: [
        { t: 0, ru: 0.022 * H, vp: sh, vn: 0 },
        { t: 0.07, ru: 0.038 * H, vp: sh, vn: 0 },
        { t: 0.45, ru: 0.043 * H, vp: sh, vn: 0 },
        { t: 0.8, ru: 0.047 * H, vp: sh, vn: 0 },
        { t: 0.95, ru: 0.038 * H, vp: sh * 0.9, vn: 0 },
        { t: 1, ru: 0.02 * H, vp: sh * 0.8, vn: 0 },
      ],
    }).mesh(m, { color: sole, capA: true, capB: true, crease: 50 })
    const upper = boot ? BOOT : SNEAKER
    const U = new Tube({
      a: [x, sh * 0.7, z0],
      b: [x, sh * 0.7, z1],
      u: [1, 0, 0],
      v: [0, 1, 0],
      n: 8,
      sq: 2.4,
      weight: wf,
      st: upper.map(([t, ru, vp]) => ({ t, ru: ru * H, vp: vp * H, vn: 0 })),
    })
    U.mesh(m, { color: (i) => (i >= 5 ? tone(col, 0.07) : i < 1 ? tone(col, -0.05) : col), capA: true, capB: true, crease: 65 })
    for (let i = 0; i < 3; i++) {
      U.strip(m, {
        path: [-0.55, -0.28, 0, 0.28, 0.55].map((a): [number, number] => [Math.PI / 2 + a, 0.44 + i * 0.075]),
        width: 0.009 * H,
        color: C.pal.lace ?? '#f1ece2',
        off: 0.003,
      })
    }
    if (boot) U.patch(m, { t: 0.24, th: Math.PI / 2, hx: 0.03 * H, hy: 0.012 * H, color: tone(col, -0.08), off: 0.003, segs: 6 })
  })
}
