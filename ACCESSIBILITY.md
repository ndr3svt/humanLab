# Accessibility

Human Lab should be usable by as many people as possible. It is a 3D picture steered by an editor, and that sets limits. This page says what
works today, what does not, and how to tell us. It is not a claim to meet WCAG: no full audit has been done, and none with people who use
assistive technology.

## What works

- **Keyboard.** The editor's tabs, buttons and sliders can be reached and used with the keyboard, and arrow keys move between the tabs. WASD or
  the arrow keys walk, Shift runs, Space jumps. In the living body, the buttons around the axes turn the view, and pose handles and
  sculpting points move with the arrow keys.
- **Names for screen readers.** Tabs, buttons and sliders have names, and say whether they are chosen and what value they have.
- **Less motion.** With "reduce motion" switched on in the system, idle fidgeting and interface animation stop, the living body
  also switches off motion blur, and the story shows still figures instead of walking ones.
- **Contrast.** In the living body's studio light, text has a contrast of at least 5.2 to 1. Options that cannot be used right now are paler.
- **The story** has descriptions for its pictures.

## What does not work yet

- **The 3D picture is not described.** A screen reader hears that there is a person in a studio, not how the person looks or what they are doing.
- **Some tools need a pointer:** free orbiting and zooming, freehand sculpting, brushing hair, and pulling or pinning cloth.
- **WASD and the arrow keys are taken** by walking as long as no text field, slider or tab has the focus.
- **English only.**
- **It needs a graphics card.** WebGPU or WebGL 2 is required, and the page loads tens of megabytes.
- Contrast has not been measured in every light and every version.

## Where it has been tried

The keyboard, names and contrast above were checked in Chromium on Linux on 31 December 2026, for the first version and the living body.
Screen readers, voice control and screen magnifiers have not been tested. Reports about them help a lot.

## Telling us about a barrier

Open an [accessibility issue](https://github.com/ndr3svt/humanLab/issues/new?template=accessibility.yml). Say what you wanted to do, what got
in the way, and which browser and assistive technology you use. Improvements are welcome as pull requests too; see
[CONTRIBUTING.md](CONTRIBUTING.md).
