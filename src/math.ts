// Vectors and scalar helpers. Metres, Y up, facing +Z, the character's left is +X.
//
// Every float operation here and in the geometry keeps the order of the original
// kit, and sin, cos and hypot follow V8's implementations, so a build is
// byte-identical on any JavaScript runtime.
import { cos, sin } from './fdlibm.ts'

export { cos, sin }

export type Vec3 = [number, number, number]
export type Quat = [number, number, number, number]

// V8's Math.hypot: scale by the largest value, then a compensated sum of squares.
export function hypot3(x: number, y: number, z: number): number {
  const ax = Math.abs(x)
  const ay = Math.abs(y)
  const az = Math.abs(z)
  if (Number.isNaN(ax) || Number.isNaN(ay) || Number.isNaN(az)) {
    return ax === Infinity || ay === Infinity || az === Infinity ? Infinity : NaN
  }
  let max = 0
  if (ax > max) max = ax
  if (ay > max) max = ay
  if (az > max) max = az
  if (max === Infinity) return Infinity
  if (max === 0) return 0
  let sum = 0
  let compensation = 0
  for (const value of [ax, ay, az]) {
    const n = value / max
    const summand = n * n - compensation
    const preliminary = sum + summand
    compensation = (preliminary - sum) - summand
    sum = preliminary
  }
  return Math.sqrt(sum) * max
}

export const V = {
  add: (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a: Vec3, b: Vec3): Vec3 => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ],
  len: (a: Vec3): number => hypot3(a[0], a[1], a[2]),
  norm: (a: Vec3): Vec3 => {
    const l = hypot3(a[0], a[1], a[2]) || 1
    return [a[0] / l, a[1] / l, a[2] / l]
  },
  lerp: (a: Vec3, b: Vec3, t: number): Vec3 => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ],
  // a + b * s
  mad: (a: Vec3, b: Vec3, s: number): Vec3 => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s],
}

export function clamp(x: number, a = 0, b = 1): number {
  return Math.min(b, Math.max(a, x))
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

export function smooth(a: number, b: number, x: number): number {
  const t = clamp((x - a) / (b - a || 1e-9))
  return t * t * (3 - 2 * t)
}

// mulberry32
export function rng(seed: number): () => number {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
