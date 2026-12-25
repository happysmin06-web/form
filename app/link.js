/* 클로드와 잇기: 연결 코드를 만들고, 클로드가 넣어 준 우편(inbox/)을 가져와 연다 */
import { makeKey, rawOf, idOf, codeOf, seal, unseal, unwrap } from './seal.js';
import * as store from './store.js';
const BOX = new URL('../inbox/', import.meta.url).href;
let my = null;
/* 이 휴대폰의 열쇠. 처음 부를 때 만든다. 꺼낼 수 없는 열쇠를 적어 두지 못하는 브라우저에서만 글로 적어 둔다 */
export const me = () => my ??= (async () => {
  const EC = { name: 'ECDH', namedCurve: 'P-256' }, use = async k => k && { ...k, priv: k.priv || await crypto.subtle.importKey('jwk', k.jwk, EC, false, ['deriveBits']) }, had = await use(await store.kv.get('key')); if (had) return had;
  for (const open of [false, true]) {
    const p = await makeKey(open), raw = await rawOf(p.publicKey), k = { ...(open ? { jwk: await crypto.subtle.exportKey('jwk', p.privateKey) } : { priv: p.privateKey }), raw, id: await idOf(raw), code: await codeOf(raw), at: Date.now() };
    try { await store.kv.set('key', k); const q = await use(await store.kv.get('key')), t = new Uint8Array([1, 2, 3]); if ((await unseal(await seal(t, raw), q.priv, q.raw)).join() === t.join()) return q; } catch (e) { console.warn(e); }      // 적은 것을 다시 꺼내 정말 열리는지 본다
  }
  throw new Error('열쇠를 만들지 못했어요');
})().catch(e => { my = null; throw e; });
export const seen = { at: 0, ok: null };      // 마지막으로 확인한 때, 잘 됐는지
let busy = null;
/* 새로 온 것을 모두 받아 저장소에 넣는다. [{ say, docs }] */
export const pull = () => busy ??= (async () => {
  const k = await me(), got = new Set(await store.kv.get('got', [])), r = await fetch(`${BOX}list.json?${Date.now()}`, { cache: 'no-store' }); if (!r.ok) throw new Error('목록을 받지 못했어요');
  const L = ((await r.json()).items || []).filter(x => x.to === k.id && !got.has(x.id) && /^[\w-]{8,60}$/.test(x.id)).sort((a, b) => a.id < b.id ? -1 : 1), out = [];
  for (const x of L) {
    const b = await fetch(`${BOX}${x.id}.bin`, { cache: 'no-store' }); if (!b.ok) break;      // 아직 다 올라오지 않았다: 다음에
    let m; try { m = unwrap(await unseal(new Uint8Array(await b.arrayBuffer()), k.priv, k.raw)); } catch (e) { console.warn(x.id, e); await store.kv.set('got', [...await store.kv.get('got', []), x.id]); continue; }
    out.push({ say: m.say || '', docs: await store.take(m, x.id) });
  }
  seen.ok = true; return out;
})().catch(e => { seen.ok = false; throw e; }).finally(() => { seen.at = Date.now(); busy = null; });
