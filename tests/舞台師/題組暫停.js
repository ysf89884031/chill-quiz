// 題組暫停（老大 2026-12-31「這一次活動只畫面上只會顯示三個」「綜合跟知識王可以先暫停」）：
// rounds.json 題組加 "hidden": true、或只剩示範關，選題組畫面就不列出。用法：PORT=8803 node tests/舞台師/題組暫停.js（OUT=資料夾 可存截圖）
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const PORT = process.env.PORT || 8800, OUT = process.env.OUT || '';
const ROOT = path.join(__dirname, '..', '..');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('✗', m); } };
(async () => {
  const b = await chromium.launch();
  const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'bank', 'rounds.json'), 'utf8'));
  const keys = data.groups.map((g) => g.key);
  const hideA = keys[0], demoOnly = keys[keys.length - 1];
  data.groups.forEach((g) => { if (g.key === hideA) g.hidden = true; if (g.key === demoOnly) g.rounds = ['demo']; });
  const want = data.groups.filter((g) => g.key !== hideA && g.key !== demoOnly).map((g) => g.name);
  const gone = data.groups.filter((g) => g.key === hideA || g.key === demoOnly).map((g) => g.name);
  const c = await b.newContext({ viewport: { width: 1920, height: 1080 } });
  await c.route(/\/bank\/rounds\.json(\?|$)/, (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(data) }));
  const p = await c.newPage(); const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  await p.goto(`http://localhost:${PORT}/index.html`);
  await p.waitForTimeout(1500);
  const names = await p.evaluate(() => (window.QUIZ.groups || []).map((g) => g.name));
  ok(JSON.stringify(names) === JSON.stringify(want), `題組清單應為 ${want.join('、')}，實際 ${names.join('、')}`);
  gone.forEach((n) => ok(!names.includes(n), `${n} 不應出現`));
  ok(!errs.length, '頁面錯誤：' + errs.join(' | '));
  if (OUT) { fs.mkdirSync(OUT, { recursive: true }); await p.screenshot({ path: path.join(OUT, '題組暫停_開始頁.png') }); }
  await b.close();
  console.log(`${pass}／${pass + fail} 通過`); process.exit(fail ? 1 : 0);
})();
