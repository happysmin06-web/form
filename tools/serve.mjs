/* 시험용 작은 서버: node tools/serve.mjs [폴더] [포트] */
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const [root = '.', port = 8123] = process.argv.slice(2), base = path.resolve(root), type = { html: 'text/html; charset=utf-8', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', wasm: 'application/wasm', json: 'application/json', webmanifest: 'application/manifest+json', png: 'image/png', jpg: 'image/jpeg', mp4: 'video/mp4' };
http.createServer((q, r) => {
  let f = path.join(base, decodeURIComponent(q.url.split('?')[0])); if (q.url.split('?')[0].endsWith('/')) f = path.join(f, 'index.html');
  if (f !== base && !f.startsWith(base + path.sep)) { r.writeHead(403); return r.end(); }
  fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': type[f.split('.').pop()] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(e ? '' : b); });
}).listen(port, () => console.log('http://localhost:' + port));
