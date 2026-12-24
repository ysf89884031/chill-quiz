// 編輯頁配色逐頁截圖（B 淺灰藍）：用法
//   python3 -m http.server 8765 &   然後   NODE_PATH=$(npm root -g) node tests/編輯頁/配色截圖.js
// 截圖預設存系統暫存資料夾（OUT=資料夾 可改）；只動瀏覽器記憶體，不改題庫。
// 2026-12-24：改照目前畫面（圖片／聲音／影片三分頁＋整關試播「題組｜關卡｜未審查題目」）；文字分頁、舊圖片畫面、意見框、核准區已拿掉。
// console 有錯誤時結束碼為 1。
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const BASE = process.env.BASE || 'http://localhost:8765/';
const OUT = process.env.OUT || path.join(require('os').tmpdir(), '配色截圖');
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  const errs = [];
  p.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  const shot = async (name) => { await sleep(500); await p.screenshot({ path: path.join(OUT, name + '.png') }); console.log('截圖', name); };
  const wait = () => p.waitForFunction(() => window.ED && ED.items && ED.items.length > 100 && ED.rounds && ED.rounds.length, null, { timeout: 60000 });
  const open = async () => { await p.goto(BASE + 'editor.html'); await wait(); await sleep(1200); };
  let bad = 0; const ok = (c, m, x) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c ? '' : ' ' + JSON.stringify(x))); if (!c) bad++; };
  const tab = async (t) => { // 點分頁並確認真的亮起來（開頁時會有晚到的重畫，點一次可能被蓋掉，最多重試 4 次）
    for (let i = 0; i < 4; i++) {
      await p.click(`#tabs [data-tab=${t}]`); await sleep(700);
      const on = await p.$eval('#tabs button.on', (b) => b.dataset.tab).catch(() => '');
      if (on === t) { await sleep(400); return true; }
    }
    return false;
  };
  const expandAll = (list) => p.evaluate((list) => { for (let n = 0; n < 80; n++) { const h = [...document.querySelectorAll(list + ' .sec-h')].find((x) => { const a = x.querySelector('.ar'); return a && a.textContent === '▸'; }); if (!h) break; h.click(); } }, list);
  const openUid = async (fn) => { const uid = await p.evaluate(fn); if (uid) { await p.evaluate((u) => ED.open(u), uid); await sleep(1200); } return uid; };

  await open();
  await p.evaluate(() => localStorage.clear()); await open();

  /* 圖片分頁：左欄摺疊／展開、素材卡右欄、放大起點黃框、不採用、預覽 */
  ok(await tab('image'), '圖片分頁打得開');
  await shot('01_圖片分頁_左欄摺疊');
  await expandAll('#list'); await sleep(400);
  await shot('02_圖片分頁_左欄全展開');
  ok(await openUid(() => (ED.items.find((x) => x.mat && x.orig.effect === '放大縮小' && x.orig.zoom) || {}).uid), '有放大起點框的素材卡');
  ok(!!(await p.$('#cv .box.zoomb')), '放大起點黃框有畫出來');
  await shot('03_圖片分頁_放大起點框');
  await p.click('#pv'); await sleep(500); await shot('04_圖片分頁_預覽出題畫面'); await p.keyboard.press('Escape');
  if (await openUid(() => (ED.items.find((x) => x.mat && x.orig.state === '不採用') || {}).uid)) await shot('05_圖片分頁_不採用');

  /* 聲音、影片 */
  ok(await tab('audio'), '聲音分頁打得開');
  await expandAll('#list'); await openUid(() => (ED.items.find((x) => x.music) || {}).uid); await shot('06_聲音分頁');
  ok(await tab('video'), '影片分頁打得開');
  await expandAll('#list'); await openUid(() => (ED.items.find((x) => x.vid) || {}).uid); await sleep(1500); await shot('07_影片分頁');

  /* 整關試播：題組、關卡、未審查題目 */
  await p.click('#mtabs [data-view=live]'); await sleep(2500);
  const modes = await p.$$eval('#live-lbar [data-lmode]', (a) => a.map((x) => ({ k: x.dataset.lmode, t: x.textContent.trim() })));
  ok(modes.map((m) => m.t).join() === '題組,關卡,未審查題目', '整關試播三個切換', modes);
  let n = 8;
  for (const m of modes) {
    await p.click(`#live-lbar [data-lmode="${m.k}"]`); await sleep(900);
    await expandAll('#live-list'); await sleep(400);
    await p.evaluate(() => { const r = document.querySelector('#live-list [data-lr], #live-list .item'); if (r) r.click(); }); await sleep(2500);
    ok(((await p.$eval('#live-list', (e) => e.innerText)) || '').trim().length > 0, `整關試播「${m.t}」左欄有內容`);
    await shot(`${String(n++).padStart(2, '0')}_整關試播_${m.t}`);
  }
  ok(!errs.length, 'console 沒有錯誤', errs);
  await browser.close();
  process.exit(bad ? 1 : 0);
})();
