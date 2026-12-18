// Hair: a shell over the scalp, plus tails, a bun or spikes.
import { tone } from '../color.ts'
import type { HairConfig } from '../config.ts'
import { lerp, rng, sin, smooth, V, type Vec3 } from '../math.ts'
import type { Mesh } from '../mesh.ts'
import { blob, sweep } from '../shapes.ts'
import type { Tube } from '../tube.ts'
import { rigid } from '../weights.ts'
import type { PartContext } from './context.ts'
import type { BodySkeleton } from './rig.ts'
import { shell } from './shell.ts'

type Hairline = 'short' | 'bob' | 'long' | 'side' | 'balding'

// a (angle from the front) -> v where the hair stops
const HAIRLINE: Record<Hairline, (a: number) => number> = {
  short: (a) => {
    const x = Math.abs(a)
    return lerp(lerp(0.76, 0.47, smooth(0.7, 1.2, x)), 0.17, smooth(1.55, 2.1, x))
  },
  bob: (a) => {
    const x = Math.abs(a)
    return lerp(lerp(0.72, 0.1, smooth(0.75, 1.15, x)), 0.04, smooth(1.5, 2.2, x))
  },
  long: (a) => {
    const x = Math.abs(a)
    return lerp(lerp(0.74, 0.02, smooth(0.8, 1.2, x)), -0.28, smooth(1.5, 2.3, x))
  },
  side: (a) => {
    const x = Math.abs(a)
    return lerp(lerp(0.8 - 0.16 * smooth(-0.7, 0.6, a), 0.47, smooth(0.75, 1.2, x)), 0.17, smooth(1.55, 2.1, x))
  },
  balding: (a) => {
    const x = Math.abs(a)
    return lerp(0.47, 0.17, smooth(1.55, 2.1, x))
  },
}

const STYLE_HAIRLINE: Record<string, Hairline> = {
  pigtails: 'short',
  ponytail: 'short',
  bun: 'short',
  spiky: 'short',
  short: 'short',
  bob: 'bob',
  long: 'long',
  side: 'side',
  balding: 'balding',
}

// `line` picks a hairline other than the style's own; the config doesn't expose it.
type HairOptions = HairConfig & { line?: Hairline }

export function hair(M: Mesh, C: PartContext, _S: BodySkeleton, T: Tube, o: HairOptions = {}): void {
  if (o.style === 'none') return
  const hh = C.H * C.P.head
  const w = rigid('Head')
  const col = C.pal.hair
  const R = rng(o.seed ?? 3)
  const base = HAIRLINE[o.line ?? STYLE_HAIRLINE[o.style ?? 'short']]
  const jag = o.fringe === 'choppy' ? 0.15 : o.fringe === 'straight' ? 0 : 0.04
  const cols = 16
  // per-column fringe offsets
  const J = Array.from({ length: cols }, (_, j) =>
    o.fringe === 'choppy' ? (j % 2 ? -1 : -0.12) * jag * (0.6 + 0.8 * R()) : (R() - 0.5) * jag,
  )
  const tk = (o.volume ?? 1) * 0.045 * hh

  // Under a hat the hair stops just under the hat line, so none pokes through.
  const hat = C.hat
  const hatLine = hat
    ? (a: number): number =>
        hat.type === 'cap' ? 0.66 - 0.04 * smooth(0.6, 2.4, Math.abs(a)) : 0.6 - 0.07 * smooth(0.6, 2.4, Math.abs(a))
    : null
  const hl = hatLine && ((a: number): number => hatLine(a) + 0.03)
  const bald = o.style === 'balding' ? (a: number): number => lerp(0.47, 0.84, smooth(1.2, 2.0, Math.abs(a))) : null
  const deep = o.style === 'bob' || o.style === 'long'

  let skip: ((a: number) => boolean) | undefined
  if (hatLine) skip = (a) => base(a) > hatLine(a) - 0.035
  else if (bald) skip = (a) => Math.abs(a) < 1.2

  shell(M, T, {
    rows: deep ? 6 : 4,
    bias: deep ? 1.5 : 1,
    top: hl ?? bald ?? (() => 1),
    cap: !hl && !bald,
    skip,
    end: (a, j) => Math.min(base(a) + (Math.abs(a) < 1.0 ? J[j] : J[j] * 0.3), hatLine ? hatLine(a) - 0.03 : 9),
    thick: (a, s) =>
      tk *
      (1 + 0.5 * sin(s * Math.PI)) *
      (bald ? lerp(0.5, 0.85, smooth(1.2, 1.7, Math.abs(a))) : 1) *
      (hl ? smooth(0, 0.4, s) : 1),
    flare: bald ? 0 : 0.35,
    color: (_s, j) => (j % 3 === 1 ? tone(col, 0.025) : j % 3 === 2 ? tone(col, -0.02) : col),
    under: tone(col, -0.06),
    cols,
    weight: w,
    lip: 1,
  })

  // A tail of hair leaving the head at angle a, height v.
  const tail = (a: number, v: number, out: number, drop: number, r0: number, len: number): void => {
    const p0 = T.at(v, Math.PI / 2 - a, -0.01 * hh)
    const normal = T.normal(v, Math.PI / 2 - a)
    const n = V.norm([normal[0], 0, normal[2]])
    const pts: Vec3[] = [
      p0,
      V.add(p0, V.add(V.mul(n, out * 0.5 * hh), [0, 0.02 * hh, 0])),
      V.add(p0, V.add(V.mul(n, out * hh), [0, -drop * 0.35 * hh, 0])),
      V.add(p0, V.add(V.mul(n, out * 1.15 * hh), [0, -drop * 0.75 * hh, 0])),
      V.add(p0, V.add(V.mul(n, out * 0.95 * hh), [0, -drop * len * hh, 0])),
    ]
    sweep(M, {
      pts,
      r: [0.03 * hh, 0.045 * hh, r0 * hh, r0 * 0.85 * hh, 0.008 * hh],
      n: 5,
      color: (t) => (t > 0.55 ? tone(col, -0.03) : col),
      weight: w,
      flat: true,
    })
    if (C.pal.accent) {
      sweep(M, {
        pts: [V.lerp(pts[0], pts[1], 0.75), V.lerp(pts[1], pts[2], 0.15)],
        r: 0.05 * hh,
        n: 6,
        color: C.pal.band ?? C.pal.accent,
        weight: w,
        flat: true,
      })
    }
  }

  if (o.style === 'pigtails') for (const k of [1, -1]) tail(k * 1.95, 0.34, 0.15, 0.5, 0.085, 1.0)
  if (o.style === 'ponytail') tail(Math.PI, 0.5, 0.16, 0.62, 0.09, 1.0)
  if (o.style === 'bun') {
    blob(M, { c: T.at(0.78, -Math.PI / 2, 0.06 * hh), r: 0.13 * hh, color: tone(col, -0.02), weight: w, detail: 1, flat: true })
  }
  if (o.style === 'spiky') {
    for (let i = 0; i < 7; i++) {
      const a = (i / 7 - 0.5) * 2.2
      const v = 0.93 - Math.abs(a) * 0.1
      const p = T.at(v, Math.PI / 2 - a * 0.8 - 0.3, 0)
      const n = T.normal(v, Math.PI / 2 - a * 0.8 - 0.3)
      sweep(M, {
        pts: [p, V.add(p, V.add(V.mul(n, 0.09 * hh), [0, 0.03 * hh, 0.02 * hh])), V.add(p, V.add(V.mul(n, 0.17 * hh), [0, 0.05 * hh, 0.06 * hh]))],
        r: [0.07 * hh, 0.045 * hh, 0.004 * hh],
        n: 4,
        color: i % 2 ? col : tone(col, 0.03),
        weight: w,
        flat: true,
        capA: false,
      })
    }
  }
}
