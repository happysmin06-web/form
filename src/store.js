/* 분석 결과와 설정을 휴대폰 안에 저장한다. 영상은 저장하지 않는다 */
import { baseline } from './analyze.js';

let db = null;
const open = () => db ??= new Promise((ok, no) => { const r = indexedDB.open('jase', 1); r.onupgradeneeded = () => { r.result.createObjectStore('sets', { keyPath: 'id' }); r.result.createObjectStore('kv'); }; r.onsuccess = () => ok(r.result); r.onerror = () => { db = null; no(r.error); }; });
const run = async (store, mode, f) => { const d = await open(); return new Promise((ok, no) => { const t = d.transaction(store, mode), q = f(t.objectStore(store)); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error || new Error('저장하지 못했어요')); }); };
export const sets = { all: async () => (await run('sets', 'readonly', s => s.getAll())).sort((a, b) => b.d.localeCompare(a.d) || (b.made > a.made ? 1 : -1)), get: id => run('sets', 'readonly', s => s.get(id)), put: r => run('sets', 'readwrite', s => s.put(r)), del: id => run('sets', 'readwrite', s => s.delete(id)) };
export const kv = { get: async (k, v = null) => (await run('kv', 'readonly', s => s.get(k))) ?? v, set: (k, v) => run('kv', 'readwrite', s => s.put(v, k)) };

/* 내 기준: 기준으로 고른 세트가 2개 이상이고 반복이 8번을 넘어야 쓴다 */
export function mine(all) { const L = all.filter(r => r.base && !r.other), n = L.reduce((s, r) => s + r.reps.length, 0); return { sets: L.length, reps: n, base: L.length >= 2 && n >= 8 ? baseline(L) : null }; }

/* 백업 파일: 그림까지 한 파일에 담는다. 재지 못한 값(NaN)은 null로 적는다 */
const b64 = a => { const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
export const pack = x => JSON.stringify(x, (k, v) => v instanceof Float32Array ? { f32: b64(v) } : typeof v === 'number' && !Number.isFinite(v) ? null : v);
export function unpack(text) {
  const o = JSON.parse(text, (k, v) => v && typeof v === 'object' && typeof v.f32 === 'string' ? new Float32Array(Uint8Array.from(atob(v.f32), c => c.charCodeAt(0)).buffer) : v);
  if (!o || o.app !== '자세' || !Array.isArray(o.sets)) return null;
  for (const r of o.sets) { for (const q of r.reps) for (const k in q) if (q[k] === null && k !== 'stick') q[k] = NaN; for (const i of (r.j && r.j.items) || []) i.x = i.x.map(v => v === null ? NaN : v); }
  return o;
}
