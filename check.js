import { Clip } from './src/video.js'; import { run } from './src/run.js'; import { loadCV } from './src/cv.js'; import { loadPose } from './src/pose.js'; import { judge } from './src/analyze.js';
const p = document.createElement('div'); document.body.append(p); const say = s => { p.textContent += s + '\n'; }, line = document.createElement('div'); document.body.append(line);
addEventListener('error', e => say('오류 ' + e.message)); addEventListener('securitypolicyviolation', e => say('막힘 ' + e.blockedURI + ' ' + e.violatedDirective));
const q = new URLSearchParams(location.search);
try {
  say(navigator.userAgent); say('VideoDecoder ' + (typeof VideoDecoder) + ' · GPU ' + (() => { try { const g = document.createElement('canvas').getContext('webgl2'), x = g.getExtension('WEBGL_debug_renderer_info'); return x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : g ? 'webgl2' : 'none'; } catch (e) { return String(e); } })());
  for (const c of ['hvc1.1.6.L153.B0', 'hvc1.2.4.L153.B0', 'avc1.64002A']) { try { say(c + ' ' + (await VideoDecoder.isConfigSupported({ codec: c, codedWidth: 1920, codedHeight: 1080 })).supported); } catch (e) { say(c + ' ' + e); } }
  let t = performance.now(); const lap = () => { const n = performance.now(), d = n - t; t = n; return (d / 1000).toFixed(1) + '초'; };
  if (q.has('cpu')) localStorage.setItem('form.pose', JSON.stringify({ lib: 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.32', ua: navigator.userAgent, on: 'CPU' })); else localStorage.removeItem('form.pose');
  const cv = await loadCV('src/cv.wasm'); say('영상 처리 ' + lap());
  const D = await loadPose(x => { line.textContent = '모델 ' + Math.round(x * 100) + '%'; }); say('모델 준비 ' + lap() + ' · ' + D.on + ' ' + (D.why || ''));
  const clip = await Clip.open(new File([await (await fetch('demo/squat.mp4')).blob()], 'squat.mp4'), q.has('slow')); say(`영상 ${clip.W}x${clip.H} ${clip.N}장 ${clip.rate.toFixed(1)}/초 ${clip.fast ? '빠른 풀이' : '재생기'} ${lap()}`);
  await clip.grab(0); D.begin(); await D.check(clip.canvas); say('확인 ' + D.on + ' 차이 ' + (D.diff === null ? '–' : (D.diff * 100).toFixed(2) + '%') + ' ' + lap());
  let n = 0, ms = 0; const find = (c, m) => { const a = performance.now(), r = D.find(c, m); ms += performance.now() - a; n++; return r; };
  const a = await run(clip, cv, find, { near: { e: [499.87, 413.62, 47.35, 71.52], i: 0 }, far: { e: [263.05, 464.22, 43.84, 53.29], i: 0 }, stack: 3 }, (x, i) => { line.textContent = `${Math.round(x * 100)}% ${i}`; });
  say(`분석 ${lap()} · 관절 한 장 ${(ms / n).toFixed(0)}ms × ${n}`); line.textContent = '';
  say(JSON.stringify({ ok: a.ok, why: a.why, yaw: a.yaw, found: a.found, off: a.off, plate: a.view && a.view.plate, err: a.view && a.view.plateError, lines: a.lines, moved: a.moved, notes: a.notes, doubt: a.doubt, height: a.height }));
  for (const r of a.reps) say(['depth', 'torso', 'knee', 'hips', 'drift', 'down', 'up', 'rom', 'v'].map(k => k + ' ' + (r[k] ?? NaN).toFixed(2)).join(' · '));
  say('정답 depth 6.74 torso 42 knee 50.8 rom 65.9 up 1.1 down 1.5 / depth 7.39 torso 43 knee 48.9 rom 67.5 up 1.5 down 1.5'); if (a.ok) say(judge(a).items.map(i => i.n + ' ' + i.st).join(', '));
  say('끝');
} catch (e) { say('실패 ' + (e.stack || e)); }
