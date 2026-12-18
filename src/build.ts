// From a validated config to a mesh and skeleton, and on to a checked .glb.
import { check, groundClips, limitWeights, type CheckReport } from './check.ts'
import type { Clip } from './clips.ts'
import type { CharacterConfig } from './config.ts'
import { buildCreature } from './creature.ts'
import { writeGLB } from './glb.ts'
import { Mesh } from './mesh.ts'
import { finish } from './normals.ts'
import { buildPerson } from './person/index.ts'
import type { BodySkeleton } from './person/rig.ts'

export interface Character {
  M: Mesh
  S: BodySkeleton
}

// Geometry and skeleton only; the config must already have passed `validate`.
export function buildCharacter(cfg: CharacterConfig): Character {
  const M = new Mesh()
  if (cfg.kind === 'creature') return { M, S: buildCreature(M, cfg) }
  return { M, S: buildPerson(M, cfg) }
}

export interface BuildResult {
  glb: Uint8Array
  report: CheckReport
  // the clips as written, hips lifted where the body would sink into the floor
  clips: Clip[]
}

// The whole build: geometry, four bones per vertex, clips fitted to the floor, checks, file.
export function buildGLB(cfg: CharacterConfig, clips: Clip[] = []): BuildResult {
  const { M, S } = buildCharacter(cfg)
  limitWeights(M)
  const grounded = groundClips(M, S, clips, cfg.height)
  const report = check({ cfg, M, S, clips: grounded })
  const glb = writeGLB({ name: cfg.name, verts: finish(M), joints: S.J, clips: grounded })
  return { glb, report, clips: grounded }
}
