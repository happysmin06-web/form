/* 휴대폰 안의 저장소. docs = 문서('모음/이름' → 내용), files = 분석에 붙은 그림, kv = 열쇠와 받은 우편 목록.
   아이폰이 앱을 오래 재워 두면 연결이 끊기기도 해서, 실패하면 다시 열어 한 번 더 해 본다 */
import { PATH } from './seal.js';
let db = null;
const open = () => db ??= new Promise((ok, no) => {
  const q = indexedDB.open('gym', 1); q.onupgradeneeded = () => { for (const s of ['docs', 'files', 'kv']) q.result.createObjectStore(s); };
  q.onsuccess = () => { const d = q.result; d.onclose = d.onversionchange = () => { d.close(); db = null; }; ok(d); }; q.onerror = () => { db = null; no(q.error); };
});
async function run(names, mode, f) {
  for (let n = 0; ; n++) try { const d = await open(); return await new Promise((ok, no) => { const t = d.transaction(names, mode), q = f(...names.map(s => t.objectStore(s))); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error || new Error('저장하지 못했어요')); }); } catch (e) { db = null; if (n) throw e; }
}
const set = (s, k, v) => v === null || v === undefined ? s.delete(k) : s.put(v, k);
/* 모든 문서: { '모음/이름': 내용 } */
export async function all() { const o = {}; let ks; const vs = await run(['docs'], 'readonly', s => { const q = s.getAllKeys(); q.onsuccess = () => { ks = q.result; }; return s.getAll(); }); ks.forEach((k, i) => { o[k] = vs[i]; }); return o; }
export const put = (path, data) => run(['docs'], 'readwrite', s => { set(s, path, data); });
export const file = name => run(['files'], 'readonly', s => s.get(name));
export const add = files => run(['files'], 'readwrite', s => { for (const [n, b] of files) s.put(b, n); });
export const drop = names => run(['files'], 'readwrite', s => { for (const n of names) s.delete(n); });
export const kv = { get: async (k, v = null) => (await run(['kv'], 'readonly', s => s.get(k))) ?? v, set: (k, v) => run(['kv'], 'readwrite', s => { set(s, k, v); }) };

/* 받은 우편 한 통을 한꺼번에 적는다. 도중에 끊기면 아무것도 바뀌지 않고, 다음에 처음부터 다시 받는다 */
export async function take(m, id) {
  const docs = {}, got = await kv.get('got', []);
  for (const [p, x] of Object.entries(m.docs || {})) { if (!PATH.test(p)) continue; docs[p] = x && p.startsWith('feedback/') ? { ...x, new: 1, pics: (x.pics || []).map(q => ({ ...q, f: `${id}/${q.f}` })) } : x; }
  await run(['docs', 'files', 'kv'], 'readwrite', (d, f, k) => { for (const [p, x] of Object.entries(docs)) set(d, p, x); for (const q of m.files || []) f.put(new Blob([q.b], { type: q.t }), `${id}/${q.n}`); k.put([...got, id].slice(-400), 'got'); });
  return docs;
}

/* 백업: 문서와 그림을 파일 하나에. 여는 열쇠는 넣지 않는다(새 휴대폰에서는 다시 연결한다) */
const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
export async function pack() {
  const docs = await all(), files = {}; let ks; const vs = await run(['files'], 'readonly', s => { const q = s.getAllKeys(); q.onsuccess = () => { ks = q.result; }; return s.getAll(); });
  for (let i = 0; i < ks.length; i++) files[ks[i]] = { t: vs[i].type, d: b64(new Uint8Array(await vs[i].arrayBuffer())) };
  return JSON.stringify({ app: '근력앱', v: 1, at: new Date().toISOString(), docs, files });
}
/* 백업에서 지금 없는 것만 더한다. 더한 문서의 수 */
export async function unpack(text, dry = false) {
  const o = JSON.parse(text); if (!o || o.app !== '근력앱' || typeof o.docs !== 'object') return null;
  const have = await all(), add = Object.entries(o.docs).filter(([p, x]) => x && !have[p] && (PATH.test(p) || p === 'me/app')); if (dry || !add.length) return add.length;
  await run(['docs', 'files'], 'readwrite', (d, f) => { for (const [p, x] of add) d.put(x, p); for (const [n, q] of Object.entries(o.files || {})) f.put(new Blob([Uint8Array.from(atob(q.d), c => c.charCodeAt(0))], { type: q.t }), n); });
  return add.length;
}
