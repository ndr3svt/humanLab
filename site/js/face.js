// Everything that keeps the face alive: layered expressions, emotions, blinks, eye movements, speech shapes.
export const EXPR = ['browLowerer_L','browLowerer_R','cheekPuff_L','cheekPuff_R','cheekRaiser_L','cheekRaiser_R','cheekSuck_L','cheekSuck_R','chinRaiser_B','chinRaiser_T','dimpler_L','dimpler_R','eyesClosed_L','eyesClosed_R','eyesLookDown_L','eyesLookDown_R','eyesLookLeft_L','eyesLookLeft_R','eyesLookRight_L','eyesLookRight_R','eyesLookUp_L','eyesLookUp_R','innerBrowRaiser_L','innerBrowRaiser_R','jawDrop','jawSidewaysLeft','jawSidewaysRight','jawThrust','lidTightener_L','lidTightener_R','lipCornerDepressor_L','lipCornerDepressor_R','lipCornerPuller_L','lipCornerPuller_R','lipFunneler_LB','lipFunneler_LT','lipFunneler_RB','lipFunneler_RT','lipPressor_L','lipPressor_R','lipPucker_L','lipPucker_R','lipStretcher_L','lipStretcher_R','lipSuck_LB','lipSuck_LT','lipSuck_RB','lipSuck_RT','lipTightener_L','lipTightener_R','lipsToward_LB','lipsToward_LT','lipsToward_RB','lipsToward_RT','lowerLipDepressor_L','lowerLipDepressor_R','mouthLeft','mouthRight','nasolabialFurrow_L','nasolabialFurrow_R','noseWrinkler_L','noseWrinkler_R','nostrilCompressor_L','nostrilCompressor_R','nostrilDilator_L','nostrilDilator_R','outerBrowRaiser_L','outerBrowRaiser_R','upperLidRaiser_L','upperLidRaiser_R','upperLipRaiser_L','upperLipRaiser_R'];
const IX = Object.fromEntries(EXPR.map((n, i) => [n, i]));
// compact notation: a name without a side drives both sides (right a little weaker, faces are not symmetric)
export function expand(o) { const e = new Float32Array(72); for (const k in o) { if (k in IX) e[IX[k]] += o[k]; else for (const s in IX) if (s.startsWith(k + '_')) e[IX[s]] += o[k] * (s.includes('_R') ? .93 : 1); } return e; }
export const EMOTIONS = {
  neutral: { face: {}, posture: {}, gait: { speed: 1 }, flush: 0, blink: 1 },
  happy: { face: { lipCornerPuller: .62, cheekRaiser: .45, lidTightener: .12, dimpler: .12, outerBrowRaiser: .10, upperLipRaiser: .08, jawDrop: .03 }, posture: { spine_bend0: -.05, spine_bend1: -.06, head_bend: -.05 }, gait: { speed: 1.08 }, flush: .25, blink: 1.05 },
  sad: { face: { innerBrowRaiser: .75, browLowerer: .28, lipCornerDepressor: .55, chinRaiser: .30, eyesLookDown: .22, eyesClosed: .13 }, posture: { spine_bend0: .10, spine_bend1: .13, neck_bend: .12, head_bend: .12, clav: .05 }, gait: { speed: .82 }, flush: .1, blink: .8 },
  angry: { face: { browLowerer: .95, lidTightener: .5, upperLidRaiser: .18, noseWrinkler: .25, lipPressor: .4, lipTightener: .35, nostrilDilator: .4 }, posture: { spine_bend0: .05, neck_bend: .08, head_bend: -.02, clav: .06, arm: .10, fist: .8 }, gait: { speed: 1.12 }, flush: .6, blink: .6 },
  afraid: { face: { innerBrowRaiser: .8, outerBrowRaiser: .5, browLowerer: .35, upperLidRaiser: .8, lipStretcher: .45, jawDrop: .16, nostrilDilator: .3 }, posture: { spine_bend0: -.04, spine_bend1: .06, neck_bend: -.08, clav: .16, arm: .14 }, gait: { speed: .95 }, flush: -.35, blink: 1.7 },
  tired: { face: { eyesClosed: .36, innerBrowRaiser: .22, lipCornerDepressor: .16, jawDrop: .04, browLowerer: .1 }, posture: { spine_bend0: .08, spine_bend1: .12, neck_bend: .10, head_bend: .08 }, gait: { speed: .78 }, flush: -.1, blink: 1.3 },
};
const VIS = [{ jawDrop: .32, lowerLipDepressor: .25 }, { lipPucker: .55, jawDrop: .12, lipFunneler: .25 }, { lipStretcher: .3, jawDrop: .10, lowerLipDepressor: .3, upperLipRaiser: .1 }, { lipPressor: .45, lipsToward: .3 }, { jawDrop: .20, lipFunneler: .35 }, { jawDrop: .08, lipSuck_LB: .5, lipSuck_RB: .5, upperLipRaiser: .12 }, { jawDrop: .15, lipCornerPuller: .15, lowerLipDepressor: .15 }].map(expand);
export class Face {
  constructor(seed = 1) { this.lids = [1, 1]; this.t = 0; this.r = (() => { let s = seed * 9301 + 49297; return () => (s = (s * 16807) % 2147483647) / 2147483647; })(); this.base = new Float32Array(72); this.user = new Float32Array(72); this.extra = new Float32Array(72); this.out = new Float32Array(72); this.emo = { neutral: 1 }; this.target = 'neutral'; this.blink = 0; this.nextBlink = 1.5; this.bt = -1; this.sac = [0, 0]; this.nextSac = 1; this.gaze = [0, 0]; this.want = [0, 0]; this.talk = 0; this.vis = new Float32Array(72); this.nextVis = 0; this.vt = 0; this.gst = [0, 0]; this.emoE = Object.fromEntries(Object.entries(EMOTIONS).map(([k, v]) => [k, expand(v.face)])); this.auto = true; this.strength = 1; }
  setEmotion(n, strength = 1) { if (EMOTIONS[n]) { this.target = n; this.strength = strength; } }
  // want: [yaw, pitch] of the gaze target relative to the head, radians
  update(dt, want = [0, 0]) {
    // rest: 1 while somebody works on this face: then eyes and features keep still
    const rest = this.rest || 0; this.t += dt * (1 - rest); if (rest > .3) { this.sac = [0, 0]; this.nextSac = Math.max(this.nextSac, .4); this.nextBlink = Math.max(this.nextBlink, .5); } const o = this.out, t = this.t, k = 1 - Math.exp(-dt * 3.2);
    for (const n in EMOTIONS) { const g = n === this.target ? 1 : 0; this.emo[n] = (this.emo[n] || 0) + (g - (this.emo[n] || 0)) * k; }
    o.fill(0); for (const n in this.emo) { const w = this.emo[n] * (n === 'neutral' ? 1 : this.strength); if (w > .002) { const e = this.emoE[n]; for (let i = 0; i < 72; i++) o[i] += e[i] * w; } }
    if (this.auto) {
      // tiny drifts so that no feature is ever frozen
      const d = (f, p) => Math.sin(t * f + p) * .5 + Math.sin(t * f * 1.7 + p * 2.3) * .5; o[22] += .05 + .05 * d(.31, 1); o[23] += .05 + .05 * d(.31, 1.3); o[0] += Math.max(0, .06 * d(.23, 4)); o[1] += Math.max(0, .06 * d(.23, 4.2)); o[32] += .04 + .03 * d(.19, 2); o[33] += .03 + .03 * d(.21, 2.1); o[38] += Math.max(0, .10 * d(.17, 5)); o[39] += Math.max(0, .10 * d(.17, 5)); o[64] += .05 + .06 * Math.sin(t * 1.55); o[65] += .05 + .06 * Math.sin(t * 1.55);
    }
    // a tracked face takes over; what it does not cover keeps living
    const D = this.drive, dw = D ? D.w : 0; if (dw > .002) { for (let i = 0; i < 72; i++) o[i] += (D.e[i] - o[i]) * dw; if (dw > .5) { this.nextBlink = Math.max(this.nextBlink, .6); this.nextSac = Math.max(this.nextSac, .3); this.sac = [0, 0]; } want = [want[0] + (D.gaze[0] - want[0]) * dw, want[1] + (D.gaze[1] - want[1]) * dw]; }
    // eyes: fast saccades with small corrective jumps, micro drift, vergence handled by the caller
    if (this.auto && (this.nextSac -= dt) < 0) { const big = this.r() < .22; this.sac = [(this.r() - .5) * (big ? .22 : .045), (this.r() - .5) * (big ? .10 : .03)]; this.nextSac = .35 + this.r() * (big ? .8 : 1.9); if (big && this.r() < .4) this.nextBlink = Math.min(this.nextBlink, .02); }
    const wx = want[0] + this.sac[0], wy = want[1] + this.sac[1], dx = wx - this.gaze[0], dy = wy - this.gaze[1], dist = Math.hypot(dx, dy), sp = Math.min(1, dt * (dist > .02 ? 8 / Math.max(dist, .05) : 14)); if (dist > .45 && this.bt < 0 && dw < .5) this.nextBlink = Math.min(this.nextBlink, .01);
    this.gaze[0] += dx * sp; this.gaze[1] += dy * sp; const gx = this.gaze[0], gy = this.gaze[1];
    // lids follow the vertical gaze; skin around the eye follows the horizontal one
    const dn = Math.max(0, -gy) * 1.5, up = Math.max(0, gy) * 1.6; o[14] += dn; o[15] += dn; o[20] += up; o[21] += up; const l = Math.max(0, gx), r = Math.max(0, -gx); o[16] += l; o[17] += l; o[18] += r; o[19] += r;
    // blink: 70 ms down, short hold, 160 ms up
    if (this.auto && this.bt < 0 && (this.nextBlink -= dt) < 0) { this.bt = 0; let rate = 0; for (const n in this.emo) rate += this.emo[n] * EMOTIONS[n].blink; this.nextBlink = (1.8 + this.r() * 4.2) / Math.max(.3, rate); if (this.r() < .12) this.nextBlink = .18; }
    let b = 0; if (this.bt >= 0) { this.bt += dt; const q = this.bt; b = q < .075 ? q / .075 : q < .11 ? 1 : Math.max(0, 1 - (q - .11) / .17); b = b * b * (3 - 2 * b); if (q > .29) this.bt = -1; } this.blink = b;
    // speech: rhythm of visemes inside phrases
    if (this.talk > .01) { if ((this.nextVis -= dt) < 0) { const phrase = Math.sin(t * .9) + .5 * Math.sin(t * 2.3) > -.75; this.vis = phrase ? VIS[Math.floor(this.r() * VIS.length)] : null; this.nextVis = .075 + this.r() * .10; this.va = .6 + this.r() * .6; } this.vc ||= new Float32Array(72); const q = 1 - Math.exp(-dt * 20); for (let i = 0; i < 72; i++) { this.vc[i] += ((this.vis ? this.vis[i] * this.va : 0) - this.vc[i]) * q; o[i] += this.vc[i] * this.talk; } const em = Math.max(0, Math.sin(t * 1.7) * Math.sin(t * .77)); o[66] += em * .3 * this.talk; o[67] += em * .3 * this.talk; o[22] += em * .25 * this.talk; o[23] += em * .25 * this.talk; }
    for (let i = 0; i < 72; i++) o[i] = Math.min(1.15, Math.max(0, o[i] + this.user[i] + this.extra[i] + (this.show ? this.show[i] : 0)));
    for (const i of [12, 13]) { const e = o[i]; o[i] = Math.min(1, e + (1 - e) * b) * this.lids[i - 12]; } if (b > 0) { o[68] *= 1 - b; o[69] *= 1 - b; o[14] *= 1 - b * .8; o[15] *= 1 - b * .8; o[20] *= 1 - b; o[21] *= 1 - b; }
    let fl = 0; for (const n in this.emo) fl += this.emo[n] * EMOTIONS[n].flush; this.flush = fl; return o;
  }
}
