// 整關試播「核准關卡」（2026-12-26 老大定案）：用 page.route 假造 bank/review.json（不改真檔）測
// 已核准（ids 相同）、需重新核准（ids 不同）、未核准（沒有 key）：左欄膠囊、右欄狀態、核准匯出含 ids、回未審匯出、
// 讀不到 review.json 視為空、console 沒有錯誤；OUT=資料夾 會順便截圖
// 執行：背景 python3 -m http.server <埠>，PORT=<埠> BASE=http://localhost:<埠>/ NODE_PATH=$(npm root -g) node tests/編輯頁/關卡核准.js
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.env.BASE || `http://localhost:${process.env.PORT || 8765}/`;
const OUT = process.env.OUT || '';
const ROOT = path.join(__dirname, '..', '..');
let pass = 0, fail = 0;
const ok = (c, m, x) => { if (c) { pass++; console.log('PASS', m); } else { fail++; console.log('FAIL', m, x === undefined ? '' : JSON.stringify(x)); } };
(async () => {
  // 挑關卡照實際資料：同一個主題的三關（左欄截圖看得到三種狀態）＋一個系列關卡＋示範關
  const R = JSON.parse(fs.readFileSync(path.join(ROOT, 'bank/rounds.json'), 'utf8')).rounds;
  const cold = R.filter((r) => !r.demo && !r.series && r.topic === '冷知識').sort((a, b) => a.name.localeCompare(b.name, 'zh-Hant', { numeric: true }));
  const [A, B, C] = cold, S = R.find((r) => r.series), D = R.find((r) => r.demo);
  const fake = { approved: {}, locked: {}, approvedRounds: {
    [A.key]: { date: '2026-12-26', ids: A.ids },
    [B.key]: { date: '2026-12-25', ids: B.ids.slice().reverse() },   // 同樣的題號、順序不同＝改過
  } };
  const opt = process.env.CHROME ? { executablePath: process.env.CHROME, args: ['--no-sandbox'] } : {};
  const br = await chromium.launch(opt), errs = [];
  const open = async (body) => {
    const ctx = await br.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errs.push(e.message));
    p.on('console', (m) => { if (m.type() === 'error' && !/api\/info|404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
    await p.route(/bank\/review\.json/, (r) => (body ? r.fulfill({ contentType: 'application/json', body: JSON.stringify(body) }) : r.fulfill({ status: 404, body: '' })));
    await p.goto(BASE + 'editor.html?view=live&mode=round&round=' + encodeURIComponent(A.key)); await p.waitForTimeout(5000);
    return p;
  };
  const p = await open(fake);
  const txt = (s) => p.$eval(s, (e) => e.innerText);
  const click = async (s) => { await p.click(s); await p.waitForTimeout(600); };
  const cap = (k) => p.$eval(`#live-list [data-lr="${k}"]`, (e) => { const c = e.querySelector('[class^="cap-"]'); return c ? c.textContent : ''; });
  const status = () => txt('#lv-cur');
  const sel = async (k) => { await p.click(`#live-list [data-lr="${k}"]`); await p.waitForTimeout(1500); };
  const openSec = async (id) => { await p.evaluate((i) => { const h = document.querySelector(`#live-list .sec-h[data-sec="${i}"]`); if (h && h.querySelector('.ar').textContent === '▸') h.click(); }, id); await p.waitForTimeout(300); };
  const lines = async () => { await click('#copy'); const o = await p.$eval('#out', (e) => e.value); await p.click('#close'); return o.split('\n').slice(1).map((l) => { try { return JSON.parse(l); } catch (e) { return null; } }).filter(Boolean); };

  /* ---- 三種狀態 ---- */
  ok((await cap(A.key)) === '', '已核准（ids 相同）：左欄沒有膠囊', await cap(A.key));
  ok((await cap(B.key)) === '需重新核准', '改過（ids 順序不同）：左欄「需重新核准」', await cap(B.key));
  ok((await cap(C.key)) === '未核准', '沒有 key：左欄「未核准」', await cap(C.key));
  ok((await status()) === '目前：已核准（2026-12-26）', '右欄：已核准（日期），直接開網址也正確', await status());
  ok((await p.$$eval('#live-side [data-act]', (a) => a.map((x) => x.textContent))).join() === '核准關卡,回未審', '兩按鈕：核准關卡、回未審');
  if (OUT) await p.screenshot({ path: `${OUT}/2_已核准關卡_右欄.png`, clip: await p.$eval('#live-side', (e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; }) });
  await sel(B.key);
  ok((await status()) === '目前：未核准（核准後關卡改過，請重新試播核准）', '右欄：改過', await status());
  await sel(C.key);
  ok((await status()) === '目前：未核准', '右欄：未核准', await status());
  if (OUT) await p.screenshot({ path: `${OUT}/1_關卡頁_膠囊與核准按鈕.png` });

  /* ---- 核准 ---- */
  await click('#live-side [data-act="核准"]');
  ok((await status()) === '目前：已按核准，尚未送出' && (await cap(C.key)) === '', '按核准：狀態與膠囊更新', [await status(), await cap(C.key)]);
  let l = (await lines()).find((x) => x.round === C.key);
  ok(l && l.action === '核准' && JSON.stringify(l.ids) === JSON.stringify(C.ids) && Object.keys(l).join() === 'round,action,ids', '匯出：round、action 核准、ids', l);
  await click('#live-side [data-act="核准"]');
  ok((await status()) === '目前：未核准' && !(await lines()).some((x) => x.round === C.key), '再按一次核准＝取消');
  // 改過的重新核准
  await sel(B.key); await click('#live-side [data-act="核准"]');
  l = (await lines()).find((x) => x.round === B.key);
  ok((await cap(B.key)) === '' && l && JSON.stringify(l.ids) === JSON.stringify(B.ids), '重新核准：匯出現在的 ids', l);
  // 草稿核准後關卡又改了：退回需重新核准，再按一次換成新的 ids
  await p.evaluate((k) => { ED.draft['act:round:' + k].line.ids = ['x']; }, B.key);
  await sel(C.key); await sel(B.key);
  ok((await cap(B.key)) === '需重新核准' && !(await p.$('#live-side [data-act="核准"].on')), '草稿 ids 過期：需重新核准、按鈕沒按下');
  await click('#live-side [data-act="核准"]');
  l = (await lines()).find((x) => x.round === B.key);
  ok(l && JSON.stringify(l.ids) === JSON.stringify(B.ids), '再按核准：ids 換成現在的', l);

  /* ---- 回未審 ---- */
  await sel(A.key); await click('#live-side [data-act="回未審"]');
  ok((await status()) === '目前：未核准' && (await cap(A.key)) === '未核准', '已核准按回未審：未核准');
  l = (await lines()).find((x) => x.round === A.key);
  ok(l && JSON.stringify(l) === JSON.stringify({ round: A.key, action: '回未審' }), '匯出：回未審（不帶 ids）', l);
  await sel(B.key); await click('#live-side [data-act="回未審"]');
  l = (await lines()).find((x) => x.round === B.key);
  ok(l && l.action === '回未審' && !('ids' in l), '核准改回未審：ids 拿掉', l);

  /* ---- 系列關卡、示範關 ---- */
  for (const [r, name] of [[S, '系列關卡'], [D, '示範關']]) {
    if (!r) continue;
    for (const c of ['系列關卡', '冷知識', '硬知識', '品牌', '動畫', '影視', '歌曲']) { if (await p.$(`#live-list [data-lr="${r.key}"]`)) break; await openSec('c:' + c); }
    await sel(r.key); await click('#live-side [data-act="核准"]');
    l = (await lines()).find((x) => x.round === r.key);
    ok(l && l.action === '核准' && JSON.stringify(l.ids) === JSON.stringify(r.ids), `${name}可以核准`, l);
  }

  /* ---- 題組頁第二層 ---- */
  const G = await p.evaluate(() => { const g = ED.groups[0]; return { key: g.key, rounds: g.rounds.filter((k) => k !== 'demo') }; });
  await click('#live-lbar [data-lmode="group"]');
  const caps = await p.$$eval('#live-list [data-lr]', (a) => a.map((x) => !!x.querySelector('.cap-un, .cap-re')));
  ok(caps.length >= G.rounds.length && caps.some(Boolean), '題組頁第二層也有膠囊', caps);

  /* ---- 讀不到 review.json ---- */
  const p2 = await open(null);
  await p2.evaluate(() => localStorage.clear()); await p2.reload(); await p2.waitForTimeout(4000);
  ok((await p2.$eval('#lv-cur', (e) => e.textContent)) === '目前：未核准' && !!(await p2.$(`#live-list [data-lr="${A.key}"] .cap-un`)), '讀不到 review.json：視為未核准');
  ok(!errs.length, 'console 沒有錯誤', errs);
  await br.close();
  console.log(`結果：${pass} 通過、${fail} 失敗`); process.exit(fail ? 1 : 0);
})();
