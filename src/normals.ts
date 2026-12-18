// Vertex normals: smooth inside a smoothing group up to the crease angle, flat otherwise.
import type { Rgb } from './color.ts'
import { cos, V, type Vec3 } from './math.ts'
import type { Mesh, Weights } from './mesh.ts'

// One corner of one triangle, ready to write: three in a row make a triangle.
export interface ShadedVertex {
  p: Vec3
  n: Vec3
  col: Rgb
  w: Weights
  two: boolean
}

export function finish(M: Mesh): ShadedVertex[] {
  const T = M.tris
  const faceNormals = T.map((t) => {
    const n = V.cross(V.sub(t.v[1].p, t.v[0].p), V.sub(t.v[2].p, t.v[0].p))
    return { n: V.norm(n), a: V.len(n) }
  })
  // Corners that share a position (to 1/20 mm) in the same group are smoothed together.
  const key = (g: number, p: Vec3): string =>
    g + '|' + Math.round(p[0] * 2e4) + ',' + Math.round(p[1] * 2e4) + ',' + Math.round(p[2] * 2e4)
  const shared = new Map<string, number[]>()
  T.forEach((t, i) => {
    if (t.flat) return
    for (const v of t.v) {
      const k = key(Math.floor(t.g), v.p)
      let list = shared.get(k)
      if (!list) {
        list = []
        shared.set(k, list)
      }
      list.push(i)
    }
  })

  const out: ShadedVertex[] = []
  T.forEach((t, i) => {
    const cs = cos((t.crease * Math.PI) / 180)
    for (const v of t.v) {
      let n = faceNormals[i].n
      if (!t.flat) {
        let s: Vec3 = [0, 0, 0]
        for (const j of shared.get(key(Math.floor(t.g), v.p)) ?? []) {
          // area-weighted: a sliver triangle barely bends the normal
          if (V.dot(faceNormals[j].n, faceNormals[i].n) >= cs) s = V.mad(s, faceNormals[j].n, faceNormals[j].a)
        }
        n = V.norm(s)
      }
      out.push({ p: v.p, n, col: t.col, w: v.w, two: t.two })
    }
  })
  return out
}
