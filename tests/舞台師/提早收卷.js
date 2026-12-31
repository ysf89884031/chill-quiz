// 按選項作答（老大 2026-12-26）：按「開始作答」沒有 3、2、1，立刻響哨（選擇 8 秒、是非 5 秒、排順序 10 秒）；有連線的組全部選了就提早收齊公布。
// 假題目只放在測試瀏覽器裡（攔截 bank/cold.js、bank/rounds.json），不改題庫檔。追分關不用手機作答（見 開始頁分類與追分提示.js）。
// 前置：python3 -I server/chill_server.py --no-browser --ip 127.0.0.1 &　用法：NODE_PATH=/opt/node-tools/node_modules node tests/舞台師/提早收卷.js（BASE=、SHOT=）
const CHASE_ON = () => { if (!localStorage.getItem('chillquiz.settings')) localStorage.setItem('chillquiz.settings', JSON.stringify({ global: { chase: { on: true } } })); };   // 追分 ⚙ 預設關（老大 12-27），測試先打開
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.env.BASE || 'http://localhost:8800/', SHOT = process.env.SHOT || '';
const ROOT = path.join(__dirname, '..', '..');
const sel = require('./選關').pick('選擇題'), KEY = sel.keys[0];
if (SHOT) fs.mkdirSync(SHOT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [], errors = [];
const ok = (name, cond, extra) => { results.push(!!cond); console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? '  ' + JSON.stringify(extra) : '')); };
async function until(fn, ms = 6000, step = 40) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await sleep(step); } return false; }
const TQ = [1, 2, 3].map((n) => ({ id: 'cold-90' + n, type: 'choice', level: 1, domain: '影視動漫', play: '知識問答', tags: ['#火影忍者'], question: `測試選擇題第 ${n} 題`, answer: '正確', wrong: ['錯一', '錯二', '錯三'] })).concat([
  { id: 'cold-905', type: 'truefalse', level: 1, domain: '科學自然', play: '是非快問', tags: ['#食物'], question: '測試是非題', answer: false },
  { id: 'cold-906', type: 'order', level: 3, domain: '影視動漫', play: '知識問答', tags: ['#火影忍者'], question: '由小到大排出順序', order: ['螞蟻', '貓', '馬', '鯨魚'] },
  { id: 'cold-904', type: 'choice', level: 1, domain: '影視動漫', play: '知識問答', tags: ['#火影忍者'], question: '測試選擇題最後一題', answer: '正確', wrong: ['錯一', '錯二', '錯三'] }
]);

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
  const mk = async (w, h, tag) => {
    const c = await browser.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block' }); await c.addInitScript(CHASE_ON);
    await c.route('**/bank/rounds.json*', (r) => { const d = JSON.parse(fs.readFileSync(path.join(ROOT, 'bank/rounds.json'), 'utf8')); const x = d.rounds.find((y) => y.key === KEY); x.ids = TQ.map((q) => q.id); x.scoring = { level: { 1: 1, 2: 2, 3: 3 }, penalty: 0 }; r.fulfill({ contentType: 'application/json', body: JSON.stringify(d) }); });
    await c.route('**/bank/cold.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(ROOT, 'bank/cold.js'), 'utf8').replace(/\n\]\/\*END\*\//, () => ',\n' + TQ.map((q) => JSON.stringify(q)).join(',\n') + '\n]/*END*/') }));
    const p = await c.newPage();
    p.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource.*404|ERR_ABORTED/.test(m.text() + m.location().url)) errors.push(`[${tag}] ${m.text()}`); });
    p.on('pageerror', (e) => errors.push(`[${tag}] pageerror ${e.message}`));
    return p;
  };
  const proj = await mk(1920, 1080, '投影'), host = await mk(390, 844, '主持人'), phones = [];
  const scr = () => proj.evaluate(() => document.getElementById('stage').dataset.screen);
  const scores = async () => (await proj.evaluate(() => JSON.parse(localStorage.getItem('chillquiz.game')))).teams.map((t) => t.score);
  const revealed = () => proj.evaluate(() => document.getElementById('stage').classList.contains('is-revealed'));
  const txt = (p, s) => p.evaluate((q) => { const e = document.querySelector(q); return e ? e.innerText.replace(/\s+/g, ' ').trim() : ''; }, s);
  const stOf = (i) => phones[i].evaluate(() => window.__team.state);
  const shot = async (p, n) => { if (SHOT) await p.screenshot({ path: path.join(SHOT, n + '.png') }); };

  await proj.goto(BASE + 'index.html'); await proj.waitForSelector('[data-act="start"]'); await sleep(3800);
  await host.goto(BASE + 'presenter.html'); await sleep(800);
  await host.click('[data-cmd="next"]'); await until(async () => (await scr()) === 'teams'); await sleep(600);
  for (let i = 0; i < 4; i++) { const p = await mk(390, 844, '組' + (i + 1)); await p.goto(BASE + 'team.html'); phones.push(p); await p.waitForSelector(`[data-t="${i}"]`); await p.click(`[data-t="${i}"]`); }
  await until(() => phones[3].evaluate(() => window.__team.offset !== null), 4000); await sleep(1200);
  await host.click('[data-cmd="next"]'); await until(async () => (await scr()) === 'pick'); await sleep(500);
  await host.click(`[data-group="${sel.group}"]`);
  for (let i = 0; i < 12 && (await scr()) !== 'intro'; i++) await sleep(700);
  await proj.keyboard.press('q'); await sleep(600);
  await host.click(`[data-play="round:${KEY}"]`); await until(async () => (await scr()) === 'intro');
  await host.keyboard.press('PageDown'); await until(async () => (await scr()) === 'q'); await sleep(1500);

  const ready = async () => { for (let i = 0; i < 4 && !(await host.$('[data-cmd="buzzStart"]')) && !(await require('./選關').answering(host)); i++) { await host.keyboard.press('PageDown'); await sleep(800); } };
  const start = async (btn = '.k', n = 4) => { await ready(); await require('./選關').startAns(host); await until(async () => (await stOf(0)).phase === 'pick', 3000); await until(async () => (await phones[0].$$(btn + ':not([disabled])')).length >= n, 1000); };
  const tap = (i, k) => phones[i].locator(`[data-k="${k}"]`).dispatchEvent('pointerdown');
  const answer = async () => 'ABCD'.indexOf((await txt(host, '.box.gold b'))[0]);
  const left = () => proj.evaluate(() => +document.getElementById('tr-num').textContent);
  const next = async () => { await sleep(700); await host.keyboard.press('PageDown'); await sleep(1800); };
  const diff = async (s0) => (await scores()).map((v, i) => v - s0[i]).join();

  /* 1：立刻開始；全部選完提早公布 */
  await ready();
  ok('主持人按鈕寫「開始作答」', /開始作答/.test(await txt(host, '#host')) && !/開始倒數/.test(await txt(host, '#host')));
  await proj.evaluate(() => { window.__snd = []; const play = window.QUIZ.sound.play; window.QUIZ.sound.play = (n, a) => { window.__snd.push(n); play(n, a); }; });
  await start();
  const s = await stOf(0);
  ok('選擇題按開始後立刻可以按：直接 pick、8 秒、沒有 3、2、1', s.phase === 'pick' && s.pickEnd - s.cdAt === 8000 && !(await proj.$('#bz-cdn')) && (await phones[0].$$('.k:not([disabled])')).length === 4, [s.phase, s.pickEnd - s.cdAt]);
  const snd = await proj.evaluate(() => window.__snd);
  ok('一開始就響哨、沒有滴答倒數', snd.includes('whistle') && !snd.includes('tick'), snd);
  ok('主持人：寫「全部組都選了就提早公布」', await until(async () => /全部組都選了就提早公布/.test(await txt(host, '#host')), 1500), await txt(host, '#host'));
  await shot(proj, '提早收卷_投影_作答中'); await shot(phones[0], '提早收卷_組手機_作答中'); await shot(host, '提早收卷_主持人_作答中');
  let a = await answer(), s0 = await scores();
  for (let i = 0; i < 3; i++) await tap(i, a);
  await sleep(900);
  ok('3／4 組選了：不提早公布', !(await revealed()));
  await tap(3, (a + 1) % 4);
  const t0 = Date.now(), done = await until(revealed, 2000), ms = Date.now() - t0;
  ok('4 組都選了：約 0.5 秒後公布（不等 5 秒）', done && ms >= 350 && ms < 1500 && (await stOf(0)).pickEnd - (await stOf(0)).now > 3000, ms);
  await sleep(600);
  ok('分數：選對的 3 組 +1、選錯 0', (await diff(s0)) === '1,1,1,0', await diff(s0));
  await shot(proj, '提早收卷_投影_公布');

  /* 2：最後一組選完、緩衝內改選的組算改後的 */
  await next(); await start(); a = await answer(); s0 = await scores();
  for (let i = 0; i < 4; i++) await tap(i, (a + 1) % 4);
  await tap(0, a);
  await until(revealed, 2000); await sleep(600);
  ok('緩衝內改選有算到', (await diff(s0)) === '1,0,0,0', await diff(s0));

  /* 3：沒人全選 → 8 秒收齊 */
  await next(); await start(); a = await answer(); s0 = await scores();
  const t3 = Date.now(); await tap(1, a);
  await sleep(6000);
  ok('有組沒選：6 秒時還沒公布（倒數圈在跑）', !(await revealed()) && (await left()) >= 1, await left());
  await until(revealed, 4000);
  ok('8 秒後收齊公布', Date.now() - t3 >= 7300 && Date.now() - t3 < 9500, Date.now() - t3);
  await sleep(600);
  ok('分數：只有有選對的組 +1', (await diff(s0)) === '0,1,0,0', await diff(s0));

  /* 4：是非題 5 秒 */
  await next(); await start('.k', 2);
  const tf = await stOf(0), t4 = Date.now();
  ok('是非題：直接 pick、5 秒', tf.phase === 'pick' && tf.pickEnd - tf.cdAt === 5000 && tf.tf, [tf.phase, tf.pickEnd - tf.cdAt]);
  await until(revealed, 8000);
  ok('是非題沒人選：5 秒收齊公布', Date.now() - t4 >= 4300 && Date.now() - t4 < 6500, Date.now() - t4);

  /* 5：排順序 10 秒、立刻可以按 */
  await next(); await ready();
  ok('排順序：按鈕也寫「開始作答」', /開始作答/.test(await txt(host, '#host')));
  await proj.evaluate(() => { window.__snd.length = 0; });
  await start('.od-btn');
  const od = await stOf(0);
  ok('排順序：直接 pick、10 秒、沒有 3、2、1、響哨', od.phase === 'pick' && od.pickEnd - od.cdAt === 10000 && !(await proj.$('#bz-cdn')) && (await proj.evaluate(() => window.__snd.includes('whistle') && !window.__snd.includes('tick'))), [od.phase, od.pickEnd - od.cdAt]);
  await sleep(1200);
  ok('排順序：組手機寫剩 10 秒內、倒數圈 10 以內', /剩 (10|9) 秒/.test(await txt(phones[0], '#st')) && (await left()) <= 10 && (await left()) >= 8, [await txt(phones[0], '#st'), await left()]);
  const t5 = Date.now(); await until(revealed, 14000, 100);
  ok('排順序沒人送出：10 秒收齊公布', Date.now() - t5 >= 8500 && Date.now() - t5 < 11500, Date.now() - t5);

  /* 6：沒連線的組不等 */
  await next(); await ready();
  await phones[3].context().close(); await sleep(8000);
  await start(); a = await answer(); s0 = await scores();
  for (let i = 0; i < 3; i++) await tap(i, a);
  const early = await until(revealed, 2000);
  ok('離線的組不等：3 支連線手機都選了就公布', early);
  await sleep(600);
  ok('分數', (await diff(s0)) === '1,1,1,0', await diff(s0));

  ok('沒有程式錯誤', !errors.length, errors.slice(0, 8));
  await browser.close();
  console.log(`\n通過 ${results.filter(Boolean).length}／${results.length}`);
  process.exit(results.every(Boolean) ? 0 : 1);
})().catch((e) => { console.error(e); console.log(errors.slice(0, 8)); process.exit(1); });
