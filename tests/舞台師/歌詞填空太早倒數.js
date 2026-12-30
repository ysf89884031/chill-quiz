// S-1（全面實測第 5 項）歌詞填空太早按「開始倒數」：有手機時，歌還沒唱到停點就按，要立刻停歌、顯示歌詞空格，再照常 3、2、1。
// 投影（1920×1080）＋主持人手機＋2 個組手機，透過連線程式真的互傳。
// 時機：播放後 0 秒、0.5 秒、停點前 1 秒、正常（停下後才按）；按法輪流：手機「開始倒數」、翻頁器（主持人頁 PageDown）、投影鍵盤 →。
// 前置：python3 -I server/chill_server.py --no-browser --ip 192.168.1.50 &
// 用法：NODE_PATH=/opt/node-tools/node_modules node tests/舞台師/歌詞填空太早倒數.js
//   BASE 換網址（或 PORT 換埠）；SHOT 截圖資料夾；OFFSET 時機起始位移（0～3，跑 0 與 2 兩次可讓每題換一種時機）；LIMIT 每關最多幾題
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const { data, questions, round, opened } = require('./選關');
const BASE = process.env.BASE || `http://localhost:${process.env.PORT || 8800}/`;
const SHOT = process.env.SHOT || path.join(require('os').tmpdir(), 'chill-s1');
const OFFSET = +process.env.OFFSET || 0, LIMIT = +process.env.LIMIT || 10;
fs.mkdirSync(SHOT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0; const errors = [];
const ok = (n, c, x) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined ? '  ' + JSON.stringify(x) : '')); };
async function until(fn, ms = 6000, step = 50) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await sleep(step); } return false; }
// 題組關卡裡歌詞填空（有停點）題最多的 2 關（2026-12-26 起音樂關各玩法混在同一關）：測試瀏覽器裡把這 2 關只留歌詞填空題（不改 bank/）
const lyr = (r) => r.ids.filter((id) => questions[id] && questions[id].pause != null && questions[id].status !== 'off');
const targets = [];
data.groups.forEach((g, i) => g.rounds.forEach((k) => {
  const r = round(k);
  if (r && !r.series && !targets.some((t) => t.key === k) && lyr(r).length) targets.push({ group: i, key: k, name: r.name, ids: lyr(r) });
}));
targets.sort((a, b) => b.ids.length - a.ids.length);
const TIMINGS = ['播放後0秒', '播放後0.5秒', '停點前1秒', '正常停下後'];
const WAYS = ['手機按鈕', '翻頁器', '投影→'];
// 記下頁面上所有聲音（new Audio 不在畫面裡）
const HOOK = () => { window.__au = []; const A = window.Audio; window.Audio = function (src) { const a = new A(src); window.__au.push(a); return a; }; window.Audio.prototype = A.prototype; };

(async () => {
  if (targets.length < 2) throw new Error('找不到 2 個歌詞填空關');
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
  const mk = async (w, h, tag) => {
    const c = await browser.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block' });
    await c.addInitScript(HOOK);
    await c.route('**/bank/rounds.json*', (r) => { const d = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'bank/rounds.json'), 'utf8')); for (const t of targets.slice(0, 2)) d.rounds.find((x) => x.key === t.key).ids = t.ids; r.fulfill({ contentType: 'application/json', body: JSON.stringify(d) }); });
    const p = await c.newPage();
    p.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource.*404|ERR_ABORTED/.test(m.text() + m.location().url)) errors.push(`[${tag}] ${m.text()}`); });
    p.on('pageerror', (e) => errors.push(`[${tag}] pageerror ${e.message}`));
    return p;
  };
  let n = 0;
  for (const tg of targets.slice(0, 2)) {
    console.log(`\n== ${tg.name}（${tg.key}）`);
    const proj = await mk(1920, 1080, '投影'), host = await mk(390, 844, '主持人'), phones = [];
    const scr = () => proj.evaluate(() => document.getElementById('stage').dataset.screen);
    const phase = () => phones[0].evaluate(() => window.__team.state.phase);
    const st = () => proj.evaluate(() => {
      const b = document.getElementById('qbody'), ly = b.querySelector('.j-lyrics'), r = ly && ly.getBoundingClientRect();
      const s = b.querySelector('.g-status');
      return {
        blank: !!(ly && +getComputedStyle(ly).opacity > 0.99 && r.width && r.top >= 0 && r.bottom <= innerHeight && ly.querySelector('.j-blank')),
        playing: (window.__au || []).filter((a) => !a.paused && !a.ended).length,   // 聲音是先載好的 blob 網址，不能用檔名挑
        has: !!b._audio,
        t: b._audio ? +b._audio.currentTime.toFixed(2) : null, status: s ? s.textContent : '', filled: b.classList.contains('j-filled'),
      };
    });
    await proj.goto(BASE + 'index.html'); await proj.evaluate(() => localStorage.clear()); await proj.reload(); await proj.waitForSelector('[data-act="start"]'); await opened(proj); await sleep(300);
    await host.goto(BASE + 'presenter.html'); await sleep(800);
    await host.click('[data-cmd="next"]'); await until(async () => (await scr()) === 'teams'); await sleep(500);
    for (let i = 0; i < 2; i++) { const p = await mk(390, 844, '組' + (i + 1)); await p.goto(BASE + 'team.html'); phones.push(p); await p.waitForSelector(`[data-t="${i}"]`); await p.click(`[data-t="${i}"]`); }
    await until(() => phones[1].evaluate(() => window.__team.offset !== null), 4000); await sleep(1500);
    await host.click('[data-cmd="next"]'); await until(async () => (await scr()) === 'pick'); await sleep(500);
    await host.click(`[data-pv="group"][data-id="${tg.group}"]`); await host.click(`[data-gfrom="${tg.key}"]`);
    await until(async () => (await scr()) === 'intro', 20000); await sleep(500);
    await host.keyboard.press('PageDown'); await until(async () => (await scr()) === 'q'); await sleep(800);

    for (let qi = 0; qi < Math.min(LIMIT, tg.ids.length); qi++, n++) {
      const id = tg.ids[qi], q = questions[id], timing = TIMINGS[(qi + OFFSET) % 4], way = WAYS[n % 3];
      const tag = `${id} 第 ${qi + 1} 題｜${timing}｜${way}`;
      const where = () => host.evaluate(() => (document.querySelector('#where') || {}).innerText || '');
      if (!new RegExp(`第 ${qi + 1} 題`).test(await where())) { ok(tag + '：到題目', false, await where()); break; }
      await sleep(400);   // 剛換題 1 秒內不接受開始（S-9）
      await host.click('#host [data-cmd="next"]');   // ▶ 播放音樂
      const b = q.question, len = +q.pause - (+b.start || 0);
      if (timing === '播放後0.5秒') await sleep(500);
      else if (timing === '停點前1秒') await until(async () => { const s = await st(); return s.t != null && s.t >= +q.pause - 1.05; }, (len + 5) * 1000);
      else if (timing === '正常停下後') await until(async () => /已停在空格前/.test((await st()).status), (len + 6) * 1000);
      else await host.waitForSelector('[data-cmd="buzzStart"]', { timeout: 5000 });   // 0 秒：手機一出現「開始倒數」就按
      const auto = timing === '正常停下後';   // 老大 2026-12-30「音樂填空題，素材播完後就開始倒數」：唱到停點自動開始，不用按
      if (!auto) await host.waitForSelector('[data-cmd="buzzStart"]', { timeout: 5000 });
      const before = await st();
      if (auto) { /* 不按任何鍵 */ }
      else if (way === '手機按鈕') await host.click('[data-cmd="buzzStart"]');
      else if (way === '翻頁器') await host.keyboard.press('PageDown');
      else await proj.keyboard.press('ArrowRight');
      const counting = await until(async () => (await phase()) === 'cd', 2000, 30);
      if (auto) ok(`${tag}：唱到停點沒按也自動開始倒數`, counting, await phase());
      await sleep(600);
      const cd = await st();
      await until(async () => (await phase()) !== 'cd', 5000, 30);
      const open = await st(), ph = await phase();
      await sleep(400);
      const later = await st();
      const good = counting && ph === 'wait' && open.has && open.blank && !open.playing && !later.playing && !cd.playing && !open.filled && later.t === cd.t;
      ok(`${tag}：倒數中與搶答開始時歌已停、空格可見`, good, { len: +len.toFixed(1), before: [before.t, before.playing], cd: [cd.t, cd.playing, cd.blank], open: [open.t, open.playing, open.blank], ph });
      if (timing === '正常停下後') ok(`${tag}：正常流程停點不變`, Math.abs(open.t - +q.pause) < 0.6 && /已停在空格前/.test(open.status), { t: open.t, pause: q.pause });
      if (qi < 4) { await sleep(500); await proj.screenshot({ path: path.join(SHOT, `${tg.key}-${qi + 1}-${timing}-搶答開始.png`) }); }
      // 沒人按：下一步＝公布，再下一步＝下一題
      await host.keyboard.press('PageDown'); await until(async () => (await st()).filled, 3000);
      const rv = await st();
      ok(`${tag}：公布後空格填入、不播音樂`, rv.filled && !rv.playing, rv.status);
      if (qi + 1 < Math.min(LIMIT, tg.ids.length)) for (let i = 0; i < 4 && !new RegExp(`第 ${qi + 2} 題`).test(await where()); i++) { await sleep(900); await host.keyboard.press('PageDown'); await sleep(900); }
    }
    for (const p of [proj, host, ...phones]) await p.context().close();
  }
  // 聲音還沒載好就被停掉：載好後不能自己開播
  const p = await mk(1280, 720, '慢載入');
  await p.context().route('**/*.mp3', async (r) => { await sleep(1500); await r.continue(); });
  await p.goto(BASE + 'index.html'); await p.waitForSelector('[data-act="start"]');
  const src = questions[targets[0].ids[0]].question.audio;
  const slow = await p.evaluate(async (src) => {
    const a = new Audio(window.QUIZ.url(src) + '?slow'); window.QUIZ.playSeg(a, 1, 5);
    const early = a.readyState; window.QUIZ.segOff(a); a.pause();
    await new Promise((r) => setTimeout(r, 3500));
    return { early, ready: a.readyState, paused: a.paused };
  }, src);
  ok('聲音還沒載好就停：載好後不開播', slow.early === 0 && slow.ready >= 1 && slow.paused, slow);
  await browser.close();
  ok('頁面沒有程式錯誤', !errors.length, errors.slice(0, 8));
  console.log(`\n通過 ${pass}，失敗 ${fail}；截圖 ${SHOT}`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
