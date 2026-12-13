#!/usr/bin/env python3
"""Builds the CrazyGames version of Emberail into build/crazygames/ and build/emberail-crazygames.zip.

Same game as play.html, with:
  - the CrazyGames SDK v3 and portal.js (ads through the SDK, gameplay events, platform mute)
  - left out: own payments (pay.js), own accounts (account.js), clans with chat (kmen.js), leaderboard/invites/gifts (board.js),
    gift codes (codes.js), push, install prompt, analytics, error reporting and statistics to our server
  - no web-app manifest, no social meta tags, no links to other sites
Run from the repo root:  python3 tools/build_crazygames.py
"""
import os, re, shutil, zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'build', 'crazygames')
LEAVE_OUT = {'analytics.js', 'errors.js', 'install.js', 'push.js', 'stats.js', 'admin-money.js', 'account.js', 'pay.js', 'kmen.js', 'board.js', 'codes.js', 'sw.js'}
SKIP_ASSET_DIRS = {'email', 'shop'}          # e-mail templates, real-money shop pictures
KEEP_LANDING = {'hero.jpg'}                  # the welcome screen picture

def main():
    if os.path.isdir(OUT): shutil.rmtree(OUT)
    os.makedirs(OUT)
    html = open(os.path.join(ROOT, 'play.html'), encoding='utf-8').read()

    # head: no manifest / app-capable / social tags; the SDK and the portal flag come first
    html = re.sub(r'\s*<meta property="og:[^>]*>|\s*<meta name="twitter:[^>]*>|\s*<link rel="manifest"[^>]*>|\s*<link rel="apple-touch-icon"[^>]*>|\s*<meta name="(apple-mobile-web-app|mobile-web-app)[^>]*>', '', html)
    html = html.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n<script>window.EMB_PORTAL = \'crazygames\';</script>\n<script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>', 1)

    # scripts: drop the left-out ones, add portal.js at the very end
    used = []
    def script(m):
        src = m.group(1).split('?')[0]
        if src.startswith('http'): return m.group(0)
        if os.path.basename(src) in LEAVE_OUT and '/' not in src: return ''
        used.append(src); return m.group(0)
    html = re.sub(r'<script src="([^"]+)"></script>\n?', script, html)
    last = list(re.finditer(r'<script src="[^"]+"></script>', html))[-1]
    html = html[:last.end()] + '\n<script src="portal.js"></script>' + html[last.end():]
    used.append('portal.js')
    # any inline script that talks to analytics is dropped too
    html = re.sub(r'<script>[^<]*(gtag|googletagmanager|dataLayer)[^<]*</script>\n?', '', html)
    open(os.path.join(OUT, 'index.html'), 'w', encoding='utf-8').write(html)

    for src in used + ['base.css', 'styles.css']:
        dst = os.path.join(OUT, src); os.makedirs(os.path.dirname(dst), exist_ok=True)
        shutil.copy2(os.path.join(ROOT, src), dst)
    for d, dirs, files in os.walk(os.path.join(ROOT, 'assets')):
        rel = os.path.relpath(d, ROOT)
        parts = rel.split(os.sep)
        if len(parts) > 1 and parts[1] in SKIP_ASSET_DIRS: continue
        for f in files:
            if f.startswith('.'): continue
            if len(parts) > 1 and parts[1] == 'landing' and f not in KEEP_LANDING: continue
            os.makedirs(os.path.join(OUT, rel), exist_ok=True)
            shutil.copy2(os.path.join(d, f), os.path.join(OUT, rel, f))

    # nothing in the build may point at our own site or other sites
    bad = []
    for d, _, files in os.walk(OUT):
        for f in files:
            if f.endswith(('.js', '.html', '.css')):
                t = open(os.path.join(d, f), encoding='utf-8').read()
                for m in re.finditer(r'emberail\.c(om|z)|instagram\.com|stripe\.com|mailto:', t):
                    bad.append(os.path.relpath(os.path.join(d, f), OUT) + ': ' + m.group(0))
    zp = os.path.join(ROOT, 'build', 'emberail-crazygames.zip')
    if os.path.exists(zp): os.remove(zp)
    n = size = 0
    with zipfile.ZipFile(zp, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for d, _, files in os.walk(OUT):
            for f in files:
                p = os.path.join(d, f); z.write(p, os.path.relpath(p, OUT)); n += 1; size += os.path.getsize(p)
    print('files:', n, ' size: %.1f MB' % (size / 1e6), ' zip: %.1f MB' % (os.path.getsize(zp) / 1e6))
    print('references to check:' if bad else 'no outside links found', *sorted(set(bad))[:30], sep='\n  ')

if __name__ == '__main__':
    main()
