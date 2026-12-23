# Human Lab

A realistic, complete human (face, hands, hair, clothes, shoes) that lives in a small 3D scene in the browser.
Prototype for a game character. The body comes from Meta's open MHR model; everything else is code.

**Status:** in development. Face, skin, eyes, hair, hands and clothes work; movement and the editor are next.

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
`cut`, `drape`, `export_cloth`, `bake_arm`. Needs numpy, scipy, torch, numba, opencv, trimesh, embreex and gcc.

## Credits

- Body mesh, shapes and rig: [MHR](https://github.com/facebookresearch/MHR), Copyright Meta Platforms, Inc., Apache 2.0.
  **The mesh was modified:** cropped, split, membranes removed, weights reduced to four per vertex and quantised.
- Rendering: [three.js](https://threejs.org) (MIT).
