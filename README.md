# Human Lab

[![three.js 0.187.0](https://img.shields.io/badge/three.js-0.187.0-2f4a6d)](https://threejs.org)
![ES modules, no build step](https://img.shields.io/badge/ES_modules-no_build_step-2f4a6d)
![WebGPU, WebGL 2 fallback](https://img.shields.io/badge/WebGPU-WebGL_2_fallback-2f4a6d)
[![Licence: Apache 2.0](https://img.shields.io/badge/licence-Apache_2.0-2f4a6d)](LICENSE)

![Close-up of a face in the night light, blue from the left and orange from behind](docs/media/hero-night.jpg)

> **This is the `air-realism-living-body` branch.** It goes on from `airy-realism-enhanced`, which stays as it was, with the ten steps of the roadmap in
> [issue #8](https://github.com/ndr3svt/humanLab/issues/8). Everything, physics included, still runs live in one browser tab from static files.
> Nothing is installed and nothing is sent anywhere.

| ![A woman doing a squat, a push-up and a jump, below each the same moment as working muscles, and beside them a man's bent arm with 1 and with 10 kilos in the hand](docs/media/alive-effort.jpg) |
| :---: |
| The same moments as skin and as muscles, brighter the harder they work. On the right one arm with 1 and with 10 kg |
| ![Base layer and tank before and now: painted on the skin, and as knit with folds at armpit, waist and wrist](docs/media/alive-clothes.jpg) |
| Tight clothes were painted on the skin. Now they are knit that stretches |
| ![Standing, walking, running, squatting, jumping, push-ups, curls, a side bend and raised arms, each from the same camera](docs/media/alive-moves.jpg) |
| All test movements, taken by `tools/moves.mjs` |

### Calm feet, yoga, and muscles with the face on

Next to [Human in Motion](https://human-in-motion.ai) (© 2026 eichiyorozu), which works with the same ideas, movement here still looked jittery. Both pages were filmed the same way and compared picture by
picture ([issue #13](https://github.com/ndr3svt/humanLab/issues/13)). Only films of that page were used, nothing was taken from it. The solver was not the problem, what surrounds it was. "Before" is commit `35af3e9`, measured with the same scripts.

| ![Tree, chair, three warriors, triangle, downward dog and a lunge, each as skin and below it the same moment as muscles at work](docs/media/steady-yoga.jpg) |
| :---: |
| Eight of the new movements, as skin and as muscles. Every one is solved so that the floor alone carries the body |
| ![Muscles before: too large for the body, red like plastic, no face. Now: they lie under the skin, face, hands and feet stay, and a thin line shows where the body ends](docs/media/steady-muscles.jpg) |
| Show: Muscles, before and now. On the left of each pair the default woman, on the right the default man |
| ![Three charts. A heel is braked with 16 g before and with 5 g now. The worst knock of a knee or foot falls from between 115 and 460 millimetres to between 17 and 53. Cloth at 45 pictures a second is about one and a half times as uneven as at 60, before up to three times](docs/media/steady-knocks.png) |
| How evenly people move, before and now |
| ![Three charts. How hard the head is pushed in a walk: before with jolts of up to 1.4 g at every heel that lands, now a slow wave below 0.2 g, like in Human in Motion. Hips and ribs used to tilt together as one board, now they tilt against each other. The hardest push of the head falls from between 1.6 and 4.3 g to between 0.2 and 1 g](docs/media/steady-head.png) |
| How the head rides on the body, before and now. "Before" is here commit `f7a424c`, when the feet were calm already |

| What was wrong | Now | Before → now |
| --- | --- | --- |
| Feet were stopped, they did not land | Walk and run solved again: the foot slows down evenly and arrives slowly | The hardest a heel is braked, on five bodies: 19 to 21 → 4 to 6 g in a walk, 21 to 23 → 9 to 14 g in a run. Forces no floor could give: walk 3.1 → 0.9 % of the body weight, run 6.2 → 1.9 % |
| A knee flipped 30 times a second in every stop, feet snapped into place | The layer that holds feet on the floor is new (`feet.js`). Each foot carries one offset from the solved movement: under load it takes up what would slide, in the air it fades. The last step of a stop is timed | Worst knock of a knee or foot: walk 144 → 19 mm, run 115 → 31, stopping from a run 405 → 33. Knocks over 60 mm in ten minutes of steering at random: 1,044 → 0 (`tools/knock.mjs`) |
| The head whipped: the whole back rocked from the hip as one stiff piece, and the neck bent to and fro to keep the head level | The solver carries the head as quietly as it can, and hips and ribs tilt against each other, as people's do. The back leans with the speed, not with the step; braking, leaning and turning begin softly. The neck is a gimbal: soft, without a stop, and the head nods against its own rise and fall | Push on the head, forward and back, on five bodies: walk 0.56 to 0.62 → 0.08 to 0.09 g (Human in Motion: 0.07), run 0.63 to 0.67 → 0.07 to 0.13 g. Hardest push when starting and stopping 2.0 → 0.5 g, between walk and run 3.2 → 0.6 g (`tools/head.mjs`) |
| Exercises began with speed already in them, and the trunk took the jolt of every foot and hand that landed | They begin and end at rest, and the head is carried quietly there too | Hardest push on the head: squat 2.5 → 0.2 g, lunge 2.7 → 0.5, push-up 3.6 → 0.9, warrior two 4.3 → 0.8. Going to the stool and sitting down 12.6 → 0.7 g |
| In a run the knees went through each other | The solver lets them pass with a little air between them | From middle to middle at least 8.7 to 9.7 → 12.0 to 12.7 cm, on people of 160 to 190 cm |
| An exercise begun out of a walk started in the middle of a stride | Whoever still walks comes to rest first, with the feet beside each other | Worst knock 454 → 44 mm, for a jump 713 → 53 (`tools/begin.mjs`) |
| Another person hung in the air at first, or stood in the floor | Hips count in the new leg length at once | First picture: 15.5 cm above the floor → 0.6, or 10.4 cm in it → 0.1 |
| An invisible wall 4.3 m from the middle | The floor goes along, and the furniture turns up again where the person is. Actions tab, Move: Walk, Run, As they like | 3 s → as long as one likes |
| Cloth was not drawn between two steps | The page keeps the last two states of clothes and hair, each with the skeleton it belongs to, and draws between them | Unevenness of a tight top in a run at 60 pictures a second 1.8 → 1.2 mm, at 45 5.0 → 1.6 (`tools/even.mjs`) |
| Trousers turned inside out in a deep bend, shorts came through a tight top at the hip | In a fold cloth touches both halves of the limb. What lies under another layer is drawn flat on the skin | 13 outfits at their worst moment: 1.2 → 1.0 % of the points under the skin, on average |
| The skin passed every knock on | Soft parts and folds give way evenly, everything on show moves in every picture | Largest jump of a point apart from the bones: walk 4.5 → 2.2 mm, run 8.0 → 2.0, stop 6.0 → 2.3 |
| Muscles were too large for the body | They lie under the skin of every build (`pipeline/anatomy/under.mjs`), flesh takes light like skin does. Face, hair, hands and feet stay on | 16 → 0 % of their points outside the skin, the furthest 6.2 → 0 cm |
| Too little to do | Tree, chair, warrior 1 to 3, triangle, downward dog, a sun salutation; lunges, standing on one leg, on tiptoe. Every second time with the other leg | 5 exercises and curls → 16 and curls |
| Sixty crisp pictures a second look like a row of feet | Motion blur, as strong as a camera's. Light tab, View (`shutter.js`) | |

Not done: cobra and child's pose, because the solver knows soles and palms but not belly and shins; head- and handstands, because a loose top would fall over the chest. A tight top still bridges the hollow of the back, by up to
2.3 cm. The heel lands in a run with 9 to 13 g, hardest on small people (goal: below 10). Whoever turns sharply in
a run still has 1.7 g on the head, which is the turn itself: nobody would run it that tight.

### What people said, and what changed

The first feedback on this branch, from the page itself, from Reddit and from [issue #9](https://github.com/ndr3svt/humanLab/issues/9). Every problem was reproduced and measured first. "Before" is
commit `26d2b35`, measured with the same scripts.

| ![Ten people before, below them the same ten now](docs/media/living-faces.jpg) |
| :---: |
| The default man and woman and eight random people, before (top) and now (bottom), from the same camera |
| ![Noses from below, from the front and from the side, before and now](docs/media/living-noses.jpg) |
| Noses had no openings and only round shapes. Now they have nostrils, a back with edges and a tip that differs from person to person |
| ![Nine poses set with the handles](docs/media/living-poses.jpg) |
| Poses set with the handles of the Pose tab alone |

| Said | Now | Before → now |
| --- | --- | --- |
| Body and clothes shake | One clock with fixed steps of 1/60 s for body, clothes and hair; walk and run solved again so that the upper body only takes slow waves; the head is held level (`clock.js`, `motion.js`) | Head in a walk nods 5.3 → 1.5°, tilts 11.3 → 3.3°. At uneven frame times it was drawn 15.1 → 2.6 mm from where it belongs, in a run 38.5 → 3.6 mm |
| Poses twitch when pulled too far | One solver for the whole body, which comes to rest (`pose.js`) | 0 mm of movement in 10 s in nine poses on three bodies |
| Feet do not hold on to the floor | Feet stay where they landed in starts, stops and slow steps | One foot slid 45 → 2.4 cm in a slow walk, 21 → 2.6 cm in a walk, 30 → 16 cm when turning round, where it swivels on the ball |
| More to hold on to in poses | Fourteen handles: head, gaze, chest, back, hips, turn, hands, elbows, knees, feet. Hands, hips, back and head rest on the floor | Fold, downward dog, roll down, sitting, lying and leaning work at 152, 172 and 196 cm |
| Torn shorts, skin like clay (issue #9) | The levels of a pattern were put in the wrong order. After sewing every piece is checked. Instead of clay, whoever may not be bare gets a plain top | 12 → 0 torn of 36 fittings |
| Faces like a cartoon | Proportions follow measured people, noses and jaws have edges, and faces differ more. Face tab, Edges | See `tools/faces.mjs` below |
| Skin and eyes | Iris with depth, vessels in the white, pores, fine hair on the forearms | 238 KB less to load |
| The editor gets in the way | Eyes and fidgeting rest while a slider is used. An action chosen while sitting stands up first | |
| Skin shows through clothes | Covered skin is left out while the body is being changed | In 42 slider ends 0 after letting go; while the slider is still held, 5 of them show up to 1.9 % of the covered skin |
| Sets of people for a game | People tab: make up to 32, look through them, keep the good ones, change any of them, save all in one JSON file | |

Not done: one foot tucked behind the other knee in the standing fold. None of this has been timed on a graphics card.

What was new compared with `airy-realism-enhanced`:

| Step | |
| --- | --- |
| **1. Stance** | Shoulders sink with hanging arms and are now at the height measured in people. An upright stance, smooth curves between poses, a round neckline, a soft shadow on the floor |
| **2. Measuring** | `pipeline/measure.mjs` prints how close movement and body come to people, `tools/moves.mjs` photographs every test movement from fixed cameras |
| **3. Movement** | Walk and run are solved: poses and the forces under the soles together, so that the floor alone carries the weight. They fit bodies from 145 to 205 cm. Starting, stopping and turning are still blended |
| **4. Tight clothes** | Sports top, tank, base layer, cycling shorts and leggings are cut smaller than the body and stretch over it. Folds in every fabric run across the squeeze. The swimsuit is still painted |
| **5. A finer body** | Torso and legs with 16,645 points instead of 4,217. Kneecaps, shins, collarbones and tendons stand out. The default woman's hips are still about 3 cm wider than the average |
| **6. Muscles and bones** | 84 muscles a side share the load of every pose, live. Actions tab, Show: Muscles or Bones, with bars for the ones that work hardest |
| **7. Shape under load** | A muscle that works draws together, on any body. The slider "Muscle shapes" sets how much shows |
| **8. Soft parts** | Belly, thighs, calves and other soft places lag behind and hang the way the body is turned. Calf and thigh stop where they meet. Breath moves belly and ribs |
| **9. Skin and light** | Paler where it is stretched, creased where it folds, redder at knees, elbows and heels. After effort warmth, sweat and deeper breath. A grey room |
| **10. Exercises** | Squats, a jump, push-ups, curls with 1, 5 and 10 kg, side bends and arms up, all from the same solver |

There is more to do in every frame, yet it is shorter in ordinary clothes: on a two-core machine without a graphics card 22 to 48 ms instead of 36 to 56 with T-shirt, jeans and trainers, because page and physics
now work at the same time. The new knitwear costs more than the painted clothes did, 18 to 27 ms instead of 16 to 18.

What earlier branches had already added:

| ![Six heads: copper waves, a black bob from the side, long blond hair in the wind, a ponytail, coils, short hair with stubble](docs/media/enh-hair.jpg) |
| :---: |
| ![Four people in a wool coat over a hoodie, a denim jacket, a cardigan over a blouse and a zip hoodie](docs/media/enh-clothes.jpg) |
| ![Three portraits of invented people as photos, each with the person made from it beside it: the same face, skin and hair colour](docs/media/enh-photo.jpg) |
| A face from a photo: on the left of each pair the picture (invented people, rendered), on the right what the page made of it. The hairstyle was chosen by hand |

| Free patterns | The exported file in Blender |
| :---: | :---: |
| ![A cape on a long sleeve, a dress grown from a T-shirt, flared jeans and a roll neck](docs/media/enh-patterns.jpg) | ![A woman in a denim jacket over a striped shirt, standing, walking and running, rendered in Blender](docs/media/enh-file.jpg) |

- `airy-realism-enhanced`: hair drawn at its real thickness and styled with brushes, handles that move face and body the way people differ, 21 garments in 13 fabrics, hands, nails and teeth, patterns
  one can change freely, a neural cloth solver to try, a 3D file, a face from a photo.
- `airy-realism`: clothes sewn from patterns and simulated, hair as elastic strands, sculpting, make-up, gaze that follows the pointer, soft shadows.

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
- **Character design.** Build a person in the editor and keep the JSON, or take the person to another program as GLB.

**Status:** a full body for women and men, a wardrobe, movement, 27 actions, six moods, working muscles, motion tracking from a camera or a video, a face from a photo, export as GLB, and a live editor with JSON recipes.
Not built: push reactions and ragdoll, solved starts, stops and turns.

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
| Clothes | Sewn from patterns and simulated: tops, dresses, trousers, shorts, skirts, jackets and coats in thirteen fabrics, tight ones in stretch knit, and whatever is drawn on the pattern sheet. Drawn on the skin: swimsuit, briefs, trunks, socks |
| Shaping | Sculpting on one connected skin, handles that know how people differ, hands, nails and teeth, make-up, a face from a photo |
| Motion tracking | Face, body and hands from a camera or a video file, fitted to MHR's joints and 72 expressions; recorded movements that play on any person |
| Movement | Walking, running, exercises and yoga solved so that the floor can carry them, feet that stay planted, hand reach, gaze, breathing, actions and moods |
| Under the skin | 84 muscles a side that share the load of every pose, soft parts that swing, folds where limbs meet, exertion that shows on the skin |
| Character creation | Sliders in real measurements, recipes of 1 to 2 KB per person, the editor and the game API |
| Other programs | A GLB file with skeleton, textures, hair cards and movements, made in the tab |

**Other outside pieces:** walk, run and most actions go back to CMU motion capture recordings, muscles and bones come from BodyParts3D, Google's MediaPipe finds the points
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
lab.update(dt);                // every frame, dt in seconds: the same clock as in the editor, however fast the frames come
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

Under the skin: `lab.human.inside('muscles')`, `'bones'` or `null`. `lab.human.effort.act` holds how hard every muscle works, from 0 to 1, right and left in turn.

Only the eyes: `lab.glance([x, y, z])`, and `lab.glance(null)` to give them back. Wind and gravity act on cloth and hair:
`lab.human.clothes.set({ wind: [200, 0, 50], gravity: 1 })`, in cm/s.

### Actions

`lab.actionList()` returns these. `play(id)` returns `true` or the reason it cannot start.

| Id | What happens |
| --- | --- |
| `jump` | Jumps off both feet, forwards if `setMove` gives a direction; refuses at a run |
| `sit`, `stand` | Walks to the stool and sits; gets up again |
| `pickup`, `putdown` | Walks to the mug and takes it; puts it down |
| `drink` | Drinks; needs the mug in hand |
| `wave`, `point` | Right arm; needs a free hand |
| `talk` | Gestures and moves the lips, without sound |
| `squat`, `pushup`, `sidebend`, `armsup` | Three squats, four push-ups with the way down and up again, two side bends, both arms up |
| `curl1`, `curl5`, `curl10` | Curls with 1, 5 or 10 kg in each hand |
| `lunges`, `oneleg`, `tiptoe` | Two lunges, left and right; standing on one leg; up on tiptoe |
| `tree`, `chair`, `warrior1`, `warrior2`, `warrior3`, `triangle`, `dog` | Yoga poses, held for about five seconds. `play` with the same id again, or walking away, ends them sooner. Every second time with the other leg |
| `sun` | A sun salutation: arms up, fold, plank, down, downward dog and back |

Walking, running, turning and stopping are not actions: they come from `setMove`. Whoever still walks comes to rest before an exercise begins.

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
| `face` | How hard the edges of a face are: `edges` and `nose` from 0 (soft) to 2.2 (carved), `tip` of the nose from -1 (narrow) to 1 (broad), `holes` (nostrils) from 0 to 1.8 |
| `sculpt` | What was shaped by hand, per part (`head`, `body`, `arms`, `feet`): moved points as compressed text. The editor writes it |
| `makeup` | Amounts from 0 to 1 (`base`, `blush`, `contour`, `light`, `shadow`, `shimmer`, `liner`, `wing`, `kohl`, `mascara`, `lip`, `gloss`, `nails`, `nailGloss`) and colours (`blushColor`, `shadowColor`, `shadowDeep`, `linerColor`, `lipColor`, `nailColor`) |
| `hair.style` | `bald`, `buzz`, `crop`, `swept`, `curly`, `coils`, `bob`, `long`, `waves`, `pony`, `bun` |
| `hair` | Also `length`, `volume`, `density`, `curl`, `clump`, `frizz`, `front` (off the face), `stiff`, `hold`, `side`, `tie`, `grey`, `color`, `roots`, `gloss`; `brush` holds what was combed, cut and tinted, per style, as compressed text |
| `flesh` | `muscle` (0 to 2: how clearly muscles and bones show), `soft` (0 to 2: how far soft parts swing) |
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
| `light` | `studio`, `grey`, `window`, `daylight`, `golden`, `night` |

A set of people from the People tab is `{ "version": 1, "people": [recipe, …] }`. In a game: `lab.load(set.people[i])`.

### Recording a clip

The Animate tab records movements, not pictures: there is no built-in video recorder. Because `step` is separate from drawing, you can capture frame by frame at an
exact rate, however slow the machine is. Create the person with `physics: 'sync'` for that, so that the clothes belong to exactly these moments. The two clips at the top were made this way and joined with
ffmpeg:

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
stays on. Without a top (`bare`) a male figure with a flat or a muscular chest is shown as it is; anybody else gets a plain top drawn on the skin,
and the page says so. What counts as flat is measured on the body itself, sculpted or not (`flat()` in `human.js`).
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
| `site/js/ui/` | What the tabs show: Sculpt, Makeup, Hair, Clothes with the pattern sheet, hands, photo, sets of people and 3D file; the axes and the ruler |
| `pipeline/` | Python and C that turn the MHR and motion-capture files into `site/data/`; `physics/` is the C behind `physics.bin`, `mesh/` that behind `mesh.bin`, `solve/` finds the movements, `anatomy/` fits muscles and bones into the body |
| `tools/` | Local server and headless-Chrome screenshot scripts used for checking |
| `docs/media/` | Pictures and clips in this README |
| `licenses/` | Licences of the material this builds on |

## Movement, muscles and flesh

**Movements the floor can carry.** Walk, run, squat, jump, push-up, curls, side bend, raised arms, lunges and the yoga poses come from a solver that runs in Node, beforehand (`pipeline/solve/`). It looks for the poses *and* the
forces under soles and palms at the same time: nothing but the floor pushes the body, only where it is touched, and what carries does not slide. Walk and run start from the CMU recordings and are drawn towards
averages of many people. The exercises grow out of a few key poses, without a recording. Distances grow with the length of the legs and times with its square root, so one solution fits people from 145 to 205 cm.
Together with the recordings this is 172 KB. The page draws a smooth curve through the poses.

**Yoga** is said the way a teacher would say it (`solve/asanas.mjs`): at which second which foot stands where, how far a knee bends, what the arms do, what stays level. The solver finds everything in between. What differs from
body to body is worked out on the page: where a sole rests on this thigh, palms that meet, hands that arrive on the floor. A pose is held for about five seconds and left the way it was entered.

**Feet** keep the solved movement and one offset from it (`feet.js`). While a foot bears weight the offset takes up what would slide, in the air it fades, and nothing is ever switched. Steering bends the path of the body, and the
last step of a stop is as long as it has to be for the feet to come together. The floor has no end: the page counts from a new middle every few metres.

**The head** rides on the body as on a gimbal. What the legs do is used up on the way through hips, back and neck: the solver pushes the head as little as it can, and lets hips and ribs tilt against each other by 5° to the front
and 10° to the side. On the page the neck takes out most of what is still quick, on a soft spring without a stop (`motion.js`, `lookAt`). Slow turns and bends arrive a little later, and the chin goes down by half a degree for every
centimetre the head goes up, so that the eyes keep to one spot a good metre ahead, as people's do.

**Effort, in every frame.** Pose, speed, the floor and the weights in the hands give the load on 18 joints. 84 muscles a side share it so that the total effort is smallest, each between nothing and all it has.
What they did in the last half minute adds up to exertion: deeper breath, warmer skin, sweat.

**Shape.** All of this happens on the model's own mesh, before anything is drawn, dressed or touched, so skin, shadows, clothes and hair follow by themselves, on any recipe:

| Step | Where |
| --- | --- |
| Where the weight of a body sits | `mass.js` |
| How hard every muscle works | `effort.js` |
| Muscles that swell, soft places on damped springs, limbs that stop where they meet, breath | `flesh.js` |
| The fine mesh of torso and legs (16,645 points), carried by the coarse one | `fine.js` |
| Expressions, pose shapes, light from the bent shape, how much the skin is stretched | `posed.js`, WebAssembly from `pipeline/mesh/mesh.c` |
| Muscles and bones to look at, 1.4 MB, fetched the first time | `anatomy.js`, fitted into the body and under its skin by `pipeline/anatomy/`. The skin that stays on ends in a torn line (`skin.js`), of the rest a thin outline is left; of somebody from a photo neither face nor outline is shown |
| What moves fast is drawn soft, as a camera would see it | `shutter.js` |

Limits: starting, stopping and turning are blended from walk and stand, not solved, and sitting, picking up, drinking and talking are still recordings. Effort is an estimate from textbook muscles, not a
measurement, and gives no numbers for a real person. The surface answers to it by a rule of thumb, not by a simulated volume.

## Clothes and hair

Both live in one Web Worker (`site/js/cloth/worker.js`) and one WebAssembly file of 91 KB, so the page keeps drawing while they compute. The page
sends the posed skin and gets back cloth and hair guides. While the page builds and draws one picture, the worker is already busy with the next, so body and clothes are always of the same moment. Both take steps of 1/60 s. What is on show lies between two of them, for the body as for clothes and hair, so any rate of pictures
looks even. On a computer that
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
| How it looks: weave, seams, folds that run across the direction in which the cloth is squeezed, as high as the cloth that has to go somewhere; three light paths through each hair | `cloth/material.js`, `hair/strands.js`, `gfx.js` |

Why clothes stay on:

- Every piece starts around the body at its real size. Cloth goes around an oval in equal lengths, and a wide skirt starts in even flutes. For a
  quarter of a second it is stiff and slow, until its threads have found their length. Then it falls.
- Arms hang beside the body. How far they are held out is measured on each person and outfit (`restArms` in `human.js`).
- A sleeve and the chest beside it each keep to their half of the gap between arm and body.
- An arm is always inside its sleeve, a leg inside its trouser leg. Collisions alone do not ensure that: a fast arm slips through between two points of the cloth, and then the skin holds the sleeve on
  the wrong side for good. So the solver measures how far each piece of a sleeve has turned round the arm, and every point has to stay on its own side of the arm's middle, seen from there.
- Where a limb is folded far, cloth touches both halves of it. What lies under another layer is drawn flat on the skin there.
- Cloth at rest is calmed, moving cloth is not: a point that is held still while its neighbours move makes a tooth or a hole.
- Where cloth has been pushed through itself, its own repulsion pauses there until it has come loose.
- Tight clothes are cut to the body itself and then made 5 to 14 % smaller, and the knit makes up for it by stretching. They slide a little, and find back to their place within a second.
- If a limb moves more than a hand's breadth in one frame, the poses in between are worked through. After a bigger leap, as when a recording is
  scrubbed, the person is dressed again.

- What lies on top of another piece of the same garment, like a cape on a shirt, rests on it as on a garment underneath. If it comes out tangled, it is
  put on again in a slightly different way, up to four times, and the best is worn.

**NeDO, an experiment.** Clothes tab, Solver. The Neural Deformable Optimizer is a network of about 29,000 numbers (118 KB) that finds the folds on the graphics card. It needs
WebGPU, runs in the same worker and is only loaded when it is chosen. Our own core still finds what the cloth touches, so both start every frame from the same places and speeds and
can take turns, for example ours while the person moves and NeDO when they stand. If it cannot run, ours carries on and the tab says why.

`pipeline/physics/build.sh` rebuilds the WebAssembly with clang. Nobody needs it to use the page.

Limits: cloth is about 3,500 points per piece, tight ones 1,250 to 2,300, so folds narrower than 4 cm are drawn, not simulated. Hair does not push cloth. Hands press on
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
`export_motion` and `test_motion.mjs` (foot drift and floor contact). Solved movements: `solve/gaits.mjs`, then `solve/moves.mjs` with a name, for exercises as for yoga (`pushup` before `pushdown` and `dog`), then `solve/build.mjs`, which packs
`motion.bin`. They need Node only and take a few minutes. Muscles and bones: `anatomy/fit.mjs`, `carry.mjs`, `under.mjs` and `flesh.mjs`, with the STL files of BodyParts3D and meshoptimizer. For reading photos: `ways` turns ICT-FaceKit's scans into
more face shapes, `foreign` finds out where our face lies on people from another program, and `marks` learns the tracker's mistakes from the pictures of `tools/marks.mjs` and `tools/foreign.mjs`.
`squeeze` compresses the `.bin` files last; the page unpacks them. Needs numpy, scipy, torch, numba, opencv, trimesh, embreex and gcc.

## Checked

Speed: a much earlier version ran at 65 to 66 fps on WebGPU in Andres' browser (standing, clay view, night light). This branch has **not been timed on a graphics card
yet**, and NeDO has only run in full precision on a software card. The checks below ran on a two-core machine without a GPU. Photos of real people have not been tried:
the numbers for photos come from pictures of invented people.

| Check | Result |
| --- | --- |
| **New in this branch, next to people** (`pipeline/measure.mjs`; the same script on `airy-realism-enhanced` in brackets) | |
| Force that no floor could give, share of the body weight | walk 0.9 % (7.2 %), run 1.9 % (51.5 %, goal below 5), jump 1.0 %, other exercises, yoga and balance at most 2.0 % |
| Soles on the floor in a walk: left, right, both, neither | 59, 57, 16 and 0 % of a stride (47, 43, 0 and 9 %); people: about 60, 60, 20 and 0 % |
| The same in a run | 32, 32, 0 and 36 % (19, 12, 0 and 69 %); people: 35 to 40 each |
| Knee when the heel lands | bent by 9 to 10° (24 to 30°); people below 10° |
| Drift of a planted foot, people from 145 to 205 cm walking straight on | at most 0.16 cm (1.60 cm) |
| Tip of the shoulder against people of the same size (ANSUR II) | woman 1.4 cm too high (5.5), man 0.5 cm too low (3.3 too high) |
| Points on torso and legs | 16,645, 1 cm apart (4,217, 1.9 cm) |
| Calf inside the thigh with the knee bent by 117°, forearm inside the upper arm at 143° | 0.1 cm each (3.8 and 4.0 cm) |
| Upper arm at a right angle with 1 and with 10 kg | 33.4 and 34.7 cm around, volume 2.6 % larger, biceps at 17 and 60 % |
| Data before the first picture | 31.1 MB (31.2 MB), muscles and bones 1.4 MB more when they are asked for |
| Head and clothes at 144, 60, 30, 20 and uneven frames per second (`tools/steady.mjs`) | walking off by at most 3.9 mm on average; whoever stops or goes over into a run may do so half a stride earlier or later. The page itself always moves in steps of 1/60 s, so nobody sees it there |
| Feet in eight kinds of steps (`tools/ground.mjs`) | lowest 0.09 cm under the floor; the lower foot at most 0.3 cm above it (before 2.3) |
| Nine poses and handles held at their limits, on three bodies (`tools/poses.mjs`) | at rest after at most 2.5 s, at the limits after 3.5 s, and then nothing moves any more (before, one of 27 crept by 5 mm in ten seconds); skin pressed at most 1.2 cm into the floor, 2.2 cm at the limits. Sitting, lying and leaning tried from seven moments of idling: the right way up in 63 of 63 |
| Shorts at the ends of height and leg length, 36 fittings (`tools/fit.mjs ends`) | none torn; waistband front and back at most 1.6 cm apart |
| Faces of 240 random people against published measurements (`tools/faces.mjs`), men and women in mm | nose width 37.1 and 32.9 (published 36.6 and 31.2), lower face 67.4 and 64.4 (66.8 and 66.0), mouth 53.4 and 49.1 (51.1 and 47.3), lips 15.0 and 14.6 high (13.1 and 11.8) |
| Skin through clothes while a body slider is dragged (`tools/through.mjs`) | 42 slider ends in three outfits: none after letting go; while still held 9 show between 0.5 and 1.9 % of the covered skin, at most 0.70 cm outside (before 5, 0.63 cm) |
| Does anything jump? Worst knock of a knee or foot, five bodies from 145 to 205 cm (`tools/knock.mjs`), before in brackets | walk 19 mm (144), run 31 (115), start and stop 17 (213), stop from a run 33 (405), turn round 30 (254); ten minutes of steering at random 53 (435), and none over 60 (1,044) |
| How quietly the head rides, the same five bodies (`tools/head.mjs`); before the head had a gimbal in brackets | pushed forward and back in a walk with 0.08 to 0.09 g (0.56 to 0.62), in a run 0.07 to 0.13 g (0.63 to 0.67). Hardest push: start and stop 0.5 g (2.0), between walk and run 0.6 (3.2), stop from a run 0.6 (2.6), a sharp turn in a walk 1.0 (2.5), in a run 1.7 (4.1). Ribs tilt against hips by 5.1 to 5.6° to the front (1.5 to 1.7) and 9.7 to 10.7° to the side (7.0 to 7.7); people: 4.7 and 13.0 |
| How hard a heel is braked as it lands, the same five bodies | walk 4.4 to 6.0 g (19 to 21), run 9.4 to 13.0 g (21 to 23) |
| Every action begun while standing, walking and running, at eight moments of a stride (`tools/begin.mjs`) | standing at most 34 mm, out of a walk 53, out of a run 41 (before 174, 713 and 509) |
| Unevenness of cloth in a run at 60 and at 45 pictures a second (`tools/even.mjs`) | tight top 1.2 and 1.6 mm (1.8 and 5.0), dress 4.4 and 6.4 mm (4.1 and 8.4) |
| Another person, or a slider for the height: the lowest foot in the very first picture | 0.6 cm above the floor or 0.1 cm in it (15.5 above, 10.4 in it) |
| Muscles outside the skin, share of their points and the furthest | none (16 %, 6.2 cm) |
| The page on WebGPU, which allows less than WebGL (`tools/gpu.mjs`) | 102 surfaces: at most 11 of 16 values from points to pixels, 8 of 8 buffers, 13 of 16 textures, no errors |
| **Checks from before.** Those with \* have not been repeated in this branch | |
| JavaScript body against Meta's model, 20 random poses \* | at most 0.011 cm apart |
| Drift of a planted foot: idle, walk, run, turn, stop, on flat ground and over a step (`pipeline/test_motion.mjs`) | at most 0.53 cm, 0.76 cm when turning on the spot |
| Lowest point of a shoe, same movements | at most 0.09 cm below the floor |
| Leaps between two frames at 60 per second, all movements of the older branch \* | hands at most 14 cm (before 51 cm, where the reach for the mug changed), feet 16 cm, as fast as they swing at a run |
| Standing on the edge of the platform, 60 random places \* | comes to rest everywhere, no joint moves more than 0.02 cm per frame; before, the legs stepped on the spot for ever in 16 of them |
| Recipe saved and loaded again, 6 random people \* | identical |
| Male to female and back, 20 random people \* | identical |
| Time to read one 640 px picture, two-core machine without a GPU \* | face 21 ms, body and hands 100 ms (was 622 ms for both on the graphics path) |
| Tracking maths alone, points made from known poses \* | 0.1 to 3 degrees per bone |
| Tracking a 7 s film of our own character (wave, walk, turn, jump), mean error \* | torso 5, legs 8 to 10, upper arms 10, forearms 16, hands 20 degrees |
| Planted feet while that movement plays, on two body sizes \* | at most 0.49 cm drift, 0.05 cm below the floor |
| Clothes on thirteen outfits, three with an outer layer, three with tight knit: stand, walk, run, stop, wave (`tools/physics.mjs`) | solver never failed; necklines moved at most 2.9 cm, a hood 4 cm; 0 to 4.8 % of the points lay more than 0.35 cm under the skin at the worst moment, the deepest 3.9 cm |
| Is every limb inside its clothes? Ten random people walk, run, sit, wave and pick things up for 20 seconds at uneven frame rates (`tools/inside.mjs`) | solver never failed in 8,432 frames; with long sleeves and legs 2.2 % (before 2.7 %) of the rays from the middle of a limb find no cloth, where a cuff rides up |
| Clothes and hair on fourteen outfits, body held still \* | 99 % of the points move less than 0.6 mm per frame, the most restless one 5 mm |
| Twenty-four random people, dressed and standing (`tools/fit.mjs`) | every neckline, sleeve and hem goes around the right limb; necklines at most 0.3 cm to one side; sleeves end 0.6 cm before to 2.0 cm past the wrist joint; no arm more than 0.3 cm inside the body. Eight people had a piece that crossed itself in a few places when it was sewn (both as in the version before, on the same machine) |
| Six minutes of random movement, 18 people in random outfits, 15,122 steps \* | solver never failed |
| A new piece grown from every one of the 675 edges of 21 garments, sewn on and walked in \* | 591 are worn without a failure, 84 edges are too short and the page says so. 56 of the new pieces lie in a tangle, and the page warns of it |
| Hair \* | with the body held still it trembles by less than 0.01 mm (median); single hairs beside a collar by up to 2.3 mm. When the head leaps it grows no longer than 1.2 times its length |
| Ten hairstyles with three settings each, on a woman and a man (`tools/hair.mjs`) | every strand is drawn at its own length (a bun was invisible, because its strands had none); at most 0.11 % of the hair lies outside the box in which light is followed (before 3.5 %, bright below a hard line). Styles changed faster than they can be combed: no strand gets longer; before, up to 4 times its length |
| GLB file | no errors in the Khronos validator; the one from the branch before opened in three.js and in Blender 5.2 with skeleton, textures and three movements |
| Face from one photo, 60 random people of ours the solver had not seen (`tools/photo.mjs`; all rows seen from the front) \* | 0.93 mm off; the average face 1.13 mm. Closer than the average face for 51 of 60 |
| The same, 26 people of ours with the faces of scans \* | 1.43 mm, with a second photo 1.37 mm; the average face 2.02 mm. Closer for all 26 |
| The same, 60 people from another program (ara3d), with its own heads, skin, hair, beards and light \* | 1.99 mm, with a second photo 1.88 mm; the average face 2.10 mm. Closer for 38 of 60; hardly better than the average where a beard or hair hides the face |
| Skin read from a photo in four kinds of light, with random exposure and white balance, 64 people \* | usually off by a factor of 1.24 in melanin; the named tones are 1.4 to 1.9 apart |
| Hair colour read from pictures of 88 people of ours, on plain and busy backgrounds \* | none of the 8 bare heads is taken for hair; 13 of 80 heads of hair cannot be told and keep their colour; the others are usually off by a factor of 1.9 in brightness, darkest for coils, lightest for shiny tied hair |
| NeDO: slope of its energy in the shaders against finite differences (`tools/nedo.mjs`) \* | at most 2.4 millionths off |
| Straps and collars at 60, 30 and 20 frames per second \* | hold in all seven cases tried |
| Worker time per frame for cloth and hair, two-core machine | median 13 to 33 ms, of which hair 2 to 4 ms; three layers are the slowest. Running costs about twice as much as standing: T-shirt and jeans 17, 26 and 34 ms standing, walking and running (before calm feet 18, 32 and 36) |
| Page time per frame without drawing, same machine | 5 to 8 ms, as before calm feet |
| One whole frame: page, physics and 4 ms set aside for drawing; standing, walking, running | T-shirt, jeans, trainers: 22 to 25, 35 to 40, 47 ms (36, 47, 56 ms). Sports top and leggings: 18, 24, 27 ms (painted: 16, 16, 18 ms) |
| Sewing an outfit / combing a style, same machine \* | 1.2 to 4 s / 0.5 to 1.1 s |
| Reading a photo, same machine without a GPU \* | about 4 s, on top of fetching the face tracker once |

Published face measurements: [Menéndez López-Mateos et al. 2019](https://bmcoralhealth.biomedcentral.com/articles/10.1186/s12903-019-0898-y) for faces, [PMC3482776](https://pmc.ncbi.nlm.nih.gov/articles/PMC3482776/) for eyes.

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

**How evenly people move**, needs only Node: the worst knock of knees and feet on five bodies, how quietly the head rides, feet that slide or leave the floor, and the head at different rates of pictures. `knock`, `head` and `ground` fail by themselves.
Give them another version's `site/` folder to compare:

```sh
node tools/knock.mjs && node tools/head.mjs && node tools/ground.mjs && node tools/steady.mjs
```

**Realism in numbers**, needs only Node as well: forces, feet, shoulders, limbs that touch, the arm with 1 and with 10 kg, each beside what is known of people. Give it another version's `site/` folder to compare:

```sh
node pipeline/measure.mjs
```

**Body against Meta's model**, `pipeline/test_js.mjs`. Exits with an error above 0.1 cm. It reads `pipeline/test/body.bin` and `ref.f32`, which are not in
the repository: `build_bodytest.py` and `test_ref.py` make them from the MHR assets (see Pipeline).

**The page**, in headless Chrome. Start the server on port 8123, then from the repository root:

```sh
npm install --no-save --no-package-lock playwright-core three@0.187.0
node tools/app.mjs page.jpg 1100 760     # loads the page, prints console errors, saves a picture
node tools/ui.mjs out.jpg 1280 760 "ed.show('Sculpt');await tick(60)"   # any tab, any click, as a picture
node tools/gpu.mjs pictures              # the page on WebGPU, where limits are tighter: every view, light, hairstyle and tab, and a run
node tools/moves.mjs moves.jpg f         # every test movement and yoga pose from fixed cameras; add muscles or bones to look inside
node tools/begin.mjs                     # every action begun while standing, walking and running: does anything jump?
node tools/even.mjs                      # cloth at 60 and at 45 pictures a second
node tools/poses.mjs                     # nine poses set with the handles: do they come to rest?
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
- Walk and run are solved from those recordings and drawn towards published averages: Schwartz et al. 2008 (walking), Novacheck 1998 and [Fukuchi et al. 2017](https://doi.org/10.7717/peerj.3298) (running). The
  method follows [Mordatch et al. 2012](https://homes.cs.washington.edu/~zoran/behavior-discovery.pdf) and [Erez and Todorov 2012](https://homes.cs.washington.edu/%7Etodorov/papers/ErezIROS12.pdf), body segments de Leva 1996.
- Muscles and bones: BodyParts3D 3.0 (2011), © The Database Center for Life Science, licensed under [CC BY-SA 2.1 Japan](https://creativecommons.org/licenses/by-sa/2.1/jp/deed.en), from
  [this mirror](https://github.com/Kevin-Mattheus-Moerman/BodyParts3D). **Modified:** simplified, fitted into the page's body, hung on its joints. The current version 4.0 is under
  [CC BY 4.0](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html), without share-alike, but it lacks the muscles of belly, back and jaw. Strengths and levers after Holzbaur et al. 2005, Rajagopal et al. 2016, Murray et al. 1995 and Ackland et al. 2008, sharing after
  Crowninshield and Brand 1981.
- Shoulder height and body size: [ANSUR II](https://www.openlab.psu.edu/ansur2/). Smooth fine mesh: curved PN triangles (Vlachos et al. 2001). Folds: Gabor noise (Lagae et al. 2009).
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
| BodyParts3D 3.0, muscles and bones, modified, in `site/data/anatomy.bin` and `site/data/flesh.bin` | CC BY-SA 2.1 Japan: name the source and pass these two files on under the same licence | [Licence](https://creativecommons.org/licenses/by-sa/2.1/jp/deed.en), credit in `site/data/CREDITS.txt` and in the editor |
| MediaPipe Tasks Vision and its models (Google), in `site/data/track/` and `site/js/track/vision_bundle.js` | Apache 2.0 | [`licenses/MediaPipe-Apache-2.0.txt`](licenses/MediaPipe-Apache-2.0.txt), also shipped as `site/data/track/MEDIAPIPE-LICENSE.txt` |
| NeDO and three-drape, in `site/js/cloth/nedo.js` and `site/data/nedo.bin`, modified | Apache 2.0 | [`licenses/NeDO-Apache-2.0.txt`](licenses/NeDO-Apache-2.0.txt), also shipped as `site/data/NEDO-LICENSE.txt` |
| ICT-FaceKit (USC ICT), reduced to 32 shapes in `site/data/ways.bin` | MIT | [`licenses/ICT-FaceKit-MIT.txt`](licenses/ICT-FaceKit-MIT.txt), also shipped as `site/data/ICT-LICENSE.txt` |
| three.js | MIT | Loaded from jsDelivr, not part of this repository |

If you pass the site on, keep `site/data/CREDITS.txt`, `site/data/MHR-LICENSE.txt`, `site/data/ICT-LICENSE.txt`, `site/data/NEDO-LICENSE.txt` and `site/data/track/MEDIAPIPE-LICENSE.txt` with it.
