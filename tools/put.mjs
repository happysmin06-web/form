/* 클로드가 앱에 넣는 도구. 내용을 휴대폰에서만 열리게 잠가 inbox/에 넣는다. 그다음 커밋해서 main에 올리면 1~2분 안에 앱에 뜬다.
   node tools/put.mjs --key 'gym1-…'    사용자가 보낸 연결 코드를 적어 둔다(새 휴대폰이거나 앱을 다시 깔았을 때)
   node tools/put.mjs 내용.json          { say: 앱에 뜰 한 줄, docs: { '모음/이름': 내용 또는 null(지우기) } }
   문서 모양은 CLAUDE.md에 있다. 틀린 곳이 있으면 넣지 않고 알려 준다 */
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { readCode, idOf, codeOf, seal, wrap, PATH } from '../app/seal.js';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), KEYS = 'inbox/keys.json', LIST = 'inbox/list.json';

const str = (x, n) => typeof x === 'string' && x.length > 0 && x.length <= n, TIP = ['m', 'd', 'at', 's', 'fix', 'next', 'nextHow'];
/* 넣기 전에 살핀다. 틀린 곳의 목록 */
export function check(o, moves) {
  const bad = [], no = (p, s) => bad.push(`${p}: ${s}`);
  if (!o || typeof o.docs !== 'object' || !Object.keys(o.docs).length) return ['docs가 비었어요'];
  if (!str(o.say, 60)) no('say', '앱에 뜰 한 줄(60자 안)이 필요해요'); if (Object.keys(o.files || {}).length) no('files', '앱에는 글만 넣어요. 분석 영상과 그림은 채팅으로 보내요');
  for (const [p, x] of Object.entries(o.docs)) {
    if (!PATH.test(p)) { no(p, '이름은 places·moves·plan·feedback·logs 가운데 하나/영문·숫자예요'); continue; }
    if (x === null) continue; if (typeof x !== 'object' || Array.isArray(x)) { no(p, '내용이 객체가 아니에요'); continue; }
    if (!p.startsWith('feedback/')) continue;
    const m = moves[x.m] || o.docs['moves/' + x.m], more = Object.keys(x).filter(k => !TIP.includes(k)); if (!m) no(p, `m "${x.m}"은 없는 운동이에요(data/moves.json)`); if (more.length) no(p, `앱에 보이지 않는 칸이에요: ${more.join(', ')}`);
    if (!/^\d{4}-\d\d-\d\d$/.test(x.d || '')) no(p, 'd는 2026-12-25처럼 적어요'); if (x.s && !(str(x.s.l, 40) && (x.s.n === undefined || Number.isInteger(x.s.n) && x.s.n >= 0))) no(p, 's는 { l: 기록 이름, n: 0부터 센 세트 번호 }예요');
    if (!Array.isArray(x.fix)) no(p, 'fix가 필요해요. 고칠 것이 없으면 []'); else if (x.fix.length > 5) no(p, '고칠 것은 5개까지예요');
    (Array.isArray(x.fix) ? x.fix : []).forEach((f, i) => { if (!str(f.t, 40) || !str(f.how, 120)) no(p, `fix[${i}]에는 t(40자)와 how(120자)가 필요해요`); if (f.what !== undefined && !str(f.what, 160)) no(p, `fix[${i}].what은 160자 안이에요`); if (f.rep !== undefined && !str(f.rep, 20)) no(p, `fix[${i}].rep은 20자 안이에요`); });
    for (const k of ['next', 'nextHow']) if (x[k] !== undefined && !str(x[k], 120)) no(p, `${k}는 120자 안이에요`);
    if ([x.next, x.nextHow, ...(Array.isArray(x.fix) ? x.fix : []).flatMap(q => Object.values(q))].some(v => typeof v === 'string' && /undefined|NaN|null|\[object/.test(v))) no(p, '비어 있는 값이 글에 섞였어요');
  }
  return bad;
}
const read = (f, d) => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8')); } catch { return d; } }, write = (f, x) => { fs.mkdirSync(path.dirname(path.join(ROOT, f)), { recursive: true }); fs.writeFileSync(path.join(ROOT, f), JSON.stringify(x, null, 1) + '\n'); };

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [a, b] = process.argv.slice(2), day = new Date().toISOString();
  if (a === '--key') {
    const raw = await readCode(b || ''); if (!raw) { console.error('연결 코드가 온전하지 않아요. 앱에서 다시 복사해 달라고 해 주세요.'); process.exit(1); }
    const K = read(KEYS, {}), id = await idOf(raw); for (const k in K) K[k].on = false; K[id] = { code: await codeOf(raw), at: day.slice(0, 10), on: true }; write(KEYS, K); if (!fs.existsSync(path.join(ROOT, LIST))) write(LIST, { v: 1, items: [] }); console.log('적어 두었어요:', id);      // 휴대폰은 하나만 쓴다: 마지막에 이은 것만 켜 둔다
  } else if (a) {
    const o = JSON.parse(fs.readFileSync(a, 'utf8')), bad = check(o, read('data/moves.json', {})), to = Object.entries(read(KEYS, {})).filter(([, k]) => k.on !== false); if (!to.length) bad.push('이어진 휴대폰이 없어요. 먼저 --key로 연결 코드를 적어 주세요.');
    if (bad.length) { console.error('넣지 않았어요.\n' + bad.map(s => ' - ' + s).join('\n')); process.exit(1); }
    const L = read(LIST, { v: 1, items: [] }), old = new Date(Date.now() - 90 * 864e5).toISOString().replace(/[-:]/g, '').slice(0, 15), body = wrap({ v: 1, at: day, say: o.say, docs: o.docs });
    for (const [id, k] of to) { const name = `${day.replace(/[-:]/g, '').slice(0, 15)}-${Math.random().toString(36).slice(2, 8)}`, u = await seal(body, await readCode(k.code)); fs.writeFileSync(path.join(ROOT, 'inbox', name + '.bin'), u); L.items.push({ id: name, to: id, n: u.length }); console.log(`넣었어요: inbox/${name}.bin (${(u.length / 1e3).toFixed(0)}KB) → ${id}`); }
    for (const x of L.items.filter(x => x.id < old)) fs.rmSync(path.join(ROOT, 'inbox', x.id + '.bin'), { force: true }); L.items = L.items.filter(x => x.id >= old); write(LIST, L);      // 석 달이 지난 우편은 치운다
    console.log('이제 커밋해서 main에 올려 주세요: git add inbox && git commit -m "앱에 넣기" && git push origin main');
  } else console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('*/')[0].slice(3));
}
