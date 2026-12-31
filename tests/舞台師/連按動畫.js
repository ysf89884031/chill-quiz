// 換頁連按（老大 2026-12-31：「當換頁按鈕連按時，要先馬上結束當前動畫再馬上播放下一個動畫，不能同時進行」）。
// 驗法：在投影頁掛鍵盤監聽，按下的瞬間記下正在跑的動畫與畫面上的章／3、2、1；同一下處理完，這些全部都要已經結束（不能跟新的疊著播）。
// 假題目與假關卡只放在測試瀏覽器裡，不改 bank/。
// 前置：python3 -I server/chill_server.py --no-browser --ip 127.0.0.1 &
// 用法：NODE_PATH=/opt/node-tools/node_modules BASE=http://127.0.0.1:8800/ node tests/舞台師/連按動畫.js
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const lib = require('./選關');
const BASE = process.env.BASE || `http://localhost:${process.env.PORT || 8800}/`;
const ROOT = path.join(__dirname, '..', '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [], errors = [];
const ok = (name, cond, extra) => { results.push(!!cond); console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond || extra === undefined ? '' : '  ' + JSON.stringify(extra))); };
async function until(fn, ms = 8000, step = 50) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await sleep(step); } return false; }

const base = (id, o) => Object.assign({ id, level: 1, domain: '生活常識', play: '知識問答', tags: ['#生活'] }, o);
const choice = (id, q) => base(id, { type: 'choice', question: q, answer: '正解', wrong: ['錯一', '錯二', '錯三'] });
const QS = [
  choice('cold-931', '連按選擇一'),
  base('cold-932', { type: 'truefalse', question: '連按是非', answer: true }),
  base('cold-933', { type: 'order', question: '連按排順序', order: ['一', '二', '三', '四'] }),
  base('cold-934', { type: 'open', question: '連按測試文字搶答', answer: '答案' }),
  base('cold-935', { type: 'open', question: { text: '這是什麼地方？', image: 'bzimg/wide.svg' }, answer: '測試地點' }),
  choice('cold-936', '連按選擇二'), choice('cold-937', '連按選擇三'), choice('cold-938', '連按選擇四'),
  choice('cold-939', '要主持人念稿的長題目選擇題'),
  choice('cold-940', '墊數用題目'),
];
const KEY = 'zz-rapid';
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900"><rect width="1600" height="900" fill="#35507a"/></svg>';
async function install(c) {
  await c.route('**/bank/rounds.json*', (r) => {
    const d = JSON.parse(fs.readFileSync(path.join(ROOT, 'bank/rounds.json'), 'utf8'));
    d.freeRounds = [{ key: KEY, name: '連按測試關卡', category: '知識題', topic: '冷知識', ids: QS.map((q) => q.id) }].concat(d.freeRounds || []);
    r.fulfill({ contentType: 'application/json', body: JSON.stringify(d) });
  });
  await c.route(/\/bank\/cold\.js(\?|$)/, (r) => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(ROOT, 'bank/cold.js'), 'utf8') + `\n;window.QUIZ.addQuestions('cold', ${JSON.stringify(QS)});` }));
  await c.route('**/bzimg/*', (r) => r.fulfill({ contentType: 'image/svg+xml', body: SVG }));
}
// 按鍵瞬間的快照與處理完的殘留（window capture 在 app 之前、window bubble 在 app 之後）
const HOOK = () => {
  window.__keys = [];
  const running = () => { const st = document.getElementById('stage'); return st ? st.getAnimations({ subtree: true }).filter((a) => a.playState === 'running' && a.effect.getComputedTiming().endTime !== Infinity && !a.effect.target.closest('#scorebar, .flash')) : []; };
  const nodes = () => [...document.querySelectorAll('.stamp, .fly-ring')];
  let snap = null;
  addEventListener('keydown', (e) => { if (['PageDown', 'PageUp', 'ArrowRight', 'ArrowLeft'].includes(e.key)) snap = { a: running(), n: nodes() }; }, true);
  addEventListener('keydown', () => {
    if (!snap) return;
    const left = snap.a.filter((a) => a.playState === 'running').map((a) => (a.animationName || a.transitionProperty || 'anim') + '@' + (a.effect.target.className || '').toString().slice(0, 30));
    const old = snap.n.filter((n) => n.isConnected && getComputedStyle(n).opacity > 0 && n.classList.contains('stamp')).length;
    window.__keys.push({ had: snap.a.length, stamps: document.querySelectorAll('.stamp').length, rings: document.querySelectorAll('.fly-ring').length, left, old });
    snap = null;
  });
};
const look = (p) => p.evaluate(() => {
  const st = document.getElementById('stage'), t = document.getElementById('timer'), body = document.getElementById('qbody');
  const seen = (e) => !!e && e.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  return {
    no: ((document.querySelector('.q-no') || {}).textContent || '').trim(), stamp: (document.querySelector('.stamp b') || {}).textContent || '',
    cd: (document.querySelector('.bz-cdn text') || {}).textContent || '', timer: t && !t.hidden && !t.classList.contains('bz-hide') ? document.getElementById('tr-num').textContent : '',
    opts: [...document.querySelectorAll('#qbody .opt.in')].length, offs: !!(body && body.classList.contains('opts-off')),
    revealed: st.classList.contains('is-revealed'), pic: seen(document.querySelector('#qbody .fig-img')), card: seen(document.querySelector('#qbody .f-card')),
  };
});

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
  let all = [], proj, host, phones = [];
  const mk = async (w, h, tag) => {
    const c = await browser.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block' }); all.push(c);
    await install(c);
    const p = await c.newPage();
    p.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource.*404|ERR_ABORTED/.test(m.text() + m.location().url)) errors.push(`[${tag}] ${m.text()}`); });
    p.on('pageerror', (e) => errors.push(`[${tag}] pageerror ${e.message}`));
    return p;
  };
  const scr = () => proj.evaluate(() => document.getElementById('stage').dataset.screen);
  async function start(nPhones) {
    for (const c of all.splice(0)) await c.close();
    proj = await mk(1920, 1080, '投影'); host = await mk(390, 844, '主持人'); phones = [];
    await proj.addInitScript(HOOK);
    await proj.goto(BASE + 'index.html'); await proj.evaluate(() => localStorage.clear()); await proj.reload();
    await proj.waitForSelector('[data-act="start"]'); await lib.opened(proj); await proj.click('[data-act="start"]');
    await until(async () => (await scr()) === 'teams'); await sleep(400);
    await host.goto(BASE + 'presenter.html'); await sleep(900);
    for (let i = 0; i < nPhones; i++) { const p = await mk(390, 844, '組' + (i + 1)); await p.goto(BASE + 'team.html'); phones.push(p); await p.waitForSelector(`[data-t="${i}"]`); await p.click(`[data-t="${i}"]`); }
    if (nPhones) await until(() => phones[nPhones - 1].evaluate(() => window.__team.offset !== null), 5000);
    else { await proj.click('[data-count="4"]'); await sleep(300); }
    await sleep(1200);
    await proj.keyboard.press('Enter'); await until(async () => (await scr()) === 'pick'); await sleep(500);
    await proj.click('[data-cat="知識題"]'); await sleep(400); await proj.click(`[data-single="${KEY}"]`);
    await until(async () => (await scr()) === 'intro', 30000); await sleep(900);
  }
  const key = async (k = 'PageDown', ms = 120) => { await proj.keyboard.press(k); await sleep(ms); };
  // 上一下按鍵有沒有把正在跑的動畫結束掉；had＝按下時真的有動畫在跑（沒有的話這項驗不到東西）
  const clean = async (label, needRunning = true) => {
    const k = await proj.evaluate(() => window.__keys[window.__keys.length - 1]);
    ok(`${label}：按下時${needRunning ? '有動畫在跑，' : ''}舊動畫全部結束、章最多 1 個`, k && (!needRunning || k.had > 0) && !k.left.length && !k.old && k.stamps <= 1 && k.rings <= 1, k);
  };
  const jump = async (n) => { await key('j', 150); await key(String(Math.floor(n / 10) || n), 50); if (n >= 10) await key(String(n % 10), 50); await key('Enter', 100); };

  console.log('\n== 沒有手機');
  await start(0);
  await key(); await until(async () => (await scr()) === 'q'); await sleep(200);
  await key(); let a = await look(proj);
  await clean('膠囊進場中按下一步');
  ok('膠囊進場中按下一步：直接出 4 個選項', a.opts === 4 && !a.stamp && !a.revealed, a);
  ok('膠囊已在題號旁（高度縮小）', await proj.evaluate(() => document.querySelector('.a-badge').getBoundingClientRect().height < 110));
  await key(); a = await look(proj);
  await clean('選項進場中按下一步');
  ok('選項進場中按下一步：馬上蓋章（不等 1 秒）', a.stamp === '開始作答！' && !a.revealed, a);
  await sleep(150); await key(); a = await look(proj);
  await clean('蓋章中按下一步');
  ok('蓋章中按下一步：章收掉、直接揭曉，不留飛行中的圈', a.revealed && !a.stamp && await proj.evaluate(() => !document.querySelector('.fly-ring')), a);
  await sleep(1500);
  ok('之後不會晚一步又蓋章', !(await look(proj)).stamp);
  await key('Digit1', 80);   // 先加分，下一步才不會停在「沒有人加分」提醒
  await key('PageDown', 60); await clean('揭曉後換題', false);
  await key(); a = await look(proj);
  await clean('換題轉場中按下一步');
  ok('換題轉場中按下一步：第 2 題 ○／✕ 直接出現', /Q?0?2/.test(a.no) && !a.offs && !a.revealed, a);
  await sleep(1300); a = await look(proj);
  ok('不按的話：1 秒後自動蓋章一次', a.stamp === '開始作答！' || +a.timer > 0, a);

  console.log('\n== 一路連按（每 40 毫秒一下）');
  await jump(6); await sleep(100);
  await proj.evaluate(() => { window.__keys = []; });
  for (let i = 0; i < 12; i++) await key('PageDown', 40);
  const ks = await proj.evaluate(() => window.__keys);
  ok('連按 12 下：每一下舊動畫都先結束、章與飛行圈沒有疊兩個', ks.length === 12 && ks.every((k) => !k.left.length && !k.old && k.stamps <= 1 && k.rings <= 1), ks.filter((k) => k.left.length || k.old || k.stamps > 1 || k.rings > 1));
  a = await look(proj);
  await sleep(2500);
  ok('停手後畫面停在最後一下的結果，沒有排隊中的動作補播', (await look(proj)).no === a.no, [a, await look(proj)]);

  console.log('\n== 上一步連按');
  await jump(6); await sleep(1200); await key('PageDown', 50); await key('PageDown', 150);
  await key('ArrowLeft', 80); await clean('蓋章中按上一步');
  a = await look(proj); ok('蓋章中按上一步：回上一題、沒有殘留的章', /5/.test(a.no) && !a.stamp, a);
  await key('ArrowLeft', 80); await key('ArrowLeft', 80);
  const bk = await proj.evaluate(() => window.__keys.slice(-2));
  ok('上一步連按 2 下：舊動畫都先結束', bk.every((k) => !k.left.length && !k.old), bk);
  await sleep(2000); ok('退回後不會自己蓋章', !(await look(proj)).stamp);

  console.log('\n== 文字搶答、素材搶答（沒手機）');
  await jump(4); await sleep(1400);
  await key(); a = await look(proj); ok('文字搶答：3、2、1 開始', a.cd === '3', a);
  await key(); a = await look(proj); ok('3、2、1 中按下一步：直接蓋章「開始搶答！」、不公布', !a.cd && a.stamp === '開始搶答！' && !a.revealed, a);
  await key(); await clean('蓋章中按下一步'); a = await look(proj); ok('再按：章收掉、公布', !a.stamp && a.revealed, a);
  await jump(5); await sleep(1400);
  await key(); a = await look(proj); ok('素材搶答：先蓋章，圖還沒出', a.stamp === '開始搶答！' && !a.pic, a);
  await key(); a = await look(proj); ok('蓋章中按下一步：章收掉、圖出現、不公布', !a.stamp && a.pic && !a.revealed, a);

  console.log('\n== 要主持人念的題（超過 8 字，蓋章由主持人控制）');
  await jump(9); await sleep(400);
  await key('PageDown', 2500); a = await look(proj);
  ok('出選項後等 2.5 秒也不自動蓋章', a.opts === 4 && !a.stamp && !a.timer, a);
  await key(); ok('主持人再按一下才蓋章', (await look(proj)).stamp === '開始作答！');

  console.log('\n== 主持人手機按鈕');
  await jump(7); await sleep(600);
  await host.click('#host [data-cmd="next"]'); await sleep(350);
  await host.click('#host .hb:has-text("馬上開始作答")'); await sleep(200);
  a = await look(proj); ok('手機按「馬上開始作答」：立刻蓋章', a.stamp === '開始作答！', a);
  await host.click('#host [data-cmd="reveal"], #host [data-cmd="next"]'); await sleep(300);
  a = await look(proj); ok('蓋章中手機按公布：章收掉、公布', a.revealed && !a.stamp, a);

  console.log('\n== 有手機（4 組）');
  await start(4);
  const st = () => phones[0].evaluate(() => window.__team.state);
  await key(); await until(async () => (await scr()) === 'q'); await sleep(1500);
  await key('PageDown', 60);
  ok('不用按：1 秒後自動蓋章、各組手機可作答', await until(async () => (await look(proj)).stamp === '開始作答！' && (await st()).phase === 'pick', 2500));
  let s = await st(); ok('章還在時作答秒數還沒起算', s.cdAt - s.endAt === 900, [s.cdAt - s.endAt]);
  await key(); await clean('蓋章中按下一步'); a = await look(proj); s = await st();
  ok('蓋章中按下一步：章收掉、倒數 8 秒馬上開始、不公布', !a.stamp && !a.revealed && +a.timer >= 7 && s.cdAt - s.endAt < 900 && s.pickEnd - s.cdAt === 8000, [a, s.cdAt - s.endAt]);
  await jump(4); await sleep(1400);
  await host.click('#host [data-cmd="buzzStart"]'); await sleep(400);
  ok('手機文字搶答：3、2、1 中', (await st()).phase === 'cd');
  await key('PageDown', 300); a = await look(proj);
  ok('3、2、1 中按下一步：直接蓋章開放搶答、不公布', (await st()).phase === 'wait' && a.stamp === '開始搶答！' && !a.revealed, [a, (await st()).phase]);

  ok('沒有主控台錯誤', !errors.length, errors.slice(0, 8));
  const fail = results.filter((r) => !r).length;
  console.log(`\n${results.length - fail}／${results.length} 通過`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
