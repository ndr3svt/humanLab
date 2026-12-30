# Human Lab

> **This version adds a room** in which several people live in one scene, with a small game engine and 16 more activities. How to use it: [the room](docs/ROOM.md).

## What it is

A realistic, complete human (face, hands, hair, clothes, shoes) that lives in a small 3D scene in the browser.
Built after a concept from Andres Villa Torres for Human Lab, towards parametric character creation for low-weight world
building for the web. Built with Claude Opus 5.6, December 2026.

Prototype for a game character. The body comes from Meta's open MHR model; everything else is code.

## How to use it

### Run it

`site/` is static: serve it with any web server and open `index.html` (three.js 0.187.0 comes from jsDelivr).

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

The recipe describes the person completely. It needs this code and `data/` to become a model again, and it does not
store dragged poses, position, the running action or the camera.

Clothes are entries in `site/js/wardrobe.js`; each piece is loaded the first time someone wears it. Underwear always
stays on, and only a male figure with a flat chest can go without a top; everyone else keeps the sports top.

New actions are entries in the `ACTIONS` registry exported by `api.js`. Units are centimetres.

## Contributing

Contributions are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) has the guidelines. In short: everything runs entirely in the browser, a contribution
extends or replaces one part and is proven better in the [process log](process-log.md), engines can be swapped with one line of code, and
every source is referenced. How Human Lab was built, how its parts work and what was measured is in the process log too.

## References

- Body mesh, shapes and rig: [MHR](https://github.com/facebookresearch/MHR), Copyright Meta Platforms, Inc., Apache 2.0.
  **The mesh was modified:** cropped, split, membranes removed, weights reduced to four per vertex and quantised.
- Motion: retargeted from the [CMU Graphics Lab Motion Capture Database](http://mocap.cs.cmu.edu), BVH conversion by
  B. Hahne ([una-dinosauria/cmu-mocap](https://github.com/una-dinosauria/cmu-mocap)). The data was obtained from
  mocap.cs.cmu.edu; the database was created with funding from NSF EIA-0196217. Free to use, also commercially, but the
  motion data itself may not be resold.
- Rendering: [three.js](https://threejs.org) (MIT).
