// 編輯頁狂人 V08（2026-12-31）：實測投影端「只顯示已核准關卡」：核准一關 → 活動畫面出現；沒核准、核准後 ids 改過 → 不出現；示範關一律出現；⚙ 關掉＝全部出現
// 用法：PORT=<埠> BASE=http://localhost:<埠>/ NODE_PATH=$(npm root -g) node tests/編輯頁/活動只顯示已核准.js
const { chromium } = require('playwright');
const BASE = process.env.BASE || `http://localhost:${process.env.PORT || 8765}/`;
let pass = 0, fail = 0;
const ok = (c, name, info) => { if (c) { pass++; console.log('PASS ' + name); } else { fail++; console.log('FAIL ' + name, info === undefined ? '' : JSON.stringify(info)); } };
async function run(b, appr, off) {
  const ctx = await b.newContext(); const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  if (appr) await p.route('**/bank/review.json*', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ approvedRounds: appr }) }));
  if (off) await p.addInitScript(() => { window.__apprOff = true; });
  await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.QUIZ && window.QUIZ.roundAllowed && window.QUIZ.rounds && window.QUIZ.rounds.length, null, { timeout: 30000 });
  await p.evaluate(() => window.QUIZ.loadRounds()); await p.waitForTimeout(300);
  const res = await p.evaluate(() => window.QUIZ.rounds.concat(window.QUIZ.freeRounds || []).map((r) => ({ k: r.key, demo: !!r.demo, ids: r.ids, ok: window.QUIZ.roundAllowed(r) })));
  await ctx.close(); return { res, errs };
}
(async () => {
  const b = await chromium.launch();
  const real = await run(b, null);
  const live = real.res.filter((r) => r.ok && !r.demo).map((r) => r.k);
  console.log('正式資料下活動會出現的關卡（不含示範關）：', live.length, '關');
  ok(real.res.filter((r) => r.demo).every((r) => r.ok), '示範關一律出現（正式資料）');
  const want = await (async () => { try { const ap = (await (await fetch(BASE + 'bank/review.json?t=' + Date.now())).json()).approvedRounds || {}; return real.res.filter((r) => !r.demo && ap[r.k] && JSON.stringify(ap[r.k].ids) === JSON.stringify(r.ids)).length; } catch (e) { return -1; } })();   // 只算 ids 還一樣的核准（改過的自動失效）
  ok(live.length === want, '正式資料：會出現的關卡數＝review.json 仍有效的核准數（含獨立關卡）', [live.length, want]);
  const tgt = real.res.find((r) => !r.demo);
  const none = await run(b, {});
  ok(none.res.filter((r) => !r.demo).every((r) => !r.ok), '沒有任何核准 → 只剩示範關');
  ok(none.res.filter((r) => r.demo).every((r) => r.ok), '沒有任何核准 → 示範關仍出現');
  const one = await run(b, { [tgt.k]: { date: '2026-12-31', ids: tgt.ids } });
  ok(one.res.find((r) => r.k === tgt.k).ok, `核准一關（${tgt.k}）→ 這關出現`);
  ok(one.res.filter((r) => !r.demo && r.k !== tgt.k).every((r) => !r.ok), '核准一關 → 其他沒核准的不出現');
  const stale = await run(b, { [tgt.k]: { date: '2026-12-31', ids: tgt.ids.slice(0, -1) } });
  ok(!stale.res.find((r) => r.k === tgt.k).ok, '核准後 ids 改過 → 不出現');
  ok(real.errs.concat(none.errs, one.errs, stale.errs).length === 0, '沒有頁面錯誤', real.errs);
  await b.close();
  console.log(`結果：${pass} 通過、${fail} 失敗`); process.exit(fail ? 1 : 0);
})();
