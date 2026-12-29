// 審題備註（2026-12-28，命題員交辦）：未審查題目右欄顯示 bank/pending.json 的 memo；沒有 memo 的題目不顯示這一列；memo 不進匯出；OUT=資料夾 會截圖
const { chromium } = require('playwright');
const BASE = process.env.BASE || `http://localhost:${process.env.PORT || 8765}/`;
const OUT = process.env.OUT || '';
let pass = 0, fail = 0;
const ok = (c, m, x) => { if (c) { pass++; console.log('PASS', m); } else { fail++; console.log('FAIL', m, x === undefined ? '' : JSON.stringify(x)); } };
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 2 });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + 'editor.html'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(3000);
  await p.click('#mtabs [data-view="live"]'); await p.waitForTimeout(2500);
  await p.click('#live-lbar [data-lmode="unrev"]'); await p.waitForTimeout(2000);
  if (!(await p.evaluate(async () => { const j = await (await fetch('bank/pending.json', { cache: 'no-store' })).json(); return (j.items || [].concat(...Object.values(j.batches || {}))).length; }))) { console.log('略過：bank/pending.json 目前沒有題目'); console.log('結果：0 通過、0 失敗'); await b.close(); process.exit(0); }
  // 展開全部批次，只挑左欄真的列出來的題目（已進題庫的題目左欄不列）
  for (let k = 0; k < 400; k++) { const more = await p.evaluate(() => { const h = [...document.querySelectorAll('#live-list .sec-h')].find((x) => { const a = x.querySelector('.ar'); return a && a.textContent === '▸'; }); if (h) h.click(); return !!h; }); if (!more) break; await p.waitForTimeout(50); }
  const shown = await p.$$eval('#live-list [data-uq]', (a) => a.map((x) => x.dataset.uq));
  const PB = await p.evaluate(async (ids) => { const j = await (await fetch('bank/pending.json', { cache: 'no-store' })).json(); const it = (j.items || [].concat(...Object.values(j.batches || {}))).filter((q) => ids.includes(q.id)); const m = it.find((q) => q.memo), n = it.find((q) => !q.memo); return { m: m && { id: m.id, memo: m.memo }, n: n && n.id }; }, shown);
  const pick = async (id) => { await p.click(`#live-list [data-uq="${id}"]`); await p.waitForTimeout(600); };
  ok(!!PB.m, 'pending.json 有帶 memo 的題目', { PB, shown: shown.length, heads: await p.$$eval('#live-list .sec-h', (a) => a.map((x) => x.innerText.trim()).slice(0, 8)) });
  if (PB.m) {
    await pick(PB.m.id);
    const t = await p.$eval('#live-side .uq-memo-t', (e) => e.innerText).catch(() => '');
    ok(t === PB.m.memo, '右欄顯示審題備註', [t, PB.m.memo]);
    if (OUT) await p.screenshot({ path: `${OUT}/1_審題備註.png` });
    await p.click('#live-stage .uq-bar [data-uact="送審查"]'); await p.waitForTimeout(600);
    const ex = await p.evaluate(() => JSON.stringify(localStorage));
    ok(!ex.includes('"memo"'), '審題備註不寫進編輯結果');
  }
  if (PB.n) { await pick(PB.n); ok(!(await p.$('#live-side .uq-memo')), '沒有備註的題目不顯示這一列'); }
  ok(errs.length === 0, 'console 沒有錯誤', errs);
  console.log(`結果：${pass} 通過、${fail} 失敗`); await b.close(); process.exit(fail ? 1 : 0);
})();
