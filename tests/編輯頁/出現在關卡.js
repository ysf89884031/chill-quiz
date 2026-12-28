// 出現在關卡（2026-12-28 修）：素材編輯中欄上方的「出現在關卡」也要算獨立關卡 freeRounds；挑 rounds.json 裡一題只在 freeRounds 的題目用 ?open= 打開
const { chromium } = require('playwright');
const BASE = process.env.BASE || `http://localhost:${process.env.PORT || 8765}/`;
let pass = 0, fail = 0;
const ok = (c, m, x) => { if (c) { pass++; console.log('PASS', m); } else { fail++; console.log('FAIL', m, x === undefined ? '' : JSON.stringify(x)); } };
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1600, height: 1000 } });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + 'editor.html'); await p.waitForTimeout(1500);
  const pick = await p.evaluate(async () => {
    const rj = await (await fetch('bank/rounds.json', { cache: 'no-store' })).json();
    const inR = new Set([].concat(rj.demo ? rj.demo.ids : [], ...(rj.rounds || []).map((r) => r.ids)));
    for (const r of rj.freeRounds || []) for (let i = 0; i < r.ids.length; i++) if (!inR.has(r.ids[i]) && /^[a-z]+-\d+$/.test(r.ids[i])) return { id: r.ids[i], name: r.name || r.key, n: i + 1 };
    return null;
  });
  ok(!!pick, '找到只在獨立關卡的題目', pick);
  if (pick) {
    await p.goto(BASE + 'editor.html?open=' + pick.id); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(4000);
    const t = await p.$eval('.rline', (e) => e.innerText).catch(() => '');
    ok(t.includes(pick.name) && t.includes(`第 ${pick.n} 題`), '「出現在關卡」列出獨立關卡', [t, pick]);
    ok(!t.includes('目前不在任何關卡'), '不再顯示「目前不在任何關卡」', t);
  }
  ok(errs.length === 0, 'console 沒有錯誤', errs);
  console.log(`結果：${pass} 通過、${fail} 失敗`); await b.close(); process.exit(fail ? 1 : 0);
})();
