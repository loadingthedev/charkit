// Hands: a palm, four fingers and a thumb, or mittens in the glove colour.
import type { HandsConfig } from '../config.ts'
import { V, type Vec3 } from '../math.ts'
import { sym, type Mesh } from '../mesh.ts'
import { sweep } from '../shapes.ts'
import { Tube } from '../tube.ts'
import { rigid } from '../weights.ts'
import type { PartContext } from './context.ts'
import type { BodySkeleton } from './rig.ts'

// finger offsets across the palm and lengths, in units of the hand size
const FINGER_Z = [0.0205, 0.0068, -0.0068, -0.0205]
const FINGER_LENGTH = [0.04, 0.046, 0.043, 0.033]

export function hands(M: Mesh, C: PartContext, S: BodySkeleton, o: HandsConfig = {}): void {
  const { H } = C
  const sk = o.glove ?? C.pal.skin
  const s = (o.size ?? 1) * H
  sym(M, (m) => {
    const w = rigid('LeftHand')
    const x = S.hx
    const y = S.shY
    new Tube({
      a: [x - 0.012 * s, y, 0],
      b: [x + 0.048 * s, y - 0.002 * s, 0],
      u: [0, 0, 1],
      v: [0, 1, 0],
      n: 8,
      sq: 3,
      weight: w,
      st: [
        { t: 0, ru: 0.017 * s, vp: 0.0135 * s, vn: 0.0135 * s },
        { t: 0.35, ru: 0.025 * s, vp: 0.0125 * s, vn: 0.012 * s },
        { t: 0.8, ru: 0.0285 * s, vp: 0.0115 * s, vn: 0.011 * s },
        { t: 1, ru: 0.027 * s, vp: 0.0095 * s, vn: 0.009 * s },
      ],
    }).mesh(m, { color: sk, capA: true, capB: true })
    FINGER_Z.forEach((z, i) => {
      const b: Vec3 = [x + 0.044 * s, y - 0.002 * s, z * s]
      const L = FINGER_LENGTH[i] * s
      sweep(m, {
        pts: [b, V.add(b, [L * 0.5, -0.004 * s, 0]), V.add(b, [L * 0.95, -0.014 * s, 0])],
        r: [
          [0.0064 * s, 0.0058 * s],
          [0.0058 * s, 0.0052 * s],
          [0.0042 * s, 0.0038 * s],
        ],
        n: 4,
        phase: Math.PI / 4,
        color: sk,
        weight: w,
        capA: false,
        up: [0, 1, 0],
      })
    })
    const tb: Vec3 = [x + 0.012 * s, y - 0.003 * s, 0.02 * s]
    sweep(m, {
      pts: [tb, V.add(tb, [0.018 * s, -0.004 * s, 0.016 * s]), V.add(tb, [0.036 * s, -0.01 * s, 0.022 * s])],
      r: [0.0085 * s, 0.0072 * s, 0.0048 * s],
      n: 5,
      color: sk,
      weight: w,
      capA: false,
    })
  })
}
