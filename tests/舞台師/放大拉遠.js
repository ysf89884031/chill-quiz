// 放大拉遠（effect: zoom）新預設實測：3 個畫面（起點、往外拉遠一半、原圖沒有答案）再揭曉；每步以起點框中心等比例縮放，碰邊內推、不出圖。
// 用法：python3 -m http.server 8765 &；NODE_PATH=/opt/node-tools/node_modules node tests/舞台師/放大拉遠.js
// 環境變數 PT_SHOT_PREFIX：截圖檔名前綴（對照舊版用，例如「舊版_」）；PT_BASE：網址（預設 http://localhost:8765/）；PT_ONLY_SHOT=1 只拍圖不驗證
const { chromium } = require('playwright');
require('./選關');   // 團存檔：開頁自動選測試存檔
const fs = require('fs'), path = require('path');
const BASE = process.env.PT_BASE || 'http://localhost:8765/';
const PFX = process.env.PT_SHOT_PREFIX || '';
const SHOT = path.join(__dirname, '..', '..', 'inbox', '產出', '2026-12-18_浮誇舞台師_放大拉遠改版', '截圖');
fs.mkdirSync(SHOT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) pass++; else fail++; console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? '  ' + JSON.stringify(extra) : '')); };
const errors = [];
const SHOTS = { 'pic-015-person1': 1, 'pic-003-person1': 1 };   // 要拍截圖的題目

// 獨立的期望值算法（不呼叫 Q.*）：回傳第 n 步看到的原圖範圍（%）[左, 上, 寬, 高]
function expectRange(box, r, hints, n) {
  const FW = 1000, FH = 1000 / r, [bx, by, bw, bh] = box;
  const pw = Math.max(1, bw / 100 * FW), ph = Math.max(1, bh / 100 * FH);
  const s0 = Math.max(1, Math.min(6, Math.min(FW / pw, FH / ph)));
  const s = s0 + (1 - s0) * n / (hints + 1);
  const cx = bx / 100 * FW + pw / 2, cy = by / 100 * FH + ph / 2;
  const ax = (F, c) => Math.min(0, Math.max(F - s * F, F / 2 - s * c));
  return { s, s0, range: [-ax(FW, cx) / s / FW * 100, -ax(FH, cy) / s / FH * 100, 100 / s, 100 / s] };
}

(async () => {
  const browser = await chromium.launch();
  const open = async (id, q) => {
    const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
    const p = await ctx.newPage();
    p.on('console', (m) => { if (m.type() === 'error' && !/api\/info|favicon/.test(m.text() + m.location().url)) errors.push(`[${id}] ${m.text()}`); });
    p.on('pageerror', (e) => errors.push(`[${id}] pageerror ${e.message}`));
    await p.goto(BASE + `index.html?preview=${id}${q || ''}`);
    await sleep(2600);
    return { ctx, p };
  };
  const cam = (p) => p.evaluate(() => {
    const c = document.querySelector('.fig-cam'), vp = c.parentElement, m = new DOMMatrix(getComputedStyle(c).transform);
    const W = vp.offsetWidth, H = vp.offsetHeight, s = m.a;
    return { s, range: [-m.e / s / W * 100, -m.f / s / H * 100, 100 / s, 100 / s * (W / H) * (H / W)], W, H, r: W / H };
  });
  const revealed = (p) => p.evaluate(() => document.getElementById('stage').classList.contains('is-revealed'));

  // 1. 挑題：從題庫找放大拉遠題（含靠邊、框不是原圖比例、框是原圖比例）
  const boot = await open('pic-001-person1', '&effect=zoom');
  const list = await boot.p.evaluate(() => {
    const Q = window.QUIZ, seen = new Set(), out = [];
    Object.keys(Q.bank).forEach((k) => Q.bank[k].forEach((q) => {
      if (seen.has(q.id) || q.type !== 'open' || !(q.effects || []).includes('zoom') || q.status === 'off') return; seen.add(q.id);
      const box = (q.fxBox && q.fxBox.zoom) || q.focusBox; if (box) out.push({ id: q.id, box, hints: q.hints, effects: q.effects });
    }));
    return out;
  });
  await boot.ctx.close();
  ok('題庫有放大拉遠題', list.length > 10, list.length);
  ok('題庫沒有題目自己寫 hints', list.every((x) => x.hints == null));
  const edge = list.find((x) => x.box[0] + x.box[2] > 88 || x.box[0] < 12 || x.box[1] + x.box[3] > 88 || x.box[1] < 8);
  const square = list.find((x) => Math.abs(x.box[2] - x.box[3]) <= 1);
  const picks = [...new Set([edge, square, list.find((x) => x.id === 'pic-001-person1'), list.find((x) => x.id === 'pic-003-person1'), list.find((x) => x.id === 'pic-015-person1')].filter(Boolean))];
  console.log('測試題：', picks.map((x) => x.id + JSON.stringify(x.box)).join('  '));

  for (const it of picks) {
    const { ctx, p } = await open(it.id, '&effect=zoom');
    const r = await p.evaluate(() => { const i = document.querySelector('.fig-img'); return i.naturalWidth / i.naturalHeight; });
    const got = [];
    got.push(await cam(p)); if (SHOTS[it.id]) await p.screenshot({ path: path.join(SHOT, `${PFX}${it.id}_步0.png`) });
    let presses = 0;
    while (!(await revealed(p)) && presses < 6) {
      await p.keyboard.press('ArrowRight'); await sleep(1700); presses++;
      got.push(await cam(p)); if (SHOTS[it.id]) await p.screenshot({ path: path.join(SHOT, `${PFX}${it.id}_步${presses}.png`) });
    }
    ok(`${it.id} 按 ArrowRight ${presses} 次到揭曉（起點→拉遠一半→原圖→解答＝3 次）`, presses === 3, presses);
    const e = [0, 1].map((n) => expectRange(it.box, r, 1, n));
    const near = (a, b, t) => a.every((v, i) => Math.abs(v - b[i]) <= t);
    ok(`${it.id} 第 0 步範圍＝起點框放大`, near(got[0].range, e[0].range, 0.2), { got: got[0].range.map((v) => +v.toFixed(2)), exp: e[0].range.map((v) => +v.toFixed(2)) });
    ok(`${it.id} 第 1 步倍率＝s0＋(1−s0)/2`, Math.abs(got[1].s - e[1].s) < 0.01, { got: +got[1].s.toFixed(3), exp: +e[1].s.toFixed(3), s0: +e[0].s.toFixed(3) });
    ok(`${it.id} 第 1 步範圍＝期望（含碰邊內推）`, near(got[1].range, e[1].range, 0.2), { got: got[1].range.map((v) => +v.toFixed(2)), exp: e[1].range.map((v) => +v.toFixed(2)) });
    // 中心＝起點框中心（沒碰邊時誤差 1px：畫框 1000 寬時約 0.1%，這裡放寬到實際畫框的 1px）
    const [bx, by, bw, bh] = it.box, cx = bx + bw / 2, cy = by + bh / 2, g = got[1];
    const rg = g.range, ccx = rg[0] + rg[2] / 2, ccy = rg[1] + rg[3] / 2, touch = rg[0] < 0.3 || rg[1] < 0.3 || rg[0] + rg[2] > 99.7 || rg[1] + rg[3] > 99.7;
    if (!touch) ok(`${it.id} 第 1 步沒碰邊：中心＝起點框中心（1px 內）`, Math.abs(ccx - cx) / 100 * g.W <= 1 && Math.abs(ccy - cy) / 100 * g.H <= 1, { ccx, cx, ccy, cy });
    else console.log(`NOTE ${it.id} 第 1 步碰邊，中心內推：(${ccx.toFixed(1)}, ${ccy.toFixed(1)}) 起點框中心 (${cx}, ${cy})`);
    for (const k of [0, 1]) { const rr = got[k].range; ok(`${it.id} 第 ${k} 步範圍不出圖`, rr[0] >= -0.05 && rr[1] >= -0.05 && rr[0] + rr[2] <= 100.05 && rr[1] + rr[3] <= 100.05, rr.map((v) => +v.toFixed(2))); }
    for (const k of [2, 3]) ok(`${it.id} 第 ${k} 步（${k === 2 ? '原圖' : '解答'}）＝全圖`, got[k] && Math.abs(got[k].s - 1) < 0.01 && Math.abs(got[k].range[0]) < 0.1 && Math.abs(got[k].range[1]) < 0.1);
    ok(`${it.id} 第 0 步比第 1 步放得更大`, got[0].s > got[1].s + 0.01);
    await ctx.close();
  }

  // 2. 題目自己寫 hints：用編輯頁草稿覆寫 hints=3 → 第 n 步 s＝s0＋(1−s0)×n/4
  {
    const id = 'pic-001-person1', it = list.find((x) => x.id === id);
    const { ctx, p } = await open(id, '&effect=zoom');
    // 題庫沒有自己寫 hints 的題：直接把這題的 hints 改成 3（頁面內物件），再用方向鍵走完
    await p.evaluate((id) => { Object.keys(window.QUIZ.bank).forEach((k) => window.QUIZ.bank[k].forEach((q) => { if (q.id === id) q.hints = 3; })); }, id);
    await p.keyboard.press('ArrowRight'); await sleep(300); await p.keyboard.press('ArrowLeft'); await sleep(1700);
    const r = await p.evaluate(() => { const i = document.querySelector('.fig-img'); return i.naturalWidth / i.naturalHeight; });
    const got = [await cam(p)]; let n = 0;
    while (!(await revealed(p)) && n < 8) { await p.keyboard.press('ArrowRight'); await sleep(1700); n++; got.push(await cam(p)); }
    ok('自己寫 hints=3：按 5 次揭曉（4 個提示畫面＋原圖再揭曉）', n === 5, n);
    if (n === 5) for (let k = 0; k < 4; k++) { const e = expectRange(it.box, r, 3, k); ok(`hints=3 第 ${k} 步倍率＝s0＋(1−s0)×${k}/4`, Math.abs(got[k].s - e.s) < 0.01, { got: +got[k].s.toFixed(3), exp: +e.s.toFixed(3) }); }
    await ctx.close();
  }

  // 3. 馬賽克題：起點→清楚一點→原圖→解答＝按 3 次
  {
    const mid = (list.find((x) => x.id === 'pic-058-person1') || picks[0]).id;   // 那張素材被撤下時換一題人物題
    const q = await (async () => { const { ctx, p } = await open(mid, '&effect=mosaic'); const o = { p, ctx }; return o; })();
    let n = 0; while (!(await revealed(q.p)) && n < 8) { await q.p.keyboard.press('ArrowRight'); await sleep(900); n++; }
    ok('馬賽克題（' + mid + '）按 3 次揭曉', n === 3, n);
    await q.ctx.close();
  }
  ok('console 沒有錯誤', errors.length === 0, errors);
  console.log(`\n通過 ${pass}　失敗 ${fail}`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
