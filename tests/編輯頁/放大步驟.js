// 放大步驟範圍（2026-12-18）：預設框比例＝原圖比例；三個外框（開場、縮小 1、縮小 2）；拖拉即時更新；
// 並用投影端 js/figure.js 的 Q.figView／Q.figLerp 在瀏覽器裡直接算，比對編輯頁外框（誤差 1% 內）。用法：
//   python3 -m http.server 8765 &   然後   NODE_PATH=$(npm root -g) node tests/編輯頁/放大步驟.js
// 只動瀏覽器記憶體；截圖存 inbox/產出/2026-12-18_編輯頁狂人_放大步驟範圍/。
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.env.BASE || 'http://localhost:8765/';
const OUT = path.join(__dirname, '..', '..', 'inbox', '產出', '2026-12-18_編輯頁狂人_放大步驟範圍');
fs.mkdirSync(OUT, { recursive: true });
const FIG = fs.readFileSync(path.join(__dirname, '..', '..', 'js', 'figure.js'), 'utf8');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0; const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : ' ' + JSON.stringify(x))); if (!c) bad++; };
(async () => {
  const b = await chromium.launch(), p = await (await b.newContext({ viewport: { width: 1600, height: 1000 } })).newPage();
  const errs = [];
  p.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  await p.goto(BASE + 'editor.html'); await p.waitForFunction(() => window.ED && ED.items && ED.items.length > 100 && ED.rounds && ED.rounds.length && ED.zoom, null, { timeout: 60000 }); await sleep(1500);
  await p.click('#tabs [data-tab=image]'); await sleep(800);
  // 投影端算法：把 figure.js 在頁面裡用假的 QUIZ 物件執行，取 Q.figView／Q.figLerp
  await p.evaluate((src) => { const Q = { esc: (s) => s, url: (s) => s }; new Function('window', src.replace('const Q = window.QUIZ;', 'const Q = window.__Q;'))({ __Q: Q, QUIZ: Q }); window.__PQ = Q; }, FIG);
  const open = async (id) => { await p.evaluate((id) => ED.open(ED.items.find((x) => x.id === id).uid), id); await p.waitForSelector('#cv[data-ready="1"] img', { timeout: 10000 }); await sleep(500); };
  const info = () => p.evaluate(() => { const im = document.querySelector('#cv img'); const bx = document.querySelector('#cv .box.zoomb'); const st = [...document.querySelectorAll('#cv .zstep')].map((d) => ({ n: +d.dataset.n, b: JSON.parse(d.dataset.b), src: JSON.parse(d.dataset.src), label: d.textContent })); return { r: im.naturalWidth / im.naturalHeight, nw: im.naturalWidth, nh: im.naturalHeight, box: bx ? [bx.style.left, bx.style.top, bx.style.width, bx.style.height].map(parseFloat) : null, def: bx ? bx.classList.contains('def') : null, st }; });
  // 投影端算：在 1000×(1000/r) 畫框裡，第 n 步 = figLerp(figView(box), 全圖, n/3) 的可見範圍（%）
  const proj = (box, r, reveal) => p.evaluate(({ box, r, reveal }) => { const Q = window.__PQ, FW = 1000, FH = 1000 / r; const fig = { _g: { FW, FH, w: FW, h: FH, ox: 0, oy: 0 } }; const a = Q.figView(fig, box); const out = []; for (let n = 0; n < reveal; n++) { const v = Q.figLerp(a, { tx: 0, ty: 0, s: 1 }, n / reveal); out.push([-v.tx / v.s / FW * 100, -v.ty / v.s / FH * 100, 100 / v.s, 100 / v.s]); } return out; }, { box, r, reveal });
  const near = (a, b, tol) => a.every((v, i) => Math.abs(v - b[i]) <= tol);
  // 找 M-0035 傑諾斯與一張直向（高>寬）或不同比例的卡
  const pick = await p.evaluate(async () => {
    const cards = ED.items.filter((x) => x.tab === 'image' && x.element && x.raw.mid);
    const g = cards.find((x) => x.raw.mid === 'M-0035');
    const ratios = await Promise.all(cards.map((x) => new Promise((res) => { const im = new Image(); im.onload = () => res([x.id, x.raw.mid, im.naturalWidth / im.naturalHeight]); im.onerror = () => res(null); im.src = x.file; })));
    const g0 = ratios.find((r) => r && r[1] === 'M-0035');
    const other = ratios.filter(Boolean).find((r) => Math.abs(r[2] - g0[2]) > 0.3 && ED.items.find((x) => x.id === r[0]).raw.people !== undefined) || ratios.filter(Boolean).find((r) => Math.abs(r[2] - g0[2]) > 0.3);
    return { g: g && g.id, gr: g0[2], other: other && other[0], or: other && other[2] };
  });
  console.log('選卡', pick);
  const hasZoom = async (id) => { await open(id); return p.evaluate(() => !!document.querySelector('#cv .box.zoomb')); };
  for (const [id, tag] of [[pick.g, '傑諾斯M-0035'], [pick.other, '另一比例']]) {
    await open(id);
    // 確保是放大拉遠＋猜人物／猜作品且有框
    let i = await info();
    if (!i.box) { await p.evaluate(() => { const b = [...document.querySelectorAll('[data-show]')].find((x) => x.dataset.show === '放大拉遠' && !x.disabled); if (b) b.click(); }); await sleep(600); i = await info(); }
    ok(`${tag}：有放大起點框`, !!i.box, i);
    if (!i.box) continue;
    // 沒存框的卡：黃色預設框＝投影實際用的框（人物框／主體框），也就是外框的算框；開場外框以它為中心
    if (i.def) {
      ok(`${tag}：沒存框，黃框＝投影實際用的框（data-src）`, near(i.box, i.st[0].src, 1), [i.box, i.st[0].src]);
      const c0 = [i.st[0].b[0] + i.st[0].b[2] / 2, i.st[0].b[1] + i.st[0].b[3] / 2], cb = [i.box[0] + i.box[2] / 2, i.box[1] + i.box[3] / 2];
      ok(`${tag}：開場外框和黃框對齊（中心相同、包住黃框）`, near(c0, cb, 1) && i.st[0].b[0] <= i.box[0] + 1 && i.st[0].b[1] <= i.box[1] + 1 && i.st[0].b[0] + i.st[0].b[2] >= i.box[0] + i.box[2] - 1, [i.st[0].b, i.box]);
    } else console.log(tag, '已有存的框');
    // 「新增」放大起點時的預設框（舊畫面「＋ 新增範圍」用 ED.zoom.ratioBox）：和原圖同比例
    const nb = await p.evaluate((r) => ED.zoom.ratioBox([25, 25, 50, 50], r), i.r);
    ok(`${tag}：新增的放大起點框和原圖同比例（${((nb[2] / nb[3]) * i.r).toFixed(3)} 對 ${i.r.toFixed(3)}）`, Math.abs((nb[2] * i.nw) / (nb[3] * i.nh) - i.r) / i.r < 0.01, nb);
    ok(`${tag}：三個外框（開場、縮小 1、縮小 2）`, i.st.length === 3 && i.st.map((s) => s.label).join('|') === '開場|縮小 1|縮小 2', i.st);
    ok(`${tag}：外框由小到大、後者包含前者`, i.st.every((s, k) => k === 0 || (s.b[2] > i.st[k - 1].b[2] && s.b[0] <= i.st[k - 1].b[0] + 0.05 && s.b[1] <= i.st[k - 1].b[1] + 0.05 && s.b[0] + s.b[2] >= i.st[k - 1].b[0] + i.st[k - 1].b[2] - 0.05 && s.b[1] + s.b[3] >= i.st[k - 1].b[1] + i.st[k - 1].b[3] - 0.05)), i.st.map((s) => s.b));
    // 與投影端算法比對：外框是由 data-src 那個框算的（沒存框時＝投影實際用的原本主體／人物框；有存＝存的框）
    const r = i.r, mine = i.st.map((s) => s.b), sim = await proj(i.st[0].src, r, 3);
    console.log(tag, '外框', JSON.stringify(mine), '用框', JSON.stringify(i.st[0].src));
    ok(`${tag}：第 0／1／2 步範圍和投影端 Q.figView＋figLerp 一致（誤差 1% 內）`, mine.every((m, k) => near(m, sim[k], 1)), { mine, sim });
    await p.screenshot({ path: path.join(OUT, `${tag}_預設.png`) });
    // 拖拉：抓住框的中央往右下移 → 外框跟著變（先點一下選取，再拖）
    const geo = await p.evaluate(() => { const c = document.querySelector('#cv').getBoundingClientRect(), h = document.querySelector('#cv .box.zoomb').getBoundingClientRect(); return { x: h.x + h.width / 2, y: h.y + h.height / 2, cw: c.width }; });
    await p.mouse.move(geo.x, geo.y); await p.mouse.down(); await p.mouse.move(geo.x - geo.cw * 0.05, geo.y + geo.cw * 0.03, { steps: 6 });
    const mid = await info();
    ok(`${tag}：拖拉中外框即時更新`, JSON.stringify(mid.st.map((s) => s.b)) !== JSON.stringify(i.st.map((s) => s.b)), [mid.st, i.st]);
    await p.mouse.up(); await sleep(500);
    const after = await info();
    const sim2 = await proj(after.box.map((v) => Math.round(v)), r, 3);
    ok(`${tag}：拖拉後（框已存）外框和投影端算法一致`, after.st.length === 3 && after.st.every((s, k) => near(s.b, sim2[k], 1)) && !after.def, { after: after.st.map((s) => s.b), sim2, box: after.box });
    await p.screenshot({ path: path.join(OUT, `${tag}_拖拉後.png`) });
    await p.keyboard.press('Delete'); await sleep(300);
  }
  ok('console 無錯誤', errs.length === 0, errs);
  await b.close(); process.exit(bad ? 1 : 0);
})();
