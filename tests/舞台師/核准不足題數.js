// 老大核准過的關卡題數不滿也要列在單玩清單（老大 2026-12-31「只要如果我有核准的話，就不用管題數夠不夠」）。
// 做法：攔 bank/review.json，只核准一個題數不滿 8 題的關卡（用目前的 ids），開始頁分類卡的關卡數要包含它；沒核准時不列。
// 用法：PORT=8803 node tests/舞台師/核准不足題數.js
const lib = require('./選關.js');
lib.approvedOnly = true;   // 照真的預設：只顯示已核准
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const PORT = process.env.PORT || 8800;
let pass = 0, fail = 0;
const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log('✗', m, x === undefined ? '' : JSON.stringify(x)); } };
async function run(b, approve) {
  const c = await b.newContext({ viewport: { width: 1920, height: 1080 } });
  await c.route(/\/bank\/review\.json(\?|$)/, (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ approvedRounds: approve }) }));
  const p = await c.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
  await p.goto(`http://localhost:${PORT}/index.html`);
  await p.waitForFunction(() => document.querySelector('#stage').dataset.screen === 'title', null, { timeout: 20000 });
  await p.waitForTimeout(800);
  const cards = await p.$$eval('[data-titlecat]', (e) => e.map((x) => x.innerText.replace(/\s+/g, ' ').trim()));
  const short = await p.evaluate(() => QUIZ.rounds.concat(QUIZ.freeRounds).filter((r) => !r.hidden && !r.demo && QUIZ.roundN(r) > 0 && QUIZ.roundN(r) < 8).map((r) => ({ key: r.key, ids: r.ids, n: QUIZ.roundN(r) })));
  await c.close();
  return { cards, short, errs };
}
(async () => {
  const b = await chromium.launch();
  const first = await run(b, {});
  const t = first.short[0];
  if (!t) { console.log('現在沒有題數不滿 8 題的關卡，略過'); await b.close(); return; }
  const without = first.cards.join('|');
  const withIt = await run(b, { [t.key]: { ids: t.ids } });
  const total = (cards) => cards.reduce((s, c) => s + (+((c.match(/／(\d+) 關/) || [])[1] || 0)), 0);
  ok(total(first.cards) === 0, '沒核准任何關卡時開始頁不列一般關卡', first.cards);
  ok(total(withIt.cards) === 1, `核准 ${t.key}（${t.n} 題）後開始頁多 1 關`, withIt.cards);
  ok(!first.errs.length && !withIt.errs.length, '頁面錯誤', first.errs.concat(withIt.errs));
  await b.close();
  console.log(`${pass}／${pass + fail} 通過（${without} → ${withIt.cards.join('|')}）`); process.exit(fail ? 1 : 0);
})();
