/* 휴대폰 영상(MP4 · MOV)에서 장면마다 어디에 얼마나 들어 있고 언제 보이는지를 읽는다. 영상 전체를 메모리에 올리지 않는다 */
const text = (d, p, n) => { let s = ''; for (let i = 0; i < n; i++) s += String.fromCharCode(d.getUint8(p + i)); return s; };
const hex = n => n.toString(16).toUpperCase();

/* 상자 목록 [이름, 시작(머리 뒤), 끝] */
function boxes(d, a, b) {
  const o = [];
  while (a + 8 <= b) {
    let n = d.getUint32(a), h = 8; const k = text(d, a + 4, 4);
    if (n === 1) { n = d.getUint32(a + 8) * 4294967296 + d.getUint32(a + 12); h = 16; } else if (n === 0) n = b - a;
    if (n < h || a + n > b) break;
    o.push([k, a + h, a + n]); a += n;
  }
  return o;
}
const find = (d, a, b, ...path) => { for (const k of path) { const q = boxes(d, a, b).find(x => x[0] === k); if (!q) return null; [, a, b] = q; } return [a, b]; };

async function moovOf(file) {
  let at = 0;
  while (at + 8 <= file.size) {
    const d = new DataView(await file.slice(at, at + 16).arrayBuffer()); if (d.byteLength < 8) break;
    let n = d.getUint32(0); const k = text(d, 4, 4);
    if (n === 1 && d.byteLength >= 16) n = d.getUint32(8) * 4294967296 + d.getUint32(12); else if (n === 0) n = file.size - at;
    if (k === 'moov') return new DataView(await file.slice(at, at + n).arrayBuffer());
    if (n < 8 || !/^[\w ©-]{4}$/.test(k)) break;
    at += n;
  }
  return null;
}

/* 압축 방식의 이름과 푸는 데 필요한 설정 */
function codec(d, a, b) {
  const e = boxes(d, a + 8, b)[0]; if (!e) return null;
  const [kind, s] = e, w = d.getUint16(s + 24), h = d.getUint16(s + 26), sub = boxes(d, s + 78, e[2]), get = k => sub.find(x => x[0] === k), raw = q => new Uint8Array(d.buffer, d.byteOffset + q[1], q[2] - q[1]).slice(), colr = get('colr');
  let name = null, cfg = get('avcC');
  if (cfg) name = `${kind === 'avc3' ? 'avc3' : 'avc1'}.` + [1, 2, 3].map(i => hex(d.getUint8(cfg[1] + i)).padStart(2, '0')).join('');
  else if ((cfg = get('hvcC'))) {
    const p = cfg[1], q = d.getUint8(p + 1); let c = d.getUint32(p + 2), r = 0; for (let i = 0; i < 32; i++) { r = (r << 1 | c & 1) >>> 0; c >>>= 1; }
    const con = []; for (let i = 0; i < 6; i++) con.push(d.getUint8(p + 6 + i)); while (con.length && !con[con.length - 1]) con.pop();
    name = `${kind === 'hev1' ? 'hev1' : 'hvc1'}.${['', 'A', 'B', 'C'][q >> 6]}${q & 31}.${hex(r)}.${q & 32 ? 'H' : 'L'}${d.getUint8(p + 12)}${con.map(x => '.' + hex(x)).join('')}`;
  }
  if (!name) return null;
  const hdr = colr && ['nclx', 'nclc'].includes(text(d, colr[1], 4)) ? [16, 18].includes(d.getUint16(colr[1] + 6)) : false;
  return { name, kind, w, h, description: raw(cfg), hdr };
}

/* 표를 펼쳐 장면마다 위치 · 크기 · 보이는 때 · 혼자 풀 수 있는지를 적는다 */
function samples(d, a, b, scale) {
  const B = Object.fromEntries(boxes(d, a, b).map(x => [x[0], x])), at = k => B[k] && B[k][1] + 8, u = p => d.getUint32(p);
  if (!B.stsz || !B.stsc || !B.stts || !(B.stco || B.co64)) return null;
  const z = at('stsz') - 4, same = u(z), n = u(z + 4), S = new Array(n);
  for (let i = 0; i < n; i++) S[i] = { size: same || u(z + 8 + i * 4), at: 0, t: 0, key: !B.stss };
  let p = at('stts'), i = 0, t = 0; for (let k = u(p - 4); k > 0; k--, p += 8) { const c = u(p), e = u(p + 4); for (let j = 0; j < c && i < n; j++, i++) { S[i].t = t; t += e; } }
  if (B.ctts) { p = at('ctts'); i = 0; for (let k = u(p - 4); k > 0; k--, p += 8) { const c = u(p), e = d.getInt32(p + 4); for (let j = 0; j < c && i < n; j++, i++) S[i].t += e; } }
  if (B.stss) { p = at('stss'); for (let k = u(p - 4); k > 0; k--, p += 4) { const j = u(p) - 1; if (S[j]) S[j].key = true; } }
  const co = B.co64 || B.stco, q = co[1] + 8, m = u(co[1] + 4), where = k => B.co64 ? u(q + k * 8) * 4294967296 + u(q + k * 8 + 4) : u(q + k * 4), sc = at('stsc'), r = u(sc - 4); i = 0;
  for (let k = 0; k < r; k++) { const first = u(sc + k * 12) - 1, per = u(sc + k * 12 + 4), next = k + 1 < r ? u(sc + k * 12 + 12) - 1 : m; for (let c = first; c < next && i < n; c++) { let o = where(c); for (let j = 0; j < per && i < n; j++, i++) { S[i].at = o; o += S[i].size; } } }
  return i === n && n ? { S, span: t } : null;
}

/* 찍은 날(그곳의 날짜)과 화면 녹화인지 */
function about(d) {
  const o = { date: null, screen: false }, all = [], [ma, mb] = find(d, 0, d.byteLength, 'moov') || [0, d.byteLength];
  for (const [a, b] of [find(d, ma, mb, 'meta'), find(d, ma, mb, 'udta', 'meta')].filter(Boolean)) {
    const s = text(d, a + 4, 4) === 'hdlr' ? a : a + 4, keys = find(d, s, b, 'keys'), ilst = find(d, s, b, 'ilst'), names = [];
    if (!keys || !ilst) continue;
    let p = keys[0] + 8; for (let k = d.getUint32(keys[0] + 4); k > 0; k--) { const n = d.getUint32(p); names.push(text(d, p + 8, n - 8)); p += n; }
    let q = ilst[0]; while (q + 8 <= ilst[1]) { const n = d.getUint32(q), k = d.getUint32(q + 4), v = boxes(d, q + 8, q + n).find(x => x[0] === 'data'); if (v) all.push([names[k - 1] || '', new TextDecoder().decode(new Uint8Array(d.buffer, d.byteOffset + v[1] + 8, Math.max(0, v[2] - v[1] - 8)))]); if (n < 8) break; q += n; }
  }
  o.screen = all.some(([, v]) => /replaykit/i.test(v));
  const made = all.find(([k]) => k === 'com.apple.quicktime.creationdate'), h = find(d, ma, mb, 'mvhd');
  if (made && /^\d{4}-\d\d-\d\d/.test(made[1])) o.date = made[1].slice(0, 10);
  else if (h) { const v = d.getUint8(h[0]), s = v ? d.getUint32(h[0] + 4) * 4294967296 + d.getUint32(h[0] + 8) : d.getUint32(h[0] + 4); if (s) { const t = new Date((s - 2082844800) * 1000); o.date = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; } }
  if (o.date && Number(o.date.slice(0, 4)) < 2015) o.date = null;
  return o;
}

/* 영상 파일 하나를 읽는다. 알 수 없는 모양이면 null.
   samples는 저장된 순서(푸는 순서), order는 보이는 순서의 번호. t는 초 */
export async function demux(file) {
  const d = await moovOf(file); if (!d) return null;
  const root = find(d, 0, d.byteLength, 'moov'); if (!root) return null;
  const mv = find(d, ...root, 'mvhd'), movie = mv && d.getUint32(mv[0] + (d.getUint8(mv[0]) ? 20 : 12));
  for (const [k, a, b] of boxes(d, ...root)) {
    if (k !== 'trak') continue;
    const h = find(d, a, b, 'mdia', 'hdlr'), stbl = find(d, a, b, 'mdia', 'minf', 'stbl'), md = find(d, a, b, 'mdia', 'mdhd'), tk = find(d, a, b, 'tkhd');
    if (!h || !stbl || !md || !tk || text(d, h[0] + 8, 4) !== 'vide') continue;
    const scale = d.getUint32(md[0] + (d.getUint8(md[0]) ? 20 : 12)), sd = find(d, ...stbl, 'stsd'), c = sd && codec(d, ...sd), s = samples(d, ...stbl);
    if (!c || !s) continue;
    const m = tk[0] + (d.getUint8(tk[0]) ? 52 : 40), M = [0, 4, 12, 16].map(o => d.getInt32(m + o) / 65536), turn = ((Math.round(Math.atan2(M[1], M[0]) * 2 / Math.PI) * 90) % 360 + 360) % 360;
    let skip = 0, until = Infinity; const el = find(d, a, b, 'edts', 'elst');                    // 앞뒤를 잘라 둔 표시가 있으면 보이는 부분만 쓴다
    if (el && d.getUint32(el[0] + 4)) { const v = d.getUint8(el[0]), n = d.getUint32(el[0] + 4), z = v ? 20 : 12; for (let i = 0, p = el[0] + 8; i < n; i++, p += z) { const len = v ? d.getUint32(p) * 4294967296 + d.getUint32(p + 4) : d.getUint32(p), at = v ? d.getInt32(p + 8) * 4294967296 + d.getUint32(p + 12) : d.getInt32(p + 4); if (at >= 0) { skip = at; if (n <= 2 && len && movie) until = at + len / movie * scale + 1; break; } } }
    for (const x of s.S) { x.cut = x.t < skip - 1 || x.t >= until; x.t = (x.t - skip) / scale; }
    const order = s.S.map((_, i) => i).filter(i => !s.S[i].cut).sort((x, y) => s.S[x].t - s.S[y].t); if (order.length < 2) continue;
    const t0 = s.S[order[0]].t, t1 = s.S[order[order.length - 1]].t;
    return { ...c, turn, samples: s.S, order, seconds: t1 - t0 + (t1 - t0) / (order.length - 1), fps: (order.length - 1) / (t1 - t0), ...about(d) };
  }
  return null;
}
