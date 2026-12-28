// 樣本頁（版型展示頁 templates.html）實測：每個版型卡片點進去，一路按 → 走完回到版型展示，確認沒有程式錯誤、每題都有畫面。
// 圖片相關的列（E、P）與聲音列（G、J）每一步截圖，存 inbox/產出/2026-12-19_浮誇舞台師_樣本頁/截圖/（1280×720）。
// 用法：python3 -m http.server 8765 &；NODE_PATH=$(npm root -g) node tests/舞台師/樣本頁.js（約 4 分鐘，放背景跑）
const { chromium } = require('playwright');
require('./選關');   // 團存檔：開頁自動選測試存檔
const fs = require('fs'), path = require('path');
const SHOT = path.join(__dirname, '..', '..', 'inbox', '產出', '2026-12-19_浮誇舞台師_樣本頁', '截圖');
const BASE = 'http://localhost:8765/templates.html';
const SNAP = ['E', 'P', 'G', 'J'];
fs.mkdirSync(SHOT, { recursive: true });
fs.readdirSync(SHOT).filter((f) => f.endsWith('.png')).forEach((f) => fs.unlinkSync(path.join(SHOT, f)));   // 先清掉上一輪的截圖（步數變少時不留舊圖）
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (n, c, x) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined ? '  ' + JSON.stringify(x) : '')); };
(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/favicon|api\/info|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await p.goto(BASE); await sleep(2000);
  const tpls = await p.$$eval('.gal-card', (b) => b.map((x) => x.dataset.gal));
  ok('樣本頁有 E、P、G、J 這幾列', ['E', 'P', 'G', 'J'].every((t) => tpls.includes(t)), tpls);
  for (const t of tpls) {
    const e0 = errors.length;
    await p.click(`.gal-card[data-gal="${t}"]`); await sleep(1500);
    let n = 0, qs = new Set(), back = false;
    for (let i = 0; i < 80; i++) {
      const st = await p.evaluate(() => ({ s: document.getElementById('stage').dataset.screen, q: (document.querySelector('.q-no, .qno, [class*=q-num]') || {}).textContent || '', body: !!document.querySelector('#qbody') && document.querySelector('#qbody').innerHTML.length }));
      if (st.s === 'gallery' && i > 0) { back = true; break; }
      if (st.s === 'q') { qs.add(st.q); if (!st.body) ok(`${t} 第 ${i} 步畫面空白`, false); }
      if (SNAP.includes(t)) { await p.screenshot({ path: path.join(SHOT, `${t}_${String(n++).padStart(2, '0')}.png`) }); }
      await p.keyboard.press('ArrowRight'); await sleep(t === 'G' || t === 'J' || t === 'H' || t === 'T' || t === 'E' || t === 'P' ? 2200 : 900);
    }
    if (!back) { await p.keyboard.press('q'); await sleep(800); }
    ok(`${t} 走完回到版型展示、沒有程式錯誤`, back && errors.length === e0, { back, err: errors.slice(e0, e0 + 3) });
  }
  await browser.close();
  console.log(`\n通過 ${pass}，失敗 ${fail}`);
  process.exit(fail ? 1 : 0);
})();
