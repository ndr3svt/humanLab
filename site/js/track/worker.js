// Keeps the tracker off the main thread, so that looking for the person never holds up the drawing.
import { tracker } from './look.js';
const run = tracker(d => postMessage(d)); onmessage = e => run(e.data);
