/* 인터넷이 없을 때 열리려면 앱이 쓰는 파일이 모두 sw.js의 FILES에 있어야 한다. 판 번호도 두 곳이 같아야 한다 */
import fs from 'node:fs'; import path from 'node:path';
let good = 0, bad = 0; const ok = (n, c, x = '') => { if (c) good++; else bad++; console.log(c ? 'OK  ' : 'FAIL', n, c ? '' : JSON.stringify(x)); };
const root = new URL('..', import.meta.url).pathname, read = f => fs.readFileSync(path.join(root, f), 'utf8'), sw = read('sw.js'), html = read('index.html');
const FILES = new Function(sw.match(/const FILES = \[[\s\S]*?\];/)[0] + 'return FILES')().map(f => path.normalize(f)), need = new Set();
const walk = f => { if (need.has(f)) return; need.add(f); for (const [, g] of read(f).matchAll(/(?:from|import\()\s*'(\.[^']+)'/g)) walk(path.normalize(path.join(path.dirname(f), g))); };
for (const [, f] of html.matchAll(/<script[^>]+src="([^"]+)"/g)) walk(path.normalize(f)); for (const [, f] of html.matchAll(/<link rel="(?:stylesheet|manifest)"[^>]*href="([^"]+)"/g)) need.add(path.normalize(f)); for (const [, f] of read('app.css').matchAll(/url\("?([^")]+)"?\)/g)) if (!f.startsWith('data:')) need.add(path.normalize(f));
ok('앱이 쓰는 파일을 모두 휴대폰에 둔다', need.size > 5 && [...need].every(f => FILES.includes(f)), [...need].filter(f => !FILES.includes(f))); ok('두기로 한 파일이 모두 있다', FILES.every(f => fs.existsSync(path.join(root, f))), FILES.filter(f => !fs.existsSync(path.join(root, f))));
ok('판 번호가 같다', 'gym-' + read('app/main.js').match(/const V='([\d.]+)'/)[1] === sw.match(/const V = '([^']+)'/)[1]);
export default [good, bad];
