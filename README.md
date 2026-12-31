# Human Lab

[![three.js 0.187.0](https://img.shields.io/badge/three.js-0.187.0-2f4a6d)](https://threejs.org)
![ES modules, no build step](https://img.shields.io/badge/ES_modules-no_build_step-2f4a6d)
![WebGPU, WebGL 2 fallback](https://img.shields.io/badge/WebGPU-WebGL_2_fallback-2f4a6d)
[![Licence: Apache 2.0](https://img.shields.io/badge/licence-Apache_2.0-2f4a6d)](LICENSE)

**[Open the live demo](https://ndr3svt.github.io/humanLab/)**. Nothing to install; about 35 MB to load. There are three more versions:

- [Quiet white version](https://ndr3svt.github.io/humanLab/airy/), branch `airy-ui`
- [Realism version](https://ndr3svt.github.io/humanLab/realism/), branch `airy-realism-enhanced`: simulated cloth and hair, sculpting, make-up, sewing patterns, a face from a photo and GLB export. [Pictures](https://github.com/ndr3svt/humanLab/blob/airy-realism-enhanced/process-log.md)
- [Living body](https://ndr3svt.github.io/humanLab/living/), branch `air-realism-living-body`: movement solved from weight and floor contact, working muscles, soft tissue and tight clothes as real knit. [Pictures](https://github.com/ndr3svt/humanLab/blob/air-realism-living-body/process-log.md)

**[Scroll through the story](https://ndr3svt.github.io/humanLab/story/)**: how Human Lab came about, from 23 to 30 December 2026, with pictures and numbers before and now.

[![Animation of the living-body editor in daylight: a man in a lilac-grey tank top and shorts walks and runs barefoot, then puts on a cream zip hoodie and keeps moving](docs/media/living-demo.gif)](https://ndr3svt.github.io/humanLab/living/)

| | |
| :---: | :---: |
| <img src="docs/media/living-muscles.gif" width="400" alt="Animation: the muscle view, thighs glowing as he walks, runs and jumps, with a list of the muscles that work hardest"> | <img src="docs/media/living-pushups.gif" width="400" alt="Animation: push-ups, switching between skin and glowing muscles"> |
| Muscles glow as hard as they work | Push-ups, with and without the skin |
| <img src="docs/media/living-fit.gif" width="400" alt="Animation: the fit map on tight clothes while walking and running, red where the knit is stretched"> | <img src="docs/media/living-hoodie.jpg" width="400" alt="Running in a cream zip hoodie over the lilac-grey tank top and shorts"> |
| Fit map: red is tight, pale hangs free | A zip hoodie, sewn and simulated over the knit |
| <img src="docs/media/living-dry.jpg" width="400" alt="Close-up of the face before any exercise, dry skin"> | <img src="docs/media/living-sweat.jpg" width="400" alt="Close-up of the same face after running, flushed and shining with sweat"> |
| Before | After the exercise and more than a minute of running |

[![Animation: scrolling through the story, a woman walks and turns from bones to muscles to skin](docs/media/story-scroll.gif)](https://ndr3svt.github.io/humanLab/story/)

The pictures above show the [living body](https://ndr3svt.github.io/humanLab/living/) and the [story](https://ndr3svt.github.io/humanLab/story/).

## What it is

A realistic, complete human (face, hands, hair, clothes, shoes) that lives in a small 3D scene in the browser.
Built after a concept from Andres Villa Torres for Human Lab, towards parametric character creation for low-weight world
building for the web. Created using Claude Opus 5.6 for the [GameHunt Zurich](https://gamehunt.ch) community, December 2026.

Prototype for a game character. The body comes from Meta's open MHR model; everything else is code.

| | |
| :---: | :---: |
| <img src="docs/media/moods.gif" width="400" alt="Animation: one face moving through happy, afraid, angry, sad and back to neutral"> | <img src="docs/media/moves.gif" width="400" alt="Animation: walking, running, jumping and waving in the night light"> |
| First version, moods: happy, afraid, angry, sad, neutral | First version: walk, run, stop, jump, wave |

MHR is a research model: a PyTorch package that turns a list of numbers into a body. A game or a web page needs more than that:
skin, hair, clothes, a way to walk, and no Python. Human Lab ports the maths to plain JavaScript and adds the rest. The
result is a person who runs in a browser tab from static files, with no build step and no backend, and who is described by
about 1 KB of JSON.

What you can use it for:

- **Games.** Steer a character with a direction and a speed, trigger actions, change the mood, point the gaze.
- **Simulations.** `lab.step(dt)` advances the person without drawing, at any fixed time step you choose.
- **Movement experiments.** Try gaits, actions and moods on different bodies, or register your own action.
- **Character design.** Build a person in the editor and keep the JSON.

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

![The editor of the first version: a portrait in the night light beside the face sliders](docs/media/editor.jpg)

The editor has eleven tabs: Body, Face, Skin, Eyes, Hair, Clothes, Expression, Pose, Actions, Animate, Light. WASD or the arrow keys
walk, Shift runs, Space jumps; drag to orbit, scroll to zoom. The recipe is at the bottom of the Light tab, with Copy and Load.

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

`create` also takes `webgl: true` (force WebGL 2), `world: false` (hide the studio), `hairQuality` (default 1; the editor uses 0.55 on touch
devices) and `onProgress`.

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
| `coef` | MHR identity shapes 0 to 44: 0–19 body, 20–39 face. The editor's sliders solve for these |
| `scale` | `height` in cm (145 to 205); `legs`, `arms`, `shoulders`, `hands`, `neck` from -1 to 1 |
| `hair.style` | `bald`, `buzz`, `crop`, `swept`, `curly`, `bob`, `long`, `pony`, `bun` |
| `clothes.top` | `bare`, `sports`, `fitted`, `long`, `swim`, `tee`, `tank`, `sweater`, `dress` |
| `clothes.bottom` | `none`, `cycling`, `leggings`, `shorts`, `denim`, `jeans`, `chinos`, `skirt` |
| `clothes.feet` | `bare`, `socks`, `trainers` |
| `clothes.pattern` | `plain`, `stripes`, `wide`, `block` |
| `hands.l`, `hands.r` | `relaxed`, `flat`, `open`, `fist`, `point`, `grip`, `pinch` |
| `expr` | Any of the 72 expression shapes, 0 to 1. A name without `_L` or `_R` drives both sides |
| `light` | `studio`, `daylight`, `night` |

#### Recording a clip

The Animate tab records movements, not pictures: there is no built-in video recorder or animation export. Because `step` is separate from drawing, you can capture frame by frame at an
exact rate, however slow the machine is. The clips on this page were made this way and joined with ffmpeg:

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

Clothes are entries in `site/js/wardrobe.js`; each piece is loaded the first time someone wears it. Underwear always
stays on, and only a male figure with a flat chest can go without a top; everyone else keeps the sports top.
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
- Tracking: [MediaPipe Tasks Vision](https://github.com/google-ai-edge/mediapipe) 1.5.0 with its Holistic and Face Landmarker models, Google, Apache 2.0.
- Rendering: [three.js](https://threejs.org) (MIT).

### Licences

Human Lab is under the [Apache License 2.0](LICENSE). What it builds on keeps its own terms:

| Material | Terms | Where |
| --- | --- | --- |
| MHR body mesh, shapes and rig (Meta), modified | Apache 2.0 | [`licenses/MHR-Apache-2.0.txt`](licenses/MHR-Apache-2.0.txt), also shipped as `site/data/MHR-LICENSE.txt` |
| CMU motion capture, retargeted in `site/data/motion.bin` | Free to use, also commercially; the motion data itself may not be resold | [mocap.cs.cmu.edu](http://mocap.cs.cmu.edu) |
| MediaPipe Tasks Vision and its models (Google), in `site/data/track/` and `site/js/track/vision_bundle.js` | Apache 2.0 | [`licenses/MediaPipe-Apache-2.0.txt`](licenses/MediaPipe-Apache-2.0.txt), also shipped as `site/data/track/MEDIAPIPE-LICENSE.txt` |
| Pictures of muscles and bones in `site/story/img/`, drawn from [BodyParts3D](https://github.com/Kevin-Mattheus-Moerman/BodyParts3D), © The Database Center for Life Science, modified | [CC Attribution-Share Alike 2.1 Japan](https://creativecommons.org/licenses/by-sa/2.1/jp/deed.en) | Credited at the end of the page |
| three.js | MIT | Loaded from jsDelivr, not part of this repository |

If you pass the site on, keep `site/data/CREDITS.txt`, `site/data/MHR-LICENSE.txt` and `site/data/track/MEDIAPIPE-LICENSE.txt` with it.
