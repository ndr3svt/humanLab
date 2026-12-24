# Human Lab

A realistic, complete human (face, hands, hair, clothes, shoes) that lives in a small 3D scene in the browser.
Built after a concept from Andres Villa Torres for Human Lab, towards parametric character creation for low-weight world
building for the web. Built with Claude Opus 5.6, December 2026.

Prototype for a game character. The body comes from Meta's open MHR model; everything else is code.

**Status:** a full body for women and men, a wardrobe, movement, twelve actions, six moods, and a live editor with JSON recipes.
Not built: push reactions and ragdoll.

## Run it

`site/` is static: serve it with any web server and open `index.html` (three.js 0.187.0 comes from jsDelivr).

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
| Hair | Ten choices from shaved to ponytail and bun. Bob, long hair and ponytail are simulated: they swing, and lie on the skin and clothes instead of passing through |
| Body | Skin for torso, legs and feet joined to MHR's head and arms without a gap, sculpted toes, male/female switch |
| Clothes | Simulated: T-shirt, loose tank, sweater, dress, jeans, chinos, two shorts, skirt, trainers. Close-fitting, drawn on the skin: sports top, tank, base layer, swimsuit, briefs, trunks, cycling shorts, leggings, socks |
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

```js
const track = await lab.animate();                       // loads the tracking code, not yet the tracker
await track.camera({ mirror: true });                    // live; 7.6 MB for the face, 13.7 MB more for the body, the picture stays on the device
const movement = await track.video(file);                // a whole MP4 or WebM file -> movement JSON
track.play(movement, { loop: true });  track.stop();     // needs no tracker, only the JSON
```

The recipe describes the person completely. It needs this code and `data/` to become a model again, and it does not
store dragged poses, position, the running action or the camera.

Clothes are entries in `site/js/wardrobe.js`; each piece is loaded the first time someone wears it. Underwear always
stays on, and only a male figure with a flat chest can go without a top; everyone else keeps the sports top.
The recipe keeps every choice, and `outfit()` in the same file works out what is really worn: a dress hides the trousers, and
they come back when it comes off. Older recipes with `bottom: 'briefs'` or `'trunks'` still load.

New actions are entries in the `ACTIONS` registry exported by `api.js`. Units are centimetres.

## Layout

| Folder | What it holds |
| --- | --- |
| `site/` | The page: `index.html`, plain ES modules in `js/`, generated data in `data/` |
| `pipeline/` | Python and C that turn the MHR and motion-capture files into `site/data/` |
| `tools/` | Local server and headless-Chrome screenshot scripts used for checking |
| `licenses/` | Licences of the material this builds on |

## Motion tracking

Everything is in `site/js/track/` and `site/data/track/`, and is only fetched when the Animate tab is used.

| File | What it does |
| --- | --- |
| `look.js`, `worker.js` | Runs MediaPipe in two workers side by side: face (478 points, 52 values) and body with hands (33 points, 21 per hand). On the processor, not the graphics card, where they would wait for the 3D scene 18 times per picture |
| `retarget.js` | Fits MHR's joints to the seen directions, within the joint limits. Body proportions of the filmed person do not matter |
| `face.js` | 52 face values to MHR's 72 expressions, gaze and head direction. Sides and leaks between values were measured with `tools/facecal.mjs` |
| `driver.js` | Blends the result into the living character. Parts that are out of view keep their own life; planted feet stay planted |
| `movement.js` | The movement file: JSON, version 1, 30 frames per second, about 11 KB per second |

Limits: one person, one camera. Depth is estimated, so an arm hidden behind the body is a guess. Meta's SAM 3D Body gives MHR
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

Speed: 65 to 66 fps on WebGPU in Andres' browser (standing, clay view, night light). The checks below ran on a two-core machine
without a GPU.

| Check | Result |
| --- | --- |
| JavaScript body against Meta's model, 20 random poses | at most 0.011 cm apart |
| Drift of a planted foot: idle, walk, run, turn, stop, step | at most 0.80 cm |
| Lowest point of the shoe soles, same movements plus five actions | at most 0.28 cm below the floor |
| Recipe saved and loaded again, 6 random people | identical |
| Male to female and back, 20 random people | identical |
| Simulated hair points below the skin while walking, running, stopping and crouching, 6 outfits | at most 0.55 %, deepest 2.2 cm |
| Time to read one 640 px picture, two-core machine without a GPU | face 21 ms, body and hands 100 ms (was 622 ms for both on the graphics path) |
| Tracking maths alone, points made from known poses | 0.1 to 3 degrees per bone |
| Tracking a 7 s film of our own character (wave, walk, turn, jump), mean error | torso 5, legs 8 to 10, upper arms 10, forearms 16, hands 20 degrees |
| Planted feet while that movement plays, on two body sizes | at most 0.49 cm drift, 0.05 cm below the floor |
| Barefoot: drift / lowest point of the sole | at most 0.80 cm / 0.05 cm below the floor |

## Credits

- Body mesh, shapes and rig: [MHR](https://github.com/facebookresearch/MHR), Copyright Meta Platforms, Inc., Apache 2.0.
  **The mesh was modified:** cropped, split, membranes removed, weights reduced to four per vertex and quantised.
- Motion: retargeted from the [CMU Graphics Lab Motion Capture Database](http://mocap.cs.cmu.edu), BVH conversion by
  B. Hahne ([una-dinosauria/cmu-mocap](https://github.com/una-dinosauria/cmu-mocap)). The data was obtained from
  mocap.cs.cmu.edu; the database was created with funding from NSF EIA-0196217. Free to use, also commercially, but the
  motion data itself may not be resold.
- Tracking: [MediaPipe Tasks Vision](https://github.com/google-ai-edge/mediapipe) 1.5.0 with its Holistic and Face Landmarker models, Google, Apache 2.0.
- Rendering: [three.js](https://threejs.org) (MIT).
