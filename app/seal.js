/* 잠그기와 열기. 저장소가 공개라서 앱에 넣을 내용은 잠가서 올린다.
   휴대폰이 열쇠 한 쌍을 만들고, 여는 열쇠는 휴대폰 밖으로 나가지 않는다. 잠그는 열쇠(연결 코드)는 남이 알아도 된다.
   잠글 때마다 일회용 열쇠를 새로 만든다: ECDH P-256 → HKDF-SHA256 → AES-256-GCM
   한 통 = 판 번호 1바이트 + 일회용 공개 열쇠 65 + 초깃값 12 + 잠긴 내용. 브라우저와 Node가 같은 파일을 쓴다 */
const S = globalThis.crypto && crypto.subtle, EC = { name: 'ECDH', namedCurve: 'P-256' }, te = new TextEncoder(), td = new TextDecoder();
const b64 = u => btoa(String.fromCharCode(...u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), un64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const hex = u => [...u].map(v => v.toString(16).padStart(2, '0')).join(''), sha = async u => new Uint8Array(await S.digest('SHA-256', u)), join = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };

export const makeKey = (open = false) => S.generateKey(EC, open, ['deriveBits']);
export const rawOf = async pub => new Uint8Array(await S.exportKey('raw', pub));
export const idOf = async raw => hex((await sha(raw)).slice(0, 4));      // 휴대폰을 가리키는 짧은 이름

/* 연결 코드: gym1-공개 열쇠-확인 글자. 옮겨 적다 틀리면 확인 글자에서 걸린다 */
export const codeOf = async raw => `gym1-${b64(join([2 + (raw[64] & 1)], raw.slice(1, 33)))}-${hex((await sha(raw)).slice(4, 6))}`;
const P = 2n ** 256n - 2n ** 224n + 2n ** 192n + 2n ** 96n - 1n, Bc = 0x5ac635d8aa3a93e7b3ebbd55769886bc651d06b0cc53b0f63bce3c3e27d2604bn;
const mod = v => ((v % P) + P) % P, pow = (b, e) => { let r = 1n; b = mod(b); for (; e; e >>= 1n) { if (e & 1n) r = r * b % P; b = b * b % P; } return r; };
export async function readCode(text) {
  const m = String(text).match(/gym1-([\w-]{44})-([0-9a-f]{4})/); if (!m) return null;
  const c = un64(m[1]); if (c.length !== 33 || (c[0] !== 2 && c[0] !== 3)) return null;
  const x = BigInt('0x' + hex(c.slice(1))), z = mod(x * x * x - 3n * x + Bc); let y = pow(z, (P + 1n) / 4n); if (mod(y * y) !== z) return null; if (Number(y & 1n) !== (c[0] & 1)) y = P - y;
  const raw = join([4], c.slice(1), un16(y.toString(16).padStart(64, '0'))); return hex((await sha(raw)).slice(4, 6)) === m[2] ? raw : null;
}
const un16 = s => Uint8Array.from(s.match(/../g), h => parseInt(h, 16));

async function aes(priv, pub, salt, use) {
  const bits = await S.deriveBits({ name: 'ECDH', public: pub }, priv, 256), k = await S.importKey('raw', bits, 'HKDF', false, ['deriveKey']);
  return S.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt, info: te.encode('gym inbox 1') }, k, { name: 'AES-GCM', length: 256 }, false, [use]);
}
export async function seal(plain, raw) {
  const one = await S.generateKey(EC, false, ['deriveBits']), eph = await rawOf(one.publicKey), iv = crypto.getRandomValues(new Uint8Array(12)), head = join([1], eph, iv), k = await aes(one.privateKey, await S.importKey('raw', raw, EC, false, []), join(eph, raw), 'encrypt');
  return join(head, new Uint8Array(await S.encrypt({ name: 'AES-GCM', iv, additionalData: head }, k, plain)));
}
export async function unseal(box, priv, raw) {
  if (box[0] !== 1 || box.length < 95) throw new Error('모르는 모양이에요');
  const head = box.slice(0, 78), eph = box.slice(1, 66), k = await aes(priv, await S.importKey('raw', eph, EC, false, []), join(eph, raw), 'decrypt');
  return new Uint8Array(await S.decrypt({ name: 'AES-GCM', iv: box.slice(66, 78), additionalData: head }, k, box.slice(78)));
}

/* 문서와 그림을 한 덩어리로: 길이 4바이트 + 글(JSON) + 그림들 */
export function wrap(o, files = []) { const j = te.encode(JSON.stringify({ ...o, files: files.map(f => ({ n: f.n, t: f.t, s: f.b.length })) })), n = new Uint8Array(4); new DataView(n.buffer).setUint32(0, j.length, true); return join(n, j, ...files.map(f => f.b)); }
export function unwrap(u) { const n = new DataView(u.buffer, u.byteOffset).getUint32(0, true), o = JSON.parse(td.decode(u.slice(4, 4 + n))); let i = 4 + n; o.files = (o.files || []).map(f => { const b = u.slice(i, i + f.s); i += f.s; return { ...f, b }; }); return o; }
/* 받아도 되는 문서 이름 */
export const PATH = /^(places|moves|plan|feedback|logs)\/[A-Za-z0-9][\w.-]{0,79}$/;
