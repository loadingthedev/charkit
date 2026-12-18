// A furry biped: gumdrop body with the head merged in, thick limbs, rows of leaf cards for fur.
import { tone } from './color.ts'
import type { CreatureConfig } from './config.ts'
import { cos, sin, smooth, V, type Vec3 } from './math.ts'
import { sym, type Mesh } from './mesh.ts'
import { skeleton, weights, type BodyProportions, type BodySkeleton } from './person/rig.ts'
import { frontAngle } from './person/shell.ts'
import { blob, box, sweep } from './shapes.ts'
import { Tube } from './tube.ts'
import { chain, mixW, rigid } from './weights.ts'

export const CREATURE_PROPORTIONS: BodyProportions = {
  head: 0.3,
  hips: 0.33,
  ankle: 0.055,
  shoulder: 0.185,
  upperArm: 0.19,
  foreArm: 0.18,
  hipW: 0.105,
  foot: 0.11,
  neck: 0,
  girth: 1,
}

// Face placement and proportion overrides the config doesn't expose.
type Options = CreatureConfig & {
  tweak?: Partial<BodyProportions>
  face?: CreatureConfig['face'] & { eyeA?: number; eyeV?: number; mouthV?: number; nose?: boolean }
}

const DEFAULT_HORN = '#5b4a3d'

export function buildCreature(M: Mesh, cfg: Options): BodySkeleton {
  const H = cfg.height
  const P = { ...CREATURE_PROPORTIONS, ...(cfg.tweak ?? {}) }
  const S = skeleton(H, P)
  const W = weights(H, S)
  const pal = cfg.palette
  const o = cfg.body ?? {}
  const furs = pal.fur
  const under = pal.under ?? tone(furs[0], -0.14)
  const skin = pal.skin ?? tone(furs[0], 0.12)
  const fl = (o.furLength ?? 1) * H
  const fw = (o.furWidth ?? 1) * H
  const belly = o.belly ?? 1
  const th = (a: number): number => Math.PI / 2 - a

  // no neck: the dome turns as one piece and eases into the chest over a wide band
  const low = chain(['Hips', 'Spine', 'Spine1', 'Spine2'], [S.J.Spine, S.J.Spine1, S.J.Spine2], 0.04 * H)
  const up = chain(
    ['Spine2', 'Neck', 'Head'],
    [
      [0, 0.7 * H, 0],
      [0, 0.775 * H, 0],
    ],
    0.05 * H,
  )
  W.spine = (p) => mixW(low(p), up(p), smooth(0.6 * H, 0.66 * H, p[1]))

  // body: [height / H, halfWidth, front, back]
  const bodyRows: [number, number, number, number][] = [
    [0.15, 0.15, 0.13, 0.14],
    [0.21, 0.21, 0.195, 0.205],
    [0.33, 0.245 * belly, 0.245 * belly, 0.245],
    [0.47, 0.235 * belly, 0.23 * belly, 0.23],
    [0.59, 0.21, 0.19, 0.2],
    [0.68, 0.18, 0.16, 0.17],
    [0.74, 0.15, 0.14, 0.15],
  ]
  const B = new Tube({
    a: [0, 0.15 * H, 0],
    b: [0, 0.74 * H, 0],
    u: [1, 0, 0],
    v: [0, 0, 1],
    n: 12,
    weight: (p) => mixW(W.spine(p), W.legs(p), smooth(S.hips, S.hips - 0.12 * H, p[1]) * 0.6),
    st: bodyRows.map(([y, ru, vp, vn]) => ({ t: (y - 0.15) / 0.59, ru: ru * H, vp: vp * H, vn: vn * H })),
  })
  B.mesh(M, { color: under, capA: true, crease: 80 })
  B.fur(M, {
    rows: 11,
    len: 0.2 * fl,
    width: 0.092 * fw,
    lift: 0.009 * H,
    colors: furs,
    drift: pal.drift,
    seed: 11,
    droop: 0.9,
    tipLift: 1.5,
    jitter: 0.6,
  })
  if (pal.belly) {
    B.patch(M, { t: 0.34, th: th(0), hx: 0.13 * H, hy: 0.14 * H, color: pal.belly, off: 0.02 * H, rings: 3, segs: 12, bulge: 0.01 * H })
  }

  const domeRows: [number, number, number, number][] = [
    [0, 0.172, 0.165, 0.16],
    [0.2, 0.192, 0.185, 0.175],
    [0.5, 0.196, 0.19, 0.18],
    [0.75, 0.17, 0.162, 0.16],
    [0.92, 0.11, 0.105, 0.105],
    [1, 0.03, 0.03, 0.03],
  ]
  const T = new Tube({
    a: [0, 0.66 * H, 0.012 * H],
    b: [0, 0.99 * H, 0.012 * H],
    u: [1, 0, 0],
    v: [0, 0, 1],
    n: 14,
    weight: W.spine,
    st: domeRows.map(([t, ru, vp, vn]) => ({ t, ru: ru * H, vp: vp * H, vn: vn * H })),
  })
  T.mesh(M, { color: under, capB: true, crease: 80 })
  // the bare oval of the face
  const face = (t: number, a: number): boolean => (a / 1.0) ** 2 + ((t - 0.42) / 0.3) ** 2 < 1
  // a tuft on the crown, then the fur of the head around the face
  T.fur(M, {
    rows: 2,
    len: 0.065 * fl,
    width: 0.06 * fw,
    lift: 0.008 * H,
    tipLift: 2,
    colors: furs,
    seed: 9,
    t0: 0.84,
    t1: 0.97,
    toward: 1,
    droop: -0.8,
  })
  T.fur(M, {
    rows: 8,
    len: 0.14 * fl,
    width: 0.076 * fw,
    lift: 0.006 * H,
    tipLift: 1.5,
    colors: furs,
    drift: pal.drift,
    seed: 5,
    t0: 0.05,
    t1: 1.0,
    droop: 0.8,
    jitter: 0.6,
    skip: (t, x) => face(t - 0.09, frontAngle(x)),
  })

  const f = cfg.face ?? {}
  const wT = W.spine
  T.patch(M, { t: 0.4, th: th(0), hx: 0.15 * H, hy: 0.088 * H, color: skin, off: 0.006 * H, rings: 3, segs: 14 })
  const es = (f.eyeSize ?? 1) * H
  for (const k of [1, -1]) {
    const a = k * (f.eyeA ?? 0.4)
    const v = f.eyeV ?? 0.5
    T.patch(M, { t: v, th: th(a), hx: 0.043 * es, hy: 0.046 * es, color: pal.rim ?? '#2a2a26', off: 0.0085 * H, segs: 10 })
    T.patch(M, { t: v, th: th(a), hx: 0.036 * es, hy: 0.039 * es, color: pal.iris ?? '#f0cf62', off: 0.0105 * H, segs: 10 })
    T.patch(M, { t: v - 0.004, th: th(a - k * 0.02), hx: 0.016 * es, hy: 0.019 * es, color: '#1d1c1a', off: 0.0125 * H, segs: 8 })
    T.patch(M, { t: v + 0.03, th: th(a + 0.04), hx: 0.007 * es, hy: 0.008 * es, color: '#ffffff', off: 0.014 * H, segs: 6 })
  }
  const mouth = f.mouth ?? 'grin'
  const mv = f.mouthV ?? 0.27
  const mouthShape = Array.from({ length: 12 }, (_, i): [number, number] => {
    const x = Math.PI + (i / 11) * Math.PI
    return [cos(x), sin(x) * 1.2 + 0.5 + 0.45 * cos(x) ** 2]
  })
  T.patch(M, {
    t: mv,
    th: th(0),
    hx: 0.1 * H,
    hy: (mouth === 'grin' ? 0.03 : 0.014) * H,
    color: pal.mouth ?? '#2a1f1f',
    off: 0.0095 * H,
    weight: wT,
    shape: mouthShape,
  })
  const teeth = f.teeth ?? 2
  for (let i = 0; i < teeth; i++) {
    const a = teeth === 1 ? 0 : ((i / (teeth - 1)) * 2 - 1) * 0.2
    const c = T.at(mv - 0.035 + (0.03 * Math.abs(a)) / 0.2, th(a), 0.014 * H)
    box(M, {
      c: V.add(c, [0, 0.014 * H, 0]),
      h: [0.011 * H, 0.017 * H, 0.007 * H],
      taper: 0.45,
      color: pal.teeth ?? '#efe6cf',
      weight: wT,
      flat: true,
    })
  }
  if (f.nose !== false) {
    blob(M, { c: T.at(0.4, th(0), 0.012 * H), r: [0.022 * H, 0.015 * H, 0.016 * H], color: pal.nose ?? '#3a2b2b', weight: wT, detail: 1 })
  }

  if ((cfg.horns ?? 'curved') !== 'none') {
    sym(M, (m) => {
      const p = T.at(0.8, th(0.95), -0.01 * H)
      const stub = cfg.horns === 'stub'
      const pts: Vec3[] = stub
        ? [p, V.add(p, [0.03 * H, 0.05 * H, 0]), V.add(p, [0.04 * H, 0.085 * H, 0])]
        : [
            p,
            V.add(p, [0.06 * H, 0.05 * H, -0.005 * H]),
            V.add(p, [0.105 * H, 0.12 * H, 0.0]),
            V.add(p, [0.1 * H, 0.19 * H, 0.03 * H]),
            V.add(p, [0.065 * H, 0.235 * H, 0.06 * H]),
          ]
      const horn = pal.horn ?? DEFAULT_HORN
      sweep(m, {
        pts,
        r: stub ? [0.034 * H, 0.028 * H, 0.012 * H] : [0.04 * H, 0.036 * H, 0.028 * H, 0.017 * H, 0.003 * H],
        n: 6,
        color: (t) => (t > 0.5 ? tone(horn, 0.06) : horn),
        weight: rigid('Head'),
        flat: true,
        capA: false,
      })
    })
  }
  if (cfg.ears) {
    sym(M, (m) => {
      const p = T.at(0.62, th(1.5), 0.0)
      blob(m, {
        c: V.add(p, [0.035 * H, 0.01 * H, 0]),
        r: [0.05 * H, 0.06 * H, 0.02 * H],
        color: furs[1],
        weight: rigid('Head'),
        detail: 1,
        flat: true,
      })
      blob(m, {
        c: V.add(p, [0.04 * H, 0.008 * H, 0.012 * H]),
        r: [0.03 * H, 0.038 * H, 0.012 * H],
        color: skin,
        weight: rigid('Head'),
        detail: 0,
        flat: true,
      })
    })
  }
  if (cfg.tail) {
    const p: Vec3 = [0, 0.24 * H, -0.21 * H]
    sweep(M, {
      pts: [p, V.add(p, [0, -0.03 * H, -0.09 * H]), V.add(p, [0, 0.0, -0.17 * H]), V.add(p, [0, 0.07 * H, -0.2 * H])],
      r: [0.045 * H, 0.05 * H, 0.04 * H, 0.008 * H],
      n: 5,
      color: furs[1],
      weight: rigid('Hips'),
      flat: true,
    })
  }

  sym(M, (m) => {
    const x0 = S.ax - 0.06 * H
    const x1 = S.hx
    const A = new Tube({
      a: [x0, S.shY, 0],
      b: [x1, S.shY, 0],
      u: [0, 0, 1],
      v: [0, 1, 0],
      n: 8,
      weight: W.arm('Left'),
      st: [
        { t: 0, r: 0.085 * H },
        { t: 0.25, r: 0.08 * H },
        { t: 0.55, r: 0.07 * H },
        { t: 0.85, r: 0.066 * H },
        { t: 1, r: 0.05 * H },
      ],
    })
    A.mesh(m, { color: under, capA: true, capB: true })
    A.fur(m, {
      rows: 7,
      len: 0.16 * fl,
      width: 0.076 * fw,
      lift: 0.008 * H,
      colors: furs,
      drift: pal.drift,
      seed: 21,
      toward: 1,
      t0: 0.06,
      t1: 0.95,
      droop: 0.5,
      tipLift: 1.4,
      jitter: 0.6,
    })
    const wh = rigid('LeftHand')
    const c: Vec3 = [x1 + 0.04 * H, S.shY - 0.005 * H, 0]
    blob(m, { c, r: [0.06 * H, 0.04 * H, 0.058 * H], color: skin, weight: wh, detail: 1 })
    for (const z of [-0.036, 0, 0.036]) {
      sweep(m, {
        pts: [V.add(c, [0.035 * H, 0, z * H]), V.add(c, [0.075 * H, -0.008 * H, z * 1.2 * H]), V.add(c, [0.105 * H, -0.025 * H, z * 1.25 * H])],
        r: [0.02 * H, 0.017 * H, 0.009 * H],
        n: 5,
        color: skin,
        weight: wh,
        capA: false,
      })
    }
    sweep(m, {
      pts: [V.add(c, [-0.005 * H, 0, 0.04 * H]), V.add(c, [0.02 * H, -0.008 * H, 0.075 * H]), V.add(c, [0.04 * H, -0.02 * H, 0.09 * H])],
      r: [0.02 * H, 0.017 * H, 0.009 * H],
      n: 5,
      color: skin,
      weight: wh,
      capA: false,
    })
  })

  sym(M, (m) => {
    const x = S.lx + 0.01 * H
    const L = new Tube({
      a: [x, S.ay - 0.01 * H, 0],
      b: [x, S.hips + 0.03 * H, 0],
      u: [1, 0, 0],
      v: [0, 0, 1],
      n: 8,
      weight: W.leg('Left'),
      st: [
        { t: 0, r: 0.082 * H },
        { t: 0.45, r: 0.09 * H },
        { t: 1, r: 0.1 * H },
      ],
    })
    L.mesh(m, { color: under, capA: true })
    L.fur(m, {
      rows: 5,
      len: 0.14 * fl,
      width: 0.08 * fw,
      lift: 0.009 * H,
      colors: pal.furLow ?? furs,
      seed: 31,
      t0: 0.12,
      t1: 0.95,
      droop: 0.3,
      tipLift: 1.5,
      jitter: 0.6,
    })
    new Tube({
      a: [x, 0, -0.08 * H],
      b: [x, 0, 0.15 * H],
      u: [1, 0, 0],
      v: [0, 1, 0],
      n: 8,
      sq: 2.6,
      weight: W.foot('Left'),
      st: [
        { t: 0, ru: 0.05 * H, vp: 0.05 * H, vn: 0 },
        { t: 0.3, ru: 0.085 * H, vp: 0.075 * H, vn: 0 },
        { t: 0.7, ru: 0.092 * H, vp: 0.055 * H, vn: 0 },
        { t: 1, ru: 0.06 * H, vp: 0.03 * H, vn: 0 },
      ],
    }).mesh(m, { color: skin, capA: true, capB: true })
    for (const dx of [-0.05, 0, 0.05]) {
      blob(m, {
        c: [x + dx * H, 0.022 * H, 0.155 * H],
        r: [0.026 * H, 0.022 * H, 0.03 * H],
        color: tone(skin, 0.05),
        weight: rigid('LeftToeBase'),
        detail: 1,
      })
    }
  })
  return S
}
