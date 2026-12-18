// Body proportions, the skeleton they give, and the skin weights the parts share.
// Everything is sized in fractions of the character's height H, so one set of shapes
// fits a kid, an adult or a creature.
import { smooth, type Vec3 } from '../math.ts'
import type { WeightFn } from '../mesh.ts'
import type { Joints, Skeleton } from '../skeleton.ts'
import { chain, mixW } from '../weights.ts'

// head: head height / H. hips, ankle: joint heights / H. shoulder: half-width / H.
export interface BodyProportions {
  head: number
  hips: number
  ankle: number
  shoulder: number
  upperArm: number
  foreArm: number
  hipW: number
  foot: number
  neck: number
  girth: number
}

export const PROPORTIONS: Record<string, BodyProportions> = {
  kid: { head: 0.212, hips: 0.455, ankle: 0.062, shoulder: 0.1, upperArm: 0.13, foreArm: 0.128, hipW: 0.052, foot: 0.1, neck: 0.022, girth: 1 },
  chibi: { head: 0.3, hips: 0.4, ankle: 0.065, shoulder: 0.105, upperArm: 0.115, foreArm: 0.11, hipW: 0.058, foot: 0.105, neck: 0.015, girth: 1.12 },
  teen: { head: 0.175, hips: 0.49, ankle: 0.055, shoulder: 0.11, upperArm: 0.145, foreArm: 0.14, hipW: 0.05, foot: 0.09, neck: 0.03, girth: 0.95 },
  adult: { head: 0.15, hips: 0.52, ankle: 0.05, shoulder: 0.115, upperArm: 0.155, foreArm: 0.15, hipW: 0.05, foot: 0.085, neck: 0.035, girth: 0.95 },
}

// Joint positions plus the landmarks the parts are placed by (all world-space heights
// or x offsets of the left side).
export interface BodySkeleton extends Skeleton {
  chin: number
  neck: number
  hips: number
  // shoulder line height
  shY: number
  // x of shoulder, elbow and wrist
  ax: number
  fx: number
  hx: number
  // x of the hip joints
  lx: number
  // heights of ankle, knee and upper leg
  ay: number
  ky: number
  uy: number
}

export function skeleton(H: number, P: BodyProportions): BodySkeleton {
  const chin = H * (1 - P.head)
  const neck = chin - H * P.neck
  const hips = H * P.hips
  const span = neck - hips
  const shY = neck - H * 0.048
  const J = {
    Hips: [0, hips, 0],
    Spine: [0, hips + span * 0.18, 0],
    Spine1: [0, hips + span * 0.39, 0],
    Spine2: [0, hips + span * 0.6, 0],
    Neck: [0, neck, 0],
    Head: [0, chin + H * P.head * 0.1, 0],
  } as Record<string, Vec3>
  const ax = H * P.shoulder
  const fx = ax + H * P.upperArm
  const hx = fx + H * P.foreArm
  const lx = H * P.hipW
  const uy = hips - H * 0.02
  const ay = H * P.ankle
  const ky = ay + (uy - ay) * 0.49
  for (const [s, k] of [
    ['Left', 1],
    ['Right', -1],
  ] as const) {
    J[s + 'Shoulder'] = [k * H * 0.036, shY, 0]
    J[s + 'Arm'] = [k * ax, shY, 0]
    J[s + 'ForeArm'] = [k * fx, shY, 0]
    J[s + 'Hand'] = [k * hx, shY, 0]
    J[s + 'UpLeg'] = [k * lx, uy, 0]
    J[s + 'Leg'] = [k * lx, ky, 0]
    J[s + 'Foot'] = [k * lx, ay, 0]
    J[s + 'ToeBase'] = [k * lx, H * 0.014, H * P.foot * 0.62]
  }
  return { J: J as Joints, chin, neck, hips, shY, ax, fx, hx, lx, ay, ky, uy }
}

export type Side = 'Left' | 'Right'

export interface BodyWeights {
  spine: WeightFn
  leg: (s: Side) => WeightFn
  arm: (s: Side) => WeightFn
  // both legs, blended across the middle
  legs: WeightFn
  // cloth on the torso
  torso: WeightFn
  foot: (s: Side) => WeightFn
}

export function weights(H: number, S: BodySkeleton): BodyWeights {
  const { J } = S
  const spine = chain(
    ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head'],
    [J.Spine, J.Spine1, J.Spine2, J.Neck, J.Head],
    [0.03 * H, 0.03 * H, 0.03 * H, 0.02 * H, 0.012 * H],
  )
  const leg = (s: Side): WeightFn =>
    chain(['Hips', s + 'UpLeg', s + 'Leg', s + 'Foot'], [J[`${s}UpLeg`], J[`${s}Leg`], J[`${s}Foot`]], [0.032 * H, 0.034 * H, 0.016 * H])
  const arm = (s: Side): WeightFn =>
    chain(
      [s + 'Shoulder', s + 'Arm', s + 'ForeArm', s + 'Hand'],
      [J[`${s}Arm`], J[`${s}ForeArm`], J[`${s}Hand`]],
      [0.036 * H, 0.032 * H, 0.012 * H],
    )
  const legL = leg('Left')
  const legR = leg('Right')
  const legs: WeightFn = (p) => mixW(legR(p), legL(p), smooth(-0.03 * H, 0.03 * H, p[0]))
  const split: WeightFn = (p) => mixW(legR(p), legL(p), smooth(-0.012 * H, 0.012 * H, p[0]))
  // Torso cloth: spine, pulled to the shoulder bone near the arm and to the thighs below the hip.
  const torso: WeightFn = (p) => {
    let w = spine(p)
    const s = p[0] >= 0 ? 'Left' : 'Right'
    const m = smooth(0.45 * S.ax, 1.0 * S.ax, Math.abs(p[0])) * smooth(S.shY - 0.1 * H, S.shY - 0.035 * H, p[1]) * 0.85
    if (m > 0) w = mixW(w, [[s + 'Shoulder', 1]], m)
    const k = smooth(S.hips + 0.01 * H, S.hips - 0.17 * H, p[1]) * 0.9
    if (k > 0) w = mixW(w, split(p), k)
    return w
  }
  const foot = (s: Side): WeightFn => chain([s + 'Foot', s + 'ToeBase'], [J[`${s}ToeBase`]], 0.03 * H, [0, 0, 1])
  return { spine, leg, arm, legs, torso, foot }
}
