# charkit

charkit turns one JSON file into a rigged, animated low-poly character as a binary glTF (`.glb`). You describe the character with options (proportions, palette, head, hair, hat, top, bottom, shoes, hands, extras) and the engine writes the geometry.

Each file has:

- 2,300 to 4,300 triangles, vertex colours, no textures
- a 22-bone skeleton with Mixamo bone names, without the `mixamorig:` prefix
- up to four bone weights per vertex
- any animation clips you supply, fitted to the character's size

It handles two kinds of character: people (kid, chibi, teen and adult proportions) and a round furry creature. A validator checks each config before the build, scripted checks run on every build, and a pose sheet lets you look at the result.

It runs on [Bun](https://bun.sh) and is written in TypeScript. It has no build step.

## Quick start

```sh
bun install
bun run build characters/rosa.json
bun run sheet out/rosa.glb out/rosa-sheet.jpg
```

The build writes `out/rosa.glb` and prints one line, then `checks passed` or `FAIL:` lines:

```
rosa: 3118 tris, 1.23 m, 0 clips, worst stretch 1.0x -> out/rosa.glb
  checks passed
```

With no clips installed it first prints a note and builds without animations (see [Animation clips](#animation-clips)).

The sheet needs Google Chrome installed. It loads the `.glb` in three.js in headless Chrome and writes a JPEG grid: one row per pose (T-pose, idle, run, sitting, crouch) and five views per row (front, three-quarter, side, back, face).

### Commands

| Command | What it does |
|---|---|
| `bun run build <config.json> [--clips=idle,walk \| all \| none] [--out=dir]` | Validate, build, check, write `<out>/<name>.glb`. Default output folder is `out`. Exits 1 if the config is rejected or a check fails |
| `bun run build --list-clips` | List the clips in the clips folder: the file name for `--clips`, then the clip's name inside the `.glb` |
| `bun run sheet <file.glb> <out.jpg> [--poses=T,Idle:0.5,Run:0.3] [--tile=600]` | Render a pose sheet. Each pose is a clip name inside the file and a time in seconds; `T` first shows the rest pose |
| `bun test` | Run the tests. They need no clips |
| `bun run typecheck` | `tsc --noEmit` |

## Configs

A character is one JSON file. The 13 files in `characters/` are worked examples. Start from the closest one.

```json
{
  "name": "rosa",
  "height": 1.22,
  "proportions": "kid",
  "palette": { "skin": "#efc4a6", "hair": "#3b3533", "top": "#e9b06a", "bottom": "#43505f", "shoe": "#8f8a82", "sole": "#e6dfd2", "accent": "#6f9c93" },
  "head": { "shape": "round", "face": { "mouth": "smile", "brows": "soft" } },
  "hair": { "style": "pigtails", "fringe": "choppy" },
  "top": { "type": "hoodie" },
  "bottom": { "type": "trousers" },
  "shoes": { "type": "sneaker" },
  "extras": [{ "type": "backpack" }]
}
```

People need `name`, `height`, and a `palette` with `skin`, `hair`, `top`, `bottom` and `shoe`. Creatures (`"kind": "creature"`) need `name`, `height` and `palette.fur` (three colours). Everything else has a default. Colours are six-digit hex.

[docs/RECIPE.md](docs/RECIPE.md) is the full guide. It has every option and its allowed values, the colour rules, a checklist for reading the sheet, and the known limits. It is written so that someone, or a model, can make a new character by following it step by step. The TypeScript types for configs are in `src/config.ts`. The validator is in `src/schema.ts`.

## Checks

Every build runs two sets of checks.

1. **Config validation.** Catches unknown options (with the list of allowed ones), values outside their range or set, missing required keys, a hat without a `type`, and combinations that can't work, such as a coat over a skirt. Each problem is printed as a `FAIL:` line that names the option.
2. **Checks on the built character.** These run on the mesh and its clips:
   - triangle budget (6,000)
   - every vertex and colour is a finite number, and every vertex has bone weights
   - only known bones are used
   - feet touch the floor at rest
   - every bone moves some vertex
   - edge stretch, measured in each clip on about ten sampled frames
   - the body stays above the floor in every clip
   - the height suits the chosen proportions
   - palette saturation

An edge that stretches past 2.6 times its rest length is reported with the clip, the height on the body, the two bones and the part to look at. In the default clips this is a `FAIL` when more than five edges stretch or one passes 3.5 times. Anything smaller is a `warn:`, and so is any stretch in a clip outside the default set.

`warn:` lines do not fail the build. The `worst stretch` figure in the build line is information only.

Before the checks, the build does two things. It keeps the four strongest bone weights for each vertex. It also lifts the hips on any clip frame where a foot or the belly would sink under the floor, because the clips were made for a standard body.

## Animation clips

Animation clips are not part of this repository. Put your own in `clips/` (git-ignored), or point `CLIPS_DIR` at a folder:

```sh
CLIPS_DIR=/path/to/clips bun run build characters/rosa.json
```

If the folder is missing or holds no clips, the build prints `note: no clips in <dir> (set CLIPS_DIR); building without animations` and writes a character with no animations. `--clips=none` skips them without the note.

Each clip is one file named `anim-<file-name>.json`. `<file-name>` is what you pass to `--clips`:

```json
{
  "name": "Walk",
  "times": [0, 0.0333, 0.0667],
  "tracks": {
    "Hips": [0, 0, 0, 1, 0, 0.01, 0, 0.99995, 0, 0.02, 0, 0.9998],
    "LeftUpLeg": [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1]
  },
  "hips": [0, 0, 0, 0, 0.004, 0.01, 0, 0.008, 0.02]
}
```

- `name` is the clip's name inside the `.glb`.
- `times` holds the frame times in seconds.
- `tracks` maps a bone name to a flat array of `x, y, z, w` quaternions, one per frame. A bone with no track keeps its rest rotation.
- `hips` is a flat array of `x, y, z` hip offsets in metres, one per frame. It is optional.

The rotations are local to a T-pose rest in which every bone's rest rotation is the identity. The hip offsets are written for a hip height of 0.95 m. The build scales them to the character's hip height.

The bone names are the 22 in `src/skeleton.ts`:

- `Hips`, `Spine`, `Spine1`, `Spine2`, `Neck`, `Head`
- `LeftShoulder`, `LeftArm`, `LeftForeArm`, `LeftHand`, and the same four bones on the right
- `LeftUpLeg`, `LeftLeg`, `LeftFoot`, `LeftToeBase`, and the same four bones on the right

The default selection is idle, walk, run, jog, sitting, sit-down, stand-up, talking, agree, head-shake, pick-up, jump-start, jump-in-air, phone-call, interact, pushing, crouch and dance, under those file names. If one of them is missing, the default build stops and lists the clips it found. In that case, pass `--clips=` with the clips you have.

The kit was developed against motions from Quaternius' Universal Animation Library (CC0), retargeted to this format. Any motions that follow the format above will work.

## Known limits

- One body type per kind. There are no quadrupeds, wings, capes, dresses, long robes, beards or glasses yet.
- No age detail (wrinkles, grey streaks, eye bags). Suggest age with `balding`, grey `hair`, a darker `brow`, `blush: false`, and `sad` or `soft` brows.
- Faces are fixed: no blinking and no mouth movement. For a second expression, build a second file.
- Fingers don't move.
- The build lifts the hips where a clip would sink the body into the floor, so a creature sits on the floor, not on a chair.
- In a wide run or crouch, a knee can show through the front of a `coat`. Use `jumper` or `hoodie` for characters who run a lot.
- Face close-ups hold up to about a third of the frame height, not more.
- Only the default clips are guaranteed. Other clips may stretch the mesh, and that only warns.

## Use in three.js

```js
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

const gltf = await new GLTFLoader().loadAsync('rosa.glb')
scene.add(gltf.scene)
const mixer = new THREE.AnimationMixer(gltf.scene)
mixer.clipAction(THREE.AnimationClip.findByName(gltf.animations, 'Walk')).play()
// each frame: mixer.update(delta)
```

Clips play in place: only the hips bob, so move the character yourself. The floor is y = 0 and the character faces +Z. Play a clip by its name inside the file (`Walk`, `Sit down`), as `--list-clips` shows.

There are two materials, `body` and `cards` (double-sided, for fur and thin parts). Both are vertex-coloured standard materials. For a toon or paper look, replace them after loading and keep `vertexColors: true`.

## Use as a library

```ts
import { buildGLB, loadClips, validate } from './src/index.ts'

const errors = validate(config)
if (errors.length) throw new Error(errors.join('\n'))
const { glb, report } = buildGLB(config, loadClips('idle,walk', './clips'))
await Bun.write('out/rosa.glb', glb)
```

`buildCharacter(config)` returns the mesh and skeleton without writing a file.

## Determinism

The same config and clips always produce the same bytes. The tests check every example against stored SHA-256 hashes.

Sine, cosine and 3D vector length are computed in TypeScript (`src/fdlibm.ts`, `src/math.ts`), not with the JavaScript engine's `Math` functions, because those results differ between engines. Powers still use the engine's `**`.

The stored hashes were made on an arm64 Mac. A machine with different floating-point behaviour could produce a different last bit somewhere, and the hash tests would then fail even though the character looks the same.

## Licence

MIT. See [LICENSE](LICENSE).

`src/fdlibm.ts` is a port of the sine and cosine routines in Sun Microsystems' fdlibm. It keeps Sun's permission notice.
