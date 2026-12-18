// 放大起點「改成原圖比例」按鈕與「開場」外框不顯示（老大 2026-12-18：「加改成原圖比例的按鈕、「開場」不需要」）。用法：
//   python3 -m http.server 8765 &   然後   NODE_PATH=$(npm root -g) node tests/編輯頁/原圖比例.js
// 只動瀏覽器記憶體；截圖存 inbox/產出/2026-12-18_編輯頁狂人_原圖比例按鈕/。
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.env.BASE || 'http://localhost:8765/';
const OUT = process.env.OUT_DIR || path.join(__dirname, '..', '..', 'inbox', '產出', '2026-12-18_編輯頁狂人_原圖比例按鈕');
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
  const open = async (id) => { await p.evaluate((id) => ED.open(ED.items.find((x) => x.id === id).uid), id); await p.waitForSelector('#cv[data-ready="1"] img', { timeout: 10000 }); await sleep(500); };
  const info = () => p.evaluate(() => {
    const im = document.querySelector('#cv img'), bx = document.querySelector('#cv .box.zoomb'), zr = document.querySelector('#zratio');
    const st = [...document.querySelectorAll('#cv .zstep')].map((d) => ({ n: +d.dataset.n, b: JSON.parse(d.dataset.b), shown: getComputedStyle(d).display !== 'none', label: d.textContent }));
    const box = bx ? ['left', 'top', 'width', 'height'].map((k) => parseFloat(bx.style[k])) : null;
    return { r: im.naturalWidth / im.naturalHeight, box, st, btn: zr ? !zr.hidden : null };
  });
  // 傑諾斯（M-0035，老大截圖那張）
  const id = await p.evaluate(() => (ED.items.find((x) => x.tab === 'image' && x.element && x.raw.mid === 'M-0035') || {}).id);
  await open(id);
  let i = await info();
  if (!i.box) { await p.evaluate(() => { const b = [...document.querySelectorAll('[data-show]')].find((x) => x.dataset.show === '放大拉遠' && !x.disabled); if (b) b.click(); }); await sleep(600); i = await info(); }
  ok('有放大起點框', !!i.box, i);
  ok('「開場」外框不顯示', i.st.filter((s) => s.n === 0).every((s) => !s.shown), i.st);
  ok('「縮小 1」「縮小 2」照常顯示', i.st.filter((s) => s.shown).map((s) => s.label).join('|') === '縮小 1|縮小 2', i.st);
  ok('有「改成原圖比例」按鈕', i.btn === true, i.btn);
  await p.screenshot({ path: path.join(OUT, '01_按之前.png') });
  const before = i.box, cb = [before[0] + before[2] / 2, before[1] + before[3] / 2];
  await p.click('#zratio'); await sleep(500);
  i = await info();
  const ratio = (i.box[2] / i.box[3]) * i.r; // 百分比寬高換回像素比例 ÷ 圖片比例 … 同比例時 w%＝h%
  ok(`按下後框和原圖同比例（寬%÷高%＝${(i.box[2] / i.box[3]).toFixed(3)}，應接近 1）`, Math.abs(i.box[2] / i.box[3] - 1) < 0.06, i.box);
  const ca = [i.box[0] + i.box[2] / 2, i.box[1] + i.box[3] / 2];
  ok('中心大致不變（2% 內，貼邊時例外）', Math.abs(ca[0] - cb[0]) <= 2 && Math.abs(ca[1] - cb[1]) <= 2 || i.box[0] <= 0.5 || i.box[1] <= 0.5 || i.box[0] + i.box[2] >= 99.5 || i.box[1] + i.box[3] >= 99.5, { before, after: i.box });
  const s0 = (i.st.find((s) => s.n === 0) || {}).b;
  ok('按下後開場範圍＝黃框（誤差 1.5%）', s0 && s0.every((v, k) => Math.abs(v - i.box[k]) <= 1.5), { s0, box: i.box });
  const ex = await p.evaluate(() => (ED.exportText ? ED.exportText() : document.body.innerText));
  const dr = await p.evaluate((id) => { const it = ED.items.find((x) => x.id === id); return ED.draft[it.uid] || null; }, id);
  ok('修改有進暫存（fxBoxes.zoom）', !!(dr && dr.fxBoxes && dr.fxBoxes.zoom), dr);
  await p.screenshot({ path: path.join(OUT, '02_按之後.png') });
  // 預覽模式時按鈕隱藏
  await p.click('#pv'); await sleep(300);
  ok('預覽出題畫面時按鈕隱藏', (await info()).btn === false);
  await p.click('#pv'); await sleep(300);
  // 不用範圍框的卡（展示方式不是放大拉遠）：按鈕隱藏
  const other = await p.evaluate(() => { const c = ED.items.find((x) => x.tab === 'image' && x.element && x.raw.mid && !JSON.stringify(x.raw.shows || '').includes('放大拉遠') && x.raw.mid !== 'M-0035'); return c && c.id; });
  if (other) { await open(other); const j = await info(); if (!j.box) ok('沒有放大起點框的卡不顯示按鈕', j.btn === false, j); else console.log('（' + other + ' 有框，略過）'); }
  ok('console 無錯誤', !errs.length, errs);
  await b.close();
  console.log(bad ? `失敗 ${bad} 項` : '全部通過');
  process.exit(bad ? 1 : 0);
})();
