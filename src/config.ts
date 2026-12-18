// The config file a character is built from. `validate` in schema.ts checks a parsed
// JSON value against exactly these shapes; see docs/RECIPE.md for what each option does.
import type { Hex } from './color.ts'

export type Proportions = 'kid' | 'chibi' | 'teen' | 'adult'

export interface FaceConfig {
  mouth?: 'smile' | 'flat' | 'frown' | 'grin' | 'open'
  brows?: 'soft' | 'raised' | 'angry' | 'sad'
  // toon heads only
  eyes?: 'full' | 'dot'
  // 0.7 - 1.3
  eyeSize?: number
  eyeColor?: Hex
  blush?: boolean
  ears?: boolean
  lip?: Hex
  // human nose size, 0.6 - 1.4
  nose?: number
}

export interface HeadConfig {
  style?: 'human' | 'toon'
  shape?: 'round' | 'oval' | 'square'
  // 0.9 - 1.1
  width?: number
  face?: FaceConfig
}

export type HairStyle = 'short' | 'side' | 'bob' | 'long' | 'pigtails' | 'ponytail' | 'bun' | 'spiky' | 'balding' | 'none'

export interface HairConfig {
  style?: HairStyle
  fringe?: 'soft' | 'choppy' | 'straight'
  // 0.8 - 1.4
  volume?: number
  // 0 - 999, changes the fringe cut
  seed?: number
}

// A hex colour, or the name of a palette colour.
export type ColorRef = Hex | 'accent' | 'top' | 'bottom' | 'hair'

export interface HatConfig {
  type: 'beanie' | 'cap'
  color?: ColorRef
  // beanie only
  pompom?: boolean
}

export interface TopConfig {
  type?: 'hoodie' | 'tee' | 'jumper' | 'coat'
  sleeves?: 'long' | 'short'
  stripe?: boolean
  buttons?: boolean
  hood?: boolean
  pocket?: boolean
  // 0.9 - 1.15
  fit?: number
}

export interface BottomConfig {
  type?: 'trousers' | 'shorts' | 'skirt'
  turnup?: boolean
  // skirt length, 0.1 - 0.22
  length?: number
}

export interface ShoesConfig {
  type?: 'sneaker' | 'boot'
}

export interface HandsConfig {
  glove?: Hex
  // 0.85 - 1.2
  size?: number
}

export interface BackpackConfig {
  type: 'backpack'
  color?: ColorRef
}

export interface PersonPalette {
  skin: Hex
  hair: Hex
  top: Hex
  bottom: Hex
  shoe: Hex
  sole?: Hex
  accent?: Hex
  sock?: Hex
  lace?: Hex
  button?: Hex
  lash?: Hex
  brow?: Hex
}

export interface PersonConfig {
  // lower-case letters, digits and hyphens
  name: string
  kind?: 'person'
  // metres, 0.8 - 2.1
  height: number
  proportions?: Proportions
  palette: PersonPalette
  head?: HeadConfig
  hair?: HairConfig
  hat?: HatConfig | null
  top?: TopConfig
  bottom?: BottomConfig
  shoes?: ShoesConfig
  hands?: HandsConfig
  extras?: BackpackConfig[]
}

export type FurColors = [Hex, Hex, Hex]

export interface CreaturePalette {
  fur: FurColors
  furLow?: FurColors
  drift?: Hex
  under?: Hex
  skin?: Hex
  horn?: Hex
  iris?: Hex
  belly?: Hex | null
  teeth?: Hex
  nose?: Hex
  mouth?: Hex
  rim?: Hex
}

export interface CreatureConfig {
  name: string
  kind: 'creature'
  // top of the head, metres, 0.6 - 3
  height: number
  palette: CreaturePalette
  body?: {
    // 0.85 - 1.25
    belly?: number
    // 0.6 - 1.25
    furLength?: number
    // 0.7 - 1.3
    furWidth?: number
  }
  face?: {
    mouth?: 'grin' | 'flat'
    // whole number, 0 - 4
    teeth?: number
    // 0.7 - 1.3
    eyeSize?: number
  }
  horns?: 'curved' | 'stub' | 'none'
  ears?: boolean
  tail?: boolean
}

export type CharacterConfig = PersonConfig | CreatureConfig
