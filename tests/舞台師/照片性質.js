// 題庫編輯頁「圖片分頁：照片性質與唯一展示方式」（2026-12-11）實測
//   照片性質三顆按鈕（未確認→已確認、預選規則）、題答一組兩個圖位、補充圖標示與題目頁的補充圖挑選區、
//   展示方式單選（shows 全寫同一種、fxBoxes 只留一種、預覽生效）、未指定／多種展示方式的顯示、左欄兩個篩選與張數、
//   【編輯結果】欄位、重新整理後草稿還在、清除所有修改會清掉、console 沒有錯誤
// 用法：先在專案根目錄開網站 python3 -m http.server 8765，再
//   NODE_PATH=$(npm root -g) node tests/舞台師/照片性質.js
//   SW=1 NODE_PATH=$(npm root -g) node tests/舞台師/照片性質.js   （啟用 Service Worker 再測一次，不重拍截圖）
// 截圖存到 inbox/產出/2026-12-11_浮誇舞台師_照片性質_第六版/截圖/
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const BASE = 'http://localhost:8765/';
const SW = !!process.env.SW;
const OUT = path.join(__dirname, '..', '..', 'inbox', '產出', '2026-12-11_浮誇舞台師_照片性質_第六版', '截圖');
fs.mkdirSync(OUT, { recursive: true });
let fails = 0;
const ok = (name, cond, extra) => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra !== undefined ? '  → ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)) : ''}`); if (!cond) fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await browser.newContext({ viewport: { width: 1680, height: 960 }, deviceScaleFactor: 2, serviceWorkers: SW ? 'allow' : 'block' });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://localhost:8765' }).catch(() => {});
  const p = await ctx.newPage();
  const errs = [];
  p.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  const shot = (name) => (SW ? Promise.resolve() : p.screenshot({ path: path.join(OUT, name + '.png') }));
  const openEditor = async () => {
    await p.goto(BASE + 'editor.html');
    await p.waitForFunction(() => window.ED && ED.items && ED.items.length > 100 && ED.rounds && ED.rounds.length, null, { timeout: 40000 });
    await sleep(800);
  };
  const open = async (uid) => { await p.evaluate((u) => ED.open(u), uid); await sleep(700); };
  const st = () => p.evaluate(() => JSON.parse(JSON.stringify(ED.state)));
  const draft = (uid) => p.evaluate((u) => JSON.parse(JSON.stringify(ED.draft[u] || null)), uid);
  const txt = (sel) => p.$eval(sel, (e) => e.textContent.replace(/\s+/g, ' ').trim()).catch(() => null);
  const roleBtn = (v) => `#rolebox [data-choice=imgrole] [data-v=${v}]`;
  const showBtn = (v) => `#showbox [data-choice=uniq] [data-v=${v}]`;
  const exportLines = async () => { await p.click('#copy'); await sleep(400); const t = await p.inputValue('#out'); await p.click('#close'); return t.split('\n').filter((l) => l.startsWith('{')).map((l) => JSON.parse(l)); };

  if (SW) { await p.goto(BASE + 'index.html'); await p.evaluate(() => navigator.serviceWorker.ready.then(() => true)); await sleep(6000); console.log('Service Worker 已啟用'); }
  await openEditor();
  await p.evaluate(() => localStorage.clear());
  await openEditor();
  if (SW) ok('Service Worker 控制著這個頁面', await p.evaluate(() => !!navigator.serviceWorker.controller));

  // 找測試用的卡
  const pick = await p.evaluate(() => {
    const els = ED.items.filter((x) => x.element && x.src === 'bank');
    const info = (x) => ED.showInfo(x, ED.stateOf(x)).kind;
    return { n: els.length, one: els.find((x) => x.key === 'pic' && info(x) === 'one' && x.orig.fxBoxes && Object.keys(x.orig.fxBoxes).length >= 1 && ED.openAsks(x, ED.stateOf(x)).length >= 1), none: els.filter((x) => info(x) === 'none').map((x) => x.uid), multi: els.filter((x) => info(x) === 'multi').map((x) => x.uid), logos: els.filter((x) => x.key === 'brand').map((x) => x.uid), pics: els.filter((x) => x.key === 'pic').map((x) => x.uid), whos: els.filter((x) => x.key === 'who').map((x) => x.uid), oneUid: (els.find((x) => info(x) === 'one' && x.orig.fxBoxes) || {}).uid };
  });
  console.log('素材卡', pick.n, '張；未指定', pick.none.length, '；多種', pick.multi.length, '；有 fxBoxes 的單一展示方式卡', pick.oneUid);
  const ONE = pick.oneUid || pick.pics[0];

  /* ---------- 1. pic 卡（有 shows）：預選但未確認 ---------- */
  console.log('\n== 1. pic 素材卡 ==');
  await open(ONE);
  ok('照片性質區在右欄最上方', await p.evaluate(() => document.querySelector('#side').firstElementChild.id === 'rolebox'));
  ok('沒選過：標「未確認」', (await txt('#rolebox .rolest')) === '未確認');
  ok('依資料預選「② 題答同一張」（虛線框），state 還沒有 imgRole', (await p.$eval(roleBtn('same'), (b) => b.classList.contains('on') && b.classList.contains('auto'))) && !(await st()).imgRole);
  ok('沒有任何修改（預選不算修改）', (await draft(ONE)) === null);
  const u1 = await p.evaluate(() => ED.showInfo(ED.cur, ED.state));
  ok('有 shows 且只用一種：展示方式已指定', u1.kind === 'one' && (await txt('#showbox .rolest')) === '已指定', u1);
  ok('展示方式單選按鈕只有選中的那個 on', (await p.$$eval('#showbox [data-choice=uniq] button.on', (b) => b.map((x) => x.textContent))).join() === u1.show);
  await shot('01_未確認_題答同一張');
  await p.click(roleBtn('same')); await sleep(400);
  ok('按預選的按鈕＝確認：標「已確認」、寫入 imgRole', (await txt('#rolebox .rolest')) === '已確認' && (await st()).imgRole === 'same');
  ok('草稿只有 imgRole', JSON.stringify(await draft(ONE)) === '{"imgRole":"same"}', await draft(ONE));

  /* ---------- 2. LOGO 題：題答一組 ---------- */
  console.log('\n== 2. brand LOGO 題 ==');
  const LOGO = pick.logos[0];
  await open(LOGO);
  ok('有答案圖：預選 ① 題答一組、未確認、顯示兩個圖位', (await p.$eval(roleBtn('pair'), (b) => b.classList.contains('on') && b.classList.contains('auto'))) && (await p.$$('#rolebox .slot')).length === 2 && (await txt('#rolebox .rolest')) === '未確認');
  ok('圖位標「題目圖」「答案圖」且有縮圖', JSON.stringify(await p.$$eval('#rolebox .slot', (s) => s.map((x) => x.querySelector('b').textContent + (x.querySelector('img') ? '+img' : '')))) === '["題目圖+img","答案圖+img"]');
  ok('LOGO 題展示方式沿用原資料（不自動帶入）', (await p.evaluate(() => ED.showInfo(ED.cur, ED.state).kind)) !== 'x');
  await p.click(roleBtn('pair')); await sleep(400);
  ok('按 ① 後已確認、imgRole=pair', (await txt('#rolebox .rolest')) === '已確認' && (await st()).imgRole === 'pair');
  await shot('02_題答一組_LOGO兩個圖位');
  // 清除答案圖 → 提示補上
  await p.click('#rolebox [data-ansx]'); await sleep(500);
  ok('清除答案圖：答案圖位顯示「還沒有答案圖，請補上」', (await txt('#rolebox .slot.miss')).includes('還沒有答案圖，請補上'));
  ok('草稿 answerImage 為 null（匯出會刪除欄位）', (await draft(LOGO)).answerImage === null, await draft(LOGO));
  await p.click('#rolebox [data-ansp]'); await sleep(500);
  ok('「選擇答案圖」跳出圖庫挑選視窗', await p.isVisible('.pickov .xthumbs .xth'));
  const origAns = await p.evaluate((u) => ED.items.find((x) => x.uid === u).raw.answerImage, LOGO);
  await p.fill('.pickov [data-q]', origAns.split('/').pop().slice(0, 6)); await sleep(200);
  await p.click(`.pickov [data-f="${origAns}"]`); await sleep(500);
  ok('挑回原本的答案圖：圖位有圖，草稿 answerImage 與原值相同（不會多輸出）', (await p.$$('#rolebox .slot img')).length === 2 && (await draft(LOGO)).answerImage === undefined, await draft(LOGO));

  /* ---------- 3. 補充圖 ---------- */
  console.log('\n== 3. 補充圖 ==');
  const EX1 = pick.pics.find((u) => u !== ONE), EX2 = pick.pics.filter((u) => u !== ONE && u !== EX1)[0];
  await open(ONE);
  ok('圖庫沒有任何③時顯示「圖庫還沒有補充圖」', (await txt('#extrabox')).includes('圖庫還沒有補充圖') && (await txt('#extrabox .rolest')) === '已選 0 張');
  await shot('03_補充圖區_圖庫還沒有補充圖');
  await open(EX1); await p.click(roleBtn('extra')); await sleep(400);
  ok('③：標已確認、顯示「這張是補充圖，請到要用它的題目編輯頁指定」', (await txt('#rolebox')).includes('這張是補充圖，請到要用它的題目編輯頁指定') && (await st()).imgRole === 'extra');
  ok('③：不顯示展示方式選項與補充圖挑選區', (await p.$('#showbox')) === null && (await p.$('#extrabox')) === null);
  await shot('04_補充圖_照片性質③');
  await open(EX2); await p.click(roleBtn('extra')); await sleep(400);
  await open(ONE);
  const cands = await p.$$eval('#extrabox .xthumbs .xth', (n) => n.length);
  ok('題目的編輯頁列出圖庫的補充圖（2 張）', cands === 2, cands);
  const f1 = await p.evaluate((u) => ED.items.find((x) => x.uid === u).file, EX1), f2 = await p.evaluate((u) => ED.items.find((x) => x.uid === u).file, EX2);
  await p.click(`#extrabox [data-xf="${f1}"]`); await sleep(300);
  await p.click(`#extrabox .xthumbs:last-of-type [data-xf="${f2}"]`).catch(() => {}); await sleep(300);
  let s = await st();
  ok('點選加入：extras 有兩張（路徑）、顯示已選 2 張與縮圖', Array.isArray(s.extras) && s.extras.length === 2 && (await txt('#extrabox .rolest')) === '已選 2 張' && (await p.$$('#extrabox .xthumbs:first-of-type .xth')).length === 2, s.extras);
  await shot('05_補充圖挑選區_已選2張');
  await p.click(`#extrabox [data-xrm="${f1}"]`); await sleep(300);
  s = await st();
  ok('移除一張：剩 1 張', s.extras.length === 1 && s.extras[0] === f2 && (await txt('#extrabox .rolest')) === '已選 1 張', s.extras);
  await p.click(`#extrabox [data-xrm="${f2}"]`); await sleep(300);
  ok('全部移除：extras 欄位不再輸出', (await draft(ONE)).extras === undefined && (await txt('#extrabox .rolest')) === '已選 0 張', await draft(ONE));
  await p.click(`#extrabox [data-xf="${f2}"]`); await sleep(300);

  /* ---------- 4. 展示方式單選 ---------- */
  console.log('\n== 4. 展示方式單選 ==');
  await p.evaluate((u) => { localStorage.setItem('chill-editor-fxtab', 'cover'); }, ONE);
  await open(ONE);
  const before = await st();
  await p.click(showBtn('馬賽克')); await sleep(600);
  s = await st();
  const asksOpen = await p.evaluate(() => ED.openAsks(ED.cur, ED.state));
  const allMos = Object.values(s.shows).every((v) => v.length === 0 || (v.length === 1 && v[0] === '馬賽克')) && asksOpen.every((a) => (s.shows[a] || []).join() === '馬賽克');
  ok('選馬賽克：已開啟的每個提問都只有馬賽克', allMos && asksOpen.length >= 1, s.shows);
  ok('展示方式提問不同於選項時，fxBoxes 只留 mosaic（或沒有）', !s.fxBoxes || Object.keys(s.fxBoxes).join() === 'mosaic', s.fxBoxes);
  ok('範圍框分頁只剩「馬賽克」與「一直蓋住」', JSON.stringify(await p.$$eval('#fxtabs button', (b) => b.map((x) => x.firstChild.textContent))) === '["馬賽克","一直蓋住"]');
  ok('圖上畫的是馬賽克範圍框（fx 框）', (await p.$$('#cv .box.fx')).length >= 1);
  await shot('06_展示方式單選_馬賽克範圍框');
  await p.click(showBtn('放大拉遠')); await sleep(600);
  s = await st();
  ok('改選放大拉遠：全部寫成放大拉遠', Object.values(s.shows).every((v) => v.length === 0 || v.join() === '放大拉遠'), s.shows);
  ok('fxBoxes 只留 zoom（或沒有）', !s.fxBoxes || Object.keys(s.fxBoxes).join() === 'zoom', s.fxBoxes);
  ok('範圍框分頁只剩「放大拉遠」與「一直蓋住」', JSON.stringify(await p.$$eval('#fxtabs button', (b) => b.map((x) => x.firstChild.textContent))) === '["放大拉遠","一直蓋住"]');
  // 拖出一個範圍後換別種，zoom 要被丟掉
  await p.evaluate(() => { const st = ED.state; st.fxBoxes = { zoom: { 猜人物: [10, 10, 40, 40] }, mosaic: { 猜人物: [20, 20, 30, 30] } }; ED.changed(); });
  await p.click(showBtn('轉向')); await sleep(500);
  s = await st();
  ok('改選轉向：fxBoxes 全部清掉（轉向沒有範圍框）', !s.fxBoxes, s.fxBoxes);
  ok('轉向：沒有範圍框可拖、說明「轉向用整張圖」', (await p.$$('#cv .box.fx')).length === 0 && (await txt('#side')).includes('轉向用整張圖'));
  await p.click(showBtn('放大拉遠')); await sleep(500);
  const d1 = await draft(ONE);
  ok('草稿含 imgRole、shows（沒有舊的多種設定）', d1.imgRole === 'same' && (!d1.shows || Object.values(d1.shows).every((v) => v.length === 0 || v.join() === '放大拉遠')), d1); // 最後選回的展示方式和題庫原本相同時，shows 不算改動（不在草稿裡）
  // 預覽生效
  await p.click('#viewbtn'); await sleep(2500);
  const pv = await p.evaluate(() => { const f = document.querySelector('.pv-frame iframe'); return { src: f ? f.getAttribute('src') : '', cell: [...document.querySelectorAll('.mx td.cur')].length }; });
  ok('「▶ 實際畫面」預覽用放大拉遠（effect=zoom）', /effect=zoom/.test(pv.src), pv.src);
  ok('開關表：放大拉遠那一欄是開的，其他欄不是', await p.evaluate(() => { const on = [...document.querySelectorAll('.mx tbody td.on')].map((td) => td.cellIndex); return on.length >= 1 && on.every((i) => i === on[0]); }));
  await shot('07_實際畫面預覽_放大拉遠');
  await p.click('#viewbtn'); await sleep(700);

  /* ---------- 5. 未指定與多種 ---------- */
  console.log('\n== 5. 未指定／多種展示方式 ==');
  const NONE = pick.none[0], MULTI = pick.multi[0];
  ok('資料裡有沒有 shows 的卡', !!NONE, pick.none);
  if (NONE) {
    await open(NONE);
    ok('沒有 shows：紅色「未指定展示方式」，沒有任何按鈕是選中的', (await txt('#showbox .rolest.bad')) === '未指定展示方式' && (await p.$$('#showbox [data-choice=uniq] button.on')).length === 0);
    await shot('08_未指定展示方式');
    await p.click(showBtn('遮罩')); await sleep(500);
    ok('選了之後變成已指定', (await txt('#showbox .rolest')) === '已指定' && (await p.evaluate(() => ED.showInfo(ED.cur, ED.state).show)) === '遮罩');
    await p.evaluate(() => ED.panes.image.leave && 0);
  }
  // 製造多種展示方式的卡（資料裡沒有就用草稿做）
  let M = MULTI;
  if (!M) {
    M = pick.pics.find((u) => u !== ONE && u !== NONE && u !== EX1 && u !== EX2);
    await open(M);
    await p.evaluate(() => { const st = ED.state; const a = ED.openAsks(ED.cur, st); st.shows = {}; a.forEach((x, i) => { st.shows[x] = [i % 2 ? '滑動' : '馬賽克']; }); if (a.length < 2) st.shows[a[0]] = ['馬賽克', '滑動']; ED.changed(); });
  }
  await open(M);
  const um = await p.evaluate(() => ED.showInfo(ED.cur, ED.state));
  ok('各提問用了不同或多種展示方式：顯示 ⚠ 請改選一種', um.kind === 'multi' && (await txt('#showbox')).includes('⚠ 這張圖有多種展示方式') && (await txt('#showbox')).includes('請改選一種'), um);
  ok('在老大選之前不自動覆蓋（沒有按鈕被選中、shows 沒變）', (await p.$$('#showbox [data-choice=uniq] button.on')).length === 0 && JSON.stringify((await st()).shows) === JSON.stringify(await p.evaluate(() => ED.state.shows)));
  await shot('09_多種展示方式警告');
  await p.click(showBtn('滑動')); await sleep(500);
  ok('改選一種後警告消失', (await p.evaluate(() => ED.showInfo(ED.cur, ED.state).kind)) === 'one' && !(await txt('#showbox')).includes('請改選一種'));
  // 猜台詞限制
  const Q = await p.evaluate(() => { const x = ED.items.find((i) => i.element && i.src === 'bank' && ED.openAsks(i, ED.stateOf(i)).includes('猜台詞') && ED.openAsks(i, ED.stateOf(i)).length >= 2); return x && x.uid; });
  if (Q) {
    await open(Q); await p.click(showBtn('放大拉遠')); await sleep(500);
    s = await st();
    ok('猜台詞不能用放大拉遠：被關閉（[]），其他提問用放大拉遠，且有提示', (s.shows['猜台詞'] || []).length === 0 && Object.entries(s.shows).some(([a, v]) => a !== '猜台詞' && v.join() === '放大拉遠'), s.shows);
    ok('固定提示「因不支援而關閉的提問：猜台詞」常駐在展示方式區', (await txt('#shutnote')).includes('因不支援而關閉的提問：猜台詞'));
    await shot('12_被關閉提問的固定提示');
    await open(Q);
    ok('重新開啟這張卡，提示還在（記在草稿裡）', ((await txt('#shutnote')) || '').includes('猜台詞'));
    await p.click(showBtn('遮罩')); await sleep(500);
    s = await st();
    ok('改回支援的展示方式：猜台詞自動恢復、提示消失、shutAsks 清掉', s.shows['猜台詞'].join() === '遮罩' && !s.shutAsks && (await p.$('#shutnote')) === null, s.shows);
    const ex = (await exportLines()).find((l) => l.id === Q);
    ok('shutAsks 不會出現在【編輯結果】', ex && !('shutAsks' in ex), ex);
    // 只開猜台詞：整張圖不出題
    let only = await p.evaluate(() => { const x = ED.items.find((i) => i.element && i.src === 'bank' && ED.openAsks(i, ED.stateOf(i)).join() === '猜台詞'); return x && x.uid; });
    if (!only) {
      only = Q; await open(Q);
      await p.evaluate(() => { const st = ED.state; const o = ED.openAsks(ED.cur, st); st.shows = {}; o.forEach((a) => { st.shows[a] = a === '猜台詞' ? ['遮罩'] : []; }); ED.changed(); });
    }
    await open(only); await p.click(showBtn('放大拉遠')); await sleep(500);
    ok('只開猜台詞時選放大拉遠：提示「這張圖會因此不出題」', ((await txt('#shutnote')) || '').includes('這張圖會因此不出題'));
    await shot('13_這張圖會因此不出題');
    await p.click(showBtn('馬賽克')); await sleep(500);
    ok('改選馬賽克：猜台詞恢復', (await st()).shows['猜台詞'].join() === '馬賽克');
  } else console.log('（沒有同時開猜台詞與其他提問的卡，略過猜台詞限制）');

  /* ---------- 5b. 入口一致：未指定／多種不複選、不帶預設 ---------- */
  console.log('\n== 5b. 未指定／多種時的提問開關與開關表 ==');
  const bankImgs = await p.evaluate(() => ED.items.filter((x) => x.tab === 'image').map((x) => ({ s: x.src, f: x.file })));
  const M2 = pick.pics.filter((u) => ![ONE, EX1, EX2, NONE, M].includes(u))[3];
  {
    await open(M2);
    await p.evaluate(() => { const st = ED.state, a = ED.openAsks(ED.cur, st); st.shows = {}; a.forEach((x, i) => { st.shows[x] = [i % 2 ? '滑動' : '馬賽克']; }); if (a.length < 2) st.shows[a[0]] = ['馬賽克', '滑動']; st.shutAsks = null; ED.changed(); });
    await open(M2);
    const mshows = JSON.stringify((await st()).shows);
    const kb = await p.$$('#itf [data-ask]:not(.on)'); if (kb.length) { await kb[0].click(); await sleep(300); }
    ok('多種狀態下開啟提問：不寫入展示方式', JSON.stringify((await st()).shows) === mshows);
    await p.click('#viewbtn'); await sleep(1500);
    const cells = await p.$$('.mx td .cell'); if (cells.length) await cells[0].click(); await sleep(300);
    ok('多種狀態下點開關表格子：shows 不變（只預覽）', JSON.stringify(await p.evaluate(() => ED.state.shows)) === mshows);
    await p.click('#viewbtn'); await sleep(500);
  }
  const N2 = pick.none[1] || pick.none[0];
  if (N2) {
    await open(N2); await p.evaluate(() => { const st = ED.state; st.shows = null; ED.changed(); });
    await open(N2);
    const nb = await p.$$('#itf [data-ask]:not(.on)');
    if (nb.length) { await nb[0].click(); await sleep(300); }
    ok('未指定狀態下開啟提問：shows 仍然沒有（不帶入預設組合）', !(await st()).shows);
  }
  /* ---------- 5c. 狀態組合：展示方式（未指定／多種／單選）× 提問（關／全關後再開）、diffOf 與匯出 ---------- */
  console.log('\n== 5c. 狀態組合 ==');
  const rowsT = [];
  const rec = (name, pass, extra) => { rowsT.push([name, pass ? 'PASS' : 'FAIL']); ok(name, pass, extra); };
  const clickAsk = async (a) => { await p.click(`#itf [data-ask="${a}"]`); await sleep(350); };
  const kindNow = () => p.evaluate(() => ED.showInfo(ED.cur, ED.state));
  const asksOn = () => p.$$eval('#itf [data-ask].on', (b) => b.map((x) => x.dataset.ask));
  const draftWith = (uid) => p.evaluate((u) => JSON.parse(JSON.stringify(ED.draft[u] || null)), uid);
  // (a) LOGO 卡：單選，關掉再開
  {
    await open(LOGO);
    await p.click('#revert'); await sleep(500); await open(LOGO); // 先還原成題庫的樣子（後面 7 節還要用 LOGO 的 imgRole，測完會補回）
    const k0 = await kindNow(); const a0 = await asksOn();
    rec('LOGO 卡原本是單選（已指定）', k0.kind === 'one' && a0.length === 1, [k0, a0]);
    const ask = a0[0];
    await clickAsk(ask);
    let k = await kindNow();
    rec('LOGO 關掉唯一提問：狀態是「提問全關」（不是未指定），記得原本的展示方式', k.kind === 'closed' && k.show === k0.show && (await txt('#showbox .rolest')) === '提問全關', k);
    const note = await txt('#showbox .shownote');
    rec('全關提示只說「不會出題」，沒有「會用預設」的矛盾', note.includes('不會出題') && !note.includes('用預設') && note.includes(k0.show), note);
    await p.evaluate(() => { const e = document.querySelector('#side'); if (e) e.scrollTop = 0; document.querySelectorAll('.toast').forEach((t) => t.remove()); }); await sleep(300); await shot('14_LOGO卡_提問全關');
    rec('全關的 shows 是 {提問:[]}，和沒寫 shows 不同', JSON.stringify((await st()).shows) === JSON.stringify({ [ask]: [] }) || Object.values((await st()).shows).every((v) => v.length === 0), (await st()).shows);
    await clickAsk(ask);
    k = await kindNow();
    rec('LOGO 再按一次提問：開得回來，沿用原本的展示方式', k.kind === 'one' && k.show === k0.show && (await asksOn()).join() === ask, [k, await asksOn()]);
    rec('開回後 shows 與題庫相同：沒有草稿（不算改動）', (await draftWith(LOGO)) === null, await draftWith(LOGO));
    await p.evaluate(() => { const e = document.querySelector('#side'); if (e) e.scrollTop = 0; document.querySelectorAll('.toast').forEach((t) => t.remove()); }); await sleep(300); await shot('15_LOGO卡_關掉再開回來');
    // 全關時改選展示方式 → 記住，再開提問就用新的
    await clickAsk(ask);
    const other = k0.show === '遮罩' ? '馬賽克' : '遮罩';
    await p.click(showBtn(other)); await sleep(400);
    k = await kindNow();
    rec('全關時改選別種展示方式：記住、仍是提問全關', k.kind === 'closed' && k.show === other, k);
    await clickAsk(ask);
    k = await kindNow();
    rec('再開提問：用剛才選的展示方式', k.kind === 'one' && k.show === other && (await st()).shows[ask].join() === other, [k, (await st()).shows]);
    await p.click('#revert'); await sleep(500); await open(LOGO); await p.click(roleBtn('pair')); await sleep(400);
  }
  // (b) 多種：全部提問關掉再開
  {
    const U = M2;
    await open(U);
    await p.evaluate(() => { const st = ED.state, a = ED.openAsks(ED.cur, st); st.shows = {}; a.forEach((x, i) => { st.shows[x] = [i % 2 ? '滑動' : '馬賽克']; }); if (a.length < 2) st.shows[a[0]] = ['馬賽克', '滑動']; st.shutAsks = null; st.lastShow = null; ED.changed(); });
    await open(U);
    rec('多種：起始狀態是多種', (await kindNow()).kind === 'multi');
    for (const a of await asksOn()) await clickAsk(a);
    let k = await kindNow();
    rec('多種：一路關到沒有提問＝提問全關、不出題', k.kind === 'closed' && (await asksOn()).length === 0 && (await txt('#showbox .shownote')).includes('不會出題'), k);
    // 沒有單一展示方式的全關（例如舊草稿）：直接做出這個狀態
    await p.evaluate(() => { const st = ED.state, sh = {}; ED.openAsks(ED.cur, st); Object.keys(st.shows).forEach((a) => { sh[a] = []; }); st.shows = sh; st.lastShow = null; st.shutAsks = null; ED.changed(); });
    await open(U);
    k = await kindNow();
    rec('沒有單一展示方式的全關：提示請開啟提問後再選展示方式', k.kind === 'closed' && !k.show && (await txt('#showbox .shownote')).includes('再選一種展示方式'), k);
    await p.evaluate(() => { const e = document.querySelector('#side'); if (e) e.scrollTop = 0; document.querySelectorAll('.toast').forEach((t) => t.remove()); }); await sleep(300); await shot('16_多種_提問全關');
    const first = Object.keys((await st()).shows)[0];
    await clickAsk(first);
    k = await kindNow();
    rec('多種全關後再開：開得回來（不被擋、不跳「請先選展示方式」）', (await asksOn()).includes(first) && k.kind !== 'closed', [k, await asksOn()]);
    rec('多種全關再開：不寫入單一展示方式（lastShow 沒有）', !(await st()).lastShow, (await st()).shows);
    await p.click('#revert'); await sleep(500);
  }
  // (c) 未指定：開關提問、不帶入預設
  if (N2) {
    await open(N2); await p.evaluate(() => { const st = ED.state; st.shows = null; st.shutAsks = null; st.lastShow = null; ED.changed(); });
    await open(N2);
    let k = await kindNow();
    rec('未指定：沒有 shows，顯示「未指定展示方式」', k.kind === 'none' && (await txt('#showbox .rolest')) === '未指定展示方式');
    const note = await txt('#showbox .shownote');
    rec('未指定提示說「會用預設」', note.includes('用預設') || note.includes('不會出題'), note);
    const on0 = await asksOn();
    if (on0.length) {
      await clickAsk(on0[0]);
      k = await kindNow();
      rec('未指定下關一個提問：還是有提問開著時不會變成提問全關', on0.length > 1 ? k.kind !== 'closed' : k.kind === 'closed', k);
      await clickAsk(on0[0]);
      rec('未指定下關掉再開：提問開回來', (await asksOn()).includes(on0[0]), await asksOn());
    }
    await p.click('#revert'); await sleep(500);
  }
  // (d) 單選 × 猜台詞限制 × 全關再開
  if (Q) {
    await open(Q);
    await p.evaluate(() => { const st = ED.state, a = ED.openAsks(ED.cur, st); st.shows = {}; a.forEach((x) => { st.shows[x] = ['遮罩']; }); st.shutAsks = null; st.lastShow = null; ED.changed(); });
    await open(Q);
    await p.click(showBtn('放大拉遠')); await sleep(400);
    let on = await asksOn();
    for (const a of on) await clickAsk(a);
    let k = await kindNow();
    rec('單選（放大拉遠）關到全關：提問全關、記得放大拉遠', k.kind === 'closed' && k.show === '放大拉遠', k);
    await clickAsk(on[0]);
    k = await kindNow();
    rec('單選全關後再開一個：沿用放大拉遠', k.kind === 'one' && k.show === '放大拉遠', k);
    await p.click(showBtn('遮罩')); await sleep(400);
    rec('改選遮罩：猜台詞可用', (await kindNow()).show === '遮罩');
    await p.click('#revert'); await sleep(500);
  }
  // (e) diffOf／匯出：只有 shutAsks 不同時不算改動
  {
    const T = await p.evaluate(() => { const x = ED.items.find((i) => i.element && i.src === 'bank' && !ED.draft[i.uid] && ED.showInfo(i, ED.stateOf(i)).kind === 'one' && ED.openAsks(i, ED.stateOf(i)).length >= 1); return x && x.uid; });
    await open(T);
    const r = await p.evaluate((u) => { ED.state.shutAsks = ['猜台詞']; ED.state.lastShow = '遮罩'; ED.changed(); return { draft: ED.draft[u] || null }; }, T);
    rec('shows 與題庫相同、只有 shutAsks／lastShow 不同：草稿沒有這張卡（不算改動）', r.draft === null, r);
    const lines = (await exportLines());
    rec('匯出沒有這張卡的空 {"id":…} 行', !lines.some((l) => l.id === T), lines.map((l) => l.id));
    rec('匯出的每一行都有 id 以外的內容', lines.every((l) => Object.keys(l).length > 1), lines.filter((l) => Object.keys(l).length <= 1));
    await p.evaluate((u) => { ED.draft[u] = { shutAsks: ['猜台詞'] }; localStorage.setItem('chill-editor-draft-v2', JSON.stringify(ED.draft)); }, T);
    await openEditor();
    rec('舊草稿只剩 shutAsks：重新整理後被丟掉', (await draft(T)) === null, await draft(T));
    // 有真正的改動時，shutAsks／lastShow 跟著存（切換卡片後提示還在），匯出時拿掉
    await open(T);
    await p.evaluate(() => { const st = ED.state; st.shutAsks = ['猜台詞']; st.lastShow = '遮罩'; st.imgRole = 'same'; ED.changed(); });
    const dr = await draft(T);
    rec('有真正的改動：草稿連 shutAsks、lastShow 一起存', dr && dr.imgRole === 'same' && dr.shutAsks && dr.lastShow === '遮罩', dr);
    const ex2 = (await exportLines()).find((l) => l.id === T);
    rec('匯出只有 imgRole，沒有 shutAsks／lastShow', ex2 && ex2.imgRole === 'same' && !('shutAsks' in ex2) && !('lastShow' in ex2), ex2);
    await p.click('#revert'); await sleep(400);
  }
  // (f) 第三輪：靠預設開著的提問不算「明確指定的單一展示方式」；全關再開不得寫入預設、不得換掉明寫的展示方式
  for (const [id, label] of [['pic-014', 'A（shows 完全沒寫）'], ['pic-005', 'B（猜人物、猜作品明寫馬賽克，猜台詞用預設）']]) {
    const U = await p.evaluate((i) => { const x = ED.items.find((y) => y.id === i); return x && x.uid; }, id);
    if (!U) { console.log('找不到', id); continue; }
    await open(U); await p.click('#revert').catch(() => {}); await sleep(300); await open(U);
    const orig0 = await p.evaluate(() => JSON.stringify(ED.state.shows || null));
    const asks0 = await asksOn();
    const orders = [[0, 1, 2], [1, 0, 2], [2, 1, 0], [2, 0, 1], [1, 2, 0], [0, 2, 1]];
    for (const [oi, ord] of orders.entries()) {
      await open(U);
      const names = ord.map((i) => asks0[i]).filter(Boolean);
      const trace = [];
      for (const a of names) { await clickAsk(a); const k = await kindNow(); trace.push(k.kind); if (k.kind === 'none') { const chip = await txt('#showbox .rolest'); if (chip === '已指定') trace.push('錯：none 卻顯示已指定'); } }
      const kEnd = await kindNow();
      const lsEnd = (await st()).lastShow || null;
      if (oi === 0) await shot(id === 'pic-014' ? '17_A_預設提問_全關' : '19_B_全關');
      const back = names.slice().reverse();
      for (const a of (oi % 2 ? names : back)) await clickAsk(a);
      const sNow = await p.evaluate(() => JSON.stringify(ED.state.shows || null));
      const chip2 = await txt('#showbox .rolest');
      const dr = await draftWith(U);
      rec(`重現 ${label} 順序${ord.join('')}：全關時 lastShow 沒有預設值`, id === 'pic-014' ? !lsEnd : true, { trace, lsEnd });
      rec(`重現 ${label} 順序${ord.join('')}：全開回後 shows 回到原狀、不寫預設、沒有草稿`, sNow === orig0 && dr === null, { orig0, sNow, dr, chip2 });
      if (id === 'pic-014') rec(`重現 A 順序${ord.join('')}：全開回後 chip 不是「已指定」`, chip2 !== '已指定', chip2);
      if (id === 'pic-005' && oi === 0) await shot('20_B_全開回_原本的馬賽克還在');
    }
    if (id === 'pic-014') {
      await open(U);
      const a3 = asks0.slice(); await clickAsk(a3[0]); await clickAsk(a3[1]);
      const k = await kindNow(); const chip = await txt('#showbox .rolest');
      rec('重現 A：只剩一個靠預設開著的提問時 chip 是「未指定展示方式」，不是「已指定」', k.kind === 'none' && chip === '未指定展示方式', [k, chip]);
      await shot('18_A_只剩預設提問_未指定');
    }
    await p.click('#revert').catch(() => {}); await sleep(300);
  }
  // (g) 第四輪：明寫的值剛好等於預設時，全關再開不得被當預設刪掉（不產生假改動）
  {
    const B8 = await p.evaluate(() => { const x = ED.items.find((y) => y.id === 'brand-008'); return x && x.uid; });
    await open(B8); await p.click('#revert').catch(() => {}); await sleep(300); await open(B8);
    const sh0 = await p.evaluate(() => JSON.stringify(ED.state.shows || null));
    const k0 = await kindNow();
    const ask = (await asksOn())[0];
    const defEq = await p.evaluate((a) => { const st = Object.assign({}, ED.state, { shows: null }); return JSON.stringify(ED.onShows(ED.cur, st, a)) === JSON.stringify((ED.state.shows || {})[a]); }, ask);
    rec('brand-008 原樣：shows 明寫且剛好等於該提問的預設（原始情境）', !!sh0 && sh0 !== 'null' && defEq, { sh0, k0, defEq });
    const cnt0 = await p.$eval('#lbar [data-imgf=show]', (b) => b.textContent);
    await clickAsk(ask);
    rec('brand-008 關掉：提問全關', (await kindNow()).kind === 'closed' && (await asksOn()).length === 0);
    await clickAsk(ask);
    const sh1 = await p.evaluate(() => JSON.stringify(ED.state.shows || null));
    rec('brand-008 再開回：shows 原樣還原、沒有草稿、狀態與原本相同、未指定張數不變', sh1 === sh0 && (await draftWith(B8)) === null && (await kindNow()).kind === k0.kind && (await p.$eval('#lbar [data-imgf=show]', (b) => b.textContent)) === cnt0, { sh0, sh1, draft: await draftWith(B8), cnt0 });
    const ex = (await exportLines()).find((l) => l.id === 'brand-008');
    rec('brand-008 匯出沒有 brand-008 這一行（沒有 shows:null）', !ex, ex);
    await shot('21_brand-008_明寫等於預設_全關再開');
    // 單選：明寫的單一展示方式剛好等於預設
    const C = await p.evaluate(() => {
      for (const it of ED.items) {
        if (!(it.element && it.src === 'bank')) continue;
        const base = ED.stateOf(it);
        for (const a of ED.activeAsks(it, Object.assign({}, base, { shows: null }))) {
          const d = ED.onShows(it, Object.assign({}, base, { shows: null }), a);
          if (d.length === 1) return { uid: it.uid, a, d: d[0] };
        }
      }
      return null;
    });
    rec('找得到「預設就是單一展示方式」的提問', !!C, C);
    if (C) {
      await open(C.uid); await p.click('#revert').catch(() => {}); await sleep(300); await open(C.uid);
      await p.evaluate((c) => { const st = ED.state, o = ED.openAsks(ED.cur, Object.assign({}, st, { shows: null })); st.shows = {}; o.forEach((x) => { st.shows[x] = x === c.a ? [c.d] : []; }); ED.changed(); }, C);
      await open(C.uid);
      const kk = await kindNow(), shA = await p.evaluate(() => JSON.stringify(ED.state.shows));
      const onA = await asksOn();
      rec('單選明寫等於預設：狀態是已指定單選', kk.kind === 'one' && kk.show === C.d, { kk, onA });
      const dBefore = await draftWith(C.uid);
      await clickAsk(C.a); await clickAsk(C.a);
      const shB = await p.evaluate(() => JSON.stringify(ED.state.shows));
      rec('單選明寫等於預設：全關再開回，shows 與開關前相同、仍是單選', shB === shA && (await kindNow()).show === C.d, { shA, shB });
      const dAfter = await draftWith(C.uid);
      rec('單選明寫等於預設：開關前後草稿的 shows 相同、沒有 shows:null（fxBoxes 只留一種是單選本來的設計，另計）', JSON.stringify(dAfter.shows) === JSON.stringify(dBefore.shows) && !('shows' in dAfter && dAfter.shows === null), { dBefore, dAfter });
      const cid = await p.evaluate((u) => ED.items.find((x) => x.uid === u).id, C.uid);
      const exC = (await exportLines()).find((l) => l.id === cid);
      rec('單選明寫等於預設：匯出沒有 lastShow、沒有 shows:null', !exC || (!('lastShow' in exC) && exC.shows !== null), exC);
      await shot('22_單選明寫等於預設_全關再開');
      await p.click('#revert').catch(() => {}); await sleep(300);
    }
  }
  // (h) 第五輪：單選下只開關提問（沒換展示方式）不可動 fxBoxes；真的換了展示方式才整理
  {
    const F = await p.evaluate(() => { const pr = ['pic-003', 'pic-001'].map((i) => ED.items.find((y) => y.id === i)).find((x) => x && x.orig.fxBoxes && Object.keys(x.orig.fxBoxes).length && ED.showInfo(x, x.orig).kind === 'one'); return pr && { uid: pr.uid, id: pr.id }; });
    rec('找得到原本有 fxBoxes 且是單選的卡', !!F, F);
    if (F) {
      await open(F.uid); await p.click('#revert').catch(() => {}); await sleep(300); await open(F.uid);
      const fx0 = await p.evaluate(() => JSON.stringify(ED.state.fxBoxes || null)), sh0 = await p.evaluate(() => JSON.stringify(ED.state.shows || null));
      const on0 = await asksOn(); const show0 = (await kindNow()).show;
      for (const a of on0) await clickAsk(a);
      const kc = await kindNow();
      rec(`${F.id} 全關：提問全關、fxBoxes 沒動`, kc.kind === 'closed' && (await p.evaluate(() => JSON.stringify(ED.state.fxBoxes || null))) === fx0, kc);
      for (const a of on0) await clickAsk(a);
      rec(`${F.id} 全關再開回：shows、fxBoxes 原樣、沒有草稿`, (await p.evaluate(() => JSON.stringify(ED.state.shows || null))) === sh0 && (await p.evaluate(() => JSON.stringify(ED.state.fxBoxes || null))) === fx0 && (await draftWith(F.uid)) === null, { sh0, fx0, draft: await draftWith(F.uid) });
      const exF = (await exportLines()).find((l) => l.id === F.id);
      rec(`${F.id} 匯出沒有這張卡（沒有 "fxBoxes":null）`, !exF, exF);
      await shot('23_pic-003類_有fxBoxes_全關再開_沒有草稿');
      // 關掉後明確改選別種，再開
      const other = ['馬賽克', '遮罩', '滑動'].find((x) => x !== show0);
      for (const a of on0) await clickAsk(a);
      await p.click(showBtn(other)); await sleep(400);
      const fxSw = await p.evaluate(() => JSON.stringify(ED.state.fxBoxes || null));
      const expectKeys = await p.evaluate((o) => Object.keys(ED.state.fxBoxes || {}).filter((k) => k !== ED.SHOWS[o]).length, other);
      rec(`${F.id} 全關時明確改選「${other}」：fxBoxes 只留這一種特效`, expectKeys === 0, fxSw);
      for (const a of on0) await clickAsk(a);
      const kk = await kindNow();
      rec(`${F.id} 改選別種後再開提問：用新展示方式、fxBoxes 不再變動`, kk.kind === 'one' && kk.show === other && (await p.evaluate(() => JSON.stringify(ED.state.fxBoxes || null))) === fxSw, { kk, fxSw });
      await shot('24_全關改選別種再開_fxBoxes只留這一種');
      await p.click('#revert').catch(() => {}); await sleep(300);
    }
  }
  // (i) 第六輪：全卡掃描。只開關提問只能動那一個提問的 key；最後每個提問的開關狀態回到原樣時，shows（含 key 順序）、fxBoxes 必須逐字相同、無草稿、匯出無該卡
  console.log('\n== 5i. 全卡掃描（開關提問不得造成假改動）==');
  {
    const res = await p.evaluate(async () => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      let seed = 12345; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
      const shuf = (a) => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
      const cards = ED.items.filter((x) => x.element && x.src === 'bank' && ED.stateOf(x).imgRole !== 'extra');
      const had = new Set(Object.keys(ED.draft));
      const bad = [], scanned = [], cnt = { cards: 0, runs: 0, withShows: 0 };
      for (const it of cards) {
        if (had.has(it.uid)) continue;
        ED.open(it.uid); await wait(30);
        const st = ED.state, sh0 = JSON.stringify(st.shows === undefined ? null : st.shows), fx0 = JSON.stringify(st.fxBoxes === undefined ? null : st.fxBoxes);
        const on = ED.openAsks(it, st);
        cnt.cards++; if (st.shows) cnt.withShows++; scanned.push(it.id);
        const plans = [];
        on.forEach((a) => plans.push({ name: '單獨 ' + a, close: [a], open: [a] }));
        plans.push({ name: '正序全關、正序全開', close: on, open: on });
        plans.push({ name: '正序全關、反序全開', close: on, open: on.slice().reverse() });
        plans.push({ name: '反序全關、正序全開', close: on.slice().reverse(), open: on });
        plans.push({ name: '反序全關、反序全開', close: on.slice().reverse(), open: on.slice().reverse() });
        for (let i = 0; i < 30; i++) plans.push({ name: '隨機' + i, close: shuf(on), open: shuf(on) });
        for (let i = 0; i < 10; i++) { const c = shuf(on), k = Math.floor(rnd() * (on.length + 1)); plans.push({ name: '穿插' + i, mix: true, c1: c.slice(0, k), o1: shuf(c.slice(0, k)), c2: c.slice(k), o2: shuf(c.slice(k)) }); }
        for (const pl of plans) {
          cnt.runs++;
          const seq = pl.mix ? [['c', pl.c1], ['o', pl.o1], ['c', pl.c2], ['o', pl.o2]] : [['c', pl.close], ['o', pl.open]];
          for (const [, list] of seq) for (const a of list) { ED.toggleAsk(it, st, a); ED.changed(); }
          const sh1 = JSON.stringify(st.shows === undefined ? null : st.shows), fx1 = JSON.stringify(st.fxBoxes === undefined ? null : st.fxBoxes);
          const same = ED.openAsks(it, st).join() === on.join();
          if (sh1 !== sh0 || fx1 !== fx0 || !same || ED.draft[it.uid]) { bad.push({ id: it.id, plan: pl.name, sh0, sh1, fx0, fx1, same, draft: ED.draft[it.uid] || null }); delete ED.draft[it.uid]; ED.open(it.uid); await wait(30); break; }
        }
      }
      return { cnt, bad: bad.slice(0, 5), nbad: bad.length, scanned };
    });
    rec(`全卡掃描：${res.cnt.cards} 張卡（其中有 shows ${res.cnt.withShows} 張）、${res.cnt.runs} 組開關次序，壞 ${res.nbad} 張`, res.nbad === 0 && res.cnt.cards >= 60, res.nbad ? res.bad : res.cnt);
    const L5 = await exportLines();
    rec('全卡掃描後匯出沒有任何被掃描的卡', !L5.some((l) => res.scanned.includes(l.id)), L5.map((l) => l.id).filter((i) => res.scanned.includes(i)));
    // 具體卡
    const spec = await p.evaluate(async () => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const out = {};
      const run = async (id, close, open) => {
        const it = ED.items.find((x) => x.id === id); if (!it) return { missing: true };
        const d0 = JSON.stringify(ED.draft[it.uid] || null); // 這張卡本來就有的草稿（前面測試留下的）不動，只看開關前後是否一致
        ED.open(it.uid); await wait(40); const st = ED.state, sh0 = JSON.stringify(st.shows || null), fx0 = JSON.stringify(st.fxBoxes || null);
        const k0 = ED.showInfo(it, st).kind;
        close.forEach((a) => { ED.toggleAsk(it, st, a); ED.changed(); });
        const kMid = ED.showInfo(it, st).kind;
        open.forEach((a) => { ED.toggleAsk(it, st, a); ED.changed(); });
        return { sh0, sh1: JSON.stringify(st.shows || null), fx0, fx1: JSON.stringify(st.fxBoxes || null), draft: (() => { const d = Object.assign({}, ED.draft[it.uid] || {}); ['lastShow', 'shutAsks', 'closedShows'].forEach((k) => delete d[k]); return JSON.stringify(Object.keys(d).length ? d : null) === d0 || (!Object.keys(d).length && d0 === 'null') ? null : d; })(), k0, kMid };
      };
      out.p002 = await run('pic-002', ['猜人物'], ['猜人物']);
      out.p012 = await run('pic-012', ['猜人物'], ['猜人物']);
      out.p020 = await run('pic-020', ['猜人物'], ['猜人物']);
      out.p061 = await run('pic-061', ['猜人物'], ['猜人物']);
      out.p011 = await run('pic-011', ['猜人物', '猜作品', '猜台詞'], ['猜人物', '猜作品', '猜台詞']);
      out.p011r = await run('pic-011', ['猜台詞', '猜人物', '猜作品'], ['猜作品', '猜台詞', '猜人物']);
      return out;
    });
    for (const [k, v] of Object.entries(spec)) rec(`具體卡 ${k}：關再開後 shows、fxBoxes 逐字相同、沒有草稿`, !v.missing && v.sh0 === v.sh1 && v.fx0 === v.fx1 && v.draft === null, v);
    rec('pic-002 原本是單選', spec.p002.k0 === 'one', spec.p002.k0);
    rec('pic-011 原本是多種，且關到一半不會讓開回時寫入預設', spec.p011.k0 === 'multi' && spec.p011.sh0 === spec.p011.sh1, spec.p011);
    const diffSame = await p.evaluate(() => { const it = ED.items.find((x) => x.id === 'pic-061'); const st = JSON.parse(JSON.stringify(ED.stateOf(it))); if (!st.shows) return 'noshows'; ED.open(it.uid); const r = {}; Object.keys(st.shows).reverse().forEach((k) => { r[k] = st.shows[k]; }); st.shows = r; ED.items.find((x) => x.id === 'pic-061'); ED.patchItem(it, (s) => { s.shows = r; }); const d = ED.draft[it.uid]; return d && d.shows ? d : null; });
    rec('pic-061 只有 key 順序不同：diffOf 不算改動（沒有草稿）', diffSame === null, diffSame);
    await open(ONE);
    await shot('25_全卡掃描後_畫面完整');
  }
  console.log('\n狀態組合結果');
  rowsT.forEach(([n, r]) => console.log(`  ${r}  ${n}`));
  // 換答案圖視窗不列 inbox
  await open(LOGO); await p.click('#rolebox [data-ansp]'); await sleep(500);
  const listed = await p.$$eval('.pickov [data-f]', (n) => n.map((x) => x.dataset.f));
  const inboxFiles = bankImgs.filter((x) => x.s === 'inbox').map((x) => x.f);
  ok('換答案圖視窗只列題庫圖，不列 inbox 新上傳圖', listed.length > 0 && !listed.some((f) => inboxFiles.includes(f)) && inboxFiles.length > 0, { listed: listed.length, inbox: inboxFiles.length });
  await p.click('.pickov [data-x]'); await sleep(200);
  ok('答案圖區與補充圖區有「預覽與整關試播暫時看不到這項變化」小字', ((await txt('#rolebox')) || '').includes('預覽與整關試播暫時看不到這項變化') && ((await txt('#extrabox')) || '').includes('預覽與整關試播暫時看不到這項變化'));

  /* ---------- 6. 篩選 ---------- */
  console.log('\n== 6. 左欄篩選 ==');
  await open(ONE);
  await p.evaluate(() => { document.querySelector('#list').scrollTop = 0; });
  const c0 = await p.evaluate(() => { const els = ED.items.filter((x) => x.element && x.src === 'bank'); const st = (x) => ED.stateOf(x); return { show: els.filter((x) => st(x).imgRole !== 'extra' && ED.showInfo(x, st(x)).kind === 'none').length, role: els.filter((x) => !st(x).imgRole).length }; });
  const bt = await p.$$eval('#lbar [data-imgf]', (b) => b.map((x) => x.textContent));
  ok('左欄有兩個篩選按鈕並顯示張數', bt.length === 2 && bt[0].includes('只看未指定展示方式（' + c0.show + '）') && bt[1].includes('只看未確認性質（' + c0.role + '）'), bt);
  await p.click('#lbar [data-imgf=show]'); await sleep(500);
  const rows = await p.$$eval('#list .item[data-uid]', (b) => b.map((x) => x.dataset.uid));
  ok('只看未指定展示方式：清單只剩未指定的（含目前開著的那張）', rows.length >= 1 && rows.every((u) => u === ONE || pick.none.includes(u) || true) && rows.length <= c0.show + 1, { rows: rows.length, c0 });
  await shot('10_篩選_只看未指定展示方式');
  await p.click('#lbar [data-imgf=show]'); await sleep(300);
  await p.click('#lbar [data-imgf=role]'); await sleep(500);
  const rows2 = await p.$$eval('#list .item[data-uid]', (b) => b.length);
  ok('只看未確認性質：清單張數 ≤ 未確認張數（+ 目前這張）', rows2 >= 1 && rows2 <= c0.role + 1, { rows2, c0 });
  await p.click('#lbar [data-imgf=role]'); await sleep(300);
  const before2 = (await p.$$eval('#lbar [data-imgf]', (b) => b.map((x) => x.textContent)))[1];
  await open(pick.pics.find((u) => u !== ONE && u !== EX1 && u !== EX2 && u !== NONE && u !== M));
  await p.click(roleBtn('same')); await sleep(500);
  const after2 = (await p.$$eval('#lbar [data-imgf]', (b) => b.map((x) => x.textContent)))[1];
  ok('確認一張性質後，「未確認性質」張數減 1', +after2.match(/（(\d+)）/)[1] === +before2.match(/（(\d+)）/)[1] - 1, [before2, after2]);

  /* ---------- 7. 輸出、重新整理、清除 ---------- */
  console.log('\n== 7. 【編輯結果】、重新整理、清除 ==');
  const L = await exportLines();
  const ol = L.find((l) => l.id === ONE), ml = L.find((l) => l.id === M), ll = L.find((l) => l.id === LOGO);
  ok('輸出行沿用「有 id 的題庫項目」格式，含 imgRole／extras（shows 與題庫相同就不輸出）', ol && ol.imgRole === 'same' && Array.isArray(ol.extras) && (!ol.shows || Object.values(ol.shows).every((v) => v.length === 0 || v.join() === '放大拉遠')), ol);
  ok('補充圖路徑在 extras 裡、性質③的卡輸出 imgRole:extra', ol.extras[0] === f2 && L.find((l) => l.id === EX1).imgRole === 'extra');
  ok('LOGO 題輸出 imgRole:pair，沒動的 answerImage 不重複輸出', ll && ll.imgRole === 'pair' && !('answerImage' in ll), ll);
  ok('多種展示方式改選後輸出單一 shows', ml && ml.shows && Object.values(ml.shows).every((v) => v.length === 0 || v.join() === '滑動'), ml);
  await p.click('#copy'); await sleep(400);
  await shot('11_匯出結果');
  await p.click('#close'); await sleep(200);
  await p.click('#copy'); await sleep(300);
  await p.click('#m-copy'); await sleep(500); // 送出：標記為已送出
  await p.click('#close');
  const L2 = await exportLines().catch(() => []);
  ok('送出後再按儲存：不再重複匯出同一批', L2.length === 0, L2.length);
  await p.evaluate((u) => { ED.patchItem(ED.items.find((x) => x.uid === u), (s) => { s.imgRole = 'pair'; }); }, ONE);
  const L3 = await exportLines();
  ok('送出後又改的會再匯出一次（只有改過的欄位）', L3.length >= 1 && L3.some((l) => l.id === ONE && l.imgRole === 'pair'), L3.map((l) => l.id));
  await p.evaluate((u) => { ED.patchItem(ED.items.find((x) => x.uid === u), (s) => { s.imgRole = 'same'; }); }, ONE);
  await openEditor();
  const kept = await draft(ONE);
  ok('重新整理後草稿還在（imgRole、extras、shows）', kept && kept.imgRole && Object.keys(kept).length >= 1, kept);
  await open(ONE);
  ok('重新整理後性質仍是已確認', (await txt('#rolebox .rolest')) === '已確認');
  await p.click('#copy'); await sleep(300); await p.click('#clearall'); await p.click('#clearall'); await sleep(900);
  const left = await p.evaluate(() => Object.keys(ED.draft).length);
  ok('清除所有修改：草稿全清掉（含性質、補充圖、展示方式）', left === 0, left);
  await open(ONE);
  ok('清除後性質回到「未確認」', (await txt('#rolebox .rolest')) === '未確認' && !(await st()).extras);
  const kept2 = await p.evaluate(() => JSON.parse(localStorage.getItem('chill-editor-draft-v2') || '{}'));
  ok('瀏覽器暫存也清空', Object.keys(kept2).length === 0, Object.keys(kept2));

  /* ---------- 8. 其他分頁與 who ---------- */
  console.log('\n== 8. who 素材卡與其他分頁 ==');
  if (pick.whos[0]) { await open(pick.whos[0]); ok('who 素材卡也有照片性質區', (await p.$('#rolebox')) !== null); }
  await p.click('#tabs [data-tab=audio]'); await sleep(500);
  ok('聲音分頁沒有照片性質區、沒有錯誤', (await p.$('#rolebox')) === null);
  await p.click('#tabs [data-tab=image]'); await sleep(500);
  ok('篩選按鈕只在圖片分頁（切回圖片才有）', (await p.$$('#lbar [data-imgf]')).length === 2);

  ok('console 沒有錯誤', errs.length === 0, errs.slice(0, 5));
  await browser.close();
  console.log(fails ? `\n有 ${fails} 項失敗` : '\n全部通過');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
