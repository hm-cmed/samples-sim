// ブラウザ確認の共通部分(簡易サーバーとChromium)
import { createRequire } from 'node:module'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const { chromium } = createRequire('/')('playwright'), root = path.resolve(import.meta.dirname, '..');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm' };
export async function open(viewport = { width: 1280, height: 760 }, extra = {}) {
  const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); if (extra[u]) { r.writeHead(200); return r.end(fs.readFileSync(extra[u])); } const f = path.join(root, u.replace(/\/$/, '/index.html')); if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(0);
  await new Promise(r => srv.once('listening', r));
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }), pg = await b.newPage({ viewport }), errs = [];
  pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => m.type() === 'error' && errs.push(m.text())); pg.on('dialog', d => d.accept());
  await pg.goto(`http://localhost:${srv.address().port}/`);
  return { pg, errs, close: async () => { await b.close(); srv.close(); } };
}
/** 評価モードを、指定した手順の直前まで済ませた状態にする */
export const jump = (pg, id) => pg.evaluate(id => { const { S } = __sim; for (const s of S.proc.steps) { if (s.id === id) break; if (S.done.has(s.id)) continue; S.begin(s.id); S.finish(s.id, { skip: true }); } if (S.proc.id !== 'ecg') { S.f.site = { x: 5, z: 1.5, id: 'median', dir: 16.7 }; S.f.tqOn = S.t; S.f.cleanEnd = S.t - 35; S.f.anchorCm = 2.5; } __sim.start(id); }, id);
