// 排順序題（type: order）的編輯頁支援（2026-12-26）：作答方式分組、右欄三組欄位、匯出、預覽更新。
// 題庫還沒有排順序題，所以攔截 bank/cold.js 在最後臨時加一題（不改題庫資料；編輯頁和預覽 iframe 都讀得到）。
// 執行：背景 python3 -m http.server <埠>，PORT=<埠> BASE=http://localhost:<埠>/ NODE_PATH=$(npm root -g) node tests/編輯頁/排順序.js
// 要截圖：加 OUT=<資料夾>
const { chromium } = require('playwright');
const BASE = process.env.BASE || `http://localhost:${process.env.PORT || 8765}/`;
const OUT = process.env.OUT;
const ID = 'cold-order-test';
const Q = { id: ID, type: 'order', level: 2, domain: '影視動漫', play: '知識問答', tags: ['#鬼滅之刃'], question: '這四部動畫，依開播先後排出順序',
  order: ['原子小金剛', '機動戰士鋼彈', '七龍珠', '鬼滅之刃'], orderLabel: ['1963', '1979', '1986', '2019'], hint: '最早的先按' };
let pass = 0, fail = 0;
const ok = (c, m, x) => { if (c) { pass++; console.log('PASS', m); } else { fail++; console.log('FAIL', m, x === undefined ? '' : JSON.stringify(x)); } };
(async () => {
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 1600, height: 900 }, serviceWorkers: 'block' });
  await ctx.route(/\/bank\/cold\.js(\?.*)?$/, async (route) => {
    const r = await route.fetch(), body = await r.text();
    await route.fulfill({ response: r, body: `${body}\n;window.QUIZ.addQuestions('cold', [${JSON.stringify(Q)}]);\n` });
  });
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/api\/info|404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await p.goto(BASE + 'editor.html'); await p.evaluate(() => localStorage.clear());
  await p.goto(BASE + 'editor.html?open=' + ID); await p.waitForTimeout(3000); await p.waitForSelector('#list .item .lb', { timeout: 30000 }).catch(() => {}); await p.waitForTimeout(500);
  // 左欄
  const labels = () => p.$$eval('#list .item .lb', (a) => a.map((x) => x.textContent));
  ok((await labels()).includes('原子小金剛 → 機動戰士鋼彈 → 七龍珠 → 鬼滅之刃'), '清單摘要顯示正確順序', (await labels()).slice(0, 5));
  await p.click('#lbar [data-v="作答方式"]'); await p.waitForTimeout(500);
  const heads = await p.$$eval('#list .sec-h', (a) => a.map((x) => x.querySelector('.nm').textContent));
  ok(heads.includes('排順序') && !heads.some((h) => h.includes('order')), '作答方式分組顯示「排順序」', heads);
  // 右欄
  const vals = (k) => p.$$eval(`#side [data-od="${k}"]`, (a) => a.map((x) => x.value));
  ok((await vals('order')).join() === Q.order.join(), '右欄有正確順序 4 格', await vals('order'));
  ok((await vals('orderLabel')).join() === Q.orderLabel.join(), '右欄有每格標籤 4 格');
  ok((await p.$eval('#od-hint', (e) => e.value).catch(() => null)) === Q.hint, '右欄有作答說明');
  ok(!(await p.$('#t-a, [data-w], #t-wadd, [data-choice="t-tf"]')), '沒有答案與錯誤選項欄位');
  ok(await p.evaluate(() => !Object.keys(ED.draft).length), '打開不改任何東西時沒有草稿');
  if (OUT) await p.screenshot({ path: `${OUT}/1_左欄分組與右欄欄位.png` });
  // 預覽
  await p.click('#viewbtn'); await p.waitForTimeout(3000);
  const frame = () => p.frames().find((f) => f.url().includes('preview=' + ID));
  const texts = () => frame().$$eval('.od-opt', (a) => a.map((x) => [x.querySelector('.opt-txt').textContent, (x.querySelector('.od-label') || {}).textContent || '']));
  ok((await texts()).some((x) => x[0] === '七龍珠'), '預覽顯示原本的選項', await texts());
  ok((await p.$$('#side [data-od]')).length === 8, '實際畫面時右欄欄位還在');
  // 改欄位
  await p.fill('#side [data-od="order"][data-i="2"]', '七龍珠Z');
  await p.fill('#side [data-od="orderLabel"][data-i="2"]', '1989');
  await p.fill('#od-hint', '從早到晚按');
  await p.waitForTimeout(2500);
  ok((await frame().$eval('.od-foot', (e) => e.textContent)).includes('從早到晚按'), '預覽的作答說明更新');
  await p.click('#stage [data-pv="next"]'); await p.waitForTimeout(1500);
  const t = await texts();
  ok(t.some((x) => x[0] === '七龍珠Z' && x[1] === '1989'), '改欄位後預覽更新（選項與標籤）', t);
  if (OUT) await p.screenshot({ path: `${OUT}/2_改欄位後預覽.png` });
  ok((await labels()).some((x) => x.includes('七龍珠Z')), '清單摘要跟著更新');
  // 匯出
  const exportLine = async () => {
    await p.click('#copy'); await p.waitForTimeout(400);
    const out = await p.$eval('#out', (e) => e.value); await p.click('#close');
    const l = out.split('\n').find((x) => x.includes(ID));
    return l ? JSON.parse(l) : null;
  };
  let o = await exportLine();
  ok(!!o && o.order && o.order[2] === '七龍珠Z' && o.orderLabel[2] === '1989' && o.hint === '從早到晚按', '匯出含 order、orderLabel、hint 新值', o);
  ok(!!o && !('answer' in o) && !('wrong' in o), '匯出沒有 answer／wrong', o);
  // 重開後草稿還在
  await p.reload(); await p.waitForTimeout(3000);
  ok((await vals('order'))[2] === '七龍珠Z' && (await p.$eval('#od-hint', (e) => e.value)) === '從早到晚按', '重新整理後草稿保留');
  // 標籤全清、說明清空 → null（刪除）
  if (await p.$('#viewbtn.primary')) { await p.click('#viewbtn'); await p.waitForTimeout(500); }
  for (let i = 0; i < 4; i++) await p.fill(`#side [data-od="orderLabel"][data-i="${i}"]`, '');
  await p.fill('#od-hint', ''); await p.waitForTimeout(400);
  o = await exportLine();
  ok(!!o && o.orderLabel === null && o.hint === null, '標籤 4 格與說明清空時匯出 null', o);
  // 正確順序有空格／重複 → 提醒
  await p.fill('#side [data-od="order"][data-i="0"]', ''); await p.waitForTimeout(300);
  ok((await p.$eval('#vpills', (e) => e.textContent)).includes('4 格都要填'), '正確順序有空格時跳提醒');
  await p.fill('#side [data-od="order"][data-i="0"]', '鬼滅之刃'); await p.waitForTimeout(300);
  ok((await p.$eval('#vpills', (e) => e.textContent)).includes('不能重複'), '正確順序重複時跳提醒');
  await p.click('#revert'); await p.waitForTimeout(600);
  ok(await p.evaluate(() => !Object.keys(ED.draft).length), '還原後草稿清掉');
  ok(!errs.length, 'console 沒有錯誤', errs);
  await b.close(); console.log(`結果：${pass} 通過、${fail} 失敗`); process.exit(fail ? 1 : 0);
})();
