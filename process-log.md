# Process log

How Human Lab was built: what changed, how the parts work and how they were checked.
What it is and how to use it is in the [README](README.md). New entries go to the top of "What changed", as described in
[CONTRIBUTING.md](CONTRIBUTING.md).

## What changed

> **This is the `airy-realism` branch.** It starts from the quiet white interface of `airy-ui` and changes what the person is made of:
> clothes are sewn from patterns and simulated, hair is thousands of strands on elastic guides, skin can be shaped by hand and made up.
> Everything, physics included, still runs in the browser from static files. Nothing is installed and nothing is sent anywhere.

![Portrait of a woman with long brown hair and light make-up, lit by a window](docs/media/real-portrait.jpg)

| ![Six heads: copper waves, a black bob from behind, long blond hair in the wind, a ponytail, coils, short curls](docs/media/real-hair.jpg) |
| :---: |
| ![Four people: silk blouse and gathered skirt walking, sweater and jeans running, linen dress in the wind, striped shirt tucked into wide trousers](docs/media/real-clothes.jpg) |

| Sculpt | Pattern sheet | Make-up |
| :---: | :---: | :---: |
| ![Face with small round handles beside the brush settings](docs/media/real-sculpt.jpg) | ![Pattern pieces of a blouse beside the person wearing it](docs/media/real-pattern.jpg) | ![Face with copper eyeshadow beside the make-up sliders](docs/media/real-makeup.jpg) |

What is new compared with `airy-ui`:

| | |
| --- | --- |
| **Clothes** | 16 pieces drafted from the person's own measurements, cut, sewn and draped in the browser in one to three seconds, then simulated live: stretch, bending, friction, self contact, layers, wind. Ten fabrics with their own weight and stiffness |
| **Cutting clothes** | Length, width, necklines, sleeves and rise as sliders; a sheet with the real pattern pieces whose corners and curves can be dragged; pull and pin the cloth on the body; a map of where it is tight |
| **Hair** | Ten styles as elastic rods with the stiffness of real hair, resting on head, shoulders and the clothes that are really there. New lighting, softer hairline, coils and waves |
| **Sculpt** | Brushes on face, body, hands and feet: move, add, take away, smooth, flatten, pinch, restore. Reach is measured along the skin, so fingers and lips stay apart. Named handles on the face and body |
| **Make-up** | Foundation, blush, contour, highlight, eyeshadow, liner with a wing, kohl, mascara, lipstick from matt to gloss, nail varnish, and six looks |
| **Gaze** | The person can follow the pointer with head and eyes, or with the eyes alone |
| **Picture** | Soft shadows from lamps with a real size, contact shade, film-like tones, clean edges, two new lights (window, golden hour) |

Older recipes still load. The branch is independent and not meant to be merged into `main` as it is.

## Pictures

| Night | Night | Night |
| :---: | :---: | :---: |
| <img src="docs/media/face-night-happy.jpg" width="270" alt="Happy face with a buzz cut, night light"> | <img src="docs/media/face-night-sad.jpg" width="270" alt="Sad face with curly hair, night light"> | <img src="docs/media/face-night-copper.jpg" width="270" alt="Face with copper hair, night light"> |
| **Studio** | **Daylight** | **Eye, studio** |
| <img src="docs/media/face-studio.jpg" width="270" alt="Smiling face, studio light"> | <img src="docs/media/face-daylight.jpg" width="270" alt="Smiling face, daylight"> | <img src="docs/media/eye.jpg" width="270" alt="Close-up of a green eye with lashes, brow and skin texture"> |

| | | | |
| :---: | :---: | :---: | :---: |
| <img src="docs/media/body-dress-walk.jpg" width="200" alt="Walking in a dress, night light"> | <img src="docs/media/body-run.jpg" width="200" alt="Running in a sports top and leggings, night light"> | <img src="docs/media/body-wave.jpg" width="200" alt="Waving in a striped T-shirt and skirt, daylight"> | <img src="docs/media/body-drink.jpg" width="200" alt="Drinking from a mug in a sweater and chinos, studio light"> |

Everything above is rendered by the code in this repository, in headless Chrome on WebGL 2.

## Status

A full body for women and men, a wardrobe, movement, nine actions, six moods, motion tracking from a camera or a video, and a live editor with JSON recipes.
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
| Hair | Eleven choices from shaved to long. Guides are elastic rods in WebAssembly; 16,000 to 34,000 drawn strands follow them |
| Body | Skin for torso, legs and feet joined to MHR's head and arms without a gap, sculpted toes, male/female switch |
| Clothes | Sewn from patterns and simulated: tops, dresses, trousers, shorts and skirts in ten fabrics. Close-fitting, drawn on the skin: sports top, tank, base layer, swimsuit, briefs, trunks, cycling shorts, leggings, socks |
| Shaping | Sculpting on one connected skin, make-up and nail varnish, hand-edited patterns |
| Motion tracking | Face, body and hands from a camera or a video file, fitted to MHR's joints and 72 expressions; recorded movements that play on any person |
| Movement | Walking and running, feet that stay planted, hand reach, gaze, breathing, actions and moods |
| Character creation | Sliders in real measurements, recipes of about 1 KB per person, the editor and the game API |

**Other outside pieces:** the movements are adapted from CMU motion capture recordings, Google's MediaPipe finds the points
on a person in a camera or video picture, and three.js draws the scene.

Concept and direction: Andres Villa Torres. Code: Claude Opus 5.6. Licences and full credits are in the [README](README.md#references).

## Layout

| Folder | What it holds |
| --- | --- |
| `site/` | The page: `index.html`, plain ES modules in `js/`, generated data in `data/` |
| `site/js/cloth/` | Measuring, pattern drafting, sewing, the cloth engine and its worker, fabrics and how they look |
| `site/js/hair/` | Combing, the hair engine, and drawing strands |
| `site/js/ui/` | The Sculpt, Makeup and Clothes tabs |
| `pipeline/` | Python and C that turn the MHR and motion-capture files into `site/data/`; `pipeline/physics/` is the C behind `physics.bin` |
| `tools/` | Local server and headless-Chrome screenshot scripts used for checking |
| `docs/media/` | Pictures and clips in the README and in this log |
| `licenses/` | Licences of the material this builds on |

## Clothes and hair

Both live in one Web Worker (`site/js/cloth/worker.js`) and one WebAssembly file of 66 KB, so the page keeps drawing while they compute. The page
sends the posed skin, gets back cloth and hair guides, and the graphics card carries both along with the skeleton until the next answer arrives.

| Step | Where |
| --- | --- |
| Tape measure on the person in a neutral pose | `cloth/measure.js` |
| Pattern pieces from those measurements, plus the sliders and hand edits | `cloth/tailor.js` |
| Triangles, seams, thread directions | `cloth/mesh.js` |
| Cloth: small-step XPBD, threads along warp, weft and bias, isometric bending, contact planes from the moving skin, Coulomb friction, layers | `pipeline/physics/cloth.c` |
| Hair: discrete elastic rods reduced to positions, stiffness of real hair (about 92,000 cm⁴/s²), the head as a distance field, friction and volume through a grid | `pipeline/physics/hair.c` |
| Combing: guides grown along a style, left to hang, strands laid between them in locks | `hair/groom.js` |
| How it looks: weave, seams, creases where the cloth is pushed together; three light paths through each hair and baked openness | `cloth/material.js`, `hair/strands.js`, `gfx.js` |

Why clothes stay on:

- Every piece starts around the body at its real size. Cloth goes around an oval in equal lengths, and a wide skirt starts in even flutes. For a
  quarter of a second it is stiff and slow, until its threads have found their length. Then it falls.
- Arms hang beside the body. How far they are held out is measured on each person and outfit (`restArms` in `human.js`).
- A sleeve and the chest beside it each keep to their half of the gap between arm and body.
- Where cloth has been pushed through itself, its own repulsion pauses there until it has come loose.
- If a limb moves more than a hand's breadth in one frame, the poses in between are worked through. After a bigger leap, as when a recording is
  scrubbed, the person is dressed again.

`pipeline/physics/build.sh` rebuilds the WebAssembly with clang. Nobody needs it to use the page.

Limits: cloth is about 3,500 points per piece, so folds narrower than 4 cm are drawn, not simulated. Hair does not push cloth. Hands press on
clothes but cannot grip them. Very fast moves can still push cloth into an armpit for a few frames.

## Motion tracking

Everything is in `site/js/track/` and `site/data/track/`, and is only fetched when the Animate tab is used.

| File | What it does |
| --- | --- |
| `look.js`, `worker.js` | Runs MediaPipe in two workers side by side: face (478 points, 52 values) and body with hands (33 points, 21 per hand). On the processor, not the graphics card, where they would wait for the 3D scene 18 times per picture |
| `retarget.js` | Fits MHR's joints to the seen directions, within the joint limits. Body proportions of the filmed person do not matter |
| `face.js` | 52 face values to MHR's 72 expressions, gaze and head direction. Sides and leaks between values were measured with `tools/facecal.mjs` |
| `driver.js` | Blends the result into the living character. Parts that are out of view keep their own life; planted feet stay planted |
| `movement.js` | The movement file: JSON, version 1, 30 frames per second, about 11 KB per second |

Browsers only give a page the camera on `localhost` or over HTTPS. Limits: one person, one camera. Depth is estimated, so an arm hidden behind the body is a guess. Meta's SAM 3D Body gives MHR
poses directly and would be the next step for quality, but it needs a graphics server.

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

Speed: the version this branch started from ran at 65 to 66 fps on WebGPU in Andres' browser (standing, clay view, night light). This branch has
not been timed on a graphics card yet. The checks below ran on a two-core machine without a GPU.

| Check | Result |
| --- | --- |
| JavaScript body against Meta's model, 20 random poses | at most 0.011 cm apart |
| Drift of a planted foot: idle, walk, run, turn, stop, step | at most 0.80 cm |
| Lowest point of the shoe soles, same movements plus five actions | at most 0.28 cm below the floor |
| Recipe saved and loaded again, 6 random people | identical |
| Male to female and back, 20 random people | identical |
| Time to read one 640 px picture, two-core machine without a GPU | face 21 ms, body and hands 100 ms (was 622 ms for both on the graphics path) |
| Tracking maths alone, points made from known poses | 0.1 to 3 degrees per bone |
| Tracking a 7 s film of our own character (wave, walk, turn, jump), mean error | torso 5, legs 8 to 10, upper arms 10, forearms 16, hands 20 degrees |
| Planted feet while that movement plays, on two body sizes | at most 0.49 cm drift, 0.05 cm below the floor |
| Barefoot: drift / lowest point of the sole | at most 0.80 cm / 0.05 cm below the floor |
| Clothes on six outfits: stand, walk, run, stop, wave (`tools/physics.mjs`) | solver never failed; necklines moved at most 3.0 cm; at the worst moment 0.2 to 1.9 % of the points lay more than 0.35 cm under the skin, the deepest 1.9 cm |
| Forty random people, dressed and standing (`tools/fit.mjs`) | every neckline, sleeve and hem goes around the right limb; necklines at most 0.3 cm to one side; sleeves end 0.8 to 3.6 cm past the wrist joint; no arm more than 0.5 cm inside the body. Seven people had a piece that crossed itself in a few places when it was sewn |
| Arms thrown from one pose to another within a single frame, 16 times | no sleeve came off |
| Straps and collars at 60, 30 and 20 frames per second | hold in all seven cases tried |
| Worker time per frame for two pieces and hair, two-core machine | median 10 to 18 ms, 95 % under 43 ms, of which hair 1.4 to 3.3 ms |
| Page time per frame without drawing, same machine | median 8 to 12 ms |
| Sewing an outfit / combing a style, same machine | 1.2 to 2.7 s / 0.5 to 1.1 s |

## Running the checks

There is no test runner and no CI; the checks are scripts.

**Movement**, needs only Node. Prints foot drift and floor contact for each phase, on flat ground and with a step. It does not
fail by itself, so compare the numbers with the table above:

```sh
cd pipeline && node test_motion.mjs
```

**Body against Meta's model**, `pipeline/test_js.mjs`. Exits with an error above 0.1 cm. It reads `pipeline/test/body.bin` and `ref.f32`, which are not in
the repository: `build_bodytest.py` and `test_ref.py` make them from the MHR assets (see Pipeline).

**The page**, in headless Chrome. Start the server on port 8123, then from the repository root:

```sh
npm install --no-save --no-package-lock playwright-core three@0.187.0
node tools/app.mjs page.jpg 1100 760     # loads the page, prints console errors, saves a picture
node tools/ui.mjs out.jpg 1280 760 "ed.show('Sculpt');await tick(60)"   # any tab, any click, as a picture
node tools/clothes.mjs                   # clothes that go together and what the editor offers
node tools/physics.mjs                   # cloth and hair on moving bodies, with numbers
node tools/fit.mjs 40                    # dresses 40 random people and checks the fit
```

These scripts contain the paths of the machine they were written on. Change `executablePath` to your Chrome and
`/home/claude/tools/node_modules/three/` to your copy of three.js first. `clothes.mjs` saves its pictures in `/tmp`.
`shot.mjs` takes pictures of `site/dev.html`, and needs that three.js path changed in `serve.mjs` as well, plus Python with OpenCV.

Leave `check.mjs`, `up.sh` and `sync.sh` alone: they belong to the original machine. `check.mjs` needs a file that is not in the
repository, and `sync.sh` deletes a `site/` folder before copying over it.
