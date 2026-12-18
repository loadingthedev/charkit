// Colours: six-digit hex in, linear RGB out.
import { clamp, lerp } from './math.ts'

export type Hex = string
export type Rgb = [number, number, number]
// A hex string, or a colour that is already linear RGB.
export type Color = Hex | Rgb

const toLinear = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)

export function hexRgb(h: Hex): Rgb {
  return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as Rgb
}

export function rgbHex(c: Rgb): Hex {
  const parts = c.map((v) => Math.round(clamp(v) * 255).toString(16).padStart(2, '0'))
  return '#' + parts.join('')
}

export function lin(h: Color): Rgb {
  return Array.isArray(h) ? h : (hexRgb(h).map(toLinear) as Rgb)
}

function hsl([r, g, b]: Rgb): Rgb {
  const mx = Math.max(r, g, b)
  const mn = Math.min(r, g, b)
  const l = (mx + mn) / 2
  const d = mx - mn
  if (!d) return [0, 0, l]
  const s = d / (1 - Math.abs(2 * l - 1))
  const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [(h * 60 + 360) % 360, s, l]
}

function unhsl([h, s, l]: Rgb): Rgb {
  const c = (1 - Math.abs(2 * l - 1)) * s
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m = l - c / 2
  let rgb: Rgb
  if (h < 60) rgb = [c, x, 0]
  else if (h < 120) rgb = [x, c, 0]
  else if (h < 180) rgb = [0, c, x]
  else if (h < 240) rgb = [0, x, c]
  else if (h < 300) rgb = [x, 0, c]
  else rgb = [c, 0, x]
  return [rgb[0] + m, rgb[1] + m, rgb[2] + m]
}

// Lighter (dl > 0) or darker (dl < 0). A darker tone drifts cool and a lighter one
// warm, the way painted shadow does.
export function tone(hex: Hex, dl: number, ds = 0): Hex {
  const [h, s, l] = hsl(hexRgb(hex))
  const dh = dl < 0 ? (h > 60 && h < 250 ? 8 : -8) * Math.min(1, -dl * 6) : 0
  return rgbHex(unhsl([(h + dh + 360) % 360, clamp(s * (1 + ds) - dl * 0.25), clamp(l + dl)]))
}

export function mixHex(a: Hex, b: Hex, t: number): Hex {
  return rgbHex(hexRgb(a).map((v, i) => lerp(v, hexRgb(b)[i], t)) as Rgb)
}
