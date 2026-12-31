// 選項最多 4 個（老大 2026-12-26）：⚙ 設 6（存過的舊設定）、題目有 5、6 個錯誤選項，投影、主持人手機、各組手機都只出 4 個；另測是非題。投影（1920×1080）＋主持人手機＋4 個各組手機（390×844），透過連線程式真的互傳。
// 前置：python3 -I server/chill_server.py --no-browser --ip 192.168.1.50 &
// 用法：BASE=http://localhost:8800/ SHOT=截圖目錄 NODE_PATH=/opt/node-tools/node_modules node tests/舞台師/手機搶答_六選項.js
// 只在測試瀏覽器裡改（不改 bank/、js/）：把一個選擇題關卡換成指定題目、打開停用的是非題、選擇題顯示 6 個選項（⚙ 可設 2～6，預設 4）。
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.env.BASE || 'http://localhost:8800/';
const SHOT = process.env.SHOT || path.join(require('os').tmpdir(), 'chill-6opt');
const ROOT = path.join(__dirname, '..', '..');
const lib = require('./選關');
const sel = lib.pick('選擇題'), HOST_KEY = sel.keys[0];
const usable = Object.values(lib.questions).filter((q) => q.status !== 'off' && typeof q.question === 'string');
const withWrong = (f) => usable.find((q) => q.type === 'choice' && f(q.wrong.length) && q.wrong.every((w) => typeof w === 'string'));
const tfq = Object.values(lib.questions).find((q) => q.type === 'truefalse' && q.status !== 'off' && typeof q.question === 'string');
// [題目, 手機應該有幾顆按鈕]
const CASES = [[withWrong((n) => n >= 5), 4], [withWrong((n) => n === 4), 4], [withWrong((n) => n === 3), 4], [tfq, 2]];
const IDS = CASES.map((c) => c[0].id);
fs.mkdirSync(SHOT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [], errors = [];
const ok = (name, cond, extra) => { results.push(!!cond); console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? '  ' + JSON.stringify(extra) : '')); };
const txt = (p, s) => p.evaluate((x) => { const e = document.querySelector(x); return e ? e.innerText.replace(/\s+/g, ' ').trim() : ''; }, s);
async function until(fn, ms = 8000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await sleep(50); } return false; }

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
  const mk = async (w, h, tag) => {
    const c = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, serviceWorkers: 'block', hasTouch: w < 500, isMobile: w < 500 });
    await c.route('**/bank/rounds.json*', (r) => { const d = JSON.parse(JSON.stringify(lib.data)); d.rounds.find((x) => x.key === HOST_KEY).ids = IDS; r.fulfill({ contentType: 'application/json', body: JSON.stringify(d) }); });
    await c.route(`**/bank/cold.js*`, (r) => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(ROOT, 'bank/cold.js'), 'utf8').replace(new RegExp(`("id": "${tfq.id}".*?)"status": "off"`), '$1"status": "on"') }));
    await c.route('**/js/core.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(ROOT, 'js/core.js'), 'utf8').replace('optionCount: 4', 'optionCount: 6').replace('approvedOnly: { on: true }', 'approvedOnly: { on: false }') }));
    const p = await c.newPage();
    p.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource.*404|ERR_ABORTED/.test(m.text() + m.location().url)) errors.push(`[${tag}] ${m.text()}`); });
    p.on('pageerror', (e) => errors.push(`[${tag}] pageerror ${e.message}`));
    return p;
  };
  const proj = await mk(1920, 1080, '投影'), host = await mk(390, 844, '主持人'), phones = [];
  const scr = () => proj.evaluate(() => document.getElementById('stage').dataset.screen);
  const st = () => phones[0].evaluate(() => window.__team.state);
  const revealed = () => proj.evaluate(() => document.getElementById('stage').classList.contains('is-revealed'));
  const scores = () => proj.evaluate(() => JSON.parse(localStorage.getItem('chillquiz.game')).teams.map((t) => t.score));
  const where = () => txt(host, '#where');
  const names = ['紅隊', '橘隊', '綠隊', '藍隊'];

  await proj.goto(BASE + 'index.html'); await proj.waitForSelector('[data-act="start"]'); await sleep(500);
  await host.goto(BASE + 'presenter.html'); await sleep(800);
  await host.click('[data-cmd="next"]'); await until(async () => (await scr()) === 'teams'); await sleep(500);
  for (let i = 0; i < 4; i++) { const p = await mk(390, 844, '組' + (i + 1)); await p.goto(BASE + 'team.html'); phones.push(p); await p.waitForSelector(`[data-t="${i}"]`); await p.click(`[data-t="${i}"]`); }
  await until(() => phones[3].evaluate(() => window.__team.offset !== null)); await sleep(1200);
  for (let i = 0; i < 4; i++) await host.fill(`.tn-in[data-ti="${i}"]`, names[i]);
  await host.evaluate(() => document.activeElement && document.activeElement.blur()); await sleep(600);
  await host.click('[data-cmd="next"]'); await until(async () => (await scr()) === 'pick'); await sleep(500);
  await host.click(`[data-group="${sel.group}"]`);
  await until(async () => (await scr()) === 'intro', 30000);
  await proj.keyboard.press('q'); await sleep(600);
  await host.click(`[data-play="round:${HOST_KEY}"]`); await until(async () => (await scr()) === 'intro');
  await host.keyboard.press('PageDown'); await until(async () => (await scr()) === 'q'); await sleep(600);

  // 量手機按鈕：顆數、字、顏色、大小、有沒有超出畫面或互相重疊
  const measure = (p) => p.evaluate(() => {
    const bs = [...document.querySelectorAll('.k')], rs = bs.map((b) => b.getBoundingClientRect());
    const hint = document.getElementById('hint').getBoundingClientRect();
    return { labels: bs.map((b) => b.textContent), colors: bs.map((b) => getComputedStyle(b).backgroundColor),
      minW: Math.round(Math.min(...rs.map((r) => r.width))), minH: Math.round(Math.min(...rs.map((r) => r.height))),
      out: rs.filter((r) => r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > Math.min(innerHeight, hint.top + 1)).length,
      overlap: rs.filter((a, i) => rs.some((b, j) => j > i && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1)).length,
      cols: new Set(rs.map((r) => Math.round(r.left))).size };
  });

  for (let n = 0; n < CASES.length; n++) {
    const [q, count] = CASES[n], tf = q.type === 'truefalse', tag = tf ? '是非題' : count + ' 個選項';
    for (let i = 0; i < 6 && !(new RegExp(`第 ${n + 1} 題`).test(await where()) && (await scr()) === 'q'); i++) { await sleep(900); await host.keyboard.press('PageDown'); await sleep(700); }
    ok(`—— 第 ${n + 1} 題（${q.id}，${tag}）`, new RegExp(`第 ${n + 1} 題`).test(await where()), await where());
    if (!(await host.$('[data-cmd="buzzStart"]')) && !(await lib.answering(host))) { await host.click('[data-cmd="next"]'); await sleep(600); }
    await sleep(400);   // 剛換題 1 秒內不接受開始（S-9）
    await lib.startAns(host);
    await until(async () => (await st()).phase === 'pick');
    ok(`${tag}：投影送給手機的選項數＝${count}`, (await st()).opts === count, (await st()).opts);
    const endAt = (await st()).endAt;
    await until(async () => (await phones[0].evaluate(() => performance.now() + window.__team.offset)) > endAt + 150);
    await until(async () => (await phones[0].$$('.k:not([disabled])')).length === count, 2000);
    const m = await measure(phones[0]);
    const want = tf ? ['○ 對', '✕ 錯'] : [...'ABCDEF'.slice(0, count)];
    ok(`${tag}：手機出現 ${count} 顆按鈕`, m.labels.join() === want.join(), m.labels);
    ok(`${tag}：每顆一個顏色`, new Set(m.colors).size === count, m.colors);
    ok(`${tag}：390×844 排得下、不重疊、夠大（寬高 ≥ 120）`, !m.out && !m.overlap && m.minW >= 120 && m.minH >= 120, m);
    ok(`${tag}：${count > 4 ? '兩欄' : '直排一欄'}`, m.cols === (count > 4 ? 2 : 1), m.cols);   // 5 顆時最後一顆橫跨兩欄
    await phones[1].setViewportSize({ width: 375, height: 667 }); await sleep(250);
    const s = await measure(phones[1]);
    ok(`${tag}：375×667 小手機也排得下、不重疊（寬高 ≥ 100）`, !s.out && !s.overlap && s.minW >= 100 && s.minH >= 100, s);
    await phones[1].setViewportSize({ width: 390, height: 844 }); await sleep(250);
    await phones[0].screenshot({ path: path.join(SHOT, `手機_${tf ? '是非題' : count + '選項'}.png`) });

    // 真的用手指點按鈕：組 1 點最後一個、組 2 點倒數第二個、組 3 點正確答案、組 4 不按
    const ans = await txt(host, '.box.gold b');
    const right = tf ? (/○/.test(ans) ? 0 : 1) : 'ABCDEF'.indexOf(ans[0]);
    ok(`${tag}：主持人手機看得到正確答案`, right >= 0 && right < count, ans);
    const picks = [count - 1, count - 2, right];
    const s0 = await scores();
    for (let i = 0; i < 3; i++) await phones[i].tap(`[data-k="${picks[i]}"]`);
    await sleep(400);
    for (let i = 0; i < 2; i++) ok(`${tag}：點 ${tf ? want[picks[i]] : 'ABCDEF'[picks[i]]} 後手機標示已選`, (await phones[i].evaluate(() => [window.__team.mine.pick, +(document.querySelector('.k.pick') || { dataset: {} }).dataset.k])).join() === `${picks[i]},${picks[i]}`);
    if (count === 6) await phones[0].screenshot({ path: path.join(SHOT, '手機_6選項_選了F.png') });
    await until(revealed, 11000); await sleep(1500);
    const chips = await proj.evaluate(() => [...document.querySelectorAll('.bz-picks')].map((e) => ({ opt: +e.dataset.opt, names: [...e.children].map((c) => c.textContent) })));
    const exp = {}; picks.forEach((k, i) => { (exp[k] = exp[k] || []).push(names[i]); });
    ok(`${tag}：投影收到的是正確的選項（選項旁列出的組）`, chips.length === Object.keys(exp).length && chips.every((c) => c.names.join() === (exp[c.opt] || []).join()), { 期待: exp, 實際: chips });
    const got = (await scores()).map((v, i) => v - s0[i]);
    ok(`${tag}：只有選對的組加分`, got.every((g, i) => (g > 0) === (picks[i] === right)), got);
    await proj.screenshot({ path: path.join(SHOT, `投影_${tf ? '是非題' : count + '選項'}_公布.png`) });
  }
  await browser.close();
  console.log(errors.length ? 'ERRORS\n' + errors.join('\n') : 'no errors');
  console.log(`${results.filter(Boolean).length}/${results.length} 通過`);
  process.exit(results.every(Boolean) && !errors.length ? 0 : 1);
})().catch((e) => { console.error('CRASH', e); console.log(errors.join('\n')); process.exit(1); });
