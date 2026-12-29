// 未審查題目：作答方式切換、略過按鈕、快捷鍵 A 送審查／S 略過／D 不採用／Q 上一題（老大 2026-12-28）；OUT=資料夾 會截圖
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
  const cur = () => p.evaluate(() => (document.querySelector('#live-list .item.on') || {}).dataset?.uq || '');
  const line = (id) => p.evaluate((i) => { const d = JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => /draft/i.test(k)) || '') || '{}'); const x = d['act:q:' + i]; return x ? x.line : null; }, id).catch(() => null);
  const lineAny = async (id) => (await p.evaluate((i) => Object.values(localStorage).join("\n"), id)).includes(`"id":"${id}"`);
  const btns = await p.$$eval('#live-stage .uq-bar button', (a) => a.map((x) => x.innerText.replace(/\s+/g, '')));
  ok(btns.join() === '←上一題Q,送審查A,略過S,不採用D', '中欄上方按鈕順序：上一題、送審查、略過、不採用（含快捷鍵提示）', btns);
  ok(!!(await p.$('#live-stage .uq-bar [data-uprev]')), '有上一題按鈕');
  const ts = await p.$$eval('#live-side [data-utype]', (a) => a.map((x) => x.innerText));
  ok(ts.join() === '是非,選擇,排順序,問答', '作答方式四種', ts);

  const a0 = await cur();
  await p.keyboard.press('s'); await p.waitForTimeout(500);
  const a1 = await cur();
  ok(a1 && a1 !== a0, 'S 略過跳下一題', [a0, a1]);
  ok(!(await lineAny(a0)), '略過不做任何變更');
  await p.keyboard.press('q'); await p.waitForTimeout(500);
  ok((await cur()) === a0, 'Q 回上一題', await cur());

  // 改作答方式：選一個跟原本不同的
  const on = await p.$eval('#live-side [data-utype].on', (x) => x.dataset.utype);
  const to = on === 'choice' ? 'open' : 'choice';
  await p.click(`#live-side [data-utype="${to}"]`); await p.waitForTimeout(400);
  ok((await p.$eval('#live-side [data-utype].on', (x) => x.dataset.utype)) === to, '點作答方式會切換');
  ok(!!(await p.$('#live-side .uq-type .tip.warn')), '改了會顯示提示');
  ok((await cur()) === a0, '改作答方式不會自動送審、不跳題');
  if (OUT) await p.screenshot({ path: `${OUT}/1_作答方式與略過.png` });

  // 打字中按 A 不作用
  await p.click('#live-side textarea[data-uf="question"]'); await p.keyboard.press('End'); await p.keyboard.type('a');
  await p.waitForTimeout(300);
  ok((await cur()) === a0, '打字中按 A 不會送審查');
  await p.click('#live-side .i3l'); // 移開焦點
  await p.keyboard.press('a'); await p.waitForTimeout(500);
  const a2 = await cur();
  ok(a2 !== a0, 'A 送審查並跳下一題', [a0, a2]);
  const ex = await p.evaluate(() => Object.values(localStorage).join("\n"));
  ok(ex.includes(`"type":"${to}"`) && ex.includes('"action":"送審查"'), '匯出行帶 type 與送審查');
  await p.keyboard.press('d'); await p.waitForTimeout(500);
  ok((await p.evaluate(() => Object.values(localStorage).join("\n"))).includes('"action":"不採用"'), 'D 不採用');
  ok((await cur()) !== a2, 'D 之後跳下一題');
  await p.keyboard.press('q'); await p.waitForTimeout(500);
  ok((await cur()) === a2, 'Q 回到剛剛不採用的那題');
  // 改回原本作答方式＝沒有改
  await p.keyboard.press('q'); await p.waitForTimeout(500);
  ok((await cur()) === a0, '再按 Q 回到更前一題');
  await p.click(`#live-side [data-utype="${on}"]`); await p.waitForTimeout(400);
  ok(!(await p.$('#live-side .uq-type .tip.warn')), '改回原本作答方式提示消失');
  ok(errs.length === 0, 'console 沒有錯誤', errs);
  console.log(`結果：${pass} 通過、${fail} 失敗`); await b.close(); process.exit(fail ? 1 : 0);
})();
