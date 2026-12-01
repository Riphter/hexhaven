# Screenshots of the game on PC and phone, using a save from dev/mksave.js. Prints page errors.
# Usage: python3 dev/shots.py                -> every main tab, PC + phone, into dev/out/
#        python3 dev/shots.py village:town    -> only that tab:subtab
# Needs: pip install playwright && playwright install chromium   (Chrome path can be set with CHROME=...)
import asyncio, json, os, sys
from playwright.async_api import async_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, 'out')
GAME = 'file://' + os.path.join(os.path.dirname(HERE), 'index.html')
VILLAGE = ['overview', 'quests', 'home', 'build', 'trade', 'board', 'council', 'helpers', 'storage', 'town']
CHAR = ['bag', 'gear', 'craft', 'skills']
ALL = ['here'] + ['village:' + v for v in VILLAGE] + ['char:' + c for c in CHAR] + ['chat', 'log']
async def main():
    want = sys.argv[1:] or ALL
    save = open(os.path.join(OUT, 'save.json')).read(); me = open(os.path.join(OUT, 'me.txt')).read()
    init = ("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x',1);"
            "localStorage.setItem('hexhaven.save.v1',%s);localStorage.setItem('hexhaven.me',%s);"
            "localStorage.setItem('hexhaven.seen.'+%s,'99');}") % (json.dumps(save), json.dumps(me), json.dumps(me))
    async with async_playwright() as pw:
        opts = {'executable_path': os.environ['CHROME']} if os.environ.get('CHROME') else {}
        b = await pw.chromium.launch(**opts); errs = []
        for dev, vp in [('pc', {'width': 1280, 'height': 900}), ('phone', {'width': 390, 'height': 844})]:
            pg = await b.new_page(viewport=vp); pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.add_init_script(init); await pg.goto(GAME); await pg.wait_for_timeout(500)
            for w in want:
                tab, _, sub = w.partition(':')
                try:
                    sel = '[data-mnav="%s"]' if dev == 'phone' else '[data-tab="%s"]'
                    await pg.click(sel % tab, timeout=2000)
                    if sub: await pg.click('[data-sub="%s:%s"]' % (tab[0], sub), timeout=2000)
                    await pg.wait_for_timeout(150)
                    await pg.screenshot(path=os.path.join(OUT, '%s_%s.png' % (dev, w.replace(':', '_'))))
                except Exception as e: errs.append('%s %s: %s' % (dev, w, str(e).splitlines()[0]))
            await pg.close()
        await b.close()
    print('screenshots in', OUT); print('errors:', errs or 'none')
asyncio.run(main())
