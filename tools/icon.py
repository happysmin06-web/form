"""앱 아이콘과 켜질 때 그림을 만든다. python3 tools/icon.py (크롬으로 그린다)"""
import os, io
from playwright.sync_api import sync_playwright
from PIL import Image
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def art(k=1., back=True, size=1024):
    c, R, w = 512, 372 * k, 52 * k; s = 4.28 * k; T = lambda x, y: (c + (x - 101) * s, c + (y - 101) * s)
    P = lambda *q: ' '.join(('M' if i == 0 else 'L') + f'{T(*p)[0]:.1f} {T(*p)[1]:.1f}' for i, p in enumerate(q))
    sh, hp, kn, an, to, hd = (110, 70), (72, 113), (125, 115), (102, 154), (131, 154), (130, 47)
    dot = lambda p, r, f, st='': f'<circle cx="{T(*p)[0]:.1f}" cy="{T(*p)[1]:.1f}" r="{r * s:.1f}" fill="{f}" {st}/>'
    import math
    arc = lambda a, b, r: (lambda x0, y0, x1, y1: f'M{x0:.1f} {y0:.1f}A{r:.1f} {r:.1f} 0 0 1 {x1:.1f} {y1:.1f}')(c + r * math.cos(math.radians(a)), c + r * math.sin(math.radians(a)), c + r * math.cos(math.radians(b)), c + r * math.sin(math.radians(b)))
    bg = '<rect width="1024" height="1024" fill="url(#b)"/><rect width="1024" height="1024" fill="url(#b2)"/>' if back else ''
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" viewBox="0 0 1024 1024"><defs>
<linearGradient id="b" x1=".1" y1="0" x2=".85" y2="1"><stop offset="0" stop-color="#342A6B"/><stop offset=".55" stop-color="#241C52"/><stop offset="1" stop-color="#150F36"/></linearGradient><radialGradient id="b2" cx=".34" cy=".30" r=".62"><stop offset="0" stop-color="#5B4BB8" stop-opacity=".42"/><stop offset="1" stop-color="#5B4BB8" stop-opacity="0"/></radialGradient>
<linearGradient id="r" x1=".04" y1=".84" x2=".96" y2=".16"><stop offset="0" stop-color="#63E6D2"/><stop offset=".42" stop-color="#58B4EE"/><stop offset=".68" stop-color="#A9B0F2"/><stop offset="1" stop-color="#FFC98E"/></linearGradient>
<linearGradient id="l" x1="0" y1="1" x2=".3" y2="0"><stop offset="0" stop-color="#5BD8E6"/><stop offset="1" stop-color="#7FF2C4"/></linearGradient>
<radialGradient id="in" cx=".5" cy=".44" r=".56"><stop offset="0" stop-color="#1B1445" stop-opacity=".5"/><stop offset=".84" stop-color="#1B1445" stop-opacity=".34"/><stop offset="1" stop-color="#8FD8FF" stop-opacity=".16"/></radialGradient>
<filter id="h" x="-30%" y="-60%" width="160%" height="220%"><feGaussianBlur stdDeviation="{20 * k:.1f}"/></filter><mask id="m"><circle cx="{c}" cy="{c}" r="{R}" fill="none" stroke="#fff" stroke-width="{w}"/></mask><filter id="g" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="{26 * k:.1f}"/></filter><filter id="s" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="{7 * k:.1f}"/></filter></defs>{bg}
<circle cx="{c}" cy="{c}" r="{R}" fill="none" stroke="url(#r)" stroke-width="{w * 1.25}" opacity=".45" filter="url(#g)"/><circle cx="{c}" cy="{c}" r="{R - w / 2}" fill="url(#in)"/>
<circle cx="{c}" cy="{c}" r="{R}" fill="none" stroke="url(#r)" stroke-width="{w}" stroke-opacity=".56"/><g mask="url(#m)"><path d="{arc(222, 300, R + 4)}" fill="none" stroke="#fff" stroke-width="{w * .8}" opacity=".95" filter="url(#h)"/><path d="{arc(62, 122, R + 6)}" fill="none" stroke="#fff" stroke-width="{w * .6}" opacity=".85" filter="url(#h)"/><path d="{arc(243, 283, R + 5)}" fill="none" stroke="#fff" stroke-width="{w * .5}" filter="url(#s)"/><path d="{arc(78, 105, R + 8)}" fill="none" stroke="#fff" stroke-width="{w * .36}" opacity=".95" filter="url(#s)"/><path d="{arc(313, 325, R)}" fill="none" stroke="#fff" stroke-width="{w * .34}" opacity=".95" filter="url(#s)"/></g><circle cx="{c}" cy="{c}" r="{R + w / 2 - 1.5}" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="{2.6 * k}"/><circle cx="{c}" cy="{c}" r="{R - w / 2 + 1.5}" fill="none" stroke="#fff" stroke-opacity=".62" stroke-width="{2.8 * k}"/>
<path d="{P(kn, an, to)}" fill="none" stroke="url(#l)" stroke-width="{12.4 * s:.1f}" stroke-linecap="round" stroke-linejoin="round"/><path d="{P(sh, hp, kn)}" fill="none" stroke="#fff" stroke-width="{12.4 * s:.1f}" stroke-linecap="round" stroke-linejoin="round"/>
{dot(hd, 12.6, '#fff')}{dot(sh, 11.6, '#FFCB52')}{dot(hp, 3.6, '#241C52')}{dot(kn, 3.6, '#241C52')}</svg>'''
PHONES = [(440, 956, 3), (430, 932, 3), (428, 926, 3), (420, 912, 3), (414, 896, 3), (414, 896, 2), (402, 874, 3), (393, 852, 3), (390, 844, 3), (375, 812, 3), (375, 667, 2)]
PADS = [(1032, 1376, 2), (1024, 1366, 2), (834, 1210, 2), (834, 1194, 2), (820, 1180, 2), (810, 1080, 2), (768, 1024, 2), (744, 1133, 2)]
if __name__ == '__main__':
    os.makedirs(f'{HERE}/icons', exist_ok=True); os.makedirs(f'{HERE}/splash', exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome'); g = b.new_page(viewport={'width': 1024, 'height': 1024})
        def shot(html, clear=False): g.set_content(f'<style>*{{margin:0}}html,body{{background:{"transparent" if clear else "#2A2259"}}}svg{{display:block}}</style>' + html); return Image.open(io.BytesIO(g.screenshot(omit_background=clear)))
        a, m = shot(art()).convert('RGB'), shot(art(.8)).convert('RGB')
        for n in (32, 180, 192, 512): a.resize((n, n), Image.LANCZOS).save(f'{HERE}/icons/j-{n}.png')
        m.resize((512, 512), Image.LANCZOS).save(f'{HERE}/icons/j-maskable-512.png'); mark = shot(art(1., False), True)
        for w, h, d in PHONES + PADS:                                 # 앱의 첫 화면과 같은 바탕에 표시만
            g.set_viewport_size({'width': w, 'height': h}); bg = 'radial-gradient(110% 46% at 6% 0%,rgba(118,92,226,.55),transparent 66%),radial-gradient(90% 40% at 100% 12%,rgba(70,150,214,.28),transparent 64%),linear-gradient(180deg,#2F2664 0%,#231B50 46%,#150F38 100%)'; g.set_content(f'<style>*{{margin:0}}body{{height:100vh;background:{bg}}}</style><body></body>'); s = Image.open(io.BytesIO(g.screenshot())).convert('RGB').resize((w * d, h * d), Image.BICUBIC); z = int(min(w, h) * d * .46); q = mark.resize((z, z), Image.LANCZOS); s.paste(q, ((w * d - z) // 2, int(h * d * .44) - z // 2), q); s.save(f'{HERE}/splash/{w}x{h}@{d}.jpg', quality=84, subsampling=0)
        b.close()
    print('\n'.join(f'<link rel="apple-touch-startup-image" media="screen and (device-width: {w}px) and (device-height: {h}px) and (-webkit-device-pixel-ratio: {d}) and (orientation: portrait)" href="splash/{w}x{h}@{d}.jpg">' for w, h, d in PHONES + PADS), file=open(f'{HERE}/tools/splash.html', 'w'))
