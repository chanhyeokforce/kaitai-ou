#!/usr/bin/env python3
"""v3検品: 実ブラウザで複数プレイし、芸術点が崩し方で変わること・結果画面の内訳・保存を確認する。"""
import asyncio, json, sys
from playwright.async_api import async_playwright

URL = "http://127.0.0.1:8944/index.html"
SHOTS = "/home/hatch/workspace/dopagaki-game/kaitai-ou/shots"

async def snapshot(page):
    return await page.evaluate("""() => {
      const k = window.__kaitai;
      return {state: k.state, buildingType: k.buildingType, patterns: k.patterns,
              destroyed: k.destroyed, totalBlocks: k.totalBlocks, reward: k.reward,
              full: k.fullDemolition, art: k.art, bestArt: k.bestArt,
              pillars: k.pillars};
    }""")

async def play(page, choose, tag):
    s = await snapshot(page)
    pillars = s["pillars"]
    if not pillars:
        return None
    if choose == "bottom":   # 1階の柱（最大y）
        i = max(range(len(pillars)), key=lambda j: pillars[j]["y"])
    elif choose == "top":    # 最上階の柱（最小y）
        i = min(range(len(pillars)), key=lambda j: pillars[j]["y"])
    else:                    # 中央あたり
        i = len(pillars) // 2
    p = pillars[i]
    await page.mouse.click(p["x"], p["y"])
    await page.wait_for_function("window.__kaitai.state === 'result'", timeout=90000)
    r = await snapshot(page)
    r["tapped"] = choose
    print(json.dumps(r, ensure_ascii=False))
    await page.screenshot(path=f"{SHOTS}/v3-result-{tag}.png")
    # もう1回ボタン（論理座標 51..399, 659..736 の中央）
    await page.mouse.click(225, 697)
    await page.wait_for_function("window.__kaitai.state === 'ready'", timeout=10000)
    return r

async def main():
    errors = []
    async with async_playwright() as pw:
        browser = await pw.chromium.launch()
        page = await browser.new_page(viewport={"width": 450, "height": 800})
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        await page.goto(URL)
        await page.wait_for_function("window.__kaitai && window.__kaitai.state === 'ready'", timeout=15000)
        results = []
        results.append(await play(page, "top", "top"))
        results.append(await play(page, "bottom", "bottom"))
        # 高芸術点を狙って最大6ラン追加
        tries = 0
        while tries < 6 and not any(r and r["art"]["total"] >= 70 for r in results):
            results.append(await play(page, "bottom" if tries % 2 == 0 else "mid", f"extra{tries}"))
            tries += 1
        best = await page.evaluate("window.__kaitai.bestArt")
        await page.reload()
        await page.wait_for_function("window.__kaitai && window.__kaitai.state === 'ready'", timeout=15000)
        best_after = await page.evaluate("window.__kaitai.bestArt")
        print("bestArt before reload:", best, "/ after reload:", best_after)
        print("console/page errors:", errors if errors else "none")
        await browser.close()

asyncio.run(main())
