// Skin weight functions: given a rest position, which bones move it and how much.
import { smooth, V, type Vec3 } from './math.ts'
import type { WeightFn, Weights } from './mesh.ts'

export const rigid =
  (bone: string): WeightFn =>
  () => [[bone, 1]]

// Bones in order along a limb; joints[i] is where bones[i] hands over to bones[i+1].
// band is the half-width of each hand-over, one value or one per joint.
export function chain(bones: string[], joints: Vec3[], band: number | number[], fixedDir?: Vec3): WeightFn {
  return (p) => {
    const s = joints.map((j, i) => {
      const a = i ? joints[i - 1] : null
      const b = i < joints.length - 1 ? joints[i + 1] : null
      const dir =
        fixedDir ?? V.norm(a && b ? V.sub(b, a) : b ? V.sub(b, j) : a ? V.sub(j, a) : [0, 1, 0])
      const bd = Array.isArray(band) ? band[i] : band
      return smooth(-bd, bd, V.dot(V.sub(p, j), dir))
    })
    const out: Weights = []
    for (let i = 0; i < bones.length; i++) {
      const w = (i ? s[i - 1] : 1) * (i < s.length ? 1 - s[i] : 1)
      if (w > 1e-3) out.push([bones[i], w])
    }
    return out
  }
}

// a blended toward b by t; bones present in both are summed.
export function mixW(a: Weights, b: Weights, t: number): Weights {
  const m = new Map<string, number>()
  for (const [n, w] of a) m.set(n, (m.get(n) || 0) + w * (1 - t))
  for (const [n, w] of b) m.set(n, (m.get(n) || 0) + w * t)
  return [...m].filter(([, w]) => w > 1e-3)
}
