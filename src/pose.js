/* 관절 33개를 찾는 모델. 라이브러리는 정해진 판만 받고, 모델은 이 앱에 함께 있다. 둘 다 처음 한 번만 받아서 휴대폰에 둔다 */
export const LIB = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.32', MODEL = 'model/pose_landmarker_heavy.task', SIZE = 30664242;

/* 큰 파일을 받으면서 얼마나 받았는지 알린다 */
async function fetchAll(url, size, tell) {
  const r = await fetch(url); if (!r.ok) throw new Error('파일을 받지 못했어요');
  const b = new Uint8Array(size); let n = 0;
  if (!r.body) { const a = new Uint8Array(await r.arrayBuffer()); if (a.length !== size) throw new Error('파일이 온전하지 않아요'); return a; }
  for (const g = r.body.getReader(); ;) { const { done, value } = await g.read(); if (done) break; if (n + value.length > size) throw new Error('파일이 온전하지 않아요'); b.set(value, n); n += value.length; tell(n / size); }
  if (n !== size) throw new Error('파일을 받다가 끊겼어요');
  return b;
}

let ready = null, tries = 0;                                         // 앱이 켜져 있는 동안 한 번만 준비한다
/* tell(0~1)로 받은 정도를 알린다. { on: 'GPU' | 'CPU', find(종이, 밀리초), check(종이) } */
export function loadPose(tell = () => {}) { return ready ??= start(tell).catch(e => { ready = null; throw e; }); }

async function start(tell) {
  const [{ FilesetResolver, PoseLandmarker }, bytes] = await Promise.all([import(LIB + '/vision_bundle.mjs' + (tries++ ? '?' + tries : '')), fetchAll(MODEL, SIZE, tell)]), files = await FilesetResolver.forVisionTasks(LIB + '/wasm');      // 한 번 실패한 주소는 다시 받지 않는 브라우저가 있어 뒤에 번호를 붙인다
  const make = (delegate, runningMode = 'VIDEO') => PoseLandmarker.createFromOptions(files, { baseOptions: { modelAssetBuffer: bytes.slice(), delegate }, runningMode, numPoses: 1, minPoseDetectionConfidence: .5, minPosePresenceConfidence: .5, minTrackingConfidence: .5 });
  const flat = r => r.landmarks && r.landmarks[0] ? r.landmarks[0].map(q => [q.x, q.y, q.visibility ?? 1]) : null, memo = 'form.pose';
  let was = null; try { was = JSON.parse(localStorage.getItem(memo)); } catch { /* 저장소를 못 쓰면 매번 확인한다 */ }
  const same = was && was.lib === LIB && was.ua === navigator.userAgent, note = on => { try { localStorage.setItem(memo, JSON.stringify({ lib: LIB, ua: navigator.userAgent, on })); } catch { /* 괜찮다 */ } };
  let on = same ? was.on : 'GPU', D; const me = { diff: null };
  try { D = await make(on); } catch (e) { if (on === 'CPU') throw e; on = 'CPU'; me.why = String(e); D = await make(on); note(on); }
  let base = 0, last = 0, checked = same || on === 'CPU';
  return Object.assign(me, {
    get on() { return on; },
    get fresh() { return !checked; },                                // 이 휴대폰에서 그래픽 장치의 답을 아직 확인하지 않았다
    /* 새 영상을 볼 때마다 부른다. 시각은 늘 커져야 한다 */
    begin() { base = last + 1000; },
    find(c, ms) { last = base + ms; return flat(D.detectForVideo(c, last)); },
    /* 그래픽 장치로 푼 값이 맞는지 한 장면만 느린 방법으로도 풀어 비교한다(15초쯤). 다르면 느린 방법으로 바꾸고 true */
    sure() { if (!checked) { checked = true; note(on); } },
    async check(c) {
      if (checked) return false; const S = await make('CPU', 'IMAGE'), a = flat(S.detect(c)); S.close(); if (!a) return false;
      const G = await make('GPU', 'IMAGE'), b = flat(G.detect(c)); G.close(); checked = true;
      const w = c.width, h = c.height, size = Math.hypot((a[11][0] - a[27][0]) * w, (a[11][1] - a[27][1]) * h) || h, I = [11, 12, 23, 24, 25, 26, 27, 28];
      me.diff = b ? I.reduce((s, i) => s + Math.hypot((a[i][0] - b[i][0]) * w, (a[i][1] - b[i][1]) * h), 0) / I.length / size : 1;
      if (me.diff > .04) { D.close(); on = 'CPU'; D = await make(on); }
      note(on); return on === 'CPU';
    },
  });
}
