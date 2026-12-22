// 原圖與解答分開按（老大 2026-12-22）：放大縮小、馬賽克各一題，出圖 → 第一畫面 → 原圖（沒有答案）→ 解答；
// 投影（1920×1080）＋主持人手機（390×844）＋一台各組手機，含倒數與手機搶答（回答中翻步驟、沒人搶取消後往下一步）。
// 前置：python3 -I server/chill_server.py --no-browser --ip 192.168.1.50 &   （埠 8800）
// 用法：NODE_PATH=/opt/node-tools/node_modules node tests/舞台師/原圖解答分開.js　（截圖目錄 SHOT 可改）
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.env.BASE || 'http://localhost:8800/';
const SHOT = process.env.SHOT || path.join(require('os').tmpdir(), 'chill-origstep');
fs.mkdirSync(SHOT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (n, c, x) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined ? '  ' + JSON.stringify(x) : '')); };
const errors = [];
const watch = (p, tag) => p.on('pageerror', (e) => errors.push(`[${tag}] ${e.message}`));
const state = (p) => p.evaluate(() => {
  const fig = document.querySelector('#qbody .fig'), cam = fig.querySelector('.fig-cam'), mos = fig.querySelector('.fig-mos'), img = fig.querySelector('.fig-img');
  const ans = document.querySelector('#qbody .e-banner, #qbody .pt-ans');
  return { s: +new DOMMatrix(getComputedStyle(cam).transform).a.toFixed(3), mos: !!mos && !mos.hidden, img: getComputedStyle(img).visibility === 'visible',
    ans: +getComputedStyle(ans).opacity, revealed: document.getElementById('stage').classList.contains('is-revealed'),
    timer: +((document.getElementById('tr-num') || {}).textContent || 0), step: JSON.parse(localStorage.getItem('chillquiz.game')).step };
});
const hostBtns = (h) => h.$$eval('#host .host-in > button, #host > button, #host button', (b) => b.map((x) => x.innerText.split('\n')[0].trim()).filter((t) => /下一步|公布答案|開始倒數|下一題|結算/.test(t)));

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
  const mk = (w, h) => browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, serviceWorkers: 'block' });
  const proj = await (await mk(1920, 1080)).newPage(); watch(proj, '投影');
  const host = await (await mk(390, 844)).newPage(); watch(host, '主持人');
  await proj.goto(BASE + 'index.html'); await proj.waitForSelector('[data-act="start"]'); await sleep(800);
  const ids = await proj.evaluate(async () => {
    await window.QUIZ.loadRounds();
    const all = Object.values(window.QUIZ.bank).flat().filter((q) => q.type === 'open' && q.element && q.status !== 'off' && !q.layout);
    const f = (e) => all.find((q) => (q.effects || []).join() === e).id;
    return { zoom: f('zoom'), mosaic: f('mosaic') };
  });
  console.log('測試題', JSON.stringify(ids));
  const load = async (id, eff) => {
    await proj.evaluate(([id, eff]) => localStorage.setItem('chillquiz.game', JSON.stringify({ screen: 'q', qi: 0, step: 0,
      teams: [{ name: '紅隊', color: '#E53950', score: 0 }, { name: '藍隊', color: '#2F8FFF', score: 0 }],
      set: { ids: [id, id], theme: 'pic', label: '測試', opts: { [id]: { effect: eff } } } })), [id, eff]);
    await proj.reload(); await proj.waitForSelector('[data-act="resume"]'); await sleep(600);
    await proj.click('[data-act="resume"]'); await sleep(2500);
  };
  await host.goto(BASE + 'presenter.html'); await sleep(800);
  const names = ['起點', '第一畫面', '原圖', '解答'];

  for (const [eff, label] of [['zoom', '放大縮小'], ['mosaic', '馬賽克']]) {
    await load(ids[eff], eff);
    const got = [], btns = [];
    for (let n = 0; n < 4; n++) {
      if (n) { if (n === 2) await host.click('#host [data-cmd="next"]'); else await proj.keyboard.press('PageDown'); await sleep(2200); }
      got.push(await state(proj)); btns.push(await hostBtns(host));
      await proj.screenshot({ path: path.join(SHOT, `${label}_${n}_${names[n]}.png`) });
      await host.screenshot({ path: path.join(SHOT, `主持人_${label}_${n}_${names[n]}.png`) });
    }
    console.log(label, JSON.stringify(got)); console.log(label, '手機按鈕', JSON.stringify(btns));
    ok(`${label}：每按一下前進一步（0→3）`, got.map((g) => g.step).join() === '0,1,2,3', got.map((g) => g.step));
    if (eff === 'zoom') ok('放大縮小：起點放最大 → 拉遠一半 → 全圖 → 全圖', got[0].s > got[1].s && got[1].s > 1 && got[2].s === 1 && got[3].s === 1 && Math.abs(got[1].s - (got[0].s + 1) / 2) < 0.01, got.map((g) => g.s));
    else ok('馬賽克：起點、中間有馬賽克 → 原圖、解答沒有', got.map((g) => +g.mos).join('') === '1100', got.map((g) => g.mos));
    ok(`${label}：原圖那一步圖片完整清楚、沒有答案、未公布`, got[2].s === 1 && !got[2].mos && got[2].img && got[2].ans === 0 && !got[2].revealed, got[2]);
    ok(`${label}：前三步都沒有答案，最後一步才出現`, got.slice(0, 3).every((g) => g.ans === 0 && !g.revealed) && got[3].ans === 1 && got[3].revealed);
    ok(`${label}：原圖那一步倒數照走，公布才停`, got[2].timer < got[1].timer && got[2].timer > 0, got.map((g) => g.timer));
    const t1 = (await state(proj)).timer; await sleep(1500); ok(`${label}：公布後倒數不再走`, (await state(proj)).timer === t1);
    ok(`${label}：手機按鈕依序 看更清楚／看原圖／公布答案`, btns[0].includes(eff === 'zoom' ? '下一步：拉遠一點' : '下一步：清楚一點') && /下一步：看原圖/.test(btns[1]) && /下一步：公布答案/.test(btns[2]), btns);
    await proj.keyboard.press('ArrowRight'); await sleep(1500); await proj.keyboard.press('ArrowLeft'); await sleep(2000);
    ok(`${label}：下一題再按上一步回來＝已公布`, (await state(proj)).revealed);
  }

  /* ---- 手機搶答 ---- */
  const team = await (await mk(390, 844)).newPage(); watch(team, '組1');
  await load(ids.zoom, 'zoom');
  await team.goto(BASE + 'team.html'); await team.waitForSelector('[data-t="0"]'); await team.click('[data-t="0"]'); await sleep(2500);
  const phase = () => team.evaluate(() => window.__team.state.phase);
  await load(ids.zoom, 'zoom'); await sleep(2500);
  await proj.keyboard.press('PageDown'); await sleep(600);
  ok('搶答：起點按下一步＝開始倒數，畫面不前進', (await phase()) === 'cd' && (await state(proj)).step === 0, await phase());
  await sleep(4000);
  await proj.keyboard.press('PageDown'); await sleep(2200);
  let st = await state(proj), b = await hostBtns(host);
  ok('沒人搶：下一步取消搶答並到第一畫面，手機有「看原圖」與「開始倒數」', st.step === 1 && b.includes('下一步：看原圖') && b.includes('開始倒數'), { step: st.step, b });
  await host.screenshot({ path: path.join(SHOT, '主持人_搶答_取消後_第一畫面.png') });
  await host.click('#host [data-cmd="next"]'); await sleep(2200);
  st = await state(proj); b = await hostBtns(host);
  ok('按手機「看原圖」→ 原圖、未公布，手機「公布答案」', st.step === 2 && !st.revealed && st.ans === 0 && b.includes('下一步：公布答案'), { st, b });
  await host.screenshot({ path: path.join(SHOT, '主持人_搶答_取消後_原圖.png') });
  await host.click('[data-cmd="buzzStart"]'); await sleep(400);
  ok('原圖那一步仍可開始倒數', (await phase()) === 'cd');
  await sleep(3100); await team.evaluate(() => window.__team.pressAt(window.__team.state.endAt + 100)); await sleep(3200);
  ok('搶答進到回答中', (await phase()) === 'ans', await phase());
  await load(ids.mosaic, 'mosaic'); await sleep(2500);
  await proj.keyboard.press('PageDown'); await sleep(3300); await team.evaluate(() => window.__team.pressAt(window.__team.state.endAt + 100)); await sleep(3200);
  const steps = [];
  for (let i = 0; i < 3; i++) { await proj.keyboard.press('PageDown'); await sleep(900); st = await state(proj); steps.push([st.step, st.revealed]); }
  ok('回答中翻頁器可翻到原圖，不能翻到公布', JSON.stringify(steps) === '[[1,false],[2,false],[2,false]]' && (await phase()) === 'ans', steps);
  await host.click('[data-arg="ok"]'); await sleep(2800);
  st = await state(proj);
  ok('答對 → 公布（馬賽克清除、答案出現）', st.revealed && !st.mos && st.ans === 1 && st.step === 3, st);

  await browser.close();
  ok('頁面沒有程式錯誤', !errors.length, errors.slice(0, 5));
  console.log(`\n通過 ${pass}，失敗 ${fail}`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('CRASH', e); process.exit(1); });
