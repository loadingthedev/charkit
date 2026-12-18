// Trousers, shorts or a skirt, with bare legs and socks where they show.
import { tone } from '../color.ts'
import type { BottomConfig } from '../config.ts'
import { sym, type Mesh } from '../mesh.ts'
import { Tube } from '../tube.ts'
import { mixW } from '../weights.ts'
import type { PartContext } from './context.ts'
import type { BodySkeleton } from './rig.ts'

export function bottom(M: Mesh, C: PartContext, S: BodySkeleton, o: BottomConfig = {}): void {
  const { H } = C
  const col = C.pal.bottom
  const W = C.W
  const g = C.P.girth
  const kind = o.type ?? 'trousers'
  // a long top already covers the hips
  const covered = C.coverY !== undefined && C.coverY < S.hips - 0.09 * H

  if (!covered) {
    new Tube({
      a: [0, S.hips - 0.062 * H, 0],
      b: [0, S.hips + 0.06 * H, 0],
      u: [1, 0, 0],
      v: [0, 0, 1],
      n: 12,
      sq: 2.5,
      weight: W.legs,
      st: [
        { t: 0, ru: 0.07 * H * g, vp: 0.055 * H * g, vn: 0.06 * H * g },
        { t: 0.3, ru: 0.09 * H * g, vp: 0.065 * H * g, vn: 0.07 * H * g },
        { t: 1, ru: 0.086 * H * g, vp: 0.063 * H * g, vn: 0.066 * H * g },
      ],
    }).mesh(M, { color: col, capA: true, capB: true })
  }

  if (kind === 'skirt') {
    const y0 = S.hips - (o.length ?? 0.16) * H
    const hy = Math.max(C.coverY ?? S.hips, y0 + 0.05 * H)
    const yt = hy + 0.04 * H
    const e = C.hem ?? { ru: 0.1 * H * g, vp: 0.075 * H * g, vn: 0.078 * H * g }
    const k = (f: number) => ({ ru: e.ru * f, vp: e.vp * f, vn: e.vn * f })
    // crosses the top's hem once, on a ring, so the join is a clean line
    new Tube({
      a: [0, y0, 0],
      b: [0, yt, 0],
      u: [1, 0, 0],
      v: [0, 0, 1],
      n: 12,
      sq: 2.5,
      weight: (p) => mixW(W.legs(p), [['Hips', 1]], 0.45),
      st: [
        { t: 0, ...k(1.36) },
        { t: (hy - 0.02 * H - y0) / (yt - y0), ...k(1.1) },
        { t: (hy + 0.008 * H - y0) / (yt - y0), ...k(0.88) },
        { t: 1, ...k(0.8) },
      ],
    }).mesh(M, { color: (i) => (i === 0 ? tone(col, -0.05) : col), capA: true, crease: 70 })
  }

  sym(M, (m) => {
    const x = S.lx
    const top = covered ? (C.coverY as number) + 0.04 * H : S.hips - 0.01 * H
    const short = kind === 'shorts' || kind === 'skirt'
    const y0 = short ? S.ky + (kind === 'skirt' ? 0.2 : 0.045) * H : S.ay + 0.028 * H

    if (kind !== 'skirt') {
      // [height, radius in H units]
      const rows: [number, number][] = short
        ? [
            [y0, 0.049],
            [y0 + 0.012 * H, 0.05],
            [top - 0.05 * H, 0.052],
            [top, 0.05],
          ]
        : [
            [y0, 0.041],
            [y0 + 0.026 * H, 0.041],
            [y0 + 0.03 * H, 0.0365],
            [S.ay + 0.12 * H, 0.0385],
            [S.ky, 0.04],
            ...(covered
              ? ([[top, 0.044]] as [number, number][])
              : ([
                  [S.ky + 0.1 * H, 0.046],
                  [top - 0.03 * H, 0.051],
                  [top, 0.049],
                ] as [number, number][])),
          ]
      new Tube({
        a: [x, y0, 0],
        b: [x, top, 0],
        u: [1, 0, 0],
        v: [0, 0, 1],
        n: 8,
        weight: W.leg('Left'),
        st: rows.map(([yy, r]) => ({
          t: (yy - y0) / (top - y0),
          ru: r * H * g,
          vp: r * H * g,
          vn: r * 1.06 * H * g,
          // above the knee the leg sits a little further out
          du: (yy > S.ky ? 0.004 : 0) * H,
        })),
      }).mesh(m, { color: (i) => (!short && o.turnup !== false && i === 0 ? tone(col, 0.06) : col), capA: true, crease: 70 })
    }
    if (short) {
      new Tube({
        a: [x, S.ay + 0.02 * H, 0],
        b: [x, y0 + 0.02 * H, 0],
        u: [1, 0, 0],
        v: [0, 0, 1],
        n: 8,
        weight: W.leg('Left'),
        st: [
          { t: 0, r: 0.026 * H },
          { t: 0.35, r: 0.034 * H },
          { t: (S.ky - S.ay) / (y0 - S.ay), r: 0.034 * H },
          { t: 1, r: 0.04 * H },
        ],
      }).mesh(m, { color: C.pal.skin })
    }
    new Tube({
      a: [x, S.ay - 0.03 * H, 0],
      b: [x, S.ay + 0.045 * H, 0],
      u: [1, 0, 0],
      v: [0, 0, 1],
      n: 8,
      weight: W.leg('Left'),
      st: [
        { t: 0, r: 0.03 * H },
        { t: 1, r: 0.029 * H },
      ],
    }).mesh(m, { color: C.pal.sock ?? '#e9e3d6' })
  })
}
