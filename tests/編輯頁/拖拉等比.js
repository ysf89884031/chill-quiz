// 放大起點框拖拉改大小固定原圖比例（寬%＝高%）、移動不受影響、不出圖邊；外框標籤不互壓不被切（2026-12-18）。用法：
//   python3 -m http.server 8765 &   然後   NODE_PATH=$(npm root -g) node tests/編輯頁/拖拉等比.js
// 只動瀏覽器記憶體；截圖存 inbox/產出/2026-12-18_編輯頁狂人_放大拉遠同步/。
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.env.BASE || 'http://localhost:8765/';
const OUT = process.env.OUT_DIR || path.join(__dirname, '..', '..', 'inbox', '產出', '2026-12-18_編輯頁狂人_放大拉遠同步');
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0; const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : ' ' + JSON.stringify(x))); if (!c) bad++; };
(async () => {
  const b = await chromium.launch(), p = await (await b.newContext({ viewport: { width: 1600, height: 1000 } })).newPage();
  const errs = [];
  p.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  await p.goto(BASE + 'editor.html'); await p.waitForFunction(() => window.ED && ED.items && ED.items.length > 100 && ED.zoom, null, { timeout: 60000 }); await sleep(1500);
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
  await p.click('#tabs [data-tab=image]'); await sleep(800);
  const open = async (id) => { await p.evaluate((id) => ED.open(ED.items.find((x) => x.id === id).uid), id); await p.waitForSelector('#cv[data-ready="1"] img', { timeout: 10000 }); await sleep(500); };
  const ensure = async () => { if (!(await p.$('#cv .box.zoomb'))) { await p.evaluate(() => { const b = [...document.querySelectorAll('[data-show]')].find((x) => x.dataset.show === '放大拉遠' && !x.disabled); if (b) b.click(); }); await sleep(600); } return !!(await p.$('#cv .box.zoomb')); };
  const box = () => p.evaluate(() => { const d = document.querySelector('#cv .box.zoomb'); return ['left', 'top', 'width', 'height'].map((k) => parseFloat(d.style[k])); });
  const rect = () => p.evaluate(() => { const c = document.querySelector('#cv').getBoundingClientRect(), d = document.querySelector('#cv .box.zoomb').getBoundingClientRect(); return { c: { x: c.x, y: c.y, w: c.width, h: c.height }, d: { x: d.x, y: d.y, w: d.width, h: d.height } }; });
  // 把框直接設成指定值（寫進儲存，模擬舊資料或貼邊）
  const setBox = async (id, bx) => { await p.evaluate(({ id, bx }) => { const it = ED.items.find((x) => x.id === id); const st = ED.draft[it.uid] || (ED.draft[it.uid] = {}); void st; }, { id, bx }); };
  void setBox;
  const put = async (bx) => { await p.evaluate((bx) => { const d = document.querySelector('#cv .box.zoomb'); d.dispatchEvent(new Event('x')); window.__setZb && window.__setZb(bx); }, bx); };
  void put;
  // 1. 傑諾斯 pic-037：先「改成原圖比例」成為預設，再拖角落、拖邊、方向鍵
  await open('pic-037'); ok('pic-037 有框', await ensure());
  await p.click('#zratio'); await sleep(400);
  let bx = await box();
  ok('改成原圖比例後寬%＝高%', Math.abs(bx[2] - bx[3]) < 0.6, bx);
  const drag = async (hx, hy, dx, dy) => { await p.mouse.move(hx, hy); await p.mouse.down(); await p.mouse.move(hx + dx, hy + dy, { steps: 8 }); await p.mouse.up(); await sleep(400); };
  // 選取（點一下）顯示把手
  let r = await rect(); await p.mouse.click(r.d.x + r.d.w / 2, r.d.y + r.d.h / 2); await sleep(300);
  const handle = async (h) => p.evaluate((h) => { const e = document.querySelector(`#cv .box.zoomb .h.${h}`).getBoundingClientRect(); return { x: e.x + e.width / 2, y: e.y + e.height / 2 }; }, h);
  // 拉 se 角往外（只動水平，等比時高度也跟著）
  const b0 = await box(); let h = await handle('se'); r = await rect();
  await drag(h.x, h.y, r.c.w * 0.04, 0);
  let b1 = await box();
  ok(`拉 se 角（只橫向）：寬%＝高%（${b1.map((v) => v.toFixed(1))}）`, Math.abs(b1[2] - b1[3]) <= 1, b1);
  ok('se 角：左上角（對角錨點）不動', Math.abs(b1[0] - b0[0]) <= 1 && Math.abs(b1[1] - b0[1]) <= 1, { b0, b1 });
  ok('se 角：變大', b1[2] > b0[2], { b0, b1 });
  // 拉 nw 角往內縮（只動垂直）
  h = await handle('nw'); r = await rect();
  await drag(h.x, h.y, 0, r.c.h * 0.05);
  const b2 = await box();
  ok('nw 角：寬%＝高%、右下角不動、變小', Math.abs(b2[2] - b2[3]) <= 1 && Math.abs(b2[0] + b2[2] - (b1[0] + b1[2])) <= 1 && Math.abs(b2[1] + b2[3] - (b1[1] + b1[3])) <= 1 && b2[2] < b1[2], { b1, b2 });
  // 拉 e 邊（寬等比、垂直置中）
  h = await handle('e'); r = await rect();
  await drag(h.x, h.y, r.c.w * 0.03, 0);
  const b3 = await box();
  ok('e 邊：寬%＝高%、垂直中心不變', Math.abs(b3[2] - b3[3]) <= 1 && Math.abs(b3[1] + b3[3] / 2 - (b2[1] + b2[3] / 2)) <= 1, { b2, b3 });
  // 拉到圖外：不出圖邊
  h = await handle('se'); r = await rect();
  await drag(h.x, h.y, r.c.w * 0.8, r.c.h * 0.8);
  const b4 = await box();
  ok('拉出圖外：不出圖邊、仍等比', b4[0] + b4[2] <= 100.5 && b4[1] + b4[3] <= 100.5 && Math.abs(b4[2] - b4[3]) <= 1, b4);
  // 移動：大小不變
  r = await rect(); const mvx = r.d.x + r.d.w / 2, mvy = r.d.y + r.d.h / 2;
  await drag(mvx, mvy, -r.c.w * 0.05, -r.c.h * 0.05);
  const b5 = await box();
  ok('移動：大小不變', Math.abs(b5[2] - b4[2]) <= 1 && Math.abs(b5[3] - b4[3]) <= 1 && (Math.abs(b5[0] - b4[0]) > 1 || Math.abs(b5[1] - b4[1]) > 1), { b4, b5 });
  // Shift＋方向鍵：等比
  await p.keyboard.press('Shift+ArrowLeft'); await sleep(200); await p.keyboard.press('Shift+ArrowLeft'); await sleep(200);
  const b6 = await box();
  ok('Shift＋←：等比縮小', Math.abs(b6[2] - b6[3]) <= 0.5 && b6[2] < b5[2], { b5, b6 });
  await p.keyboard.press('Shift+ArrowDown'); await sleep(200);
  const b7 = await box();
  ok('Shift＋↓：等比放大', Math.abs(b7[2] - b7[3]) <= 0.5 && b7[2] > b6[2], { b6, b7 });
  // 舊資料：非原圖比例的框照原樣顯示，按鈕轉換
  const legacy = await p.evaluate(() => { const it = ED.items.find((x) => x.id === 'pic-037'); return JSON.stringify(ED.zoom.ratioBox([10, 20, 30, 40], 1.5)); });
  console.log('ratioBox 範例', legacy);
  // 2. 標籤不互壓、不被切：所有有框的卡（預設、貼四邊、按原圖比例）
  const ids = await p.evaluate(() => ED.items.filter((x) => x.tab === 'image' && x.element && x.raw.mid && JSON.stringify(x.raw.shows || '').includes('放大拉遠')).map((x) => x.id));
  console.log('放大拉遠卡數', ids.length);
  const chk = () => p.evaluate(() => {
    const cv = document.querySelector('#cv'), cr = cv.getBoundingClientRect(), out = [];
    const L = [...cv.querySelectorAll('.box b')].map((n) => ({ n: '黃', r: n.getBoundingClientRect() }));
    cv.querySelectorAll('.zstep i').forEach((n) => L.push({ n: n.textContent, r: n.getBoundingClientRect() }));
    L.forEach((a, i) => { const q = a.r; if (q.left < cr.left - 1 || q.right > cr.right + 1 || q.top < cr.top - 1 || q.bottom > cr.bottom + 1) out.push('被圖邊切 ' + a.n); L.forEach((c, j) => { if (j > i && q.left < c.r.right && q.right > c.r.left && q.top < c.r.bottom && q.bottom > c.r.top) out.push(`互壓 ${a.n}/${c.n}`); }); });
    return out;
  });
  const setZb = (bx) => p.evaluate((bx) => { const d = document.querySelector('#cv .box.zoomb'); Object.assign(d.style, { left: bx[0] + '%', top: bx[1] + '%', width: bx[2] + '%', height: bx[3] + '%' }); const im = document.querySelector('#cv img'); ED.zoom.drawSteps(document.querySelector('#cv'), bx, im.naturalWidth / im.naturalHeight, ED.zoom.revealOf({})); }, bx);
  let issues = [], n = 0;
  for (const id of ids) {
    await open(id); if (!(await ensure())) continue; n++;
    const bad1 = async (tag) => { const o = await chk(); if (o.length) issues.push(`${id} ${tag}：${o.join('、')}`); };
    await bad1('預設');
    const side = Math.sqrt(box.length ? 1 : 1); void side;
    const cur = await box(), sd = Math.max(4, Math.sqrt(cur[2] * cur[3]));
    for (const [tag, bx] of [['貼左上', [0, 0, sd, sd]], ['貼右上', [100 - sd, 0, sd, sd]], ['貼左下', [0, 100 - sd, sd, sd]], ['貼右下', [100 - sd, 100 - sd, sd, sd]], ['小框', [48, 48, 4, 4]], ['大框', [10, 10, 80, 80]]]) { await setZb(bx); await bad1(tag); }
    await open(id); await ensure(); await p.click('#zratio'); await sleep(300); await bad1('按原圖比例');
  }
  ok(`${n} 張有框的卡：預設、貼四邊、小框／大框、按原圖比例後標籤都不互壓、不被圖邊切`, issues.length === 0, issues.slice(0, 12));
  await open('pic-037'); await ensure(); await p.screenshot({ path: path.join(OUT, '傑諾斯_pic-037_拖拉後.png') });
  await open('pic-038'); await ensure(); await p.screenshot({ path: path.join(OUT, '龍捲_pic-038.png') });
  ok('console 無錯誤', errs.length === 0, errs);
  await b.close(); console.log(bad ? `失敗 ${bad} 項` : '全部通過'); process.exit(bad ? 1 : 0);
})();
