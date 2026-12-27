// F-20 第 6 關追分（追分核心）實測：用真的題組 rounds.json 第 1 個題組（追分關照題組的 chase 挑；12-26 起是一般選擇題關，測試瀏覽器裡換成問答、選擇混合題）從開場選題組開始，
// 用程式設定各組分數到各種局面，跑到第 6 關、走完 10 題，驗證公布畫面、搶答擋住、結算數字、確認後總分、復原、重新整理、⚙ 關閉、沒有 chase 的情況，
// 同時開主持人手機頁（presenter.html，手機尺寸）測確認卡與結算鈕；截圖存系統暫存資料夾（環境變數 SHOT 可改），網址用 BASE 或 PORT 改
// 用法：python3 -m http.server 8765 &；（「手機追分」「手機追分排順序」兩個場景要連線程式：PORT=8800 跑整支）NODE_PATH=/opt/node-tools/node_modules node tests/舞台師/第6關追分.js [場景名稱…]（不指定就全跑）
const CHASE_ON = () => { if (!localStorage.getItem('chillquiz.settings')) localStorage.setItem('chillquiz.settings', JSON.stringify({ global: { chase: { on: true } } })); };   // 追分 ⚙ 預設關（老大 12-27），測試先打開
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

// 一般片頭（不是追分公布畫面）：系列關卡寫「系列關卡」，一般關卡有「共 N 題」（2026-12-26 起各題組的追分關改成一般選擇題關，不再是系列）
const normalIntro = (t) => /系列關卡|共 \d+ 題/.test(t);
// 追分關要有問答題也有選擇題：2026-12-26 起追分關都是純選擇題，測試瀏覽器裡把第 1 個題組的追分關換成別的題組裡問答、選擇混合關卡的題目（不改 bank/）
const g0ids = new Set(lib.data.groups[0].rounds.flatMap((k) => (lib.round(k) || { ids: [] }).ids));
const MIX = lib.data.groups.flatMap((g) => g.rounds).map(lib.round).find((r) => { if (!r || r.series || r.ids.some((id) => g0ids.has(id))) return false; const t = r.ids.map((id) => lib.questions[id] && lib.questions[id].status !== 'off' && lib.questions[id].type); return t.every(Boolean) && t.includes('open') && t.includes('choice'); });
if (!A.series && !MIX) throw new Error('找不到可借用的問答、選擇混合關卡');
let browser;
async function newCtx(w = 1920, h = 1080) {
  const c = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: +process.env.DPR || 1, serviceWorkers: 'block' }); await c.addInitScript(CHASE_ON);
  if (!A.series) await c.route('**/bank/rounds.json*', (r) => { const d = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'bank/rounds.json'), 'utf8')); d.rounds.find((x) => x.key === A.key).ids = MIX.ids; r.fulfill({ contentType: 'application/json', body: JSON.stringify(d) }); });
  return c;
}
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
const isChoice = (p) => p.evaluate(() => !!document.querySelector('.q-body.type-choice'));
const qno = (p) => p.evaluate(() => (document.querySelector('.q-no') || {}).textContent || '');
// 沒手機、這題沒記任何組答對就按下一步：先提醒一次（S-8），再按一次才走
async function goOn(p) { await p.keyboard.press('Enter'); await sleep(200); if (/沒有人加分/.test(await flashTxt(p))) await p.keyboard.press('Enter'); }
async function nextQ(p) { const a = await qno(p); await goOn(p); for (let i = 0; i < 30; i++) { await sleep(150); if ((await scr(p)) !== 'q' || (await qno(p)) !== a) break; } await sleep(250); }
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
async function toSettle(p) { await goOn(p); await sleep(700); if ((await scr(p)) === 'setend') { await p.keyboard.press('Enter'); await sleep(900); } return scr(p); }

const ALL = {};
// ---------- 純計算（核心公式，第五版規則 2026-12-25）：目標分數、上場組、每題分數、無條件捨去 ----------
// [分數, T, 上場組序號, 上場組每題分數, 全對得分, 全對後總分]
const TRIALS = [
  [[36, 29, 22, 13], 32.5, [1, 2, 3], [0.35, 1.05, 1.95], [3, 10, 19], [32, 32, 32]],
  [[37, 23, 20, 6], 30, [1, 2, 3], [0.7, 1, 2.4], [7, 10, 24], [30, 30, 30]],
  [[22, 22, 8, 8], 22, [2, 3], [1.4, 1.4], [14, 14], [22, 22]],
  [[20, 18, 17, 5], 18, [3], [1.3], [13], [18]],
];
ALL['公式'] = async () => {
  const ctx = await newCtx(); const p = await ctx.newPage(); watch(p, '公式'); await p.goto(BASE + 'index.html'); await sleep(500);
  const j = JSON.stringify;
  for (const [sc, T, up, per, full, fin] of TRIALS) {
    const r = await p.evaluate((sc) => { const Q = window.QUIZ, x = Q.chasePlan(sc); return { target: x.target, up: x.up, watch: x.watch, per: x.up.map((i) => Math.round((x.target - sc[i]) * 10) / 100), full: x.up.map((i) => Q.chaseGain(x, i, 10)), settle: Q.chaseSettle(x, sc.map(() => 10)) }; }, sc);
    ok(`試算 ${sc.join('、')} → T ${T}、上場 ${up.length} 組、每題 ${per.join('／')}、全對得 ${full.join('／')}（總分 ${fin.join('／')}）`,
      r.target === T && j(r.up) === j(up) && j(r.per) === j(per) && j(r.full) === j(full) && j(up.map((i) => sc[i] + r.settle[i])) === j(fin) && r.watch.every((i) => r.settle[i] === 0), r);
  }
  const R = await p.evaluate(() => {
    const Q = window.QUIZ, pl = (s) => Q.chasePlan(s), o = {};
    o.near = pl([16, 15, 15, 14]);
    o.gap5 = pl([20, 15, 15, 14]);   // 差剛好 5 分不上場
    o.topGap5 = pl([25, 20, 10]).target;   // 一二名剛好差 5 → T＝第二名
    o.topGap6 = pl([26, 20, 10]).target;   // 差 6 → 中間
    o.two = pl([30, 10]);
    const h = pl([36, 29, 22, 13]); o.half = [0, 1, 2, 5].map((c) => Q.chaseGain(h, 1, c)); o.watchGain = Q.chaseGain(h, 0, 10);
    o.n12 = Q.chaseGain(Object.assign(pl([20, 18, 17, 5]), { n: 12 }), 3, 12); o.n12mid = Q.chaseGain(Object.assign(pl([20, 18, 17, 5]), { n: 12 }), 3, 6);
    o.capped = Q.chaseGain(pl([20, 18, 17, 5]), 3, 99);
    return o;
  });
  ok('四組接近 16,15,15,14 → 無人上場', R.near === null);
  ok('差剛好 5 分不上場（20,15,15,14：只有 14 上場）', j(R.gap5.up) === '[3]', R.gap5.up);
  ok('一二名差 5 → T＝第二名 20；差 6 → T＝中間 23', R.topGap5 === 20 && R.topGap6 === 23, [R.topGap5, R.topGap6]);
  ok('2 組 30,10 → T 20、第二組上場', R.two.target === 20 && j(R.two.up) === '[1]', R.two);
  ok('小數無條件捨去：29 分組 0、1、2、5 題 → 0、0、0（0.7）、1（1.75）；觀戰組 0', j(R.half) === '[0,0,0,1]' && R.watchGain === 0, R.half);
  ok('題數用實際值：12 題全對得 13、6 題 6（6.5 捨去）；超過題數不多給', R.n12 === 13 && R.n12mid === 6 && R.capped === 13, [R.n12, R.n12mid, R.capped]);
  await ctx.close();
};

// ---------- 四組試算的公布畫面與手機確認卡 ----------
ALL['試算畫面'] = async () => {
  for (const [sc, T, up, per] of TRIALS) {
    const ctx = await newCtx(); const p = await newGame(ctx, 4, sc, '試算' + sc.join('-'));
    await openRound(p, A.key);
    const hp = await ctx.newPage(); watch(hp, '試算-手機'); await hp.setViewportSize({ width: 390, height: 844 }); await hp.goto(BASE + 'presenter.html'); await sleep(900);
    const card = await txt(hp, '#host');
    await p.keyboard.press('Enter'); await sleep(1200);
    const ann = await txt(p, '.chase-intro');
    const has = (t) => up.every((i) => t.includes(`隊${'ABCD'[i]}`)) && t.includes(`全對可到 ${Math.floor(T)} 分`) && !/進位|四捨五入/.test(t) && !/1 題 \+|每題 \+/.test(t);
    ok(`${sc.join('、')} 公布畫面：目標 ${T}、上場組與全對可到、沒有每題分數`, has(ann) && ann.includes('目標分數 ' + T + ' 分') && /關卡結束後依答對題數一次加分/.test(ann) && (await p.$$('.ch-team')).length === up.length, ann);
    ok(`${sc.join('、')} 手機確認卡：同樣的目標、沒有每題分數`, has(card) && card.includes('目標 ' + T + ' 分'), card);
    ok(`${sc.join('、')} 沒有舊規則字樣`, !/獎池|搶 2 分|拿一半|拿全部|大逆轉/.test(ann + card));
    const fit = await p.evaluate(() => [...document.querySelectorAll('.chase-intro > *:not(.keyhint)')].every((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= 1080 && r.left >= 0 && r.right <= 1920; }));
    ok(`${sc.join('、')} 公布畫面完整在 1920×1080 內`, fit);
    await shot(p, '1_公布畫面_' + sc.join('-'));
    await ctx.close();
  }
};

// ---------- 一般：分數接近 → 照一般系列關卡 ----------
ALL['接近'] = async () => {
  const ctx = await newCtx(); const p = await newGame(ctx, 4, [16, 15, 15, 14], '接近');
  await openRound(p, A.key);
  ok('分數接近：第 6 關是一般系列片頭（沒有追分公布畫面）', (await p.$('.chase-intro')) === null && normalIntro(await txt(p, '.round-intro')), await txt(p, '.round-intro'));
  const hp = await ctx.newPage(); watch(hp, '接近-手機'); await hp.setViewportSize({ width: 390, height: 844 }); await hp.goto(BASE + 'presenter.html'); await sleep(900);
  const card = await txt(hp, '#host');
  ok('手機確認卡寫「分數接近，照一般關卡玩」', /分數接近，照一般關卡玩/.test(card), card);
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
  ok('手機確認卡：列出 3 個上場組、目標 20、沒有每題分數', /目標 20 分/.test(card) && !/1 題 \+/.test(card) && /隊B/.test(card) && /隊C/.test(card) && /隊D/.test(card) && /觀戰/.test(card) && /隊A/.test(card), card);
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
  ok('公布畫面（多組）：標題、目標 20、沒有每題分數、上場 3 組、觀戰 1 組', /追分關卡/.test(ann) && /目標分數 20 分/.test(ann) && !/1 題 \+/.test(ann) && /隊B/.test(ann) && /隊C/.test(ann) && /隊D/.test(ann) && /觀戰：\s*隊A/.test(ann), ann);
  ok('公布畫面不露出作品名與題目', !A.series || !new RegExp(A.title + '|火影|鳴人|忍者|NARUTO|疾風').test(await p.evaluate(() => document.body.innerText)), null);
  await shot(p, '1_公布畫面_多組');
  ok('手機頁（公布後、開始前）也沒有出現作品名', !A.series || !new RegExp(A.title + '|火影|鳴人|忍者|NARUTO|疾風').test(await hp.evaluate(() => document.body.innerText)), null);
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
  if (await isChoice(p)) { ok('第 1 題是選擇題：第二組也記得到（答對的組都加）', /隊C 答對（第 1 題）/.test(f2), f2); await p.keyboard.press('Shift+Digit3'); await sleep(300); }
  else ok('問答題同一題已有組答對，再按別組：提示「這題已有組答對」', /這題已有組答對/.test(f2), f2);
  const b1 = await txt(p, '#chasebar');
  ok('進度列：隊B 答對 1 題、隊C 0 題、右側目標 20、沒有累計分', /隊B 答對 1 題/.test(b1) && /隊C 答對 0 題/.test(b1) && /目標 20/.test(b1) && !/\+/.test(b1), b1);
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
  ok('存檔裡有追分狀態（上場組、目標、各題答對的組）', g.chase && g.chase.kind === 'on' && g.chase.target === 20 && JSON.stringify(g.chase.up) === '[1,2,3]' && JSON.stringify(g.chase.res.slice(0, 2)) === '[[1],[2]]', g.chase);
  // 之後：隊B 再答對 3 題（第 3、4、5 題）、隊C 再 2 題（6、7）、隊D 3 題（8、9、10）→ B4 C3 D3 → 14、13、13
  const plan = { 2: 1, 3: 1, 4: 1, 5: 2, 6: 2, 7: 3, 8: 3, 9: 3 };
  for (let qi = 2; qi < 10; qi++) {
    await reveal(p);
    if (plan[qi] != null) { await p.keyboard.press('Digit' + (plan[qi] + 1)); await sleep(250); }
    if (qi < 9) await nextQ(p);
  }
  const last = await txt(p, '#chasebar');
  ok('第 10 題後進度列：B 4 題、C 3 題、D 3 題、沒有累計分', /隊B 答對 4 題/.test(last) && /隊C 答對 3 題/.test(last) && /隊D 答對 3 題/.test(last) && !/\+/.test(last), last);
  await shot(p, '4_進度列_多組_第10題');
  const sc1 = await scores(p);
  ok('走完 10 題總分仍不變', JSON.stringify(sc1) === '[30,10,10,10]', sc1);
  const s = await toSettle(p);
  ok('第 10 題後按 →（含系列小結）：進追分結算畫面', s === 'chaseend', s);
  const ce = await txt(p, '.ce');
  ok('追分結算畫面：B 4 題 +4、C 3 題 +3、D 3 題 +3', /隊B 答對 4 題 → \+4 分/.test(ce) && /隊C 答對 3 題 → \+3 分/.test(ce) && /隊D 答對 3 題 → \+3 分/.test(ce) && /目標 20 分/.test(ce), ce);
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
  ok('手機確認後：總分 14、13、13（隊A 30 不變）', JSON.stringify(await scores(p)) === '[30,14,13,13]', await scores(p));
  ok('確認後進一般結算畫面（本關得分長條）', (await scr(p)) === 'result' && /\+4/.test(await txt(p, '.endA')), await txt(p, '.endA'));
  // 復原：一次復原整關
  await p.keyboard.press('z'); await sleep(700);
  ok('復原一次：整關追分撤回、回到追分結算畫面、總分回 30、10、10、10', (await scr(p)) === 'chaseend' && JSON.stringify(await scores(p)) === '[30,10,10,10]', { s: await scr(p), sc: await scores(p) });
  await p.keyboard.press('Enter'); await sleep(900);
  ok('重新確認：14、13、13', JSON.stringify(await scores(p)) === '[30,14,13,13]', await scores(p));
  await ctx.close();
};

// ---------- 依 marks 走完 10 題、結算、確認：兩強兩弱、墊底同分、三組上場、實測四局面 ----------
const playCase = async (name, sc, keys, gains, final) => {
  const ctx = await newCtx(); const p = await newGame(ctx, 4, sc, name);
  await openRound(p, A.key); await enter(p); await toQ(p);
  await playAll(p, keys.split('').map((k) => (k === '-' ? [] : ['Digit' + k])));
  await toSettle(p);
  const ce = await txt(p, '.ce');
  ok(`${name} ${sc.join('、')}：結算 ${gains.map(([t, c, g]) => `隊${t} ${c} 題 +${g}`).join('、')}`, gains.every(([t, c, g]) => new RegExp(`隊${t} 答對 ${c} 題 → \\+?${g} 分`).test(ce)), ce);
  await sleep(2000); await shot(p, '5_追分結算畫面_' + name);
  await enter(p);
  ok(`${name} 確認後總分 ${final.join('、')}`, JSON.stringify(await scores(p)) === JSON.stringify(final), await scores(p));
  await ctx.close();
};
ALL['兩強兩弱'] = () => playCase('兩強兩弱', [22, 22, 8, 8], '3333344444', [['C', 5, 7], ['D', 5, 7]], [22, 22, 15, 15]);
ALL['墊底同分'] = () => playCase('墊底同分', [20, 18, 11, 11], '3333344444', [['C', 5, 3], ['D', 5, 3]], [20, 18, 14, 14]);
ALL['三組上場'] = () => playCase('三組上場', [30, 20, 12, 8], '2223333444', [['B', 3, 1], ['C', 4, 5], ['D', 3, 5]], [30, 21, 17, 13]);
ALL['實測局面'] = async () => {
  await playCase('實測36', [36, 29, 22, 13], '2223334444', [['B', 3, 1], ['C', 3, 3], ['D', 4, 7]], [36, 30, 25, 20]);
  await playCase('實測37', [37, 23, 20, 6], '2233344444', [['B', 2, 1], ['C', 3, 3], ['D', 5, 12]], [37, 24, 23, 18]);
};

// ---------- 選擇題：答對的組都加（問答題仍一題一組） ----------
ALL['選擇題多組'] = async () => {
  const ctx = await newCtx(); const p = await newGame(ctx, 4, [36, 29, 22, 13], '選擇題');
  await openRound(p, A.key); await enter(p); await toQ(p);
  let choice = false, open = false, label = false;
  for (let qi = 0; qi < 10; qi++) {
    await reveal(p);
    const c = await isChoice(p);
    label = label || (await p.evaluate(() => [...document.querySelectorAll('.q-head .q-mode')].some((e) => e.textContent.trim() === '搶答')));
    if (c && !choice) {
      choice = true;
      for (const k of ['Digit2', 'Digit3', 'Digit4']) { await p.keyboard.press(k); await sleep(250); }
      const r = (await saved(p)).chase.res[qi];
      ok('選擇題：三個上場組都記得到', JSON.stringify(r) === '[1,2,3]', r);
      await p.keyboard.press('Shift+Digit3'); await sleep(250);
      ok('選擇題：Shift 取消只取消那一組', JSON.stringify((await saved(p)).chase.res[qi]) === '[1,3]');
      await p.keyboard.press('z'); await sleep(250);
      ok('選擇題：Z 復原取消 → 三組都在', JSON.stringify([...(await saved(p)).chase.res[qi]].sort()) === '[1,2,3]');
      await p.keyboard.press('z'); await sleep(250);
      ok('選擇題：再按 Z 撤回最後記的那一組（隊D）', JSON.stringify((await saved(p)).chase.res[qi]) === '[1,2]');
      await shot(p, '2_選擇題多組');
    } else if (!c && !open) {
      open = true;
      await p.keyboard.press('Digit2'); await sleep(250); await p.keyboard.press('Digit3'); await sleep(250);
      ok('問答題：同一題只記一組', JSON.stringify((await saved(p)).chase.res[qi]) === '[1]' && /這題已有組答對/.test(await flashTxt(p)));
    }
    if (qi < 9) await nextQ(p);
  }
  ok('這關有選擇題也有問答題、題目上方沒有「搶答」標籤', choice && open && !label, { choice, open, label });
  await ctx.close();
};

// ---------- 一組上場 20,18,17,5：全對剛好到 T 18（不搶分、不超過）＋ Shift 取消 ＋ 復原 ----------
ALL['一組全對'] = async () => {
  const ctx = await newCtx(); const p = await newGame(ctx, 4, [20, 18, 17, 5], '一組全對');
  await openRound(p, A.key);
  const hp = await ctx.newPage(); watch(hp, '一組-手機'); await hp.setViewportSize({ width: 390, height: 844 }); await hp.goto(BASE + 'presenter.html'); await sleep(900);
  await p.keyboard.press('Enter'); await sleep(900);
  const ann = await txt(p, '.chase-intro');
  ok('公布畫面（一組）：隊D 目前 5 分、目標 18、沒有每題分數；觀戰三組', /隊D/.test(ann) && /目前 5 分/.test(ann) && /目標分數 18 分/.test(ann) && !/1 題 \+/.test(ann) && /觀戰：\s*隊A.*隊B.*隊C/.test(ann), ann);
  await toQ(p); await reveal(p);
  await p.keyboard.press('Digit4'); await sleep(250);
  ok('一組：進度列顯示 1 題、目標 18、沒有累計分與舊刻度條', /答對 1 題/.test(await txt(p, '#chasebar')) && !/\+/.test(await txt(p, '#chasebar')) && /目標 18/.test(await txt(p, '#chasebar')) && !(await p.$('#chasebar .cb-tick')), await txt(p, '#chasebar'));
  await p.keyboard.press('Digit4'); await sleep(250);
  ok('同一題再按同一組：提示這題已記答對', /這題已記答對/.test(await flashTxt(p)), await flashTxt(p));
  await p.keyboard.press('Shift+Digit4'); await sleep(250);
  ok('Shift+數字取消這題答對 → 0 題', /答對 0 題/.test(await txt(p, '#chasebar')), await txt(p, '#chasebar'));
  await p.keyboard.press('Shift+Digit4'); await sleep(250);
  ok('沒記答對時取消：提示不用取消', /不用取消/.test(await flashTxt(p)), await flashTxt(p));
  await p.keyboard.press('z'); await sleep(300);
  ok('Z 復原上一個動作（取消）→ 又回到 1 題', /答對 1 題/.test(await txt(p, '#chasebar')), await txt(p, '#chasebar'));
  for (let qi = 1; qi < 10; qi++) { await nextQ(p); await reveal(p); await p.keyboard.press('Digit4'); await sleep(250); }
  ok('第 10 題進度列：10 題、沒有累計分', /答對 10 題/.test(await txt(p, '#chasebar')) && !/\+/.test(await txt(p, '#chasebar')), await txt(p, '#chasebar'));
  await shot(p, '2_進度列_一組全對');
  ok('走完仍不改總分', JSON.stringify(await scores(p)) === '[20,18,17,5]');
  await toSettle(p);
  const ce = await txt(p, '.ce');
  ok('結算：隊D 10 題 → +13、5→18；沒有搶分、沒有第一名那一列', /隊D 答對 10 題 → \+13 分/.test(ce) && /5→18/.test(ce.replace(/\s/g, '')) && !/隊A|大逆轉|搶/.test(ce) && (await p.$$('.ce-row')).length === 1, ce);
  const hs = await txt(hp, '#host');
  ok('手機結算卡：+13、5 → 18、沒有搶分字樣', /\+13 分/.test(hs) && /5 → 18/.test(hs) && !/搶 2 分|大逆轉/.test(hs), hs);
  await enter(p);
  ok('確認後：20、18、17、18', JSON.stringify(await scores(p)) === '[20,18,17,18]', await scores(p));
  await p.keyboard.press('z'); await sleep(700);
  ok('復原一次：回到結算前（20,18,17,5）', JSON.stringify(await scores(p)) === '[20,18,17,5]' && (await scr(p)) === 'chaseend', { sc: await scores(p), s: await scr(p) });
  await p.keyboard.press('z'); await sleep(500);
  const g2 = await saved(p);
  ok('再復原：撤回第 10 題的答對（只剩 9 題）', g2.chase.res.filter((x) => x.includes(3)).length === 9 && !g2.chase.res[9].length, g2.chase.res);
  await ctx.close();
};

// ---------- 一組上場只答對 5 題（6.5 捨去）；3 組 ----------
ALL['一組半'] = async () => {
  await playCase('一組半', [20, 18, 17, 5], '4-4-4-4-4-', [['D', 5, 6]], [20, 18, 17, 11]);
  const ctx3 = await newCtx(); const q = await newGame(ctx3, 3, [20, 18, 5], '三隊');
  await openRound(q, A.key); await enter(q);
  const a3 = await txt(q, '.chase-intro');
  ok('3 組 20,18,5：目標 18；觀戰兩組', /目標分數 18 分/.test(a3) && /全對可到 18 分/.test(a3) && /觀戰：\s*隊A.*隊B/.test(a3), a3);
  await shot(q, '1_公布畫面_三組');
  await ctx3.close();
};

// ---------- 更新前開的比賽（舊規則的追分紀錄）續玩：換成現在的規則 ----------
ALL['舊存檔'] = async () => {
  const ctx = await newCtx(); const p = await newGame(ctx, 4, [30, 10, 10, 10], '舊存檔');
  await openRound(p, A.key); await enter(p); await toQ(p);
  await p.evaluate(() => { const g = JSON.parse(localStorage.getItem('chillquiz.game')); const c = g.chase; delete c.v; delete c.s0v; Object.assign(c, { solo: false, poolQ: 60, pool: 15, target: 20, need: 10 }); c.res = c.res.map((_, i) => (i < 2 ? i + 1 : -1)); localStorage.setItem('chillquiz.game', JSON.stringify(g)); });
  await p.reload(); await p.waitForSelector('[data-act="resume"]'); await lib.opened(p); await p.click('[data-act="resume"]'); await sleep(900);
  const c = (await saved(p)).chase;
  ok('舊紀錄換成新格式（目標 20、答對紀錄保留）、進度列正常', c.v === 5 && c.target === 20 && JSON.stringify(c.res.slice(0, 3)) === '[[1],[2],[]]' && /隊B 答對 1 題/.test(await txt(p, '#chasebar')), { res: c.res.slice(0, 3), bar: await txt(p, '#chasebar') });
  await ctx.close();
};

// ---------- ⚙ 關閉、不追分、沒有 chase、一般計分 ----------
ALL['不啟動'] = async () => {
  // (a) ⚙ 設定「第 6 關追分」關掉 → 完全照一般系列關卡
  let ctx = await newCtx(); let p = await newGame(ctx, 4, [30, 10, 10, 10], '設定關閉');
  await p.keyboard.press('o'); await sleep(500);
  ok('⚙ 設定有「第 6 關追分」開關（測試先打開）', await p.evaluate(() => { const c = [...document.querySelectorAll('.set-sec')].find((x) => /第 6 關追分/.test(x.innerText)); const i = c && c.querySelector('input[type=checkbox]'); return !!i && i.checked; }));
  await p.evaluate(() => { const c = [...document.querySelectorAll('.set-sec')].find((x) => /第 6 關追分/.test(x.innerText)); c.scrollIntoView({ block: 'center' }); }); await sleep(300);
  await p.screenshot({ path: path.join(SHOT, '設定_第6關追分開關.png') });
  await p.evaluate(() => { const c = [...document.querySelectorAll('.set-sec')].find((x) => /第 6 關追分/.test(x.innerText)); c.querySelector('input[type=checkbox]').click(); });
  await sleep(300); await p.keyboard.press('Escape'); await sleep(300);
  await openRound(p, A.key);
  ok('開關關掉：第 6 關完全照一般系列關卡（一般片頭、沒有進度列）', (await p.$('.chase-intro')) === null && normalIntro(await txt(p, '.round-intro')) && !(await txt(p, '#chasebar')));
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
  ok('按 N：不追分，改一般系列片頭', (await p.$('.chase-intro')) === null && normalIntro(await txt(p, '.round-intro')));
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
  ok('整關試播（?preview=round:第 6 關）：不啟動追分、一般系列片頭', (await p.$('.chase-intro')) === null && normalIntro(await txt(p, '.round-intro')), await txt(p, '.round-intro'));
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
  const cntOf = (r) => (r || []).filter((x) => x.length).length;
  let ctx = await newCtx(); let p = await newGame(ctx, 4, [30, 12, 11, 10], '回選單');
  await openRound(p, A.key); await enter(p); await toQ(p);
  for (const k of ['Digit2', 'Digit3', 'Digit4']) { await reveal(p); await p.keyboard.press(k); await sleep(250); if (k !== 'Digit4') await nextQ(p); }
  ok('前 3 題記了 T2、T3、T4', cntOf(await res(p)) === 3, await res(p));
  await toMenu(p);
  ok('按兩次 Q 回到選單', (await scr(p)) === 'menu');
  await openRound(p, A.key);
  let g = await saved(p);
  ok('再進同一關：沿用追分紀錄（已公布、res 仍 3 題、目標 21）', g.chase.pub === true && cntOf(g.chase.res) === 3 && g.chase.target === 21 && g.chase.kind === 'on', g.chase);
  await toQ(p);
  ok('進度列正確（B、C、D 各 1 題）', /隊B 答對 1 題/.test(await txt(p, '#chasebar')) && /隊C 答對 1 題/.test(await txt(p, '#chasebar')) && /隊D 答對 1 題/.test(await txt(p, '#chasebar')), await txt(p, '#chasebar'));
  await p.keyboard.press('z'); await sleep(400);
  ok('回來後按 Z：確實撤回第 3 題（res 變 2 題、D 回 0 題）', cntOf(await res(p)) === 2 && !(await res(p))[2].length, await res(p));
  // 續玩：第 4～6 題 B、7～8 題 C、9～10 題 D、第 3 題補回 D → B 4、C 3、D 3?  這裡 D 只記 9、10 題＋第 3 題補記
  const plan = { 2: 3, 3: 1, 4: 1, 5: 1, 6: 2, 7: 2, 8: 3, 9: 3 };
  for (let qi = 0; qi < 10; qi++) { await reveal(p); if (plan[qi] != null) { await p.keyboard.press('Digit' + (plan[qi] + 1)); await sleep(250); } if (qi < 9) await nextQ(p); }
  await toSettle(p);
  const ce = await txt(p, '.ce');
  ok('續玩到結算：B 4 題 +3、C 3 題 +3、D 3 題 +3', /隊B 答對 4 題 → \+3 分/.test(ce) && /隊C 答對 3 題 → \+3 分/.test(ce) && /隊D 答對 3 題 → \+3 分/.test(ce), ce);
  await enter(p);
  ok('確認後總分 30、15、14、13', JSON.stringify(await scores(p)) === '[30,15,14,13]', await scores(p));
  // 結算後回選單再進：不會再加一次
  await p.keyboard.press('q'); await sleep(600);
  await openRound(p, A.key);
  ok('結算後再進：不能再追分（一般片頭、結算狀態保留）', (await p.$('.chase-intro')) === null && (await saved(p)).chase.settled === true);
  await toQ(p);
  for (let qi = 0; qi < 10; qi++) { await reveal(p); if (qi < 9) await nextQ(p); }
  await goOn(p); await sleep(700); if ((await scr(p)) === 'setend') { await p.keyboard.press('Enter'); await sleep(900); }
  ok('走到結算：直接進一般結算、提示已加分、總分不再加', (await scr(p)) === 'result' && JSON.stringify(await scores(p)) === '[30,15,14,13]', { s: await scr(p), sc: await scores(p) });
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
  const cntOf = (r) => (r || []).filter((x) => x.length).length;
  const plan = { 0: 1, 1: 1, 2: 1, 3: 1, 4: 2, 5: 2, 6: 2, 7: 3, 8: 3, 9: 3 };   // B4、C3、D3 → 14、13、13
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
  ok('① 結算確認：總分 14、13、13', JSON.stringify(await scores(p)) === '[30,14,13,13]', await scores(p));
  await p.keyboard.press('Enter'); await sleep(900);   // 結算頁 Enter → 下一關片頭
  ok('① 進入其他關（結算頁 Enter）', (await scr(p)) === 'intro');
  await enter(p); await toQ(p); await reveal(p); await p.keyboard.press('Digit2'); await sleep(300);
  const sOther = await scores(p);
  ok('① 其他關按數字鍵：照一般加分', sOther[1] > 14, sOther);
  await p.keyboard.press('z'); await sleep(400);
  ok('① 在其他關按 Z：先撤回其他關的分數（14、13、13 仍在，追分仍是已結算）', JSON.stringify(await scores(p)) === '[30,14,13,13]' && (await saved(p)).chase.settled === true, await scores(p));
  await toMenu(p); await openRound(p, A.key);
  let g = await saved(p);
  ok('① 回選單再點第 6 關：沒有追分公布畫面、不重算（目標仍 20、仍是已結算）', (await p.$('.chase-intro')) === null && g.chase.settled === true && g.chase.target === 20 && JSON.stringify(g.chase.s0) === '[30,10,10,10]', { settled: g.chase.settled, target: g.chase.target, s0: g.chase.s0 });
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
  ok('② 換題組：已結算的追分紀錄與歷史留著（Z 仍可撤回）、總分保留、本場已追分', g.chase && g.chase.settled === true && g.history.some((h) => h.chase) && g.chaseDone === true && g.group !== A.groupKey && JSON.stringify(await scores(p)) === '[30,14,13,13]', { chase: !!g.chase, h: g.history.length, grp: g.group, done: g.chaseDone, sc: await scores(p) });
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
  const plan = { 0: 1, 1: 1, 2: 1, 3: 1, 4: 2, 5: 2, 6: 2, 7: 3, 8: 3, 9: 3 };   // B4、C3、D3 → 14、13、13
  const play = async (p, key) => { await openRound(p, key); await enter(p); await toQ(p); const m = []; for (let q = 0; q < 10; q++) m[q] = ['Digit' + (plan[q] + 1)]; await playAll(p, m); };
  const playSettle = async (p, key) => { await play(p, key); await toSettle(p); await enter(p); };
  const switchTo = async (p, idx) => { await p.click('[data-act="pickedit"]'); await sleep(500); await p.click(`[data-group="${idx}"]`); await waitScreen(p, 'intro'); await p.keyboard.press('q'); await sleep(700); };   // 換題組＝開始那個題組，再回它的關卡選單
  const plain = async (p) => (await p.$('.chase-intro')) === null && normalIntro(await txt(p, '.round-intro'));
  const done = async (p) => (await saved(p)).chaseDone;
  const S = '[30,14,13,13]';
  // A：確認 → 換題組選回第 1 個題組 → 第 6 關照一般玩
  let ctx = await newCtx(); let p = await newGame(ctx, 4, [30, 10, 10, 10], '一場一次-A');
  ok('A 開局：本場還沒追分', (await done(p)) === false);
  await playSettle(p, A.key);
  ok('A 確認：30,14,13,13、chaseDone = true', JSON.stringify(await scores(p)) === S && (await done(p)) === true, await scores(p));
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
  ok('C2 再確認：只加一次 30,14,13,13、chaseDone = true', JSON.stringify(await scores(p)) === S && (await done(p)) === true, await scores(p));
  await p.keyboard.press('Enter'); await sleep(500);
  await toMenu(p); await openRound(p, A.key);
  ok('C2 再進第 6 關：仍不能追分、總分仍 30,14,13,13', await plain(p) && JSON.stringify(await scores(p)) === S, await scores(p));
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

// ---------- 追分關是一般（非系列）全選擇題關卡（老大 2026-12-25）：測試裡改 rounds.json 的回應，不動題庫 ----------
const CHOICE = (() => {
  const used = new Set(lib.data.groups[0].rounds);
  return lib.data.rounds.find((r) => !used.has(r.key) && !r.series && !r.music && r.ids.length >= 10 && r.ids.every((id) => lib.questions[id] && lib.questions[id].type === 'choice' && lib.questions[id].status !== 'off' && typeof lib.questions[id].question === 'string'));
})();
ALL['一般選擇題追分'] = async () => {
  const data = JSON.parse(JSON.stringify(lib.data)); data.groups[0].rounds[data.groups[0].chase] = CHOICE.key;
  const ctx = await newCtx();
  await ctx.route('**/bank/rounds.json*', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(data) }));
  const p = await newGame(ctx, 4, [36, 29, 22, 13], '一般選擇題');
  await openRound(p, CHOICE.key);
  const wait = await txt(p, '.chase-intro');
  ok(`非系列關卡「${CHOICE.name}」當追分關：啟動追分、沒有「系列關卡」字樣`, /追分關卡/.test(wait) && !/系列/.test(wait), wait);
  const hp = await ctx.newPage(); watch(hp, '一般選擇題-手機'); await hp.setViewportSize({ width: 390, height: 844 }); await hp.goto(BASE + 'presenter.html'); await sleep(900);
  await p.keyboard.press('Enter'); await sleep(5000);
  const ann = await txt(p, '.chase-intro'), card = await txt(hp, '#host');
  ok('公布畫面：目標 32.5、三組上場、說明寫選擇題一起作答、沒有搶答與系列字樣', /目標分數 32\.5 分/.test(ann) && /選擇題：上場組一起作答，答對的組都算/.test(ann) && !/搶答|系列/.test(ann) && (await p.$$('.ch-team')).length === 3, ann);
  ok('手機確認卡：目標 32.5、沒有系列字樣', /目標 32\.5 分/.test(card) && !/系列/.test(card), card);
  await shot(p, 'v2_開場');
  await toQ(p); await reveal(p);
  let seen = '', bars = '';
  const look = async () => { bars += await txt(p, '#chasebar'); seen += ' ' + (await p.evaluate(() => document.getElementById('stage').innerText)) + ' ' + (await hp.evaluate(() => document.body.innerText)); };
  for (const k of ['Digit2', 'Digit3', 'Digit4']) { await p.keyboard.press(k); await sleep(250); }
  await look();
  ok('第 1 題：三組答對都記得到', JSON.stringify((await saved(p)).chase.res[0]) === '[1,2,3]', (await saved(p)).chase.res[0]);
  await p.keyboard.press('z'); await sleep(300);
  ok('Z 復原：撤回隊D 那一筆', JSON.stringify((await saved(p)).chase.res[0]) === '[1,2]');
  await hp.click('#host .tcard:nth-child(4) .tc-main'); await sleep(500);
  ok('手機組別卡補記隊D', JSON.stringify((await saved(p)).chase.res[0]) === '[1,2,3]');
  await nextQ(p); await reveal(p);
  await p.reload(); await p.waitForSelector('[data-act="resume"]'); await lib.opened(p); await p.click('[data-act="resume"]'); await sleep(1200);
  const g = await saved(p);
  ok('重整續玩：回到第 2 題、紀錄與進度列保留', (await scr(p)) === 'q' && /Q0?2/.test(await qno(p)) && JSON.stringify(g.chase.res[0]) === '[1,2,3]' && /隊B 答對 1 題/.test(await txt(p, '#chasebar')), { q: await qno(p), bar: await txt(p, '#chasebar') });
  // 第 2～10 題：B 再 4 題（共 5）、C 再 7 題（共 8）、D 再 9 題（共 10）
  for (let qi = 1; qi < 10; qi++) {
    await reveal(p);
    for (const k of [qi < 5 ? 'Digit2' : '', qi < 8 ? 'Digit3' : '', 'Digit4'].filter(Boolean)) { await p.keyboard.press(k); await sleep(200); }
    ok(`第 ${qi + 1} 題：總分在結算前不變`, JSON.stringify(await scores(p)) === '[36,29,22,13]');
    await look();
    if (qi === 6) { await sleep(3000); await shot(p, 'v2_答題中'); }
    if (qi < 9) await nextQ(p);
  }
  ok('答題中投影與手機都沒有「系列關卡」字樣', !/系列/.test(seen));
  ok('進度列只有題數與目標，沒有任何 +分數', !/\+/.test(bars), bars.slice(0, 200));
  await toSettle(p);
  const ce = await txt(p, '.ce');
  ok('結算：B 5 題 +1（1.75 捨去）、C 8 題 +8（8.4）、D 10 題 +19（19.5）', /隊B 答對 5 題 → \+1 分/.test(ce) && /隊C 答對 8 題 → \+8 分/.test(ce) && /隊D 答對 10 題 → \+19 分/.test(ce), ce);
  await sleep(2000); await shot(p, 'v2_結算');
  await hp.screenshot({ path: path.join(SHOT, 'v2_手機結算.png') });
  await enter(p);
  ok('確認後總分 36、30、30、32', JSON.stringify(await scores(p)) === '[36,30,30,32]', await scores(p));
  await p.keyboard.press('z'); await sleep(700);
  ok('Z 復原整關：回結算畫面、總分 36、29、22、13', (await scr(p)) === 'chaseend' && JSON.stringify(await scores(p)) === '[36,29,22,13]', { s: await scr(p), sc: await scores(p) });
  await ctx.close();
};

// ---------- 有手機的追分關（老大 2026-12-26）：選擇題、是非題照一般手機作答，只收上場組。要用連線程式跑（server/chill_server.py） ----------
ALL['手機追分'] = async () => {
  const data = JSON.parse(JSON.stringify(lib.data)); data.groups[0].rounds[data.groups[0].chase] = CHOICE.key;
  const route = (c) => c.route('**/bank/rounds.json*', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(data) }));
  const ctx = await newCtx(); await route(ctx);
  const p = await newGame(ctx, 4, [36, 29, 22, 13], '手機追分');   // T 32.5，隊A 旁觀
  const hp = await ctx.newPage(); watch(hp, '手機追分-主持人'); await hp.setViewportSize({ width: 390, height: 844 }); await hp.goto(BASE + 'presenter.html'); await sleep(900);
  const phoneCtx = [], phones = [];
  const join = async (i, cheat) => {
    const c = await newCtx(390, 844); const ph = await c.newPage(); watch(ph, '組' + (i + 1));
    // cheat：拿掉手機上「旁觀組不能作答」的畫面，硬送出選項，驗投影端不收
    if (cheat) await c.route('**/js/team.js*', async (r) => { const res = await r.fetch(); r.fulfill({ response: res, body: (await res.text()).replace('S.watch && S.watch.includes(team)', 'false') }); });
    await ph.goto(BASE + 'team.html'); await ph.waitForSelector(`[data-t="${i}"]`); await ph.click(`[data-t="${i}"]`);
    phoneCtx[i] = c; phones[i] = ph;
    const t0 = Date.now(); while (Date.now() - t0 < 8000 && !(await ph.evaluate(() => window.__team && window.__team.offset !== null))) await sleep(150);
  };
  for (let i = 0; i < 4; i++) await join(i);
  await sleep(1200);
  const body = (i) => txt(phones[i], '#body');
  await openRound(p, CHOICE.key); await sleep(600);
  ok('公布前：手機不說誰旁觀、也不說本關不用手機', (await Promise.all([0, 1, 2, 3].map(body))).every((t) => /等主持人開始/.test(t)), await Promise.all([0, 1, 2, 3].map(body)));
  await enter(p); await sleep(900);
  ok('公布後：隊A 手機顯示「本關旁觀」，上場三組等開始', /本關旁觀/.test(await body(0)) && (await Promise.all([1, 2, 3].map(body))).every((t) => /等主持人開始/.test(t)), await Promise.all([0, 1, 2, 3].map(body)));
  await toQ(p);
  const cur = () => p.evaluate(() => { const g = JSON.parse(localStorage.getItem('chillquiz.game')); return { qi: g.qi, id: g.set.ids[g.qi], res: g.chase.res[g.qi], all: g.chase.res, sc: g.teams.map((t) => t.score) }; });
  // 開始作答（沒有 3、2、1）→ 各組手機按（right＝答對的組、wrong＝答錯的組）→ 上場組全選完提早公布，否則時間到收齊公布
  const round = async (right, wrong, opts = {}) => {
    const q = lib.questions[(await cur()).id];
    for (let i = 0; i < 6 && !/倒數 3、2、1…|作答中/.test(await txt(hp, '#host')); i++) { await p.keyboard.press('Enter'); await sleep(700); }
    const t0 = Date.now(); while (Date.now() - t0 < 6000 && !(await phones[right[0] != null ? right[0] : 1].$('[data-k]:not([disabled])'))) await sleep(100);
    const texts = await p.evaluate(() => [...document.querySelectorAll('#qbody .opt')].map((o) => o.innerText.replace(/\s+/g, '')));
    const k = texts.findIndex((t) => t.includes(String(q.answer).replace(/\s+/g, '')));
    const press = (i, n) => phones[i].locator(`[data-k="${n}"]`).dispatchEvent('pointerdown', {}, { timeout: 5000 });
    const all = right.map((i) => [i, k]).concat(wrong.map((i) => [i, (k + 1) % texts.length]));
    const held = opts.during ? all.pop() : null;   // 上場組全選完就提早公布：要量作答中畫面時，最後一組等量完再按
    for (const [i, n] of all) await press(i, n);
    await sleep(900);
    if (opts.during) { await opts.during(); await press(held[0], held[1]); }
    if (opts.early) await opts.early();
    const t1 = Date.now(); while (Date.now() - t1 < 11000 && !(await revealed(p))) await sleep(150);
    await sleep(500);
    return k;
  };
  // 第 1 題：B、C 答對、D 答錯；A 沒有按鈕
  await round([1, 2], [3], { early: async () => {
    const t = Date.now(); while (Date.now() - t < 2500 && !(await revealed(p))) await sleep(100);
    const rest = await phones[1].evaluate(() => (window.__team.state.pickEnd - window.__team.state.now) / 1000);
    ok('上場組都選完就提早公布（旁觀組沒按也不等）', (await revealed(p)) && rest > 2, rest);
  }, during: async () => {
    ok('上場 3 組只選 2 組：還沒公布', !(await revealed(p)));
    const od = await phones[1].evaluate(() => window.__team.state);
    ok('追分關選擇題：沒有 3、2、1，作答時間 8 秒（是非 5 秒）', od.phase === 'pick' && od.pickEnd - od.cdAt === (od.tf ? 5000 : 8000), [od.phase, od.pickEnd - od.cdAt]);
    ok('旁觀組手機作答中仍是「本關旁觀」、沒有選項鈕', /本關旁觀/.test(await body(0)) && !(await phones[0].$('[data-k]')), await body(0));
    ok('主持人手機：已選 2／3 組（分母不算旁觀組）', /已選 2／3 組/.test(await txt(hp, '#host')), await txt(hp, '#host'));
    ok('投影「已作答」列沒有旁觀組', await p.evaluate(() => { const t = (document.querySelector('.bz-status') || {}).textContent || ''; return /隊B/.test(t) && !/隊A/.test(t); }));
    await Promise.all([shot(hp, 'v3_作答中_主持人手機'), shot(p, 'v3_作答中_投影'), shot(phones[1], 'v3_作答中_上場組手機'), shot(phones[0], 'v3_作答中_旁觀組手機')]);
  } });
  let c = await cur();
  ok('公布：只記答對的上場組（B、C）', (await revealed(p)) && JSON.stringify(c.res) === '[1,2]', c.res);
  ok('總分不變', JSON.stringify(c.sc) === '[36,29,22,13]', c.sc);
  ok('投影提示「隊B、隊C 答對（第 1 題）」', /隊B、隊C 答對（第 1 題）/.test(await flashTxt(p)), await flashTxt(p));
  ok('主持人手機公布頁：答對的組＋組別卡只寫題數', /答對的組：\s*隊B、隊C/.test(await txt(hp, '#host')) && /1題/.test(await txt(hp, '#host .tcards')) && !/\+/.test(await txt(hp, '#host .tcards')), await txt(hp, '#host'));
  ok('上場組手機：答對了', /答對了/.test(await body(1)) && /答錯了/.test(await body(3)), [await body(1), await body(3)]);
  await shot(hp, 'v3_公布後_主持人手機');
  await hp.click('#btn-more'); await sleep(300);
  ok('手機 ⚙ 復原鈕寫「隊C 答對」（不寫 +1）', /復原 隊C 答對/.test(await txt(hp, '#btn-undo')), await txt(hp, '#btn-undo'));
  await hp.click('#btn-undo'); await sleep(500); await hp.mouse.click(195, 60); await sleep(300);
  ok('手機 ↶：撤回隊C', JSON.stringify((await cur()).res) === '[1]', (await cur()).res);
  await p.keyboard.press('Shift+Digit2'); await sleep(400);
  ok('Shift+2：取消隊B', JSON.stringify((await cur()).res) === '[]');
  await hp.click('#host .tcard:nth-child(2) .tc-main'); await sleep(400);
  await hp.click('#host .tcard:nth-child(3) .tc-main'); await sleep(400);
  await hp.click('#host .tcard:nth-child(3) .tc-minus'); await sleep(400);
  await hp.click('#host .tcard:nth-child(3) .tc-main'); await sleep(400);
  ok('手機組別卡：補記、取消、再記', JSON.stringify((await cur()).res) === '[1,2]', (await cur()).res);
  // 第 2 題：旁觀組硬送答案（改過的手機頁）→ 投影不收
  await phoneCtx[0].close(); await join(0, true); await sleep(1200);
  await nextQ(p);
  await round([0, 3], [1]);
  c = await cur();
  ok('旁觀組硬送正確答案也不記（只記 D）', JSON.stringify(c.res) === '[3]' && JSON.stringify(c.sc) === '[36,29,22,13]', c.res);
  await phoneCtx[0].close(); await join(0); await sleep(1200);
  // 退回已公布的題重出（S-4）：手機再答對也不再記
  // ← 一路退到關卡標題頁再開始 → 第 1 題重新出題
  for (let i = 0; i < 12 && (await scr(p)) !== 'intro'; i++) { await p.keyboard.press('ArrowLeft'); await sleep(600); }
  await toQ(p);
  const locked = await cur();
  await round([3], []);
  const after = await cur();
  ok('已計分的題重出：手機答對不再記', after.qi === locked.qi && JSON.stringify(after.all) === JSON.stringify(locked.all), { qi: after.qi, before: locked.all.slice(0, 3), after: after.all.slice(0, 3) });
  // 走到第 3 題，作答中重新整理投影 → 續玩重來這題
  await nextQ(p); await round([], [1]); await nextQ(p);
  for (let i = 0; i < 6 && !/倒數 3、2、1…|作答中/.test(await txt(hp, '#host')); i++) { await p.keyboard.press('Enter'); await sleep(700); }
  const kept = (await cur()).all;
  await p.reload(); await p.waitForSelector('[data-act="resume"]'); await lib.opened(p); await p.click('[data-act="resume"]'); await sleep(2500);
  c = await cur();
  ok('重整續玩：回到第 3 題、紀錄保留', c.qi === 2 && JSON.stringify(c.all) === JSON.stringify(kept) && /隊D 答對 1 題/.test(await txt(p, '#chasebar')), { qi: c.qi, bar: await txt(p, '#chasebar') });
  await round([1, 3], [2]);
  ok('重整後手機作答照常自動記', JSON.stringify((await cur()).res) === '[1,3]', (await cur()).res);
  for (let qi = 3; qi < 10; qi++) { await nextQ(p); await round([3], [1]); }
  ok('其餘 7 題都由手機自動記 D', (await cur()).all.slice(3).every((r) => JSON.stringify(r) === '[3]'), (await cur()).all);
  await toSettle(p);
  const ce = await txt(p, '.ce');
  ok('結算：B 2 題 +0、C 1 題 +1、D 9 題 +17', /隊B 答對 2 題 → 0 分/.test(ce) && /隊C 答對 1 題 → \+1 分/.test(ce) && /隊D 答對 9 題 → \+17 分/.test(ce), ce);
  await enter(p);
  ok('確認後總分 36、29、23、30', JSON.stringify(await scores(p)) === '[36,29,23,30]', await scores(p));
  for (const x of phoneCtx) await x.close();
  await ctx.close();
};

// ---------- 有手機的追分關混到排順序題：旁觀組不用等；只有全部排對記 1 題，沒有部分分數 ----------
ALL['手機追分排順序'] = async () => {
  const OQ = { id: 'cold-907', type: 'order', level: 2, domain: '科學自然', play: '知識問答', tags: ['#動物'], question: '由小到大排出順序', order: ['螞蟻', '貓', '馬', '鯨魚'] };
  const data = JSON.parse(JSON.stringify(lib.data)); data.groups[0].rounds[data.groups[0].chase] = CHOICE.key;
  data.rounds.find((r) => r.key === CHOICE.key).ids[0] = OQ.id;
  const route = async (c) => {
    await c.route('**/bank/rounds.json*', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(data) }));
    await c.route('**/bank/cold.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(__dirname, '..', '..', 'bank', 'cold.js'), 'utf8').replace(/\n\]\/\*END\*\//, () => ',\n' + JSON.stringify(OQ) + '\n]/*END*/') }));
  };
  const ctx = await newCtx(); await route(ctx);
  const p = await newGame(ctx, 4, [36, 29, 22, 13], '手機追分排順序');
  const hp = await ctx.newPage(); watch(hp, '追分排順序-主持人'); await hp.setViewportSize({ width: 390, height: 844 }); await hp.goto(BASE + 'presenter.html'); await sleep(900);
  const phoneCtx = [], phones = [];
  for (let i = 0; i < 4; i++) {
    const c = await newCtx(390, 844); const ph = await c.newPage(); watch(ph, '組' + (i + 1));
    await ph.goto(BASE + 'team.html'); await ph.waitForSelector(`[data-t="${i}"]`); await ph.click(`[data-t="${i}"]`);
    phoneCtx[i] = c; phones[i] = ph;
    const t0 = Date.now(); while (Date.now() - t0 < 8000 && !(await ph.evaluate(() => window.__team && window.__team.offset !== null))) await sleep(150);
  }
  await sleep(1200);
  await openRound(p, CHOICE.key); await sleep(600); await enter(p); await sleep(900); await toQ(p);
  for (let i = 0; i < 6 && !/作答中/.test(await txt(hp, '#host')); i++) { await p.keyboard.press('Enter'); await sleep(800); }
  const t0 = Date.now(); while (Date.now() - t0 < 4000 && !(await phones[1].$('.od-btn:not([disabled])'))) await sleep(100);
  const lay = await p.evaluate(() => [...document.querySelectorAll('#qbody .opt')].map((o) => +o.dataset.oi));
  const send = async (i, items) => {
    for (const v of items) await phones[i].locator(`[data-od="${lay.indexOf(v)}"]`).dispatchEvent('pointerdown');
    await phones[i].locator('[data-od="send"]').dispatchEvent('pointerdown');
  };
  ok('追分排順序：旁觀組手機沒有按鈕，投影只列上場 3 組', !(await phones[0].$('[data-od]')) && (await p.$$('.od-chips span')).length === 3, await txt(p, '.od-chips'));
  await send(1, [0, 1, 2, 3]); await send(2, [0, 1, 3, 2]); await sleep(700);
  ok('追分排順序：上場 3 組只送 2 組不公布', !(await revealed(p)));
  await send(3, [0, 1, 2, 3]);
  const t1 = Date.now(); while (Date.now() - t1 < 2500 && !(await revealed(p))) await sleep(100);
  ok('追分排順序：上場組都送出就提早公布（旁觀組不等）', (await revealed(p)) && Date.now() - t1 < 2000, Date.now() - t1);
  await sleep(1200);
  const g = await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('chillquiz.game')); return { res: s.chase.res[0], sc: s.teams.map((t) => t.score) }; });
  ok('追分排順序：只有全對的組記 1 題、總分不變', JSON.stringify(g.res) === '[1,3]' && JSON.stringify(g.sc) === '[36,29,22,13]', g);
  const cards = await txt(p, '.od-cards');
  ok('追分排順序：結果卡寫「記 1 題」、沒有 +分數', /全對 記 1 題/.test(cards) && !/\+/.test(cards), cards);
  ok('追分排順序：組手機結果沒有 +分數', /全對！\s*記 1 題/.test(await body(1)) && !/\+/.test(await body(2)), [await body(1), await body(2)]);
  await shot(p, 'v4_追分排順序_投影_公布'); await shot(phones[1], 'v4_追分排順序_組手機_全對');
  for (const x of phoneCtx) await x.close();
  await ctx.close();
  async function body(i) { return txt(phones[i], '#body'); }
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
