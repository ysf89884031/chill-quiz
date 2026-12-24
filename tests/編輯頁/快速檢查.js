// 編輯頁快速檢查（2026-12-19 老大：編輯頁修改不送審，只跑這支，約 1～2 分鐘）
// 檢查：各分頁打得開、左欄有內容、打開第一項右欄有內容、整關試播與系列關卡入口可用、匯出正常、console 沒有錯誤
// 執行：背景 python3 -m http.server <埠>，PORT=<埠> BASE=http://localhost:<埠>/ NODE_PATH=$(npm root -g) node tests/編輯頁/快速檢查.js
const { chromium } = require('playwright');
const BASE = process.env.BASE || `http://localhost:${process.env.PORT || 8765}/`;
let pass = 0, fail = 0;
const ok = (c, m, x) => { if (c) { pass++; console.log('PASS', m); } else { fail++; console.log('FAIL', m, x === undefined ? '' : JSON.stringify(x)); } };
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1400, height: 900 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/api\/info|404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await p.goto(BASE + 'editor.html'); await p.waitForTimeout(2500);
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) {} }); await p.reload(); await p.waitForTimeout(2500);
  for (const t of ['image', 'audio', 'video']) {
    const tab = await p.$(`[data-tab="${t}"]`);
    ok(!!tab, `分頁 ${t} 存在`); if (!tab) continue;
    await tab.click(); await p.waitForTimeout(800);
    const n = await p.$$eval('#list .item, #list .sec-h', (a) => a.length);
    ok(n > 0, `分頁 ${t} 左欄有內容`, n);
    const opened = await p.evaluate((t) => { const it = ED.items.find((x) => x.tab === t); if (!it) return null; ED.open(it.uid); return it.uid; }, t);
    await p.waitForTimeout(600);
    if (opened) ok(((await p.$eval('#side', (e) => e.innerText)) || '').trim().length > 0, `分頁 ${t} 打開第一項右欄有內容`);
  }
  // 整關試播與系列關卡入口
  const live = await p.$('#mtabs [data-view="live"]');
  ok(!!live, '整關試播分頁存在');
  if (live) { await live.click(); await p.waitForTimeout(1000); ok(((await p.$eval('#live-list', (e) => e.innerText)) || '').trim().length > 0, '整關試播左欄有內容'); }
  await p.click('#mtabs [data-view="edit"]').catch(() => {}); await p.waitForTimeout(600);
  // 匯出：改一個標籤欄位（草稿），按儲存看得到【編輯結果】，再清掉草稿
  ok(!(await p.$('[data-tab="text"]')), '素材編輯沒有文字分頁');
  await p.click('[data-tab="image"]'); await p.waitForTimeout(800);
  await p.evaluate(() => { const it = ED.items.find((x) => x.mat); ED.open(it.uid); ED.state.note = (ED.state.note || '') + '（快速檢查）'; ED.changed(); });
  await p.waitForTimeout(400);
  await p.click('#copy'); await p.waitForTimeout(500);
  const out = await p.evaluate(() => (document.querySelector('#out') || {}).value || '');
  ok(/【編輯結果】/.test(out) && /快速檢查/.test(out), '匯出出現【編輯結果】', out.slice(0, 80));
  await p.click('#close').catch(() => {});
  await p.evaluate(() => { ED.draft = {}; ED.saveDraft && ED.saveDraft(true); });
  ok(!errs.length, 'console 沒有錯誤', errs);
  await b.close();
  console.log(`結果：${pass} 通過、${fail} 失敗`); process.exit(fail ? 1 : 0);
})();
