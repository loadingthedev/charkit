// A shell riding on a tube: hair, hats, hoods, helmets.
import type { Color } from '../color.ts'
import { clamp, lerp, V, type Vec3 } from '../math.ts'
import { vert, type Mesh, type TriOptions, type Vertex, type WeightSpec } from '../mesh.ts'
import type { Tube } from '../tube.ts'

// a is the angle from the front, -PI..PI, its sign is the side.
export interface ShellOptions {
  // a => v where the shell starts (its crown edge); j is the column
  top?: (a: number, j: number) => number
  // a => v where it ends (its lower edge)
  end: (a: number, j: number) => number
  // height above the surface, fixed or by angle and position s = 0 top .. 1 end
  thick: number | ((a: number, s: number) => number)
  // extra thickness growing toward the end
  flare?: number
  color: Color | ((s: number, j: number) => Color)
  // colour of the rolled edge; needed when color is a function
  under?: Color
  cols?: number
  rows?: number
  weight: WeightSpec
  flat?: boolean
  // close the crown
  cap?: boolean
  // how far the edge rolls back under
  lip?: number
  crease?: number
  // false: leave the rolled edge open
  edge?: boolean
  // > 1 packs rows toward the top
  bias?: number
  skip?: (a: number) => boolean
}

// Tube angle to angle from the front.
export function frontAngle(th: number): number {
  return ((Math.PI / 2 - th + Math.PI * 3) % (2 * Math.PI)) - Math.PI
}

export function shell(M: Mesh, T: Tube, options: ShellOptions): void {
  const {
    top = () => 1,
    end,
    thick,
    flare = 0,
    color,
    under,
    cols = 14,
    rows = 4,
    weight,
    flat = true,
    cap = true,
    lip = 0.5,
    crease,
    edge,
    bias = 1,
    skip,
  } = options
  // below v = 0.05 the shell hangs straight down instead of following the tube's taper
  const hang = (v: number, thj: number, off: number): Vec3 =>
    v >= 0.05 ? T.at(v, thj, off) : V.add(T.at(0.05, thj, off), [0, (v - 0.05) * T.L, 0])
  const g = M.newGroup(flat)
  const o: TriOptions = { group: g, flat, crease }
  const colorAt = (s: number, j: number): Color => (typeof color === 'function' ? color(s, j) : color)

  const grid: Vertex[][] = []
  for (let j = 0; j < cols; j++) {
    const thj = (j / cols) * 2 * Math.PI
    const a = frontAngle(thj)
    const v0 = top(a, j)
    const v1 = end(a, j)
    const column: Vertex[] = []
    for (let i = 0; i <= rows; i++) {
      const s = i / rows
      const tk = typeof thick === 'function' ? thick(a, s) : thick
      column.push(vert(hang(lerp(v0, v1, s ** bias), thj, tk * (1 + flare * s * s)), weight))
    }
    column.push(vert(hang(v1 + (v0 - v1) * 0.04 * lip, thj, 0.0005), weight))
    grid.push(column)
  }

  for (let j = 0; j < cols; j++) {
    const A = grid[j]
    const B = grid[(j + 1) % cols]
    if (skip && skip(frontAngle(((j + 0.5) / cols) * 2 * Math.PI))) continue
    for (let i = 0; i <= rows; i++) {
      const rim = i === rows
      if (rim && edge === false) continue
      let c: Color
      if (rim) {
        if (under === undefined && typeof color === 'function') throw new Error('shell: a colour function needs `under`')
        c = under ?? (color as Color)
      } else {
        c = colorAt(i / rows, j)
      }
      const nn = V.cross(V.sub(A[i + 1].p, A[i].p), V.sub(B[i].p, A[i].p))
      const mid = V.mul(V.add(V.add(A[i].p, A[i + 1].p), V.add(B[i].p, B[i + 1].p)), 0.25)
      const along = V.dot(V.sub(mid, T.a), V.sub(T.b, T.a)) / T.L / T.L
      const ctr = V.lerp(T.a, T.b, clamp(along, 0.15, 0.85))
      const outward = V.dot(nn, V.sub(mid, ctr)) >= 0
      // the rolled edge faces inward
      if (outward !== rim) M.quad(A[i], A[i + 1], B[i + 1], B[i], c, o)
      else M.quad(A[i], B[i], B[i + 1], A[i + 1], c, o)
    }
  }

  if (cap) {
    let c: Vec3 = [0, 0, 0]
    for (const column of grid) c = V.add(c, column[0].p)
    const cv = vert(V.mul(c, 1 / cols), weight)
    for (let j = 0; j < cols; j++) {
      const a = grid[j][0]
      const b = grid[(j + 1) % cols][0]
      const up = V.dot(V.cross(V.sub(a.p, cv.p), V.sub(b.p, cv.p)), V.sub(T.b, T.a)) >= 0
      if (up) M.tri(cv, a, b, colorAt(0, j), o)
      else M.tri(cv, b, a, colorAt(0, j), o)
    }
  }
}
