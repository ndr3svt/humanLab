// Cloth and hair count as lying still when fewer than this part of their points go further than so many centimetres in a step (a centimetre and a half in a second). Then they are worked out in one step of
// four only (engine.js calm). A few always tremble, caught between two folds: that they stop too is no loss
export const STILL = [.015, .025];
// Hair has to lie stiller than that: one lock that still swings when it begins would swing on in slow motion. And it sticks to the shoulder while the head carries it, so it is worked out again as soon as the head has gone
// a tenth of a millimetre. [which part of the points, how far in a step, for how long in seconds, how far the head may go in between, cm]
export const HUSH = [.0005, .02, .4, .012];
