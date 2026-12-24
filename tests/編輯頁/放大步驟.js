// 放大步驟範圍（2026-12-18 放大拉遠新算法同步）：編輯頁只畫「縮小 1」一個外框（開場不畫）；用投影端 js/figure.js 的
// Q.figView／Q.figZoomAt 在頁面裡直接算（第 n 步 s＝s0＋(1−s0)×n/reveal，以起點框中心置中、碰邊內推），比對編輯頁外框（誤差 1% 內）。用法：
//   python3 -m http.server 8765 &   然後   NODE_PATH=$(npm root -g) node tests/編輯頁/放大步驟.js
// 只動瀏覽器記憶體；截圖預設存系統暫存資料夾（OUT_DIR 可改）。2026-12-24：改成從目前的素材卡（ED.items 的 mat）動態挑對象。
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.env.BASE || 'http://localhost:8765/';
const OUT = process.env.OUT_DIR || path.join(require('os').tmpdir(), '放大步驟');
fs.mkdirSync(OUT, { recursive: true });
const FIG = fs.readFileSync(path.join(__dirname, '..', '..', 'js', 'figure.js'), 'utf8');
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
  await p.evaluate((src) => { const Q = { esc: (s) => s, url: (s) => s }; new Function('window', src.replace('const Q = window.QUIZ;', 'const Q = window.__Q;'))({ __Q: Q, QUIZ: Q }); window.__PQ = Q; }, FIG);
  const open = async (uid) => { await p.evaluate((u) => ED.open(u), uid); await p.waitForSelector('#cv[data-ready="1"] img', { timeout: 10000 }); await sleep(500); };
  const info = () => p.evaluate(() => { const im = document.querySelector('#cv img'); const bx = document.querySelector('#cv .box.zoomb'); const st = [...document.querySelectorAll('#cv .zstep')].map((d) => ({ n: +d.dataset.n, b: JSON.parse(d.dataset.b), src: JSON.parse(d.dataset.src), label: d.textContent, shown: getComputedStyle(d).display !== 'none' })); return { r: im.naturalWidth / im.naturalHeight, box: bx ? [bx.style.left, bx.style.top, bx.style.width, bx.style.height].map(parseFloat) : null, def: bx ? bx.classList.contains('def') : null, st }; });
  // 投影端算：第 n 步 s＝s0＋(1−s0)×n/reveal，Q.figZoomAt 取鏡頭，換成可見範圍（%）與 s0、s
  const proj = (box, r, reveal) => p.evaluate(({ box, r, reveal }) => { const Q = window.__PQ, FW = 1000, FH = 1000 / r; const fig = { _g: { FW, FH, w: FW, h: FH, ox: 0, oy: 0 } }; const s0 = Q.figView(fig, box).s; const out = []; for (let n = 1; n < reveal; n++) { const v = Q.figZoomAt(fig, box, s0 + (1 - s0) * n / reveal); out.push({ s: v.s, b: [-v.tx / v.s / FW * 100, -v.ty / v.s / FH * 100, 100 / v.s, 100 / v.s] }); } return { s0, out }; }, { box, r, reveal });
  const near = (a, b, tol) => a.every((v, i) => Math.abs(v - b[i]) <= tol);
  // 依起點框大小排序後平均取 8 張（含最小、最大框，涵蓋 6 倍上限與碰邊內推）
  const ids = await p.evaluate(() => { const z = ED.items.filter((x) => x.mat && x.orig.effect === '放大縮小' && x.orig.zoom).sort((a, b) => a.orig.zoom[2] * a.orig.zoom[3] - b.orig.zoom[2] * b.orig.zoom[3]); return [...new Set(Array.from({ length: 8 }, (_, k) => (z[Math.round(k * (z.length - 1) / 7)] || {}).uid).filter(Boolean))]; });
  ok('有放大縮小的素材卡可比對', ids.length > 0, ids);
  for (const id of ids) {
    await open(id);
    let i = await info();
    ok(`${id}：有放大起點框`, !!i.box, i);
    if (!i.box) continue;
    ok(`${id}：只有「縮小 1」一個外框、沒有開場`, i.st.length === 1 && i.st[0].label === '縮小 1' && i.st[0].n === 1 && i.st[0].shown, i.st);
    const sim = await proj(i.st[0].src, i.r, 2);
    console.log(id, '黃框', JSON.stringify(i.box), '外框', JSON.stringify(i.st[0].b), '投影', JSON.stringify(sim.out[0].b), 's0', sim.s0.toFixed(3), 's1', sim.out[0].s.toFixed(3));
    ok(`${id}：縮小 1 範圍和投影端 Q.figView＋Q.figZoomAt 一致（誤差 1% 內）`, near(i.st[0].b, sim.out[0].b, 1), { mine: i.st[0].b, sim: sim.out[0].b });
    ok(`${id}：外框比例＝原圖比例（寬高%相等）`, Math.abs(i.st[0].b[2] - i.st[0].b[3]) < 0.02, i.st[0].b);
    // 起點框中心置中（沒碰邊時）：外框中心＝起點框中心
    const sb = i.st[0].src, c = [sb[0] + sb[2] / 2, sb[1] + sb[3] / 2], e = i.st[0].b, ec = [e[0] + e[2] / 2, e[1] + e[3] / 2];
    const touch = e[0] <= 0.05 || e[1] <= 0.05 || e[0] + e[2] >= 99.95 || e[1] + e[3] >= 99.95;
    ok(`${id}：外框中心＝起點框中心（碰圖邊時例外）`, touch || near(c, ec, 0.6), { c, ec });
    await p.screenshot({ path: path.join(OUT, `${id.replace(/:/g, '_')}_放大步驟.png`) });
  }
  // 指定 hints＝2（題目自己寫）時有縮小 1、縮小 2
  const two = await p.evaluate(() => { const cv = document.querySelector('#cv'); const im = cv.querySelector('img'); ED.zoom.drawSteps(cv, [30, 30, 30, 30], im.naturalWidth / im.naturalHeight, ED.zoom.revealOf({ hints: 2 })); return [...cv.querySelectorAll('.zstep')].map((d) => d.textContent); });
  ok('題目寫 hints 2 時畫縮小 1、縮小 2', two.join('|') === '縮小 1|縮小 2', two);
  ok('revealOf：沒寫 hints＝2、寫 0＝1', await p.evaluate(() => ED.zoom.revealOf({}) === 2 && ED.zoom.revealOf({ hints: 0 }) === 1 && ED.zoom.revealOf({ hints: 3 }) === 4));
  ok('console 無錯誤', errs.length === 0, errs);
  await b.close(); console.log(bad ? `失敗 ${bad} 項` : '全部通過'); process.exit(bad ? 1 : 0);
})();
