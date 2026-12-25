"""클로드가 영상을 볼 때 쓰는 도구. 26가지 운동 모두: 관절을 찾아 반복을 나누고, 각도와 시간을 재고, 눈으로 볼 그림을 만든다.
판정은 하지 않는다. 숫자와 그림을 보고 클로드가 판단해서 CLAUDE.md의 모양으로 적는다.

  python3 tools/look.py 영상 운동 [나올 폴더]          정보, 훑어보기 그림, 반복마다의 표와 그림
  python3 tools/look.py --pic 폴더 초 이름.jpg [곳]     앱에 넣을 그림 한 장. 곳 = torso · leg · arm(빨갛게). 끝에 plain을 붙이면 사진 없이 뼈대만

mediapipe와 opencv가 있어야 한다. 모델은 저장소의 model/에 있다. 나온 것은 저장소 밖에 둔다(영상과 그림은 공개 저장소에 올리지 않는다)
각도는 3차원으로 어림한 관절에서 구해서 비스듬히 찍어도 크게 틀리지 않지만, 한 관절에 5~10°쯤 틀릴 수 있다"""
import json, os, subprocess, sys
import cv2, numpy as np
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); MOVES = json.load(open(HERE + '/data/moves.json'))
# 반복을 나누는 각도와, 쉬는 자세에서 그 각도가 큰지(+1) 작은지(-1). 쉬는 자세에서 끝점까지 갔다가 돌아오면 한 번
KNEE, HIP, ELBOW, ARM, OPEN = 'knee', 'hip', 'elbow', 'arm', 'open'
MAIN = dict(goblet=(KNEE, 1), airsquat=(KNEE, 1), lunge=(KNEE, 1), legpress=(KNEE, 1), legext=(KNEE, -1), rdl=(HIP, 1), deadlift=(HIP, -1), backext=(HIP, 1), situp=(HIP, 1), lateral=(ARM, -1), fly=(OPEN, 1), dbpress=(ELBOW, -1), pushdown=(ELBOW, -1), negpull=(ELBOW, -1), plank=(None, 0))
J = dict(knee=((23, 25, 27), (24, 26, 28)), hip=((11, 23, 25), (12, 24, 26)), elbow=((11, 13, 15), (12, 14, 16)), arm=((23, 11, 13), (24, 12, 14)), line=((11, 23, 27), (12, 24, 28)))
NAME = dict(knee='무릎', hip='엉덩이', elbow='팔꿈치', arm='겨드랑이', line='몸 한 줄', open='두 위팔 사이')
UP = {27: 25, 28: 26, 31: 25, 32: 26, 15: 13, 16: 14}                                             # 이 관절이 안 보이면 그 끝도 그리지 않는다
BONES = dict(torso=[(11, 12), (11, 23), (12, 24), (23, 24)], leg=[(23, 25), (25, 27), (24, 26), (26, 28), (27, 31), (28, 32)], arm=[(11, 13), (13, 15), (12, 14), (14, 16)])

def info(v):
    r = json.loads(subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=codec_name,width,height,avg_frame_rate,nb_frames,color_transfer:stream_side_data=rotation:format=duration:format_tags', '-of', 'json', v], capture_output=True, text=True).stdout)
    s, f = r['streams'][0], r['format']; t = {k.lower(): x for k, x in f.get('tags', {}).items()}; a, b = map(int, s['avg_frame_rate'].split('/'))
    return dict(파일=os.path.basename(v), 크기=[s['width'], s['height']], 초당장면=round(a / b, 2), 길이=round(float(f['duration']), 2), 코덱=s['codec_name'], 찍은때=t.get('com.apple.quicktime.creationdate') or t.get('creation_time'), 화면녹화='replaykit' in json.dumps(t).lower())

def track(v, every=30):
    """초마다 every장쯤 본다. t 때(초), p 화면 자리(화소, 보이는 정도), w 3차원 자리(m)"""
    import mediapipe as mp
    from mediapipe.tasks.python import BaseOptions, vision
    o = vision.PoseLandmarkerOptions(base_options=BaseOptions(model_asset_path=HERE + '/model/pose_landmarker_heavy.task'), running_mode=vision.RunningMode.VIDEO, num_poses=1)
    c = cv2.VideoCapture(v); fps = c.get(cv2.CAP_PROP_FPS) or 30; step = max(1, round(fps / every)); T, P, W = [], [], []; i = 0
    with vision.PoseLandmarker.create_from_options(o) as D:
        while c.grab():
            if i % step == 0:
                f = c.retrieve()[1]; h, w = f.shape[:2]; k = min(1, 1280 / max(h, w)); g = cv2.cvtColor(cv2.resize(f, None, fx=k, fy=k, interpolation=cv2.INTER_AREA) if k < 1 else f, cv2.COLOR_BGR2RGB)
                r = D.detect_for_video(mp.Image(image_format=mp.ImageFormat.SRGB, data=g), int(i / fps * 1000)); T.append(i / fps)
                P.append([[q.x * w, q.y * h, q.visibility] for q in r.pose_landmarks[0]] if r.pose_landmarks else np.full((33, 3), np.nan)); W.append([[q.x, q.y, q.z] for q in r.pose_world_landmarks[0]] if r.pose_world_landmarks else np.full((33, 3), np.nan))
            i += 1
    return np.array(T), np.array(P, float), np.array(W, float), fps

def smooth(x, n):
    """튀는 값을 가운뎃값으로 거르고 부드럽게. 빈 곳은 그대로"""
    k = max(3, n | 1); q = np.pad(x, k // 2, mode='edge'); m = np.array([np.nanmedian(q[i:i + k]) if np.isfinite(q[i:i + k]).any() else np.nan for i in range(len(x))]); w = np.hanning(k + 2)[1:-1]; q = np.pad(m, k // 2, mode='edge'); ok = np.isfinite(q)
    a = np.convolve(np.where(ok, q, 0), w, 'valid'); b = np.convolve(ok.astype(float), w, 'valid'); return np.where(b > .3 * w.sum(), a / np.maximum(b, 1e-9), np.nan)
def angle(w, a, b, c): u, v = w[:, a] - w[:, b], w[:, c] - w[:, b]; return np.degrees(np.arccos(np.clip((u * v).sum(1) / np.linalg.norm(u, axis=1) / np.linalg.norm(v, axis=1), -1, 1)))

def angles(T, P, W):
    n = max(3, round(.2 / np.median(np.diff(T)))) if len(T) > 1 else 3; A = {k: np.stack([smooth(angle(W, *q), n) for q in J[k]], 1) for k in J}
    d = (P[:, 11, :2] + P[:, 12, :2]) / 2 - (P[:, 23, :2] + P[:, 24, :2]) / 2; A['lean'] = smooth(np.degrees(np.arctan2(np.abs(d[:, 0]), -d[:, 1])), n)            # 화면에서 본 상체 기울기(세로에서)
    V = {k: np.stack([np.nanmean(P[:, q, 2], 1) for q in J[k]], 1) for k in J}
    a, b = W[:, 13] - W[:, 11], W[:, 14] - W[:, 12]; o = smooth(np.degrees(np.arccos(np.clip((a * b).sum(1) / np.linalg.norm(a, axis=1) / np.linalg.norm(b, axis=1), -1, 1))), n); A['open'] = np.stack([o, o], 1); V['open'] = V['elbow']; return A, V

def reps(x, T, rest):
    """쉬는 자세 → 끝점 → 쉬는 자세. [(시작, 끝점, 끝, 끝점에 닿은 때, 끝점을 떠난 때, 앞이 잘렸는지, 뒤가 잘렸는지)]"""
    ok = np.isfinite(x)
    if ok.sum() < 10: return []
    y = np.interp(np.arange(len(x)), np.flatnonzero(ok), x[ok]) * rest; lo, hi = np.percentile(y, [3, 97]); g, q = (hi - lo) * .45, max(2.5, (hi - lo) * .035)                  # 뒤집어서 늘 쉬는 자세가 위쪽이 되게 한다
    if hi - lo < 18: return []
    turn, a, b, up = [], 0, 0, None                                                                # 크게 방향이 바뀌는 곳: (번호, 위쪽인지)
    for i in range(1, len(y)):
        if up is None:
            a = i if y[i] > y[a] else a; b = i if y[i] < y[b] else b
            if y[i] < y[a] - g: turn.append((a, 1)); up, k = False, i
            elif y[i] > y[b] + g: turn.append((b, 0)); up, k = True, i
        elif (y[i] > y[k]) == up: k = i
        elif abs(y[i] - y[k]) > g: turn.append((k, int(up))); up, k = not up, i
    if up is None: return []
    turn.append((k, int(up))); out = []
    for n, (e, top) in enumerate(turn):
        if top: continue
        a, b = (turn[n - 1][0] if n else None), (turn[n + 1][0] if n + 1 < len(turn) else None); s, z = e, e
        if a is not None: s = max((i for i in range(a, e) if y[i] > y[a] - q), default=a)
        if b is not None: z = min((i for i in range(e, b + 1) if y[i] > y[b] - q), default=b)
        h0 = min((i for i in range(s, e + 1) if y[i] < y[e] + q), default=e); h1 = max((i for i in range(e, z + 1) if y[i] < y[e] + q), default=e); out.append((s, e, z, h0, h1, a is None, b is None))
    return out

def draw(f, p, hot=None, u=None):
    h, w = f.shape[:2]; u = u or max(h, w) / 420
    q = lambda i: tuple(int(round(v)) for v in p[i, :2])
    for wide, col in ((u * 2.1, (15, 18, 23)), (u * 1.15, None)):
        for k, L in BONES.items():
            for a, b in L:
                if np.isfinite(p[[a, b], :2]).all() and min(p[a, 2], p[b, 2], p[UP.get(a, a), 2]) > .2: cv2.line(f, q(a), q(b), col or ((60, 70, 235) if k == hot else (201, 239, 111)), max(1, round(wide)), cv2.LINE_AA)
    for i in {i for L in BONES.values() for e in L for i in e}:
        if np.isfinite(p[i, 0]) and min(p[i, 2], p[UP.get(i, i), 2]) > .2: cv2.circle(f, q(i), max(2, round(u * 1.05)), (255, 255, 255), -1, cv2.LINE_AA); cv2.circle(f, q(i), max(1, round(u * .62)), (15, 18, 23), -1, cv2.LINE_AA)
    return f
def grab(v, t):
    c = cv2.VideoCapture(v); c.set(cv2.CAP_PROP_POS_MSEC, t * 1000); ok, f = c.read(); c.release()
    if not ok: raise SystemExit(f'{t:.2f}초 장면을 꺼내지 못했어요')
    return f
def crop(f, P, r=.8, pad=.16):
    """사람(여러 장면을 함께)이 들어가게 자를 네모 [x0, y0, x1, y1]"""
    q = P.reshape(-1, 3); q = q[np.isfinite(q[:, 0]) & (q[:, 2] > .3)]; H, W = f.shape[:2]
    if len(q) < 8: return 0, 0, W, H
    (x0, y0), (x1, y1) = np.percentile(q[:, :2], 1, 0), np.percentile(q[:, :2], 99, 0); m = max(x1 - x0, y1 - y0) * pad; x0, y0, x1, y1 = x0 - m, y0 - m, x1 + m, y1 + m; w, h = x1 - x0, y1 - y0
    if w / h < r: x0, x1 = (x0 + x1) / 2 - h * r / 2, (x0 + x1) / 2 + h * r / 2
    else: y0, y1 = (y0 + y1) / 2 - w / r / 2, (y0 + y1) / 2 + w / r / 2
    return tuple(int(round(v)) for v in (max(0, x0), max(0, y0), min(W, x1), min(H, y1)))
def tag(f, s): cv2.rectangle(f, (0, 0), (12 + 13 * len(s), 30), (15, 18, 23), -1); cv2.putText(f, s, (6, 22), cv2.FONT_HERSHEY_SIMPLEX, .7, (255, 255, 255), 2, cv2.LINE_AA); return f
def sheet(F, cols, h): F = [cv2.resize(f, (round(f.shape[1] * h / f.shape[0]), h), interpolation=cv2.INTER_AREA) for f in F]; w = max(f.shape[1] for f in F); F = [cv2.copyMakeBorder(f, 3, 3, 3, w - f.shape[1] + 3, cv2.BORDER_CONSTANT, value=(120, 120, 120)) for f in F]; F += [np.full_like(F[0], 120)] * (-len(F) % cols); return np.vstack([np.hstack(F[i:i + cols]) for i in range(0, len(F), cols)])

def main(v, m, out):
    if m not in MOVES: raise SystemExit('운동 이름은 이 가운데 하나예요: ' + ' '.join(f'{k}({x["n"]})' for k, x in MOVES.items()))
    if os.path.abspath(out).startswith(HERE + os.sep): raise SystemExit('저장소 밖의 폴더를 적어 주세요. 영상과 그림은 공개 저장소에 두지 않아요')
    os.makedirs(out, exist_ok=True); I = info(v); T, P, W, fps = track(v); np.savez_compressed(out + '/joints.npz', T=T, P=P, W=W); A, V = angles(T, P, W); seen = np.isfinite(P[:, 0, 0]); L = [f'{MOVES[m]["n"]} ({m})  ' + '  '.join(f'{k} {x}' for k, x in I.items()), f'몸을 찾은 장면 {seen.mean() * 100:.0f}%']
    k, rest = MAIN.get(m, (ELBOW, 1)); side = int(np.nanmean(V[k or 'line'][:, 1]) > np.nanmean(V[k or 'line'][:, 0])); L.append(f'더 잘 보이는 쪽: {"오른쪽" if side else "왼쪽"}  (왼쪽 {np.nanmean(V[k or "line"][:, 0]):.2f}, 오른쪽 {np.nanmean(V[k or "line"][:, 1]):.2f})'); R = []
    if k is None:                                                                                  # 버티는 운동: 몸이 한 줄인지가 시간에 따라 어떻게 변하는지
        for a, b in zip(np.linspace(T[0], T[-1], 9)[:-1], np.linspace(T[0], T[-1], 9)[1:]): q = (T >= a) & (T < b); L.append(f'{a:5.1f}~{b:5.1f}초  몸 한 줄 {np.nanmedian(A["line"][q, side]):4.0f}°  상체 기울기 {np.nanmedian(A["lean"][q]):4.0f}°')
        keys = list(np.linspace(0, len(T) - 1, 8).astype(int)); rows = [keys]
    else:
        two = np.nanmin(np.nanmean(V[k], 0)) > .85; x = np.nanmean(A[k], 1) if two and not MOVES[m].get('side') else A[k][:, side]; R = reps(x, T, rest); L += [f'{NAME[k]} 각도로 나눈 반복 {len(R)}번 (각도는 어림값)', '', '회  시작초 끝점초 끝초 | 가는 멈춤 오는 시간 | ' + '  '.join(f'{NAME[q]:<5}' for q in (KNEE, HIP, ELBOW, ARM)) + ' (시작>끝점>끝) | 상체 기울기  흔들림 | 좌우 차이']
        for n, (s, e, z, h0, h1, c0, c1) in enumerate(R, 1):
            f = lambda q: '>'.join(f'{A[q][i, side]:.0f}' for i in (s, e, z)); d = A[k][e, 0] - A[k][e, 1]; sw = np.nanmax(A['lean'][s:z + 1]) - np.nanmin(A['lean'][s:z + 1]) if z > s else np.nan
            L.append(f'{n:2d}  {T[s]:6.2f} {T[e]:6.2f} {T[z]:6.2f} | {T[h0] - T[s]:4.2f} {T[h1] - T[h0]:4.2f} {T[z] - T[h1]:4.2f} | ' + '  '.join(f'{f(q):<11}' for q in (KNEE, HIP, ELBOW, ARM)) + f' | {A["lean"][s]:3.0f}>{A["lean"][e]:3.0f}>{A["lean"][z]:3.0f}  {sw:4.0f} | ' + (f'{d:+.0f}°' if two else '한쪽만 보임') + (' | 앞이 잘림' if c0 else '') + (' | 뒤가 잘림' if c1 else ''))
        rows = [[s, (s + e) // 2, e, (e + z) // 2, z] for s, e, z, *_ in R]
    open(out + '/table.txt', 'w').write('\n'.join(L) + '\n'); print('\n'.join(L))
    F = [tag(draw(grab(v, T[i]), P[i]), f'{T[i]:.1f}s') for i in np.linspace(0, len(T) - 1, 12).astype(int)]; cv2.imwrite(out + '/whole.jpg', sheet(F, 6, 420), [1, 82])                       # 영상 전체 훑어보기
    for n in range(0, len(rows), 4):                                                               # 네 반복씩 한 장: 시작 · 가는 길 · 끝점 · 오는 길 · 끝
        F = []
        for j, q in enumerate(rows[n:n + 4]):
            c = None
            for i in q: f = grab(v, T[i]); c = c or crop(f, P[q], .8); F.append(tag(draw(f, P[i], u=(c[3] - c[1]) / 300)[c[1]:c[3], c[0]:c[2]].copy(), f'{n + j + 1}  {T[i]:.2f}s'))
        cv2.imwrite(f'{out}/reps_{n // 4 + 1}.jpg', sheet(F, len(rows[0]), 380), [1, 84])
    json.dump(dict(video=os.path.abspath(v), m=m, info=I, reps=[[round(float(T[i]), 3) for i in r[:3]] for r in R]), open(out + '/info.json', 'w'), ensure_ascii=False, indent=1); print(f'\n그림: {out}/whole.jpg, reps_*.jpg')

def pic(out, t, name, hot=None, plain=False):
    I, Z = json.load(open(out + '/info.json')), np.load(out + '/joints.npz'); i = int(np.argmin(np.abs(Z['T'] - t))); f = grab(I['video'], Z['T'][i]); r = [q for q in I['reps'] if q[0] - .1 <= t <= q[2] + .1]; near = (Z['T'] >= r[0][0]) & (Z['T'] <= r[0][2]) if r else np.arange(len(Z['T'])) == i; c = crop(f, Z['P'][near])
    f = np.full_like(f, (36, 28, 23)) if plain else cv2.convertScaleAbs(f, alpha=.88); q = Z['P'][i][[7, 8, 0]]
    if plain and np.isfinite(q[:, 0]).all(): h = q[:2, :2].mean(0); cv2.circle(f, tuple(int(v) for v in h), int(.32 * np.linalg.norm(Z['P'][i][[11, 12], :2].mean(0) - Z['P'][i][[23, 24], :2].mean(0)) * .72), (150, 160, 170), -1, cv2.LINE_AA)
    f = draw(f, Z['P'][i], hot, (c[3] - c[1]) / 260)[c[1]:c[3], c[0]:c[2]]; k = 900 / f.shape[0]; f = cv2.resize(f, None, fx=k, fy=k, interpolation=cv2.INTER_AREA if k < 1 else cv2.INTER_CUBIC); cv2.imwrite(os.path.join(out, name), f, [1, 84]); print(os.path.join(out, name), f.shape[1::-1], f'{os.path.getsize(os.path.join(out, name)) // 1000}KB')

if __name__ == '__main__':
    a = sys.argv[1:]
    if a[:1] == ['--pic'] and len(a) >= 4: pic(a[1], float(a[2]), a[3], next((x for x in a[4:] if x in BONES), None), 'plain' in a[4:])
    elif len(a) >= 2: main(a[0], a[1], a[2] if len(a) > 2 else os.path.splitext(os.path.abspath(a[0]))[0] + '_분석')
    else: print(__doc__)
