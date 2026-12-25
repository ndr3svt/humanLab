# Human Lab

[![three.js 0.187.0](https://img.shields.io/badge/three.js-0.187.0-2f4a6d)](https://threejs.org)
![ES modules, no build step](https://img.shields.io/badge/ES_modules-no_build_step-2f4a6d)
![WebGPU, WebGL 2 fallback](https://img.shields.io/badge/WebGPU-WebGL_2_fallback-2f4a6d)
[![Licence: Apache 2.0](https://img.shields.io/badge/licence-Apache_2.0-2f4a6d)](LICENSE)

![Close-up of a face in the night light, blue from the left and orange from behind](docs/media/hero-night.jpg)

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

A realistic, complete human (face, hands, hair, clothes, shoes) that lives in a small 3D scene in the browser.
Built after a concept from Andres Villa Torres for Human Lab, towards parametric character creation for low-weight world
building for the web. Created using Claude Opus 5.6 for the [GameHunt Zurich](https://gamehunt.ch) community, December 2026.

Prototype for a game character. The body comes from Meta's open MHR model; everything else is code.

| | |
| :---: | :---: |
| <img src="docs/media/moods.gif" width="400" alt="Animation: one face moving through happy, afraid, angry, sad and back to neutral"> | <img src="docs/media/moves.gif" width="400" alt="Animation: walking, running, jumping and waving in the night light"> |
| Moods: happy, afraid, angry, sad, neutral | Walk, run, stop, jump, wave |

| Night | Night | Night |
| :---: | :---: | :---: |
| <img src="docs/media/face-night-happy.jpg" width="270" alt="Happy face with a buzz cut, night light"> | <img src="docs/media/face-night-sad.jpg" width="270" alt="Sad face with curly hair, night light"> | <img src="docs/media/face-night-copper.jpg" width="270" alt="Face with copper hair, night light"> |
| **Studio** | **Daylight** | **Eye, studio** |
| <img src="docs/media/face-studio.jpg" width="270" alt="Smiling face, studio light"> | <img src="docs/media/face-daylight.jpg" width="270" alt="Smiling face, daylight"> | <img src="docs/media/eye.jpg" width="270" alt="Close-up of a green eye with lashes, brow and skin texture"> |

| | | | |
| :---: | :---: | :---: | :---: |
| <img src="docs/media/body-dress-walk.jpg" width="200" alt="Walking in a dress, night light"> | <img src="docs/media/body-run.jpg" width="200" alt="Running in a sports top and leggings, night light"> | <img src="docs/media/body-wave.jpg" width="200" alt="Waving in a striped T-shirt and skirt, daylight"> | <img src="docs/media/body-drink.jpg" width="200" alt="Drinking from a mug in a sweater and chinos, studio light"> |

Everything above is rendered by the code in this repository, in headless Chrome on WebGL 2.

## Why

MHR is a research model: a PyTorch package that turns a list of numbers into a body. A game or a web page needs more than that:
skin, hair, clothes, a way to walk, and no Python. Human Lab ports the maths to plain JavaScript and adds the rest. The
result is a person who runs in a browser tab from static files, with no build step and no backend, and who is described by
1 to 2 KB of JSON (more if the skin was shaped by hand).

What you can use it for:

- **Games.** Steer a character with a direction and a speed, trigger actions, change the mood, point the gaze.
- **Simulations.** `lab.step(dt)` advances the person without drawing, at any fixed time step you choose.
- **Movement experiments.** Try gaits, actions and moods on different bodies, or register your own action.
- **Character design.** Build a person in the editor and keep the JSON.

**Status:** a full body for women and men, a wardrobe, movement, nine actions, six moods, motion tracking from a camera or a video, and a live editor with JSON recipes.
Not built: push reactions and ragdoll.

## Run it

`site/` is static: serve it with any web server and open `index.html` (three.js 0.187.0 comes from jsDelivr).

```sh
git clone https://github.com/ndr3svt/humanLab.git
cd humanLab
node tools/serve.mjs site 8123          # or: python3 -m http.server 8123 --directory site
```

Then open <http://localhost:8123/>. Beyond Node or Python there is nothing to install. Opening the file directly (`file://`) does not work,
because browsers do not load ES modules that way.

**Needs:** a current Chrome, Edge, Safari or Firefox with hardware acceleration, and a connection for three.js. WebGPU is used
where the browser has it, WebGL 2 otherwise; `?b=gl` forces WebGL 2.

![The editor: a portrait in the night light beside the face sliders](docs/media/editor.jpg)

The editor has thirteen tabs: Body, Face, Sculpt, Skin, Makeup, Eyes, Hair, Clothes, Expression, Pose, Actions, Animate, Light. WASD or the arrow keys
walk, Shift runs, Space jumps; drag to orbit, scroll to zoom. The recipe is at the bottom of the Light tab, with Copy and Load.

## Contribution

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

Concept and direction: Andres Villa Torres. Code: Claude Opus 5.6. Licences and full credits are below.

## Use it in a game

```js
import { HumanLab } from './js/api.js';
const lab = await HumanLab.create({ canvas, base: './data/' });
lab.load(recipe);              // JSON from the editor
lab.setMove([0, 1], 142);      // direction, cm/s: about 142 walks, 350 runs; setMove(null, 0) stops
lab.play('wave');              // true, or a sentence saying why it cannot start
lab.lookAt([x, y, z]);
lab.setEmotion('happy');
lab.update(dt);                // every frame, dt in seconds
```

`site/js/api.js` is the game-facing API. One `HumanLab` is one person on one canvas.

### A complete page

Save this as `site/game.html` and open <http://localhost:8123/game.html>:

```html
<!DOCTYPE html>
<style>body { margin: 0 } canvas { display: block; width: 100vw; height: 100vh }</style>
<canvas id="view"></canvas>
<script type="importmap">{ "imports": {
  "three": "https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.webgpu.js",
  "three/webgpu": "https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.webgpu.js",
  "three/tsl": "https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.tsl.js"
} }</script>
<script type="module">
import { HumanLab } from './js/api.js';
const lab = await HumanLab.create({ canvas: document.querySelector('#view'), base: './data/' });
const { stage } = lab;
stage.resize(innerWidth, innerHeight, devicePixelRatio);
stage.camera.position.set(-190, 120, 430);
stage.camera.lookAt(0, 90, 0);
lab.play('wave');
let last = performance.now();
stage.renderer.setAnimationLoop(now => { lab.update(Math.min(.05, (now - last) / 1000)); last = now; });
</script>
```

`create` also takes `webgl: true` (force WebGL 2), `world: false` (hide the studio), `hairQuality` and `clothQuality` (default 1; the editor uses
0.55 and 0.65 on touch devices), `physics: 'sync'` (no worker: slower, but every run is identical) and `onProgress`.

Only the eyes: `lab.glance([x, y, z])`, and `lab.glance(null)` to give them back. Wind and gravity act on cloth and hair:
`lab.human.clothes.set({ wind: [200, 0, 50], gravity: 1 })`, in cm/s.

### Actions

`lab.actionList()` returns these. `play(id)` returns `true` or the reason it cannot start.

| Id | What happens |
| --- | --- |
| `jump` | Jumps, standing or walking; refuses at a run |
| `sit`, `stand` | Walks to the stool and sits; gets up again |
| `pickup`, `putdown` | Walks to the mug and takes it; puts it down |
| `drink` | Drinks; needs the mug in hand |
| `wave`, `point` | Right arm; needs a free hand |
| `talk` | Gestures and moves the lips, without sound |

Walking, running, turning and stopping are not actions: they come from `setMove`.

### Movements from a camera or a video

```js
const track = await lab.animate();                       // loads the tracking code, not yet the tracker
await track.camera({ mirror: true });                    // live; 7.6 MB for the face, 13.7 MB more for the body, the picture stays on the device
const movement = await track.video(file);                // a whole MP4 or WebM file -> movement JSON
track.play(movement, { loop: true });  track.stop();     // needs no tracker, only the JSON
```

### Moods

`neutral`, `happy`, `sad`, `angry`, `afraid`, `tired`. Each one changes face, posture and gait together.

### Recipe

Every field is optional; what is missing comes from the default person, and numbers are clamped to a sensible range.

```json
{
  "v": 1,
  "name": "Night runner",
  "sex": "f",
  "coef": { "0": -1, "1": 0.75, "20": -1.35 },
  "scale": { "height": 168, "legs": 0.3 },
  "skin": { "tone": 2.4, "freckles": 0.2 },
  "eyes": { "color": "#38220f", "inner": "#4a2c14" },
  "hair": { "style": "bun", "color": "#1c1614" },
  "clothes": { "top": "sports", "bottom": "leggings", "feet": "trainers", "shoe": "#7a2f28" },
  "expr": { "lipCornerPuller": 0.3 },
  "mood": "happy",
  "light": "night"
}
```

| Field | Values |
| --- | --- |
| `coef` | MHR identity shapes 0 to 44: 0–19 body, 20–39 face. The editor's sliders solve for these |
| `scale` | `height` in cm (145 to 205); `legs`, `arms`, `shoulders`, `hands`, `fingers`, `neck` from -1 to 1 |
| `sculpt` | What was shaped by hand, per part (`head`, `body`, `arms`, `feet`): moved points as compressed text. The editor writes it |
| `makeup` | Amounts from 0 to 1 (`base`, `blush`, `contour`, `light`, `shadow`, `shimmer`, `liner`, `wing`, `kohl`, `mascara`, `lip`, `gloss`, `nails`, `nailGloss`) and colours (`blushColor`, `shadowColor`, `shadowDeep`, `linerColor`, `lipColor`, `nailColor`) |
| `hair.style` | `bald`, `buzz`, `crop`, `swept`, `curly`, `coils`, `bob`, `long`, `waves`, `pony`, `bun` |
| `hair` | Also `length`, `volume`, `density`, `curl`, `clump`, `frizz`, `front` (off the face), `stiff`, `hold`, `side`, `tie`, `grey`, `color` |
| `clothes.top` | `bare`, `sports`, `fitted`, `long`, `swim`, `tee`, `tank`, `crop`, `longsleeve`, `blouse`, `sweater`, `dress`, `shift` |
| `clothes.bottom` | `none`, `cycling`, `leggings`, `shorts`, `denim`, `jeans`, `chinos`, `wide`, `skirt`, `circle`, `gathered` |
| `clothes.topFabric`, `bottomFabric` | `auto`, `jersey`, `cotton`, `linen`, `twill`, `denim`, `wool`, `knit`, `silk`, `crepe`, `leather` |
| `clothes.topCut`, `bottomCut` | Centimetres added to the pattern: `length`, `ease`, `sleeve`, `neckD`, `flare`, `rise`, `width` and others, per piece in `cloth/tailor.js` |
| `clothes.topMoves`, `bottomMoves` | Points moved on the pattern sheet, for example `{ "front.neckR": [0, -4] }` |
| `clothes.tuck` | `true` wears the top inside the trousers |
| `clothes.feet` | `bare`, `socks`, `trainers` |
| `clothes.pattern`, `pattern2` | Print of the top and the bottom: `plain`, `stripes`, `wide`, `block`, `gingham`, `check`, `dots` |
| `hands.l`, `hands.r` | `relaxed`, `flat`, `open`, `fist`, `point`, `grip`, `pinch` |
| `expr` | Any of the 72 expression shapes, 0 to 1. A name without `_L` or `_R` drives both sides |
| `light` | `studio`, `window`, `daylight`, `golden`, `night` |

### Recording a clip

The Animate tab records movements, not pictures: there is no built-in video recorder or animation export. Because `step` is separate from drawing, you can capture frame by frame at an
exact rate, however slow the machine is. The two clips at the top were made this way and joined with ffmpeg:

```js
stage.renderer.setAnimationLoop(null);
const frames = [];
for (let f = 0; f < 45; f++) {                    // 3 s at 15 frames per second
  for (let i = 0; i < 4; i++) lab.step(1 / 60);
  await new Promise(requestAnimationFrame);       // three.js redraws the scene once per browser frame
  stage.render();
  frames.push(stage.canvas.toDataURL('image/png'));
}
```

### Notes

The recipe describes the person completely. It needs this code and `data/` to become a model again, and it does not
store dragged poses, position, the running action or the camera.

Clothes are entries in `site/js/wardrobe.js`; their patterns are in `site/js/cloth/tailor.js`. Underwear always
stays on, and only a male figure with a flat chest can go without a top; everyone else keeps the sports top.
The recipe keeps every choice, and `outfit()` in the same file works out what is really worn: a dress hides the trousers, and
they come back when it comes off. Older recipes with `bottom: 'briefs'` or `'trunks'` still load.

New actions are entries in the `ACTIONS` registry exported by `api.js`. Units are centimetres.

## Layout

| Folder | What it holds |
| --- | --- |
| `site/` | The page: `index.html`, plain ES modules in `js/`, generated data in `data/` |
| `site/js/cloth/` | Measuring, pattern drafting, sewing, the cloth engine and its worker, fabrics and how they look |
| `site/js/hair/` | Combing, the hair engine, and drawing strands |
| `site/js/ui/` | The Sculpt, Makeup and Clothes tabs |
| `pipeline/` | Python and C that turn the MHR and motion-capture files into `site/data/`; `pipeline/physics/` is the C behind `physics.wasm` |
| `tools/` | Local server and headless-Chrome screenshot scripts used for checking |
| `docs/media/` | Pictures and clips in this README |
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

## Contributing

Issues and pull requests are welcome on [GitHub](https://github.com/ndr3svt/humanLab/issues).

- **Issues:** say what you expected and what happened, with browser, system and graphics card. Add the recipe if it is about how
  someone looks, and say whether `?b=gl` changes anything.
- **Pull requests:** branch from `main`, keep to one topic, and list the checks you ran. For anything visible, add a picture.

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

## Credits

Created by Andres Villa Torres using Claude Opus 5.6 for the [GameHunt Zurich](https://gamehunt.ch) community.

- Body mesh, shapes and rig: [MHR](https://github.com/facebookresearch/MHR), Copyright Meta Platforms, Inc., Apache 2.0.
  **The mesh was modified:** cropped, split, membranes removed, weights reduced to four per vertex and quantised.
- Motion: retargeted from the [CMU Graphics Lab Motion Capture Database](http://mocap.cs.cmu.edu), BVH conversion by
  B. Hahne ([una-dinosauria/cmu-mocap](https://github.com/una-dinosauria/cmu-mocap)). The data was obtained from
  mocap.cs.cmu.edu; the database was created with funding from NSF EIA-0196217. Free to use, also commercially, but the
  motion data itself may not be resold.
- Tracking: [MediaPipe Tasks Vision](https://github.com/google-ai-edge/mediapipe) 1.5.0 with its Holistic and Face Landmarker models, Google, Apache 2.0.
- Rendering: [three.js](https://threejs.org) (MIT).

## License

Human Lab is under the [Apache License 2.0](LICENSE). What it builds on keeps its own terms:

| Material | Terms | Where |
| --- | --- | --- |
| MHR body mesh, shapes and rig (Meta), modified | Apache 2.0 | [`licenses/MHR-Apache-2.0.txt`](licenses/MHR-Apache-2.0.txt), also shipped as `site/data/MHR-LICENSE.txt` |
| CMU motion capture, retargeted in `site/data/motion.bin` | Free to use, also commercially; the motion data itself may not be resold | [mocap.cs.cmu.edu](http://mocap.cs.cmu.edu) |
| MediaPipe Tasks Vision and its models (Google), in `site/data/track/` and `site/js/track/vision_bundle.js` | Apache 2.0 | [`licenses/MediaPipe-Apache-2.0.txt`](licenses/MediaPipe-Apache-2.0.txt), also shipped as `site/data/track/MEDIAPIPE-LICENSE.txt` |
| three.js | MIT | Loaded from jsDelivr, not part of this repository |

If you pass the site on, keep `site/data/CREDITS.txt`, `site/data/MHR-LICENSE.txt` and `site/data/track/MEDIAPIPE-LICENSE.txt` with it.
