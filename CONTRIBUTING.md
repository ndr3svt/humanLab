# Contributing to Human Lab

Human Lab is made of parts: mesh, skin, hair, clothes, muscles, motion and more. A contribution improves one of these parts, puts a
better one in its place, or builds an application on top of them.

## Guidelines

1. **Web only.** Everything has to run entirely in the browser: no server that computes, nothing to install for whoever opens the page.
   Scripts that prepare data beforehand (`pipeline/`) are fine, as long as the page needs only the files they produce.
2. **Extend a part, or propose to replace one.** Say which part it is, and what it does better.
3. **Better, and proven.** The result has to be better than what is there. Prove it in [`process-log.md`](process-log.md): the same
   measurement or the same picture, before and after.
4. **Engines can coexist.** There can be several skin engines, mesh engines, muscle models or motion models side by side. The choice
   between them belongs in the codebase, and swapping one for another should take one line of code. So a new engine answers to the same
   calls as the one it stands beside. A switch in the user interface is only for a choice that means something to the person using the
   page; anything else goes into an extended debugging UI, apart from the normal controls. In code, with made-up file names:

   ```js
   import { Muscles } from './muscles/current.js';      // swap: './muscles/yours.js'
   ```
5. **Always add a reference.** Name the project, open source research or scientific paper the work builds on, with a link, under
   References in the [README](README.md#references). If code or data comes along, add its licence too, with the text in `licenses/`.

## Applications

Applications built on Human Lab are welcome as well, for example:

- **Sports training**
- **Proprioception research**
- **Rehabilitation:** simulating Parkinson's disease, the effects of a stroke or the loss of a limb, to test prostheses, machines and other aids

The same guidelines hold for them.

## An entry in the process log

Newest first, at the top of "What changed" in [`process-log.md`](process-log.md):

```md
### Title (date, pull request)

- **Part:** which one, and whether it is extended or replaced
- **What changed:** in two or three sentences
- **Before → now:** the numbers, and the script that measured them
- **Pictures:** before and now, from the same camera
- **Not done:** known limits
- **References:** project or paper, with a link
```

## Issues and pull requests

Both are welcome on [GitHub](https://github.com/ndr3svt/humanLab/issues). Everyone taking part follows the [code of conduct](CODE_OF_CONDUCT.md).
Security problems go through the [private form](SECURITY.md) instead, and barriers for people with disabilities are described in
[ACCESSIBILITY.md](ACCESSIBILITY.md).

- **Issues:** say what you expected and what happened, with browser, system and graphics card. Add the recipe if it is about how
  someone looks, and say whether `?b=gl` changes anything.
- **Pull requests:** branch from `main`, keep to one topic, and list the checks you ran. For anything visible, add a picture.

The checks are scripts in `tools/` and `pipeline/`. [`process-log.md`](process-log.md) says what has been checked so far.
