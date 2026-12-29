// node tools/moves.mjs out.jpg [m|f] [muscles|bones]   : every test movement at the same moments from the same cameras, so that two versions can be laid side by side.
// In headless Chrome, no worker, fixed steps: the same picture every time. Needs tools/serve.mjs on port 8123 (PORT for another), playwright-core, three, and Python with OpenCV for the sheet
import { chromium } from 'playwright-core'; import fs from 'fs'; import { execFileSync } from 'child_process';
const [, , out = 'moves.jpg', sex = 'm', inner = ''] = process.argv, port = process.env.PORT || 8123, W = 420, H = 520;
// what to do, at which seconds, camera: from which side (degrees), height, distance, how far in front of the hips it looks
const LIST = [['stand', [1], 0, 90, 730], ['stand', [1.2], 90, 90, 730], ['walk', [3, 3.13, 3.26, 3.39], 90, 90, 730], ['run', [3, 3.09, 3.18, 3.27], 90, 92, 730], ['squat', [1.2, 1.8], 52, 84, 700], ['jump', [.72, .92, 1.12, 1.42], 60, 108, 860], ['pushup', [.5, 1.3, 2.75, 3.65], 66, 62, 860, 0], ['curl1', [2.1], 42, 128, 300], ['curl10', [2.1, 2.9], 42, 128, 300], ['sidebend', [1.6], 8, 102, 800], ['armsup', [1.8], 24, 112, 860],
  ['lunges', [1.2, 3.6], 64, 84, 800], ['oneleg', [2.6], 45, 90, 760], ['tiptoe', [2.1], 45, 92, 760], ['tree', [4.4], 22, 108, 900], ['chair', [3.4], 60, 92, 800], ['warrior1', [5.4], 36, 104, 900], ['warrior2', [5.2], 8, 82, 1040], ['warrior3', [4], 72, 84, 1000, 10], ['triangle', [5.6], 8, 92, 900], ['dog', [5.9], 76, 56, 900, -25], ['sun', [2.2, 5.4, 7.4], 70, 88, 940, -15]];
const b = await chromium.launch({ executablePath: process.env.CHROME || '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: W, height: H } }); p.on('pageerror', e => console.log('ERROR', e.message)); await p.goto(`http://localhost:${port}/dev.html?w=${W}&h=${H}`); await p.waitForFunction(() => window.hl?.ready, null, { timeout: 180000 });
await p.evaluate(async ([sex, inner]) => {
  const { RC, lab, h, world } = hl; let r = RC.normalise({}); if (sex === 'f') { r = RC.setSex(r, 'f'); r.hair.style = 'bun'; } Object.assign(r.clothes, sex === 'f' ? { top: 'sports', bottom: 'leggings', tee: '#5b3b41', jeans: '#3a444d' } : { top: 'fitted', bottom: 'cycling', tee: '#c9c5bb', jeans: '#33424a' }); r.light = 'grey'; lab.load(r); await lab.ready; await h.combing; h.motion.fidget = 0;
  for (const k in world.G) world.G[k].traverse(o => o.layers?.disableAll()); world.mug.traverse(o => o.layers.disableAll()); world.k = { step: 0, stool: 0 }; world.uStep.value = world.uStool.value = 0; hl.run(1); if (inner && h.inside) await h.inside(inner);
}, [sex, inner]);
const files = []; for (const [what, times, side, y, far, ahead = 0] of LIST) {
  const ok = await p.evaluate(what => { const { lab, h } = hl, A = h.actions; while (A.cur) { A.cur.def.hold = false; A.end(); } lab.setMove(null, 0); hl.t = 0; for (let i = 0; i < 60; i++) lab.step(1 / 60); if (/stand/.test(what)) return true; if (/walk|run/.test(what)) { lab.setMove([0, 1], what === 'run' ? 350 : 142); return true; } return A.play(what); }, what); if (ok !== true) { console.log(what, ok); continue; }
  for (const t of times) { await p.evaluate(async ([t, side, y, far, ahead]) => { const { lab, h, stage } = hl, M = h.motion; while (hl.t < t - 1e-6) { lab.step(1 / 60); hl.t += 1 / 60; } const x = M.pos.x + Math.sin(M.yaw) * ahead, z = M.pos.z + Math.cos(M.yaw) * ahead; hl.cam(side + M.yaw * 57.3, 3, far, x, y, z, 17); (stage || lab.stage).focus(x, y, z, far > 400 ? 130 : 60); await hl.shot(); }, [t, side, y, far, ahead]); const f = `/tmp/moves_${process.pid}_${files.length}.png`; await p.screenshot({ path: f, timeout: 180000 }); files.push([what, f]); }
}
await b.close();
execFileSync('python3', ['-I', '-c', `
import cv2,numpy as np,json,sys
F=json.loads(sys.argv[1]);n=5;I=[]
for k,f in F:
    a=cv2.imread(f);cv2.putText(a,k,(10,24),cv2.FONT_HERSHEY_SIMPLEX,.6,(20,20,20),1,cv2.LINE_AA);I.append(a)
while len(I)%n:I.append(np.full_like(I[0],255))
cv2.imwrite(sys.argv[2],np.vstack([np.hstack(I[i:i+n]) for i in range(0,len(I),n)]),[1,90])`, JSON.stringify(files), out]); for (const [, f] of files) fs.unlinkSync(f); console.log(out, files.length, 'pictures');
