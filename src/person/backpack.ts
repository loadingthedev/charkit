// Backpack: a padded box on the back with straps drawn over the top's surface.
import { tone } from '../color.ts'
import type { BackpackConfig } from '../config.ts'
import { lerp, sin } from '../math.ts'
import type { Mesh, WeightFn } from '../mesh.ts'
import { Tube } from '../tube.ts'
import { mixW } from '../weights.ts'
import { paletteColor, type PartContext } from './context.ts'
import type { BodySkeleton } from './rig.ts'
import type { TopResult } from './top.ts'

export function backpack(M: Mesh, C: PartContext, S: BodySkeleton, t: TopResult, o: Partial<BackpackConfig> = {}): void {
  const { H } = C
  const col = paletteColor(C, o.color)
  const y0 = S.hips + 0.03 * H
  const y1 = S.shY - 0.0 * H
  const zb = -0.122 * H * C.P.girth
  const w: WeightFn = (p) => mixW(C.W.spine(p), [['Spine2', 1]], 0.6)
  const B = new Tube({
    a: [0, y0, zb],
    b: [0, y1, zb],
    u: [1, 0, 0],
    v: [0, 0, 1],
    n: 10,
    sq: 3.4,
    weight: w,
    st: [
      { t: 0, ru: 0.062 * H, vp: 0.05 * H, vn: 0.04 * H },
      { t: 0.12, ru: 0.078 * H, vp: 0.055 * H, vn: 0.058 * H },
      { t: 0.6, ru: 0.078 * H, vp: 0.055 * H, vn: 0.056 * H },
      { t: 0.9, ru: 0.066 * H, vp: 0.05 * H, vn: 0.042 * H },
      { t: 1, ru: 0.04 * H, vp: 0.035 * H, vn: 0.022 * H },
    ],
  })
  B.mesh(M, { color: (i) => (i === 0 ? tone(col, -0.06) : col), capA: true, capB: true, crease: 60 })
  // front pocket and its zip
  B.patch(M, {
    t: 0.34,
    th: -Math.PI / 2,
    hx: 0.048 * H,
    hy: 0.05 * H,
    color: tone(col, -0.06),
    off: 0.006,
    shape: [
      [-1, -1],
      [1, -1],
      [1, 0.8],
      [0.7, 1],
      [-0.7, 1],
      [-1, 0.8],
    ],
    rings: 2,
    bulge: 0.004,
  })
  B.strip(M, {
    path: [-0.9, -0.45, 0, 0.45, 0.9].map((a): [number, number] => [-Math.PI / 2 + a, 0.72]),
    width: 0.008 * H,
    color: tone(col, -0.12),
    off: 0.004,
  })
  // straps: up the chest, over the shoulder, down the back
  for (const k of [1, -1]) {
    const a = 0.62
    const path: [number, number][] = []
    const front = Math.PI / 2 - k * a
    const back = Math.PI / 2 - k * (Math.PI - a)
    for (const yy of [S.hips + 0.07 * H, S.shY - 0.12 * H, S.shY - 0.06 * H]) path.push([front, t.tOf(yy)])
    for (let i = 0; i <= 6; i++) {
      const x = i / 6
      path.push([lerp(front, back, x), t.tOf(S.shY - 0.02 * H + 0.034 * H * sin(x * Math.PI))])
    }
    path.push([back, t.tOf(S.shY - 0.08 * H)])
    t.T.strip(M, { path, width: 0.024 * H, color: tone(col, 0.05), off: 0.011 * H })
  }
}
