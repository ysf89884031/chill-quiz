// S-6（全面實測第 7、21 項）追分關最上方進度列：5 組上場時不超出畫面、不跟題目列右上的主題曲按鈕重疊、字放大。
// 投影（1920×1080）＋6 個組手機（透過連線程式），三個題組的追分關各 10 題（公布前、公布後各量一次）＋一組上場。
// 另量：題目畫面往下讓了之後，題目內容不壓到下方進度條、不跟題目列重疊。
// 前置：python3 -I server/chill_server.py --no-browser --ip 192.168.1.50 &
// 用法：NODE_PATH=/opt/node-tools/node_modules node tests/舞台師/追分進度列.js
//   BASE 換網址（或 PORT 換埠）；SHOT 截圖資料夾；LEN=5（預設）或 10（組名字數）
const CHASE_ON = () => { if (!localStorage.getItem('chillquiz.settings')) localStorage.setItem('chillquiz.settings', JSON.stringify({ global: { chase: { on: true } } })); };   // 追分 ⚙ 預設關（老大 12-27），測試先打開
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const lib = require('./選關');
const BASE = process.env.BASE || `http://localhost:${process.env.PORT || 8800}/`;
const SHOT = process.env.SHOT || path.join(require('os').tmpdir(), 'chill-s6');
const LEN = +process.env.LEN || 5;
const NAMES = LEN === 5 ? ['鏡頭前的你', '一眼認牌隊', '元氣彈小隊', '北極熊小隊', '分數收割機', '亂猜也會中'] : ['超級無敵宇宙紅色小隊', '超級無敵宇宙橘色小隊', '超級無敵宇宙綠色小隊', '超級無敵宇宙藍色小隊', '超級無敵宇宙紫色小隊', '超級無敵宇宙青色小隊'];
fs.mkdirSync(SHOT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0; const errors = [];
const ok = (n, c, x) => { c ? pass++ : fail++; if (!c || !/第 \d+ 題/.test(n)) console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined ? '  ' + JSON.stringify(x) : '')); };
async function until(fn, ms = 8000, step = 100) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await sleep(step); } return false; }

const measure = (p) => p.evaluate(() => {
  const R = (e) => e.getBoundingClientRect(), hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
  const seen = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && R(e).width > 4;
  const bar = document.getElementById('chasebar');
  const items = [...bar.querySelectorAll('.cb-chip, .cb-goal')], rs = items.map(R);
  const head = [...document.querySelectorAll('.q-head > *, .exit-btn')].filter((e) => !e.classList.contains('grow') && seen(e));
  const px = (s) => { const e = bar.querySelector(s); return e ? parseFloat(getComputedStyle(e).fontSize) : null; };
  const headBottom = Math.max(...[...document.querySelectorAll('.q-head > *')].filter((e) => !e.classList.contains('grow') && seen(e)).map((e) => R(e).bottom));
  const prog = document.querySelector('.q-progress');
  const content = [...document.querySelectorAll('#qbody .q-text, #qbody .opt, #qbody .flip, #qbody figure, #qbody img, #qbody video, #qbody .e-frame, #qbody .h-frame, #qbody .f-frame, #qbody .q-note, #qbody .g-disc, #qbody .series-eq')]
    .filter((e) => seen(e) && !e.parentElement.closest('.e-frame, .h-frame, .f-frame, .opt, .pt-fig'));
  return {
    chips: bar.querySelectorAll('.cb-chip').length, names: [...bar.querySelectorAll('.cb-chip b')].map((e) => e.textContent),
    out: rs.filter((r) => r.left < 0 || r.right > 1920 || r.top < 0 || r.bottom > 1080).length,
    overlap: rs.filter((a, i) => rs.some((b, j) => j > i && hit(a, b))).length,
    cut: [...bar.querySelectorAll('b, .cb-line')].filter((e) => e.scrollWidth > e.clientWidth + 1).length,
    onHead: head.filter((h) => rs.some((r) => hit(r, R(h)))).map((h) => h.className),
    underProg: prog ? content.filter((e) => R(e).bottom > R(prog).top + 1).map((e) => e.className || e.tagName) : [],
    underHead: content.filter((e) => R(e).top < headBottom - 2 && R(e).left < 1000).map((e) => e.className || e.tagName),
    font: { 組名: px('.cb-chip b'), 答對題: px('small'), 題數: px('em'), 分數: px('strong') },
    text: bar.innerText.replace(/\s+/g, ' '),
  };
});

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
  const mk = async (w, h, tag) => {
    const c = await browser.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block' }); await c.addInitScript(CHASE_ON);
    const p = await c.newPage();
    p.on('pageerror', (e) => errors.push(`[${tag}] pageerror ${e.message}`));
    return p;
  };
  const proj = await mk(1920, 1080, '投影'), phones = [];
  const scr = () => proj.evaluate(() => document.getElementById('stage').dataset.screen);
  const qno = () => proj.evaluate(() => (document.querySelector('.q-no') || {}).textContent || '');
  const press = async (k, ms = 550) => { await proj.keyboard.press(k); await sleep(ms); };
  const revealed = () => proj.evaluate(() => document.getElementById('stage').classList.contains('is-revealed'));
  const cases = [[0, [40, 5, 6, 7, 8, 9], 5], [1, [40, 5, 6, 7, 8, 9], 5], [2, [40, 5, 6, 7, 8, 9], 5], [0, [40, 38, 38, 38, 38, 9], 1]];
  for (let c = 0; c < cases.length; c++) {
    const [gi, sc, up] = cases[c], tg = lib.chaseAt(gi), tag = `題組 ${gi + 1}「${tg.title}」${up} 組上場`;
    // 每種情況開一場新比賽（組手機會自己重新連上）：分組 → 進題組第 1 關片頭 → 回選單 → 改分數 → 重新整理續玩 → 開追分關
    await proj.goto(BASE + 'index.html'); await proj.evaluate(() => localStorage.clear()); await proj.reload(); await proj.waitForSelector('[data-act="start"]'); await lib.opened(proj);
    await proj.click('[data-act="start"]'); await until(async () => (await scr()) === 'teams'); await sleep(500);
    if (!phones.length) for (let i = 0; i < 6; i++) { const p = await mk(390, 844, '組' + (i + 1)); await p.goto(BASE + 'team.html'); phones.push(p); await p.waitForSelector(`[data-t="${i}"]`); await p.click(`[data-t="${i}"]`); await sleep(500); }
    await until(async () => (await proj.$$('.team-input')).length === 6, 12000); await sleep(1500);
    for (let i = 0; i < 6; i++) await proj.fill(`#team-${i}`, NAMES[i]);
    await proj.evaluate(() => document.activeElement && document.activeElement.blur());
    await press('Enter'); await until(async () => (await scr()) === 'pick');
    await proj.click(`[data-group="${gi}"]`); await until(async () => (await scr()) === 'intro', 20000); await press('q'); await until(async () => (await scr()) === 'menu');
    await proj.evaluate((s) => { const g = JSON.parse(localStorage.getItem('chillquiz.game')); g.teams.forEach((t, i) => { t.score = s[i]; }); localStorage.setItem('chillquiz.game', JSON.stringify(g)); }, sc);
    await proj.reload(); await proj.waitForSelector('[data-act="resume"]'); await lib.opened(proj); await proj.click('[data-act="resume"]'); await sleep(2500);
    await proj.$eval(`[data-play="round:${tg.key}"]`, (b) => { b.disabled = false; b.click(); }); await sleep(1000);
    for (let i = 0; i < 8 && (await scr()) !== 'q'; i++) await press('Enter', 900);
    if ((await scr()) !== 'q') { ok(tag + '：進到追分題目', false, await scr()); continue; }
    const bad = []; let font = null, last = null, count = 0;
    const check = (g, where) => {
      count++; font = g.font; last = g;
      const good = g.chips === up && /目標 \d/.test(g.text) && !g.out && !g.overlap && !g.cut && !g.onHead.length && !g.underProg.length && !g.underHead.length;
      ok(`${tag} ${where}`, good);
      if (!good) bad.push({ where, chips: g.chips, out: g.out, overlap: g.overlap, cut: g.cut, onHead: g.onHead, underProg: g.underProg, underHead: g.underHead });
    };
    const n = await proj.evaluate(() => document.querySelectorAll('.q-progress i').length);
    for (let qi = 0; qi < n; qi++) {
      await sleep(900);
      check(await measure(proj), `第 ${qi + 1} 題公布前`);
      for (let i = 0; i < 24 && !(await revealed()); i++) await press('Enter');   // 選擇題有手機時：第一下開始倒數，等自動公布
      await press(up > 1 ? '2' : '6', 1400);
      check(await measure(proj), `第 ${qi + 1} 題公布後`);
      if (qi === 4) { await proj.screenshot({ path: path.join(SHOT, `${c + 1}-${up}組上場-公布後.png`) }); await press('h'); check(await measure(proj), `第 ${qi + 1} 題按 H 顯示選單鈕`); await press('h'); }
      if (qi === 0) await proj.screenshot({ path: path.join(SHOT, `${c + 1}-${up}組上場-第1題.png`) });
      if (qi < n - 1) { const a = await qno(); await proj.keyboard.press('Enter'); await until(async () => (await qno()) !== a || (await scr()) !== 'q', 5000); await sleep(600); if ((await scr()) !== 'q') await press('Enter', 900); }
    }
    ok(`${tag}：${count} 次量測，進度列完整在畫面內、不互疊、不截字、不壓題目列，題目內容不壓進度條`, !bad.length && count >= n * 2, bad.slice(0, 4));
    console.log('     字級 px', JSON.stringify(font), '｜', last && last.text);
  }
  await browser.close();
  ok('頁面沒有程式錯誤', !errors.length, errors.slice(0, 8));
  console.log(`\n通過 ${pass}，失敗 ${fail}；截圖 ${SHOT}`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
