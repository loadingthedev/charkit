// A person: head, hair, hat, neck, top, bottom, shoes, hands and extras, in that order
// (later parts read what earlier ones left on the context).
import type { PersonConfig } from '../config.ts'
import type { Mesh } from '../mesh.ts'
import { backpack } from './backpack.ts'
import { bottom } from './bottom.ts'
import type { PartContext } from './context.ts'
import { hair } from './hair.ts'
import { hat } from './hat.ts'
import { head } from './head.ts'
import { hands } from './hands.ts'
import { PROPORTIONS, skeleton, weights, type BodySkeleton } from './rig.ts'
import { shoes } from './shoes.ts'
import { neck, top } from './top.ts'

export const DEFAULT_ACCENT = '#6f9c93'

const EXTRAS = { backpack }

export function buildPerson(M: Mesh, cfg: PersonConfig): BodySkeleton {
  const H = cfg.height
  const P = PROPORTIONS[cfg.proportions ?? 'kid']
  const S = skeleton(H, P)
  const C: PartContext = {
    H,
    P,
    pal: { accent: DEFAULT_ACCENT, ...cfg.palette },
    hat: cfg.hat,
    W: weights(H, S),
  }
  const T = head(M, C, S, cfg.head)
  hair(M, C, S, T, cfg.hair)
  if (cfg.hat) hat(M, C, S, T, cfg.hat)
  neck(M, C, S)
  const t = top(M, C, S, cfg.top)
  bottom(M, C, S, cfg.bottom)
  shoes(M, C, S, cfg.shoes)
  hands(M, C, S, cfg.hands)
  for (const e of cfg.extras ?? []) EXTRAS[e.type](M, C, S, t, e)
  return S
}

export { PROPORTIONS, skeleton, weights }
export type { BodyProportions, BodySkeleton, BodyWeights } from './rig.ts'
