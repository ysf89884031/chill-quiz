// 「全部標記待確認」（老大審查清單，只存這台電腦）實測 2026-12-18
// 用法：python3 -m http.server 8793 後，PORT=8793 NODE_PATH=$(npm root -g) node tests/編輯頁/全部標記待確認.js
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path');
const BASE = `http://localhost:${process.env.PORT || 8765}/`;
const OUT = path.join(__dirname, '..', '..', 'inbox', '產出', '2026-12-18_編輯頁狂人_全部標記待確認');
fs.mkdirSync(OUT, { recursive: true });
let fails = 0, passes = 0;
const ok = (n, c, x) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${x !== undefined ? '  → ' + (typeof x === 'string' ? x : JSON.stringify(x)) : ''}`); c ? passes++ : fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
  const p = await ctx.newPage(); const errs = []; const dialogs = [];
  p.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  let accept = true;
  p.on('dialog', async (d) => { dialogs.push(d.message()); accept ? await d.accept() : await d.dismiss(); });
  const boot = async () => { await p.goto(BASE + 'editor.html'); await p.waitForFunction(() => window.ED && ED.items && ED.items.length > 100 && ED.cur, null, { timeout: 60000 }); await sleep(1000); };
  await boot();
  const exportText = () => p.evaluate(() => { document.querySelector('#copy').click(); const t = document.querySelector('#out').value; document.querySelector('#close').click(); return t; });
  const tab = async (t) => { await p.click(`#tabs [data-tab="${t}"]`); await sleep(900); };
  const tabCf = (t) => p.evaluate((t) => +(((document.querySelector(`#tabs [data-tab="${t}"] em`) || {}).textContent || '').match(/待確認 (\d+)/) || [])[1] || 0, t);
  const shot = (n) => p.screenshot({ path: path.join(OUT, n + '.png') });
  const exp0 = await exportText();
  const stat0 = await p.evaluate(() => document.querySelector('#status') ? document.querySelector('#status').innerText : document.body.innerText.match(/尚未送出[^\n]*/)?.[0] || '');

  // 預設沒按：數字不變（基準）
  const base = { image: await tabCf('image'), audio: await tabCf('audio') };
  console.log('基準待確認數', base);

  // 按鈕出現
  await tab('image'); ok('圖片分頁有按鈕', !!(await p.$('#lbar [data-rcall="image"]')));
  await tab('audio'); ok('聲音分頁有按鈕', !!(await p.$('#lbar [data-rcall="audio"]')));
  await tab('video'); ok('影片分頁沒有按鈕', !(await p.$('#lbar [data-rcall]')));
  await tab('text'); ok('文字分頁沒有按鈕', !(await p.$('#lbar [data-rcall]')));

  // 圖片：全部標記
  await tab('image');
  const nImg = await p.evaluate(() => +document.querySelector('#i2f [data-i2f="all"] small').textContent);
  await p.click('#lbar [data-rcall="image"]'); await sleep(900);
  ok('圖片：沒按過不跳詢問', dialogs.length === 0);
  const imgPend = await p.evaluate(() => +document.querySelector('#i2f [data-i2f="pend"] small').textContent);
  ok('圖片：左欄待確認數＝全部數', imgPend === nImg && nImg >= 80, [imgPend, nImg]);
  ok('圖片：分頁標籤待確認數＝全部數', (await tabCf('image')) === nImg, await tabCf('image'));
  ok('圖片：localStorage 有清單', await p.evaluate(() => (JSON.parse(localStorage.getItem('chill-editor-recheck') || '{}').ids || []).length) === nImg);
  const uid = await p.evaluate(() => ED.cur.uid);
  const uids = await p.evaluate(() => ED.items.filter((x) => x.tab === 'image' && x.src !== 'inbox' && x.element).map((x) => x.uid));
  let bad = [];
  for (const u of uids.filter((_, i) => i % 6 === 0)) { await p.evaluate((u) => ED.open(u), u); await sleep(250); const t = await p.evaluate(() => (document.querySelector('#side .pdrc') || {}).innerText || ''); if (!/全面重審（只存這台電腦）/.test(t) || !(await p.$('#side .pdrc [data-rcoff]'))) bad.push(u); }
  ok('圖片：抽樣每張右欄紅色橫幅（含「取消標記」）', bad.length === 0, bad);
  ok('圖片：橫幅沒有「修改原因」，原本的「標記待確認」按鈕仍在', !(await p.$('#side [data-pd="edit"]')) && !!(await p.$('#side [data-pd="mark"]')));
  await p.evaluate((u) => ED.open(u), uids[0]); await sleep(500); await shot('01_圖片_全部標記後');
  let t = await exportText();
  ok('匯出內容和按之前一樣', t === exp0, [t.length, exp0.length]);

  // 取消一項
  await p.evaluate((u) => ED.open(u), uids[3]); await sleep(500);
  await p.click('#side [data-rcoff]'); await sleep(700);
  ok('取消後右欄橫幅消失', !(await p.$('#side .pdrc')));
  const imgPend2 = await p.evaluate(() => +document.querySelector('#i2f [data-i2f="pend"] small').textContent);
  ok('取消後左欄待確認數減 1', imgPend2 === nImg - 1, imgPend2);
  ok('取消後分頁標籤待確認數減 1', (await tabCf('image')) === nImg - 1);
  await shot('02_圖片_取消一項後');
  t = await exportText(); ok('取消不產生匯出行', t === exp0);
  ok('取消不產生草稿', await p.evaluate(() => Object.keys(ED.draft).length) === 0);

  // 重新整理仍記得
  await boot(); await tab('image');
  ok('重新整理後仍記得（待確認數 N-1）', (await tabCf('image')) === nImg - 1, await tabCf('image'));
  ok('重新整理後匯出不變', (await exportText()) === exp0);

  // 再按一次先詢問
  await p.click('#lbar [data-rcall="image"]', { timeout: 5000 }).catch(() => {}); await sleep(700);
  ok('再按全部標記會先詢問', dialogs.length === 1, dialogs);
  ok('確認後又全標回來', (await tabCf('image')) === nImg);
  accept = false; await p.evaluate((u) => ED.open(u), uids[5]); await p.click('#side [data-rcoff]'); await sleep(500);
  await p.click('#lbar [data-rcall="image"]'); await sleep(600);
  ok('詢問按取消則不改變', dialogs.length === 2 && (await tabCf('image')) === nImg - 1, [dialogs.length, await tabCf('image')]);
  accept = true;

  // 聲音
  await tab('audio');
  const rows = await p.evaluate(() => document.querySelectorAll('#list .item.aud').length);
  const nAud = await p.evaluate(() => +(document.querySelector('#tabs [data-tab="audio"] em').textContent.match(/^\d+/) || [])[0]);
  const aBase = await tabCf('audio');
  await p.click('#lbar [data-rcall="audio"]'); await sleep(900);
  const aPend = await tabCf('audio');
  ok('聲音：標記後待確認數＝行數＋原本不重複', aPend >= nAud && aPend <= nAud + aBase, [aPend, nAud, aBase]);
  const lbarN = await p.evaluate(() => +((document.querySelector('#cf-only') || {}).textContent.match(/（(\d+)）/) || [])[1]);
  ok('聲音：左欄「只看待確認」數＝分頁標籤數', lbarN === aPend, [lbarN, aPend]);
  const audUids = await p.evaluate(() => ED.rcUnits('audio').map((x) => x.uid));
  ok('聲音：清單長度＝行數', audUids.length === nAud, [audUids.length, nAud]);
  bad = [];
  for (const u of audUids.filter((_, i) => i % 9 === 0)) { await p.evaluate((u) => ED.open(u), u); await sleep(300); const tx = await p.evaluate(() => (document.querySelector('#side .pdrc') || {}).innerText || ''); if (!/全面重審/.test(tx)) bad.push(u); }
  ok('聲音：抽樣每行右欄紅色橫幅', bad.length === 0, bad);
  // 整首歌底下的單題 → 跟著那一行
  const q = await p.evaluate(() => { const so = ED.songOf(); const id = Object.keys(so)[0]; const it = ED.items.find((x) => x.id === id); return it && it.uid; });
  if (q) { await p.evaluate((u) => ED.open(u), q); await sleep(500); ok('聲音：整首歌底下的單題跟著所屬行（有橫幅）', !!(await p.$('#side .pdrc'))); }
  await p.evaluate((u) => ED.open(u), audUids[0]); await sleep(500); await shot('03_聲音_全部標記後');
  await p.click('#side [data-rcoff]'); await sleep(700);
  ok('聲音：取消一行後數字減 1', (await tabCf('audio')) === aPend - 1, await tabCf('audio'));
  await shot('04_聲音_取消一行後');
  ok('聲音：匯出不變', (await exportText()) === exp0);
  ok('圖片分頁數字不受影響', (await tabCf('image')) === nImg - 1);
  // 篩選只看待確認
  await p.click('#cf-only'); await sleep(600); await shot('05_聲音_只看待確認');
  const shown = await p.evaluate(() => document.querySelectorAll('#list .item').length);
  ok('聲音：只看待確認列出數＝標籤數', shown === aPend - 1, [shown, aPend - 1]);
  await p.click('#cf-only'); await sleep(300);

  const stat1 = await p.evaluate(() => document.body.innerText.match(/尚未送出[^\n]*/)?.[0] || '');
  ok('「尚未送出 N 項」不變', stat1 === stat0, [stat0, stat1]);
  ok('console 無錯誤', errs.length === 0, errs);
  console.log(`\n通過 ${passes}　失敗 ${fails}`);
  await browser.close(); process.exit(fails ? 1 : 0);
})();
