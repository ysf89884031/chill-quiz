// 示範關新規格調整（2026-12-17）：整關跑完、每頁截圖，並檢查左上角、上一頁、設定鈕、主題曲跨題行為。
// 用法：python3 -m http.server 8765 &；NODE_PATH=/opt/node-tools/node_modules node tests/舞台師/示範關調整.js
// 輸出：inbox/產出/2026-12-17_浮誇舞台師_示範關調整/（截圖、結果.json）
const { chromium } = require('playwright');
require('./選關');   // 團存檔：開頁自動選測試存檔
const fs = require('fs'), path = require('path');
const OUT = path.join(__dirname, '..', '..', 'inbox', '產出', '2026-12-17_浮誇舞台師_示範關調整');
const SHOT = path.join(OUT, '截圖'); fs.mkdirSync(SHOT, { recursive: true });
const URL = 'http://localhost:8765/index.html?preview=round:DEMO';
(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const errors = [], R = { 頁面: [], 檢查: {} };
  page.on('console', (m) => { if (m.type() === 'error' && !/\/api\/info|404 \(File not found\)|favicon/.test(m.text() + m.location().url)) errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  const wait = (ms) => page.waitForTimeout(ms);
  const shot = (n) => page.screenshot({ path: path.join(SHOT, n + '.png') });
  const info = () => page.evaluate(() => {
    const s = document.getElementById('stage'), vis = (el) => !!el && !el.hidden && getComputedStyle(el).display !== 'none';
    const head = [...document.querySelectorAll('.q-head > *')].filter((e) => !e.classList.contains('grow') && !e.classList.contains('timer')).map((e) => e.className.split(' ')[0] + ':' + e.textContent.trim().replace(/\s+/g, ' ').slice(0, 20));
    return { screen: s.dataset.screen, revealed: s.classList.contains('is-revealed'), head,
      exit: vis(document.querySelector('.exit-btn')) ? document.querySelector('.exit-btn').textContent.trim() : null,
      setBtn: vis(document.querySelector('.set-btn')), tpl: (document.querySelector('#qbody > [data-tpl]') || {}).dataset ? document.querySelector('#qbody > [data-tpl]').dataset.tpl : '', ctl: (document.querySelector('.ctl-mode') || {}).textContent, introMode: !!document.querySelector('.intro-mode'), howline: !!document.querySelector('.q-howline'), brand: !!document.querySelector('.br') };
  });
  const bgm = () => page.evaluate(() => { const a = window.__bgm && window.__bgm(); return a; });
  // 抓 Audio 物件：包 Audio 建構子，記下背景音樂那個
  await page.addInitScript(() => { const O = window.Audio; window.__auds = []; window.Audio = function (src) { const a = new O(src); window.__auds.push(a); return a; }; window.Audio.prototype = O.prototype; window.__bgm = () => { const a = window.__auds.filter((x) => x.loop).pop(); return a ? { n: window.__auds.length, paused: a.paused, vol: +a.volume.toFixed(3), t: +a.currentTime.toFixed(2) } : null; }; });
  await page.goto(URL); await wait(1500);
  let n = 0;
  const snap = async (label) => {
    n++; const i = await info(); const name = String(n).padStart(2, '0') + '_' + label; await shot(name); i.name = name; i.bgm = await bgm(); R.頁面.push(i); return i;
  };
  await snap('開場卡');
  let guard = 0;
  // 逐頁：按 → 直到結算；題目頁每題拍題目與公布
  await page.keyboard.press('ArrowRight'); await wait(900);
  while (guard++ < 60) {
    let i = await info();
    if (i.screen === 'q') {
      const qn = R.頁面.filter((x) => /題目$/.test(x.name)).length + 1;
      await wait(800); await snap(`第${qn}題_題目`);
      await page.keyboard.press('ArrowRight'); await wait(1200);
      // 可能有多步，按到 revealed
      for (let k = 0; k < 8; k++) { i = await info(); if (i.revealed || i.screen !== 'q') break; await page.keyboard.press('ArrowRight'); await wait(1200); }
      i = await info();
      if (i.screen === 'q') { await wait(2500); await snap(`第${qn}題_公布`); await page.keyboard.press('ArrowRight'); await wait(1000); }
    } else if (i.screen === 'setend') { await snap('小結'); await page.keyboard.press('ArrowRight'); await wait(900); }
    else if (i.screen === 'result') { await wait(1500); await snap('結算'); break; }
    else { await snap(i.screen); await page.keyboard.press('ArrowRight'); await wait(900); }
  }
  R.檢查.錯誤 = errors;
  fs.writeFileSync(path.join(OUT, '整關結果.json'), JSON.stringify(R, null, 1));
  console.log(JSON.stringify(R.頁面.map((x) => [x.name, x.screen, x.head.join('|'), x.exit, x.setBtn, x.ctl, JSON.stringify(x.bgm)]), null, 0).replace(/\],\[/g, '],\n['));
  console.log('errors', errors);
  await browser.close();
})();
