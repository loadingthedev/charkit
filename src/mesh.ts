// A triangle soup with skin weights. Parts draw into it; `finish` turns it into
// shaded vertices and `writeGLB` into a file.
import { lin, type Color, type Rgb } from './color.ts'
import { V, type Vec3 } from './math.ts'

export type Weight = [bone: string, weight: number]
export type Weights = Weight[]
export type WeightFn = (p: Vec3) => Weights
export type WeightSpec = Weights | WeightFn

export interface Vertex {
  p: Vec3
  w: Weights
}

export interface Triangle {
  v: [Vertex, Vertex, Vertex]
  col: Rgb
  // Smoothing group: normals are averaged only inside the same Math.floor(g).
  g: number
  flat: boolean
  // Two-sided card (fur, leaves): goes into the double-sided primitive.
  two: boolean
  // Largest angle, in degrees, that is still smoothed over.
  crease: number
}

export interface TriOptions {
  group?: number
  flat?: boolean
  two?: boolean
  crease?: number
}

export class Mesh {
  tris: Triangle[] = []
  group = 0
  flatNext = false

  newGroup(flat = false): number {
    this.group++
    this.flatNext = flat
    return this.group
  }

  tri(a: Vertex, b: Vertex, c: Vertex, col: Color, o: TriOptions = {}): void {
    const n = V.cross(V.sub(b.p, a.p), V.sub(c.p, a.p))
    if (V.len(n) < 1e-12) return
    this.tris.push({
      v: [a, b, c],
      col: lin(col),
      g: o.group ?? this.group,
      flat: o.flat ?? this.flatNext,
      two: !!o.two,
      crease: o.crease ?? 55,
    })
  }

  quad(a: Vertex, b: Vertex, c: Vertex, d: Vertex, col: Color, o?: TriOptions): void {
    this.tri(a, b, c, col, o)
    this.tri(a, c, d, col, o)
  }

  // Mirror across X, swapping Left and Right bones, and append both sides.
  addMirrored(m: Mesh): void {
    const swap = (n: string): string =>
      n.startsWith('Left') ? 'Right' + n.slice(4) : n.startsWith('Right') ? 'Left' + n.slice(5) : n
    const mirrored = new Map<Vertex, Vertex>()
    const mirror = (v: Vertex): Vertex => {
      let out = mirrored.get(v)
      if (!out) {
        out = { p: [-v.p[0], v.p[1], v.p[2]], w: v.w.map(([b, w]): Weight => [swap(b), w]) }
        mirrored.set(v, out)
      }
      return out
    }
    const base = this.group + 1
    for (const t of m.tris) {
      this.tris.push({ ...t, g: t.g + base })
      this.tris.push({ ...t, v: [mirror(t.v[0]), mirror(t.v[2]), mirror(t.v[1])], g: t.g + base + 100000 })
    }
    this.group += 200001
  }

  add(m: Mesh): void {
    const base = this.group + 1
    for (const t of m.tris) this.tris.push({ ...t, g: t.g + base })
    this.group += 100001
  }

  count(): number {
    return this.tris.length
  }
}

export function vert(p: Vec3, w: WeightSpec): Vertex {
  return { p, w: typeof w === 'function' ? w(p) : w }
}

// Build a part once and mirror it: fn receives a scratch mesh and draws the LEFT (+X) side.
export function sym(M: Mesh, fn: (m: Mesh) => void): void {
  const m = new Mesh()
  fn(m)
  M.addMirrored(m)
}
