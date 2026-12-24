// 2026-12-24 封存：圖片分頁「核准兩勾選＝啟用／停用」與文字分頁啟用按鈕，已被 2026-12-19 素材卡狀態（未審查／已核准／不採用）取代；新測試 tests/編輯頁/圖片新版.js
// 圖片分頁：核准兩勾選＝啟用／停用 實測（2026-12-18 v2：老大「都沒選就是停用」；動過勾選才算）
// 用法：python3 -m http.server 8791 後，PORT=8791 NODE_PATH=$(npm root -g) node tests/編輯頁/啟用停用.js
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path');
const BASE = `http://localhost:${process.env.PORT || 8765}/`;
const OUT = path.join(__dirname, '..', '..', 'inbox', '產出', process.env.OUT_DIR || '2026-12-18_編輯頁狂人_啟用停用與欄位一致');
fs.mkdirSync(OUT, { recursive: true });
let fails = 0, passes = 0;
const ok = (n, c, x) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${x !== undefined ? '  → ' + (typeof x === 'string' ? x : JSON.stringify(x)) : ''}`); c ? passes++ : fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
  const p = await ctx.newPage(); const errs = [];
  p.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  await p.goto(BASE + 'editor.html');
  await p.waitForFunction(() => window.ED && ED.items && ED.items.length > 100 && ED.cur, null, { timeout: 60000 });
  await sleep(1000);
  const exportText = () => p.evaluate(() => { document.querySelector('#copy').click(); const t = document.querySelector('#out').value; document.querySelector('#close').click(); return t; });
  const open = async (uid) => { await p.evaluate((u) => ED.open(u), uid); await sleep(700); };
  const lines = (t, key) => t.split('\n').filter((l) => l.includes(key));
  const has = (t, id, v) => lines(t, `"id":"${id}"`).some((l) => new RegExp(`"status"\\s*:\\s*"${v}"`).test(l));
  const mat = (t, kind, mid) => lines(t, mid).some((l) => l.includes(`"${kind}"`));
  const shot = (n) => p.screenshot({ path: path.join(OUT, `v2_${n}.png`) });
  const approveTxt = () => p.evaluate(() => (document.querySelector('#i2-approve .i2ap') || {}).innerText || '');
  const click = async (k) => { await p.click(`#side input[data-mat="${k}"]`); await sleep(500); };

  // 右欄沒有使用中／停用按鈕
  const off = await p.evaluate(() => ED.items.filter((x) => x.tab === 'image' && x.element && x.raw.mid && x.raw.status === 'off').map((x) => ({ uid: x.uid, mid: x.raw.mid })));
  ok('找到停用中的素材卡', off.length > 0, off);
  const A = off.find((x) => x.uid === 'pic-014') || off[0];
  await open(A.uid);
  ok(`${A.uid} 右欄沒有 data-status 按鈕、沒有 onbar／offbar 橫幅`, !(await p.$('#side [data-status], #side .onbar, #side .offbar')));
  let tx = await approveTxt(); ok(`${A.uid} 顯示「⛔ 已停用」`, /已停用/.test(tx), tx);
  ok('說明文字「兩個都沒勾＝停用（不會出題）。」', (await p.innerText('#i2-approve')).includes('兩個都沒勾＝停用（不會出題）。'));
  await shot('01_停用中_' + A.uid);
  let t = await exportText();
  ok('沒動過勾選：不輸出 status', lines(t, `"id":"${A.uid}"`).length === 0 && !mat(t, 'approveMat', A.mid), t.slice(0, 120));

  // pic-014（停用）勾「允許單獨出題」
  await click('solo');
  tx = await approveTxt(); ok('勾選後顯示「✔ 已核准・使用中」', /已核准・使用中/.test(tx), tx);
  t = await exportText();
  ok('匯出有 approveMat', mat(t, 'approveMat', A.mid), lines(t, A.mid).join(' | '));
  ok('匯出有 status on', has(t, A.uid, 'on'), lines(t, `"id":"${A.uid}"`).join(' | '));
  await shot('02_勾選後_' + A.uid);
  await click('solo');
  t = await exportText();
  ok('取消勾選：approveMat 與 status 兩行都消失', !mat(t, 'approveMat', A.mid) && lines(t, `"id":"${A.uid}"`).length === 0, t.slice(0, 160));
  tx = await approveTxt(); ok('回到「⛔ 已停用」', /已停用/.test(tx), tx);

  // brand-002（使用中、未核准）
  const B = await p.evaluate(() => { const x = ED.items.find((y) => y.uid === 'brand-002'); return { mid: x.raw.mid, ap: ED.mr.matApproved(x.raw.mid) }; });
  await open('brand-002');
  tx = await approveTxt(); ok('brand-002 沒動過：顯示「待審（還沒勾）」', /待審/.test(tx) && !B.ap, tx);
  t = await exportText(); ok('沒動過：不輸出 status', lines(t, '"id":"brand-002"').length === 0);
  await click('illus');
  t = await exportText();
  ok('勾一個：有 approveMat、沒有 status 行（原本就是使用中）', mat(t, 'approveMat', B.mid) && !has(t, 'brand-002', 'on') && !has(t, 'brand-002', 'off'), lines(t, 'brand-002').concat(lines(t, B.mid)).join(' | '));
  await click('illus');
  t = await exportText();
  ok('取消後：都沒勾 → 輸出 status off', has(t, 'brand-002', 'off'), lines(t, 'brand-002').join(' | '));
  ok('原本未核准：沒有 unapproveMat', !mat(t, 'unapproveMat', B.mid) && !mat(t, 'approveMat', B.mid), lines(t, B.mid).join(' | '));
  tx = await approveTxt(); ok('顯示「⛔ 已停用」', /已停用/.test(tx), tx);
  const cls = await p.evaluate(() => (document.querySelector('#list .i2row.on') || {}).className);
  ok('左欄該卡淡化', /paused/.test(cls || ''), cls);
  await shot('03_都不勾_brand-002');
  await click('solo'); await click('solo'); // 勾→取消：仍是 off
  t = await exportText(); ok('再勾再取消仍是 status off', has(t, 'brand-002', 'off'));
  await click('solo'); t = await exportText(); ok('再勾一個→status 行消失（回題庫原值 on）', !has(t, 'brand-002', 'off') && !has(t, 'brand-002', 'on'), lines(t, 'brand-002').join(' | '));
  await click('solo');

  // 左欄沒有舊格式題
  const leftIds = await p.evaluate(() => [...document.querySelectorAll('#list [data-uid]')].map((e) => e.dataset.uid));
  ok('左欄沒有 anime-059、anime-309', !leftIds.includes('anime-059') && !leftIds.includes('anime-309'), leftIds.length);
  const cnt = await p.evaluate(() => +((document.querySelector('#list .lsum') || {}).textContent || '').match(/^(\d+) 張/)[1]);
  const nEl = await p.evaluate(() => ED.items.filter((x) => x.tab === 'image' && x.src !== 'inbox' && x.element).length);
  ok('左欄上方沒有分類標籤（12-19 移除）', !(await p.$('#i2f')) && !(await p.$('#i2fa')) && !(await p.$('#i2fu')));
  ok('左欄摘要張數不含舊題', cnt === nEl, [cnt, nEl]);
  await shot('04_左欄');
  const tabN = await p.evaluate(() => { const m = (document.querySelector('#tabs [data-tab="image"] em') || {}).textContent || ''; return +(m.match(/^\d+/) || [NaN])[0]; });
  ok('分頁標籤圖片數＝左欄全部數', tabN === cnt, [tabN, cnt]);
  const tabTxt = await p.evaluate(() => (document.querySelector('#tabs [data-tab="image"] em') || {}).textContent || '');
  const tabCf = +((tabTxt.match(/待確認 (\d+)/) || [])[1] || 0);
  const leftCf = await p.evaluate(() => ED.imgPendCount());
  ok('分頁標籤待確認數＝左欄待確認卡數', tabCf === leftCf && leftCf > 0, [tabCf, leftCf, tabTxt]);
  ok('分頁標籤沒有「待審」字樣', !/待審/.test(tabTxt), tabTxt);

  // 其他分頁（文字）仍有按鈕
  const textUid = await p.evaluate(() => (ED.items.find((x) => x.tab === 'text' && x.src === 'bank') || {}).uid);
  await p.evaluate(() => { const b = [...document.querySelectorAll('#tabs button, .tab')].find((e) => /文字/.test(e.textContent)); if (b) b.click(); }); await sleep(500);
  await open(textUid);
  ok('文字分頁右欄仍有啟用／停用按鈕', !!(await p.$('#side [data-status]')), textUid);

  ok('console 沒有錯誤', errs.length === 0, errs.join(' ; ').slice(0, 400));
  console.log(`\n通過 ${passes}／失敗 ${fails}`);
  await browser.close(); process.exit(fails ? 1 : 0);
})();
