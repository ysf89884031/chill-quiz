// 題組右欄關卡清單（老大 2026-12-30）：點題組名稱，右欄列出關卡，可以 ↑↓ 排序、✕ 移出、下拉選單加入；示範關固定第 1 關；
// 改過才匯出 {"group", "rounds": [...]}，還原成原本的就不匯出；左欄跟著草稿順序；OUT=資料夾 會截圖
const { chromium } = require('playwright');
const BASE = process.env.BASE || `http://localhost:${process.env.PORT || 8765}/`;
const OUT = process.env.OUT || '';
let pass = 0, fail = 0;
const ok = (c, m, x) => { if (c) { pass++; console.log('PASS', m); } else { fail++; console.log('FAIL', m, x === undefined ? '' : JSON.stringify(x)); } };
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 2 });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + 'editor.html'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(3000);
  await p.click('#mtabs [data-view="live"]'); await p.waitForTimeout(2000);
  await p.click('#live-lbar [data-lmode="group"]'); await p.waitForTimeout(800);
  const g = await p.evaluate(() => { const x = ED.groups[0]; return { key: x.key, rounds: x.rounds.slice() }; });
  await p.click(`#live-list .sec-h[data-sec="g:${g.key}"] .nm`); await p.waitForTimeout(1500);
  const line = () => p.evaluate((k) => (ED.draft['act:group:' + k] || {}).line || null, g.key);
  const rows = () => p.$$eval('#lv-glist .gl-row', (a) => a.map((x) => x.dataset.gk || 'demo'));
  ok(JSON.stringify(await rows()) === JSON.stringify(g.rounds), '右欄關卡清單＝題組現在的關卡（示範關第 1 關）', [await rows(), g.rounds]);
  ok(!!(await p.$('#lv-glist .gl-row.fixed')) && !(await p.$('#lv-glist .gl-row.fixed button')), '示範關固定，不能移動或刪除');
  // 第 2 關往下
  await p.click(`#lv-glist .gl-row[data-gk="${g.rounds[1]}"] [data-gmv="1"]`); await p.waitForTimeout(300);
  const r1 = await rows(); ok(r1[1] === g.rounds[2] && r1[2] === g.rounds[1], '↓ 往下換位置', r1);
  ok(JSON.stringify((await line() || {}).rounds) === JSON.stringify(r1), '匯出行帶新的 rounds', await line());
  await p.evaluate((k) => { const h = document.querySelector(`#live-list .sec-h[data-sec="g:${k}"]`); if (h && h.querySelector('.ar').textContent === '▸') h.click(); }, g.key); await p.waitForTimeout(400);
  const left = await p.$$eval(`#live-list [data-lg="${g.key}"]`, (a) => a.map((x) => x.dataset.lr));
  ok(left[0] === g.rounds[2], '左欄跟著草稿順序', left.slice(0, 3));
  // 移出最後一關
  const last = g.rounds[g.rounds.length - 1];
  await p.click(`#lv-glist .gl-row[data-gk="${last}"] [data-gdel]`); await p.waitForTimeout(300);
  ok(!(await rows()).includes(last), '✕ 移出題組', await rows());
  ok((await p.$eval('#live-side .lv-pgh', (e) => e.innerText)).includes('題組固定示範關＋10 關'), '不是 10 關時提醒');
  // 加入一關
  const add = await p.$eval('#lv-gadd', (s) => (s.querySelector('optgroup option') || {}).value || '');
  ok(!!add, '下拉選單有可加入的關卡（不含已在題組裡的）', add);
  await p.selectOption('#lv-gadd', add); await p.waitForTimeout(400);
  ok((await rows()).slice(-1)[0] === add, '選了就加到最後', await rows());
  if (OUT) await p.screenshot({ path: `${OUT}/1_題組關卡清單.png` });
  // 還原
  await p.click('#live-side [data-greset]'); await p.waitForTimeout(300);
  ok(JSON.stringify(await rows()) === JSON.stringify(g.rounds) && !(await line()), '還原成原本的：清單回原樣、不匯出');
  ok(errs.length === 0, 'console 沒有錯誤', errs);
  console.log(`結果：${pass} 通過、${fail} 失敗`); await b.close(); process.exit(fail ? 1 : 0);
})();
