// 編輯頁配色逐頁截圖（B 淺灰藍）：用法
//   python3 -m http.server 8765 &   然後   NODE_PATH=$(npm root -g) node tests/編輯頁/配色截圖.js
// 截圖存到 inbox/產出/2026-12-15_編輯頁狂人_B淺灰藍配色/截圖/（可用環境變數 OUT 改）；只動瀏覽器記憶體，不改題庫。
// console 有錯誤時結束碼為 1。
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const BASE = process.env.BASE || 'http://localhost:8765/';
const OUT = process.env.OUT || path.join(__dirname, '..', '..', 'inbox', '產出', '2026-12-15_編輯頁狂人_B淺灰藍配色', '截圖');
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
  const open = async (qs) => { await p.goto(BASE + 'editor.html' + (qs === undefined ? '?img=2' : qs)); await wait(); await sleep(1200); };
  const tab = async (t) => { // 點分頁並確認真的亮起來（開頁時會有晚到的重畫，點一次可能被蓋掉，最多重試 4 次）
    for (let i = 0; i < 4; i++) {
      await p.click(`#tabs [data-tab=${t}]`); await sleep(700);
      const on = await p.$eval('#tabs button.on', (b) => b.dataset.tab).catch(() => '');
      if (on === t) { await sleep(400); return; }
    }
    console.log('警告：分頁 ' + t + ' 沒有亮起來');
  };
  // 直接開啟該分頁的第一題（清單第一列可能是別的分頁的題目，點了會把分頁切走）
  const pickTab = async (t) => { const uid = await p.evaluate((k) => { const x = ED.items.find((i) => i.tab === k && i.src === 'bank') || ED.items.find((i) => i.tab === k); return x ? x.uid : null; }, t); if (uid) { await p.evaluate((u) => ED.open(u), uid); await sleep(900); } return !!uid; };
  const pickItem = async (sel) => { const h = await p.$(sel); if (h) { await h.scrollIntoViewIfNeeded(); await h.click(); await sleep(900); return true; } return false; };
  const expandAll = () => p.evaluate(() => { for (let n = 0; n < 60; n++) { const h = [...document.querySelectorAll('#list .sec-h, #live-list .sec-h')].find((x) => { const a = x.querySelector('.ar'); return a && a.textContent === '▸'; }); if (!h) break; h.click(); } });
  const clickText = async (sel, txt) => { const hs = await p.$$(sel); for (const h of hs) { if ((await h.textContent()).includes(txt)) { await h.click(); await sleep(600); return true; } } return false; };

  await open();
  await p.evaluate(() => localStorage.clear()); await open();

  /* 題目（文字）分頁 */
  await tab('text'); await expandAll(); await sleep(400);
  await pickItem('#list .item'); await shot('01_題目分頁');
  /* 圖片分頁：左欄摺疊／展開、右欄核准區、各提示條 */
  await tab('image');
  await shot('02_圖片分頁_左欄摺疊');
  await expandAll(); await sleep(400);
  await shot('03_圖片分頁_左欄全展開');
  await open(); await p.click('#i2f button[data-i2f="pend"]'); await sleep(700); await shot('04_圖片分頁_待確認篩選');
  await open(); await p.click('#i2fu button[data-i2u="multi"]'); await sleep(700); await expandAll(); await sleep(300);
  await shot('05_圖片分頁_多處使用篩選');
  await open(); await expandAll(); await sleep(300);
  // 06：點多處使用的素材卡，直到右欄真的出現 .i2warn「多處使用」警告框才截圖
  const multiN = (await p.$$('#list .item:has(em.i2t.multi)')).length;
  let warnOk = false;
  for (let i = 0; i < multiN && !warnOk; i++) {
    const multi = (await p.$$('#list .item:has(em.i2t.multi)'))[i];
    if (!multi) break;
    await multi.scrollIntoViewIfNeeded(); await multi.click(); await sleep(1000);
    warnOk = await p.$eval('.i2warn', (e) => /多處使用/.test(e.textContent)).catch(() => false);
  }
  console.log(warnOk ? '06 右欄多處使用警告框：有' : '06 右欄多處使用警告框：沒有（找不到多處使用的素材卡）');
  await shot('06_圖片分頁_右欄核准區_多處使用警告');
  await p.evaluate(() => { const b = document.querySelector('[data-ap]'); if (b && !b.disabled) b.click(); }); await sleep(700);
  await shot('08_圖片分頁_核准後');
  await open(); await expandAll(); await sleep(300);
  await pickItem('#list .item.i2row.paused'); await shot('09_圖片分頁_待確認與核准');
  await open('?img=1'); await tab('image'); await p.click('#i2f button[data-i2f="all"]').catch(() => {}); await sleep(500); await expandAll(); await sleep(300);
  // 逐題點選，直到中央圖上的範圍框有 2 種以上顏色（或試完全部）
  const uids10 = await p.evaluate(() => [...document.querySelectorAll('#list .item[data-uid]')].map((e) => e.dataset.uid));
  for (const uid of uids10) {
    await p.evaluate((u) => { try { ED.open(u); } catch (e) { /* 略過 */ } }, uid);
    await sleep(1000);
    const cols = await p.$$eval('#cv .box', (bs) => new Set(bs.map((b) => getComputedStyle(b).getPropertyValue('--c').trim())).size).catch(() => 0);
    if (cols >= 2) break;
  }
  await shot('10_圖片分頁_舊版畫面');
  /* 16：範圍框六色。逐張素材卡、逐個特效分頁看圖上的框，每出現一種新框色就截一張（16a、16b…） */
  // 逐張素材卡、逐個特效分頁看圖上的框；先掃舊畫面（人物、主體、蓋住等框），再掃新畫面（放大起點黃框）；每出現一種新框色就截一張（16a、16b…）
  const seen = new Map(); // 框色（計算後的 --c）→ 框名
  let nShot = 0;
  const collect = () => p.evaluate(() => [...document.querySelectorAll('#cv .box')].map((b) => ({ c: getComputedStyle(b).getPropertyValue('--c').trim(), label: ((b.querySelector('b') || {}).textContent || '').trim() })));
  const check = async () => {
    const boxes = await collect();
    const fresh = boxes.filter((b) => b.c && !seen.has(b.c));
    if (!fresh.length) return;
    for (const b of fresh) seen.set(b.c, b.label || '未命名');
    nShot++;
    await shot(`16${String.fromCharCode(96 + nShot)}_圖片分頁_範圍框六色_${(fresh[0].label || '框').replace(/[\\/:*?"<>|\s]/g, '')}`);
  };
  const sweep = async (qs) => {
    await open(qs); await tab('image'); await p.click('#i2f button[data-i2f="all"]').catch(() => {}); await sleep(500); // 先清掉前面的待確認／多處使用篩選
    await expandAll(); await sleep(300);
    const uids = await p.evaluate(() => [...document.querySelectorAll('#list .item[data-uid]')].map((e) => e.dataset.uid));
    for (const uid of uids) {
      if (seen.size >= 7) return;
      await expandAll(); // 點了素材卡後分組可能收起，每次點之前重新展開
      const ok = await p.evaluate((u) => { try { ED.open(u); return true; } catch (e) { return false; } }, uid); // 直接開啟題目（清單收起或捲動時點不到也能開）
      if (!ok) continue;
      await sleep(1000);
      await check();
      const nTabs = await p.$$eval('#fxtabs [data-tab]:not(.off)', (bs) => bs.length).catch(() => 0);
      for (let j = 0; j < nTabs; j++) {
        await p.evaluate((k) => document.querySelectorAll('#fxtabs [data-tab]:not(.off)')[k].click(), j); await sleep(800);
        await check();
      }
      if (await p.$('#ansmode')) {
        await p.click('#ansmode'); await sleep(900); await check();
        await p.click('#ansmode').catch(() => {}); await sleep(400);
      }
    }
  };
  await sweep('?img=1');
  await sweep('');
  console.log('範圍框顏色（框色 → 框名）：' + JSON.stringify([...seen.entries()]));

  /* 聲音、影片、系列關卡 */
  await open();
  await tab('audio'); await expandAll(); await pickTab('audio'); await shot('11_聲音分頁');
  await tab('video'); await expandAll(); await pickTab('video'); await sleep(1500);
  await p.evaluate(() => { const t = document.getElementById('tl'); if (t) t.scrollIntoView({ block: 'center' }); }); await sleep(800); await shot('12_影片分頁');
  await tab('series'); await expandAll(); await pickItem('#list .item'); await shot('13_系列關卡分頁');
  /* 整關試播＋意見框 */
  await p.click('#mtabs [data-view=live]'); await sleep(800);
  await p.click('#lv-mode [data-lmode=group]').catch(() => {}); await sleep(900);
  await shot('14_整關試播_清單');
  await expandAll(); await sleep(300);
  await p.click('#live-list [data-lr=logo1]').catch(() => {});
  await p.waitForFunction(() => document.getElementById('lv-st') && /過場卡/.test(document.getElementById('lv-st').textContent), null, { timeout: 30000 }).catch(() => {});
  await sleep(2500);
  const ta = await p.$$('#live-side textarea[data-op]');
  if (ta[0]) await ta[0].fill('這題改成遮罩比較好');
  if (ta[1]) await ta[1].fill('標誌太小');
  await sleep(400);
  await shot('15_整關試播_意見框已填');
  console.log(errs.length ? 'console 錯誤：' + JSON.stringify(errs) : 'console 沒有錯誤');
  await browser.close();
  process.exit(errs.length ? 1 : 0);
})();
