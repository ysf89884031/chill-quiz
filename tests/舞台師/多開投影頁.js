// S-3（2026-12-25 實測 #35）：比賽中多開一個投影頁，新頁不接管、只顯示提醒；主持人手機、原投影、各組手機都不受影響；可按兩次接手。
// 另外補測 S-2：倒數中、作答中、搶答回答中重新整理投影頁，續玩後能重新倒數、4 組都能作答。
// 同時開 投影＋主持人手機＋4 支組手機，透過連線程式真的互傳；手機一律按畫面上的按鈕。
// 前置：python3 -I server/chill_server.py --no-browser --ip 192.168.1.50 &   用法：NODE_PATH=/opt/node-tools/node_modules node tests/舞台師/多開投影頁.js
// 環境變數：BASE（或 PORT，預設 8800）、SHOT（截圖資料夾）、STATIC_PORT（沒有連線程式的情況用的埠，預設 PORT＋1，本腳本自己開關）
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const sel = require('./選關').pick('文字問答', '選擇題');
const BASE = process.env.BASE || `http://localhost:${process.env.PORT || 8800}/`;
const STATIC_PORT = +(process.env.STATIC_PORT || +(new URL(BASE).port || 8800) + 1);
const SHOT = process.env.SHOT || path.join(os.tmpdir(), 'chill-shots-multi');
fs.mkdirSync(SHOT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [], errors = [];
const ok = (name, cond, extra) => { results.push(!!cond); console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? '  ' + JSON.stringify(extra) : '')); };
const watch = (p, tag) => {
  p.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource.*404|ERR_ABORTED/.test(m.text() + m.location().url)) errors.push(`[${tag}] ${m.text()}`); });
  p.on('pageerror', (e) => errors.push(`[${tag}] pageerror ${e.message}`));
};
const shot = (p, name) => p.screenshot({ path: path.join(SHOT, name + '.png') });
const scr = (p) => p.evaluate(() => document.getElementById('stage').dataset.screen);
const txt = (p, s) => p.evaluate((s) => { const e = document.querySelector(s); return e ? e.innerText.replace(/\s+/g, ' ').trim() : ''; }, s);
const revealed = (p) => p.evaluate(() => document.getElementById('stage').classList.contains('is-revealed'));
const guard = (p) => p.evaluate(() => { const g = document.getElementById('guard'); return g && !g.hidden ? g.innerText.replace(/\s+/g, ' ').trim() : ''; });
const saved = (p) => p.evaluate(() => localStorage.getItem('chillquiz.game'));
async function until(fn, ms = 8000, step = 60) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await sleep(step); } return false; }

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
  const mk = (w, h) => browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, serviceWorkers: 'block' });
  const pc = await mk(1920, 1080);   // 「電腦上的同一個瀏覽器」
  const open = async (ctx, tag, base = BASE) => { const p = await ctx.newPage(); watch(p, tag); await p.goto(base + 'index.html'); await p.waitForSelector('[data-act="start"]', { state: 'attached' }); return p; };
  let proj = await open(pc, '投影');
  const host = await (await mk(390, 844)).newPage(); watch(host, '主持人');
  const phones = [];
  await host.goto(BASE + 'presenter.html'); await sleep(1200);
  ok('只開一個投影頁：沒有提醒', !(await guard(proj)));
  await host.click('[data-cmd="next"]'); await until(async () => (await scr(proj)) === 'teams');
  for (let i = 0; i < 4; i++) { const p = await (await mk(390, 844)).newPage(); watch(p, '組' + (i + 1)); await p.goto(BASE + 'team.html'); phones.push(p); await p.click(`[data-t="${i}"]`); }
  await sleep(1500);
  await host.click('[data-cmd="next"]'); await until(async () => (await scr(proj)) === 'pick');
  await sleep(500);
  await host.click(`[data-group="${sel.group}"]`);
  for (let i = 0; i < 12 && (await scr(proj)) !== 'intro'; i++) await sleep(700);

  const stOf = (p) => p.evaluate(() => window.__team.state);
  const phoneStatus = () => Promise.all(phones.map((p) => txt(p, '#st')));
  const playRound = async (key) => {
    await proj.keyboard.press('q'); await sleep(700);
    if ((await scr(proj)) !== 'menu') { await proj.keyboard.press('q'); await sleep(700); }
    await host.click(`[data-play="round:${key}"]`); await until(async () => (await scr(proj)) === 'intro');
    for (let i = 0; i < 6 && (await scr(proj)) !== 'q'; i++) { await host.keyboard.press('PageDown'); await sleep(700); }
    return (await scr(proj)) === 'q';
  };
  const startCount = async () => {
    for (let i = 0; i < 4 && !(await host.$('[data-cmd="buzzStart"]')); i++) { await host.keyboard.press('PageDown'); await sleep(700); }
    await host.click('[data-cmd="buzzStart"]');
    return until(async () => (await Promise.all(phones.map(stOf))).every((s) => s.phase === 'cd'), 3000);
  };
  const nextQuestion = async () => { await host.keyboard.press('PageDown'); await sleep(900); };
  // 選擇題：4 支手機都選、投影收到 4 組
  const allPick = async (tag) => {
    const can = await until(async () => (await Promise.all(phones.map((p) => p.$$('button.k:not([disabled])')))).every((b) => b.length >= 2), 6000);
    ok(`${tag}：4 支手機的選項都按得到`, can, await phoneStatus());
    if (can) await Promise.all(phones.map((p, i) => p.locator(`button.k[data-k="${i % 2}"]`).dispatchEvent('pointerdown')));
    const got = await until(async () => (await proj.evaluate(() => document.querySelectorAll('.bz-status span.ok, .bz-picks span').length)) === 4, 3000);
    ok(`${tag}：投影收到 4 組作答`, got);
  };
  // 搶答題：4 支手機都按「搶」、投影名次列出 4 組
  const allBuzz = async (tag) => {
    await sleep(3300);
    const can = await until(async () => (await Promise.all(phones.map((p) => p.$('#big')))).every(Boolean), 1500);
    ok(`${tag}：4 支手機的「搶」都按得到`, can, await phoneStatus());
    if (can) await Promise.all(phones.map((p) => p.locator('#big').dispatchEvent('pointerdown')));
    ok(`${tag}：投影名次列出 4 組`, await until(async () => (await proj.$$('.bz-row')).length === 4, 3000));
  };

  /* ---------- S-3：比賽中多開一個分頁 ---------- */
  ok('選擇題：進第 1 題', await playRound(sel.keys[1]));
  await sleep(500);
  const before = { where: await txt(host, '#where'), host: await txt(host, '#host'), save: await saved(proj), screen: await scr(proj) };
  const second = await open(pc, '第二投影頁');
  await second.bringToFront();
  await sleep(3000);
  const g = await guard(second);
  ok('新開的頁面只顯示提醒', /已有投影頁在進行比賽/.test(g) && /請關掉這一頁/.test(g) && /改用這一頁接手/.test(g), g);
  await shot(second, '01_新開的投影頁_提醒');
  ok('原投影沒有提醒、畫面沒變', !(await guard(proj)) && (await scr(proj)) === before.screen);
  ok('主持人手機停在原本的畫面', (await txt(host, '#where')) === before.where && (await txt(host, '#host')) === before.host, await txt(host, '#where'));
  await shot(host, '02_主持人手機_多開後');
  ok('存檔沒被新頁蓋掉', (await saved(proj)) === before.save);
  let dropped = [];
  for (let i = 0; i < 12; i++) { await sleep(800); (await phoneStatus()).forEach((s, k) => { if (/重新連線|投影沒回應/.test(s)) dropped.push(k + 1 + s); }); }
  ok('約 10 秒內 4 支手機都沒有斷線', !dropped.length, dropped);
  for (const k of ['Enter', 'PageDown', 'ArrowRight', 'q', '1']) await second.keyboard.press(k);
  await second.mouse.click(960, 200);
  await sleep(600);
  ok('停用中的頁面：按鍵、點擊都沒作用', (await scr(second)) === 'title' && (await scr(proj)) === before.screen && (await saved(proj)) === before.save);
  await proj.bringToFront();
  ok('多開中：倒數照常，4 支手機收到', await startCount());
  await allPick('多開中的選擇題');
  await shot(proj, '03_原投影_多開中作答');
  ok('多開中：公布', await until(() => revealed(proj), 12000));
  ok('第二頁仍然只是提醒', /改用這一頁接手/.test(await guard(second)));
  await second.close(); await sleep(800);
  ok('關掉新頁後主持人手機仍在原投影那一題', (await txt(host, '#where')) === before.where);

  /* ---------- 原投影一時沒回應（忙碌 3 秒）時多開：新頁晚一點也要讓開，主持人手機和存檔要回到原本那場 ---------- */
  const keep = { where: await txt(host, '#where'), screen: await scr(proj) };
  proj.evaluate(() => { const end = performance.now() + 3000; while (performance.now() < end); }).catch(() => {});
  const late = await open(pc, '原頁忙碌時多開');
  await sleep(5000);
  ok('原頁忙碌時多開：新頁最後停用、原頁仍是主控', !!(await guard(late)) && !(await guard(proj)) && (await scr(proj)) === keep.screen, { 新頁: await guard(late), 原頁: await guard(proj) });
  ok('原頁忙碌時多開：主持人手機回到原本那一題', (await txt(host, '#where')) === keep.where, await txt(host, '#where'));
  ok('原頁忙碌時多開：存檔是原本那場', (await proj.evaluate(() => JSON.parse(localStorage.getItem('chillquiz.game')).screen)) === keep.screen);
  await late.close(); await sleep(500);

  /* ---------- 不同瀏覽器（只走連線程式轉傳）＋接手 ---------- */
  const other = await mk(1920, 1080);
  const third = await open(other, '另一個瀏覽器');
  await sleep(2500);
  ok('另一個瀏覽器開的投影頁也只顯示提醒', /已有投影頁在進行比賽/.test(await guard(third)), await guard(third));
  await third.click('[data-gd="ask"]');
  ok('按「接手」先要再確認，原投影還沒停用', /確定改用這一頁/.test(await guard(third)) && !(await guard(proj)));
  await shot(third, '04_接手二次確認');
  await third.click('[data-gd="no"]');
  ok('取消後回到提醒', /改用這一頁接手/.test(await guard(third)) && !/確定改用/.test(await guard(third)));
  await proj.keyboard.press('1'); await proj.keyboard.press('1'); await proj.keyboard.press('2'); await sleep(400);   // 先讓分數不是全 0，才看得出有沒有沿用
  const sc0 = await proj.evaluate(() => JSON.parse(localStorage.getItem('chillquiz.game')).teams.map((t) => t.score));
  await third.click('[data-gd="ask"]'); await third.click('[data-gd="yes"]');
  await until(async () => (await scr(third)) === 'q' && !(await guard(third)), 4000);
  const old = proj; proj = third;
  const sc1 = await proj.evaluate(() => JSON.parse(localStorage.getItem('chillquiz.game')).teams.map((t) => t.score));
  ok('確認接手：新頁拿到同一場比賽（畫面、分數一樣）', (await scr(proj)) === 'q' && !(await guard(proj)) && sc1.join() === sc0.join() && sc0.some((x) => x > 0), { sc0, sc1 });
  ok('原本那頁停用', /已改用另一個投影頁/.test(await guard(old)), await guard(old));
  await shot(old, '05_原本那頁_已停用');
  await sleep(2500);
  const oldSave = await saved(old);
  await nextQuestion();
  ok('接手後主持人手機控制新頁（下一題）', /第 2 題/.test(await txt(host, '#where')), await txt(host, '#where'));
  ok('停用的那頁不再跟著動', (await saved(old)) === oldSave);
  ok('接手後倒數，4 支手機收到', await startCount());
  await allPick('接手後的選擇題');
  await shot(proj, '06_接手後新頁作答');
  ok('接手後：公布', await until(() => revealed(proj), 12000));

  /* ---------- 原本那頁（接手後的主控）被關掉，停用頁接回 ---------- */
  await proj.close(); proj = old; await sleep(1500);
  await proj.click('[data-gd="ask"]'); await proj.click('[data-gd="yes"]');
  await until(async () => !(await guard(proj)), 4000);
  ok('主控頁關掉後，停用頁按兩次可以接回', !(await guard(proj)) && (await scr(proj)) === 'q', await scr(proj));

  /* ---------- S-2 補測：倒數中、作答中、回答中重新整理 ---------- */
  const resume = async () => {
    await proj.reload(); await proj.waitForSelector('[data-act="resume"]');
    await sleep(800);
    ok('重新整理後自己就是主控（沒有提醒）', !(await guard(proj)));
    await proj.click('[data-act="resume"]'); await until(async () => (await scr(proj)) === 'q');
    await sleep(2500);
  };
  const midReload = async (tag, round, wait, check) => {
    ok(`${tag}：進第 1 題`, await playRound(round));
    ok(`${tag}：倒數開始`, await startCount());
    await wait();
    await resume();
    ok(`${tag}：續玩後各組手機回到等待（不是卡在舊的倒數）`, await until(async () => (await Promise.all(phones.map(stOf))).every((s) => s.phase === 'idle'), 4000), await phoneStatus());
    ok(`${tag}：續玩後可以重新倒數，4 支手機收到`, await startCount());
    await check(`${tag}後重新倒數`);
  };
  await midReload('選擇題倒數中重新整理', sel.keys[1], () => sleep(1200), allPick);
  await midReload('選擇題作答中重新整理', sel.keys[1], async () => { await sleep(3600); await phones[0].locator('button.k[data-k="0"]').dispatchEvent('pointerdown'); await sleep(300); }, allPick);
  await midReload('搶答題倒數中重新整理', sel.keys[0], () => sleep(1200), allBuzz);
  await midReload('搶答題回答中重新整理', sel.keys[0], async () => {
    await sleep(3300); await phones[0].locator('#big').dispatchEvent('pointerdown');
    await until(async () => (await stOf(phones[0])).phase === 'ans', 6000);
  }, allBuzz);

  /* ---------- 兩頁都停在開始頁：後開的當主控 ---------- */
  await proj.close();
  for (const p of phones) await p.close();
  const fresh = await mk(1920, 1080);
  const a = await open(fresh, '閒置甲'); await sleep(1500);
  const b = await open(fresh, '閒置乙'); await sleep(2000);
  ok('原本那頁只停在開始頁：讓給新開的（同時只有一頁能操作）', !(await guard(b)) && /已改用另一個投影頁/.test(await guard(a)), { 甲: await guard(a), 乙: await guard(b) });
  await a.close(); await b.close();

  /* ---------- 沒有連線程式（一般網頁）：同一瀏覽器也擋得住 ---------- */
  const srv = cp.spawn('python3', ['-I', '-m', 'http.server', String(STATIC_PORT), '--directory', path.join(__dirname, '..', '..')], { stdio: 'ignore' });
  try {
    await sleep(1200);
    const web = await mk(1920, 1080), base = `http://localhost:${STATIC_PORT}/`;
    const w1 = await open(web, '網頁版甲', base); await sleep(1200);
    await w1.keyboard.press('Enter'); await until(async () => (await scr(w1)) === 'teams', 4000);
    const w2 = await open(web, '網頁版乙', base); await sleep(2000);
    ok('沒有連線程式時，比賽中多開分頁也只顯示提醒', !(await guard(w1)) && /已有投影頁在進行比賽/.test(await guard(w2)), await guard(w2));
    await w1.close(); await w2.close();
  } finally { srv.kill(); }

  ok('沒有程式錯誤', !errors.length, errors);
  await browser.close();
  const fail = results.filter((x) => !x).length;
  console.log(`\n${results.length - fail}/${results.length} 通過`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
