"""앱 아이콘과 켜질 때 그림을 만든다. python3 tools/icon.py (크롬으로 그린다)
마루 위에 세워 둔 12각 원판. 우리 헬스장 원판이 12각이라서"""
import os, io, math
from playwright.sync_api import sync_playwright
from PIL import Image
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def plate(cx, cy, R):
    gon = lambda r: 'M' + 'L'.join(f'{cx + r * math.sin((i + .5) * math.pi / 6):.1f} {cy - r * math.cos((i + .5) * math.pi / 6):.1f}' for i in range(12)) + 'Z'
    def slot(a):                                                                             # 손잡이 구멍: 둥글게 휜 긴 구멍 셋
        r, w, d = R * .60, R * .125, .36; p = lambda t, q: (cx + q * math.sin(t), cy - q * math.cos(t)); (x0, y0), (x1, y1) = p(a - d, r), p(a + d, r)
        return f'<path d="M{x0:.1f} {y0:.1f}A{r:.1f} {r:.1f} 0 0 1 {x1:.1f} {y1:.1f}" fill="none" stroke="#0a3523" stroke-width="{2 * w:.1f}" stroke-linecap="round"/><path d="M{x0:.1f} {y0:.1f}A{r:.1f} {r:.1f} 0 0 1 {x1:.1f} {y1:.1f}" fill="none" stroke="url(#hole)" stroke-width="{2 * w - R * .045:.1f}" stroke-linecap="round"/>'
    return f'''<path d="{gon(R)}" fill="url(#rim)"/><path d="{gon(R * .955)}" fill="url(#face)"/><path d="{gon(R * .845)}" fill="none" stroke="#0d5636" stroke-width="{R * .022:.1f}"/><path d="{gon(R * .825)}" fill="none" stroke="#58c08f" stroke-opacity=".5" stroke-width="{R * .012:.1f}"/>
{''.join(slot(a) for a in (0, 2 * math.pi / 3, 4 * math.pi / 3))}<circle cx="{cx}" cy="{cy}" r="{R * .235:.1f}" fill="#0d5636"/><circle cx="{cx}" cy="{cy}" r="{R * .21:.1f}" fill="url(#hub)"/><circle cx="{cx}" cy="{cy}" r="{R * .105:.1f}" fill="#2a0c11"/><circle cx="{cx}" cy="{cy}" r="{R * .105:.1f}" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="{R * .012:.1f}"/>'''
DEFS = '''<defs><linearGradient id="wall" x1="0" y1="0" x2=".25" y2="1"><stop offset="0" stop-color="#94283a"/><stop offset="1" stop-color="#671522"/></linearGradient><radialGradient id="lamp" cx=".36" cy=".2" r=".75"><stop offset="0" stop-color="#ffb9a8" stop-opacity=".3"/><stop offset="1" stop-color="#ffb9a8" stop-opacity="0"/></radialGradient>
<linearGradient id="wood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e2b577"/><stop offset="1" stop-color="#c8924f"/></linearGradient><linearGradient id="rim" x1=".2" y1="0" x2=".8" y2="1"><stop offset="0" stop-color="#52c08c"/><stop offset="1" stop-color="#0c4a2e"/></linearGradient><linearGradient id="face" x1=".2" y1="0" x2=".75" y2="1"><stop offset="0" stop-color="#2b9e6a"/><stop offset="1" stop-color="#156742"/></linearGradient>
<linearGradient id="hole" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4d1019"/><stop offset="1" stop-color="#7f2232"/></linearGradient><linearGradient id="hub" x1=".2" y1="0" x2=".8" y2="1"><stop offset="0" stop-color="#f4f6f7"/><stop offset="1" stop-color="#8d959c"/></linearGradient><filter id="sh" x="-40%" y="-200%" width="180%" height="500%"><feGaussianBlur stdDeviation="16"/></filter></defs>'''
def art(k=1.):
    R, fy = 372 * k, 512 + 372 * k * math.cos(math.pi / 12) - 2; fy = max(fy, 800) if k < 1 else fy + 6; cy = fy - R * math.cos(math.pi / 12) + 2
    planks = ''.join(f'<path d="M0 {y:.0f}H1024" stroke="#a87439" stroke-opacity=".55" stroke-width="5"/>' for y in (fy + 62, fy + 124)) + ''.join(f'<path d="M{x} {y:.0f}v{h}" stroke="#a87439" stroke-opacity=".55" stroke-width="5"/>' for x, y, h in ((250, fy, 62), (760, fy, 62), (500, fy + 62, 62), (930, fy + 62, 62)))
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">{DEFS}<rect width="1024" height="1024" fill="url(#wall)"/><rect width="1024" height="1024" fill="url(#lamp)"/><rect y="{fy:.0f}" width="1024" height="{1024 - fy:.0f}" fill="url(#wood)"/>{planks}<rect y="{fy - 7:.0f}" width="1024" height="8" fill="#4a0e18" opacity=".55"/><ellipse cx="520" cy="{fy + 12:.0f}" rx="{R * .5:.0f}" ry="17" fill="#3b1d08" opacity=".6" filter="url(#sh)"/>{plate(512, cy, R)}</svg>'
mark = lambda: f'<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">{DEFS}{plate(512, 512, 480)}</svg>'
PHONES = [(440, 956, 3), (430, 932, 3), (428, 926, 3), (420, 912, 3), (414, 896, 3), (414, 896, 2), (402, 874, 3), (393, 852, 3), (390, 844, 3), (375, 812, 3), (375, 667, 2)]
PADS = [(1032, 1376, 2), (1024, 1366, 2), (834, 1210, 2), (834, 1194, 2), (820, 1180, 2), (810, 1080, 2), (768, 1024, 2), (744, 1133, 2)]
if __name__ == '__main__':
    os.makedirs(f'{HERE}/icons', exist_ok=True); os.makedirs(f'{HERE}/splash', exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome'); g = b.new_page(viewport={'width': 1024, 'height': 1024})
        def shot(html, clear=False): g.set_content(f'<style>*{{margin:0}}html,body{{background:{"transparent" if clear else "#7b1e2c"}}}svg{{display:block}}</style>' + html); return Image.open(io.BytesIO(g.screenshot(omit_background=clear)))
        a, m = shot(art()).convert('RGB'), shot(art(.76)).convert('RGB')
        for n in (32, 180, 192, 512): a.resize((n, n), Image.LANCZOS).save(f'{HERE}/icons/g-{n}.png')
        m.resize((512, 512), Image.LANCZOS).save(f'{HERE}/icons/g-maskable-512.png'); k = shot(mark(), True)
        for w, h, d in PHONES + PADS:                                                          # 앱 위쪽과 같은 자주색 바탕에 원판만
            s = Image.new('RGB', (w * d, h * d), '#7b1e2c'); z = int(min(w, h) * d * .36); q = k.resize((z, z), Image.LANCZOS); s.paste(q, ((w * d - z) // 2, int(h * d * .45) - z // 2), q); s.save(f'{HERE}/splash/{w}x{h}@{d}.jpg', quality=88, subsampling=0)
        b.close()
    print('\n'.join(f'<link rel="apple-touch-startup-image" media="screen and (device-width: {w}px) and (device-height: {h}px) and (-webkit-device-pixel-ratio: {d}) and (orientation: portrait)" href="splash/{w}x{h}@{d}.jpg">' for w, h, d in PHONES + PADS), file=open(f'{HERE}/tools/splash.html', 'w'))
