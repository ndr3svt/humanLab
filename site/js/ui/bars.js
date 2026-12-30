// Beside the person while muscles are looked at: the ones that work hardest right now, left and right, from nothing to all they have. A name keeps its line as long as it matters, so that the eye can follow it
import { el } from './el.js';
const ROWS = 8;
export class Bars {
  constructor(lab, root) {
    this.lab = lab; this.rows = Array.from({ length: ROWS }, () => { const name = el('span', { class: 'who' }), l = el('i'), r = el('i'); return { name, l, r, key: -1, box: el('div', { class: 'bar' }, name, el('b', {}, l), el('b', {}, r)) }; });
    this.strain = el('span', { class: 'who' }); this.box = el('div', { id: 'bars', role: 'group', 'aria-label': 'How hard the muscles work' }, el('div', { class: 'bar top' }, el('span', { class: 'who' }, 'Effort'), el('em', {}, 'Left'), el('em', {}, 'Right')), ...this.rows.map(r => r.box), this.strain); this.box.hidden = true; root.append(this.box); this.t = 0;
  }
  frame() {
    const h = this.lab.human, E = h.effort, on = h.inner === 'muscles' && !!E; if (this.box.hidden === on) { this.box.hidden = !on; this.changed?.(); } if (!on) return; const now = performance.now(); if (now - this.t < 90) return; const dt = Math.min(.3, (now - this.t) / 1000); this.t = now;
    const n = E.n, A = E.act, S = this.slow ||= new Float32Array(n); for (let i = 0; i < n; i++) { const a = Math.max(A[i * 2], A[i * 2 + 1]); S[i] += (a - S[i]) * (1 - Math.exp(-dt / (a > S[i] ? .25 : 1.6))); }
    // a line changes hands only when somebody else works clearly harder
    const best = [...S.keys()].filter(i => S[i] > .06).sort((a, b) => S[b] - S[a]).slice(0, ROWS), free = this.rows.filter(r => !best.includes(r.key) && (r.key < 0 || S[r.key] < .7 * S[best.at(-1) ?? 0] || S[r.key] < .05)), come = best.filter(i => !this.rows.some(r => r.key === i)); for (const r of free) { r.key = come.shift() ?? -1; r.name.textContent = r.key < 0 ? '' : E.table[r.key].name; }
    for (const r of this.rows) { r.box.style.opacity = r.key < 0 ? 0 : 1; if (r.key < 0) continue; r.l.style.scale = A[r.key * 2 + 1].toFixed(3) + ' 1'; r.r.style.scale = A[r.key * 2].toFixed(3) + ' 1'; }
    const kg = Math.max(E.load.l, E.load.r), t = (kg > .5 ? `${Math.round(kg)} kg in each hand. ` : '') + `Exertion ${Math.round(E.strain * 100)} %`; if (this.strain.textContent !== t) this.strain.textContent = t;
  }
}
