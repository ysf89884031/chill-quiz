// S-2（2026-12-25 實測 #34）：比賽中途重新整理投影頁、按「繼續上次的比賽」後，各組手機要馬上重新對時，下一題 4 組都能作答。
// 同時開 投影＋主持人手機＋4 支組手機，透過連線程式真的互傳；手機一律按畫面上的按鈕（不用測試捷徑指定時間）。
// 前置：python3 -I server/chill_server.py --no-browser --ip 192.168.1.50 &   用法：NODE_PATH=/opt/node-tools/node_modules node tests/舞台師/投影重整對時.js
// 環境變數：BASE（或 PORT，預設 8800）、SHOT（截圖資料夾）
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), os = require('os');
const sel = require('./選關').pick('文字問答', '選擇題');
const BASE = process.env.BASE || `http://localhost:${process.env.PORT || 8800}/`;
const SHOT = process.env.SHOT || path.join(os.tmpdir(), 'chill-shots-resync');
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
async function until(fn, ms = 8000, step = 60) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await sleep(step); } return false; }

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
  const mk = (w, h) => browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, serviceWorkers: 'block' });
  const proj = await (await mk(1920, 1080)).newPage(); watch(proj, '投影');
  const host = await (await mk(390, 844)).newPage(); watch(host, '主持人');
  const phones = [];
  await proj.goto(BASE + 'index.html'); await proj.waitForSelector('[data-act="start"]');
  await host.goto(BASE + 'presenter.html'); await sleep(800);
  await host.click('[data-cmd="next"]'); await until(async () => (await scr(proj)) === 'teams');
  for (let i = 0; i < 4; i++) { const p = await (await mk(390, 844)).newPage(); watch(p, '組' + (i + 1)); await p.goto(BASE + 'team.html'); phones.push(p); await p.click(`[data-t="${i}"]`); }
  await sleep(1500);
  await host.click('[data-cmd="next"]'); await until(async () => (await scr(proj)) === 'pick');
  await sleep(500);
  await host.click(`[data-group="${sel.group}"]`);
  for (let i = 0; i < 12 && (await scr(proj)) !== 'intro'; i++) await sleep(700);

  const stOf = (p) => p.evaluate(() => window.__team.state);
  // 手機的時差和真正的時差（兩頁 performance.timeOrigin 相減）差幾毫秒
  const drift = async () => { const po = await proj.evaluate(() => performance.timeOrigin); return Promise.all(phones.map(async (p) => { const r = await p.evaluate(() => [window.__team.offset, performance.timeOrigin]); return r[0] === null ? null : Math.round(r[0] - (r[1] - po)); })); };
  const inSync = async () => (await drift()).every((d) => d !== null && Math.abs(d) < 200);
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
  // 重新整理前先把第 1 題打完到公布（選擇題時間到自動公布；搶答題沒人按、倒數完按下一步＝公布）
  const finishFirst = async (tag, rush) => {
    ok(`${tag}：第 1 題倒數，4 支手機都收到`, await startCount());
    if (rush) { await sleep(4500); for (let i = 0; i < 6 && !(await revealed(proj)); i++) { await host.keyboard.press('PageDown'); await sleep(600); } }
    ok(`${tag}：第 1 題公布`, await until(() => revealed(proj), 12000));
  };
  const nextQuestion = async () => { await host.keyboard.press('PageDown'); await sleep(900); };
  const reload = async (tag) => {
    await proj.reload(); await proj.waitForSelector('[data-act="resume"]'); await require('./選關').opened(proj);
    await proj.click('[data-act="resume"]'); await until(async () => (await scr(proj)) === 'q');
    const t0 = Date.now(), synced = await until(inSync, 6000);
    ok(`${tag}：重新整理並續玩後，4 支手機在 6 秒內重新對好時間`, synced, { 花費毫秒: Date.now() - t0, 時差誤差毫秒: await drift() });
    await sleep(2500);   // 各組手機每 2 秒打一次招呼，投影才知道誰在線上
  };

  /* ---------- 選擇題 ---------- */
  const choiceRound = async () => {
    ok('選擇題：進第 1 題', await playRound(sel.keys[1]));
    await finishFirst('選擇題', false);
    ok('選擇題：重新整理前 4 支手機時間是準的', await inSync(), await drift());
    await reload('選擇題');
    await nextQuestion();
    ok('選擇題：下一題倒數，4 支手機都收到', await startCount());
    const open = await until(async () => (await Promise.all(phones.map((p) => p.$$('button.k:not([disabled])')))).every((b) => b.length >= 2), 5000);
    ok('選擇題：倒數後 4 支手機的選項都按得到', open, await Promise.all(phones.map((p) => txt(p, '#st'))));
    await shot(phones[0], '01_選擇題_組手機可作答');
    const pick = (p, i) => p.locator(`button.k[data-k="${i % 2}"]`).dispatchEvent('pointerdown');
    if (open) await Promise.all(phones.slice(0, 3).map(pick));   // 第 4 組晚點選：4 組都選了就提早公布
    await sleep(600);
    await shot(proj, '02_選擇題_投影已作答');
    const done = await proj.evaluate(() => document.querySelectorAll('.bz-status span.ok').length);
    ok('選擇題：投影收到前 3 組作答', done === 3, done);
    if (open) await pick(phones[3], 3);
    const picks = await until(async () => (await proj.evaluate(() => document.querySelectorAll('.bz-picks span').length)) === 4, 9000);
    ok('選擇題：公布時 4 組的選擇都列在選項旁', picks);
    const rest = await phones[0].evaluate(() => (window.__team.state.pickEnd - window.__team.state.now) / 1000);
    ok('選擇題：4 組都選了就提早公布', rest > 0, rest);
    await shot(proj, '03_選擇題_公布');
  };
  /* ---------- 搶答題 ---------- */
  const rushRound = async () => {
    ok('搶答題：進第 1 題', await playRound(sel.keys[0]));
    await finishFirst('搶答題', true);
    await reload('搶答題');
    await nextQuestion();
    ok('搶答題：下一題倒數，4 支手機都收到', await startCount());
    await sleep(3300);
    const can = await until(async () => (await Promise.all(phones.map((p) => p.$('#big')))).every(Boolean), 1500);
    ok('搶答題：倒數後 4 支手機的「搶」都按得到', can, await Promise.all(phones.map((p) => txt(p, '#st'))));
    if (can) await Promise.all(phones.map((p) => p.locator('#big').dispatchEvent('pointerdown')));
    const rows = await until(async () => (await proj.$$('.bz-row')).length === 4, 3000);
    const list = await proj.evaluate(() => [...document.querySelectorAll('.bz-row')].map((r) => r.querySelector('.bz-t').textContent));
    ok('搶答題：投影名次列出 4 組，時間合理（倒數後 0～1.5 秒）', rows && list.every((t) => { const d = parseFloat(t.replace('＋', '').replace('−', '-')); return d >= 0 && d < 1.5; }), list);
    await shot(proj, '04_搶答題_投影名次');
    await shot(phones[0], '05_搶答題_組手機已送出');
  };
  await choiceRound();
  await rushRound();

  ok('沒有程式錯誤', !errors.length, errors);
  await browser.close();
  const fail = results.filter((x) => !x).length;
  console.log(`\n${results.length - fail}/${results.length} 通過`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
