# Process log

How Human Lab was built: what changed, how the parts work and how they were checked.
What it is and how to use it is in the [README](README.md). New entries go to the top of "What changed", as described in
[CONTRIBUTING.md](CONTRIBUTING.md).

## What changed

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

### Clothes and hair on an assembly line (1 January 2027)

One thread worked out everything a person wears, one piece after the other, sixty times a second, and somebody who stood still cost as much as somebody who walked. "Before" is commit `f4ce26a`. Measured in headless Chrome on two cores of a shared server, where both versions take turns, so that its changing speed hits both.

| Clothes and hair, ms a step in one thread: before → now (`tools/bench.mjs`) | Stands | Walks | Runs |
| --- | --- | --- | --- |
| T-shirt, jeans, short hair | 19.2 → 7.3 | 22.6 → 19.6 | 23.6 → 21.5 |
| Tank top, leggings, long hair | 19.5 → 6.8 | 19.8 → 18.3 | 21.1 → 20.4 |
| Dress, waves | 12.5 → 11.1 | 12.8 → 12.0 | 12.9 → 12.4 |
| Hoodie, jeans, crop | 18.9 → 8.3 | 21.1 → 20.4 | 25.6 → 23.1 |
| Sweater, chinos, coat, long hair | 29.8 → 19.4 | 32.5 → 31.4 | 37.2 → 35.2 |
| Mean | 20.0 → 10.6 | 21.7 → 20.3 | 24.1 → 22.5 |

| And on top of that: a step is ready every … ms, with a core for each thread (`tools/line.mjs`) | 1 thread | 2 | 3 | 4 |
| --- | --- | --- | --- | --- |
| T-shirt, jeans, short hair | 22.4 | 15.2 | 9.4 | three pieces, three threads |
| Sweater, chinos, coat, long hair | 32.9 | 27.3 | 25.3 | 16.3 |

- **Part:** the physics thread (`cloth/worker.js`, `cloth/client.js`, `cloth/engine.js`) is extended, `cloth/line.js` and `cloth/still.js` are new. The solvers (`cloth.c`, `hair.c`, `core.c`) are extended. New: `tools/line.mjs`, `tools/bench.mjs`
- **What changed, the line:** Clothes lie on each other from the skin outwards, and none feels the one over it. So while the coat of this step is worked out, the trousers of the next can be already. Every thread has some of the pieces and hands on what lies on the body so far; the last one has the hair and answers the page. What comes out is the same as from one thread, bit by bit, also through jumps, turns and stops.
  The page takes half of the processor's cores for it, four at most, two on devices with little memory. One is enough if the others do not start. `physics=1` to `4` in the address of `dev.html` sets the number.
- **What changed, at rest:** When nobody has moved for half a second and the cloth lies still too, each piece is worked out in one step of four, and the skeleton carries it in the others. It ends in the very step in which anything moves. Hair rests as well, but only when no lock moves at all and the head does not either: a lock that still swung would swing on in slow motion, and one that sticks to the shoulder would jerk.
- **What changed, in the solver:** On clothes that are worn, bending and the long threads of the weave take turns from round to round, and bending pushes twice as far for it. While clothes are sewn and fall into place they do not: with turns there too, up to eighty threads went through each other at one garment (`tools/fit.mjs`). Cloth looks for cloth in 8 cells, no longer in 27. Limbs a garment never touches stay out of the grid. Hair is bent in two bundles at a time, and not searched for contact where there is neither body nor cloth.
- **Not worse:** `tools/physics.mjs`, thirteen outfits, mean: 1.49 → 1.44 % of the points under the skin, necklines moved 1.0 → 1.1 cm. `tools/drawn.mjs quick`: skin through the cloth in a walk, run, stop and turn at most 0.01 %, before and now; push-ups at most 0.08 %, before and now. `tools/through.mjs`: 8 of 42, before and now. `tools/tight.mjs` and `tools/even.mjs` pass. `head`, `knock` and `ground` are the same, line for line.
  `tools/inside.mjs`, twelve people: limbs outside their clothes 6.0 → 3.6 % on average, in the worst moment 21 → 10 %. It hangs on single sleeves that are lost in a wave or a run: more than 5 % in five people before and in one now, who loses 23 %.
  `tools/fit.mjs 24`: garments sewn with a tangle 7 before and now, necklines at most 0.6 → 0.2 cm aside.
- **Not done:** Every thread sews all clothes for itself, which is no slower but three times the work. The neural solver works alone, in one thread. Measured on a real laptop or phone it has not been yet. The coat is still the slowest piece: with it, two or three threads gain little.
- **References:** slow forces less often than fast ones: [Tuckerman et al. 1992](https://doi.org/10.1063/1.463137)

### A woman's body and face after measured women (1 January 2027)

The woman people start with had the shoulders, arms and neck line of a man: 2.3 spreads too wide across the shoulders and 4.1 too thick in the upper arm, compared with women of her height and weight. And she had his face: a ridge over the eyes, a forehead that runs back, hollow cheeks, a long straight nose and a jaw with corners. "Before" is commit `f4ce26a`.

| ![Five women from in front and half from the side: the default woman and four from the dice, above before, below now](docs/media/face-women.jpg) |
| :---: |
| The default woman and four from the dice, each with the same settings. Above before, below now, hair included |

| ![The woman people start with from in front, from the side and from behind, and five women from the dice, before and now](docs/media/body-women.jpg) |
| :---: |
| The same cameras, left before, right now |

| Default woman, 168 cm: before → now (`tools/body.mjs`) | cm | Women of this height and weight | Spreads off |
| --- | --- | --- | --- |
| Shoulders, side to side | 44.7 → 42.0 | 41.7 | **+2.3** → +0.2 |
| Around the shoulders | 107.6 → 102.0 | 98.2 | +3.3 → +1.3 |
| Neck | 27.8 → 28.9 | 30.9 | **−2.5** → −1.7 |
| Waist at the navel | 82.7 → 78.1 | 72.7 | **+2.2** → +1.1 |
| Hips | 98.4 → 97.4 | 92.8 | **+2.1** → +1.6 |
| Upper arm | 30.0 → 26.6 | 24.5 | **+4.1** → +1.5 |
| Ten women from the dice, mean: around the shoulders, upper arm, waist | | | +3.4, +3.8, +2.6 → +1.4, +1.1, +1.4 |

| Faces, mm: before → now (`tools/faces.mjs`) | Default woman | 120 or so women from the dice, mean | Measured women |
| --- | --- | --- | --- |
| Eye opening | 9.3 → 11.0 | 9.0 → 10.4 | 10.9 ± 1.2 |
| Nose width | 32.4 → 29.7 | 32.9 → 30.5 | 31.2 ± 2.2 |
| Mouth width | 49.4 → 47.9 | 49.1 → 48.0 | 47.3 ± 3.7 |
| Face height | 122.1 → 120.9 | 120.4 → 119.8 | 119.7 ± 4.3 |
| Jaw width | 98.1 → 95.0 | 104.7 → 102.1 | 107.6 ± 7.5 |
| Lips, height | 14.6 → 15.6 | 14.6 → 15.3 | 11.8 ± 2.5 |

- **Part:** the recipe of a woman and of women from the dice (`recipe.js`), extended; brows (`hair.js`) and closing the eyes (`face.js`), extended. New: `form.js`, and `tools/body.mjs`, a tape measure for the skin
- **What changed:** The scans behind the body know a direction from men to women, but hardly how shoulders and arms are built. So a smooth field over the skin does that: arms, the ball of the shoulder, the line from the neck, ribs, waist, seat and bust. Nothing tears, since everything at one place moves the same way. Muscles show less on women.
  A second field does the same for the face, in the places and directions in which two studies found the faces of 2,446 and 342 adults to differ: the forehead 5 mm steeper, the ridge at the brows 2.4 mm flatter, fuller cheeks under the eyes, the bridge of the nose 2.4 mm lower, the chin 5 mm narrower and no corners at the jaw. Brows keep more of their arch. A face from a photo stays as the photo shows it.
  Sliders: "Bust" and "Soft lines" in the Body tab, "Soft features" in the Face tab; `form` in the recipe.
- **Checked:** Eyes that are further open closed only almost: closing them is one fixed movement. It is now as large as the eyes are open. Smiling, raised brows and an open mouth work as before. The shape of men is the same; only the outer ends of their brows are thinner
- **Not done:** Hips are still 2.9 spreads too wide from side to side, and the forearm a little too slender. Her jaw is narrower and her lips are fuller than the average of the women measured, by 1.7 and 1.5 spreads. The survey is of people in the US Army, so it says little about old or very heavy women. Women in recipes from before get the softer lines and features too; `"form": { "soft": 0, "bust": 0, "face": 0 }` brings the old body and face back.
- **References:** [ANSUR II](https://www.openlab.psu.edu/ansur2/), measured by the US Army, public; only straight lines fitted to it are in the repository. Faces: [Matthews et al. 2023](https://doi.org/10.1111/joa.13866), [Solazzo et al. 2026](https://doi.org/10.3390/diagnostics16050712)

### Hair after photographs, and cheaper to draw (1 January 2027)

Every head had the same hairline, and above and behind the ear there was a bare patch. Long hair lay flat on the crown and ended like cut with a ruler. Hair was also the most expensive thing in the picture. "Before" is commit `f4ce26a`.

| ![Eight hairstyles from in front, from the side and from behind, before and now: long, waves, bob, ponytail, bun, curly, short, crop](docs/media/hair-real.jpg) |
| :---: |
| Each style from the same three cameras, above before, below now |

| How it hangs, woman, man: before → now. **Bold** is over the limit | Long | Waves | Bob |
| --- | --- | --- | --- |
| Strands more than 1.2 cm inside the body, % (0.5; `tools/hair.mjs`) | **1.5, 0.6** → 0, 0 | **1.1**, 0.3 → 0, 0 | 0, 0 → 0, 0 |
| At rest after a turn of the head, s (1.5; this and the next by `tools/swing.mjs`) | 0.60, 0.63 → 0.22, 0.42 | **2.05**, 0.90 → 0.43, 0.72 | 0.57, 0.35 → 0.48, 0.58 |
| Swings, at most (2) | **5**, 2 → 1, 1 | **6**, 1 → 1, 1 | **3, 3** → **5, 5** |
| Fastest tip in a run, cm/s (200) | 115, 106 → 64, 75 | 109, 102 → 62, 75 | 89, 88 → 70, 88 |
| Differs from the stride before, walk (0.10) | 0.04, 0.07 → **0.16, 0.13** | 0.05, 0.07 → **0.16**, 0.09 | 0.03, 0.08 → 0.10, **0.19** |
| Guides through the skin in a run, cm (0.3) | **0.61, 0.56** → **1.11, 0.48** | **0.48**, 0.21 → **0.99, 0.61** | **0.41, 0.35** → **0.41, 0.44** |

| What drawing costs: before → now (`tools/strands.mjs`, both versions in turns, no graphics card, 400 × 500) | Head, 70 cm | Bust, 150 cm | Whole body, 330 cm |
| --- | --- | --- | --- |
| Long: ribbons of hair on top of each other in a pixel | 163 → 64 | 169 → 86 | 153 → 66 |
| Long: million pixels shaded, though it covers up to twice as many now | 11.3 → 5.9 | 4.0 → 3.3 | 0.74 → 0.66 |
| Long, ms | 6,869 → 3,700 | 3,426 → 2,657 | 1,374 → 904 |
| Waves, ms | 7,005 → 4,523 | 3,383 → 3,403 | 1,416 → 1,150 |
| Bun, ms | 2,339 → 1,778 | 1,368 → 1,102 | 840 → 601 |
| Crop, ms | 860 → 766 | 851 → **984** | 527 → 416 |
| Mean, ms | 4,268 → 2,692 | 2,257 → 2,037 | 1,039 → 768 |

- **Part:** combing (`hair/groom.js`) is replaced, the hairline is a part of its own (`hair/hairline.js`, new). Drawing is extended (`hair/strands.js`, `hair/fibre.js`, `hair/volume.js`), and `hair/laid.js` is new. New: `tools/strands.mjs`; `tools/hair.mjs` also looks for strands inside the body
- **What changed, looks:** The hairline is one line round the head, drawn after studies of women and men: height, temples and the point in the middle are sliders, and the line runs under the rim of the ear instead of around it. Loose hair rises at the root and makes one round dome: highest over the crown, closer at the sides and where the head turns to the back, thrown back over the end of the parting. It falls in big locks with layers, and parts cleanly before and behind the shoulder. Under a bob the nape is clipped. Tied hair flows past the ear like water round a stone. Every lock has its own shade.
  The points of a long strand lie closer together at its root, so that it goes over the crown in a curve and not in pieces of three centimetres; it costs nothing. Hairs follow only guides that go the same way: where a parting ends, some ran through the skull.
  New styles: slicked back, braid, man bun. New sliders: fringe, behind the ears, layers, fade at the sides. People from the dice get hairlines and cuts of their own.
- **What changed, drawing:** Where a point of a strand is and how much light it gets is worked out once for a picture, into small pictures on the graphics card (`laid.js`), no longer for every corner and again in every pass. Hair is opaque after less than a centimetre, and most of it lies deeper: the cloud that carries the light also tells which points the eye reaches, and ribbons nobody can see get no width. That changes at most 0.04 % of the pixels by more than 8 of 255. Far away strands have half the corners.
- **Not done:** A walk differs more from stride to stride than before, and in a run about 20 of 480 guides at the nape are pressed up to a centimetre into the neck, twice as deep as before. With every slider at its end, a thick, curly ponytail sinks into the back with 2 % of its strands. Strokes of the brushes that were made for the old combing stay in the recipe, but are not applied. The milliseconds are from a computer without a graphics card; on a real one they are still to be measured. As a bust, a crop costs 16 % more than before, because there is more of it. Tried and left out again: no lamps for hair that lies a centimetre behind the surface. It saved 7 % at most and changed 0.4 % of the pixels.
- **References:** hairlines of women: [Nusbaum and Fuentefria 2009](https://tressless.com/research/female-hairline-patterns-study-pz6p), [Park, five areas and five points](https://pmc.ncbi.nlm.nih.gov/articles/PMC4727698/); of women and men: [Kashiyama et al. 2021](https://pmc.ncbi.nlm.nih.gov/articles/PMC8367035); forehead: [Sirinturk et al. 2017](https://link.springer.com/doi/10.1007/s00276-016-1771-1)

### Hair hangs and swings as one body, not finished

In a run the hair was in another place at every stride, and tips shot off the back at up to 357 cm/s. That is gone. A few guides still swing on after a turn of the head, and hair still goes through skin and cloth at single guides, on a collar at many. "Before" is commit `9d950cf`. Measured by the new `tools/swing.mjs`, on a woman and a man of the size they start with, 60 steps a second; first number woman, second man. **Bold** is over the limit.

| ![A stride of a run in eight moments. Before, above: the hair stands off the back in a fan of single strands. Now it stays together on the back](docs/media/hair-in-motion.jpg) |
| :---: |
| One stride of a run in eight moments, before above, now below |

| Before → now | Differs from the stride before, walk (0.10) | Run (0.20) | Fastest tip, walk, cm/s (60) | Run (200) | At rest after a stop, s (1.5) | After a turn of the head (1.5) | Swings, at most (2) | Through skin, cm (0.3) | Through cloth, cm (0.3) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Long | 0.06, 0.09 → 0.04, 0.07 | **0.46, 0.52** → 0.09, 0.11 | 59, **134** → 36, 49 | **279, 351** → 115, 106 | **1.73**, 1.50 → 0.25, 0.22 | **1.53, 1.58** → 0.60, 0.63 | **4, 5** → **5**, 2 | **9.2, 8.3** → **0.61, 0.56** | **2.4, 2.4** → **1.7, 1.5** |
| Waves | **0.10, 0.12** → 0.05, 0.07 | **0.45, 0.43** → 0.09, 0.11 | **207, 175** → 40, 59 | **304, 255** → 109, 102 | **2.00, 1.53** → 0.52, 0.52 | **2.13**, 1.25 → **2.05**, 0.90 | **4, 5** → **6**, 1 | **7.6, 7.4** → **0.48**, 0.21 | **1.2, 1.7** → 0.14, 0.02 |
| Bob | 0.02, 0.08 → 0.03, 0.08 | 0.08, 0.09 → 0.07, 0.09 | 35, 47 → 31, 41 | 156, 141 → 89, 88 | 1.20, 1.27 → 0.15, 0.23 | 1.17, 1.30 → 0.57, 0.35 | **5, 5** → **3, 3** | **0.44, 0.45** → **0.41, 0.35** | 0 → 0 |
| Pony | 0.04, 0.08 → 0.03, 0.07 | 0.17, 0.11 → 0.07, 0.08 | 25, 20 → 21, 20 | 142, 130 → 65, 62 | **1.60, 1.72** → 0.17, 0.15 | 0.92, 0.35 → 0.25, 0.30 | 2, **8** → 1, 1 | 0 → 0 | 0 → 0 |
| Long, on a coat, a jacket | **0.11, 0.13** → 0.06, 0.09 | **0.47, 0.49** → 0.12, 0.12 | **135, 93** → 36, 40 | **310, 256** → 106, 108 | **1.93, 1.60** → 0.63, **1.78** | **2.12, 2.05** → 0.77, **2.10** | **9, 12** → **7, 10** | **8.3, 7.5** → **0.55, 0.34** | **3.1, 5.5** → **2.7, 2.0** |

- **Part:** the hair solver (`hair.c`) and `physics.bin`, `hair/engine.js`, one line each in `cloth/engine.js` and `human.js`. `core.c` notes where each garment begins; the cloth solver is as it was. New: `tools/swing.mjs`
- **What changed:** What lay too deep in skin or cloth was put right within 1/600 s, and that counted as speed: a centimetre was 600 cm/s. Now it is lifted out without gaining speed, at most 0.3 cm a step. Guides are drawn to their neighbours inside the small steps, before contact, no longer by mixing the finished picture. Contact follows whole garments, so hair knows whether it lies on a collar or hangs inside of it.
  When head, body and wind are still, hair sticks to itself and to the shoulder within half a second. A bun follows the head on a damped spring: 2 mm in a walk, 6 mm in a run, trembling by at most 0.4 mm. It was rigid.
- **Hair still moves:** 95 of 100 readings of the tips are below 12 to 16 cm/s in a walk and 35 to 54 in a run (before 12 to 16 and 44 to 65; asked for at least 8 and 30). That is how the goal was measured at the start. Counted the other way, the speed that 95 of 100 guides reach at some moment, a bob has 4 and 18 cm/s, before 4 and 17: short hairs at its edge are held. Hair on a collar has 27 for the man, waves 28.
- **It lifts less in a run.** Long hair stood off the back in most moments before, partly because it was shot off. Now it lies on the back and only the ends lift. The goal asks for hair that swings up and falls back once per step; that is not there yet.
- **What it costs:** 0.22 to 0.51 ms more per step, with a coat 0.68 (long hair 2.5 → 3.0 ms). Allowed was 1 ms
- **Still open,** 22 limits broken against 68 before:
  1. Hair on a collar goes through coat and jacket, 159 of 460 guides for the woman and 83 for the man at some moment, most of them tips in front of the shoulders and guides at the nape.
  2. At 150 cm single tips go further through a tank top than before: woman 2.8 → **7.6** cm, man 2.4 → **4.1**, though fewer guides do (36 → 6, 31 → 12). At 200 cm it is better: 1.7 → 0.23.
  3. After a quick turn of the head a few guides swing 3 to 10 times or creep for two seconds, mostly between neck, ear and shoulder. At 200 cm rest is reached after 2.08 s, as before.
  4. Guides that grow at the nape are pressed 0.4 to 0.6 cm into the neck in a run, 1 to 17 of them. Keeping the straight pieces between two points further away was tried and changed nothing.
- **The same, line for line:** `head`, `knock` and `ground`, `begin`. `tools/hair.mjs` passes
- **Not tested:** `tools/gpu.mjs`, `tools/drawn.mjs`, and the time a step takes on other computers

### Clothes stay with the body, not finished

Shoulders, chest and waistband slid over the body, up to 5.5 cm in a run and 8.3 cm in push-ups, and skin came through the cloth. "Before" is commit `9a9f2e0`, "first round" is `448b41b`. Measured by the new `tools/drawn.mjs`: fourteen outfits on bodies of 150, 172 and 200 cm, the worst step of the worst body. **Bold** is over the limit.

| Before → now | Skin through, walk, run, stop, turn, % | Push-ups, % | Push-ups after the sliders, % | Bare legs on top of the shirt now, % | Shoulders, chest, waistband off, cm | Hem swings in a run, at least, cm |
| --- | --- | --- | --- | --- | --- | --- |
| T-shirt, jeans | 0.37 → **0.19** | 1.94 → **0.23** | 1.95 → **0.19** | 0.02 | 7.38 → 0.74 | 2.1 → 1.7 |
| Sweater, chinos | 0.21 → 0.03 | 2.44 → **0.17** | 2.49 → **0.14** | 0.03 | 6.57 → 0.86 | 2.5 → 1.9 |
| Dress | 0.26 → 0.04 | 0.71 → 0.07 | 0.95 → 0.09 | 0.45 | 5.51 → 0.77 | 9.6 → 10.7 |
| Blouse, gathered skirt | 0.12 → 0.02 | 1.28 → **0.14** | 1.38 → **0.13** | 1.35 | 7.34 → 1.00 | 6.6 → 8.1 |
| Tank, shorts | 0.43 → 0.03 | 0.54 → 0.04 | 0.72 → 0.03 | 1.05 | 5.31 → 0.72 | 2.1 → 2.1 |
| Crop top, wide trousers | 0.72 → **0.43** | 3.05 → 0.09 | 3.46 → **0.2** | 0 | 7.04 → 0.89 | 2.5 → 1.0 |
| Hoodie, jeans | 0.14 → 0.01 | 2.59 → 0.09 | 2.7 → **0.12** | 0.03 | 6.66 → 0.86 | 3 → 2.1 |
| T-shirt, jeans, jacket | 0.02 → 0 | 3.62 → 0.07 | 3.8 → **0.11** | 0.06 | 8.33 → 0.86 | 3 → 1.8 |
| Sweater, chinos, coat | 0.09 → 0 | 3.36 → **0.7** | 3.83 → **0.25** | 0 | 7.84 → 0.84 | 10 → 10.9 |
| T-shirt, wide trousers, cardigan | 1.02 → 0.03 | 5.19 → **0.17** | 5.15 → **0.2** | 0.03 | 6.84 → 0.94 | 2.5 → 1.9 |
| Sports top, leggings | 0.18 → 0 | 1.86 → **0.17** | 1.96 → **0.26** | 0 | 3.36 → 0.84 | 0.6 → 0.3 |
| Long sleeves, cycling shorts | 0.41 → 0.02 | 2.51 → 0.1 | 2.37 → **0.11** | 1.36 | 2.58 → **1.92** | 0.3 → 0.2 |
| Tank, leggings | 0.14 → 0.01 | 1.29 → 0.05 | 1.25 → 0.06 | 0.01 | 5.43 → 0.83 | 2 → 2 |
| Dress, cardigan (new in the check) | 0.04 now | **0.14** now | **0.12** now | 1.19 | **1.08** now | 9.9 now |

- **Part:** the check (`tools/drawn.mjs`), `cloth/give.js` and `cloth/layers.js` are new. `mesh.c`, `posed.js`, `human.js`, `cloth/engine.js`, `client.js` and `worker.js` are extended, the cloth solver is as it was.
- **What changed:** Shoulders, chest and waistbands are pulled harder towards the place where the bones carry them, and may not go further from it than 0.6 to 0.9 cm. Hoodie and sweater are pulled more gently at the chest. Waistbands hang on the pelvis alone, no longer on the thighs.
  Skin gives way: for every picture each point of the skin near cloth looks along its normal for the cloth that is drawn, and is drawn just below it. In the same way a garment gives way to the one worn over it, by at most 4 cm, a waistband by 0.3.
- **The check counts differently than in the first round.** Bare legs that have no shirt over them when the person stands lie on top of the shirt in a push-up or squat and press into it. They were never under it, so they are listed by themselves and have no limit. The "before" columns still have them in the count.
  With this rule the first round would have had less in push-ups too: dress 0.12 (0.50 on top), blouse 0.07 (0.46), tank and shorts 0.03 (0.26), long sleeves 0.04 (0.44), dress and cardigan 0.07 (0.82). Against that only the dress is better now. For the others more is through or the same, and two to four times as much of the legs lies on top of blouse, tank and long sleeves, because legs no longer give way to a shirt.
- **The limits are not reached:** at most 0.1 % of the visible skin through cloth, 0.5 cm deep, fitted parts 1 cm off, hems at rest after 1 s. Every one of the 42 runs still breaks at least one of them, before and after the sliders were moved to both ends and back.
  Depth is broken in all of them, by single points of up to 4 cm, which is as far as the check looks. Without push-ups 28 of 42 runs keep both limits for skin, after the sliders 30. Share: 10 of 42 runs over, after the sliders 18. Fitted parts: 4 over, after the sliders 5 (waistband of cycling shorts at 200 cm 1.92, chest of a cardigan over a dress 1.16, blouse 1.07). Rest: at most 1.00 s.
  Results differ from run to run: the coat had 0.24 and, after the sliders, 1.43 % in the first round, 0.70 and 0.25 now. The 0.43 % of the crop top is a thigh in wide trousers at 200 cm after a stop, 0.8 cm deep. It was 0 in the first round and 0 to 0.12 in other runs.
- **Garments through each other in a squat,** at 172 cm, how much of the inner one is out through the outer one, mean and worst step: dress and cardigan 3.8 → 2.0 and 18 → 9 %, T-shirt, jeans and jacket 7.0 → 4.7 and 24 → 16 %. In push-ups single steps still reach 73 %, and 100 % after the sliders, under tight and short tops, where little of the inner piece is left to see. Where a hem buckles into itself it still flickers: nothing keeps a garment out of itself when it is drawn.
- **Worse than before:** short and loose tops swing less, because they are held at the chest: crop top 2.5 → 1.0 cm, hoodie 3.0 → 2.1, jacket 3.0 → 1.8. 6 of 42 runs are below three quarters of the swing before, which the check counts as broken. More swing at the crop top lets the chest slide more than 1 cm.
  Necklines sit up to 0.4 → 0.6 cm aside (`tools/fit.mjs 40`), the tight top is drawn less evenly in a walk, 1.5 → 2.0 times the bones (`tools/even.mjs`), and 7 → 8 of 42 cases show skin while a slider is dragged, none after letting go (`tools/through.mjs`).
- **What it costs:** the skin step on the main thread takes 1.5 to 1.9 ms per picture for T-shirt and jeans (4.0 in the first round), 2.7 to 3.0 with a jacket (7.6) and 2.8 to 3.1 for the dress (10.3). Garments giving way add 1.4 to 4.6 % to a step of the physics thread, most with a coat, on top of at most 1.8 % in the first round. Together that can be more than the 5 % that were allowed.
- **Better or the same:** hems hang at most 7.8 → 4.4 % aslant, limbs outside their clothes 6.1 → 5.8 % (`tools/inside.mjs`), the dress is drawn more evenly in a run, 3.8 → 3.1 times the bones. `head`, `knock`, `ground` and `begin` print the same, line for line. `tools/app.mjs`, `tools/tight.mjs` and `tools/gpu.mjs … quick` pass.
- **Not tested:** the whole of `tools/gpu.mjs`, and the times on other computers. `mesh.bin` was built with another version of clang than before (`@yowasp/clang`).
- **Still open,** merged with these gaps on 31 December 2026, in the order in which they matter:
  1. Single points of the skin up to 4 cm outside their cloth, in every run: deep creases of the hip, the crotch, the back of the knee, the sleeve hem at the armhole (T-shirt at 200 cm), the forearm at the sleeve. `WHERE=1 node tools/drawn.mjs` prints where the worst of them are.
  2. Bare legs press into the shirt over the belly in push-ups, more than in the first round. In `give.js` they no longer give way to cloth that hangs on the trunk alone (`top`). Whether they should count as skin that comes through, and with which limit, is not decided.
  3. A garment that cuts into itself flickers, at a hem that buckles or a skirt in a squat. `layers.js` only knows one garment under another. This needs the cloth solver (`cloth.c`), and a measure of its own first.
  4. The coat in push-ups (0.70 %) and wide trousers after a stop at 200 cm (0.43 %). Both change from run to run, so repeat them before and after a change.
  5. The waistband of cycling shorts at 200 cm (1.92 cm), and the chest of a cardigan over a dress (1.16 cm).
  6. The crop top swings 1.0 cm, not 1.7. A chest held more loosely slides more than 1 cm in push-ups: tried with six kinds of hold.
  7. Time of a physics step with a coat: measure it against `9a9f2e0` on a cool computer. Two rounds of `tools/physics.mjs` differed by more than the 5 % in question.

### Clothes and hair get their steps in time, and never one long step

When the physics thread fell behind, up to six waiting steps were joined into one of 0.1 s. That shook hair and cloth, and what came late was drawn late. "Before" is commit `965a110`. Measured on a MacBook Air (M2, no fan) in a visible Chrome for Testing 159 with WebGPU, 20 s each, with 75 s of rest before every outfit and version (`tools/intime.mjs`).

| ![Running, before: the coat billows and the hair stands off the head. Now both hang](docs/media/clothes-in-time.jpg) |
| :---: |
| A run on this computer: dress and coat before on the left, now on the right |

| Before → now | ms per step, middle | 95 % | Drawn late, at most, ms | Steps joined | Pace of time |
| --- | --- | --- | --- | --- | --- |
| T-shirt, jeans: walk | 18.7 → 11.2 | 62 → 13 | 164 → 7 | 672 → 0 | 1.00 → 1.00 |
| T-shirt, jeans: run | 26.7 → 11.3 | 64 → 15 | 251 → 13 | 732 → 0 | 1.00 → 1.00 |
| Dress, long hair: walk | 11.2 → 7.4 | 15 → 10 | 35 → 13 | 18 → 0 | 1.00 → 1.00 |
| Dress, long hair: run | 13.7 → 7.8 | 21 → 9 | 59 → 10 | 60 → 0 | 1.00 → 1.00 |
| Sweater, chinos, coat, long hair: walk | 31.1 → 40.3 | 79 → 68 | 295 → 0 | 714 → 0 | 1.00 → **0.34** |
| Sweater, chinos, coat, long hair: run | 65.5 → 77.5 | 121 → 217 | 660 → 0 | 462 → 0 | 1.00 → **0.15** |

The table is from before clothes were sent to the graphics card less often. With that, a shorter run (4 s each, computer warm) gave 38 and 44 ms for the coat, and time at 0.38 and 0.32.

- **Part:** the clock (`clock.js`), the line in front of the physics thread (`client.js`, `worker.js`, `engine.js`) and the cloth solver (`cloth.c`), all extended.
- **What changed:** Every step is a sixtieth of a second and goes to the thread by itself. If the thread cannot keep up, time passes slower for body, clothes and hair alike, and no picture shows a moment the clothes are more than one step away from.
  The solver does the same sums for four threads at once, looks up once per step what slow points touch, and gives every garment only as many rounds as it needs. It keeps the speed when that number changes; before, a change from 10 to 15 rounds made cloth half as fast again.
  A picture that has to wait for its clothes keeps its motion blur (`shutter.js`).
  Clothes go to the graphics card when they are new, no longer three times for every picture (13.9 → 6.7 MB for each).
- **With 40 ms more for every step:** longest step 100 → 16.7 ms, clothes late by at most 1,123 → 16.7 ms. Hair in a steady walk differs from the stride before by 0.96 → 0.06 (sports top), 0.94 → 0.09 (dress), 0.82 → 0.18 (coat). Time then passes at about a fifth.
- **Not worse:** thirteen outfits, mean: 0.88 → 0.91 % of the points under the skin, necklines moved 1.8 → 1.6 cm, 27 → 19 ms (`tools/physics.mjs`). Ten people: limbs outside their clothes 5.1 → 5.2 %, longest thread +5.6 → +5.0 cm (`tools/inside.mjs`). `steady`, `head`, `knock`, `ground` and `begin` print the same, line for line.
- **Not done:** With a coat over a sweater this laptop starts at full speed (15 ms a step) and falls to a half or a third of it within half a minute, as it gets warm and other programs want their share. Nothing shakes then, but it is slow motion. Leaving out every other picture was tried and taken out again: 16 to 37 % more steps in a run, nothing reliable in a walk, a third of the pictures gone.
  Hair on the collar of a coat differs by 0.15 to 0.18 from stride to stride even with physics in time. `tools/even.mjs` ended with "not drawn at the moment of the body" although all its numbers fell; its limit was wrong and is changed, see "Clothes compared with the bones".
- **References:** many small steps: [Macklin et al. 2019](https://mmacklin.com/smallsteps.pdf); fixed steps, drawn between two of them: [Fiedler 2004](https://gafferongames.com/post/fix_your_timestep/)

### Tight shorts that keep the skin inside

Running in tight shorts, jagged patches of skin showed at the back of the thigh, up to a hand's breadth above the hem, and came and went from picture to picture. "Before" is commit `cdaaaf9`; `965a110` had it too.

| More than 1 mm outside the cloth, ‰ of the skin beside it, mean (worst picture): before → now | Walk | Run |
| --- | --- | --- |
| Woman, 150 cm | 0.5 (7) → 0 (0) | 18.3 (78) → 2.0 (17) |
| Woman, 168 cm | 1.8 (22) → 0 (0) | 20.2 (96) → 0 (0) |
| Man, 178 cm | 2.8 (27) → 0 (0) | 21.8 (126) → 0.8 (13) |
| Man, 200 cm | 4.0 (25) → 0 (0) | 19.7 (124) → 0 (0) |

- **Part:** flesh (`flesh.js`), the clock's way through a picture (`human.js`), what the physics is told about the body (`client.js`), and how deep hidden skin is drawn (`engine.js`).
- **Why:** The clothes are worked out for a pose about four steps before it is drawn. The bones sent were those of that pose, but the skin on them still swung and bulged as in the picture on show. So the cloth lay on another thigh than the one drawn later.
- **What changed:** Swinging flesh and working muscles now go in steps of a sixtieth of a second, are sent with the step they belong to, and are drawn between the same two steps as pose and clothes.
  Under tight clothes on the legs, skin is also drawn deeper from right behind the hem: 0.6 cm at 1 cm from it (before 0.34 cm at 2.6 cm).
- **Not worse:** `steady`, `head`, `knock`, `ground` and `begin` print the same, line for line. `tools/physics.mjs` gives the same numbers apart from the time it takes; `tools/through.mjs` 7 of 42, as before. The main thread needs 6.4 → 5.9 ms for a picture at 60 a second, and 7.5 → 8.4 ms at 30, where every picture holds two steps. A step of the physics in a run: 11.6 → 11.3 and 11.7 ms on a cool computer (`tools/intime.mjs`, T-shirt and jeans).
- **Not done:** In a run a small nick can still show right at the hem, for a picture or two. The cloth's points lie two centimetres apart there, and a bending thigh moves by more than they can follow.
- **Check:** `tools/tight.mjs` fails on the version before.

### Clothes compared with the bones

`tools/even.mjs` asks whether clothes are drawn at the moment of the body. It allowed cloth to be 1.8 times as uneven at 45 pictures a second as at 60, and the bare skeleton is 1.2 to 2.6 times as uneven itself.

- **What changed:** Cloth is compared with the same points carried by the bones alone, both at 45 pictures a second: at most 1.8 times in a walk, 4.5 in a run. The physics now also says it took the 4 ms the check pretends; before, the pace of time followed the load of the computer and the numbers with it. Two outfits side by side: three minutes → one.
- **Is it better?** Eight runs, four of versions known to be right and four known to be wrong. The limit before judged six of them rightly: it failed this version in one of two runs, and did not see clothes that are half a step ahead and half a step behind in turn. The new one judges all eight rightly, a steady half step once only just. The limits were chosen on these eight.

| Cloth against bones at 45 pictures a second, times | Tight top: walk, run | Dress: walk, run |
| --- | --- | --- |
| Now, five runs | 1.2 to 1.4, 1.5 to 1.6 | 1.3 to 1.4, 2.7 to 2.8 |
| `965a110` | 1.6, 2.7 | 1.6, 4.4 |
| `f9ef81b` | 1.2, 1.9 | 1.6, 3.8 |
| Wrong: the commit before `f9ef81b`, clothes at another moment | 1.8, 5.1 | 3.5, 5.6 |
| Wrong on purpose: half a step off, all the time, three runs | 1.7 to 1.9, 1.9 to 2.4 | 2.0 to 3.6, 3.5 to 4.9 |
| Wrong on purpose: half a step ahead and behind in turn | 1.9, 2.6 | 5.4, 6.8 |
| Wrong on purpose: the nearest step, nothing in between | 1.5, 2.0 | 3.3, 4.2 |

- **Decided:** a coat over a sweater in slow motion on a warm laptop is fine for now.

### Hands that lie on the floor

In push-ups, downward dog and the sun salutation the thumb went 6 cm into the floor and the palm 3, while the fingers hovered. "Before" is commit `4f86770`, measured with the same script.

| ![Hands in a push-up and in downward dog. Before: the thumb disappears in the floor and the fingers hover. Now: palm, fingers and thumb lie on it](docs/media/hands-floor.jpg) |
| :---: |
| Above before, below now: the right hand at the top of a push-up from the front and from close by, and the left in downward dog. The floor is drawn see-through, so that one sees what was in it |

| What was wrong | Now | Before → now |
| --- | --- | --- |
| One pose of the hand and one height for everybody | How a hand lies is looked for on the skin of each body, once, when it first goes down (`floor.js`, about 50 ms for both hands): palm and heel pressed flat by 1 to 2 mm, fingers down and a little spread, the thumb at the side, 45° from the index finger | Underside over the floor, 150, 172 and 200 cm: thumb −5.9 to −2.2, palm −3.4 to −0.3, fingers −2.3 to 1.9 cm → everything −0.3 to 0.0 (`tools/hands.mjs`). The same from 145 to 205 cm and with the slider for the size of the hand at both ends |
| The floor only began to pull once a hand had come down, and let go again on the way | The clip knows where the hands will land and they are led there, flat already. The trunk is down a moment before them. Push-up and downward dog are solved again: hands arrive slowly and turned as they will lie | Worst knock of a wrist 26 → 9 mm, elbow 51 → 17, finger tip 37 → 14 |
| The arm changed between two ways of reaching the same spot, or stood still at a limit of a joint | An arm that carries goes on from where it was. If a step takes a joint past its limit, the others are worked out again without it (`ik.js`, `wall`) | |
| A palm crept after the body while it carried | It stays, and the arm makes up for the difference | 1.0 to 3.7 → at most 0.3 cm |

`head`, `knock`, `ground` and `begin` pass as before. Numbers for walking differ by 1 mm and 0.02 g at most, because the file with the movements is rounded as a whole whenever a clip in it is new. So build it once, from the committed file: each build on top
of the last adds another rounding. A push-up begun while standing: worst knock 20 → 11 mm, downward dog 20 → 10, sun salutation 18 → 12.

Not done: the pose `flat` in the Pose tab, the warriors and the hands on the way to prayer is still the old one. Pictures were taken on WebGL 2 only: the Chromium at hand (131) does not draw skin on WebGPU, before this change either. The shape
comes from the same arrays on both.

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

## Pictures

| Night | Night | Night |
| :---: | :---: | :---: |
| <img src="docs/media/face-night-happy.jpg" width="270" alt="Happy face with a buzz cut, night light"> | <img src="docs/media/face-night-sad.jpg" width="270" alt="Sad face with curly hair, night light"> | <img src="docs/media/face-night-copper.jpg" width="270" alt="Face with copper hair, night light"> |
| **Studio** | **Daylight** | **Eye, studio** |
| <img src="docs/media/face-studio.jpg" width="270" alt="Smiling face, studio light"> | <img src="docs/media/face-daylight.jpg" width="270" alt="Smiling face, daylight"> | <img src="docs/media/eye.jpg" width="270" alt="Close-up of a green eye with lashes, brow and skin texture"> |

| | | | |
| :---: | :---: | :---: | :---: |
| <img src="docs/media/body-dress-walk.jpg" width="200" alt="Walking in a dress, night light"> | <img src="docs/media/body-run.jpg" width="200" alt="Running in a sports top and leggings, night light"> | <img src="docs/media/body-wave.jpg" width="200" alt="Waving in a striped T-shirt and skirt, daylight"> | <img src="docs/media/body-drink.jpg" width="200" alt="Drinking from a mug in a sweater and chinos, studio light"> |

Everything above is rendered by the code in this repository, in headless Chrome on WebGL 2.

## Status

A full body for women and men, a wardrobe, movement, 27 actions, six moods, working muscles, motion tracking from a camera or a video, a face from a photo, export as GLB, and a live editor with JSON recipes.
Not built: push reactions and ragdoll, solved starts, stops and turns.

## What it builds on, and what it adds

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

Concept and direction: Andres Villa Torres. Code: Claude Opus 5.6. Licences and full credits are in the [README](README.md#references).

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
| `docs/media/` | Pictures and clips in the README and in this log |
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

Both live in Web Workers (`site/js/cloth/worker.js`) and one WebAssembly file of 120 KB, so the page keeps drawing while they compute. Where there are cores for it, up to four of them stand in line: the first has what is worn next to the
skin, the last one has the hair, and each hands on what lies on the body so far (`site/js/cloth/line.js`). The page
sends the posed skin and gets back cloth and hair guides. While the page builds and draws one picture, the workers are already busy with the next, so body and clothes are always of the same moment. Both take steps of 1/60 s. What is on show lies between two of them, for the body as for clothes and hair, so any rate of pictures
looks even. A step never gets longer. On a computer
that needs more than a sixtieth of a second for one, time passes slower for body, clothes and hair together. Only when no answer comes for a whole second, the graphics card carries the clothes along with the skeleton.

| Step | Where |
| --- | --- |
| Tape measure on the person in a neutral pose | `cloth/measure.js` |
| Pattern pieces from those measurements, plus the sliders and hand edits | `cloth/tailor.js` |
| What was added, sewn or cut by hand on the pattern sheet, and pieces that grow from an edge | `cloth/free.js`, `cloth/grow.js` |
| Triangles, seams, thread directions | `cloth/mesh.js` |
| Pockets, topstitching, buttons, zips and cords | `cloth/trimmings.js`, `cloth/detail.js`, `cloth/solid.js` |
| Cloth: small-step XPBD, threads along warp, weft and bias, isometric bending, contact planes from the moving skin, Coulomb friction, layers | `pipeline/physics/cloth.c` |
| Hair: discrete elastic rods reduced to positions, stiffness of real hair (about 92,000 cm⁴/s²), the head as a distance field, friction and volume through a grid | `pipeline/physics/hair.c` |
| Where hair begins: one line round the head, with sliders for height, temples and the point in the middle | `hair/hairline.js` |
| Combing: guides grown along a style, left to hang, strands laid between them in locks; the brushes | `hair/groom.js`, `hair/brush.js` |
| Where every point of a strand is in this picture, what light it gets, and whether it can be seen: worked out once, on the graphics card | `hair/laid.js` |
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
| Faces of 240 random people against published measurements (`tools/faces.mjs`), men and women in mm | nose width 37.1 and 30.5 (published 36.6 and 31.2), lower face 67.4 and 63.2 (66.8 and 66.0), mouth 53.4 and 48.0 (51.1 and 47.3), lips 15.0 and 15.3 high (13.1 and 11.8), jaw width 114.0 and 102.1 (113.5 and 107.6) |
| Skin through clothes while a body slider is dragged (`tools/through.mjs`) | 42 slider ends in three outfits: none after letting go; while still held 9 show between 0.5 and 1.9 % of the covered skin, at most 0.70 cm outside (before 5, 0.63 cm) |
| Does anything jump? Worst knock of a knee or foot, five bodies from 145 to 205 cm (`tools/knock.mjs`), before in brackets | walk 19 mm (144), run 31 (115), start and stop 17 (213), stop from a run 33 (405), turn round 30 (254); ten minutes of steering at random 53 (435), and none over 60 (1,044) |
| How quietly the head rides, the same five bodies (`tools/head.mjs`); before the head had a gimbal in brackets | pushed forward and back in a walk with 0.08 to 0.09 g (0.56 to 0.62), in a run 0.07 to 0.13 g (0.63 to 0.67). Hardest push: start and stop 0.5 g (2.0), between walk and run 0.6 (3.2), stop from a run 0.6 (2.6), a sharp turn in a walk 1.0 (2.5), in a run 1.7 (4.1). Ribs tilt against hips by 5.1 to 5.6° to the front (1.5 to 1.7) and 9.7 to 10.7° to the side (7.0 to 7.7); people: 4.7 and 13.0 |
| How hard a heel is braked as it lands, the same five bodies | walk 4.4 to 6.0 g (19 to 21), run 9.4 to 13.0 g (21 to 23) |
| Every action begun while standing, walking and running, at eight moments of a stride (`tools/begin.mjs`) | standing at most 34 mm, out of a walk 53, out of a run 41 (before 174, 713 and 509) |
| Unevenness of cloth at 45 pictures a second, against the same points carried by the bones alone (`tools/even.mjs`) | walk 1.2 to 1.4 times (allowed 1.8), run 1.5 to 1.6 times for a tight top and 2.7 to 2.8 for a dress (allowed 4.5). In mm, in a run at 60 and at 45: tight top 0.5 and 0.8, dress 2.0 to 2.6 and 3.8 to 4.0 |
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

## Running the checks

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
node tools/hands.mjs                     # push-up, downward dog, sun salutation: do thumbs, palms and fingers lie on the floor, for 18 bodies and hands?
node tools/even.mjs                      # are clothes drawn at the moment of the body, at 45 pictures a second as at 60? Compared with the bones alone
node tools/intime.mjs                    # do clothes and hair get their steps in time, and never a long one? Opens a visible Chrome; `table` or `slow` for one half of it
node tools/drawn.mjs                     # does skin come through clothes, and do they stay with the body? 14 outfits, 3 bodies, 5 movements, 35 to 40 minutes; `quick` for two
node tools/tight.mjs                     # does skin come through tight shorts in a walk and a run? Two women and two men, 150 to 200 cm
node tools/poses.mjs                     # nine poses set with the handles: do they come to rest?
node tools/clothes.mjs                   # clothes that go together and what the editor offers
node tools/physics.mjs                   # cloth and hair on moving bodies, with numbers
node tools/fit.mjs 40                    # dresses 40 random people and checks the fit
node tools/inside.mjs 10 20              # is every arm still in its sleeve? Ten random people move for 20 seconds each
node tools/swing.mjs                    # does hair hang, swing and come to rest as one body? 5 styles and a collar, a woman and a man, about 6 minutes; names of styles for less
node tools/hair.mjs                      # is every strand of every hairstyle drawn, lit and as long as it was combed, and outside of the body?
node tools/strands.mjs                   # what drawing the hair costs: pixels shaded, corners, time, from three distances; PORT for another version
node tools/looks.mjs                     # every hairstyle from four sides as a sheet of pictures
node tools/body.mjs                      # a tape measure on the skin, beside measured women and men
PORT=8124,8123 node tools/bench.mjs      # what a step of clothes and hair costs, two versions of the page in turns
node tools/line.mjs 40                   # do several threads work out exactly what one does, and how much faster?
node tools/nedo.mjs                      # the neural solver: its gradients, and a dressed person who walks (needs WebGPU)
node tools/marks.mjs work/own 0 200      # pictures for learning to read photos; pipeline/marks.py says how it goes on
node tools/foreign.mjs work/foreign 1 60 # people from another program, ara3d, for the same purpose
node tools/photo.mjs work/foreign        # how close the face from a photo comes
```

Install what they need once: `npm install --no-save --no-package-lock playwright-core three@0.187.0`. Then set `CHROME` to the
path of your Chrome; three.js comes from `node_modules/`. `clothes.mjs` saves its pictures in `/tmp`.
`shot.mjs` takes pictures of `site/dev.html`, and needs Python with OpenCV as well.

Leave `check.mjs`, `up.sh` and `sync.sh` alone: they belong to the original machine. `check.mjs` needs a file that is not in the
repository, and `sync.sh` deletes a `site/` folder before copying over it.
