// 開始頁、選題組頁的常用功能按鈕（全螢幕、手機連線、設定、音效開關）一律看得到、用滑鼠點得開（老大 2026-12-31：沒連手機時選題組頁開不了設定）。
// 用法：PORT=8803 node tests/舞台師/常用功能按鈕.js（OUT=資料夾 存截圖）
require('./選關.js');
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const PORT = process.env.PORT || 8800, OUT = process.env.OUT || '';
let pass = 0, fail = 0;
const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log('✗', m, x === undefined ? '' : JSON.stringify(x)); } };
(async () => {
  const b = await chromium.launch(); const c = await b.newContext({ viewport: { width: 1920, height: 1080 } }); const p = await c.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
  const shot = async (n) => { if (OUT) { fs.mkdirSync(OUT, { recursive: true }); await p.screenshot({ path: path.join(OUT, n + '.png') }); } };
  const ov = () => p.evaluate(() => !document.querySelector('#overlay').hidden && /設定/.test(document.querySelector('#overlay').innerText));
  const vis = (sel) => p.$$eval(sel, (e) => e.filter((x) => { const r = x.getBoundingClientRect(), s = getComputedStyle(x); return r.width > 0 && s.visibility !== 'hidden' && s.display !== 'none'; }).map((x) => x.dataset.pk));
  await p.goto(`http://localhost:${PORT}/index.html`);
  await p.waitForFunction(() => document.querySelector('#stage').dataset.screen === 'title', null, { timeout: 20000 }); await p.waitForTimeout(800);
  ok(JSON.stringify(await vis('.title-tools .pick-key')) === '["all","full","phone","set","mute"]', '開始頁看得到 5 個常用按鈕', await vis('.title-tools .pick-key'));
  await shot('01_開始頁');
  await p.click('.title-tools [data-pk="set"]'); await p.waitForTimeout(500);
  ok(await ov(), '開始頁點「設定」打開設定頁'); await shot('02_開始頁點設定');
  await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  ok(await p.evaluate(() => document.querySelector('#stage').dataset.screen) === 'title', '關掉設定還在開始頁');
  await p.click('[data-act="start"]'); await p.waitForTimeout(800);
  const td = await p.$('[data-act="teamsdone"]'); if (td) { await td.click(); await p.waitForTimeout(800); }
  ok(await p.evaluate(() => document.querySelector('#stage').dataset.screen) === 'pick', '進到選題組頁');
  ok(JSON.stringify(await vis('.pick-key')) === '["all","full","phone","set","mute"]', '選題組頁只看得到 5 個常用按鈕（其他快速鍵按 H 才顯示）', await vis('.pick-key'));
  await shot('03_選題組頁');
  await p.click('[data-pk="set"]'); await p.waitForTimeout(500);
  ok(await ov(), '選題組頁點「設定」打開設定頁'); await shot('04_選題組頁點設定');
  await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  await p.keyboard.press('h'); await p.waitForTimeout(400);
  ok((await vis('.pick-key')).length > 5, '按 H 後其他快速鍵也顯示', await vis('.pick-key'));
  await p.keyboard.press('h'); await p.waitForTimeout(300);
  // 所有功能視窗（老大 2026-12-31「加一個按鈕，跳出分頁所有功能一起看」）
  await p.click('[data-pk="all"]'); await p.waitForTimeout(400);
  const items = await p.$$eval('.tools-item', (e) => e.map((x) => x.innerText.replace(/\s+/g, ' ')));
  ok(items.length >= 6, '所有功能視窗列出功能', items); await shot('05_選題組頁所有功能');
  await p.click('.tools-item[data-tool="o"]'); await p.waitForTimeout(500);
  ok(await ov(), '所有功能裡點「設定」打開設定頁');
  await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  ok(!errs.length, '頁面錯誤', errs);
  await b.close(); console.log(`${pass}／${pass + fail} 通過`); process.exit(fail ? 1 : 0);
})();
