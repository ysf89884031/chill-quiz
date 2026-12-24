// 放大起點「改成原圖比例」按鈕與「開場」外框不顯示（老大 2026-12-18：「加改成原圖比例的按鈕、「開場」不需要」）。用法：
//   python3 -m http.server 8765 &   然後   NODE_PATH=$(npm root -g) node tests/編輯頁/原圖比例.js
// 只動瀏覽器記憶體；截圖預設存系統暫存資料夾（OUT_DIR 可改）。2026-12-24：改成從目前的素材卡（ED.items 的 mat）動態挑對象。
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.env.BASE || 'http://localhost:8765/';
const OUT = process.env.OUT_DIR || path.join(require('os').tmpdir(), '原圖比例');
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0; const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : ' ' + JSON.stringify(x))); if (!c) bad++; };
(async () => {
  const b = await chromium.launch(), p = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  const errs = [];
  p.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  await p.goto(BASE + 'editor.html'); await p.waitForFunction(() => window.ED && ED.items && ED.items.length > 100 && ED.zoom, null, { timeout: 60000 }); await sleep(1500);
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
  await p.click('#tabs [data-tab=image]'); await sleep(800);
  const open = async (uid) => { await p.evaluate((u) => ED.open(u), uid); await p.waitForSelector('#cv[data-ready="1"] img', { timeout: 10000 }); await sleep(500); };
  const info = () => p.evaluate(() => {
    const im = document.querySelector('#cv img'), bx = document.querySelector('#cv .box.zoomb'), zr = document.querySelector('#zratio');
    const st = [...document.querySelectorAll('#cv .zstep')].map((d) => ({ n: +d.dataset.n, b: JSON.parse(d.dataset.b), shown: getComputedStyle(d).display !== 'none', label: d.textContent }));
    const box = bx ? ['left', 'top', 'width', 'height'].map((k) => parseFloat(bx.style[k])) : null;
    return { r: im.naturalWidth / im.naturalHeight, box, st, btn: zr ? !zr.hidden : null };
  });
  // 挑一張「放大縮小」且起點框不是原圖比例的素材卡；目前沒有這種卡就只在記憶體把第一張的框改扁
  const id = await p.evaluate(() => {
    const z = ED.items.filter((x) => x.mat && x.orig.effect === '放大縮小' && x.orig.zoom);
    let c = z.find((x) => Math.abs(x.orig.zoom[2] / x.orig.zoom[3] - 1) > 0.1);
    if (!c) { c = z[0]; c.orig.zoom = [20, 30, 40, 20]; }
    return c.uid;
  });
  await open(id);
  let i = await info();
  ok('有放大起點框', !!i.box, i);
  ok('沒有「開場」外框', i.st.every((s) => s.n !== 0), i.st);
  ok('只顯示「縮小 1」', i.st.filter((s) => s.shown).map((s) => s.label).join('|') === '縮小 1', i.st);
  ok('有「改成原圖比例」按鈕', i.btn === true, i.btn);
  await p.screenshot({ path: path.join(OUT, '01_按之前.png') });
  const before = i.box, cb = [before[0] + before[2] / 2, before[1] + before[3] / 2];
  await p.click('#zratio'); await sleep(500);
  i = await info();
  const ratio = (i.box[2] / i.box[3]) * i.r; // 百分比寬高換回像素比例 ÷ 圖片比例 … 同比例時 w%＝h%
  ok(`按下後框和原圖同比例（寬%÷高%＝${(i.box[2] / i.box[3]).toFixed(3)}，應接近 1）`, Math.abs(i.box[2] / i.box[3] - 1) < 0.06, i.box);
  const ca = [i.box[0] + i.box[2] / 2, i.box[1] + i.box[3] / 2];
  ok('中心大致不變（2% 內，貼邊時例外）', Math.abs(ca[0] - cb[0]) <= 2 && Math.abs(ca[1] - cb[1]) <= 2 || i.box[0] <= 0.5 || i.box[1] <= 0.5 || i.box[0] + i.box[2] >= 99.5 || i.box[1] + i.box[3] >= 99.5, { before, after: i.box });
  ok('按下後仍只有「縮小 1」', i.st.length === 1 && i.st[0].label === '縮小 1', i.st);
  const dr = await p.evaluate((u) => ED.draft[u] || null, id);
  ok('修改有進暫存（zoom）', !!(dr && Array.isArray(dr.zoom) && Math.abs(dr.zoom[2] - dr.zoom[3]) <= 1), dr);
  await p.screenshot({ path: path.join(OUT, '02_按之後.png') });
  // 預覽模式時按鈕隱藏
  await p.click('#pv'); await sleep(300);
  ok('預覽出題畫面時按鈕隱藏', (await info()).btn === false);
  await p.click('#pv'); await sleep(300);
  // 不用範圍框的卡（特效不是放大縮小）：按鈕隱藏
  const other = await p.evaluate(() => { const c = ED.items.find((x) => x.mat && x.orig.effect !== '放大縮小'); return c && c.uid; });
  await open(other);
  const j = await info();
  ok('沒有放大起點框的卡不顯示按鈕', !j.box && j.btn === false, j);
  ok('console 無錯誤', !errs.length, errs);
  await b.close();
  console.log(bad ? `失敗 ${bad} 項` : '全部通過');
  process.exit(bad ? 1 : 0);
})();
