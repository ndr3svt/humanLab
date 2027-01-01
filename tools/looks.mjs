// node tools/looks.mjs out.jpg hair|body [f|m|fm] [names,of,styles]   : the same people from the same cameras, so that two versions can be laid side by side.
// hair: every hairstyle from the front, half from the side, from the side and from behind, close by. body: front, half, side and back in tight clothes, without hair in the way.
// In headless Chrome, no worker, fixed steps: the same picture every time. Needs tools/serve.mjs on port 8123 (PORT for another), playwright-core, three, and Python with OpenCV for the sheet.
// LIGHT=studio|grey|daylight|window|golden|night, SIZE=width of one picture, COLOR=#3f2f24 for the hair, VIEWS=0,-38,-90,180 (degrees), SET='{"length":1.2}' for the hair's other settings, RAW=folder for single pictures
import { chromium } from 'playwright-core'; import fs from 'fs'; import { execFileSync } from 'child_process';
const [, , out = 'looks.jpg', what = 'hair', who = 'fm', names = ''] = process.argv, E = process.env, port = E.PORT || 8123, body = what === 'body', W = +(E.SIZE || 360), H = Math.round(W * (body ? 1.9 : 1.22));
const views = (E.VIEWS || (body ? '0,-40,-90,180' : '0,-38,-90,180')).split(',').map(Number), styles = names ? names.split(',') : body ? ['bun'] : ['buzz', 'crop', 'swept', 'slick', 'curly', 'coils', 'bob', 'long', 'waves', 'pony', 'braid', 'bun', 'knot'];
const b = await chromium.launch({ executablePath: E.CHROME || '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: W, height: H } }); p.setDefaultTimeout(3e6); p.on('pageerror', e => console.log('ERROR', e.message)); p.on('console', m => { if (m.type() === 'error') console.log('CONSOLE', m.text().slice(0, 600)); });
await p.goto(`http://localhost:${port}/dev.html?w=${W}&h=${H}`); await p.waitForFunction(() => window.hl?.ready, null, { timeout: 240000 });
await p.evaluate(() => { const { world } = hl; for (const k in world.G) world.G[k].traverse(o => o.layers?.disableAll()); world.mug.traverse(o => o.layers.disableAll()); world.k = { step: 0, stool: 0 }; world.uStep.value = world.uStool.value = 0; hl.nolook = true; });
const files = [], raw = E.RAW; if (raw) fs.mkdirSync(raw, { recursive: true });
for (const sex of who) for (const style of styles) {
  const t0 = Date.now(), r = await p.evaluate(async ([sex, style, body, light, color, set]) => {
    const { RC, lab, h } = hl; let r = RC.normalise({}); if (sex === 'f') r = RC.setSex(r, 'f'); r.hair = { ...r.hair, style, ...(color ? { color } : {}), ...set };
    Object.assign(r.clothes, body ? (sex === 'f' ? { top: 'sports', bottom: 'leggings', tee: '#5b3b41', jeans: '#3a444d', feet: 'bare' } : { top: 'fitted', bottom: 'cycling', tee: '#c9c5bb', jeans: '#33424a', feet: 'bare' }) : { top: sex === 'f' ? 'tank' : 'tee', tee: '#8b9a8e' });
    r.light = light; lab.load(r); await lab.ready; await h.combing; h.motion.fidget = 0; h.face.auto = false; hl.run(2.5); return { n: h.hair.g?.n || 0, seg: h.hair.g?.seg || 0 };
  }, [sex, style, body, E.LIGHT || 'studio', E.COLOR || '', JSON.parse(E.SET || '{}')]);
  for (const v of views) { await p.evaluate(async ([v, body, long]) => { const { h, st, lab } = hl, m = h.motion, k = m.scale; if (body) { hl.cam(v + m.yaw * 57.3, 2, 760 * k, m.pos.x, m.pos.y + 87 * k, m.pos.z, 15.4); st.focus(m.pos.x, 88, m.pos.z, 112); } else { h.group.updateMatrixWorld(); const e = h.headM.elements, y = long ? 153 : 162, q = m.toWorld([e[4] * y + e[8] * 3 + e[12], e[5] * y + e[9] * 3 + e[13], e[6] * y + e[10] * 3 + e[14]]); hl.cam(v + m.yaw * 57.3, 3, long ? 205 : 128, ...q, 20); st.focus(...q, 46); } await hl.shot(); }, [v, body, /bob|long|waves|pony/.test(style)]);
    const f = `${raw || '/tmp'}/looks_${raw ? '' : process.pid + '_'}${sex}_${style}_${v}.png`; await p.screenshot({ path: f, timeout: 240000 }); files.push([`${sex} ${style}`, f]); }
  console.log(sex, style, JSON.stringify(r), Date.now() - t0, 'ms');
}
await b.close();
execFileSync('python3', ['-I', '-c', `
import cv2,numpy as np,json,sys
F=json.loads(sys.argv[1]);n=int(sys.argv[3]);I=[]
for k,f in F:
    a=cv2.imread(f);cv2.putText(a,k,(8,20),cv2.FONT_HERSHEY_SIMPLEX,.5,(20,20,20),1,cv2.LINE_AA);I.append(a)
while len(I)%n:I.append(np.full_like(I[0],255))
cv2.imwrite(sys.argv[2],np.vstack([np.hstack(I[i:i+n]) for i in range(0,len(I),n)]),[1,90])`, JSON.stringify(files), out, String(+(E.COLS || 0) || views.length * (body ? 1 : 2))]); if (!raw) for (const [, f] of files) fs.unlinkSync(f); console.log(out, files.length, 'pictures');
