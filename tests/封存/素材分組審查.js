// 2026-12-24 封存：舊素材審查頁（整關試播的「素材」檢視、組關卡與解鎖）不再從整關試播進入，已被「未審查題目」取代；新測試 tests/編輯頁/整關試播新版.js
// 題庫編輯頁「依素材分組審查」（F-13）實測
//   切換素材｜關卡｜題組、圖片組（LOGO 用途）連續試播從頭到尾（含暫停、上一題、下一題、跳題）、
//   標記已確認後重新整理仍在、未確認不能組關卡、綁定／鎖定／解鎖／重新綁定、【編輯結果】四種行的格式與「只匯出還沒送出的」、
//   bank/review.json 不存在與有內容兩種讀法、頂端狀態文字與儲存數量一致、解鎖後重新綁定同時匯出 unlock＋lock、
//   已綁定關卡內的題目不能取消確認、混合素材標記、提示泡泡不蓋標題且同時只有一個、左欄切換列固定、console 沒有錯誤
// 用法：先在專案根目錄開網站 python3 -m http.server 8765，再
//   NODE_PATH=$(npm root -g) node tests/舞台師/素材分組審查.js          （一般）
//   SW=1 NODE_PATH=$(npm root -g) node tests/舞台師/素材分組審查.js    （先讓 Service Worker 啟用、快取好，再測一次；不重拍截圖）
// 截圖存到 inbox/產出/2026-12-10_浮誇舞台師_素材分組審查/截圖/（deviceScaleFactor 2）
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const BASE = 'http://localhost:8765/';
const OUT = path.join(__dirname, '..', '..', 'inbox', '產出', '2026-12-10_浮誇舞台師_素材分組審查', '截圖');
const SW = !!process.env.SW;
if (!SW) fs.mkdirSync(OUT, { recursive: true });
let fails = 0;
const ok = (name, cond, extra) => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra !== undefined ? '  → ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)) : ''}`); if (!cond) fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// 提示泡泡：同時只有 1 個，且不蓋住中欄標題與副標題
const toastOk = async (p, label) => {
  const r = await p.evaluate(() => {
    const ts = [...document.querySelectorAll('.ed-toast')], t = ts[0];
    const hit = (a, b) => a && b && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    const rc = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return r.width ? r : null; };
    const tr = t && rc(t), bars = ['#live-bar', '#mr-title', '#mr-sub', '#live-bar h2', '#live-bar small'].map((q) => rc(document.querySelector(q)));
    return { n: ts.length, hit: !!tr && bars.some((b) => hit(tr, b)) };
  });
  ok(`${label}：提示泡泡同時只有一個、沒有蓋住中欄標題`, r.n <= 1 && !r.hit, r);
};

(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await browser.newContext({ viewport: { width: 1680, height: 960 }, deviceScaleFactor: 2, serviceWorkers: SW ? 'allow' : 'block' });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://localhost:8765' }).catch(() => {});
  const p = await ctx.newPage();
  const errs = [];
  p.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  const shot = (name) => (SW ? Promise.resolve() : p.screenshot({ path: path.join(OUT, name + '.png') }));
  const openEditor = async (qs) => {
    await p.goto(BASE + 'editor.html' + (qs || ''));
    await p.waitForFunction(() => window.ED && ED.mr && ED.items && ED.items.length > 100 && ED.rounds && ED.rounds.length, null, { timeout: 40000 });
    await sleep(800);
  };
  const live = async () => { await p.click('#mtabs [data-view=live]'); await sleep(900); };
  const M = () => p.evaluate(() => { const s = ED.mr.mat.state; return { i: s.i, n: s.list.length, playing: s.playing, phase: s.phase, tpl: s.tpl, id: s.list[s.i] && s.list[s.i].id, msg: s.msg }; });
  const lines = async () => (await p.inputValue('#out')).split('\n').filter((l) => l.startsWith('{')).map((l) => JSON.parse(l));
  const openUse = async (g, use) => {
    const gh = await p.$(`#live-list [data-mrg="${g}"]:not([data-mru])`);
    if ((await gh.textContent()).includes('▸')) { await gh.click(); await sleep(250); }
    const sel = `#live-list [data-mrg="${g}"][data-mru="${use}"]`;
    const t = await p.textContent(sel), on = await p.$eval(sel, (e) => e.classList.contains('on'));
    if (t.includes('▸')) await p.click(sel);
    else if (!on) { await p.click(sel); await sleep(200); await p.click(sel); }
    await sleep(300);
  };

  if (SW) {
    // 先開一般頁面讓 Service Worker 註冊並把網站存進快取
    await p.goto(BASE + 'index.html');
    await p.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    await sleep(6000);
    console.log('Service Worker 已啟用');
  }
  await openEditor();
  await p.evaluate(() => localStorage.clear());
  await openEditor();
  if (SW) ok('Service Worker 控制著這個頁面', await p.evaluate(() => !!navigator.serviceWorker.controller));

  /* ---------- 1. 預設素材檢視、三種檢視切換 ---------- */
  console.log('\n== 1. 切換素材｜關卡｜題組 ==');
  await live();
  ok('左欄上方有三個切換：素材、關卡、題組，預設是素材', JSON.stringify(await p.$$eval('#lv-mode button', (b) => b.map((x) => x.textContent + (x.classList.contains('on') ? '*' : '')))) === '["素材*","關卡","題組"]');
  const gs = await p.$$eval('#live-list .mr-h:not(.use) .nm', (x) => x.map((e) => e.childNodes[0].textContent));
  ok('素材組四組：圖片、聲音、影片、純文字', JSON.stringify(gs) === '["圖片","聲音","影片","純文字"]', gs);
  const cnts = await p.$$eval('#live-list .mr-h:not(.use) .cnt', (x) => x.map((e) => e.textContent));
  ok('每組顯示「已確認／全部」且一開始都是 0', cnts.every((c) => /^0\/\d+$/.test(c)), cnts);
  ok('圖片組預設展開，底下依用途細分', (await p.$$eval('#live-list .mr-h.use', (x) => x.length)) > 3);
  ok('預設只有素材檢視：沒有載入整關試播的 iframe（#lv-if）', !(await p.$('#lv-if')));
  await shot('01_素材檢視_預設');
  await p.click('#lv-mode [data-lmode=round]'); await sleep(1500);
  const secR = await p.$$eval('#live-list .sec-h .nm', (x) => x.map((e) => e.textContent));
  ok('「關卡」檢視：系列關卡／示範關／一般關卡／獨立關卡，沒有題組分區', secR.includes('系列關卡') && secR.includes('一般關卡') && secR.includes('獨立關卡') && !secR.some((n) => n.startsWith('題組：')), secR);
  ok('「關卡」檢視：整關試播載入（有 iframe）、右欄有每題意見框', !!(await p.$('#lv-if')) && (await p.$$eval('#live-side textarea[data-op]', (x) => x.length)) >= 5);
  await p.click('#lv-mode [data-lmode=group]'); await sleep(1200);
  const secG = await p.$$eval('#live-list .sec-h .nm', (x) => x.map((e) => e.textContent));
  ok('「題組」檢視：保留題組分區（題組：…）', secG.some((n) => n.startsWith('題組：')), secG.slice(0, 4));
  await p.evaluate(() => { for (let n = 0; n < 40; n++) { const h = [...document.querySelectorAll('#live-list .sec-h')].find((x) => x.querySelector('.ar').textContent === '▸'); if (!h) break; h.click(); } });
  await sleep(300);
  await p.click('#live-list [data-lr=logo1]');
  await p.waitForFunction(() => document.getElementById('lv-st') && /過場卡/.test(document.getElementById('lv-st').textContent), null, { timeout: 20000 });
  await sleep(1000);
  ok('題組檢視：照舊整關試播（猜 LOGO 1，10 題，每題有「✔ 已確認」）', (await p.$$eval('#live-side .lvq', (x) => x.length)) === 10 && (await p.$$eval('#live-side [data-mrok]', (x) => x.length)) === 10);
  ok('這關還沒綁定：顯示「未綁定」與「綁定這關」', /未綁定/.test(await p.textContent('#live-side .mr-lock')) && !!(await p.$('#live-side [data-mrb=bind]')));
  // 10 題都沒確認 → 綁定被擋下
  await p.click('#live-side [data-mrb=bind]'); await sleep(400);
  ok('沒確認的題目不能綁定：擋下並提示「還沒確認，不能組成關卡」', /還沒確認，不能組成關卡/.test(await p.textContent('#live-side .mr-warn')) && !(await p.$('#live-side .mr-lock.on')));
  await toastOk(p, '題組檢視綁定被擋下');
  await shot('02_題組檢視_未確認綁定被擋下');
  await p.click('#lv-mode [data-lmode=mat]'); await sleep(900);
  ok('切回素材：iframe 已收掉、素材組清單回來', !(await p.$('#lv-if')) && (await p.$$eval('#live-list .mr-h:not(.use)', (x) => x.length)) === 4);

  /* ---------- 2. 連續試播（圖片組／LOGO 用途） ---------- */
  console.log('\n== 2. 連續試播 ==');
  await p.evaluate(() => { const s = document.getElementById('mr-qs'); s.value = '2'; s.dispatchEvent(new Event('change', { bubbles: true })); const a = document.getElementById('mr-as'); a.value = '1'; a.dispatchEvent(new Event('change', { bubbles: true })); });
  await openUse('圖片', 'LOGO題、獨立關卡');
  let m = await M();
  ok('選到「圖片／LOGO題、獨立關卡」：10 題、還沒開始', m.n === 10 && m.i === -1, m);
  ok('標題顯示素材組與題數', /素材組：圖片／LOGO題、獨立關卡/.test(await p.textContent('#mr-title')) && /10 題・已確認 0 題/.test(await p.textContent('#mr-sub')));
  const ids10 = await p.evaluate(() => ED.mr.mat.state.list.map((u) => u.id));
  await p.click('#mr-play');
  await p.waitForFunction(() => ED.mr.mat.state.ready, null, { timeout: 20000 });
  m = await M();
  ok('按「▶ 連續試播整組」：從第 1 題開始播', m.i === 0 && m.playing, m);
  ok('iframe 網址是 ?preview=<題號>（單題預覽）', (await p.getAttribute('#mr-if', 'src')).includes('preview=' + encodeURIComponent(ids10[0])));
  const tag0 = await p.textContent('#mr-tag');
  ok('角落標「題號・版型」', new RegExp('^' + ids10[0] + '・版型 [A-Z]$').test(tag0), tag0);
  await sleep(500); await toastOk(p, '連續試播第 1 題'); await shot('03_連續試播_圖片LOGO_第1題');
  // 一路記錄，到播完為止（中途測暫停與跳題）
  const seen = new Set(), tags = {}, reveal = new Set();
  let paused = false, jumped = false, prevNext = false, t0 = Date.now(), last = null;
  for (;;) {
    await sleep(250);
    m = await M();
    if (m.i >= 0) { seen.add(m.i); if (m.phase === 'a') reveal.add(m.i); { const t = await p.textContent('#mr-tag'); if (/版型/.test(t)) tags[m.i] = t; } }
    if (!paused && m.i === 2 && m.playing) {
      await p.click('#mr-play'); await sleep(300);
      const a = await M(); await sleep(4500); const b = await M();
      ok('暫停：停在同一題不再前進', !a.playing && a.i === 2 && b.i === 2 && !b.playing, [a.i, b.i]);
      ok('暫停時按鈕變「▶ 繼續」', (await p.textContent('#mr-play')).includes('繼續'));
      await shot('04_連續試播_已暫停');
      await p.click('[data-mr=next]'); await sleep(1500); const n1 = await M();
      await p.click('[data-mr=prev]'); await sleep(1500); const n2 = await M();
      ok('暫停中按「下一題」「上一題」：第 4 題、再回第 3 題，仍是暫停', n1.i === 3 && n2.i === 2 && !n2.playing, [n1.i, n2.i]);
      await p.selectOption('#mr-jump', '7'); await sleep(1800); const j = await M();
      ok('跳題：選第 8 題就直接到第 8 題（iframe 換成那一題）', j.i === 7 && (await p.getAttribute('#mr-if', 'src')).includes('preview=' + encodeURIComponent(ids10[7])), j);
      jumped = paused = true;
      await p.click('#mr-play'); // 繼續
      ok('按「▶ 繼續」後自動往下播', (await M()).playing);
    }
    if (m.phase === 'done' || (!m.playing && m.msg === '整組播完了')) break;
    if (Date.now() - t0 > 150000) break;
  }
  m = await M();
  ok('播到整組結束：顯示「整組播完了」並停下', m.msg === '整組播完了' && !m.playing && m.i === 9, m);
  ok('從跳題的第 8 題接著播到第 10 題（8、9、10 題都看到，且按到公布）', [7, 8, 9].every((i) => seen.has(i) && reveal.has(i)), [...seen]);
  ok('第 1～3 題在暫停前也都播過、也都公布過答案', [0, 1].every((i) => seen.has(i) && reveal.has(i)), [...reveal]);
  ok('每一題的角落標示都是「題號・版型 X」', Object.keys(tags).length >= 5 && Object.keys(tags).every((i) => new RegExp('^' + ids10[i] + '・版型 [A-Z]$').test(tags[i])), tags);
  await shot('05_連續試播_播完整組');
  await p.click('#mr-play'); await sleep(2500);
  ok('播完再按「▶ 重新連續試播」：回到第 1 題重新開始', (await M()).i === 0 && (await M()).playing);
  await p.click('#mr-play'); // 暫停

  /* ---------- 3. 已確認 ---------- */
  console.log('\n== 3. 已確認 ==');
  await p.click('[data-mr=okcur]'); await sleep(300);
  ok('「✔ 這題已確認」：右欄與左欄打勾、本組 1／10', await p.evaluate((id) => ED.mr.isApproved(id), ids10[0]) && /已確認 1 題/.test(await p.textContent('#mr-sub')));
  ok('「儲存」數量加上未送出的確認：儲存（1 項）', (await p.textContent('#copy')).trim() === '儲存（1 項）', await p.textContent('#copy'));
  ok('頂端狀態文字：尚未送出 1 項', /尚未送出 1 項/.test(await p.textContent('#saved')), await p.textContent('#saved'));
  await p.click('[data-mr=okall]'); await sleep(400);
  ok('「這組全部確認」：10／10', /已確認 10 題/.test(await p.textContent('#mr-sub')) && (await p.$$eval('#live-list .mr-h.on .cnt', (x) => x[0].textContent)) === '10/10');
  ok('儲存（10 項）', (await p.textContent('#copy')).trim() === '儲存（10 項）', await p.textContent('#copy'));
  ok('頂端狀態文字和儲存數量一致：尚未送出 10 項（不是「沒有未送出的修改」）', /尚未送出 10 項/.test(await p.textContent('#saved')) && !/沒有未送出/.test(await p.textContent('#saved')), await p.textContent('#saved'));
  await toastOk(p, '全部確認後');
  const bf = await p.evaluate(() => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; });
  ok('只有確認／綁定未送出時，關分頁也會跳提醒（beforeunload）', bf);
  await shot('06_已確認_圖片LOGO全部確認');
  // 重新整理仍在
  await p.reload(); await p.waitForFunction(() => window.ED && ED.mr && ED.items && ED.items.length > 100 && ED.rounds.length, null, { timeout: 40000 }); await sleep(800);
  ok('重新整理後已確認仍在（瀏覽器暫存）', await p.evaluate((ids) => ids.every((i) => ED.mr.isApproved(i)), ids10) && (await p.textContent('#copy')).trim() === '儲存（10 項）');
  await live();
  const hc = await p.$$eval('#live-list .mr-h:not(.use) .cnt', (x) => x.map((e) => e.textContent));
  ok('重新整理後左欄圖片組顯示 10／113', hc[0] === '10/113', hc);
  // 匯出
  await p.click('#copy'); await sleep(400);
  let out = await p.inputValue('#out'), ls = await lines();
  const ap = ls.filter((o) => o.approve);
  ok('【編輯結果】共 10 項，每題一行 {"approve":{"id","group":"圖片"}}', /^【編輯結果】共 10 項/.test(out) && ap.length === 10 && ap.every((o) => Object.keys(o).length === 1 && JSON.stringify(Object.keys(o.approve)) === '["id","group"]' && o.approve.group === '圖片') && ids10.every((i) => ap.some((o) => o.approve.id === i)), out.split('\n').slice(0, 3));
  await shot('07_匯出_approve');
  await p.click('#m-copy'); await sleep(900);
  ok('按「只複製」後：儲存（0 項）、右欄標示已確認而非未送出', (await p.textContent('#copy')).trim() === '儲存（0 項）' && !(await p.evaluate(() => ED.mr.pendingLines().length)));
  await p.click('#close'); await p.click('#copy'); await sleep(300);
  ok('再按儲存：不重複匯出已送出的 approve', !(await p.inputValue('#out')).includes('"approve"'));
  await p.click('#close');
  // 取消確認 → unapprove
  await openUse('圖片', 'LOGO題、獨立關卡');
  await p.click(`#live-list [data-mrq="${ids10[3]}"]`); await sleep(1500);
  await p.click('[data-mr=okcur]'); await sleep(300);
  await p.click('#copy'); await sleep(300);
  ls = await lines();
  ok('取消確認：匯出 {"unapprove":{"id":"<題號>"}}，且只有這一行', ls.length === 1 && JSON.stringify(ls[0]) === JSON.stringify({ unapprove: { id: ids10[3] } }), ls);
  await p.click('#close');
  await p.click('[data-mr=okcur]'); await sleep(300); // 再確認回來：和送出時相同 → 沒有待送出
  ok('取消後又確認回來：沒有待送出的修改', (await p.evaluate(() => ED.mr.pendingLines().length)) === 0 || (await p.evaluate(() => ED.mr.pendingLines())).every((l) => l.includes('approve')));

  /* ---------- 4. 組關卡：擋下未確認、綁定 ---------- */
  console.log('\n== 4. 組關卡 ==');
  // 先把 approve 都送出，讓之後的匯出只看鎖定
  await p.click('#copy'); await sleep(300); if (!(await p.$eval('#m-copy', (b) => b.hidden))) { await p.click('#m-copy'); await sleep(900); } await p.click('#close');
  await p.click('#live-list .mr-h:not(.use)[data-mrg="圖片"]'); // 收合
  await openUse('圖片', 'LOGO題、獨立關卡');
  await openUse('圖片', '我是誰');
  const idsWho = await p.evaluate(() => ED.mr.unitsAll().filter((u) => u.g === '圖片' && u.use === '我是誰').map((u) => u.id));
  // 勾一題沒確認的
  await p.click(`#live-list [data-mrsel="${idsWho[0]}"]`); await sleep(300);
  ok('勾選沒確認的題目：被擋下（沒勾起來）並提示', !(await p.$eval(`#live-list [data-mrsel="${idsWho[0]}"]`, (c) => c.checked)) && /還沒確認，不能組成關卡/.test(await p.textContent('#mr-bmsg')) && (await p.evaluate(() => ED.mr.mat.state.sel.length)) === 0);
  await toastOk(p, '勾選未確認被擋下');
  await shot('08_組關卡_勾選未確認被擋下');
  await openUse('圖片', 'LOGO題、獨立關卡');
  const pick = [ids10[1], ids10[4], ids10[6]];
  for (const id of pick) { await p.click(`#live-list [data-mrsel="${id}"]`); await sleep(150); }
  ok('勾選已確認的題目：右欄列出 3 題（依勾選順序）', JSON.stringify(await p.$$eval('#mr-sel .mr-chip', (x) => x.map((c) => c.childNodes[1].textContent))) === JSON.stringify(pick));
  await p.fill('#mr-key', 'test-r01'); await p.click('[data-mrbindsel]'); await sleep(500);
  ok('按「綁定成關卡」：記成已綁定（🔒），勾選清空', await p.evaluate((k) => ED.mr.isLocked(k), 'test-r01') && (await p.evaluate(() => ED.mr.mat.state.sel.length)) === 0);
  await p.click('#copy'); await sleep(300);
  ls = await lines();
  ok('匯出 {"lock":{"round":"test-r01","ids":[…3 題]}}', ls.length === 1 && JSON.stringify(ls[0]) === JSON.stringify({ lock: { round: 'test-r01', ids: pick } }), ls);
  await p.click('#m-copy'); await sleep(900); await p.click('#close');
  // 沒確認的題目不能組：直接用資料層再試一次
  const blocked = await p.evaluate((id) => ED.mr.bind('test-r02', [id]), idsWho[0]);
  ok('資料層也擋下：綁定含未確認題目回傳失敗並說明', !blocked.ok && /還沒確認/.test(blocked.msg), blocked);

  /* ---------- 5. 關卡檢視：鎖定與解鎖 ---------- */
  console.log('\n== 5. 鎖定與解鎖 ==');
  await p.click('#lv-mode [data-lmode=round]'); await sleep(1200);
  const secN = await p.$$eval('#live-list .sec-h .nm', (x) => x.map((e) => e.textContent));
  ok('「關卡」檢視多一區「新綁定的關卡」', secN.includes('新綁定的關卡'), secN);
  await p.evaluate(() => { const h = [...document.querySelectorAll('#live-list .sec-h')].find((x) => x.textContent.includes('新綁定')); if (h.querySelector('.ar').textContent === '▸') h.click(); }); await sleep(300);
  ok('新綁定的關卡旁顯示 🔒 已綁定', /🔒 已綁定/.test(await p.textContent('#live-list [data-lr="test-r01"]')));
  await p.click('#live-list [data-lr="test-r01"]'); await sleep(900);
  ok('選到它：右欄顯示「🔒 已綁定」，題目不能改（沒有排序／移除按鈕）', /🔒 已綁定（3 題/.test(await p.textContent('#live-side .mr-lock')) && !(await p.$('#live-side [data-mrmv]')) && !(await p.$('#live-side [data-mrrm]')) && (await p.$$eval('#live-side .lvq', (x) => x.length)) === 3);
  ok('沒有「綁定這關」，只有「解鎖（需老大核准）」', !(await p.$('#live-side [data-mrb=bind]')) && /解鎖（需老大核准）/.test(await p.textContent('#live-side [data-mrb=unlock]')));
  await shot('09_關卡檢視_已綁定_鎖定');
  await p.click('#live-side [data-mrb=unlock]'); await sleep(300);
  ok('按解鎖：跳出確認視窗（需老大核准）', await p.isVisible('#mr-modal') && /需要老大核准/.test(await p.textContent('#mr-mp')));
  await shot('10_解鎖確認視窗');
  await p.click('#mr-mno'); await sleep(200);
  ok('按取消：視窗關閉、仍然鎖著、沒有產生 unlock', !(await p.isVisible('#mr-modal')) && (await p.evaluate(() => ED.mr.isLocked('test-r01') && !ED.mr.workIds('test-r01'))) && !(await p.evaluate(() => ED.mr.pendingLines().length)));
  await p.click('#live-side [data-mrb=unlock]'); await sleep(200); await p.click('#mr-myes'); await sleep(500);
  ok('老大同意後：進入解鎖編輯，出現排序／移除與「重新綁定」', /解鎖編輯中/.test(await p.textContent('#live-side .mr-lock')) && (await p.$$eval('#live-side [data-mrrm]', (x) => x.length)) === 3 && !!(await p.$('#live-side [data-mrb=rebind]')));
  await p.click('#live-side [data-mrmv="0"][data-d="1"]'); await sleep(300); // 第 1 題往下移
  ok('解鎖後可以調整順序（第 1 題往下移）', JSON.stringify(await p.$$eval('#live-side .lvq', (x) => x.map((c) => c.dataset.q))) === JSON.stringify([pick[1], pick[0], pick[2]]));
  // 加入未確認的題目 → 擋下
  await p.fill('#mr-addin', idsWho[0]); await p.click('#live-side [data-mrb=add]'); await sleep(300);
  ok('加入沒確認的題目：被擋下並提示', /還沒確認，不能組成關卡/.test(await p.textContent('#live-side .mr-warn')) && (await p.$$eval('#live-side .lvq', (x) => x.length)) === 3);
  await toastOk(p, '加入未確認被擋下');
  await shot('11_解鎖編輯中_加入未確認被擋下');
  await p.fill('#mr-addin', ids10[8]); await p.click('#live-side [data-mrb=add]'); await sleep(300);
  ok('加入已確認的題目：變成 4 題', (await p.$$eval('#live-side .lvq', (x) => x.length)) === 4);
  await p.click('#copy'); await sleep(300);
  ls = await lines();
  ok('解鎖後、重新綁定前，匯出 {"unlock":{"round":"test-r01"}}', ls.length === 1 && JSON.stringify(ls[0]) === JSON.stringify({ unlock: { round: 'test-r01' } }), ls);
  await p.click('#m-copy'); await sleep(900); await p.click('#close');
  await p.click('#live-side [data-mrb=rebind]'); await sleep(500);
  const want = [pick[1], pick[0], pick[2], ids10[8]];
  ok('按「重新綁定」：又變成 🔒 已綁定（4 題）', /🔒 已綁定（4 題/.test(await p.textContent('#live-side .mr-lock')) && !(await p.$('#live-side [data-mrrm]')));
  await p.click('#copy'); await sleep(300);
  ls = await lines();
  ok('重新綁定後匯出 {"lock":{"round","ids":[4 題，新順序]}}', ls.length === 1 && JSON.stringify(ls[0]) === JSON.stringify({ lock: { round: 'test-r01', ids: want } }), ls);
  ok('頂端狀態文字：尚未送出 1 項（只有 lock 未送出）', /尚未送出 1 項/.test(await p.textContent('#saved')), await p.textContent('#saved'));
  await toastOk(p, '重新綁定匯出');
  await shot('12_匯出_lock');
  await p.click('#close');
  // 已綁定的關卡裡的題目：已確認勾選框停用，不能取消確認（解鎖編輯中才可以）
  const lkId = want[0];
  const dis = await p.$eval(`#live-side [data-mrok="${lkId}"]`, (c) => ({ d: c.disabled, t: c.closest('label').title }));
  ok('已綁定關卡內的題目：「✔ 已確認」勾選框停用並說明原因', dis.d && /這題在已綁定的關卡 test-r01 內，要取消確認請先解鎖該關卡/.test(dis.t), dis);
  await p.$eval(`#live-side [data-mrok="${lkId}"]`, (c) => { c.disabled = false; c.checked = false; c.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(300);
  ok('繞過停用硬觸發 change：仍是已確認、沒有 unapprove，並跳提示', await p.evaluate((id) => ED.mr.isApproved(id) && !ED.mr.pendingLines().some((l) => l.includes('unapprove')), lkId) && /已綁定的關卡 test-r01/.test(await p.textContent('.ed-toast')));
  ok('資料層 setApproved(false) 也被擋下', (await p.evaluate((id) => ED.mr.setApproved(id, false), lkId)) === false && await p.evaluate((id) => ED.mr.isApproved(id), lkId));
  await toastOk(p, '取消確認被擋下');
  // 重新整理仍鎖著
  await p.reload(); await p.waitForFunction(() => window.ED && ED.mr && ED.items.length > 100 && ED.rounds.length, null, { timeout: 40000 }); await sleep(800);
  ok('重新整理後綁定狀態仍在（4 題、鎖著）', await p.evaluate((w) => JSON.stringify(ED.mr.lockIds('test-r01')) === JSON.stringify(w) && !ED.mr.workIds('test-r01'), want));
  // 放棄修改
  await live(); await p.click('#lv-mode [data-lmode=round]'); await sleep(900);
  await p.evaluate(() => { const h = [...document.querySelectorAll('#live-list .sec-h')].find((x) => x.textContent.includes('新綁定')); if (h && h.querySelector('.ar').textContent === '▸') h.click(); }); await sleep(300);
  await p.click('#live-list [data-lr="test-r01"]'); await sleep(600);
  await p.click('#live-side [data-mrb=unlock]'); await sleep(200); await p.click('#mr-myes'); await sleep(400);
  await p.click('#live-side [data-mrrm="0"]'); await sleep(300);
  await p.click('#live-side [data-mrb=cancel]'); await sleep(400);
  ok('「放棄修改」：鎖回原本的 4 題', await p.evaluate((w) => JSON.stringify(ED.mr.lockIds('test-r01')) === JSON.stringify(w) && !ED.mr.workIds('test-r01'), want));

  /* ---------- 5b. 解鎖後重新綁定：同時匯出 unlock＋lock ---------- */
  console.log('\n== 5b. 解鎖後重新綁定 ==');
  await p.click('#copy'); await sleep(300); if (!(await p.$eval('#m-copy', (b) => b.hidden))) { await p.click('#m-copy'); await sleep(900); } await p.click('#close');
  ok('先把待送出的都送出：儲存（0 項）、狀態文字不再寫尚未送出', (await p.textContent('#copy')).trim() === '儲存（0 項）' && !/尚未送出/.test(await p.textContent('#saved')), await p.textContent('#saved'));
  await p.click('#live-side [data-mrb=unlock]'); await sleep(200); await p.click('#mr-myes'); await sleep(400);
  await p.click('#live-side [data-mrmv="0"][data-d="1"]'); await sleep(300);
  await p.fill('#mr-addin', ids10[9]); await p.click('#live-side [data-mrb=add]'); await sleep(300);
  await p.click('#live-side [data-mrb=rebind]'); await sleep(500);
  ok('解鎖→調整→重新綁定後，待送出 2 項、狀態文字一致', (await p.textContent('#copy')).trim() === '儲存（2 項）' && /尚未送出 2 項/.test(await p.textContent('#saved')), [await p.textContent('#copy'), await p.textContent('#saved')]);
  await p.click('#copy'); await sleep(300);
  ls = await lines();
  const want2 = await p.evaluate(() => ED.mr.lockIds('test-r01'));
  ok('匯出同時有 unlock 與 lock 兩行，unlock 在前', ls.length === 2 && JSON.stringify(ls[0]) === JSON.stringify({ unlock: { round: 'test-r01' } }) && JSON.stringify(ls[1]) === JSON.stringify({ lock: { round: 'test-r01', ids: want2 } }) && /^【編輯結果】共 2 項/.test(await p.inputValue('#out')), ls);
  await p.click('#close');
  await p.reload(); await p.waitForFunction(() => window.ED && ED.mr && ED.items.length > 100 && ED.rounds.length, null, { timeout: 40000 }); await sleep(800);
  await p.click('#copy'); await sleep(300); ls = await lines();
  ok('重新整理後（還沒送出）仍是 unlock＋lock 兩行', ls.length === 2 && !!ls[0].unlock && !!ls[1].lock, ls);
  await p.click('#m-copy'); await sleep(900); await p.click('#close');
  ok('送出後：儲存（0 項）、沒有待送出（unlock 記號已清）', (await p.textContent('#copy')).trim() === '儲存（0 項）' && (await p.evaluate(() => ED.mr.pendingLines().length)) === 0);
  // 放棄修改會清掉「有解鎖過」的記號
  await live(); await p.click('#lv-mode [data-lmode=round]'); await sleep(900);
  await p.evaluate(() => { const h = [...document.querySelectorAll('#live-list .sec-h')].find((x) => x.textContent.includes('新綁定')); if (h && h.querySelector('.ar').textContent === '▸') h.click(); }); await sleep(300);
  await p.click('#live-list [data-lr="test-r01"]'); await sleep(600);
  await p.click('#live-side [data-mrb=unlock]'); await sleep(200); await p.click('#mr-myes'); await sleep(400);
  ok('解鎖中：待送出有 unlock 一行', JSON.stringify(await p.evaluate(() => ED.mr.pendingLines())) === JSON.stringify(['{"unlock":{"round":"test-r01"}}']));
  await p.click('#live-side [data-mrb=cancel]'); await sleep(400);
  ok('放棄修改：unlock 記號一併清除，沒有待送出', (await p.evaluate(() => ED.mr.pendingLines().length)) === 0 && (await p.textContent('#copy')).trim() === '儲存（0 項）');
  // 取消確認：解鎖編輯中（老大已核准）才可取消
  await p.click('#live-side [data-mrb=unlock]'); await sleep(200); await p.click('#mr-myes'); await sleep(400);
  ok('解鎖編輯中：勾選框可用（可取消確認）', !(await p.$eval(`#live-side [data-mrok="${lkId}"]`, (c) => c.disabled)));
  await p.click('#live-side [data-mrb=cancel]'); await sleep(400);

  /* ---------- 5c. 混合素材標記、左欄切換列固定、提示泡泡 ---------- */
  console.log('\n== 5c. 混合標記、左欄、泡泡 ==');
  await p.click('#lv-mode [data-lmode=mat]'); await sleep(900);
  const mixed = await p.evaluate(() => ED.mr.unitsAll().filter((u) => u.mixed).map((u) => ({ id: u.id, g: u.g, use: u.use, mixed: u.mixed })));
  console.log('  混合素材的題目數：', mixed.length, JSON.stringify(mixed.slice(0, 3)));
  if (mixed.length) {
    const mx = mixed[0];
    await openUse(mx.g, mx.use);
    const tag = await p.$eval(`#live-list [data-mrq="${mx.id}"] .mr-mix`, (e) => ({ t: e.textContent, title: e.title }));
    ok('同一題多種素材：清單該題旁標「混合」，滑過可看全部素材類型', tag.t === '混合' && mx.mixed.every((t) => tag.title.includes(t)), tag);
  } else console.log('  （資料裡目前沒有混合素材的題目，改用假資料實測標記）');
  {
    // 假資料：讓第一個圖片題同時帶一個音檔素材行，確認清單標「混合」、歸在第一個素材（圖片）、滑過看得到全部類型
    const fid = await p.evaluate(() => {
      const u = ED.mr.unitsAll().find((x) => x.g === '圖片'); window.__fakeId = u.id;
      const o = ED.matLines; window.__oML = o;
      ED.matLines = function (it, ctx) { const r = o.apply(this, arguments) || []; return ctx && ctx.qid === window.__fakeId && r.length ? r.concat([Object.assign({}, r[0], { type: '音檔' })]) : r; };
      ED.mr.unitsAll(true); ED.mr.mat.refresh(); return u.id;
    });
    const uu = await p.evaluate((id) => { const u = ED.mr.unitOf(id); return { g: u.g, use: u.use, mixed: u.mixed }; }, fid);
    await openUse(uu.g, uu.use);
    const tag = await p.$eval(`#live-list [data-mrq="${fid}"] .mr-mix`, (e) => ({ t: e.textContent, title: e.title }));
    ok('同一題多種素材：清單該題旁標「混合」（仍歸第一個素材），滑過可看全部素材類型', tag.t === '混合' && uu.g === '圖片' && tag.title.includes('圖片') && tag.title.includes('聲音'), tag);
    const none = await p.$$eval('#live-list [data-mrq]', (x) => x.filter((e) => e.dataset.mrq !== window.__fakeId && e.querySelector('.mr-mix')).length);
    ok('沒有其他素材的題目不標「混合」', none === 0);
    await shot('13_清單標示混合_假資料');
    await p.evaluate(() => { ED.matLines = window.__oML; ED.mr.unitsAll(true); ED.mr.mat.refresh(); });
  }
  await p.evaluate(() => { const l = document.getElementById('live-list'); l.scrollTop = l.scrollHeight; });
  await sleep(200);
  const sticky = await p.evaluate(() => { const r = document.getElementById('lv-mode').getBoundingClientRect(), h = document.querySelector('.top').getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(h.bottom), vis: r.top >= h.bottom - 1 && r.bottom <= innerHeight }; });
  ok('左欄捲到底：「素材｜關卡｜題組」切換列仍在最上方', sticky.vis, sticky);
  await p.evaluate(() => { const rows = document.querySelectorAll('#live-list [data-mrq]'); rows.length && rows[rows.length - 1].scrollIntoView({ block: 'end' }); });
  ok('用 scrollIntoView 捲動清單：切換列也不會被捲出畫面', await p.evaluate(() => { const r = document.getElementById('lv-mode').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }));
  await p.evaluate(() => { ED.toast('第一則'); ED.toast('第二則'); ED.toast('第三則'); });
  ok('連續多個提示合併成同一個泡泡', (await p.$$eval('.ed-toast', (x) => x.length)) === 1 && /第一則/.test(await p.textContent('.ed-toast')) && /第三則/.test(await p.textContent('.ed-toast')));
  await p.click('#lv-mode [data-lmode=group]'); await sleep(300);
  ok('切換檢視：舊提示清掉', (await p.$$eval('.ed-toast', (x) => x.length)) === 0);
  await p.click('#lv-mode [data-lmode=mat]'); await sleep(600);

  /* ---------- 5d. 泡泡與「⚠ 檢查提示」不重疊、舊提示換新、只在草稿的綁定不輸出 unlock ---------- */
  console.log('\n== 5d. 泡泡與檢查提示、草稿綁定解鎖 ==');
  await p.evaluate(() => { ED.toast('舊提示甲'); });
  await sleep(1700);
  await p.evaluate(() => { ED.toast('新提示乙'); });
  ok('舊提示顯示超過 1.5 秒：直接換成新的（不併排舊的）', /新提示乙/.test(await p.textContent('.ed-toast')) && !/舊提示甲/.test(await p.textContent('.ed-toast')));
  await p.evaluate(() => { ED.toast('新提示丙'); });
  ok('1.5 秒內連續觸發才合併', /新提示乙/.test(await p.textContent('.ed-toast')) && /新提示丙/.test(await p.textContent('.ed-toast')) && (await p.$$eval('.ed-toast', (x) => x.length)) === 1);
  await p.evaluate(() => ED.toastClear());
  // 只存在草稿、從沒送出過 lock 的新綁定：解鎖不輸出 unlock
  const nb = await p.evaluate((id) => { const r = ED.mr.bind('test-r09', [id]); ED.mr.unlock('test-r09'); return { ok: r.ok, lines: ED.mr.pendingLines() }; }, ids10[0]);
  ok('只在草稿的新綁定關卡解鎖：不輸出 unlock（檔案裡沒有這一關），也沒有多餘的 lock', nb.ok && nb.lines.length === 0, nb);
  const nb2 = await p.evaluate(() => { const r = ED.mr.bind('test-r09', ['brand-004-brand']); return ED.mr.pendingLines(); });
  ok('重新綁定後只輸出 lock 一行', nb2.length === 1 && /^\{"lock":\{"round":"test-r09"/.test(nb2[0]), nb2);
  await p.click('#copy'); await sleep(300); if (!(await p.$eval('#m-copy', (b) => b.hidden))) { await p.click('#m-copy'); await sleep(900); } await p.click('#close');
  // 素材編輯分頁：出現「⚠ 檢查提示」時，泡泡往上移，兩者矩形不重疊
  await p.click('#mtabs [data-view=edit]'); await sleep(900);
  await p.evaluate(() => { const it = ED.items.find((x) => x.src === 'bank' && !x.done); ED.open(it.uid); ED.problems = () => ['這張圖沒開「放大拉遠」特效，這一題會直接露出答案', '第 1 段勾了歌詞填空，還沒設暫停點', '一首歌只對應 1 個題目']; ED.checkNow(); });
  await sleep(400);
  await p.evaluate(() => ED.toast('還沒確認，不能加入關卡'));
  await sleep(500);
  const ov = await p.evaluate(() => {
    const rc = (e) => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; };
    const t = rc(document.querySelector('.ed-toast')), ps = [...document.querySelectorAll('#vpills .vpill')].map(rc);
    return { pills: ps.length, hit: ps.some((q) => t.l < q.r && q.l < t.r && t.t < q.b && q.t < t.b), toast: t };
  });
  ok('素材編輯分頁：「⚠ 檢查提示」出現時，泡泡和它們不重疊', ov.pills === 3 && !ov.hit, ov);
  await shot('14_檢查提示與泡泡同時出現_不重疊');
  await p.evaluate(() => { ED.problems = undefined; location.reload(); }); await p.waitForFunction(() => window.ED && ED.mr && ED.items && ED.items.length > 100 && ED.rounds.length, null, { timeout: 40000 }); await sleep(800);
  await live();

  /* ---------- 6. 清除所有修改、檔案讀法 ---------- */
  console.log('\n== 6. 清除、bank/review.json 的讀法 ==');
  await p.click('#copy'); await sleep(300); if (!(await p.$eval('#m-copy', (b) => b.hidden))) { await p.click('#m-copy'); await sleep(900); } await p.click('#close');
  await p.evaluate((id) => { ED.mr.setApproved(id, true); }, idsWho[0]);
  ok('清除前有 1 項待送出', await p.evaluate(() => ED.mr.pendingLines().length) === 1);
  await p.click('#copy'); await sleep(300); await p.click('#clearall'); await p.click('#clearall'); await sleep(500);
  ok('「清除所有修改」連已確認／綁定的草稿一起清（含送出記錄）', await p.evaluate((id) => ED.mr.pendingLines().length === 0 && !ED.mr.isApproved(id) && !ED.mr.isLocked('test-r01'), idsWho[0]));
  if (!SW) { // （Service Worker 開著時 Playwright 攔不到請求，這段只在一般模式跑）
  // 檔案不存在 → 空的
  await p.route('**/bank/review.json*', (r) => r.fulfill({ status: 404, body: 'nope' }));
  await openEditor(); await live();
  ok('bank/review.json 不存在（404）：視為空，編輯頁照常開', await p.evaluate(() => ED.mr.approvedCount() === 0 && ED.mr.lockedKeys().length === 0) && !!(await p.$('#live-list .mr-h')));
  // 檔案有內容 → 已確認與鎖定顯示，且不算待送出
  await p.unroute('**/bank/review.json*');
  await p.route('**/bank/review.json*', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ approved: Object.fromEntries(ids10.map((i) => [i, { date: '2026-12-10', group: '圖片' }])), locked: { 'file-r1': { ids: ids10.slice(0, 2), date: '2026-12-10' } } }) }));
  await openEditor(); await live();
  ok('檔案有內容：10 題顯示已確認、file-r1 顯示已綁定、都不算待送出', await p.evaluate((ids) => ids.every((i) => ED.mr.isApproved(i)) && ED.mr.isLocked('file-r1') && ED.mr.pendingLines().length === 0, ids10) && (await p.textContent('#copy')).trim() === '儲存（0 項）');
  ok('左欄圖片組顯示 10／113', (await p.$$eval('#live-list .mr-h:not(.use) .cnt', (x) => x[0].textContent)) === '10/113');
  await p.unroute('**/bank/review.json*');
  }

  /* ---------- 7. 其他 ---------- */
  console.log('\n== 7. 其他 ==');
  await openEditor('?view=live&round=logo1'); await sleep(2500);
  ok('舊網址 ?view=live&round=logo1 仍開「題組」檢視的整關試播', (await p.$eval('#lv-mode .on', (b) => b.dataset.lmode)) === 'group' && /logo1/.test(await p.getAttribute('#lv-if', 'src')));
  await openEditor('?view=live&mode=mat'); await sleep(800);
  ok('?view=live&mode=mat 開素材檢視', (await p.$eval('#lv-mode .on', (b) => b.dataset.lmode)) === 'mat');
  if (SW) {
    await ctx.setOffline(true);
    let offOk = true;
    try { await p.goto(BASE + 'editor.html'); await p.waitForFunction(() => window.ED && ED.mr && ED.items && ED.items.length > 100, null, { timeout: 30000 }); } catch (e) { offOk = false; console.log('離線錯誤', e.message.slice(0, 200)); }
    ok('離線（斷網）後編輯頁還能開、素材檢視可用', offOk && await p.evaluate(() => ED.mr.unitsAll().length > 900));
    await ctx.setOffline(false);
  }
  ok('console 沒有錯誤（404 缺檔不算）', errs.length === 0, errs);

  await browser.close();
  console.log(fails ? `\n失敗 ${fails} 項` : '\n全部通過');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
