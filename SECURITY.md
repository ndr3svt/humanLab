# Security policy

## Reporting a problem

Please report security problems privately, not in a public issue: use **[Report a vulnerability](https://github.com/ndr3svt/humanLab/security/advisories/new)**
in the Security tab. Only the maintainers can read it. You need a GitHub account.

Say what happens, how to repeat it, in which version (link or branch) and in which browser. If a recipe or another file sets it off, add it.

Human Lab is looked after by one person in spare time, so there is no promised response time. Once a problem is fixed, the fix is
described in public, with credit to you if you want it.

## Versions

Only what is online now gets fixes:

| Version | Branch |
| --- | --- |
| [First version](https://ndr3svt.github.io/humanLab/) and the [story](https://ndr3svt.github.io/humanLab/story/) | `main` |
| [Quiet white version](https://ndr3svt.github.io/humanLab/airy/) | `airy-ui` |
| [Realism version](https://ndr3svt.github.io/humanLab/realism/) | `airy-realism-enhanced` |
| [Living body](https://ndr3svt.github.io/humanLab/living/) | `air-realism-living-body` |

## What matters most here

Human Lab is a set of static pages. There is no backend, no account and no database. These would be serious:

- A recipe, movement or other file that runs code when somebody loads it
- Pictures from the camera, a video or a photo leaving the device
- Code from this repository, or from what it loads, being replaced by somebody else's

three.js comes from jsDelivr. Problems in three.js, MediaPipe or the browser itself belong with those projects; tell us as well if Human
Lab makes them worse.

A slow page, a crash of the graphics driver or something that looks wrong is an ordinary [issue](https://github.com/ndr3svt/humanLab/issues/new/choose).
