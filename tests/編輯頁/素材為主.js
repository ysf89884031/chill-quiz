// 素材為主（2026-12-17）：核准兩個勾選框、新上傳篩選、圖片左欄不列 inbox 檔。用法：
//   python3 -m http.server 8765 &   然後   NODE_PATH=$(npm root -g) node tests/編輯頁/素材為主.js
// 只動瀏覽器記憶體；截圖存 inbox/產出/2026-12-17_編輯頁狂人_素材為主設計/截圖/。
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.env.BASE || 'http://localhost:8765/';
const OUT = path.join(__dirname, '..', '..', 'inbox', '產出', '2026-12-17_編輯頁狂人_素材為主設計', '截圖');
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0; const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : ' ' + JSON.stringify(x))); if (!c) bad++; };
async function shot2(pg, n) { await sleep(500); await pg.screenshot({ path: path.join(OUT, n + '.png') }); }
(async () => {
  const b = await chromium.launch(), p = await (await b.newContext({ viewport: { width: 1600, height: 1000 } })).newPage();
  const errs = [];
  p.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  await p.goto(BASE + 'editor.html'); await p.waitForFunction(() => window.ED && ED.items && ED.items.length > 100 && ED.rounds && ED.rounds.length, null, { timeout: 60000 }); await sleep(1500);
  await p.click('#tabs [data-tab=image]'); await sleep(900);
  const shot = async (n) => { await sleep(500); await p.screenshot({ path: path.join(OUT, n + '.png') }); };
  const lines = () => p.evaluate(() => ED.mr.pendingLines());
  const pick = await p.evaluate(() => { const c = ED.items.filter((x) => x.tab === 'image' && x.element && x.raw.mid && !ED.mr.matApproved(x.raw.mid) && !ED.mr.matLock(x.raw.mid)); return { uid: c[0].uid, mid: c[0].raw.mid }; });
  await p.evaluate((u) => ED.open(u), pick.uid); await sleep(600);
  const side = () => p.evaluate(() => ({ t: document.querySelector('#i2-approve').textContent, solo: document.querySelector('[data-mat=solo]').checked, illus: document.querySelector('[data-mat=illus]').checked, row: (document.querySelector('.i2row.on .i2tgs') || {}).textContent || '' }));
  let s = await side();
  ok('初始：待審（還沒勾）、兩框未勾、說明「兩個都沒勾＝停用」', /待審（還沒勾）/.test(s.t) && /兩個都沒勾＝停用（不會出題）。/.test(s.t) && !s.solo && !s.illus && /單獨出題/.test(s.t) && /猜人物/.test(s.t) && /作為插圖被使用/.test(s.t) && /答案頁插圖/.test(s.t), s);
  ok('沒有「允許用在多題」', !(await p.evaluate(() => /允許用在多題/.test(document.body.textContent) || !!document.querySelector('[data-multi]'))));
  await shot('01_待審_兩框未勾');
  const top = await p.evaluate(() => ({ first: (document.querySelector('#side .i2sec:not(:empty) h3') || {}).textContent, order: [...document.querySelectorAll('#side .i2sec h3')].map((h) => h.textContent.replace(/　.*/, '')), stBtn: document.querySelectorAll('#side [data-status]').length, txt: /使用中|重新啟用|啟用狀態/.test(document.querySelector('#side').textContent) }));
  ok('右欄第一塊是名稱、順序 名稱→核准→使用狀態→提問方式→展示方式、沒有使用中／停用按鈕', /^名稱/.test(top.first) && top.stBtn === 0 && !top.txt && top.order.slice(0, 5).join('|').startsWith('名稱|核准這張素材|使用狀態|提問方式|展示方式'), top);
  // 題庫已停用的卡（2026-12-18 v2）：右欄沒有使用中／停用按鈕、顯示「⛔ 已停用」、toggleStatus 無作用、沒動勾選就不輸出 status
  const off = await p.evaluate(() => { const c = ED.items.find((x) => x.tab === 'image' && x.element && x.orig.status === 'off'); if (!c) return null; ED.open(c.uid); const side = document.querySelector('#side'); const ap = side.querySelector('#i2-approve .i2ap');
    const before = ED.pendingKeys().length; ED.toggleStatus(c);
    return { id: c.id, txt: ap && ap.textContent, btn: side.querySelectorAll('[data-status], .offbar, .onbar').length, still: ED.stateOf(c).status, keys: ED.pendingKeys().length - before, hasDraft: !!ED.draft[c.uid] }; });
  ok('停用卡：右欄顯示「已停用」、無按鈕、toggleStatus 無作用、不輸出 status', off && /已停用/.test(off.txt) && off.btn === 0 && off.still === 'off' && off.keys === 0 && !off.hasDraft, off);
  await p.screenshot({ path: path.join(OUT, '07_停用卡唯讀提示.png') });
  await p.evaluate((u) => ED.open(u), pick.uid); await sleep(500);
  await p.click('[data-mat=solo]'); await sleep(400); s = await side();
  ok('勾單獨出題：已核准、列標籤✔出題', /✔ 已核准/.test(s.t) && s.solo && /✔出題/.test(s.row) && !/✔插圖/.test(s.row), s);
  ok('匯出 approveMat solo', JSON.stringify(await lines()) === JSON.stringify([JSON.stringify({ approveMat: { mid: pick.mid, solo: true, illus: false } })]), await lines());
  await shot('02_勾單獨出題');
  await p.click('[data-mat=illus]'); await sleep(400); s = await side();
  ok('再勾插圖：兩個標籤、匯出 solo+illus', /✔出題/.test(s.row) && /✔插圖/.test(s.row) && (await lines())[0] === JSON.stringify({ approveMat: { mid: pick.mid, solo: true, illus: true } }), [s, await lines()]);
  const cnt = () => p.evaluate(() => [...document.querySelectorAll('#i2fa button')].map((x) => x.textContent));
  const c1 = await cnt();
  await p.click('[data-mat=solo]'); await sleep(400);
  ok('取消單獨出題只剩插圖', (await lines())[0] === JSON.stringify({ approveMat: { mid: pick.mid, solo: false, illus: true } }) && /✔插圖/.test((await side()).row), await lines());
  await p.click('[data-mat=illus]'); await sleep(400); s = await side();
  const drf = await p.evaluate((u) => ({ orig: ED.items.find((x) => x.uid === u).orig.status, draft: (ED.draft[u] || {}).status }), pick.uid);
  ok('兩個都取消：顯示已停用、核准行消失、status off 依原 status 決定（原本使用中才輸出）', /已停用/.test(s.t) && (await lines()).length === 0 && (drf.orig === "off" ? drf.draft === undefined : drf.draft === "off"), [s, await lines(), drf]);
  const c0 = await cnt();
  ok('篩選數字：核准後已核准+1、待審-1', c1[1] !== c0[1] && c1[0] !== c0[0], [c0, c1]);
  // 篩選：已核准／待審
  await p.evaluate(() => document.querySelector('#i2fa [data-i2a=ok]').click()); await sleep(500);
  ok('已核准篩選只列已核准卡', await p.evaluate(() => [...document.querySelectorAll('#list .i2row')].every((r) => /✔/.test(r.textContent))));
  await p.evaluate(() => document.querySelector('#i2f [data-i2f=all]').click()); await sleep(400);
  // 左欄沒有 inbox 圖
  const inb = await p.evaluate(() => ({ items: ED.items.filter((x) => x.tab === 'image' && x.src === 'inbox').length, rows: [...document.querySelectorAll('#list [data-uid]')].filter((r) => /^inbox:/.test(r.dataset.uid)).length }));
  ok('左欄沒有 inbox 圖片檔', inb.rows === 0, inb);
  // 新上傳篩選：素材卡中「還沒核准且提問全關」
  const newCnt = () => p.evaluate(() => +document.querySelector('#i2f [data-i2f=new] small').textContent);
  const nw0 = await newCnt();
  await p.evaluate((u) => { ED.open(u); }, pick.uid); await sleep(500);
  const hasAsk = await p.evaluate(() => { const had = !!document.querySelector('#i2-asks button.on'); const sh = {}; ['猜人物', '猜作品', '猜台詞', '猜招式', '猜品牌', '猜物品', '猜地點'].forEach((k) => { sh[k] = []; }); ED.state.shows = sh; document.dispatchEvent(new Event('mr-change')); return had; });
  await sleep(600);
  const nw1 = await newCnt();
  ok('提問全關且未核准 → 新上傳 +1', nw1 === nw0 + (hasAsk ? 1 : 0), [nw0, nw1, hasAsk]);
  await p.click('[data-mat=solo]'); await sleep(500);
  ok('核准後又離開新上傳', (await newCnt()) === nw0, [await newCnt(), nw0]);
  await p.click('[data-mat=solo]'); await sleep(500);
  await p.evaluate(() => document.querySelector('#i2f [data-i2f=new]').click()); await sleep(500);
  const nl = await p.evaluate(() => [...document.querySelectorAll('#list .i2row:not(.i2prod)')].map((r) => r.dataset.uid));
  ok('新上傳篩選列數＝數字、含這張卡', nl.length === (await newCnt()) && nl.includes(pick.uid), [nl.length, await newCnt()]);
  await shot('03_新上傳篩選');
  // 舊格式題仍可開
  const old = await p.evaluate(() => { const o = ED.items.find((x) => x.tab === 'image' && x.src === 'bank' && !x.element); if (!o) return null; ED.open(o.uid); return { uid: o.uid, cur: ED.cur === o }; });
  console.log('舊格式題', old);
  await p.evaluate(() => document.querySelector('#i2f [data-i2f=all]').click()); await sleep(400);
  await shot('04_全部');
  // 插圖使用處：在記憶體替 anime-309 加 question.imageMid，該素材使用狀態多一處「（插圖）」
  const ill = await p.evaluate(() => { const mid = ((ED.items.find((x) => x.id === 'anime-309') || {}).raw || {}).question && ED.items.find((x) => x.id === 'anime-309').raw.question.imageMid || 'M-0088'; return mid; }).then((mid) => p.evaluate((mid) => { const q = ED.items.find((x) => x.id === 'anime-309'); if (!q) return null; const inRound = ED.rounds.concat(ED.freeRounds).some((r) => r.ids.includes('anime-309'));
    const c = ED.items.find((x) => x.element && x.raw.mid === mid); const before = (document.querySelector('#i2-usage') || {}).textContent;
    if (!q.raw.question.imageMid) q.raw.question.imageMid = mid; ED.open(c.uid); document.dispatchEvent(new Event('mr-change')); return { inRound, before, after: document.querySelector('#i2-usage').textContent }; }, mid));
  ok('anime-309 的 imageMid 算該素材一處使用並標「（插圖）」', !!ill && ill.inRound && /插圖/.test(ill.after) && /anime-309/.test(ill.after), ill);
  await shot('06_插圖使用處');
  // 第二階段：模擬檔案已有核准（新格式 solo、舊格式只有 date）
  const p2 = await (await b.newContext({ viewport: { width: 1600, height: 1000 } })).newPage();
  p2.on('pageerror', (e) => errs.push('PAGEERR2 ' + e.message));
  const mids = await p.evaluate(() => ED.items.filter((x) => x.tab === 'image' && x.element && x.raw.mid && !ED.mr.matLock(x.raw.mid)).slice(0, 2).map((x) => [x.uid, x.raw.mid]));
  await p2.route('**/bank/review.json*', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ approved: {}, locked: {}, materials: { [mids[0][1]]: { date: '2026-12-17', solo: true, illus: false }, [mids[1][1]]: { date: '2026-12-10', multi: true } } }) }));
  await p2.goto(BASE + 'editor.html'); await p2.waitForFunction(() => window.ED && ED.items && ED.items.length > 100 && ED.rounds && ED.rounds.length, null, { timeout: 60000 }); await sleep(1500);
  await p2.click('#tabs [data-tab=image]'); await sleep(600);
  const st = (u) => p2.evaluate((u) => { ED.open(u); return { solo: document.querySelector('[data-mat=solo]').checked, illus: document.querySelector('[data-mat=illus]').checked, lines: ED.mr.pendingLines() }; }, u);
  const a1 = await st(mids[0][0]), a2 = await st(mids[1][0]);
  ok('檔案 solo=true,illus=false 讀進來', a1.solo && !a1.illus && !a1.lines.length, a1);
  ok('舊格式 date＋multi（無 solo/illus）：兩項都勾，multi 忽略', a2.solo && a2.illus, a2);
  await p2.evaluate((u) => ED.open(u), mids[0][0]); await sleep(300);
  await p2.click('[data-mat=solo]'); await sleep(300);
  ok('兩個都取消輸出 unapproveMat', JSON.stringify(await p2.evaluate(() => ED.mr.pendingLines())) === JSON.stringify([JSON.stringify({ unapproveMat: { mid: mids[0][1] } })]), await p2.evaluate(() => ED.mr.pendingLines()));
  await shot2(p2, '05_取消核准匯出');
  await p2.click('[data-mat=solo]'); await sleep(300);
  ok('改回原狀匯出消失', (await p2.evaluate(() => ED.mr.pendingLines())).length === 0);
  await p2.click('[data-mat=illus]'); await sleep(300);
  ok('加勾插圖：approveMat solo+illus', (await p2.evaluate(() => ED.mr.pendingLines()))[0] === JSON.stringify({ approveMat: { mid: mids[0][1], solo: true, illus: true } }));
  // 第三階段：舊版瀏覽器草稿（布林）要轉成 {solo,illus}
  const ctx3 = await b.newContext({ viewport: { width: 1600, height: 1000 } }), p3 = await ctx3.newPage();
  p3.on('pageerror', (e) => errs.push('PAGEERR3 ' + e.message));
  const m3 = mids[0][1], m4 = mids[1][1];
  await p3.addInitScript(([m3, m4]) => { if (!localStorage.getItem('__seeded')) { localStorage.setItem('__seeded', '1'); localStorage.setItem('chill-editor-review-draft', JSON.stringify({ m: { [m3]: true, [m4]: true } })); localStorage.setItem('chill-editor-review-sent', JSON.stringify({ ['m:' + m4]: true })); } }, [m3, m4]);
  await p3.route('**/bank/review.json*', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ approved: {}, locked: {}, materials: { [m4]: { date: '2026-12-10', solo: true, illus: true } } }) }));
  await p3.goto(BASE + 'editor.html'); await p3.waitForFunction(() => window.ED && ED.mr && ED.items.length > 100 && ED.rounds.length, null, { timeout: 60000 }); await sleep(1200);
  const dr = await p3.evaluate(([m3, m4]) => ({ a3: ED.mr.matApproved(m3), s3: ED.mr.matState(m3), lines: ED.mr.pendingLines(), s4: ED.mr.matState(m4) }), [m3, m4]);
  ok('舊草稿 true 轉成兩項都勾、輸出 approveMat（不是 unapproveMat）', dr.a3 && dr.s3.solo && dr.s3.illus && dr.lines.length === 1 && dr.lines[0] === JSON.stringify({ approveMat: { mid: m3, solo: true, illus: true } }), dr);
  ok('舊草稿 true＋sent true 對上檔案已核准：草稿清掉、不輸出', dr.s4.solo && dr.s4.illus && !dr.lines.some((l) => l.includes(m4)), dr);
  // 中欄「出現在關卡」也算插圖使用
  const rl = await p.evaluate(() => { const c = ED.items.find((x) => x.element && x.raw.mid === 'M-0088'); if (!c) return null; ED.open(c.uid); return document.querySelector('.rline') ? document.querySelector('.rline').textContent : ''; });
  ok('M-0088 中欄「出現在關卡」列出插圖使用（不是「目前不在任何關卡」）', rl && /插圖/.test(rl) && !/目前不在任何關卡/.test(rl), rl);
  await shot('06_插圖使用處');
  ok('console 無錯誤', errs.length === 0, errs);
  await b.close(); process.exit(bad ? 1 : 0);
})();
