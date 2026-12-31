// S-3（2026-12-25 實測 #35）：比賽中多開一個投影頁，新頁不接管、只顯示提醒；主持人手機、原投影、各組手機都不受影響；可按兩次接手。
// 審查第 1 輪補測：原投影忙 1／1.5／2／5 秒時開新頁，什麼都不能變。新頁沒查到比賽中的別頁只「待命」（送畫面、回對時、不寫存檔），第一個動作（這頁、主持人手機、組手機報到）才當主控。
// 另外補測 S-2：倒數中、作答中、搶答回答中重新整理投影頁，續玩後能重新倒數、4 組都能作答。
// 同時開 投影＋主持人手機＋4 支組手機，透過連線程式真的互傳；手機一律按畫面上的按鈕。
// 前置：python3 -I server/chill_server.py --no-browser --ip 192.168.1.50 &   用法：NODE_PATH=/opt/node-tools/node_modules node tests/舞台師/多開投影頁.js
// 環境變數：BASE（或 PORT，預設 8800）、SHOT（截圖資料夾）、STATIC_PORT（沒有連線程式的情況用的埠，預設 PORT＋1，本腳本自己開關）
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const lib = require('./選關');
const sel = lib.pick('文字問答', '選擇題'), { opened, takeOver } = lib;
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
  const open = async (ctx, tag, base = BASE) => { const p = await ctx.newPage(); watch(p, tag); await p.goto(base + 'index.html'); await p.waitForSelector('#stage[data-screen="saves"] .sv-wrap, [data-act="start"]', { state: 'attached' }); return p; };
  let proj = await open(pc, '投影');
  await opened(proj);
  const kind = (p) => p.evaluate(() => { const g = document.getElementById('guard'); return g && !g.hidden ? g.dataset.kind : ''; });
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
    for (let i = 0; i < 4 && !(await host.$('[data-cmd="buzzStart"]')) && !(await require('./選關').answering(host)); i++) { await host.keyboard.press('PageDown'); await sleep(700); }
    await sleep(400);   // 剛換題 1 秒內不接受開始（S-9）
    await require('./選關').startAns(host);
    return until(async () => (await Promise.all(phones.map(stOf))).every((s) => ['cd', 'pick'].includes(s.phase)), 3000);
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
  ok('停用中的頁面：按鍵、點擊都沒作用', (await scr(second)) === 'saves' && (await scr(proj)) === before.screen && (await saved(proj)) === before.save);
  await proj.bringToFront();
  ok('多開中：倒數照常，4 支手機收到', await startCount());
  await allPick('多開中的選擇題');
  await shot(proj, '03_原投影_多開中作答');
  ok('多開中：公布', await until(() => revealed(proj), 12000));
  ok('第二頁仍然只是提醒', /改用這一頁接手/.test(await guard(second)));
  await second.close(); await sleep(800);
  ok('關掉新頁後主持人手機仍在原投影那一題', (await txt(host, '#where')) === before.where);

  /* ---------- 原投影忙不過來時多開（審查員 risk3 情境）：畫面、倒數、已選答案、存檔都不能變 ---------- */
  const picks = () => proj.evaluate(() => document.querySelectorAll('.bz-status span.ok, .bz-picks span').length);
  for (const busyMs of [1000, 1500, 2000, 5000]) {
    const tag = `原投影忙 ${busyMs / 1000} 秒時多開`;
    await proj.bringToFront();
    ok(`${tag}：進第 1 題`, await playRound(sel.keys[1]));
    ok(`${tag}：倒數開始`, await startCount());
    await until(async () => (await phones[1].$$('button.k:not([disabled])')).length >= 2, 6000);
    await phones[0].locator('button.k[data-k="0"]').dispatchEvent('pointerdown');
    await phones[1].locator('button.k[data-k="1"]').dispatchEvent('pointerdown');
    await sleep(300);
    const where = await txt(host, '#where'), bid = (await stOf(phones[0])).bid;
    ok(`${tag}：多開前原投影收到 2 組作答`, (await picks()) === 2, await picks());
    const np = await pc.newPage(); watch(np, tag);
    proj.evaluate((ms) => { const end = performance.now() + ms; while (performance.now() < end); }, busyMs).catch(() => {});
    await np.goto(BASE + 'index.html');
    const bad = { 主持人: [], 倒數: [], 答案: [], 存檔: [] };
    let n = 0;
    for (const start = Date.now(); Date.now() - start < busyMs + 3500; n++) {
      const w = await txt(host, '#where'), sts = await Promise.all(phones.map(stOf)), st = await phoneStatus();
      const sv = await np.evaluate(() => { const g = JSON.parse(localStorage.getItem('chillquiz.game')); return g.screen + '/' + g.qi; });
      if (w !== where) bad.主持人.push(w);
      if (sts.some((x) => x.bid !== bid || x.phase === 'idle')) bad.倒數.push(sts.map((x) => x.phase).join());
      if ([0, 1].some((i) => /沒有選/.test(st[i]))) bad.答案.push(st.slice(0, 2).join('|'));
      if (sv !== 'q/0') bad.存檔.push(sv);
      await sleep(60);
    }
    ok(`${tag}：主持人手機畫面沒變`, n > 10 && !bad.主持人.length, bad.主持人.slice(0, 3));
    ok(`${tag}：組手機倒數沒中斷`, !bad.倒數.length, bad.倒數.slice(0, 3));
    ok(`${tag}：已選的答案沒有變「沒有選」`, !bad.答案.length, bad.答案.slice(0, 3));
    ok(`${tag}：存檔沒被改成別的畫面`, !bad.存檔.length, bad.存檔.slice(0, 3));
    ok(`${tag}：原投影公布時兩組的答案都在`, await until(async () => (await revealed(proj)) && (await picks()) === 2, 12000), await picks());
    ok(`${tag}：新頁停在提醒、原投影仍是主控`, (await kind(np)) === 'busy' && !(await guard(proj)), [await kind(np), await kind(proj)]);
    if (busyMs === 2000) { await shot(np, '07_忙碌時多開_新頁'); await shot(proj, '08_忙碌時多開_原投影'); await shot(host, '09_忙碌時多開_主持人手機'); }
    await np.close(); await sleep(500);
  }

  /* ---------- 原投影卡住期間被關掉：比賽不能丟 ---------- */
  const lost = await proj.evaluate(() => { const g = JSON.parse(localStorage.getItem('chillquiz.game')); return { screen: g.screen, scores: g.teams.map((t) => t.score).join() }; });
  proj.evaluate(() => { const end = performance.now() + 4000; while (performance.now() < end); }).catch(() => {});
  const heir = await open(pc, '原頁卡住後被關');
  await proj.close(); await sleep(5000);
  const roleOf = (p) => p.evaluate(() => document.getElementById('stage').dataset.role);
  ok('原投影卡住時被關掉：新頁不自動接管、不寫東西', (await kind(heir)) === 'busy' && (await roleOf(heir)) === 'standby', [await roleOf(heir), await guard(heir)]);
  ok('存檔裡的比賽還在', (await heir.evaluate(() => JSON.parse(localStorage.getItem('chillquiz.game')).screen)) === lost.screen);
  await shot(heir, '10_原頁關掉後');
  await takeOver(heir); proj = heir;
  await until(async () => (await scr(proj)) === lost.screen, 4000);
  const now = await proj.evaluate(() => JSON.parse(localStorage.getItem('chillquiz.game')).teams.map((t) => t.score).join());
  ok('按兩次接手：回到同一場比賽（畫面、分數）', (await scr(proj)) === lost.screen && now === lost.scores, { lost, now });
  await sleep(2500);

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
  // 這時是重出的已計分題（數字鍵加分不算），用主持人手機 ⚙ 手動改分讓分數不是全 0，才看得出有沒有沿用
  await host.click('#btn-more'); for (const i of [0, 0, 1]) { await host.click(`#adj [data-score="${i}"][data-sign="1"]`); await sleep(300); } await host.reload(); await sleep(1500);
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
    await proj.reload(); await proj.waitForSelector('[data-act="resume"]'); await opened(proj);
    await sleep(800);
    ok('單一頁重新整理後：開始頁照舊（有繼續上次的比賽、分類色卡），沒有提醒', !(await guard(proj)) && !!(await proj.$('[data-titlecat]')), await guard(proj));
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

  /* ---------- 重新整理後完全不碰電腦：組手機不斷線、主持人手機按「繼續上次的比賽」就能回到比賽 ---------- */
  const phoneOnly = async (tag) => {
    ok(`${tag}：進第 1 題`, await playRound(sel.keys[1]));
    await proj.evaluate(() => localStorage.setItem('chillquiz.testnopick', '1'));   // 重新整理後停在選存檔，用主持人手機點
    await proj.reload(); await proj.waitForSelector('#stage[data-screen="saves"] .sv', { state: 'attached' });
    const dropped = [];
    for (let i = 0; i < 14; i++) { await sleep(800); (await Promise.all(phones.map((p) => (p.isClosed() ? '' : txt(p, '#st'))))).forEach((s, k) => { if (/重新連線|投影沒回應/.test(s)) dropped.push(k + 1 + s); }); }
    ok(`${tag}：重新整理後組手機不出現投影沒回應`, !dropped.length, dropped.slice(0, 4));
    ok(`${tag}：主持人手機看到選存檔、存檔還是比賽中`, !!(await host.$('[data-save]')) && JSON.parse(await saved(proj)).screen === 'q', await txt(host, '#host'));
    await host.click('.hb[data-save]'); await until(async () => !!(await host.$('[data-cmd="resume"]')), 5000);
    ok(`${tag}：選完存檔出現「繼續上次的比賽」`, !!(await host.$('[data-cmd="resume"]')) && JSON.parse(await saved(proj)).screen === 'q', await txt(host, '#host'));
    await host.click('[data-cmd="resume"]');
    ok(`${tag}：只用主持人手機就回到比賽`, await until(async () => (await scr(proj)) === 'q' && !(await guard(proj)), 5000), await scr(proj));
  };
  await phoneOnly('有組手機');
  await sleep(2500);
  ok('重新整理後倒數，4 支手機收到', await startCount());
  await allPick('重新整理後（只用手機）');
  await until(() => revealed(proj), 12000);

  /* ---------- 原投影忙不過來時多開，主持人手機按指令：新頁不能接手 ---------- */
  for (const busyMs of [1000, 2000, 5000]) {
    const tag = `忙 ${busyMs / 1000} 秒＋手機按下一題`;
    await proj.bringToFront();
    ok(`${tag}：第 1 題已公布`, (await playRound(sel.keys[1])) && (await startCount()) && (await until(() => revealed(proj), 14000)));
    await sleep(600);
    const press = () => host.evaluate(() => { const b = document.querySelector('#host [data-cmd="next"]'); if (b) b.click(); return !!b; });
    const np = await pc.newPage(); watch(np, tag);
    proj.evaluate((ms) => { const end = performance.now() + ms; while (performance.now() < end); }, busyMs).catch(() => {});
    await np.goto(BASE + 'index.html');
    ok(`${tag}：手機指令送出`, await press());
    await sleep(3800); await press();   // 新頁若只待命，這時會收到指令
    await sleep(Math.max(1500, busyMs - 2000));
    const g2 = JSON.parse(await saved(proj));
    ok(`${tag}：新頁改提醒、沒接手`, (await kind(np)) === 'busy' && (await scr(np)) === 'saves', [await kind(np), await scr(np)]);
    ok(`${tag}：原投影照常（執行了下一題、存檔是比賽中）`, !(await guard(proj)) && /第 2 題/.test(await txt(host, '#where')) && g2.screen === 'q' && g2.qi === 1, [await txt(host, '#where'), g2.screen, g2.qi]);
    await np.close(); await sleep(500);
  }

  /* ---------- 不同瀏覽器＋原投影卡很久：鎖查不到、組手機報到可能讓新頁先當主控，原投影恢復後要拿回來 ---------- */
  {
    ok('不同瀏覽器、原投影忙 8 秒：進第 1 題', await playRound(sel.keys[1]));
    const where = await txt(host, '#where');
    const ctx2 = await mk(1920, 1080);
    proj.evaluate(() => { const end = performance.now() + 8000; while (performance.now() < end); }).catch(() => {});
    const np = await open(ctx2, '不同瀏覽器忙碌時開');
    await sleep(10000);
    const took = await np.evaluate(() => document.getElementById('stage').dataset.role);
    ok('原投影恢復後仍是主控、新頁改提醒', !(await guard(proj)) && !!(await guard(np)), [took, await guard(np)]);
    ok('主持人手機回到原本那一題', (await txt(host, '#where')) === where, await txt(host, '#where'));
    await ctx2.close();
    ok('之後倒數 4 支手機收到', await startCount());
    await allPick('不同瀏覽器忙碌之後');
    await until(() => revealed(proj), 12000);
  }

  /* ---------- 沒有組手機時，只用主持人手機 ---------- */
  for (const p of phones) await p.close();
  await sleep(8000);
  await phoneOnly('沒有組手機');
  await proj.reload(); await proj.waitForSelector('#stage[data-screen="saves"] .sv', { state: 'attached' }); await opened(proj); await sleep(1500);
  ok('沒有任何動作前：只待命、存檔不動', (await proj.evaluate(() => document.getElementById('stage').dataset.role)) === 'waiting' && JSON.parse(await saved(proj)).screen === 'q');

  /* ---------- 確認中 → 待命 → 第一下才當主控 ---------- */
  await proj.close();
  lib.autoSave = 'seed';   // 以下看「還沒做任何動作」的頁面：存檔建好但不自動選，第一個動作＝點存檔
  const use = (p) => p.click('button[data-sv^="use:"]');
  const fresh = await mk(1920, 1080);
  const t0 = Date.now(), a = await open(fresh, '閒置甲');
  await sleep(800);
  ok('確認中：顯示「確認中…」、不寫存檔、按了沒作用', (await roleOf(a)) === 'probe' && /確認中/.test(await a.evaluate(() => getComputedStyle(document.getElementById('stage'), '::after').content)) && (await saved(a)) === null, await roleOf(a));
  await shot(a, '11_確認中');
  await a.keyboard.press('Enter'); await use(a); await sleep(300);
  ok('確認中按 Enter／點存檔：畫面不動', (await scr(a)) === 'saves');
  await opened(a);
  ok('至少等 3 秒才能按', Date.now() - t0 >= 3000, Date.now() - t0);
  await sleep(1500);
  ok('待命中：不寫存檔', (await roleOf(a)) === 'waiting' && (await saved(a)) === null);
  await use(a); await until(async () => (await scr(a)) === 'title', 4000); await sleep(300);
  ok('待命中點存檔：才當主控', (await roleOf(a)) === 'main');
  await a.click('[data-act="start"]'); await until(async () => (await scr(a)) === 'teams', 4000);
  ok('待命中按按鈕：才當主控、寫存檔、執行動作', (await roleOf(a)) === 'main' && (await scr(a)) === 'teams' && !!(await saved(a)));
  await a.close();

  // 兩頁都停在開始頁：後動手的當主控，原本那頁讓出
  const two = await mk(1920, 1080), b1 = await open(two, '閒置乙'); await opened(b1); await b1.keyboard.press('ArrowLeft'); await sleep(900);
  const b2 = await open(two, '閒置丙'); await opened(b2);
  ok('原本那頁停在開始頁：新頁是待命、兩頁都沒有提醒', (await roleOf(b2)) === 'waiting' && !(await guard(b1)) && !(await guard(b2)));
  await b2.keyboard.press('Enter'); await until(async () => (await scr(b2)) === 'title', 4000); await b2.keyboard.press('Enter'); await until(async () => (await scr(b2)) === 'teams', 4000); await sleep(400);
  ok('新頁按第一下：新頁當主控、原本那頁停用', (await roleOf(b2)) === 'main' && /已改用另一個投影頁/.test(await guard(b1)), [await roleOf(b2), await guard(b1)]);
  await b1.close(); await b2.close();

  // 待命中，另一頁開始比賽 → 改成提醒，什麼都不寫
  const three = await mk(1920, 1080), c1 = await open(three, '閒置丁'), c2 = await open(three, '閒置戊');
  await opened(c1); await opened(c2);
  await c1.keyboard.press('Enter'); await until(async () => (await scr(c1)) === 'title', 4000); await c1.keyboard.press('Enter'); await until(async () => (await scr(c1)) === 'teams', 4000); await sleep(600);
  const gameC = await saved(c1);
  ok('待命中收到別頁回應 → 提醒畫面、存檔不被改', (await kind(c2)) === 'busy' && (await saved(c2)) === gameC, await kind(c2));
  await c1.close(); await c2.close();

  // 原頁忙很久（同一瀏覽器）：鎖查得到，新頁直接停在提醒
  const four = await mk(1920, 1080), d1 = await open(four, '原頁'); await opened(d1);
  await d1.keyboard.press('Enter'); await until(async () => (await scr(d1)) === 'title', 4000); await d1.keyboard.press('Enter'); await until(async () => (await scr(d1)) === 'teams', 4000); await sleep(400);
  d1.evaluate(() => { const end = performance.now() + 7000; while (performance.now() < end); }).catch(() => {});
  const d2 = await open(four, '原頁忙 7 秒時開'); await sleep(1000);
  ok('原頁忙著（還沒回應）：新頁 1 秒內就停在提醒', (await kind(d2)) === 'busy', await kind(d2));
  await sleep(7000);
  ok('原頁忙完：仍是主控', !(await guard(d1)) && (await kind(d2)) === 'busy');
  await d1.close(); await d2.close();

  /* ---------- 沒有連線程式（一般網頁）：同一瀏覽器也擋得住 ---------- */
  lib.autoSave = true;
  const srv = cp.spawn('python3', ['-I', '-m', 'http.server', String(STATIC_PORT), '--directory', path.join(__dirname, '..', '..')], { stdio: 'ignore' });
  try {
    await sleep(1200);
    const web = await mk(1920, 1080), base = `http://localhost:${STATIC_PORT}/`;
    const w1 = await open(web, '網頁版甲', base); await opened(w1);
    await w1.keyboard.press('Enter'); await until(async () => (await scr(w1)) === 'title', 4000); await w1.keyboard.press('Enter'); await until(async () => (await scr(w1)) === 'teams', 4000);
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
