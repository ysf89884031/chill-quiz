// F-20 第 6 關追分（追分核心）實測：用真的題組 rounds.json 第 1 個題組（第 6 關是系列關卡）從開場選題組開始，
// 用程式設定各組分數到各種局面，跑到第 6 關、走完 10 題，驗證公布畫面、搶答擋住、結算數字、確認後總分、復原、重新整理、⚙ 關閉、沒有 chase 的情況，
// 同時開主持人手機頁（presenter.html，手機尺寸）測確認卡與結算鈕；截圖存系統暫存資料夾（環境變數 SHOT 可改），網址用 BASE 或 PORT 改
// 用法：python3 -m http.server 8765 &；NODE_PATH=/opt/node-tools/node_modules node tests/舞台師/第6關追分.js [場景名稱…]（不指定就全跑）
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const lib = require('./選關');
// 三個題組的追分關：照 rounds.json 現在的排法挑，不寫死關卡 key
const [A, B, C] = [0, 1, 2].map(lib.chaseAt);
const SHOT = process.env.SHOT || path.join(require('os').tmpdir(), 'chill-chase-shots');
fs.mkdirSync(SHOT, { recursive: true });
const BASE = process.env.BASE || `http://localhost:${process.env.PORT || 8765}/`;
const out = [];
const ok = (name, cond, extra) => { out.push({ name, pass: !!cond }); console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? '  ' + JSON.stringify(extra) : '')); };
const errors = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let browser;
async function newCtx(w = 1920, h = 1080) { return browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, serviceWorkers: 'block' }); }
function watch(p, tag) {
  p.on('console', (m) => { if (m.type() === 'error' && !/api\/info|favicon|Failed to load resource.*404/.test(m.text() + m.location().url)) errors.push(`[${tag}] ${m.text()}`); });
  p.on('pageerror', (e) => errors.push(`[${tag}] pageerror ${e.message}`));
}
const scr = (p) => p.evaluate(() => document.getElementById('stage').dataset.screen);
const txt = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); return e && !e.hidden ? e.innerText.replace(/\s+/g, ' ').trim() : ''; }, sel);
const flashTxt = (p) => p.evaluate(() => { const e = document.getElementById('flash'); return e && !e.hidden ? e.textContent : ''; });
const saved = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('chillquiz.game') || 'null'));
const scores = async (p) => (await saved(p)).teams.map((t) => t.score);
const shot = (p, name) => p.screenshot({ path: path.join(SHOT, name + '.png') });
async function waitScreen(p, want, ms = 8000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if ((await scr(p)) === want) return true; await sleep(120); } return false; }
async function enter(p) { await p.keyboard.press('Enter'); await sleep(550); }

// 從標題開始：選第 1 個題組 → 直接開始（不玩示範關）→ 分 n 組 → 第 1 關片頭 → 回選單 → 用程式把各組分數設成 sc → 重新整理後「繼續上次的比賽」→ 選單
async function newGame(ctx, n, sc, tag) {
  const p = await ctx.newPage(); watch(p, tag);
  await p.goto(BASE + 'index.html'); await p.waitForSelector('[data-act="start"]'); await lib.opened(p);
  await p.evaluate(() => localStorage.removeItem('chill-free-played'));   // 開場流程改版：打過的關卡會記住
  await p.click('[data-act="start"]');
  if (!(await waitScreen(p, 'teams'))) throw new Error('沒有進分組畫面');
  await p.click(`[data-count="${n}"]`); await sleep(300);
  for (let i = 0; i < n; i++) { await p.fill(`#team-${i}`, `隊${'ABCDEF'[i]}`); }
  await p.evaluate(() => document.activeElement && document.activeElement.blur());
  await p.keyboard.press('Enter'); await sleep(600);   // 進入遊戲 → 選題組或選關卡
  if (!(await waitScreen(p, 'pick'))) throw new Error('沒有進選題組畫面');
  await p.click('[data-group="0"]');
  if (!(await waitScreen(p, 'intro'))) await sleep(1000);
  if ((await scr(p)) !== 'intro') throw new Error('沒有進第 1 關片頭：' + (await scr(p)));
  await p.keyboard.press('q'); await sleep(500);   // 片頭按 Q 回選單
  await p.evaluate((s) => { const g = JSON.parse(localStorage.getItem('chillquiz.game')); g.teams.forEach((t, i) => { t.score = s[i]; }); localStorage.setItem('chillquiz.game', JSON.stringify(g)); }, sc);
  await p.reload(); await p.waitForSelector('[data-act="resume"]'); await lib.opened(p);
  await p.click('[data-act="resume"]'); await sleep(600);
  if ((await scr(p)) !== 'menu') throw new Error('續玩後不是選單：' + (await scr(p)));
  return p;
}
// 打過的關卡在選單按不下去（開場流程改版）；這支測追分規則，要重進同一關時直接解開按鈕
async function openRound(p, key) { await p.$eval(`[data-play="round:${key}"]`, (b) => { b.disabled = false; b.click(); }); await sleep(700); }
// 公布→開始第 1 題（追分：Enter 公布、Enter 開始；一般：Enter 開始）
async function toQ(p) { for (let i = 0; i < 6 && (await scr(p)) !== 'q'; i++) { await enter(p); } return (await scr(p)) === 'q'; }
const revealed = (p) => p.evaluate(() => document.getElementById('stage').classList.contains('is-revealed'));
async function reveal(p) { for (let i = 0; i < 10 && !(await revealed(p)); i++) await enter(p); return revealed(p); }
const qno = (p) => p.evaluate(() => (document.querySelector('.q-no') || {}).textContent || '');
async function nextQ(p) { const a = await qno(p); await p.keyboard.press('Enter'); for (let i = 0; i < 30; i++) { await sleep(150); if ((await scr(p)) !== 'q' || (await qno(p)) !== a) break; } await sleep(250); }
// marks[qi] = 要按的鍵（陣列，依序按）；回傳每題按完後的進度列文字
async function playAll(p, marks, onQ) {
  const bars = [];
  for (let qi = 0; qi < 10; qi++) {
    if ((await scr(p)) !== 'q') throw new Error(`第 ${qi + 1} 題不在題目畫面：${await scr(p)}`);
    await reveal(p);
    for (const k of marks[qi] || []) { await p.keyboard.press(k); await sleep(250); }
    bars.push(await txt(p, '#chasebar'));
    if (onQ) await onQ(qi);
    if (qi < 9) await nextQ(p);
  }
  return bars;
}
async function toSettle(p) { await p.keyboard.press('Enter'); await sleep(700); if ((await scr(p)) === 'setend') { await p.keyboard.press('Enter'); await sleep(900); } return scr(p); }

const ALL = {};
// ---------- 純計算（核心公式）：七種局面＋2、3 組 ----------
ALL['公式'] = async () => {
  const ctx = await newCtx(); const p = await ctx.newPage(); watch(p, '公式'); await p.goto(BASE + 'index.html'); await sleep(500);
  const R = await p.evaluate(() => {
    const Q = window.QUIZ, pl = (s) => Q.chasePlan(s), g = (s, c) => { const x = pl(s); return x && x.up.map((i) => Q.chaseGain(x, c)); };
    const sum = (s, cnt) => { const x = pl(s); return Q.chaseSettle(x, s, cnt); };
    const o = {};
    o.near = pl([16, 15, 15, 14]);
    o.cliff = pl([30, 10, 10, 10]);
    o.twoStrong = pl([22, 22, 8, 8]);
    o.solo = pl([20, 18, 17, 5]);
    o.tie = pl([20, 18, 11, 11]);
    o.three = pl([30, 20, 12, 8]);
    o.team3 = pl([20, 18, 5]);
    o.gap5 = pl([20, 15, 15, 14]);   // 差剛好 5 分不上場（15、15 差 5；14 差 6 上場）
    o.soloGain = [0, 4, 5, 7, 8, 9, 10].map((c) => Q.chaseGain(o.solo, c));
    o.soloSettle10 = sum([20, 18, 17, 5], [0, 0, 0, 10]);
    o.soloSettle9 = sum([20, 18, 17, 5], [0, 0, 0, 9]);
    o.soloSettle5 = sum([20, 18, 17, 5], [0, 0, 0, 5]);
    o.soloSettleTieTop = sum([20, 20, 17, 5], [0, 0, 0, 10]);
    o.cliffGain = [4, 3, 3].map((c) => Q.chaseGain(o.cliff, c));
    o.twoGain = Q.chaseGain(o.twoStrong, 5);
    o.tieGain = Q.chaseGain(o.tie, 5);
    o.threeGains = [3, 4, 3].map((c) => Q.chaseGain(o.three, c));
    o.team3Soloo = [0, 5, 7, 8, 10].map((c) => Q.chaseGain(o.team3, c));
    o.poolNoCap = Q.chaseGain(o.cliff, 10);   // 不設上限：全拿 15
    return o;
  });
  const j = JSON.stringify;
  ok('四組接近 16,15,15,14 → 無人上場', R.near === null);
  ok('30,10,10,10 → 後三組上場、目標 20、追 10、獎池 15', j(R.cliff.up) === '[1,2,3]' && R.cliff.target === 20 && R.cliff.need === 10 && R.cliff.pool === 15, { up: R.cliff.up, target: R.cliff.target, need: R.cliff.need, pool: R.cliff.pool });
  ok('30,10,10,10 答對 4、3、3 題 → +6、+5(4.5 進位)、+5 → 16、15、15', j(R.cliffGain) === '[6,5,5]', R.cliffGain);
  ok('22,22,8,8 → 兩弱上場、目標 15、追 7、獎池 10.5', j(R.twoStrong.up) === '[2,3]' && R.twoStrong.target === 15 && R.twoStrong.need === 7 && R.twoStrong.pool === 10.5, { target: R.twoStrong.target, need: R.twoStrong.need, pool: R.twoStrong.pool });
  ok('22,22,8,8 各答對 5 題 → 各 +5（5.25 四捨五入）→ 13', R.twoGain === 5, R.twoGain);
  ok('20,18,17,5 → 一組上場、追到第三名 17、full 12、一半 6', R.solo.solo && R.solo.up[0] === 3 && R.solo.target === 17 && R.solo.full === 12 && R.solo.half === 6, { target: R.solo.target, full: R.solo.full, half: R.solo.half });
  ok('一組：答對 0、4 題 0 分；5、7 題 6；8、9 題 12；10 題 12', j(R.soloGain) === '[0,0,6,6,12,12,12]', R.soloGain);
  ok('一組全對：5→19、第一名 20→18（同分第一名都扣）', j(R.soloSettle10) === '[-2,0,0,14]', R.soloSettle10);
  ok('一組答對 9 題：只拿 12、不搶分', j(R.soloSettle9) === '[0,0,0,12]', R.soloSettle9);
  ok('一組答對 5 題：拿一半 6', j(R.soloSettle5) === '[0,0,0,6]', R.soloSettle5);
  ok('兩組同為第一名 20,20,17,5 全對：兩個第一名各扣 2', j(R.soloSettleTieTop) === '[-2,-2,0,14]', R.soloSettleTieTop);
  ok('20,18,11,11 → 兩組上場、目標 14.5、追 3.5、獎池 5.25', j(R.tie.up) === '[2,3]' && R.tie.target === 14.5 && R.tie.need === 3.5 && R.tie.pool === 5.25, { target: R.tie.target, need: R.tie.need, pool: R.tie.pool });
  ok('20,18,11,11 各答對 5 題 → 各 +3 → 14', R.tieGain === 3, R.tieGain);
  ok('30,20,12,8 → 三組上場（含第二名）、目標 19、追 11、獎池 16.5', j(R.three.up) === '[1,2,3]' && R.three.target === 19 && R.three.need === 11 && R.three.pool === 16.5, { target: R.three.target, need: R.three.need, pool: R.three.pool });
  ok('30,20,12,8 答對 3、4、3 題 → +5、+7、+5', j(R.threeGains) === '[5,7,5]', R.threeGains);
  ok('3 組 20,18,5 → 追到自己的上一名 18、full 13、一半 7（6.5 進位）', R.team3.solo && R.team3.target === 18 && R.team3.full === 13 && R.team3.half === 7, { target: R.team3.target, full: R.team3.full, half: R.team3.half });
  ok('3 組 20,18,5 答對 0、5、7、8、10 題 → 0、7、7、13、13', j(R.team3Soloo) === '[0,7,7,13,13]', R.team3Soloo);
  ok('差剛好 5 分不上場（20,15,15,14：只有 14 上場）', j(R.gap5.up) === '[3]', R.gap5.up);
  ok('不設每組上限：獎池 15 全拿＝15', R.poolNoCap === 15, R.poolNoCap);
  await ctx.close();
};

// ---------- 一般：分數接近 → 照一般系列關卡 ----------
ALL['接近'] = async () => {
  const ctx = await newCtx(); const p = await newGame(ctx, 4, [16, 15, 15, 14], '接近');
  await openRound(p, A.key);
  ok('分數接近：第 6 關是一般系列片頭（沒有追分公布畫面）', (await p.$('.chase-intro')) === null && /系列關卡/.test(await txt(p, '.round-intro')), await txt(p, '.round-intro'));
  const hp = await ctx.newPage(); watch(hp, '接近-手機'); await hp.setViewportSize({ width: 390, height: 844 }); await hp.goto(BASE + 'presenter.html'); await sleep(900);
  const card = await txt(hp, '#host');
  ok('手機確認卡寫「分數接近，照一般系列關卡玩」', /分數接近，照一般系列關卡玩/.test(card), card);
  await hp.screenshot({ path: path.join(SHOT, '主持人手機_分數接近確認卡.png') });
  await toQ(p); await reveal(p);
  const before = await scores(p);
  await p.keyboard.press('Digit2'); await sleep(400);
  const after = (await scores(p));
  ok('分數接近：數字鍵照舊直接加總分（+1 或題目分數）、沒有進度列', after[1] > before[1] && !(await txt(p, '#chasebar')), { before, after });
  await ctx.close();
};

// ---------- 多組：30,10,10,10（獎池 15）＋中途重新整理＋觀戰擋住＋同題只能一組＋手機 ----------
ALL['斷崖'] = async () => {
  const ctx = await newCtx(); const p = await newGame(ctx, 4, [30, 10, 10, 10], '斷崖');
  await openRound(p, A.key);
  ok('進第 6 關：先停在追分準備畫面（還沒公布上場組）', (await p.$('.chase-intro.is-wait')) !== null && /追分關卡/.test(await txt(p, '.chase-intro')), await txt(p, '.chase-intro'));
  await shot(p, '0_公布前準備畫面');
  // 手機確認卡
  const hp = await ctx.newPage(); watch(hp, '斷崖-手機'); await hp.setViewportSize({ width: 390, height: 844 }); await hp.goto(BASE + 'presenter.html'); await sleep(900);
  const card = await txt(hp, '#host');
  ok('手機確認卡：列出 3 個上場組與獎池 15、每題約 1.5 分', /獎池 15 分/.test(card) && /1\.5/.test(card) && /隊B/.test(card) && /隊C/.test(card) && /隊D/.test(card) && /觀戰/.test(card) && /隊A/.test(card), card);
  const foot = await txt(hp, '#host');
  ok('手機大鈕是「公布追分」，⚙ 裡有「不追分，照一般玩」', /公布追分/.test(foot), foot);
  await hp.click('#btn-more'); await sleep(300);
  ok('⚙ 選單的「不追分」鈕可見', await hp.evaluate(() => { const b = document.getElementById('btn-chase'); return !!b && !b.hidden && b.getBoundingClientRect().height > 0; }));
  await hp.screenshot({ path: path.join(SHOT, '主持人手機_⚙裡的不追分.png') });
  await hp.mouse.click(195, 80); await sleep(300);
  await hp.screenshot({ path: path.join(SHOT, '主持人手機_確認卡_多組.png') });
  // 手機按「公布追分」
  await hp.click('#host .hb.tall[data-cmd="next"]'); await sleep(900);
  const ann = await txt(p, '.chase-intro');
  ok('公布畫面（多組）：標題、獎池 15、每題約 1.5 分、上場 3 組、觀戰 1 組', /追分關卡/.test(ann) && /15/.test(ann) && /1\.5/.test(ann) && /隊B/.test(ann) && /隊C/.test(ann) && /隊D/.test(ann) && /觀戰：\s*隊A/.test(ann), ann);
  ok('公布畫面不露出作品名與題目', !new RegExp(A.title + '|火影|鳴人|忍者|NARUTO|疾風').test(await p.evaluate(() => document.body.innerText)), null);
  await shot(p, '1_公布畫面_多組');
  ok('手機頁（公布後、開始前）也沒有出現作品名', !new RegExp(A.title + '|火影|鳴人|忍者|NARUTO|疾風').test(await hp.evaluate(() => document.body.innerText)), null);
  const hcard = await txt(hp, '#host');
  ok('手機：公布後大鈕變「開始第 1 題」', /開始第 1 題/.test(await txt(hp, '#host')), hcard);
  await hp.click('#host .hb.tall[data-cmd="next"]'); await sleep(900);
  ok('開始後進入過場卡或題目', ['gap', 'q'].includes(await scr(p)));
  await toQ(p);
  await reveal(p);
  // 第 1 題：觀戰組（隊A）按了不記；隊B 答對；隊C 再按＝同題只能一組
  await p.keyboard.press('Digit1'); await sleep(300);
  const f1 = await flashTxt(p);
  ok('觀戰組按數字鍵：提示「這組本關觀戰」、不記分', /這組本關觀戰/.test(f1), f1);
  await shot(p, '3_觀戰提示');
  const sc0 = await scores(p);
  await p.keyboard.press('Digit2'); await sleep(300);
  await p.keyboard.press('Digit3'); await sleep(300);
  const f2 = await flashTxt(p);
  ok('同一題已有組答對，再按別組：提示「這題已有組答對」', /這題已有組答對/.test(f2), f2);
  const b1 = await txt(p, '#chasebar');
  ok('進度列：隊B 答對 1 題、約 +1.5；隊C 0 題；右側獎池 15', /隊B 答對 1 題 約 \+1\.5/.test(b1) && /隊C 答對 0 題 約 \+0/.test(b1) && /獎池 15/.test(b1), b1);
  ok('計分板總分在本關不變（只記題數）', JSON.stringify(await scores(p)) === JSON.stringify(sc0), await scores(p));
  await shot(p, '2_進度列_多組');
  // 手機上也記一題：第 2 題由隊C 答對（手機點組別卡）
  await nextQ(p); await reveal(p);
  await hp.waitForSelector('#host .tcard'); await sleep(500);
  const hteam = await hp.evaluate(() => [...document.querySelectorAll('#host .tcard')].map((c) => ({ w: c.classList.contains('watch'), t: c.innerText.replace(/\s+/g, ' ') })));
  ok('手機組別卡：隊A 灰色觀戰、其他三組顯示「0題／1題」', hteam[0].w && !hteam[1].w && /觀戰/.test(hteam[0].t) && /1題/.test(hteam[1].t) && /0題/.test(hteam[2].t), hteam);
  await hp.screenshot({ path: path.join(SHOT, '主持人手機_追分進行中組別卡.png') });
  await hp.click('#host .tcard:nth-child(3) .tc-main'); await sleep(500);
  const b2 = await txt(p, '#chasebar');
  ok('手機點隊C：進度列隊C 答對 1 題', /隊C 答對 1 題/.test(b2), b2);
  // 手機點觀戰組
  await hp.click('#host .tcard:nth-child(1) .tc-main'); await sleep(500);
  ok('手機點觀戰組：投影提示「這組本關觀戰」', /這組本關觀戰/.test(await flashTxt(p)));
  // 重新整理：追分狀態恢復（第 3 題前）
  await nextQ(p);
  await p.reload(); await p.waitForSelector('[data-act="resume"]'); await lib.opened(p); await p.click('[data-act="resume"]'); await sleep(900);
  ok('重新整理後續玩：回到第 3 題、進度列保留（隊B 1 題、隊C 1 題）', (await scr(p)) === 'q' && /Q03/.test(await qno(p)) && /隊B 答對 1 題/.test(await txt(p, '#chasebar')) && /隊C 答對 1 題/.test(await txt(p, '#chasebar')), { q: await qno(p), bar: await txt(p, '#chasebar') });
  const g = await saved(p);
  ok('存檔裡有追分狀態（上場組、獎池、各題答對的組）', g.chase && g.chase.kind === 'on' && g.chase.poolQ === 60 && JSON.stringify(g.chase.up) === '[1,2,3]' && g.chase.res[0] === 1 && g.chase.res[1] === 2, g.chase);
  // 之後：隊B 再答對 3 題（第 3、4、5 題）、隊C 再 2 題（6、7）、隊D 3 題（8、9、10）→ B4 C3 D3 → 16、15、15
  const plan = { 2: 1, 3: 1, 4: 1, 5: 2, 6: 2, 7: 3, 8: 3, 9: 3 };
  for (let qi = 2; qi < 10; qi++) {
    await reveal(p);
    if (plan[qi] != null) { await p.keyboard.press('Digit' + (plan[qi] + 1)); await sleep(250); }
    if (qi < 9) await nextQ(p);
  }
  const last = await txt(p, '#chasebar');
  ok('第 10 題後進度列：B 4 題 +6、C 3 題 約 +4.5、D 3 題 約 +4.5', /隊B 答對 4 題 約 \+6/.test(last) && /隊C 答對 3 題 約 \+4\.5/.test(last) && /隊D 答對 3 題 約 \+4\.5/.test(last), last);
  await shot(p, '4_進度列_多組_第10題');
  const sc1 = await scores(p);
  ok('走完 10 題總分仍不變', JSON.stringify(sc1) === '[30,10,10,10]', sc1);
  const s = await toSettle(p);
  ok('第 10 題後按 →（含系列小結）：進追分結算畫面', s === 'chaseend', s);
  const ce = await txt(p, '.ce');
  ok('追分結算畫面：隊B 答對 4 題 → +6、隊C 3 題 → +5、隊D 3 題 → +5', /隊B 答對 4 題 → \+6 分/.test(ce) && /隊C 答對 3 題 → \+5 分/.test(ce) && /隊D 答對 3 題 → \+5 分/.test(ce), ce);
  ok('結算畫面還沒寫進總分', JSON.stringify(await scores(p)) === '[30,10,10,10]');
  await sleep(2600); await shot(p, '5_追分結算畫面_一般');
  const hs = await txt(hp, '#host');
  ok('手機結算卡：各組得分與「確認加分」鈕', /答對 4 題/.test(hs) && /確認加分/.test(await txt(hp, '#host')), hs);
  await hp.screenshot({ path: path.join(SHOT, '主持人手機_結算卡.png') });
  // 按錯鍵：結算畫面按數字鍵不加分
  await p.keyboard.press('Digit2'); await sleep(300);
  ok('結算畫面按數字鍵：不加分、提示先確認', /追分結算中/.test(await flashTxt(p)) && JSON.stringify(await scores(p)) === '[30,10,10,10]');
  // 手機按確認
  await hp.click('#host .hb.tall[data-cmd="next"]'); await sleep(900);
  ok('手機確認後：總分 16、15、15（隊A 30 不變）', JSON.stringify(await scores(p)) === '[30,16,15,15]', await scores(p));
  ok('確認後進一般結算畫面（本關得分長條）', (await scr(p)) === 'result' && /\+6/.test(await txt(p, '.endA')), await txt(p, '.endA'));
  // 復原：一次復原整關
  await p.keyboard.press('z'); await sleep(700);
  ok('復原一次：整關追分撤回、回到追分結算畫面、總分回 30、10、10、10', (await scr(p)) === 'chaseend' && JSON.stringify(await scores(p)) === '[30,10,10,10]', { s: await scr(p), sc: await scores(p) });
  await p.keyboard.press('Enter'); await sleep(900);
  ok('重新確認：16、15、15', JSON.stringify(await scores(p)) === '[30,16,15,15]', await scores(p));
  await ctx.close();
};

// ---------- 兩強兩弱 22,22,8,8（獎池 10.5）：各 5 題 → 13、13 ----------
ALL['兩強兩弱'] = async () => {
  const ctx = await newCtx(); const p = await newGame(ctx, 4, [22, 22, 8, 8], '兩強兩弱');
  await openRound(p, A.key); await enter(p);
  const ann = await txt(p, '.chase-intro');
  ok('公布畫面：獎池 10.5、每題約 1.05、隊C 隊D 上場、觀戰隊A 隊B', /10\.5/.test(ann) && /1\.05/.test(ann) && /隊C/.test(ann) && /隊D/.test(ann) && /觀戰：\s*隊A.*隊B/.test(ann), ann);
  await toQ(p);
  const marks = []; for (let q = 0; q < 10; q++) marks[q] = [q < 5 ? 'Digit3' : 'Digit4'];
  const bars = await playAll(p, marks);
  ok('進度列：第 5 題後 隊C 5 題約 +5.3（5.25）、隊D 0 題', /隊C 答對 5 題 約 \+5\.3/.test(bars[4]) && /隊D 答對 0 題/.test(bars[4]), bars[4]);
  await toSettle(p);
  const ce = await txt(p, '.ce');
  ok('結算畫面：各答對 5 題 → +5 分（5.25 四捨五入）', /隊C 答對 5 題 → \+5 分/.test(ce) && /隊D 答對 5 題 → \+5 分/.test(ce), ce);
  await enter(p);
  ok('確認後總分 22、22、13、13', JSON.stringify(await scores(p)) === '[22,22,13,13]', await scores(p));
  await ctx.close();
};

// ---------- 墊底同分 20,18,11,11（獎池 5.25）：各 5 題 → 14 ----------
ALL['墊底同分'] = async () => {
  const ctx = await newCtx(); const p = await newGame(ctx, 4, [20, 18, 11, 11], '墊底同分');
  await openRound(p, A.key); await enter(p);
  const ann = await txt(p, '.chase-intro');
  ok('公布畫面：獎池 5.25', /獎池/.test(ann) && /5\.25/.test(ann) && /隊C/.test(ann) && /隊D/.test(ann), ann);
  await toQ(p);
  const marks = []; for (let q = 0; q < 10; q++) marks[q] = [q < 5 ? 'Digit3' : q < 10 ? 'Digit4' : ''];
  // 隊C 第 1～5 題、隊D 第 6～10 題 → 各 5 題
  await playAll(p, marks);
  await toSettle(p);
  const ce = await txt(p, '.ce');
  ok('結算：各 5 題 → +3 分', /隊C 答對 5 題 → \+3 分/.test(ce) && /隊D 答對 5 題 → \+3 分/.test(ce), ce);
  await enter(p);
  ok('確認後總分 20、18、14、14', JSON.stringify(await scores(p)) === '[20,18,14,14]', await scores(p));
  await ctx.close();
};

// ---------- 三組上場 30,20,12,8（獎池 16.5，含第二名）：3、4、3 題 ----------
ALL['三組上場'] = async () => {
  const ctx = await newCtx(); const p = await newGame(ctx, 4, [30, 20, 12, 8], '三組上場');
  await openRound(p, A.key); await enter(p);
  const ann = await txt(p, '.chase-intro');
  ok('公布畫面：獎池 16.5、每題約 1.65、三組上場', /16\.5/.test(ann) && /1\.65/.test(ann) && /隊B/.test(ann) && /隊C/.test(ann) && /隊D/.test(ann), ann);
  await toQ(p);
  // B 3 題（1～3）、C 4 題（4～7）、D 3 題（8～10）
  const marks = []; for (let q = 0; q < 10; q++) marks[q] = [q < 3 ? 'Digit2' : q < 7 ? 'Digit3' : 'Digit4'];
  const chq = [];
  await playAll(p, marks, async () => { chq.push(await p.evaluate(() => ({ ch: !!document.querySelector('.q-body.type-choice'), rush: [...document.querySelectorAll('.q-head .q-mode')].some((e) => e.textContent.trim() === '搶答') }))); });
  ok('兩組以上上場：選擇題的題目上方標「搶答」（這關選擇題改搶答）', chq.some((x) => x.ch) && chq.filter((x) => x.ch).every((x) => x.rush), chq.map((x) => (x.ch ? (x.rush ? 'C✓' : 'C✗') : '-')).join(''));
  await toSettle(p);
  const ce = await txt(p, '.ce');
  ok('結算：B 3 題 → +5、C 4 題 → +7、D 3 題 → +5', /隊B 答對 3 題 → \+5 分/.test(ce) && /隊C 答對 4 題 → \+7 分/.test(ce) && /隊D 答對 3 題 → \+5 分/.test(ce), ce);
  await enter(p);
  ok('確認後總分 30、25、19、13', JSON.stringify(await scores(p)) === '[30,25,19,13]', await scores(p));
  await ctx.close();
};

// ---------- 一組上場 20,18,17,5：全對（搶 2 分大逆轉）＋ Shift 取消 ＋ 復原 ----------
ALL['一組全對'] = async () => {
  const ctx = await newCtx(); const p = await newGame(ctx, 4, [20, 18, 17, 5], '一組全對');
  await openRound(p, A.key);
  const hp = await ctx.newPage(); watch(hp, '一組-手機'); await hp.setViewportSize({ width: 390, height: 844 }); await hp.goto(BASE + 'presenter.html'); await sleep(900);
  const card = await txt(hp, '#host');
  ok('手機確認卡（一組）：5 題 +6、8 題 +12、全對 +12 並搶 2 分、追到 17', /答對 5 題 \+6/.test(card) && /8 題 \+12/.test(card) && /全對 \+12/.test(card) && /搶 2 分/.test(card) && /17/.test(card), card);
  await hp.screenshot({ path: path.join(SHOT, '主持人手機_確認卡_一組.png') });
  await p.keyboard.press('Enter'); await sleep(900);
  const ann = await txt(p, '.chase-intro');
  ok('公布畫面（一組）：隊D 目前 5 分；答對 5 題 +6、8 題 +12、全部答對 +12 再搶 2 分；觀戰三組', /隊D/.test(ann) && /目前 5 分/.test(ann) && /答對 5 題 \+6/.test(ann) && /答對 8 題 \+12/.test(ann) && /全部答對 \+12/.test(ann) && /搶 2 分/.test(ann) && /觀戰：\s*隊A.*隊B.*隊C/.test(ann), ann);
  await shot(p, '1_公布畫面_一組');
  await toQ(p); await reveal(p);
  await p.keyboard.press('Digit4'); await sleep(250);
  ok('一組：第 1 題記答對後進度列顯示 1 題、刻度條有 5／8／10 門檻', /答對 1 題/.test(await txt(p, '#chasebar')) && (await p.$$('#chasebar .cb-tick')).length === 3, await txt(p, '#chasebar'));
  await p.keyboard.press('Digit4'); await sleep(250);
  ok('同一題再按同一組：提示這題已記答對', /這題已記答對/.test(await flashTxt(p)), await flashTxt(p));
  await p.keyboard.press('Shift+Digit4'); await sleep(250);
  ok('Shift+數字取消這題答對 → 0 題', /答對 0 題/.test(await txt(p, '#chasebar')), await txt(p, '#chasebar'));
  await p.keyboard.press('Shift+Digit4'); await sleep(250);
  ok('沒記答對時取消：提示不用取消', /不用取消/.test(await flashTxt(p)), await flashTxt(p));
  await p.keyboard.press('z'); await sleep(300);   // 復原＝回到「已記答對」前一步的反向：取消紀錄被復原＝恢復答對
  ok('Z 復原上一個動作（取消）→ 又回到 1 題', /答對 1 題/.test(await txt(p, '#chasebar')), await txt(p, '#chasebar'));
  const marks = []; for (let q = 1; q < 10; q++) marks[q] = ['Digit4'];
  const bars = [];
  for (let qi = 0; qi < 10; qi++) {
    if (qi > 0) { await reveal(p); await p.keyboard.press('Digit4'); await sleep(250); }
    bars.push(await txt(p, '#chasebar'));
    if (qi === 4) await shot(p, '2_進度列_一組刻度條_5題');
    if (qi === 7) await shot(p, '2_進度列_一組刻度條_8題');
    if (qi < 9) await nextQ(p);
  }
  ok('進度列門檻亮起：第 5 題後 +6、第 8 題後 +12、第 10 題 +14（含搶 2 分）', /答對 5 題 \+6/.test(bars[4]) && /答對 8 題 \+12/.test(bars[7]) && /答對 10 題 \+14/.test(bars[9]), [bars[4], bars[7], bars[9]]);
  const lit = await p.evaluate(() => [...document.querySelectorAll('#chasebar .cb-tick')].map((t) => t.classList.contains('on')));
  ok('第 10 題三個刻度全亮', JSON.stringify(lit) === '[true,true,true]', lit);
  await shot(p, '2_進度列_一組刻度條_全對');
  ok('走完仍不改總分', JSON.stringify(await scores(p)) === '[20,18,17,5]');
  await toSettle(p);
  const ce = await txt(p, '.ce');
  ok('結算畫面：全對大逆轉、隊D 答對 10 題 → +14 分、隊A 搶走 2 分 → -2 分', (await p.$('.ce.is-steal')) !== null && /大逆轉/.test(ce) && /隊D 答對 10 題 → \+14 分/.test(ce) && /隊A 搶走 2 分 → -2 分/.test(ce) && /5→19/.test(ce.replace(/\s/g, '')) && /20→18/.test(ce.replace(/\s/g, '')), ce);
  await sleep(2600); await shot(p, '5_追分結算畫面_全對大逆轉');
  const hs = await txt(hp, '#host');
  ok('手機結算卡寫出全部答對搶 2 分', /全部答對/.test(hs) && /搶 2 分/.test(hs), hs);
  await hp.screenshot({ path: path.join(SHOT, '主持人手機_結算卡_全對大逆轉.png') });
  await enter(p);
  ok('確認後：隊A 18、隊B 18、隊C 17、隊D 19（掉隊組 19 對 18 變第一）', JSON.stringify(await scores(p)) === '[18,18,17,19]', await scores(p));
  await p.keyboard.press('z'); await sleep(700);
  ok('復原一次：回到結算前（20,18,17,5）', JSON.stringify(await scores(p)) === '[20,18,17,5]' && (await scr(p)) === 'chaseend', { sc: await scores(p), s: await scr(p) });
  // 再復原：回到第 10 題的答對紀錄（逐題）
  await p.keyboard.press('z'); await sleep(500);
  const g2 = await saved(p);
  ok('再復原：撤回第 10 題的答對（只剩 9 題）', g2.chase.res.filter((x) => x === 3).length === 9 && g2.chase.res[9] === -1, g2.chase.res);
  await ctx.close();
};

// ---------- 一組上場：只答對 5 題 → 一半（11）；3 組 20,18,5 → 追到 18、full 13 ----------
ALL['一組半'] = async () => {
  const ctx = await newCtx(); const p = await newGame(ctx, 4, [20, 18, 17, 5], '一組半');
  await openRound(p, A.key); await enter(p); await toQ(p);
  const marks = []; for (let q = 0; q < 10; q++) marks[q] = q % 2 === 0 ? ['Digit4'] : [];   // 5 題
  await playAll(p, marks);
  await toSettle(p);
  const ce = await txt(p, '.ce');
  ok('只答對 5 題：結算 +6、沒有大逆轉', (await p.$('.ce.is-steal')) === null && /隊D 答對 5 題 → \+6 分/.test(ce), ce);
  await sleep(2600); await shot(p, '5_追分結算畫面_一組一半');
  await enter(p);
  ok('確認後 20、18、17、11', JSON.stringify(await scores(p)) === '[20,18,17,11]', await scores(p));
  await ctx.close();
  // 3 組
  const ctx3 = await newCtx(); const q = await newGame(ctx3, 3, [20, 18, 5], '三隊');
  await openRound(q, A.key); await enter(q);
  const a3 = await txt(q, '.chase-intro');
  ok('3 組 20,18,5：追到 18（差 13）；5 題 +7、8 題 +13', /18/.test(a3) && /答對 5 題 \+7/.test(a3) && /答對 8 題 \+13/.test(a3) && /全部答對 \+13/.test(a3) && /觀戰：\s*隊A.*隊B/.test(a3), a3);
  await shot(q, '1_公布畫面_三組追上一名');
  await ctx3.close();
};

// ---------- ⚙ 關閉、不追分、沒有 chase、一般計分 ----------
ALL['不啟動'] = async () => {
  // (a) ⚙ 設定「第 6 關追分」關掉 → 完全照一般系列關卡
  let ctx = await newCtx(); let p = await newGame(ctx, 4, [30, 10, 10, 10], '設定關閉');
  await p.keyboard.press('o'); await sleep(500);
  ok('⚙ 設定有「第 6 關追分」開關且預設開', await p.evaluate(() => { const c = [...document.querySelectorAll('.set-sec')].find((x) => /第 6 關追分/.test(x.innerText)); const i = c && c.querySelector('input[type=checkbox]'); return !!i && i.checked; }));
  await p.evaluate(() => { const c = [...document.querySelectorAll('.set-sec')].find((x) => /第 6 關追分/.test(x.innerText)); c.scrollIntoView({ block: 'center' }); }); await sleep(300);
  await p.screenshot({ path: path.join(SHOT, '設定_第6關追分開關.png') });
  await p.evaluate(() => { const c = [...document.querySelectorAll('.set-sec')].find((x) => /第 6 關追分/.test(x.innerText)); c.querySelector('input[type=checkbox]').click(); });
  await sleep(300); await p.keyboard.press('Escape'); await sleep(300);
  await openRound(p, A.key);
  ok('開關關掉：第 6 關完全照一般系列關卡（一般片頭、沒有進度列）', (await p.$('.chase-intro')) === null && /系列關卡/.test(await txt(p, '.round-intro')) && !(await txt(p, '#chasebar')));
  await toQ(p); await reveal(p);
  const b = await scores(p); await p.keyboard.press('Digit2'); await sleep(400);
  ok('開關關掉：數字鍵直接加總分', (await scores(p))[1] > b[1], { b, a: await scores(p) });
  await ctx.close();
  // (b) 不追分，照一般玩（N 鍵）
  ctx = await newCtx(); p = await newGame(ctx, 4, [30, 10, 10, 10], '不追分');
  await openRound(p, A.key);
  ok('追分準備畫面提示列預設隱藏（2026-12-24）', (await txt(p, '#hints')) === '');
  await p.keyboard.press('h'); await sleep(300);
  ok('追分準備畫面提示列寫「N 不追分」', /N 不追分/.test(await txt(p, '#hints')), await txt(p, '#hints'));
  await p.keyboard.press('h'); await sleep(300);
  await p.keyboard.press('n'); await sleep(700);
  ok('按 N：不追分，改一般系列片頭', (await p.$('.chase-intro')) === null && /系列關卡/.test(await txt(p, '.round-intro')));
  await toQ(p); await reveal(p);
  const b2 = await scores(p); await p.keyboard.press('Digit2'); await sleep(400);
  ok('不追分：數字鍵直接加總分', (await scores(p))[1] > b2[1] && !(await txt(p, '#chasebar')), { b2, a: await scores(p) });
  await ctx.close();
  // (c) 手機按「不追分」
  ctx = await newCtx(); p = await newGame(ctx, 4, [30, 10, 10, 10], '手機不追分');
  await openRound(p, A.key);
  const hp = await ctx.newPage(); watch(hp, '不追分-手機'); await hp.setViewportSize({ width: 390, height: 844 }); await hp.goto(BASE + 'presenter.html'); await sleep(900);
  await hp.click('#btn-more'); await sleep(300); await hp.click('#btn-chase'); await sleep(800);
  ok('手機按「不追分，照一般玩」：投影改一般系列片頭', (await p.$('.chase-intro')) === null && /已選擇不追分/.test(await txt(hp, '#host')));
  await ctx.close();
  // (d) 沒有 chase：獨立關卡與示範關預覽、一般關卡計分
  ctx = await newCtx(); p = await ctx.newPage(); watch(p, '示範關預覽');
  await p.goto(BASE + 'index.html?preview=round:DEMO'); await sleep(1200);
  ok('示範關預覽（?preview=round:DEMO）：不啟動追分（沒有進度列、片頭正常）', (await p.$('.chase-intro')) === null && !(await txt(p, '#chasebar')) && (await scr(p)) === 'intro');
  await ctx.close();
  ctx = await newCtx(); p = await ctx.newPage(); watch(p, '整關試播');
  await p.goto(BASE + 'index.html?preview=round:' + A.key); await sleep(1500);
  ok('整關試播（?preview=round:第 6 關）：不啟動追分、一般系列片頭', (await p.$('.chase-intro')) === null && /系列關卡/.test(await txt(p, '.round-intro')), await txt(p, '.round-intro'));
  await ctx.close();
  // 一般關卡計分不受影響：第 1 關按數字鍵照題目分數加總分
  ctx = await newCtx(); p = await newGame(ctx, 4, [30, 10, 10, 10], '一般關卡');
  await openRound(p, A.first); await enter(p); await toQ(p); await reveal(p);
  const b3 = await scores(p); await p.keyboard.press('Digit2'); await sleep(400); await p.keyboard.press('Shift+Digit3'); await sleep(400);
  const a3 = await scores(p);
  ok('一般關卡：數字鍵加分、Shift+數字扣分照舊，沒有進度列', a3[1] > b3[1] && a3[2] < b3[2] && !(await txt(p, '#chasebar')) && (await p.$('.chase-intro')) === null, { b3, a3 });
  await p.keyboard.press('z'); await sleep(300);
  ok('一般關卡：Z 復原一次照舊', (await scores(p))[2] === b3[2], await scores(p));
  await ctx.close();
};

// ---------- 中途回選單再進同一關：追分紀錄沿用（審查退回修正） ----------
ALL['回選單'] = async () => {
  const toMenu = async (p) => { await p.keyboard.press('q'); await sleep(400); await p.keyboard.press('q'); await sleep(700); };
  const res = async (p) => ((await saved(p)).chase || {}).res;
  const cntOf = (r) => (r || []).filter((x) => x >= 0).length;
  let ctx = await newCtx(); let p = await newGame(ctx, 4, [30, 12, 11, 10], '回選單');
  await openRound(p, A.key); await enter(p); await toQ(p);
  for (const k of ['Digit2', 'Digit3', 'Digit4']) { await reveal(p); await p.keyboard.press(k); await sleep(250); if (k !== 'Digit4') await nextQ(p); }
  ok('前 3 題記了 T2、T3、T4', cntOf(await res(p)) === 3, await res(p));
  await toMenu(p);
  ok('按兩次 Q 回到選單', (await scr(p)) === 'menu');
  await openRound(p, A.key);
  let g = await saved(p);
  ok('再進同一關：沿用追分紀錄（已公布、res 仍 3 題、獎池 15）', g.chase.pub === true && cntOf(g.chase.res) === 3 && g.chase.poolQ === 60 && g.chase.kind === 'on', g.chase);
  await toQ(p);
  ok('進度列正確（B、C、D 各 1 題）', /隊B 答對 1 題/.test(await txt(p, '#chasebar')) && /隊C 答對 1 題/.test(await txt(p, '#chasebar')) && /隊D 答對 1 題/.test(await txt(p, '#chasebar')), await txt(p, '#chasebar'));
  await p.keyboard.press('z'); await sleep(400);
  ok('回來後按 Z：確實撤回第 3 題（res 變 2 題、D 回 0 題）', cntOf(await res(p)) === 2 && (await res(p))[2] === -1, await res(p));
  // 續玩：第 4～6 題 B、7～8 題 C、9～10 題 D、第 3 題補回 D → B 4、C 3、D 3?  這裡 D 只記 9、10 題＋第 3 題補記
  const plan = { 2: 3, 3: 1, 4: 1, 5: 1, 6: 2, 7: 2, 8: 3, 9: 3 };
  for (let qi = 0; qi < 10; qi++) { await reveal(p); if (plan[qi] != null) { await p.keyboard.press('Digit' + (plan[qi] + 1)); await sleep(250); } if (qi < 9) await nextQ(p); }
  await toSettle(p);
  const ce = await txt(p, '.ce');
  ok('續玩到結算：B 4 題 +6、C 3 題 +5、D 3 題 +5', /隊B 答對 4 題 → \+6 分/.test(ce) && /隊C 答對 3 題 → \+5 分/.test(ce) && /隊D 答對 3 題 → \+5 分/.test(ce), ce);
  await enter(p);
  ok('確認後總分 30、18、16、15', JSON.stringify(await scores(p)) === '[30,18,16,15]', await scores(p));
  // 結算後回選單再進：不會再加一次
  await p.keyboard.press('q'); await sleep(600);
  await openRound(p, A.key);
  ok('結算後再進：不能再追分（一般片頭、結算狀態保留）', (await p.$('.chase-intro')) === null && (await saved(p)).chase.settled === true);
  await toQ(p);
  for (let qi = 0; qi < 10; qi++) { await reveal(p); if (qi < 9) await nextQ(p); }
  await p.keyboard.press('Enter'); await sleep(700); if ((await scr(p)) === 'setend') { await p.keyboard.press('Enter'); await sleep(900); }
  ok('走到結算：直接進一般結算、提示已加分、總分不再加', (await scr(p)) === 'result' && JSON.stringify(await scores(p)) === '[30,18,16,15]', { s: await scr(p), sc: await scores(p) });
  await ctx.close();
  // 開新比賽：追分與 history 全新
  ctx = await newCtx(); p = await newGame(ctx, 4, [30, 12, 11, 10], '回選單-A');
  await openRound(p, A.key); await enter(p); await toQ(p); await reveal(p); await p.keyboard.press('Digit2'); await sleep(250);
  await p.close();
  p = await newGame(ctx, 4, [30, 12, 11, 10], '回選單-新比賽');
  g = await saved(p);
  ok('開新比賽：追分狀態與歷史紀錄都是空的', !g.chase && g.history.length === 0, { chase: g.chase, h: g.history.length });
  await openRound(p, A.key); await enter(p); await toQ(p); await reveal(p); await p.keyboard.press('Digit3'); await sleep(250);
  await p.keyboard.press('z'); await sleep(300);
  ok('新比賽按 Z 只撤回新紀錄', cntOf(await res(p)) === 0, await res(p));
  // 按 N 不追分：移除逐題紀錄
  await p.keyboard.press('Digit3'); await sleep(250);
  await toMenu(p); await openRound(p, A.key);
  await p.keyboard.press('n'); await sleep(600);
  g = await saved(p);
  ok('按 N 不追分：G.history 裡的追分紀錄一起移除', g.chase.kind === 'off' && !g.history.some((h) => h.cq || h.chase), g.history);
  await p.keyboard.press('z'); await sleep(300);
  ok('不追分後按 Z：沒有追分紀錄可動（提示沒有可復原）', /沒有可以復原/.test(await flashTxt(p)), await flashTxt(p));
  await ctx.close();
  // ⚙ 關掉：已記的題數不加分、紀錄清掉
  ctx = await newCtx(); p = await newGame(ctx, 4, [30, 12, 11, 10], '回選單-設定關');
  await openRound(p, A.key); await enter(p); await toQ(p); await reveal(p); await p.keyboard.press('Digit2'); await sleep(250);
  await toMenu(p);
  await p.keyboard.press('o'); await sleep(500);
  await p.evaluate(() => { const c = [...document.querySelectorAll('.set-sec')].find((x) => /第 6 關追分/.test(x.innerText)); c.querySelector('input[type=checkbox]').click(); });
  await sleep(300); await p.keyboard.press('Escape'); await sleep(300);
  await openRound(p, A.key);
  g = await saved(p);
  ok('⚙ 關掉後再進：照一般玩、追分狀態與歷史清掉、總分沒加', !g.chase && g.history.length === 0 && JSON.stringify(await scores(p)) === '[30,12,11,10]' && (await p.$('.chase-intro')) === null, { chase: g.chase, h: g.history.length });
  await ctx.close();
};

// ---------- 狀態組合（第二輪審查退回）：追分紀錄只在 開新比賽／換題組／N／⚙ 關 時清；已結算的在 N、⚙ 關時不清 ----------
ALL['狀態組合'] = async () => {
  const toMenu = async (p) => { await p.keyboard.press('q'); await sleep(400); await p.keyboard.press('q'); await sleep(700); };
  const cntOf = (r) => (r || []).filter((x) => x >= 0).length;
  const plan = { 0: 1, 1: 1, 2: 1, 3: 1, 4: 2, 5: 2, 6: 2, 7: 3, 8: 3, 9: 3 };   // B4、C3、D3 → 16、15、15
  const playSettle = async (p) => {   // 從選單進第 6 關、公布、走完 10 題、結算確認
    await openRound(p, A.key); await enter(p); await toQ(p);
    const marks = []; for (let q = 0; q < 10; q++) marks[q] = ['Digit' + (plan[q] + 1)];
    await playAll(p, marks); await toSettle(p); await enter(p);
  };
  const setOpt = async (p, on) => { await p.keyboard.press('o'); await sleep(500);
    await p.evaluate((want) => { const c = [...document.querySelectorAll('.set-sec')].find((x) => /第 6 關追分/.test(x.innerText)); const i = c.querySelector('input[type=checkbox]'); if (i.checked !== want) i.click(); }, on);
    await sleep(300); await p.keyboard.press('Escape'); await sleep(400); };
  // ① 審查重現 1：結算確認 → 進別關 → 回選單點第 6 關：不能再追分、不重算；Z 先撤別關，再按才撤整關追分
  let ctx = await newCtx(); let p = await newGame(ctx, 4, [30, 10, 10, 10], '狀態組合-1');
  await playSettle(p);
  ok('① 結算確認：總分 16、15、15', JSON.stringify(await scores(p)) === '[30,16,15,15]', await scores(p));
  await p.keyboard.press('Enter'); await sleep(900);   // 結算頁 Enter → 下一關片頭
  ok('① 進入其他關（結算頁 Enter）', (await scr(p)) === 'intro');
  await enter(p); await toQ(p); await reveal(p); await p.keyboard.press('Digit2'); await sleep(300);
  const sOther = await scores(p);
  ok('① 其他關按數字鍵：照一般加分', sOther[1] > 16, sOther);
  await p.keyboard.press('z'); await sleep(400);
  ok('① 在其他關按 Z：先撤回其他關的分數（16、15、15 仍在，追分仍是已結算）', JSON.stringify(await scores(p)) === '[30,16,15,15]' && (await saved(p)).chase.settled === true, await scores(p));
  await toMenu(p); await openRound(p, A.key);
  let g = await saved(p);
  ok('① 回選單再點第 6 關：沒有追分公布畫面、不重算（獎池仍 15、仍是已結算）', (await p.$('.chase-intro')) === null && g.chase.settled === true && g.chase.poolQ === 60 && JSON.stringify(g.chase.s0) === '[30,10,10,10]', { settled: g.chase.settled, poolQ: g.chase.poolQ, s0: g.chase.s0 });
  await p.keyboard.press('z'); await sleep(500);
  ok('① 再按一次 Z：才撤回整關追分（回 30、10、10、10）', JSON.stringify(await scores(p)) === '[30,10,10,10]', await scores(p));
  await ctx.close();
  // ② 審查重現 2：結算確認 → ⚙ 關（已結算不清）→ 換題組 → 還沒開始任何關就按 Z：不能撤舊題組的追分
  ctx = await newCtx(); p = await newGame(ctx, 4, [30, 10, 10, 10], '狀態組合-2');
  await playSettle(p);
  await p.keyboard.press('q'); await sleep(600);   // 結算頁 → 選單
  await setOpt(p, false);
  g = await saved(p);
  ok('② 已結算後 ⚙ 關掉：不清（紀錄與歷史都在）', g.chase && g.chase.settled === true && g.history.some((h) => h.chase), { chase: !!g.chase, h: g.history.length });
  await setOpt(p, true);
  await p.click('[data-act="pickedit"]'); await sleep(500);
  await p.click(`[data-group="${B.group}"]`); await waitScreen(p, 'intro'); await p.keyboard.press('q'); await sleep(700);
  g = await saved(p);
  ok('② 換題組：已結算的追分紀錄與歷史留著（Z 仍可撤回）、總分保留、本場已追分', g.chase && g.chase.settled === true && g.history.some((h) => h.chase) && g.chaseDone === true && g.group !== A.groupKey && JSON.stringify(await scores(p)) === '[30,16,15,15]', { chase: !!g.chase, h: g.history.length, grp: g.group, done: g.chaseDone, sc: await scores(p) });
  await p.keyboard.press('z'); await sleep(400);
  ok('② 換題組後按 Z：撤回整關追分（回 30、10、10、10）、本場回到可追分', JSON.stringify(await scores(p)) === '[30,10,10,10]' && (await saved(p)).chaseDone === false, { sc: await scores(p), f: await flashTxt(p) });
  await ctx.close();
  // ③ 審查重現 3：追分進行中 ⚙ 關掉（用 O 開，預設是主題範圍也要看得到）→ 進度列消失、紀錄清掉、Z 不動、照一般玩
  ctx = await newCtx(); p = await newGame(ctx, 4, [30, 10, 10, 10], '狀態組合-3');
  await openRound(p, A.key); await enter(p); await toQ(p); await reveal(p); await p.keyboard.press('Digit2'); await sleep(300);
  ok('③ 進行中有進度列、記了 1 題', /隊B 答對 1 題/.test(await txt(p, '#chasebar')));
  await p.keyboard.press('o'); await sleep(500);
  const scope = await p.evaluate(() => document.getElementById('scope').value);
  const vis = await p.evaluate(() => { const c = [...document.querySelectorAll('.set-sec')].find((x) => /第 6 關追分/.test(x.innerText)); const i = c && c.querySelector('input[type=checkbox]'); return !!i && !i.disabled && i.checked; });
  ok('③ 在題目畫面按 O（範圍＝主題 ' + scope + '）也看得到、可勾的「第 6 關追分」', scope !== 'global' && vis, { scope, vis });
  await p.evaluate(() => { const c = [...document.querySelectorAll('.set-sec')].find((x) => /第 6 關追分/.test(x.innerText)); c.querySelector('input[type=checkbox]').click(); });
  await sleep(400); await p.keyboard.press('Escape'); await sleep(500);
  g = await saved(p);
  ok('③ 切到關：進度列消失、G.chase 清掉、history 無追分紀錄', !(await txt(p, '#chasebar')) && !g.chase && !g.history.some((h) => h.cq || h.chase), { chase: g.chase, h: g.history.length });
  await p.keyboard.press('z'); await sleep(300);
  ok('③ 之後 Z 不動追分（沒有可復原）', /沒有可以復原/.test(await flashTxt(p)), await flashTxt(p));
  const b0 = await scores(p); await p.keyboard.press('Digit3'); await sleep(400);
  ok('③ 之後數字鍵照一般加總分', (await scores(p))[2] > b0[2], { b0, a: await scores(p) });
  await ctx.close();
  // ④ 其他組合：未公布時 N；進行中離開進別關（不清）再回；重新整理；已確認後進第 6 關只能一般玩
  ctx = await newCtx(); p = await newGame(ctx, 4, [30, 10, 10, 10], '狀態組合-4');
  await openRound(p, A.key); await toMenu(p); g = await saved(p);
  ok('④ 未公布就回選單：紀錄保留（未公布）', g.chase && g.chase.pub === false && g.chase.kind === 'on');
  await openRound(p, A.first); await toMenu(p); g = await saved(p);
  ok('④ 進別關再回選單：追分紀錄不清', g.chase && g.chase.kind === 'on' && g.chase.key === A.key);
  await openRound(p, A.key); await enter(p); await toQ(p); await reveal(p); await p.keyboard.press('Digit2'); await sleep(300);
  await p.reload(); await p.waitForSelector('[data-act="resume"]'); await lib.opened(p); await p.click('[data-act="resume"]'); await sleep(800);
  g = await saved(p);
  ok('④ 重新整理：進度與紀錄恢復', (await scr(p)) === 'q' && cntOf(g.chase.res) === 1 && /隊B 答對 1 題/.test(await txt(p, '#chasebar')));
  await p.keyboard.press('ArrowLeft'); await sleep(500);
  ok('④ 上一題（回到過場／片頭）：紀錄不變', cntOf((await saved(p)).chase.res) === 1, await scr(p));
  await ctx.close();
};

// ---------- 一場一次（老大 12-18）：結算確認過一次，本場不再追分；只有開新比賽重置 ----------
ALL['一場一次'] = async () => {
  const toMenu = async (p) => { await p.keyboard.press('q'); await sleep(400); await p.keyboard.press('q'); await sleep(700); };
  const plan = { 0: 1, 1: 1, 2: 1, 3: 1, 4: 2, 5: 2, 6: 2, 7: 3, 8: 3, 9: 3 };   // B4、C3、D3 → 16、15、15
  const play = async (p, key) => { await openRound(p, key); await enter(p); await toQ(p); const m = []; for (let q = 0; q < 10; q++) m[q] = ['Digit' + (plan[q] + 1)]; await playAll(p, m); };
  const playSettle = async (p, key) => { await play(p, key); await toSettle(p); await enter(p); };
  const switchTo = async (p, idx) => { await p.click('[data-act="pickedit"]'); await sleep(500); await p.click(`[data-group="${idx}"]`); await waitScreen(p, 'intro'); await p.keyboard.press('q'); await sleep(700); };   // 換題組＝開始那個題組，再回它的關卡選單
  const plain = async (p) => (await p.$('.chase-intro')) === null && /系列關卡/.test(await txt(p, '.round-intro'));
  const done = async (p) => (await saved(p)).chaseDone;
  const S = '[30,16,15,15]';
  // A：確認 → 換題組選回第 1 個題組 → 第 6 關照一般玩
  let ctx = await newCtx(); let p = await newGame(ctx, 4, [30, 10, 10, 10], '一場一次-A');
  ok('A 開局：本場還沒追分', (await done(p)) === false);
  await playSettle(p, A.key);
  ok('A 確認：30,16,15,15、chaseDone = true', JSON.stringify(await scores(p)) === S && (await done(p)) === true, await scores(p));
  await p.keyboard.press('q'); await sleep(600);
  await switchTo(p, A.group);
  let g = await saved(p);
  ok('A 換題組選回第 1 個題組：已結算紀錄與歷史留著、總分不變', g.group === A.groupKey && g.chase && g.chase.settled === true && g.history.some((h) => h.chase) && JSON.stringify(await scores(p)) === S, { grp: g.group, sc: await scores(p) });
  await openRound(p, A.key);
  ok('A 再進第 6 關：不出追分畫面、照一般系列片頭', await plain(p), await txt(p, '.round-intro'));
  await toMenu(p);
  // B：換到 第 3 個題組走第 6 關也不追分
  await switchTo(p, C.group);
  g = await saved(p);
  ok('B 換到第 3 個題組：chaseDone 仍 true', g.group === C.groupKey && g.chaseDone === true);
  await openRound(p, C.key);
  ok('B 第 3 個題組第 6 關：不追分、照一般玩', await plain(p), await txt(p, '.round-intro'));
  await toMenu(p);
  // C：換題組後按 Z，依 history 順序撤回整關；再確認只加一次；之後仍不能追
  await p.keyboard.press('z'); await sleep(500);
  g = await saved(p);
  ok('C 換題組後按 Z：整關追分撤回（30,10,10,10）、chaseDone = false、提示', JSON.stringify(await scores(p)) === '[30,10,10,10]' && g.chaseDone === false && /已復原第 6 關追分加分/.test(await flashTxt(p)), { sc: await scores(p), f: await flashTxt(p), done: g.chaseDone });
  await ctx.close();
  // C2：沒換題組，在結算畫面後 Z 撤回 → 回結算畫面再確認 → 只加一次、之後不能再追
  ctx = await newCtx(); p = await newGame(ctx, 4, [30, 10, 10, 10], '一場一次-C2');
  await playSettle(p, A.key);
  await p.keyboard.press('z'); await sleep(600);
  ok('C2 結算後 Z：回追分結算畫面、30,10,10,10、chaseDone = false', (await scr(p)) === 'chaseend' && JSON.stringify(await scores(p)) === '[30,10,10,10]' && (await done(p)) === false, { s: await scr(p), sc: await scores(p) });
  await p.keyboard.press('Enter'); await sleep(900);
  ok('C2 再確認：只加一次 30,16,15,15、chaseDone = true', JSON.stringify(await scores(p)) === S && (await done(p)) === true, await scores(p));
  await p.keyboard.press('Enter'); await sleep(500);
  await toMenu(p); await openRound(p, A.key);
  ok('C2 再進第 6 關：仍不能追分、總分仍 30,16,15,15', await plain(p) && JSON.stringify(await scores(p)) === S, await scores(p));
  // E：重新整理後仍有效
  await p.reload(); await p.waitForSelector('[data-act="resume"]'); await lib.opened(p); await p.click('[data-act="resume"]'); await sleep(800);
  ok('E 重新整理後 chaseDone 仍 true', (await done(p)) === true);
  await toMenu(p); await openRound(p, A.key);
  ok('E 重新整理後進第 6 關：不追分', await plain(p));
  await ctx.close();
  // D：還沒確認就換題組 → 紀錄清掉；第 3 個題組第 6 關用新分數正常追分
  ctx = await newCtx(); p = await newGame(ctx, 4, [30, 10, 10, 10], '一場一次-D');
  await openRound(p, A.key); await enter(p); await toQ(p); await reveal(p); await p.keyboard.press('Digit2'); await sleep(300);
  await toMenu(p);
  await p.evaluate(() => { const g = JSON.parse(localStorage.getItem('chillquiz.game')); g.teams.forEach((t, i) => { t.score = [30, 12, 11, 10][i]; }); localStorage.setItem('chillquiz.game', JSON.stringify(g)); });
  await p.reload(); await p.waitForSelector('[data-act="resume"]'); await lib.opened(p); await p.click('[data-act="resume"]'); await sleep(800);
  await switchTo(p, C.group);
  g = await saved(p);
  ok('D 沒確認就換題組：追分紀錄與歷史清掉、chaseDone = false', !g.chase && g.history.length === 0 && g.chaseDone === false, { chase: !!g.chase, h: g.history.length });
  await openRound(p, C.key);
  g = await saved(p);
  ok('D 第 3 個題組第 6 關：照新分數 30,12,11,10 正常追分', (await p.$('.chase-intro')) !== null && g.chase.kind === 'on' && g.chase.grp === C.groupKey && JSON.stringify(g.chase.s0) === '[30,12,11,10]', { k: g.chase && g.chase.kind, s0: g.chase && g.chase.s0 });
  await ctx.close();
  // F：開新比賽後可再追分
  ctx = await newCtx(); p = await newGame(ctx, 4, [30, 10, 10, 10], '一場一次-F1');
  await playSettle(p, A.key);
  ok('F 第一場確認過：chaseDone = true', (await done(p)) === true);
  await p.close();
  p = await newGame(ctx, 4, [30, 10, 10, 10], '一場一次-F2');
  ok('F 開新比賽：chaseDone = false', (await done(p)) === false);
  await openRound(p, A.key);
  ok('F 新比賽第 6 關：正常追分', (await p.$('.chase-intro')) !== null);
  await ctx.close();
};

(async () => {
  browser = await chromium.launch();
  const want = process.argv.slice(2), names = Object.keys(ALL).filter((k) => !want.length || want.includes(k));
  for (const k of names) {
    console.log('===== ' + k + ' =====');
    try { await ALL[k](); } catch (e) { ok(`場景「${k}」執行到最後（${e.message.split('\n')[0]}）`, false); }
  }
  await browser.close();
  console.log('\nconsole 錯誤：' + (errors.length ? '\n' + errors.join('\n') : '無'));
  const fail = out.filter((x) => !x.pass);
  console.log(`\n合計 ${out.length} 項，失敗 ${fail.length} 項`);
  fail.forEach((f) => console.log('  FAIL ' + f.name));
  process.exit(fail.length || errors.length ? 1 : 0);
})();
