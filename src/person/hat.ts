// Hats: a knitted beanie with a turned-up band, or a cap with a peak.
import { tone, type Hex } from '../color.ts'
import type { HatConfig } from '../config.ts'
import { cos, lerp, sin, smooth, V, type Vec3 } from '../math.ts'
import { vert, type Mesh, type Vertex } from '../mesh.ts'
import { blob } from '../shapes.ts'
import type { Tube } from '../tube.ts'
import { rigid } from '../weights.ts'
import { paletteColor, type PartContext } from './context.ts'
import type { BodySkeleton } from './rig.ts'
import { frontAngle, shell } from './shell.ts'

type HatOptions = HatConfig & { pompomColor?: Hex }

export function hat(M: Mesh, C: PartContext, _S: BodySkeleton, T: Tube, o: HatOptions): void {
  const hh = C.H * C.P.head
  const w = rigid('Head')
  const col = paletteColor(C, o.color)

  if (o.type === 'beanie') {
    const line = (a: number): number => 0.6 - 0.07 * smooth(0.6, 2.4, Math.abs(a))
    shell(M, T, {
      end: line,
      thick: (_a, s) => 0.07 * hh * (1 + 0.25 * sin(s * Math.PI * 0.9)),
      color: col,
      cols: 14,
      rows: 4,
      weight: w,
      flat: false,
      crease: 50,
      edge: false,
    })
    // turned-up band
    shell(M, T, {
      top: (a) => line(a) + 0.15,
      end: (a) => line(a) - 0.015,
      thick: 0.095 * hh,
      color: tone(col, -0.06),
      under: tone(col, -0.12),
      cols: 14,
      rows: 2,
      weight: w,
      cap: false,
      flat: false,
      crease: 40,
    })
    // the band's top edge
    const g = M.newGroup()
    const cols = 14
    for (let j = 0; j < cols; j++) {
      const th = (j / cols) * 2 * Math.PI
      const th2 = ((j + 1) / cols) * 2 * Math.PI
      M.quad(
        vert(T.at(line(frontAngle(th)) + 0.15, th, 0.07 * hh), w),
        vert(T.at(line(frontAngle(th)) + 0.15, th, 0.095 * hh), w),
        vert(T.at(line(frontAngle(th2)) + 0.15, th2, 0.095 * hh), w),
        vert(T.at(line(frontAngle(th2)) + 0.15, th2, 0.07 * hh), w),
        tone(col, -0.03),
        { group: g },
      )
    }
    if (o.pompom !== false) {
      blob(M, {
        c: [0, C.H + 0.1 * hh, T.a[2]],
        r: 0.085 * hh,
        color: o.pompomColor ?? '#efe6d2',
        weight: w,
        detail: 1,
        flat: true,
        rough: 0.25,
        seed: 4,
      })
    }
  }

  if (o.type === 'cap') {
    const line = (a: number): number => 0.66 - 0.04 * smooth(0.6, 2.4, Math.abs(a))
    shell(M, T, { end: line, thick: 0.05 * hh, color: col, under: tone(col, -0.1), cols: 14, rows: 4, weight: w, flat: false, crease: 50 })
    // peak: inner and outer edge, top and bottom faces
    const g = M.newGroup(true)
    const N = 8
    const I: Vertex[] = []
    const O: Vertex[] = []
    const I2: Vertex[] = []
    const O2: Vertex[] = []
    for (let i = 0; i <= N; i++) {
      const a = lerp(-1.0, 1.0, i / N)
      const p = T.at(0.655, Math.PI / 2 - a, 0.03 * hh)
      const q = V.add(p, [sin(a) * 0.05 * hh, -0.035 * hh, (0.06 + 0.2 * cos(a * 1.35)) * hh])
      const d: Vec3 = [0, -0.016 * hh, 0]
      I.push(vert(p, w))
      O.push(vert(q, w))
      I2.push(vert(V.add(p, d), w))
      O2.push(vert(V.add(q, d), w))
    }
    const o2 = { group: g, flat: true }
    for (let i = 0; i < N; i++) {
      M.quad(I[i], I[i + 1], O[i + 1], O[i], tone(col, -0.04), o2)
      M.quad(I2[i], O2[i], O2[i + 1], I2[i + 1], tone(col, -0.14), o2)
      M.quad(O[i], O[i + 1], O2[i + 1], O2[i], tone(col, -0.09), o2)
    }
  }
}
