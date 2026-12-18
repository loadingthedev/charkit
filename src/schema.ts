// Every option a config may use. The build refuses anything not listed here, with the
// allowed values in the error.
import type { CharacterConfig } from './config.ts'

type Check = ((v: unknown) => boolean) & { list?: readonly string[] }
type Spec = Check | readonly [Spec] | { readonly [key: string]: Spec }

const hex: Check = (v) => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v)
const num =
  (a: number, b: number): Check =>
  (v) =>
    typeof v === 'number' && v >= a && v <= b
const bool: Check = (v) => typeof v === 'boolean'
const one = (...list: string[]): Check => Object.assign((v: unknown) => list.includes(v as string), { list })
const colorRef: Check = (v) => hex(v) || ['accent', 'top', 'bottom', 'hair'].includes(v as string)

const face = {
  mouth: one('smile', 'flat', 'frown', 'grin', 'open'),
  brows: one('soft', 'raised', 'angry', 'sad'),
  eyes: one('full', 'dot'),
  eyeSize: num(0.7, 1.3),
  eyeColor: hex,
  blush: bool,
  ears: bool,
  lip: hex,
  nose: num(0.6, 1.4),
}

export const PERSON = {
  name: (v: unknown) => typeof v === 'string' && /^[a-z0-9-]+$/.test(v),
  kind: one('person'),
  height: num(0.8, 2.1),
  proportions: one('kid', 'chibi', 'teen', 'adult'),
  palette: {
    skin: hex,
    hair: hex,
    top: hex,
    bottom: hex,
    shoe: hex,
    sole: hex,
    accent: hex,
    sock: hex,
    lace: hex,
    button: hex,
    lash: hex,
    brow: hex,
  },
  head: { style: one('human', 'toon'), shape: one('round', 'oval', 'square'), width: num(0.9, 1.1), face },
  hair: {
    style: one('short', 'side', 'bob', 'long', 'pigtails', 'ponytail', 'bun', 'spiky', 'balding', 'none'),
    fringe: one('soft', 'choppy', 'straight'),
    volume: num(0.8, 1.4),
    seed: num(0, 999),
  },
  hat: { type: one('beanie', 'cap'), color: colorRef, pompom: bool },
  top: {
    type: one('hoodie', 'tee', 'jumper', 'coat'),
    sleeves: one('long', 'short'),
    stripe: bool,
    buttons: bool,
    hood: bool,
    pocket: bool,
    fit: num(0.9, 1.15),
  },
  bottom: { type: one('trousers', 'shorts', 'skirt'), turnup: bool, length: num(0.1, 0.22) },
  shoes: { type: one('sneaker', 'boot') },
  hands: { glove: hex, size: num(0.85, 1.2) },
  extras: [{ type: one('backpack'), color: colorRef }],
} as const satisfies { [key: string]: Spec }

const fur3: Check = (v) => Array.isArray(v) && v.length === 3 && v.every(hex)

export const CREATURE = {
  name: PERSON.name,
  kind: one('creature'),
  height: num(0.6, 3),
  palette: {
    fur: fur3,
    furLow: fur3,
    drift: hex,
    under: hex,
    skin: hex,
    horn: hex,
    iris: hex,
    belly: (v: unknown) => v === null || hex(v),
    teeth: hex,
    nose: hex,
    mouth: hex,
    rim: hex,
  },
  body: { belly: num(0.85, 1.25), furLength: num(0.6, 1.25), furWidth: num(0.7, 1.3) },
  face: {
    mouth: one('grin', 'flat'),
    teeth: (v: unknown) => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 4,
    eyeSize: num(0.7, 1.3),
  },
  horns: one('curved', 'stub', 'none'),
  ears: bool,
  tail: bool,
} as const satisfies { [key: string]: Spec }

const REQUIRED: Record<string, string[]> = {
  person: ['name', 'height', 'palette.skin', 'palette.hair', 'palette.top', 'palette.bottom', 'palette.shoe'],
  creature: ['name', 'height', 'palette.fur'],
}

type Loose = Record<string, unknown>

// Returns the problems with a parsed config, one sentence each; empty means valid.
export function validate(input: unknown): string[] {
  const cfg = input as Loose
  const errs: string[] = []
  const kind = (cfg.kind ?? 'person') as string
  const S: Spec = kind === 'creature' ? CREATURE : PERSON

  const walk = (v: unknown, s: Spec, at: string): void => {
    if (typeof s === 'function') {
      if (v === null && at === 'hat') return
      if (!s(v)) errs.push(`${at}: ${JSON.stringify(v)} is not allowed` + (s.list ? `. Use one of: ${s.list.join(', ')}` : ''))
    } else if (Array.isArray(s)) {
      if (!Array.isArray(v)) errs.push(`${at} must be a list`)
      else v.forEach((x, i) => walk(x, s[0], `${at}[${i}]`))
    } else {
      if (v === null && at === 'hat') return
      if (typeof v !== 'object' || v === null || Array.isArray(v)) {
        errs.push(`${at} must be an object`)
        return
      }
      const spec = s as { readonly [key: string]: Spec }
      for (const k of Object.keys(v)) {
        const path = `${at ? at + '.' : ''}${k}`
        if (!(k in spec)) errs.push(`${path} is not an option. Options here: ${Object.keys(spec).join(', ')}`)
        else walk((v as Loose)[k], spec[k], path)
      }
    }
  }
  walk(cfg, S, '')

  const required = REQUIRED[kind]
  if (!required) return errs
  for (const r of required) {
    const value = r.split('.').reduce<unknown>((o, k) => (o as Loose | undefined)?.[k], cfg)
    if (value === undefined) errs.push(`${r} is missing`)
  }
  const hat = cfg.hat as Loose | null | undefined
  const top = cfg.top as Loose | undefined
  const bottom = cfg.bottom as Loose | undefined
  if (hat && !hat.type) errs.push('hat.type is missing. Use one of: beanie, cap (or leave "hat" out)')
  if (top?.type === 'coat' && bottom?.type === 'skirt') {
    errs.push(
      'top.type "coat" with bottom.type "skirt" is not supported: the two tear through each other. Use trousers or shorts under a coat, or a jumper over a skirt',
    )
  }
  if (hat?.pompom !== undefined && hat.type === 'cap') errs.push('hat.pompom only applies to a beanie')
  if (top?.sleeves === 'long' && top.type === 'tee') errs.push('a tee always has short sleeves: remove top.sleeves or use a jumper')
  return errs
}

export function isValidConfig(input: unknown): input is CharacterConfig {
  return validate(input).length === 0
}
