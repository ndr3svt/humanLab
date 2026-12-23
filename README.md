# Human Lab

A realistic, complete human (face, hands, hair, clothes, shoes) that lives in a small 3D scene in the browser.
Prototype for a game character. The body comes from Meta's open MHR model; everything else is code.

**Status:** in development. Face, hands, clothes, movement and actions work; the editor is next.

## Run it

`site/` is static: serve it with any web server and open `index.html` (three.js 0.187.0 comes from jsDelivr).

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
`cut`, `drape`, `export_cloth`, `bake_arm`, then for movement `clips`, `export_motion` and `test_motion.mjs` (foot drift). Needs numpy, scipy, torch, numba, opencv, trimesh, embreex and gcc.

## Credits

- Body mesh, shapes and rig: [MHR](https://github.com/facebookresearch/MHR), Copyright Meta Platforms, Inc., Apache 2.0.
  **The mesh was modified:** cropped, split, membranes removed, weights reduced to four per vertex and quantised.
- Motion: retargeted from the [CMU Graphics Lab Motion Capture Database](http://mocap.cs.cmu.edu), BVH conversion by
  B. Hahne ([una-dinosauria/cmu-mocap](https://github.com/una-dinosauria/cmu-mocap)). The data was obtained from
  mocap.cs.cmu.edu; the database was created with funding from NSF EIA-0196217. Free to use, also commercially, but the
  motion data itself may not be resold.
- Rendering: [three.js](https://threejs.org) (MIT).
