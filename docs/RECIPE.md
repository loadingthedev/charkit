# Charkit: make a low-poly 3D character from a config file

A character is one JSON file. One engine turns it into a rigged, animated `.glb` (2,300–4,300 triangles, 22 bones with Mixamo names minus the `mixamorig:` prefix, vertex colours, no textures). You never write geometry. If the options below can't describe what you need, stop and say so; don't edit the engine.

## Steps

1. Copy the closest example in `characters/` (`rosa.json` kid, `pip.json` kid in a coat, `bramble.json` furry creature) to `characters/<name>.json`. `name` is lower-case letters, digits and hyphens.
2. Edit it using the option tables below. Choose the palette by the colour rules.
3. Build: `bun run build characters/<name>.json`. It prints `checks passed` or `FAIL:` lines. A `FAIL` on the config names the option and the allowed values: fix the config and build again. A stretch `FAIL` says which clip, where on the body and which part to look at: change that part's option (a different top, bottom or hair style) and build again. If no option fixes it, report it. Never loosen a check. `warn:` lines don't fail the build; read them and decide.
4. Render the sheet: `bun run sheet out/<name>.glb out/<name>-sheet.jpg`. It needs Google Chrome installed. It shows T-pose, idle, run, sitting and crouch from the front, three-quarter, side, back and face.
5. Open the sheet and go through "Look at the sheet". Fix by changing the config, rebuild, render again. Two rounds is normal.
6. Report: the config path, the `.glb` path, the build line, and what you changed after looking.

Output goes to `out/`. Use `--out=<dir>` to change it and `--clips=idle,walk` (or `all`, `none`) to choose animations. Animations are read from the clips folder (`clips/`, or the folder in `CLIPS_DIR`); with no clips there the build prints a note and makes a character without animations. The default set is idle, walk, run, jog, sitting, sit-down, stand-up, talking, agree, head-shake, pick-up, jump-start, jump-in-air, phone-call, interact, pushing, crouch, dance. `bun run build --list-clips` prints every clip: the left column is the name for `--clips`, the right column is the clip's name inside the `.glb` (`sit-down` is `Sit down`). A misspelt clip name stops the build. Only the default set is guaranteed: other clips (sword swings, zombie moves) may stretch the mesh and only warn. The clip format is in the README.

## Person options

Required: `name`, `height`, and `palette` with `skin`, `hair`, `top`, `bottom`, `shoe`. Everything else has a default.

| Key | Values |
|---|---|
| `height` | metres, 0.8–2.1. Kid 1.1–1.35, teen 1.5–1.7, adult 1.6–1.9, chibi 0.9–1.1 |
| `proportions` | `kid` (default), `chibi` (big head, short legs), `teen`, `adult` |
| `palette` | `skin`, `hair`, `top`, `bottom`, `shoe`, and optional `sole` (shoe sole), `accent` (hat, backpack, stripe, hair ties; a soft teal if you leave it out), `sock`, `lace`, `button`, `lash`, `brow` (defaults to the hair colour; set it darker when hair is grey or blond). Six-digit hex only |
| `head.style` | `human` (default: jaw and chin, wedge nose, almond eyes, lips) or `toon` (round head, big round eyes, button nose) |
| `head.shape` | `oval` (default for human), `round` (fuller jaw), `square` (wide jaw) |
| `head.face.mouth` | `smile`, `flat`, `frown`, `grin`, `open` |
| `head.face.brows` | `soft`, `raised`, `angry`, `sad` |
| `head.width` | 0.9–1.1, narrower or wider head |
| `head.face` other | `eyes`: `full`/`dot` (toon heads only), `ears` true/false, `eyeSize` 0.7–1.3, `eyeColor` hex, `blush` true/false (on by default; turn it off for older, tired or stern characters), `nose` 0.6–1.4 (human nose size), `lip` hex |
| `hair.style` | `short`, `side`, `bob`, `long`, `pigtails`, `ponytail`, `bun`, `spiky`, `balding`, `none` |
| `hair` other | `fringe`: `soft`, `choppy`, `straight`; `volume` 0.8–1.4; `seed` any number (changes the fringe cut) |
| `hat` | `{ "type": "beanie" }` or `{ "type": "cap" }`, optional `color` (hex, or `accent`/`top`/`bottom`/`hair`), `pompom` true/false (beanie only). `type` is required. Leave `hat` out for none. Under a hat the hair only shows where it falls below the hat line |
| `top.type` | `hoodie`, `tee`, `jumper`, `coat` (long, hides the thighs) |
| `top` other | `sleeves`: `short` on a hoodie, jumper or coat (a tee is always short); `stripe`, `buttons`, `hood`, `pocket` true/false; `fit` 0.9–1.15. A hoodie has a hood and pocket unless you turn them off; a coat always has buttons |
| `bottom.type` | `trousers`, `shorts`, `skirt`. A skirt can't go under a `coat` |
| `bottom` other | `turnup` true/false (trouser cuff), `length` 0.1–0.22 (skirt length) |
| `shoes.type` | `sneaker`, `boot` |
| `hands` | `glove` hex (mittens/gloves colour), `size` 0.85–1.2 |
| `extras` | list; only `{ "type": "backpack", "color": ... }` exists |

## Creature options (`"kind": "creature"`)

A round furry biped: gumdrop body, no neck, big eyes, short legs. Required: `name`, `height` (top of the head; horns add to it), `palette.fur`.

| Key | Values |
|---|---|
| `height` | 0.6–3 m |
| `palette.fur` | three hex colours close together (see colour rules) |
| `palette` other | `furLow` (three, for the lower body), `drift` (one more hue that shows in soft patches, e.g. a bluer green), `under` (the body under the fur, darker), `skin` (face, hands, feet), `horn`, `iris`, `belly` (hex or null), `teeth`, `nose`, `mouth`, `rim` |
| `body` | `belly` 0.85–1.25, `furLength` 0.6–1.25 (1.0 is shaggy), `furWidth` 0.7–1.3 |
| `face` | `mouth`: `grin` (wide open smile) or `flat` (closed line, still slightly smiling); `teeth` 0–4 (whole number) with either; `eyeSize` 0.7–1.3. Creatures have no brows |
| `horns` | `curved` (default), `stub`, `none` |
| `ears`, `tail` | true/false. Omitted means none. Horns add about 5–16% to the height |

## Colour rules

These decide whether it looks designed or like a toy.

- Muted, not neon. Saturation under about 0.75; the build warns above 0.78. Start from the example palettes and shift hue.
- One warm or bright piece (usually the top), one dark neutral (usually the bottom), shoes in grey or brown. `accent` is a second colour used for the hat, backpack and stripe: pick it across the colour wheel from the top.
- Skin and hair must separate clearly in brightness. Dark skin with black hair needs a lighter hat or lighter hair tone, or the head reads as one blob.
- Never pure black or pure white: darkest about `#1f1b1a`, lightest about `#efe9df`.
- Fur: the three `fur` colours differ by only 3–6% in brightness (same hue). `furLow` is the same three, one step darker. `under` is clearly darker than all of them. Wider spreads look like confetti.
- The engine makes the shading tones (hem bands, cuffs, soles) itself. Don't add them.

## Look at the sheet

Open the image and check each line. If one fails, change the config; don't describe it as fine.

1. Silhouette, T-pose front: you can tell who this is from the outline alone (hair or hat shape, garment length).
2. Face tile: both eyes, brows and mouth visible, not covered by fringe or hat. The expression matches the brief.
3. Head: hair covers the scalp with no skin gaps (except `balding`), and no hair pokes through a hat.
4. Run and crouch rows: no limb passing through a garment, no stretched spikes, no holes at shoulders, hips or knees.
5. Sitting row: hands rest near the knees, the top doesn't balloon.
6. Colours: three or four main colours, none shouting; the character still reads when you squint.
7. Back view: backpack straps and hair look attached, nothing floating.

For a creature, read 3 as "fur covers the body with no bare patches" and skip the garment and brow parts. Bare feet and hands showing below the fur are intended.

## Known limits

- The build prints `worst stretch N x`. Act only on `FAIL` and `warn` lines, not on that number.
- Clips were made for a standard body, so the build lifts the hips on frames where a foot or belly would sink under the floor. A creature therefore sits on the floor, not on a chair.
- No age detail (wrinkles, grey streaks, eye bags). Suggest age with `balding`, grey `hair`, a darker `brow`, `blush: false`, and `sad` or `soft` brows.
- Faces are fixed: no blinking, no mouth movement. Pick the expression in the config; build a second file for a second expression.
- Fingers don't move.
- One body type per kind. No quadrupeds, wings, capes, dresses, long robes, beards or glasses yet.
- A `coat` over a wide run or crouch can let a knee show through the front. Use `jumper` or `hoodie` for characters who run a lot.
- Close-ups of the face hold up to about a third of the frame height, not more.

## Use in three.js

```js
const gltf = await new GLTFLoader().loadAsync('rosa.glb')
scene.add(gltf.scene)
const mixer = new THREE.AnimationMixer(gltf.scene)
mixer.clipAction(THREE.AnimationClip.findByName(gltf.animations, 'Walk')).play()
```

Clips play in place except the hips' bob; move the character yourself. The floor is y = 0 and the character faces +Z. Play clips by the name inside the file (`Walk`, `Sit down`), as `--list-clips` shows. Materials are vertex-coloured standard materials; for a toon or paper look, replace them after loading (keep `vertexColors: true`).
