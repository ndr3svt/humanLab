// node tools/artifact.mjs folder    : a copy of the page for a Claude artifact. There only certain file types reach a page, so the binary files go along as text (site/js/data.js reads both)
import fs from 'fs'; import path from 'path';
const to = process.argv[2]; if (!to) throw Error('Where to?'); fs.rmSync(to, { recursive: true, force: true }); fs.cpSync('site', to, { recursive: true }); fs.rmSync(path.join(to, 'dev.html'), { force: true });
for (const f of fs.readdirSync(to, { recursive: true })) if (f.endsWith('.bin')) { const p = path.join(to, f); fs.writeFileSync(p + '.txt', fs.readFileSync(p).toString('base64')); fs.rmSync(p); }
