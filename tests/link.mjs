/* 우편함과 넣는 도구, 파일 목록 */
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
import { makeKey, rawOf, idOf, codeOf, readCode, seal, unseal, wrap, unwrap, PATH } from '../app/seal.js';
import { check } from '../tools/put.mjs';
let good = 0, bad = 0; const ok = (n, c, x = '') => { if (c) good++; else bad++; console.log(c ? 'OK  ' : 'FAIL', n, c ? '' : JSON.stringify(x)); };
const ROOT = new URL('..', import.meta.url), read = f => fs.readFileSync(new URL(f, ROOT), 'utf8'), same = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0, moves = JSON.parse(read('data/moves.json'));

/* 1. 잠그기와 열기 */
const K = await makeKey(), raw = await rawOf(K.publicKey), code = await codeOf(raw), pic = crypto.getRandomValues(new Uint8Array(5000)), msg = wrap({ say: '넣었어요', docs: { 'plan/now': { a: '가' } } }, [{ n: '1.jpg', t: 'image/jpeg', b: pic }]), box = await seal(msg, await readCode('코드예요 ' + code + '\n')), out = unwrap(await unseal(box, K.privateKey, raw));
ok('연결 코드로 잠근 것이 그대로 열림', out.docs['plan/now'].a === '가' && same(out.files[0].b, pic) && !Buffer.from(box).includes('plan/now'));
{ let n = 0; for (const [b, k] of [[box.with(box.length - 1, box[box.length - 1] ^ 1), K], [box.with(20, box[20] ^ 1), K], [box, await makeKey()]]) try { await unseal(b, k.privateKey, raw); } catch { n++; } ok('바뀐 우편과 다른 휴대폰에서는 열리지 않음', n === 3, n); }
{ let n = 0; for (let i = 0; i < 30; i++) { const r = await rawOf((await makeKey()).publicKey), c = await codeOf(r); if (same(await readCode(c), r) && await readCode(c.slice(0, 9) + (c[9] === 'A' ? 'B' : 'A') + c.slice(10)) === null) n++; } ok('코드 읽기 30번, 한 글자 틀리면 알아챔', n === 30, n); }
ok('여는 열쇠는 꺼낼 수 없음', !K.privateKey.extractable);

/* 2. 넣기 전에 살피기 */
const F = { m: 'goblet', d: '2026-01-02', at: '2026-01-02T20:00:00+09:00', s: { l: '20260102-101500' }, fix: [{ t: '가슴 세우기', how: '숨을 채우고 앉으세요.', what: '맨 아래에서 상체가 앞으로 숙여졌어요.', rep: '8·9회째' }] }, M = (k = {}, say = '넣었어요', files) => check({ say, docs: { 'feedback/a-1': { ...F, ...k } }, files }, moves);
ok('맞는 고칠 점은 통과', !M().length && !M({ s: { l: '20260102-101500', n: 2 } }).length && !M({ s: undefined, fix: [], next: '이대로 한 번 더' }).length, M()); { const five = Array(5).fill(F.fix[0]); ok('고칠 것은 5개까지', !M({ fix: five }).length && M({ fix: [...five, F.fix[0]] }).length, M({ fix: five })); } ok('사진과 숫자는 넣지 않음(글만)', M({ pics: [{ f: '1.jpg', c: '맨 아래' }] }).length && M({ num: [] }).length && M({}, '넣었어요', { '1.jpg': 'a' }).length); ok('지우기(null)와 루틴도 통과', !check({ say: '바꿨어요', docs: { 'feedback/a': null, 'plan/now': { n: '첫 주' } } }, moves).length);
{ const T = { 모르는운동: { m: 'nope' }, 날짜: { d: '1월 2일' }, 세트: { s: { l: 'x', n: -1 } }, 고칠것없음: { fix: undefined }, 방법없음: { fix: [{ t: '가슴 세우기' }] }, 긴할일: { fix: [{ t: '가'.repeat(41), how: '숨을 채워요.' }] }, 빈값: { fix: [{ t: '가슴 세우기', how: '숨을 채워요.', what: '상체가 NaN° 숙여졌어요.' }] }, 긴다음말: { fix: [], next: '가'.repeat(121) } }, miss = Object.entries(T).filter(([, k]) => !M(k).length).map(([n]) => n); ok(`틀린 글 ${Object.keys(T).length}가지를 막음`, !miss.length && M({}, '').length, miss); }
ok('문서 이름은 정해진 것만', PATH.test('feedback/20260102-1-goblet') && !['me/app', 'logs/../x', 'feedback/', 'keys/a', 'feedback/<b>'].some(p => PATH.test(p)));

/* 3. 도구를 처음부터 끝까지: 저장소를 따로 베껴서 */
{ const T = fs.mkdtempSync(path.join(os.tmpdir(), 'gym-')); for (const f of ['app/seal.js', 'tools/put.mjs', 'data/moves.json', 'package.json']) { fs.mkdirSync(path.join(T, path.dirname(f)), { recursive: true }); fs.copyFileSync(new URL(f, ROOT), path.join(T, f)); }
  const run = (...a) => { try { return [0, execFileSync('node', ['tools/put.mjs', ...a], { cwd: T, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })]; } catch (e) { return [e.status, e.stderr]; } };
  fs.writeFileSync(path.join(T, 'm.json'), JSON.stringify({ say: '넣었어요', docs: { 'feedback/a-1': F } }));
  ok('이어진 휴대폰이 없으면 넣지 않음', run('m.json')[0] === 1); ok('틀린 코드는 받지 않음', run('--key', 'gym1-abc')[0] === 1); run('--key', code); const r = run('m.json'), L = JSON.parse(fs.readFileSync(path.join(T, 'inbox/list.json'), 'utf8')).items, id = await idOf(raw);
  const b = L[0] && unwrap(await unseal(new Uint8Array(fs.readFileSync(path.join(T, 'inbox', L[0].id + '.bin'))), K.privateKey, raw)); ok('코드를 적고 넣으면 휴대폰에서 열림', r[0] === 0 && L.length === 1 && L[0].to === id && b.docs['feedback/a-1'].fix[0].t === F.fix[0].t, r);
  const K2 = await makeKey(); run('--key', await codeOf(await rawOf(K2.publicKey))); run('m.json'); const L2 = JSON.parse(fs.readFileSync(path.join(T, 'inbox/list.json'), 'utf8')).items; ok('새 휴대폰을 이으면 새 휴대폰에만 넣음', L2.length === 2 && L2[1].to !== id, L2); fs.rmSync(T, { recursive: true }); }

/* 4. 운동과 파일 목록 */
{ const wrong = Object.entries(moves).filter(([, m]) => !(m.n && m.mu && ['chest', 'back', 'sh', 'arm', 'leg', 'core'].includes(m.part) && ['kr', 'r', 's'].includes(m.u) && m.how.length && m.care.length && m.fig.a && m.fig.b && m.cam.see && m.set)).map(([k]) => k); ok(`운동 ${Object.keys(moves).length}가지의 모양`, !wrong.length, wrong); }
{ const sw = read('sw.js'), v = read('app/main.js').match(/const V='([\d.]+)'/)[1], ls = d => fs.readdirSync(new URL(d, ROOT)).filter(f => f.endsWith('.js')).map(f => f.slice(0, -3)).sort().join(), got = [...sw.matchAll(/\.\.\.\[([^\]]*)\]\.map\(n => `\.\/(\w+)\//g)].map(([, l, d]) => [d, l.match(/\w+/g).sort().join()]); ok('앱과 오프라인 파일의 판 번호가 같음', sw.includes(`'gym-${v}'`), v); ok('오프라인 파일 목록에 빠진 것이 없음', got.length && got.every(([d, l]) => l === ls(d + '/')), got); for (const f of sw.match(/'\.\/[\w./-]+'/g).map(s => s.slice(3, -1)).filter(Boolean)) if (!fs.existsSync(new URL(f, ROOT))) ok('파일이 있음 ' + f, false); }
{ const csp = read('index.html').match(/Content-Security-Policy" content="([^"]+)"/)[1]; ok('이 저장소 밖으로는 연결하지 않음', /default-src 'self'/.test(csp) && !/https?:|\*|script-src|connect-src/.test(csp), csp); }
ok('공개 저장소에 지도와 루틴이 그대로 있지 않음', !['places.json', 'plan.json', 'seed.json'].some(f => fs.existsSync(new URL('data/' + f, ROOT))));
export default [good, bad];
