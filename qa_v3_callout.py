#!/usr/bin/env python3
"""崩壊中の「★ 芸術的！」コールアウトを撮影する（高芸術点ランで art>=70 の瞬間を狙う）。"""
import asyncio, json
from playwright.async_api import async_playwright

URL = "http://127.0.0.1:8944/index.html"
SHOTS = "/home/hatch/workspace/dopagaki-game/kaitai-ou/shots"

async def main():
    async with async_playwright() as pw:
        browser = await pw.chromium.launch()
        page = await browser.new_page(viewport={"width": 450, "height": 800})
        await page.goto(URL)
        await page.wait_for_function("window.__kaitai && window.__kaitai.state === 'ready'", timeout=15000)
        got = False
        for attempt in range(8):
            pillars = await page.evaluate("window.__kaitai.pillars")
            i = max(range(len(pillars)), key=lambda j: pillars[j]["y"])
            p = pillars[i]
            await page.mouse.click(p["x"], p["y"])
            # 崩壊中、art.total>=70 になったら即スクショ
            try:
                await page.wait_for_function(
                    "window.__kaitai.state === 'collapsing' && window.__kaitai.art.total >= 70",
                    timeout=20000)
                await page.screenshot(path=f"{SHOTS}/v3-callout.png")
                info = await page.evaluate("() => ({type: window.__kaitai.buildingType, patterns: window.__kaitai.patterns, art: window.__kaitai.art.total})")
                print("callout captured:", json.dumps(info, ensure_ascii=False))
                got = True
            except Exception:
                print(f"attempt {attempt}: no callout moment")
            await page.wait_for_function("window.__kaitai.state === 'result'", timeout=90000)
            if got:
                break
            await page.mouse.click(225, 697)
            await page.wait_for_function("window.__kaitai.state === 'ready'", timeout=10000)
        print("captured" if got else "not captured")
        await browser.close()

asyncio.run(main())
