// 量「答案」小標、綠色外框、答案字級、備註字級、題目字級，以及 E 版型圖片框高度（改前、改後比對用）
// 用法：先 python3 -m http.server 8765，再
//   NODE_PATH=/opt/node-tools/node_modules node tests/舞台師/規格量測.js            量版型展示頁（templates.html）的 A、D、E、G、H（一般規格）
//   NODE_PATH=/opt/node-tools/node_modules node tests/舞台師/規格量測.js demo       量示範關預覽（新規格）每一題
//   NODE_PATH=/opt/node-tools/node_modules node tests/舞台師/規格量測.js demo-old   同一批題目、關掉新規格（比對用）
const { chromium } = require('playwright');
require('./選關');   // 團存檔：開頁自動選測試存檔
const BASE = 'http://localhost:8765/';
const demo = /^demo/.test(process.argv[2] || '');
const old = process.argv[2] === 'demo-old';   // demo-old：把示範關的 spec2 關掉（還是同一批題目），用來比對新舊規格的圖片框高度

const probe = () => {
  const cs = (el) => (el ? getComputedStyle(el) : null);
  const px = (v) => (v ? Math.round(parseFloat(v) * 10) / 10 : null);
  const pick = (el) => {
    if (!el) return null;
    const c = cs(el), r = el.getBoundingClientRect();
    return { 字級: px(c.fontSize), 顏色: c.color, 字距: c.letterSpacing, 粗細: c.fontWeight, 寬: Math.round(r.width), 高: Math.round(r.height) };
  };
  const box = (el) => {
    if (!el) return null;
    const c = cs(el);
    return { 外框: `${c.borderTopWidth} ${c.borderTopColor}`, 發光: c.boxShadow, 圓角: c.borderTopLeftRadius, 底色: c.backgroundColor };
  };
  const out = {};
  const qt = document.querySelector('#qbody .q-text'); out.題目字 = pick(qt);
  const fr = document.querySelector('.e-frame, .h-frame, .f-frame'); if (fr) { const r = fr.getBoundingClientRect(); out.圖片框 = { 寬: Math.round(r.width), 高: Math.round(r.height) }; }
  const bn = document.querySelector('.e-banner:not(.in-box)');
  if (bn) out.橫幅 = { 框: box(bn), 小標: pick(bn.querySelector('small')), 答案: pick(bn.querySelector('b')), 備註: pick(bn.querySelector('span')) };
  const ac = document.querySelector('.ans-card');
  if (ac) { const back = ac.closest('.flip-back, .g-ans') || ac; out.答案卡 = { 框: box(back), 小標: pick(ac.querySelector('small')), 答案: pick(ac.querySelector('b')), 備註: pick(ac.querySelector('span')) }; }
  const hq = document.querySelector('.h-q b'); if (hq) out.H疊字 = pick(hq);
  const eq = document.querySelector('.e-qbox b'); if (eq) out.E文字區 = pick(eq);
  return out;
};

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  if (old) await page.route('**/samples/demo/demo.js', async (r) => { const resp = await r.fetch(); r.fulfill({ response: resp, body: (await resp.text()).replace('spec2: true', 'spec2: false') }); });
  const errs = []; page.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) errs.push(m.text()); }); page.on('pageerror', (e) => errs.push(String(e)));
  const res = [];
  const revealed = () => page.evaluate(() => document.getElementById('stage').classList.contains('is-revealed'));
  if (!demo) {
    await page.goto(BASE + 'templates.html'); await page.waitForTimeout(600);
    for (const [tpl, nth] of [['A', 0], ['D', 0], ['E', 0], ['E', 1], ['E', 2], ['G', 0], ['H', 0]]) {
      await page.goto(BASE + 'templates.html'); await page.waitForTimeout(500);
      await page.click(`[data-gal="${tpl}"]`); await page.waitForTimeout(900);
      for (let i = 0; i < nth; i++) { for (let k = 0; k < 8 && !(await revealed()); k++) { await page.keyboard.press('ArrowRight'); await page.waitForTimeout(500); } await page.keyboard.press('ArrowRight'); await page.waitForTimeout(900); }
      const q = await page.evaluate(probe);
      for (let k = 0; k < 8 && !(await revealed()); k++) { await page.keyboard.press('ArrowRight'); await page.waitForTimeout(500); }
      await page.waitForTimeout(2500);
      const a = await page.evaluate(probe);
      res.push({ 版型: tpl + (nth ? '#' + (nth + 1) : ''), 題目: q, 公布: a });
    }
  } else {
    await page.goto(BASE + 'index.html?preview=round:DEMO'); await page.waitForTimeout(1500);
    await page.keyboard.press('ArrowRight'); await page.waitForTimeout(500);
    for (let n = 0; n < 40; n++) {
      const scr = await page.evaluate(() => document.getElementById('stage').dataset.screen);
      if (scr === 'q') {
        const id = await page.evaluate(() => document.querySelector('.q-no').textContent);
        await page.waitForTimeout(1200);
        const q = await page.evaluate(probe);
        for (let k = 0; k < 8 && !(await revealed()); k++) { await page.keyboard.press('ArrowRight'); await page.waitForTimeout(600); }
        await page.waitForTimeout(2500);
        res.push({ 題: id, 題目: q, 公布: await page.evaluate(probe) });
      }
      if (scr === 'result') break;
      await page.keyboard.press('ArrowRight'); await page.waitForTimeout(900);
    }
  }
  console.log(JSON.stringify(res, null, 1));
  console.log('console 錯誤：', JSON.stringify(errs));
  await browser.close();
})();
