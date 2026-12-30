# Human Lab

[![three.js 0.187.0](https://img.shields.io/badge/three.js-0.187.0-2f4a6d)](https://threejs.org)
![ES modules, no build step](https://img.shields.io/badge/ES_modules-no_build_step-2f4a6d)
![WebGPU, WebGL 2 fallback](https://img.shields.io/badge/WebGPU-WebGL_2_fallback-2f4a6d)
[![Licence: Apache 2.0](https://img.shields.io/badge/licence-Apache_2.0-2f4a6d)](LICENSE)

![Close-up of a face in the night light, blue from the left and orange from behind](docs/media/hero-night.jpg)

> **This is the `airy-realism-enhanced` branch:** it goes on from `airy-realism`, with styled hair, more garments and fabrics, free sewing patterns, a face from a photo and export as a 3D file.

![Four people in a wool coat over a hoodie, a denim jacket, a cardigan over a blouse and a zip hoodie](docs/media/enh-clothes.jpg)

## What it is

A realistic, complete human (face, hands, hair, clothes, shoes) that lives in a small 3D scene in the browser.
Built after a concept from Andres Villa Torres for Human Lab, towards parametric character creation for low-weight world
building for the web. Created using Claude Opus 5.6 for the [GameHunt Zurich](https://gamehunt.ch) community, December 2026.

Prototype for a game character. The body comes from Meta's open MHR model; everything else is code.

| | |
| :---: | :---: |
| <img src="docs/media/moods.gif" width="400" alt="Animation: one face moving through happy, afraid, angry, sad and back to neutral"> | <img src="docs/media/moves.gif" width="400" alt="Animation: walking, running, jumping and waving in the night light"> |
| Moods: happy, afraid, angry, sad, neutral | Walk, run, stop, jump, wave |

MHR is a research model: a PyTorch package that turns a list of numbers into a body. A game or a web page needs more than that:
skin, hair, clothes, a way to walk, and no Python. Human Lab ports the maths to plain JavaScript and adds the rest. The
result is a person who runs in a browser tab from static files, with no build step and no backend, and who is described by
1 to 2 KB of JSON (more if the skin was shaped by hand).

What you can use it for:

- **Games.** Steer a character with a direction and a speed, trigger actions, change the mood, point the gaze.
- **Simulations.** `lab.step(dt)` advances the person without drawing, at any fixed time step you choose.
- **Movement experiments.** Try gaits, actions and moods on different bodies, or register your own action.
- **Character design.** Build a person in the editor and keep the JSON, or take the person to another program as GLB.

## How to use it

### Run it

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

### Use it in a game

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

#### A complete page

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

#### Actions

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

#### Movements from a camera or a video

```js
const track = await lab.animate();                       // loads the tracking code, not yet the tracker
await track.camera({ mirror: true });                    // live; 7.6 MB for the face, 13.7 MB more for the body, the picture stays on the device
const movement = await track.video(file);                // a whole MP4 or WebM file -> movement JSON
track.play(movement, { loop: true });  track.stop();     // needs no tracker, only the JSON
```

#### A 3D file

```js
const { exportPerson } = await import('./js/out/person.js');
const glb = await exportPerson(lab, { pose: 'arms', hair: 'light', size: 2048, moves: true });   // Uint8Array
```

`pose: 'now'` takes the person as they stand, `'arms'` holds the arms out and adds standing, walking and running. A light person is about 17 MB, one with fine hair about 30 MB.

#### A face from a photo

```js
const { Photo } = await import('./js/photo/photo.js');
const photo = new Photo(lab), r = lab.recipe();
await photo.open(); await photo.add(file);                  // a File or Blob; throws a sentence if there is no face in it
photo.into(r, 1, r.coef); photo.colours(r); lab.load(r);    // 1: the face as in the photo, 0: as before
```

#### Moods

`neutral`, `happy`, `sad`, `angry`, `afraid`, `tired`. Each one changes face, posture and gait together.

#### Recipe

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

#### Recording a clip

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

#### Notes

The recipe describes the person completely. It needs this code and `data/` to become a model again, and it does not
store dragged poses, position, the running action or the camera.

Clothes are entries in `site/js/wardrobe.js`; their patterns are in `site/js/cloth/tailor.js`. Underwear always
stays on. Without a top (`bare`) a male figure with a flat chest is shown as it is; anybody else is shown as a plain model, the whole figure in matt clay and without marks, on the page and in the
3D file. What counts as flat is measured on the body itself, sculpted or not (`flat()` in `human.js`).
The recipe keeps every choice, and `outfit()` in the same file works out what is really worn: a dress hides the trousers, and
they come back when it comes off. Older recipes with `bottom: 'briefs'` or `'trunks'` still load.

New actions are entries in the `ACTIONS` registry exported by `api.js`. Units are centimetres.

## Contributing

Contributions are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) has the guidelines. In short: everything runs entirely in the browser, a contribution
extends or replaces one part and is proven better in the [process log](process-log.md), engines can be swapped with one line of code, and
every source is referenced. How Human Lab was built, how its parts work and what was measured is in the process log too.

## References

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

### Licences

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
