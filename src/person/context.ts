import type { Hex } from '../color.ts'
import type { HatConfig, PersonPalette } from '../config.ts'
import type { BodyProportions, BodyWeights } from './rig.ts'

export type PartPalette = PersonPalette & {
  accent: Hex
  // hair ties; falls back to accent
  band?: Hex
}

// Shared state of one person build. top() fills in coverY and hem for the parts after it.
export interface PartContext {
  H: number
  P: BodyProportions
  pal: PartPalette
  hat?: HatConfig | null
  W: BodyWeights
  // lowest point of the top's hem
  coverY?: number
  // the top's cross-section at the hem
  hem?: { ru: number; vp: number; vn: number }
}

// A colour reference: a palette key (accent, top, bottom, hair) or a hex value; accent if unset.
export function paletteColor(C: PartContext, ref: string | undefined): Hex {
  const named = ref !== undefined ? C.pal[ref as keyof PartPalette] : undefined
  return named ?? ref ?? C.pal.accent
}
