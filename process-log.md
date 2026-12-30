# Process log

How Human Lab was built: what changed, how the parts work and how they were checked.
What it is and how to use it is in the [README](README.md). New entries go to the top of "What changed", as described in
[CONTRIBUTING.md](CONTRIBUTING.md).

## What changed

The room, its activities and how they were checked are described in [docs/ROOM.md](docs/ROOM.md).

## Status

A full body for women and men, a wardrobe, movement, twelve actions, six moods, and a live editor with JSON recipes.
Not built: push reactions and ragdoll.

## What it builds on, and what it adds

What Human Lab builds on, and what it adds. In short: MHR is the anatomy, and Human Lab turns it into a dressed, moving
person you can design in the browser.

**From [MHR](https://github.com/facebookresearch/MHR) (Meta)**

- The body mesh, at several levels of detail
- The skeleton: 127 joints, joint limits, and the weights that attach the skin to the bones
- 45 identity shapes for body, head and hands
- 72 facial expression shapes
- Pose correctives that keep elbows, shoulders and knees from collapsing when they bend

**Added by Human Lab**

| Area | What was built |
| --- | --- |
| Browser runtime | MHR's maths rewritten in JavaScript, within 0.011 cm of the original on 20 random poses, with compressed data |
| Looks | Skin, eyes, teeth, hair, brows, lashes, lighting |
| Body | Skin for torso, legs and feet joined to MHR's head and arms without a gap, sculpted toes, male/female switch |
| Clothes | Simulated: T-shirt, loose tank, sweater, dress, jeans, chinos, two shorts, skirt, trainers. Close-fitting, drawn on the skin: sports top, tank, base layer, swimsuit, briefs, trunks, cycling shorts, leggings, socks |
| Movement | Walking and running, feet that stay planted, hand reach, gaze, breathing, actions and moods |
| Character creation | Sliders in real measurements, recipes of about 1 KB per person, the editor and the game API |

**Other outside pieces:** the movements are adapted from CMU motion capture recordings, and three.js draws the scene.

Concept and direction: Andres Villa Torres. Code: Claude Opus 5.6. Licences and full credits are in the [README](README.md#references).

## Layout

| Folder | What it holds |
| --- | --- |
| `site/` | The page: `index.html`, plain ES modules in `js/`, generated data in `data/` |
| `pipeline/` | Python and C that turn the MHR and motion-capture files into `site/data/` |
| `tools/` | Local server and headless-Chrome screenshot scripts used for checking |
| `licenses/` | Licences of the material this builds on |

## Pipeline

The scripts expect the MHR v1 assets unpacked in `/home/claude/dl/ex/{common,lod0,lod1}`, and import each other from
`pipeline/`. Order: `build_a`, `build_head`, `build_bodytest`, `test_ref` + `test_js.mjs` (JavaScript must match Meta's
PyTorch model within 0.1 cm on 20 random poses), `bake_head`, `export_head`, `bake_eye`, `bake_tiles`, `poses`, `shoe`,
`cut`, `drape`, `export_cloth`, `bake_arm`, `measures` (editor sliders), `wavepose`, then the rest of the body
`build_body`, `build_feet`, `ao_bare`, `bake_body` and the newer clothes `cut2`, `drape2`, `export2` (piece names as
arguments), then for movement `clips`,
`export_motion` and `test_motion.mjs` (foot drift and floor contact).
`squeeze` compresses the `.bin` files last; the page unpacks them. Needs numpy, scipy, torch, numba, opencv, trimesh, embreex and gcc.

## Checked

Speed: 65 to 66 fps on WebGPU in Andres' browser (standing, clay view, night light). The checks below ran on a two-core machine
without a GPU.

| Check | Result |
| --- | --- |
| JavaScript body against Meta's model, 20 random poses | at most 0.011 cm apart |
| Drift of a planted foot: idle, walk, run, turn, stop, step | at most 0.80 cm |
| Lowest point of the shoe soles, same movements plus five actions | at most 0.28 cm below the floor |
| Recipe saved and loaded again, 6 random people | identical |
| Male to female and back, 20 random people | identical |
| Barefoot: drift / lowest point of the sole | at most 0.80 cm / 0.05 cm below the floor |
