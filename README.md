# Human Lab

[![three.js 0.187.0](https://img.shields.io/badge/three.js-0.187.0-2f4a6d)](https://threejs.org)
![ES modules, no build step](https://img.shields.io/badge/ES_modules-no_build_step-2f4a6d)
![WebGPU, WebGL 2 fallback](https://img.shields.io/badge/WebGPU-WebGL_2_fallback-2f4a6d)
[![Licence: Apache 2.0](https://img.shields.io/badge/licence-Apache_2.0-2f4a6d)](LICENSE)

![Close-up of a face in the night light, blue from the left and orange from behind](docs/media/hero-night.jpg)

> **This is the `airy-realism-enhanced` branch.** It goes on from `airy-realism`, which stays as it was, with the nine steps of the roadmap in
> [issue #6](https://github.com/ndr3svt/humanLab/issues/6). Everything, physics and neural networks included, still runs in the browser from static files.
> Nothing is installed and nothing is sent anywhere.

| ![Six heads: copper waves, a black bob from the side, long blond hair in the wind, a ponytail, coils, short hair with stubble](docs/media/enh-hair.jpg) |
| :---: |
| ![Four people in a wool coat over a hoodie, a denim jacket, a cardigan over a blouse and a zip hoodie](docs/media/enh-clothes.jpg) |
| ![Six people: running in a coat, waving in a denim jacket, sitting on a stool, picking up a mug, running in a dress, standing in a zip hoodie](docs/media/enh-moves.jpg) |
| ![The editor three times: a woman at an angle, the same from the right without perspective, and as a portrait at night, each with the axes and the ruler in centimetres](docs/media/enh-view.jpg) |
| ![Three portraits of invented people as photos, each with the person made from it beside it: the same face, skin and hair colour](docs/media/enh-photo.jpg) |
| A face from a photo: on the left of each pair the picture (invented people, rendered), on the right what the page made of it. The hairstyle was chosen by hand |

| Free patterns | The exported file in Blender |
| :---: | :---: |
| ![A cape on a long sleeve, a dress grown from a T-shirt, flared jeans and a roll neck](docs/media/enh-patterns.jpg) | ![A woman in a denim jacket over a striped shirt, standing, walking and running, rendered in Blender](docs/media/enh-file.jpg) |

What is new compared with `airy-realism`:

| Step | |
| --- | --- |
| **1 to 3. Hair** | Hangs still when nothing moves it. Every hair is drawn with its real thickness, as the share of a pixel it covers, brows and lashes too, and locks throw a soft shadow on each other, on the skin and on the collar. The picture looks for the sharpest setting the machine holds |
| **4. Styling** | Comb, Puff, Smooth, Cut, Tint and Restore with a brush. The physics lets the hair fall into place, and it stays there. Dark roots and gloss |
| **5. Sculpt** | Handles move the whole face or body the way people differ, can be pinned, and are set in millimetres |
| **6. Clothes** | 21 pieces in 13 fabrics: new are hoodie, cardigan, zip hoodie, denim jacket and wool coat, the last four over a top. Pockets, plackets, topstitching, buttons, zips and cords; sleeves, trim, hood and pockets in a fabric and colour of their own |
| **7. Hands, nails, teeth** | Finger thickness and joints, tendons and knuckles that move, every finger by itself; nails up to 13 mm in six shapes; teeth with size, gap, crookedness and whiteness |
| **8. Free patterns** | On the pattern sheet pieces can be added, sewn, cut, copied and taken out. A tap on an edge grows a fitting piece from it: tiers, gores, roll necks, sleeves, capes |
| **8. NeDO, an experiment** | A small neural network that finds the folds on the graphics card (WebGPU), beside our own solver and only when it is chosen |
| **9. 3D file** | The dressed person as GLB for Blender, game engines and viewers: rigged, with textures and hair, and with standing, walking and running if wanted |
| **9. A face from a photo** | From one picture or two, read in the tab and not kept. A person with such a face always stays dressed |
| **After the first test** | Arms and legs move without leaps and stay in their sleeves and trouser legs, body and clothes are drawn from the same moment, hair keeps its length. Duller skin. Axes to look from every side, with or without perspective, and a ruler in centimetres. A top can be "None" for everybody |

What `airy-realism` had already added to `airy-ui`: clothes sewn from patterns and simulated, hair as elastic strands, sculpting, make-up, gaze that follows the pointer,
soft shadows and two lights more. Older recipes still load. The branch is independent and not meant to be merged into `main` as it is.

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
- **Character design.** Build a person in the editor and keep the JSON, or take the person to another program as GLB.

**Status:** a full body for women and men, a wardrobe, movement, nine actions, six moods, motion tracking from a camera or a video, a face from a photo, export as GLB, and a live editor with JSON recipes.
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

| Sculpt | Pattern sheet | Make-up |
| :---: | :---: | :---: |
| ![Face with small round handles beside the brush settings](docs/media/real-sculpt.jpg) | ![Pattern pieces of a blouse beside the person wearing it, with the tools Shape, New piece, Sew, Corner and Cut](docs/media/real-pattern.jpg) | ![Face with copper eyeshadow beside the make-up sliders](docs/media/real-makeup.jpg) |

The editor has thirteen tabs: Body, Face, Sculpt, Skin, Makeup, Eyes, Hair, Clothes, Expression, Pose, Actions, Animate, Light. WASD or the arrow keys
walk, Shift runs, Space jumps; drag to orbit, scroll to zoom, drag with the right button, with Shift or with two fingers to shift the picture. The axes at the top right look at the person from the
front, the sides, the back and above, and the word below them switches the perspective off and on. The ruler stays at the left edge, from the soles to the crown, and its steps follow the zoom. The recipe is at the bottom of the Light tab, with Copy, Load and Save, and the 3D file
below it.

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
| Hair | Eleven choices from shaved to long, and brushes to style them. Guides are elastic rods in WebAssembly; the drawn hairs follow them, light goes through them |
| Body | Skin for torso, legs and feet joined to MHR's head and arms without a gap, sculpted toes, male/female switch |
| Clothes | Sewn from patterns and simulated: tops, dresses, trousers, shorts, skirts, jackets and coats in thirteen fabrics, and whatever is drawn on the pattern sheet. Close-fitting, drawn on the skin: sports top, tank, base layer, swimsuit, briefs, trunks, cycling shorts, leggings, socks |
| Shaping | Sculpting on one connected skin, handles that know how people differ, hands, nails and teeth, make-up, a face from a photo |
| Motion tracking | Face, body and hands from a camera or a video file, fitted to MHR's joints and 72 expressions; recorded movements that play on any person |
| Movement | Walking and running, feet that stay planted, hand reach, gaze, breathing, actions and moods |
| Character creation | Sliders in real measurements, recipes of 1 to 2 KB per person, the editor and the game API |
| Other programs | A GLB file with skeleton, textures, hair cards and movements, made in the tab |

**Other outside pieces:** the movements are adapted from CMU motion capture recordings, Google's MediaPipe finds the points
on a person in a camera, video or photo, NeDO is the neural cloth solver one can switch on, and three.js draws the scene.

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

### A 3D file

```js
const { exportPerson } = await import('./js/out/person.js');
const glb = await exportPerson(lab, { pose: 'arms', hair: 'light', size: 2048, moves: true });   // Uint8Array
```

`pose: 'now'` takes the person as they stand, `'arms'` holds the arms out and adds standing, walking and running. A light person is about 17 MB, one with fine hair about 30 MB.

### A face from a photo

```js
const { Photo } = await import('./js/photo/photo.js');
const photo = new Photo(lab), r = lab.recipe();
await photo.open(); await photo.add(file);                  // a File or Blob; throws a sentence if there is no face in it
photo.into(r, 1, r.coef); photo.colours(r); lab.load(r);    // 1: the face as in the photo, 0: as before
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
| `coef` | How this person differs from the average, in standard deviations. 0 to 44 are MHR's identity shapes: 0–19 body, 20–39 face, 40–44 hands; the editor's sliders solve for these. 45 to 76 are more shapes of the face, from scans of real people; so far only a face from a photo uses them |
| `scale` | `height` in cm (145 to 205); `legs`, `arms`, `shoulders`, `hands`, `fingers`, `neck` from -1 to 1 |
| `photo` | `true` if the face came from a photo: the person then always wears at least a T-shirt and trousers or a dress |
| `skin` | `tone` (0.15 to 10), `redness`, `freckles`, `moles`, `stubble`, `oil`, `relief`, `veins`, `lips`, `sun`; `nippleOut`, `nippleUp` in cm move the nipples of a bare chest away from where this body has them |
| `sculpt` | What was shaped by hand, per part (`head`, `body`, `arms`, `feet`): moved points as compressed text. The editor writes it |
| `makeup` | Amounts from 0 to 1 (`base`, `blush`, `contour`, `light`, `shadow`, `shimmer`, `liner`, `wing`, `kohl`, `mascara`, `lip`, `gloss`, `nails`, `nailGloss`) and colours (`blushColor`, `shadowColor`, `shadowDeep`, `linerColor`, `lipColor`, `nailColor`) |
| `hair.style` | `bald`, `buzz`, `crop`, `swept`, `curly`, `coils`, `bob`, `long`, `waves`, `pony`, `bun` |
| `hair` | Also `length`, `volume`, `density`, `curl`, `clump`, `frizz`, `front` (off the face), `stiff`, `hold`, `side`, `tie`, `grey`, `color`, `roots`, `gloss`; `brush` holds what was combed, cut and tinted, per style, as compressed text |
| `hand`, `nails`, `teeth` | `thick`, `joints`, `tendons`, `knuckles`; `length`, `form`; `size`, `long`, `gap`, `crooked`, `white` |
| `clothes.top` | `bare`, `sports`, `fitted`, `long`, `swim`, `tee`, `tank`, `crop`, `longsleeve`, `blouse`, `sweater`, `hoodie`, `dress`, `shift` |
| `clothes.bottom` | `none`, `cycling`, `leggings`, `shorts`, `denim`, `jeans`, `chinos`, `wide`, `skirt`, `circle`, `gathered` |
| `clothes.outer`, `outerOn` | `none`, `cardigan`, `zip`, `jacket`, `coat`; `outerOn: false` takes it off without forgetting it |
| `clothes.topFabric`, `bottomFabric`, `outerFabric` | `auto`, `jersey`, `cotton`, `linen`, `twill`, `denim`, `wool`, `fleece`, `knit`, `cable`, `coating`, `silk`, `crepe`, `leather` |
| `clothes.topParts`, … | Fabric and colour of single parts, for example `{ "sleeve": { "f": "leather", "a": "#2f3136" } }` |
| `clothes.topCut`, … | Centimetres added to the pattern: `length`, `ease`, `sleeve`, `neckD`, `flare`, `rise`, `width` and others, per piece in `cloth/tailor.js` |
| `clothes.topMoves`, … | Points moved on the pattern sheet, for example `{ "front.neckR": [0, -4] }` |
| `clothes.topActs`, … | What was added, sewn, cut or taken out on the pattern sheet, step by step, so that a design also fits another body. See `cloth/free.js` |
| `clothes.tuck` | `true` wears the top inside the trousers |
| `clothes.feet` | `bare`, `socks`, `trainers` |
| `clothes.pattern`, `pattern2`, `pattern3` | Print of the top, the bottom and the outer layer: `plain`, `stripes`, `wide`, `block`, `gingham`, `check`, `dots` |
| `hands.l`, `hands.r` | `relaxed`, `flat`, `open`, `fist`, `point`, `grip`, `pinch`; `fingers.l`, `fingers.r` bend or stretch every finger on top of that |
| `expr` | Any of the 72 expression shapes, 0 to 1. A name without `_L` or `_R` drives both sides |
| `light` | `studio`, `window`, `daylight`, `golden`, `night` |

### Recording a clip

The Animate tab records movements, not pictures: there is no built-in video recorder. Because `step` is separate from drawing, you can capture frame by frame at an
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
stays on. Without a top (`bare`) a male figure with a flat chest is shown as it is; anybody else is shown as a plain model, the whole figure in matt clay and without marks, on the page and in the
3D file. What counts as flat is measured on the body itself, sculpted or not (`flat()` in `human.js`).
The recipe keeps every choice, and `outfit()` in the same file works out what is really worn: a dress hides the trousers, and
they come back when it comes off. Older recipes with `bottom: 'briefs'` or `'trunks'` still load.

New actions are entries in the `ACTIONS` registry exported by `api.js`. Units are centimetres.

## Layout

| Folder | What it holds |
| --- | --- |
| `site/` | The page: `index.html`, plain ES modules in `js/`, generated data in `data/` |
| `site/js/cloth/` | Measuring, pattern drafting, sewing, the cloth engine and its worker, fabrics and how they look |
| `site/js/hair/` | Combing, the hair engine, brushes, drawing hairs and the light between them |
| `site/js/out/` | The person as a GLB file |
| `site/js/photo/` | A face from a photo |
| `site/js/ui/` | What the tabs show: Sculpt, Makeup, Hair, Clothes with the pattern sheet, hands, photo and 3D file; the axes and the ruler |
| `pipeline/` | Python and C that turn the MHR and motion-capture files into `site/data/`; `pipeline/physics/` is the C behind `physics.bin` |
| `tools/` | Local server and headless-Chrome screenshot scripts used for checking |
| `docs/media/` | Pictures and clips in this README |
| `licenses/` | Licences of the material this builds on |

## Clothes and hair

Both live in one Web Worker (`site/js/cloth/worker.js`) and one WebAssembly file of 86 KB, so the page keeps drawing while they compute. The page
sends the posed skin and gets back cloth and hair guides. While one picture is on the screen they are worked out for the next, so body and clothes are always of the same moment. On a computer that
needs more than 90 milliseconds for them, the graphics card carries them along with the skeleton until the answer arrives.

| Step | Where |
| --- | --- |
| Tape measure on the person in a neutral pose | `cloth/measure.js` |
| Pattern pieces from those measurements, plus the sliders and hand edits | `cloth/tailor.js` |
| What was added, sewn or cut by hand on the pattern sheet, and pieces that grow from an edge | `cloth/free.js`, `cloth/grow.js` |
| Triangles, seams, thread directions | `cloth/mesh.js` |
| Pockets, topstitching, buttons, zips and cords | `cloth/trimmings.js`, `cloth/detail.js`, `cloth/solid.js` |
| Cloth: small-step XPBD, threads along warp, weft and bias, isometric bending, contact planes from the moving skin, Coulomb friction, layers | `pipeline/physics/cloth.c` |
| Hair: discrete elastic rods reduced to positions, stiffness of real hair (about 92,000 cm⁴/s²), the head as a distance field, friction and volume through a grid | `pipeline/physics/hair.c` |
| Combing: guides grown along a style, left to hang, strands laid between them in locks; the brushes | `hair/groom.js`, `hair/brush.js` |
| Drawing hair: up to six hairs in every ribbon, each as the share of the pixel it covers, laid over each other in four sheets | `hair/fibre.js` |
| Light through hair: a part of the strands is poured into a box of 64 × 96 × 64 cells every frame, and light is followed through it to both lamps and to all sides | `hair/volume.js` |
| How it looks: weave, seams, creases where the cloth is pushed together; three light paths through each hair | `cloth/material.js`, `hair/strands.js`, `gfx.js` |

Why clothes stay on:

- Every piece starts around the body at its real size. Cloth goes around an oval in equal lengths, and a wide skirt starts in even flutes. For a
  quarter of a second it is stiff and slow, until its threads have found their length. Then it falls.
- Arms hang beside the body. How far they are held out is measured on each person and outfit (`restArms` in `human.js`).
- A sleeve and the chest beside it each keep to their half of the gap between arm and body.
- An arm is always inside its sleeve, a leg inside its trouser leg. Collisions alone do not ensure that: a fast arm slips through between two points of the cloth, and then the skin holds the sleeve on
  the wrong side for good. So the solver measures how far each piece of a sleeve has turned round the arm, and every point has to stay on its own side of the arm's middle, seen from there.
- Cloth at rest is calmed, moving cloth is not: a point that is held still while its neighbours move makes a tooth or a hole.
- Where cloth has been pushed through itself, its own repulsion pauses there until it has come loose.
- If a limb moves more than a hand's breadth in one frame, the poses in between are worked through. After a bigger leap, as when a recording is
  scrubbed, the person is dressed again.

- What lies on top of another piece of the same garment, like a cape on a shirt, rests on it as on a garment underneath. If it comes out tangled, it is
  put on again in a slightly different way, up to four times, and the best is worn.

**NeDO, an experiment.** Clothes tab, Solver. The Neural Deformable Optimizer is a network of about 29,000 numbers (118 KB) that finds the folds on the graphics card. It needs
WebGPU, runs in the same worker and is only loaded when it is chosen. Our own core still finds what the cloth touches, so both start every frame from the same places and speeds and
can take turns, for example ours while the person moves and NeDO when they stand. If it cannot run, ours carries on and the tab says why.

`pipeline/physics/build.sh` rebuilds the WebAssembly with clang. Nobody needs it to use the page.

Limits: cloth is about 3,500 points per piece, so folds narrower than 4 cm are drawn, not simulated. Hair does not push cloth. Hands press on
clothes but cannot grip them. Coats and jackets bunch at the inside of the elbow, with folds coarser than real ones. Wide capes can fold over
themselves. After a change of shape a collar fits the neck again once the clothes are sewn anew.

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

## A 3D file for other programs

Light tab, 3D file. Everything is made in the tab (`site/js/out/`) and saved by the browser.

- **Skeleton:** the person's own 127 joints. The clothes and long hair were simulated up to that moment; in the other program they follow the skeleton.
- **Pictures:** what the shaders work out here (melanin, make-up, weaves, prints, shade in corners) is drawn flat into ordinary textures first: colour, roughness and relief. Shoes, nails
  and buttons carry their colours in the vertices.
- **Hair** becomes narrow cards with a painted picture, "Light" or "Fine". Brows and lashes are single hairs.
- **Not carried over:** light inside the skin, moving faces, the tear line. Expression stays as it was when the file was made.

## A face from a photo

Face tab, From a photo. The picture is read in the tab and forgotten with it. `site/js/photo/` does it in four steps:

1. The face tracker from the Animate tab finds 468 points and how far mouth, brows and eyes are from calm.
2. The solver looks for the shape of the face, the turn of the head and the distance of the camera that explain the points best. The shape is MHR's twenty face shapes and thirty-two
   more: the most common ways in which scanned faces of real people (ICT-FaceKit) differ beyond those twenty (`site/js/ways.js`, `pipeline/ways.py`).
3. The tracker makes mistakes of its own, and the solver knows them: unusual faces are drawn towards the usual, whole mouths or eyes are shifted at once. They were learned from pictures
   of 750 people whose shape is known (`pipeline/marks.py`): our own, ours with the faces of the scans, and people from another program, [ara3d](https://www.npmjs.com/package/ara3d), so that
   it does not only work on our own way of drawing. A smaller part comes from pictures that look like photos, of adults who do not exist: on average they have to be average faces.
4. Skin tone and iris are chosen so that they look here, in studio light, as they look there. Hair takes the colour it shows between hairline and crown.

**A face from a photo may belong to a real person.** So such a person always stays dressed: swimsuit, sports top and underwear are not offered, and clothes cannot be taken off in
Sculpt. The recipe remembers it (`photo: true`); a new or random person is free of it. Please only use pictures of yourself, or of adults who have agreed.

![Six faces made with ara3d, each beside the person the page makes from it: skin, hair and eye colour and the proportions agree, brows, lips, a beard and the hairline do not](docs/media/enh-ara3d.jpg)

These six are test faces from another program, ara3d, that the solver had not seen. Colours and rough proportions come through; brows, lips, beard and hairline are not read.

Limits: the points of the tracker catch proportions, not every feature; go on with the sliders or in Sculpt. Calm faces from the front work best. Glasses, beards and wrinkles are not taken over, and neither is
the hairstyle. Hair colour is read above the forehead; where it cannot be told, it stays as it was, and the page says so. Shiny hair tied back tightly and buzz cuts can come out too light, and coloured
light shifts the skin.

## Pipeline

The scripts expect the MHR v1 assets unpacked in `/home/claude/dl/ex/{common,lod0,lod1}`, and import each other from
`pipeline/`. Order: `build_a`, `build_head`, `build_bodytest`, `test_ref` + `test_js.mjs` (JavaScript must match Meta's
PyTorch model within 0.1 cm on 20 random poses), `bake_head`, `export_head`, `bake_eye`, `bake_tiles`, `poses`, `shoe`,
`cut`, `drape`, `export_cloth`, `bake_arm`, `measures` (editor sliders), `wavepose`, then the rest of the body
`build_body`, `build_feet`, `ao_bare`, `bake_body` and the newer clothes `cut2`, `drape2`, `export2` (piece names as
arguments), then for movement `clips`,
`export_motion` and `test_motion.mjs` (foot drift and floor contact). For reading photos: `ways` turns ICT-FaceKit's scans into
more face shapes, `foreign` finds out where our face lies on people from another program, and `marks` learns the tracker's mistakes from the pictures of `tools/marks.mjs` and `tools/foreign.mjs`.
`squeeze` compresses the `.bin` files last; the page unpacks them. Needs numpy, scipy, torch, numba, opencv, trimesh, embreex and gcc.

## Checked

Speed: a much earlier version ran at 65 to 66 fps on WebGPU in Andres' browser (standing, clay view, night light). This branch has **not been timed on a graphics card
yet**, and NeDO has only run in full precision on a software card. The checks below ran on a two-core machine without a GPU. Photos of real people have not been tried:
the numbers for photos come from pictures of invented people.

| Check | Result |
| --- | --- |
| JavaScript body against Meta's model, 20 random poses | at most 0.011 cm apart |
| Drift of a planted foot: idle, walk, run, turn, stop, step, and all nine actions, with shoes and barefoot | at most 0.65 cm |
| Lowest point of the soles, same movements | at most 0.05 cm below the floor; 0.24 cm at a very slow walk |
| Leaps between two frames at 60 per second, same movements | hands at most 14 cm (before 51 cm, where the reach for the mug changed), feet 16 cm, as fast as they swing at a run |
| Standing on the edge of the platform, 60 random places | comes to rest everywhere, no joint moves more than 0.02 cm per frame; before, the legs stepped on the spot for ever in 16 of them |
| Recipe saved and loaded again, 6 random people | identical |
| Male to female and back, 20 random people | identical |
| Time to read one 640 px picture, two-core machine without a GPU | face 21 ms, body and hands 100 ms (was 622 ms for both on the graphics path) |
| Tracking maths alone, points made from known poses | 0.1 to 3 degrees per bone |
| Tracking a 7 s film of our own character (wave, walk, turn, jump), mean error | torso 5, legs 8 to 10, upper arms 10, forearms 16, hands 20 degrees |
| Planted feet while that movement plays, on two body sizes | at most 0.49 cm drift, 0.05 cm below the floor |
| Clothes on ten outfits, three of them with an outer layer: stand, walk, run, stop, wave (`tools/physics.mjs`) | solver never failed; necklines moved at most 2.5 cm; 0.2 to 4.4 % of the points lay more than 0.35 cm under the skin at the worst moment, the deepest 3.6 cm |
| Is every limb inside its clothes? Ten random people walk, run, sit, wave and pick things up for 20 seconds at uneven frame rates (`tools/inside.mjs`) | with long sleeves and legs 3.4 % of the rays from the middle of a limb find no cloth, 19 % at worst, where a cuff rides up; on the same people and movements it was 29 % before, and 83 % at worst: the arm was outside its sleeve |
| Clothes and hair on fourteen outfits, body held still | 99 % of the points move less than 0.6 mm per frame, the most restless one 5 mm |
| Twenty-four random people, dressed and standing (`tools/fit.mjs`) | every neckline, sleeve and hem goes around the right limb; necklines at most 0.6 cm to one side; sleeves end 0.2 to 2.9 cm past the wrist joint; no arm inside the body. Four people had a piece that crossed itself in a few places when it was sewn |
| Six minutes of random movement, 18 people in random outfits, 15,122 steps | solver never failed |
| A new piece grown from every one of the 675 edges of 21 garments, sewn on and walked in | 591 are worn without a failure, 84 edges are too short and the page says so. 56 of the new pieces lie in a tangle, and the page warns of it |
| Hair | with the body held still it trembles by less than 0.01 mm (median); single hairs beside a collar by up to 2.3 mm. When the head leaps it grows no longer than 1.2 times its length |
| Ten hairstyles with three settings each, on a woman and a man (`tools/hair.mjs`) | every strand is drawn at its own length (a bun was invisible, because its strands had none); at most 0.13 % of the hair lies outside the box in which light is followed (before 3.5 %, bright below a hard line). Styles changed faster than they can be combed: no strand gets longer; before, up to 4 times its length |
| GLB file | no errors in the Khronos validator; opens in three.js and in Blender 5.2 with skeleton, textures and three movements |
| Face from one photo, 60 random people of ours the solver had not seen (`tools/photo.mjs`; all rows seen from the front) | 0.93 mm off; the average face 1.13 mm. Closer than the average face for 51 of 60 |
| The same, 26 people of ours with the faces of scans | 1.43 mm, with a second photo 1.37 mm; the average face 2.02 mm. Closer for all 26 |
| The same, 60 people from another program (ara3d), with its own heads, skin, hair, beards and light | 1.99 mm, with a second photo 1.88 mm; the average face 2.10 mm. Closer for 38 of 60; hardly better than the average where a beard or hair hides the face |
| Skin read from a photo in four kinds of light, with random exposure and white balance, 64 people | usually off by a factor of 1.24 in melanin; the named tones are 1.4 to 1.9 apart |
| Hair colour read from pictures of 88 people of ours, on plain and busy backgrounds | none of the 8 bare heads is taken for hair; 13 of 80 heads of hair cannot be told and keep their colour; the others are usually off by a factor of 1.9 in brightness, darkest for coils, lightest for shiny tied hair |
| NeDO: slope of its energy in the shaders against finite differences (`tools/nedo.mjs`) | at most 2.4 millionths off |
| Straps and collars at 60, 30 and 20 frames per second | hold in all seven cases tried |
| Worker time per frame for cloth and hair, two-core machine | median 12 to 28 ms, of which hair 2 to 4 ms; three layers are the slowest. Running costs about twice as much as standing |
| Page time per frame without drawing, same machine | median 8 to 12 ms |
| Sewing an outfit / combing a style, same machine | 1.2 to 4 s / 0.5 to 1.1 s |
| Reading a photo, same machine without a GPU | about 4 s, on top of fetching the face tracker once |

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
node tools/inside.mjs 10 20              # is every arm still in its sleeve? Ten random people move for 20 seconds each
node tools/hair.mjs                      # is every strand of every hairstyle drawn, lit and as long as it was combed?
node tools/nedo.mjs                      # the neural solver: its gradients, and a dressed person who walks (needs WebGPU)
node tools/marks.mjs work/own 0 200      # pictures for learning to read photos; pipeline/marks.py says how it goes on
node tools/foreign.mjs work/foreign 1 60 # people from another program, ara3d, for the same purpose
node tools/photo.mjs work/foreign        # how close the face from a photo comes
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
- Tracking and photos: [MediaPipe Tasks Vision](https://github.com/google-ai-edge/mediapipe) 1.5.0 with its Holistic and Face Landmarker models, Google, Apache 2.0.
- Thirty-two of the face shapes: the most common differences between the faces of [ICT-FaceKit](https://github.com/ICT-VGL/ICT-FaceKit), Copyright USC Institute for Creative Technologies, MIT. **Modified.**
- Test faces for reading photos, not part of this repository: [ara3d](https://www.npmjs.com/package/ara3d) (MIT) with MakeHuman data (CC0), and pictures of people who do not exist from
  [SFHQ](https://github.com/SelfishGene/SFHQ-dataset) by David Beniaguev (MIT).
- Neural cloth solver: the [Neural Deformable Optimizer](https://github.com/zhojyu/nedo) by Jingyu Zhou, Chenyang Zhou, Junjie Cao, Miles Macklin and Anka He Chen,
  in the WebGPU port [three-drape](https://github.com/serdarozturk/three-drape) by Serdar Ozturk with a network trained by him, both Apache 2.0. **Modified.**
- Rendering: [three.js](https://threejs.org) (MIT).

## License

Human Lab is under the [Apache License 2.0](LICENSE). What it builds on keeps its own terms:

| Material | Terms | Where |
| --- | --- | --- |
| MHR body mesh, shapes and rig (Meta), modified | Apache 2.0 | [`licenses/MHR-Apache-2.0.txt`](licenses/MHR-Apache-2.0.txt), also shipped as `site/data/MHR-LICENSE.txt` |
| CMU motion capture, retargeted in `site/data/motion.bin` | Free to use, also commercially; the motion data itself may not be resold | [mocap.cs.cmu.edu](http://mocap.cs.cmu.edu) |
| MediaPipe Tasks Vision and its models (Google), in `site/data/track/` and `site/js/track/vision_bundle.js` | Apache 2.0 | [`licenses/MediaPipe-Apache-2.0.txt`](licenses/MediaPipe-Apache-2.0.txt), also shipped as `site/data/track/MEDIAPIPE-LICENSE.txt` |
| NeDO and three-drape, in `site/js/cloth/nedo.js` and `site/data/nedo.bin`, modified | Apache 2.0 | [`licenses/NeDO-Apache-2.0.txt`](licenses/NeDO-Apache-2.0.txt), also shipped as `site/data/NEDO-LICENSE.txt` |
| ICT-FaceKit (USC ICT), reduced to 32 shapes in `site/data/ways.bin` | MIT | [`licenses/ICT-FaceKit-MIT.txt`](licenses/ICT-FaceKit-MIT.txt), also shipped as `site/data/ICT-LICENSE.txt` |
| three.js | MIT | Loaded from jsDelivr, not part of this repository |

If you pass the site on, keep `site/data/CREDITS.txt`, `site/data/MHR-LICENSE.txt`, `site/data/ICT-LICENSE.txt`, `site/data/NEDO-LICENSE.txt` and `site/data/track/MEDIAPIPE-LICENSE.txt` with it.
