// S-4（2026-12-25 實測 #36；老大 12-25 定案）：公布過的題目可以回到剛秀出來的樣子重出（素材照播、倒數、搶答、公布照走），但分數不再變動。
// 主持人手機顯示「這題已計分，分數不再變動」，投影不顯示。⚙ 手動改分、扣分更正、↶（Z）照舊。
// 只有整關播完重置後再玩、示範關重新試玩才重新計分。
// 前置：python3 -I server/chill_server.py --no-browser --ip 192.168.1.50 &   用法：NODE_PATH=/opt/node-tools/node_modules node tests/舞台師/退回重答計分.js [場景…]
// 環境變數：BASE（或 PORT，預設 8800）、SHOT（截圖資料夾）
const CHASE_ON = () => { if (!localStorage.getItem('chillquiz.settings')) localStorage.setItem('chillquiz.settings', JSON.stringify({ global: { chase: { on: true } } })); };   // 追分 ⚙ 預設關（老大 12-27），測試先打開
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), os = require('os');
const lib = require('./選關');
const sel = lib.pick('文字問答', '選擇題');
const chase = lib.chaseAt(0);
// 兩階段台詞題：出題卡（bank/pic.js）的 quote 有寫 hint 或 hintBefore，產生的題號是 <卡號>-quote
const cards = {};
{ const m = /\/\*BANK\*\/\s*(\[[\s\S]*?\])\s*\/\*END\*\//g, src = fs.readFileSync(path.join(__dirname, '..', '..', 'bank/pic.js'), 'utf8');
  for (let x; (x = m.exec(src));) for (const c of JSON.parse(x[1])) if (c.quote) cards[c.id + '-quote'] = c.quote; }
const isStaged = (id) => !!cards[id] && !!(cards[id].hint || cards[id].hintBefore);
const BASE = process.env.BASE || `http://localhost:${process.env.PORT || 8800}/`;
const SHOT = process.env.SHOT || path.join(os.tmpdir(), 'chill-shots-reanswer');
fs.mkdirSync(SHOT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [], errors = [];
const ok = (name, cond, extra) => { results.push(!!cond); console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? '  ' + JSON.stringify(extra) : '')); };
const watch = (p, tag) => {
  p.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource.*404|ERR_ABORTED/.test(m.text() + m.location().url)) errors.push(`[${tag}] ${m.text()}`); });
  p.on('pageerror', (e) => errors.push(`[${tag}] pageerror ${e.message}`));
};
async function until(fn, ms = 8000, step = 60) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await sleep(step); } return false; }
let browser;

// 一個場景一組全新的投影＋主持人（＋n 支組手機）；結束一定關掉（同時只能有一個投影頁主控）
async function session(tag, n) {
  const ctxs = [];
  const mk = async (w, h, t) => { const c = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, serviceWorkers: 'block' }); await c.addInitScript(CHASE_ON); ctxs.push(c); const p = await c.newPage(); watch(p, tag + t); return p; };
  const proj = await mk(1920, 1080, '投影');
  await proj.goto(BASE + 'index.html'); await proj.waitForSelector('[data-act="start"]'); await lib.opened(proj);
  await sleep(1300);
  const host = await mk(390, 844, '主持人');
  await host.goto(BASE + 'presenter.html'); await sleep(900);
  const s = { proj, host, phones: [] };
  s.scr = () => proj.evaluate(() => document.getElementById('stage').dataset.screen);
  s.G = () => proj.evaluate(() => JSON.parse(localStorage.getItem('chillquiz.game')));
  s.scores = async () => (await s.G()).teams.map((t) => t.score);
  s.hist = async () => (await s.G()).history.length;
  s.revealed = () => proj.evaluate(() => document.getElementById('stage').classList.contains('is-revealed'));
  s.flash = () => proj.evaluate(() => { const e = document.getElementById('flash'); return e.hidden ? '' : e.textContent; });
  s.qi = async () => (await s.G()).qi;
  s.key = async (k, ms = 600) => { await proj.keyboard.press(k); await sleep(ms); };
  s.next = () => s.key('ArrowRight', 800);
  s.prev = () => s.key('ArrowLeft', 800);
  // 主持人手機的上一步／下一步（實際按按鈕）
  s.hostPrev = async () => { await host.click('#host [data-cmd="prev"]'); await sleep(1200); };
  s.hostNext = async () => { await host.click('#host .hb[data-cmd="next"]'); await sleep(1500); };
  // 記下之後有哪些「題目本身的」聲音、影片開播（背景音樂、音效不算）
  s.watchPlay = () => proj.evaluate(() => {
    if (!window.__played) { const play = HTMLMediaElement.prototype.play; window.__played = []; HTMLMediaElement.prototype.play = function () { window.__played.push(this.currentSrc || this.src); return play.call(this); }; }
    window.__played.length = 0;
  });
  s.played = () => proj.evaluate(() => {
    const Q = window.QUIZ, g = JSON.parse(localStorage.getItem('chillquiz.game')), own = [];
    g.set.ids.forEach((id) => { const q = Q.setQ(g.set, id); ['question', 'answer', 'reveal'].forEach((k) => { const b = Q.blk(q[k]); [b.video, b.audio].forEach((u) => u && own.push(Q.url(u))); }); if (q.carry && q.carry.video) own.push(Q.url(q.carry.video)); });
    return (window.__played || []).map((x) => decodeURIComponent(x)).filter((src) => own.some((u) => src.endsWith(u.replace(/^\.?\//, '')))).map((x) => x.split('/').pop());
  });
  s.shot = (name, p = proj) => p.screenshot({ path: path.join(SHOT, name + '.png') });
  s.close = async () => { for (const c of ctxs) await c.close(); await sleep(500); };
  // 開始 → 分組（有手機就連上、主持人按進入遊戲；沒手機手動 4 組）→ 停在分組頁
  s.toTeams = async () => {
    await host.click('[data-cmd="next"]'); await until(async () => (await s.scr()) === 'teams');
    for (let i = 0; i < n; i++) { const p = await mk(390, 844, '組' + (i + 1)); await p.goto(BASE + 'team.html'); await p.click(`[data-t="${i}"]`); s.phones.push(p); }
    if (!n) await proj.click('[data-count="4"]');
    await sleep(1500);
  };
  s.toPick = async () => { await s.toTeams(); await host.click('[data-cmd="next"]'); await until(async () => (await s.scr()) === 'pick'); await sleep(500); };
  s.toGroup = async (g) => { await s.toPick(); await host.click(`[data-group="${g}"]`); await until(async () => (await s.scr()) === 'intro', 20000); };
  // 到關卡選單再開指定關卡，停在第 1 題
  s.round = async (key) => {
    await s.key('q', 700); if ((await s.scr()) !== 'menu') await s.key('q', 700);
    await proj.$eval(`[data-play="round:${key}"]`, (b) => { b.disabled = false; b.click(); });
    await until(async () => (await s.scr()) === 'intro');
    await s.intoQ();
  };
  s.intoQ = async () => { for (let i = 0; i < 8 && (await s.scr()) !== 'q'; i++) await s.next(); await sleep(300); };
  // 退到關卡片頭（「按上一步退到標題頁」）
  s.backToIntro = async () => { for (let i = 0; i < 8 && (await s.scr()) !== 'intro'; i++) await s.prev(); return (await s.scr()) === 'intro'; };
  s.countdown = async () => {
    for (let i = 0; i < 4 && !(await host.$('[data-cmd="buzzStart"]')) && !(await require('./選關').answering(host)); i++) { await host.keyboard.press('PageDown'); await sleep(700); }
    await sleep(400);   // 剛換題 1 秒內不接受開始（S-9）
    await require('./選關').startAns(host);
  };
  const ansIdx = async () => 'ABCDEF'.indexOf((await host.evaluate(() => document.querySelector('.box.gold b').innerText)).trim()[0]);
  // 選擇題：right 裡的組選正解、其他組選錯，等自動公布
  s.choice = async (right) => {
    await s.countdown();
    await s.phones[0].waitForSelector('.s4 [data-k]:not([disabled])', { timeout: 7000 });
    const a = await ansIdx();
    await Promise.all(s.phones.map((p, i) => p.locator(`[data-k="${right.includes(i) ? a : (a + 1) % 4}"]`).dispatchEvent('pointerdown')));
    await until(s.revealed, 9000); await sleep(400);
  };
  // 搶答題：第 who 組搶到、主持人判答對
  s.rush = async (who) => {
    await s.countdown(); await sleep(3300);
    await s.phones[who].locator('#big').dispatchEvent('pointerdown');
    await host.waitForSelector('[data-cmd="buzzJudge"]', { timeout: 8000 });
    await host.click('[data-cmd="buzzJudge"][data-arg="ok"]');
    await until(s.revealed); await sleep(500);
  };
  return s;
}
const ALL = {};
const LOCK = /這題已計分，分數不再變動/;
const hostTxt = (s) => s.host.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
const projTxt = (s) => s.proj.evaluate(() => document.getElementById('stage').innerText);
// 重出中：第 qi+1 題、還沒公布，手機有提示、投影沒有
const reasked = async (s, name, qi) => {
  await sleep(300);
  const now = { qi: await s.qi(), revealed: await s.revealed(), host: LOCK.test(await hostTxt(s)), proj: LOCK.test(await projTxt(s)) };
  ok(`${name}：第 ${qi + 1} 題重新出題，手機提示已計分、投影不顯示`, (await s.scr()) === 'q' && now.qi === qi && !now.revealed && now.host && !now.proj, now);
};
const same = async (s, name, sc) => ok(name, (await s.scores()).join() === sc, { 應為: sc, 實際: (await s.scores()).join() });
const reveal = async (s) => { for (let i = 0; i < 8 && !(await s.revealed()); i++) { await s.proj.keyboard.press('Shift+T'); await s.next(); } };
const toIntroAndOn = async (s) => { for (let i = 0; i < 40 && (await s.scr()) !== 'intro'; i++) await s.prev(); await s.next(); await s.intoQ(); };
const adj = async (s, team, sign) => { await s.host.click('#btn-more'); await s.host.click(`#adj [data-score="${team}"][data-sign="${sign}"]`); await sleep(500); await s.host.reload(); await sleep(1200); };

ALL['手機_選擇題與搶答'] = async () => {
  const s = await session('手機 ', 4);
  try {
    await s.toGroup(sel.group);
    await s.round(sel.keys[1]);
    await s.choice([0, 1]);
    await same(s, '第 1 次公布照常計分', '1,1,0,0');
    // 實測 #36 原重現：公布加分後退到標題頁再開始
    await toIntroAndOn(s);
    await reasked(s, '經過標題頁', 0);
    await s.shot('01_重出_投影沒有提示'); await s.shot('01_重出_主持人手機提示', s.host);
    await s.choice([2, 3]);
    await same(s, '選擇題重出：換別組答對，分數不動', '1,1,0,0');
    ok('重出的題照常公布、列出各組選擇', (await s.revealed()) && (await s.proj.evaluate(() => document.querySelectorAll('.bz-picks span').length)) === 4);
    await s.next(); await s.choice([2]);
    await same(s, '沒公布過的第 2 題照常計分', '1,1,1,0');
    await s.hostPrev();
    ok('往回看第 1 題：公布畫面（照 main）', (await s.qi()) === 0 && (await s.revealed()));
    await s.hostNext();
    await reasked(s, '上一題再下一步', 1);
    await s.choice([0, 1, 2, 3]);
    await same(s, '第 2 題重出全部答對：分數不動', '1,1,1,0');
    await s.round(sel.keys[1]);
    await reasked(s, '回選單再進同一關', 0);
    await adj(s, 3, 1);
    await same(s, '重出題上 ⚙ 手動加分照舊', '1,1,1,1');
    await s.key('z');
    await same(s, '↶ 復原照舊', '1,1,1,0');
    await s.proj.reload(); await s.proj.waitForSelector('[data-act="resume"]'); await lib.opened(s.proj); await sleep(900);
    await s.proj.click('[data-act="resume"]'); await sleep(3000);
    await reasked(s, '重出途中重新整理後續玩', 0);
    await s.choice([2]);
    await same(s, '重新整理後仍鎖著', '1,1,1,0');
    // 搶答題
    await s.round(sel.keys[0]);
    await s.rush(2);
    await same(s, '搶答題第 1 次照常計分', '1,1,2,0');
    await toIntroAndOn(s);
    await reasked(s, '搶答題經過標題頁', 0);
    await s.rush(3);
    await same(s, '搶答題重出答對：分數不動', '1,1,2,0');
    const h = await hostTxt(s);
    ok('主持人手機結果不寫「已加分」', /答對/.test(h) && !/已加分/.test(h), h.slice(0, 160));
    ok('答對那組的手機不寫「加分囉」', !/加分囉/.test(await s.phones[3].evaluate(() => document.body.innerText)));
    await s.next(); await s.rush(3);
    await same(s, '下一題（沒公布過）照常計分', '1,1,2,1');
    ok('沒公布過的題沒有提示', !LOCK.test(await hostTxt(s)));
  } finally { await s.close(); }
};

ALL['手機_兩階段台詞'] = async () => {
  const staged = (lib.data.freeRounds || []).find((r) => r.ids.length && r.ids.every(isStaged));
  const s = await session('台詞 ', 4);
  try {
    await s.toPick();
    await s.proj.evaluate((k) => { const bc = new BroadcastChannel('chillquiz'); bc.postMessage({ from: 'presenter', cmd: 'single', arg: k, _id: 't' + Math.random() }); bc.close(); }, staged.key);
    await until(async () => (await s.scr()) === 'intro', 20000);
    await until(async () => (await s.scr()) === 'intro'); await s.proj.keyboard.press('Enter'); await until(async () => (await s.scr()) === 'q');
    const outPic = async () => { await sleep(1100); await s.proj.keyboard.press('Enter'); };   // 第 2 下：蓋章後出圖（老大 2026-12-26）
    await outPic();
    const raceOpen = () => until(async () => !!(await s.phones[0].$('#big')), 8000, 30);
    const buzz = async (i) => { await s.phones[i].locator('#big').dispatchEvent('pointerdown'); await s.host.waitForSelector('[data-cmd="buzzJudge"]', { timeout: 5000 }); };
    const judge = async (a) => { await s.host.click(`[data-cmd="buzzJudge"][data-arg="${a}"]`); await sleep(600); };
    ok('兩階段台詞：圖片出現就開放搶答', await raceOpen());
    await buzz(0); await judge('no'); await buzz(1); await judge('ok'); await until(s.revealed);
    await same(s, '第 1 次：扣 1、加 1 照常', '-1,1,0,0');
    await s.hostPrev();
    ok('公布後上一步照 main 逐階退回提示', !(await s.revealed()) && (await s.qi()) === 0);
    await s.host.click('#host [data-cmd="buzzStart"]');   // 同 main：退回提示後由主持人開放搶答
    ok('退回後搶答重新開放', await raceOpen());
    ok('重出的題主持人手機有提示、投影沒有', LOCK.test(await hostTxt(s)) && !LOCK.test(await projTxt(s)));
    await buzz(2); await judge('no');
    await same(s, '重出 1 秒內搶到答錯：不扣分', '-1,1,0,0');
    await buzz(3); await judge('ok'); await until(s.revealed);
    await same(s, '重出答對：不加分', '-1,1,0,0');
    await s.hostNext(); await outPic(); await raceOpen(); await buzz(2); await judge('ok'); await until(s.revealed);
    await same(s, '第 2 題（沒公布過）照常計分', '-1,1,1,0');
  } finally { await s.close(); }
};

ALL['示範關'] = async () => {
  const s = await session('示範 ', 4);
  try {
    await s.toTeams();
    await s.host.click('[data-cmd="teamDemo"]'); await until(async () => (await s.scr()) === 'intro', 20000);
    await s.intoQ(); await s.choice([0, 1]);
    await same(s, '示範關第 1 次照常計分', '1,1,0,0');
    await toIntroAndOn(s);
    await reasked(s, '示範關經過標題頁', 0);
    await s.choice([2]);
    await same(s, '示範關重出：分數不動', '1,1,0,0');
    await s.key('q', 700); await s.key('q', 900);
    ok('離開示範關回分組頁', (await s.scr()) === 'teams', await s.scr());
    await s.host.click('[data-cmd="teamDemo"]'); await until(async () => (await s.scr()) === 'intro', 20000);
    await s.intoQ();
    ok('示範關重新試玩：沒有提示', !LOCK.test(await hostTxt(s)));
    await s.choice([2]);
    await same(s, '示範關重新試玩＝新的一場，重新計分', '1,1,1,0');
  } finally { await s.close(); }
};

ALL['沒手機_點組加分'] = async () => {
  const s = await session('手動 ', 0);
  const card = async (i, sign = 1) => { await s.host.click(`#host [data-score="${i}"][data-sign="${sign}"]`); await sleep(500); };
  try {
    await s.toGroup(sel.group);
    await s.round(sel.keys[1]);
    await reveal(s); await s.key('1'); await card(2);
    await same(s, '第 1 次公布後：數字鍵、組別卡照常加分', '1,0,1,0');
    await s.next(); await reveal(s);
    await s.prev(); await s.key('2');
    await same(s, '往回看上一題仍可補分（不是重出）', '1,1,1,0');
    await s.key('z');
    await toIntroAndOn(s);
    await reasked(s, '沒手機經過標題頁', 0);
    await reveal(s); await s.key('2'); await card(3);
    await same(s, '重出題：數字鍵、組別卡加分都不算', '1,0,1,0');
    ok('投影不顯示提示', !LOCK.test(await projTxt(s)) && !LOCK.test(await s.flash()), await s.flash());
    await card(0, -1);
    await same(s, '重出題：扣分更正照舊', '0,0,1,0');
    await adj(s, 3, 1);
    await same(s, '重出題：⚙ 手動加分照舊', '0,0,1,1');
    await s.key('z'); await s.key('z');
    await same(s, '↶ 復原照舊', '1,0,1,0');
    await s.round(sel.keys[1]);
    await reasked(s, '沒手機回選單再進', 0);
    await reveal(s); await s.key('4');
    await same(s, '回選單重出：加分不算', '1,0,1,0');
    for (let i = 0; i < 60 && (await s.scr()) !== 'result'; i++) { if ((await s.scr()) === 'q') await reveal(s); await s.next(); }
    ok('打完整關到結算', (await s.scr()) === 'result', await s.scr());
    await s.round(sel.keys[1]);
    ok('整關播完重置後再玩：第 1 題沒有提示', !LOCK.test(await hostTxt(s)) && !(await s.revealed()));
    await reveal(s); await s.key('4');
    await same(s, '新的一場重新計分', '1,0,1,1');
  } finally { await s.close(); }
};

ALL['沒手機_兩階段點組'] = async () => {
  const staged = (lib.data.freeRounds || []).find((r) => r.ids.length && r.ids.every(isStaged));
  const s = await session('手動台詞 ', 0);
  try {
    await s.toPick();
    await s.proj.evaluate((k) => { const bc = new BroadcastChannel('chillquiz'); bc.postMessage({ from: 'presenter', cmd: 'single', arg: k, _id: 't' + Math.random() }); bc.close(); }, staged.key);
    await until(async () => (await s.scr()) === 'intro', 20000);
    await s.intoQ(); await s.key('2', 900);
    ok('第 1 次點組：加分並公布', (await s.revealed()) && (await s.scores()).join() === '0,1,0,0', await s.scores());
    await s.prev(); await s.key('3', 900);
    ok('退回提示後再點組：照樣公布、不加分', (await s.revealed()) && (await s.scores()).join() === '0,1,0,0', await s.scores());
  } finally { await s.close(); }
};

ALL['追分關'] = async () => {
  const s = await session('追分 ', 0);
  try {
    await s.toGroup(chase.group);
    await s.key('q', 700);
    await s.proj.evaluate(() => { const g = JSON.parse(localStorage.getItem('chillquiz.game')); [30, 10, 10, 10].forEach((v, i) => { g.teams[i].score = v; }); localStorage.setItem('chillquiz.game', JSON.stringify(g)); });
    await s.proj.reload(); await s.proj.waitForSelector('[data-act="resume"]'); await lib.opened(s.proj); await sleep(900);
    await s.proj.click('[data-act="resume"]'); await sleep(900);
    await s.round(chase.key);
    const res = async () => (await s.G()).chase.res.slice(0, 3).map((a) => (a.length ? a.join('+') : -1)).join();   // 每題答對的組（-1＝沒人）
    await reveal(s); await s.key('2'); await s.next(); await reveal(s);   // 第 1 題第 2 組，第 2 題沒人
    ok('追分第 1 次照常記答對', (await res()) === '1,-1,-1', await res());
    await toIntroAndOn(s);
    await reasked(s, '追分關經過標題頁', 0);
    await reveal(s); await s.next(); await s.intoQ(); await reveal(s); await s.key('3');
    ok('重出的第 2 題：記答對不算', (await s.qi()) === 1 && (await res()) === '1,-1,-1', await res());
    await reveal(s); await s.next(); await s.intoQ(); await reveal(s); await s.key('3');
    ok('沒公布過的第 3 題照常記', (await res()) === '1,-1,2', await res());
    // 更正：重出的第 1 題用 Shift 取消後可以改記別組
    for (let i = 0; i < 4 && (await s.qi()) !== 0; i++) await s.prev();
    await toIntroAndOn(s); await reveal(s);
    await s.key('Shift+Digit2'); await s.key('3');
    ok('追分更正：取消原紀錄後可以改記', (await res()) === '2,-1,2', await res());
    await s.key('Shift+Digit3'); await s.key('z'); await s.key('z'); await s.key('z');
    ok('追分更正：↶ 回到原紀錄', (await res()) === '1,-1,2', await res());
    await s.next(); await s.intoQ(); await reveal(s); await s.next(); await s.intoQ(); await reveal(s);
    const n = (await s.G()).set.ids.length;
    for (let qi = 3; qi < n; qi++) { await s.next(); await s.intoQ(); await reveal(s); await s.key('2'); }
    for (let i = 0; i < 4 && (await s.scr()) !== 'chaseend'; i++) await s.next();
    await s.proj.keyboard.press('Enter'); await sleep(1200);
    const settled = (await s.scores()).join();
    ok('結算確認：分數寫入', (await s.scr()) === 'result' && (await s.G()).chase.settled, settled);
    await toIntroAndOn(s);
    await reasked(s, '結算後經過標題頁', 0);
    await reveal(s); await s.key('4');
    await same(s, '結算後重出：點組不加分、結算不動', settled);
    for (let i = 0; i < 40 && (await s.scr()) !== 'result'; i++) { if ((await s.scr()) === 'q') await reveal(s); await s.next(); }
    await same(s, '再走到結算：總分不動', settled);
    ok('仍是已結算', (await s.G()).chase.settled);
    await s.shot('02_追分_重出後結算');
  } finally { await s.close(); }
};

ALL['素材照播'] = async () => {
  const s = await session('素材 ', 0);
  try {
    await s.toPick();
    await s.proj.evaluate(() => { const bc = new BroadcastChannel('chillquiz'); bc.postMessage({ from: 'presenter', cmd: 'single', arg: 'KN', _id: 't' + Math.random() }); bc.close(); });
    await until(async () => (await s.scr()) === 'intro', 30000);
    await s.watchPlay(); await s.intoQ(); await reveal(s); await s.key('1'); await sleep(800);
    ok('第 1 次：偵測得到素材開播', (await s.played()).length > 0, await s.played());
    await s.watchPlay(); await toIntroAndOn(s); await reveal(s); await sleep(800);
    ok('重出時素材照播', (await s.played()).length > 0, await s.played());
    await same(s, '分數不動', '1,0,0,0');
  } finally { await s.close(); }
};

(async () => {
  browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
  const only = process.argv.slice(2);
  for (const [name, fn] of Object.entries(ALL)) {
    if (only.length && !only.includes(name)) continue;
    console.log(`\n== ${name} ==`);
    try { await fn(); } catch (e) { ok(`場景「${name}」執行到最後（${e.message.split('\n')[0]}）`, false); }
  }
  ok('沒有程式錯誤', !errors.length, errors.slice(0, 6));
  await browser.close();
  const fail = results.filter((x) => !x).length;
  console.log(`\n${results.length - fail}/${results.length} 通過`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
