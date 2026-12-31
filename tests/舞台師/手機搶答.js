// F-12 手機搶答實測：同時開 投影（1920×1080）＋主持人手機＋4 個各組手機（390×844），透過連線程式（server/chill_server.py）真的互傳。
// 前置：python3 -I server/chill_server.py --no-browser --ip 192.168.1.50 &   （埠 8800；本機連線不需要密碼）
// 用法：NODE_PATH=/opt/node-tools/node_modules node tests/舞台師/手機搶答.js
// 截圖（deviceScaleFactor 1）存 SHOT（預設 /tmp/claude-0/s/515022688786/scratchpad/f12shots/，可用環境變數 SHOT 改）
// 流程：開始 → 分組 → 選題組（開始遊戲）→ 按 q 回關卡選單 → 點關卡；搶答關用文字問答（看圖題是開放搶答，另測於 手機搶答_第二版.js）
// 測：搶答題（排序、太早按、0.03 秒同時、分數低先答、答錯換下一名、答對加分、全錯沒人得分、之後才按加進左側、沒人搶）
//     選擇題（改選、5 秒到鎖住、自動公布加分、鎖住後的選擇不算）、真實按下的對時誤差、翻頁器鍵、沒有手機時原本流程
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
// 題組與兩種關卡照 rounds.json 現在的內容挑（搶答關＝純文字問答、選擇題關），不寫死關卡 key
const sel = require('./選關').pick('文字問答', '選擇題');
const BASE = process.env.BASE || 'http://localhost:8800/';
const SHOT = process.env.SHOT || '/tmp/claude-0/s/515022688786/scratchpad/f12shots';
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
const saved = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('chillquiz.game') || 'null'));
const scores = async (p) => (await saved(p)).teams.map((t) => t.score);
const cls = (p) => p.evaluate(() => document.getElementById('stage').className);
const txt = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); return e ? e.innerText.replace(/\s+/g, ' ').trim() : ''; }, sel);
const revealed = (p) => p.evaluate(() => document.getElementById('stage').classList.contains('is-revealed'));
async function until(fn, ms = 6000, step = 60) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await sleep(step); } return false; }

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
  // 搶答關會用到第 5 題，題組裡已沒有前 5 題都是純文字問答的關卡：在測試瀏覽器裡把這關換成 10 題純文字問答（不改 bank/）
  const mk = async (w, h) => { const c = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, serviceWorkers: 'block' }); await sel.pin(c); return c; };
  const cp = await mk(1920, 1080), ch = await mk(390, 844);
  const proj = await cp.newPage(); watch(proj, '投影');
  const host = await ch.newPage(); watch(host, '主持人');
  const phones = [];
  const names = ['紅隊', '橘隊', '綠隊', '藍隊'];

  /* ---------- 準備：進到第 1 關 ---------- */
  await proj.goto(BASE + 'index.html'); await proj.waitForSelector('[data-act="start"]'); await require('./選關').opened(proj);
  await sleep(500);
  await host.goto(BASE + 'presenter.html'); await sleep(800);
  ok('主持人手機：開始頁有「進入遊戲」', /進入遊戲/.test(await txt(host, '#host')));
  await shot(host, '主持人01_開始頁');
  await host.click('[data-cmd="next"]'); await until(async () => (await scr(proj)) === 'teams');
  ok('主持人按「進入遊戲」→ 投影到分組畫面', (await scr(proj)) === 'teams');
  await sleep(500);
  ok('投影分組畫面有 QR code', await proj.evaluate(() => !!document.querySelector('#join-box .qr svg')));
  await shot(proj, '投影01_分組畫面QR');
  const noOverlap = () => proj.evaluate(() => { const a = document.querySelector('#join-box').getBoundingClientRect(), b = document.querySelector('#pl-badge'); if (!b || !b.offsetParent) return true; const r = b.getBoundingClientRect(); return r.right <= a.left || r.left >= a.right || r.bottom <= a.top || r.top >= a.bottom; });
  ok('分組畫面：預載標籤不蓋到 QR 區（連線前）', await noOverlap());
  await shot(host, '主持人05_分組與連線_未連線');
  for (let i = 0; i < 4; i++) { const c = await mk(390, 844); const p = await c.newPage(); watch(p, '組' + (i + 1)); await p.goto(BASE + 'team.html'); phones.push(p); }
  await sleep(600);
  await shot(phones[0], '組手機00_選組別');
  for (let i = 0; i < 4; i++) { await phones[i].waitForSelector('[data-t="' + i + '"]'); await phones[i].click('[data-t="' + i + '"]'); }
  await until(() => phones[0].evaluate(() => window.__team.offset !== null), 4000);
  await sleep(1200);
  const offs = await Promise.all(phones.map((p) => p.evaluate(() => window.__team.offset)));
  ok('4 台手機都完成對時', offs.every((o) => o !== null), offs.map((o) => Math.round(o)));
  await shot(host, '主持人05b_分組與連線_已連線');
  ok('主持人頁顯示 4 組已連線', (await host.$$eval('.tn .cs.ok', (e) => e.length)) === 4);
  await shot(proj, '投影01b_分組畫面QR已連線');
  ok('分組畫面：預載標籤不蓋到 QR 區（已連線）', await noOverlap());
  await host.click('[data-cmd="showQR"]'); await sleep(300); await shot(proj, '投影01c_大QR'); await host.click('[data-cmd="showQR"]'); await sleep(200);
  for (let i = 0; i < 4; i++) await host.fill(`.tn-in[data-ti="${i}"]`, names[i]);
  await host.evaluate(() => document.activeElement && document.activeElement.blur()); await sleep(600);
  await shot(phones[0], '組手機01_等待');
  await host.click('[data-cmd="next"]'); await until(async () => (await scr(proj)) === 'pick');
  ok('分組頁「進入遊戲」→ 選題組或選關卡', (await scr(proj)) === 'pick');
  await sleep(500); await shot(host, '主持人02_選題組');
  await host.click('[data-pv="cat"][data-id="知識題"]'); await sleep(300); await shot(host, '主持人04_選關卡');
  ok('主題「選擇關卡」清單有內容', (await host.$$('[data-single]')).length > 0);
  await host.click('[data-pv="home"]'); await sleep(200);
  await host.click(`[data-group="${sel.group}"]`);
  for (let i = 0; i < 8 && (await scr(proj)) !== 'intro'; i++) { await sleep(700); }   // 預載頁會自動前進，不用按
  ok('進到關卡片頭', (await scr(proj)) === 'intro', await scr(proj));
  await proj.keyboard.press('q'); await sleep(600);
  ok('回到選單', (await scr(proj)) === 'menu');
  await shot(host, '主持人06_選關卡');

  const playRound = async (key) => { await host.click(`[data-play="round:${key}"]`); await until(async () => (await scr(proj)) === 'intro'); for (let i = 0; i < 6 && (await scr(proj)) !== 'q'; i++) { await host.keyboard.press('PageDown'); await sleep(700); } return (await scr(proj)) === 'q'; };
  const keys = await host.$$eval('[data-play]', (e) => e.map((x) => x.dataset.play));
  console.log('關卡', keys.join(' '));
  const openKey = process.env.OPEN || 'round:' + sel.keys[0], choiceKey = process.env.CHOICE || 'round:' + sel.keys[1];
  ok('選單有 ' + openKey + '／' + choiceKey, keys.includes(openKey) && keys.includes(choiceKey), keys);
  ok('進搶答關第 1 題', await playRound(openKey.replace('round:', '')));
  await shot(proj, '投影02_搶答題_題目');
  await sleep(300);
  console.log('主持人頁：', await txt(host, '#host'));
  await shot(host, '主持人07_念題_搶答');
  await shot(phones[0], '組手機02_等待_搶答題');

  const st = (i) => phones[i].evaluate(() => window.__team.state);
  const startCount = async () => { for (let i = 0; i < 4 && !(await host.$('[data-cmd="buzzStart"]')) && !(await require('./選關').answering(host)); i++) { await host.keyboard.press('PageDown'); await sleep(700); }   // 影音題要先按一下播放
    await sleep(400);   // 剛換題 1 秒內不接受開始（S-9）
    await require('./選關').startAns(host); await until(async () => ['cd', 'pick'].includes((await st(0)).phase), 3000); return (await st(0)).endAt; };   // 搶答＝cd（3、2、1）；選擇題直接 pick
  const waitTo = async (t) => { for (;;) { const n = await phones[0].evaluate(() => performance.now() + window.__team.offset); if (n >= t) return; await sleep(Math.min(40, t - n)); } };   // 等到「投影時鐘」的 t（時間戳不能是未來）
  const pressAll = async (endAt, ds) => { await waitTo(endAt + Math.max(...ds.filter((d) => d != null)) * 1000 + 15); return Promise.all(ds.map((d, i) => d == null ? null : phones[i].evaluate(([a]) => window.__team.pressAt(a), [endAt + d * 1000]))); };
  const rowsOf = () => proj.evaluate(() => [...document.querySelectorAll('.bz-row')].map((r) => ({ n: r.querySelector('.bz-name').firstChild.textContent, t: r.querySelector('.bz-t').textContent, early: r.classList.contains('early'), win: r.classList.contains('win') })));
  const hostTxt = () => txt(host, '#host');

  /* ---- 搶答 1：太早按、順序、答錯換下一名、答對加分 ---- */
  const s0 = await scores(proj);
  let endAt = await startCount();
  await sleep(300);
  ok('倒數中：中央半透明大數字、畫面不虛化', !(await cls(proj)).includes('bz-blur') && /^[1-3]$/.test(await proj.evaluate(() => (document.querySelector('#bz-cdn') || {}).textContent || '')));
  await shot(proj, '投影03_倒數3');
  // 記下倒數結束閃現的字與有沒有響哨聲
  await proj.evaluate(() => { window.__go = []; window.__snd = []; const play = window.QUIZ.sound.play; window.QUIZ.sound.play = (n, a) => { window.__snd.push(n); play(n, a); }; new MutationObserver(() => { const e = document.querySelector('.stamp b'); if (e && window.__go.at(-1) !== e.textContent) window.__go.push(e.textContent); }).observe(document.getElementById('stage'), { childList: true, subtree: true }); });
  await shot(phones[0], '組手機03_倒數中可按');
  await shot(host, '主持人08_倒數中');
  await pressAll(endAt, [0.12, 0.35, -0.08, 0.61]);
  ok('所有組按完 → 名次畫面（不必等 1 秒）', await until(async () => (await cls(proj)).includes('bz-blur') && (await proj.$$('.bz-row')).length === 4, 5000));
  await sleep(1300);
  ok('倒數結束：蓋章「開始搶答！」並響哨聲、之後消失', await proj.evaluate(() => window.__go.join() === '開始搶答！' && window.__snd.includes('whistle') && !window.__snd.includes('timeUp') && !document.querySelector('.stamp')), await proj.evaluate(() => [window.__go, window.__snd]));
  const rows = await rowsOf();
  ok('名次畫面照按下時間：太早(−0.08)、+0.12、+0.35、+0.61', rows.map((r) => r.t).join() === '−0.08 秒,＋0.12 秒,＋0.35 秒,＋0.61 秒', rows);
  ok('太早按的變淡、第一個回答的是 +0.12', rows[0].early && rows[1].win && !rows[2].win);
  ok('名次畫面有「倒數結束」行', (await proj.$$('.bz-zero')).length === 1);
  await shot(proj, '投影04_搶答順序');
  await shot(phones[0], '組手機04_已送出');
  await shot(phones[2], '組手機04b_太早按');
  ok('2 秒後縮到左側、模糊退掉', await until(async () => (await cls(proj)).includes('bz-answering') && !(await cls(proj)).includes('bz-blur'), 3500));
  const measure = () => proj.evaluate(() => ({ qc: getComputedStyle(document.querySelector('.q-text, .e-q, h2') || document.body).color, bg: getComputedStyle(document.querySelector('#stage')).backgroundImage !== 'none' || getComputedStyle(document.querySelector('.bg-glow')).opacity !== '0', mode: parseFloat(getComputedStyle(document.querySelector('.ctl-mode') || document.body).fontSize), stageCls: document.getElementById('stage').className }));
  const m0 = await measure(); await sleep(1500); const m1 = await measure(); await sleep(1500); const m2 = await measure();
  console.log('回答中量測 0／1.5／3 秒', JSON.stringify([m0, m1, m2]));
  ok('回答中 0／1.5／3 秒：題目不是深色、背景在、.ctl-mode 不是 34px、stage 沒有 bz-side', [m0, m1, m2].every((m) => m.qc !== 'rgb(18, 14, 36)' && m.bg && m.mode !== 34 && !/\bbz-side\b/.test(m.stageCls)));
  await shot(proj, '投影05_回答中左側名次');
  ok('第 1 名組手機顯示「輪到你們回答」', /輪到你們/.test(await txt(phones[0], '#body')));
  await shot(host, '主持人09_判對錯');
  ok('左側名次放大紅隊、沒有下方橫條、右上角倒數', /紅隊/.test(await txt(proj, '.bz-side > .now')) && !(await proj.$('.bz-ansbar')) && /^[1-5]$/.test(await txt(proj, '#tr-num')), [await txt(proj, '.bz-side > .now'), await txt(proj, '#tr-num')]);
  await host.click('[data-arg="no"]'); await sleep(400);
  ok('答錯 → 換橘隊', /橘隊/.test(await txt(proj, '.bz-side > .now')));
  await host.click('[data-arg="no"]'); await sleep(400);
  ok('再答錯 → 換藍隊（太早按的排最後）', /藍隊/.test(await txt(proj, '.bz-side > .now')) && !(await revealed(proj)));
  await host.click('[data-arg="no"]'); await sleep(400);
  ok('太早按的綠隊最後才輪到', /綠隊/.test(await txt(proj, '.bz-side > .now')));
  await host.click('[data-arg="ok"]'); await sleep(700);
  const s1 = await scores(proj);
  ok('答對 → 綠隊 +1、答案公布、搶答結束；蓋章後 0.5 秒內按又答錯的紅、橘各扣 1 分（0.61 秒的藍、太早按的不扣）', s1[2] === s0[2] + 1 && s1[0] === s0[0] - 1 && s1[1] === s0[1] - 1 && s1[3] === s0[3] && (await revealed(proj)) && !(await cls(proj)).includes('bz-answering'), s1);
  await shot(host, '主持人10_已公布');
  await host.keyboard.press('ArrowRight'); await sleep(900);   // 翻頁器：右方向鍵＝下一題

  /* ---- 搶答 2：0.03 秒同時（分數低先答）、之後才按、 ---- */
  ok('翻頁器 → 下一題（Q2）', /第 2 題/.test(await txt(host, '#where')));
  await proj.evaluate(() => 0);
  const sc = await scores(proj);                    // 綠隊現在比別人高
  endAt = await startCount();
  await pressAll(endAt, [0.10, 0.12, 0.50, null]);   // 紅、橘差 0.02 → 同時；藍沒按 → 等到倒數結束後 1 秒
  const shown2 = await until(async () => (await proj.$$('.bz-row')).length === 3, 4000);
  const lag = (await phones[0].evaluate(() => performance.now() + window.__team.offset)) - endAt;
  ok('有人沒按：等到倒數結束後約 1 秒才秀名次', shown2 && lag >= 950 && lag < 1500, Math.round(lag));
  const order2 = await proj.evaluate(() => 0);
  await sleep(2600);
  const hs = await hostTxt();
  console.log('同時按（紅、橘分數相同）：', hs.slice(0, 80));
  ok('0.02 秒差算同時：分數一樣隨機，輪到的是紅或橘', /目前回答 順序 (紅隊|橘隊) → (橘隊|紅隊) →/.test(hs));
  await waitTo(endAt + 1500); await phones[3].evaluate((a) => window.__team.pressAt(a), endAt + 1500);   // 之後才按
  await sleep(500);
  ok('之後才按的藍隊加進左側清單', !!(await proj.$('#buzz .bz-side > [data-team="3"]')) && (await proj.$$('#buzz .bz-side > div')).length === 4, await txt(proj, '#buzz .bz-side'));
  await shot(proj, '投影06_之後才按加進左側');
  await host.click('[data-arg="no"]'); await host.click('[data-arg="no"]'); await host.click('[data-arg="no"]'); await sleep(300);
  await host.click('[data-arg="no"]'); await sleep(600);
  const s2 = await scores(proj);
  ok('全部答錯 → 沒人得分、公布答案（0.1、0.12 秒按的紅橘扣 1 分）', (await revealed(proj)) && s2.join() === [s1[0] - 1, s1[1] - 1, s1[2], s1[3]].join(), [s1, s2]);
  await host.keyboard.press('PageDown'); await sleep(900);

  /* ---- 搶答 3：分數低的先答（0.02 秒同時）---- */
  await proj.evaluate(() => { const g = JSON.parse(localStorage.getItem('chillquiz.game')); });
  endAt = await startCount();
  await pressAll(endAt, [0.20, null, 0.21, null]);   // 紅(分數 0)、綠(分數 1) 差 0.01 → 紅先
  await sleep(3400);
  ok('同時按：分數低的紅隊先答', /紅隊/.test(await txt(proj, '.bz-side > .now')), await txt(proj, '.bz-side > .now'));
  await host.click('[data-arg="ok"]'); await sleep(500);
  ok('紅隊答對 +1', (await scores(proj))[0] === s2[0] + 1);
  await host.keyboard.press('PageDown'); await sleep(900);

  /* ---- 沒人搶：下一步公布 ---- */
  endAt = await startCount();
  await sleep(4200);
  ok('沒人按：停在等待、不虛化，不自動公布', !(await cls(proj)).includes('bz-blur') && !!(await proj.$('.bz-lab')) && !(await revealed(proj)));
  // S-1（Fable 審查 12-27）：只拿手機也要能公布：倒數結束沒人按，主持人手機有「沒人搶・直接公布」
  const giveUp = await host.$('[data-cmd="next"]');
  const gl = giveUp ? (await giveUp.innerText()).replace(/\s+/g, ' ') : '';
  ok('沒人搶：主持人手機有「沒人搶・直接公布」（不只取消搶答）', /沒人搶・直接公布/.test(gl) && !!(await host.$('[data-cmd="buzzCancel"]')), gl);
  await shot(host, '主持人S1_沒人搶直接公布');
  const qi0 = (await saved(proj)).qi;
  if (giveUp) await giveUp.click(); await sleep(700);
  ok('沒人搶：手機按 1 下就公布答案、沒人得分', (await revealed(proj)) && !(await cls(proj)).includes('bz-blur'));
  await host.click('[data-cmd="next"]'); await sleep(900);
  ok('沒人搶：手機第 2 下換到下一題', (await saved(proj)).qi === qi0 + 1, { qi0, qi: (await saved(proj)).qi });
  /* 翻頁器路線照舊：再一題沒人搶，按「下一頁」公布 */
  endAt = await startCount();
  await sleep(4200);
  for (let i = 0; i < 3 && !(await revealed(proj)); i++) { await host.keyboard.press('PageDown'); await sleep(600); }   // 有逐步揭曉的題目要多按幾下
  ok('沒人搶：翻頁器下一步取消搶答並公布答案', (await revealed(proj)) && !(await cls(proj)).includes('bz-blur'));

  /* ---- 真實按下（pointerdown）的對時誤差：4 台同時、預定在倒數結束後 +0.40 秒 ---- */
  await host.keyboard.press('PageDown'); await sleep(900);
  endAt = await startCount();
  await Promise.all(phones.map((p) => p.evaluate(() => new Promise((res) => {
    const s = window.__team.state, off = window.__team.offset, big = document.getElementById('big');
    const target = s.endAt + 400 - off;                                  // 本機時鐘的 +0.40 秒
    const fire = () => { if (performance.now() >= target - 1) { big.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })); res(); } else requestAnimationFrame(fire); };
    fire();
  }))));
  await until(async () => (await proj.$$('.bz-row')).length === 4, 4000);
  const ds = (await rowsOf()).map((r) => parseFloat(r.t.replace('＋', '')));
  const errMs = ds.map((d) => Math.round(Math.abs(d - 0.4) * 1000));
  ok('真實按下：4 組時間與預定 +0.40 秒的誤差都 < 200 毫秒', errMs.every((e) => e < 200), { 顯示: ds, 誤差毫秒: errMs });
  await host.click('[data-cmd="buzzCancel"]').catch(() => {});
  await sleep(300);
  await proj.keyboard.press('Escape');

  /* ---- 選擇題 ---- */
  await proj.keyboard.press('q'); await sleep(700);
  if ((await scr(proj)) !== 'menu') { await proj.keyboard.press('q'); await sleep(700); }
  await host.waitForSelector('[data-play]', { timeout: 4000 }).catch(() => {});
  ok('回到選單', (await scr(proj)) === 'menu', await scr(proj));
  ok('進選擇題關第 1 題', await playRound(choiceKey.replace('round:', '')));
  await sleep(400);
  await shot(proj, '投影07_選擇題_配色');
  await shot(host, '主持人11_念題_選擇題');
  const optBg = await proj.evaluate(() => [...document.querySelectorAll('.opt')].map((o) => getComputedStyle(o).backgroundColor));
  ok('選擇題選項同一組顏色（老大 2026-12-23：跟底色同一個風格，不再各一色）', optBg.length === 4 && new Set(optBg).size === 1, optBg);
  const ansLetter = async () => (await txt(host, '.box.gold b')).trim()[0];
  const scC0 = await scores(proj);
  endAt = await startCount();
  const s1st = await st(0);
  ok('選擇題按「開始作答」：沒有 3、2、1，直接進 8 秒作答', s1st.phase === 'pick' && s1st.pickEnd - s1st.cdAt === 8000 && !(await proj.$('#bz-cdn')), [s1st.phase, s1st.pickEnd - s1st.cdAt]);
  ok('按開始後各組手機立刻可以按', await until(async () => (await phones[0].$$('.k:not([disabled])')).length >= 2, 1000));
  const L = 'ABCD';
  await shot(phones[0], '組手機05_選擇題');
  const right = await (async () => { await sleep(0); return null; })();
  // 正確答案字母：結束後才看得到（主持人頁在作答中顯示答案）
  const ans = await ansLetter(); const ri = L.indexOf(ans); const wi = (ri + 1) % 4;
  ok('主持人頁作答中顯示正確答案', ri >= 0, ans);
  const pk = async (i, k, d) => { await waitTo(endAt + d * 1000); return phones[i].evaluate(([k, a]) => window.__team.pickAt(k, a), [k, endAt + d * 1000]); };
  await pk(0, wi, 0.6); await pk(1, wi, 1.0); await pk(0, ri, 1.5); await pk(2, ri, 2.0); await pk(0, wi, 2.2); await pk(0, ri, 3.0);   // 紅隊多次改選最後選對；橘選錯；綠選對
  await sleep(1500);
  await shot(phones[0], '組手機06_已選可改');
  await shot(proj, '投影08_選擇題作答中');
  await shot(host, '主持人12_選擇題作答中');
  ok('作答中：投影顯示「已作答」的組', /紅隊 已作答/.test(await txt(proj, '.bz-status')) && !/藍隊 已作答/.test(await txt(proj, '.bz-status')), await txt(proj, '.bz-status'));
  ok('作答中不提早公布', !(await revealed(proj)));
  await until(async () => (await revealed(proj)), 9000, 40);
  const late = (await proj.evaluate(() => performance.now())) - endAt;
  ok('有組沒選：等滿 8 秒才收齊', late >= 7950 && late < 9500, Math.round(late));
  await pk(3, ri, (s1st.pickEnd - endAt) / 1000 + 0.2).catch(() => {});                     // 藍隊：作答時間到（pickEnd，從章淡掉起算 8 秒）之後才選（不算）
  await sleep(600);
  const scC = await scores(proj);
  ok('8 秒到自動公布、答對的紅（最後改成對）與綠各 +1，橘（錯）、藍（沒選）不加', scC[0] === scC0[0] + 1 && scC[2] === scC0[2] + 1 && scC[1] === scC0[1] && scC[3] === scC0[3], { 前: scC0, 後: scC });
  await shot(proj, '投影09_選擇題公布');
  await shot(phones[0], '組手機07_選擇題結果');
  await shot(host, '主持人13_選擇題公布後');
  await host.keyboard.press('PageDown'); await sleep(900);

  /* ---- S-3（Fable 審查 12-27，老大 12-28 採用 D-3）：全部組選完提早公布，公布前按下、公布後才送到的改選，算最後亮在手機上的那個 ---- */
  {
    const sc0 = await scores(proj);
    endAt = await startCount();
    const a2 = await ansLetter(), r2 = L.indexOf(a2), w2 = (r2 + 1) % 4;
    await pk(0, r2, 0.5); await pk(1, w2, 0.6); await pk(2, r2, 0.7); await pk(3, w2, 0.8);   // 紅綠對、橘藍錯，全部選完 → 0.5 秒後提早公布
    const lastAt = endAt + 800;
    await until(async () => (await revealed(proj)), 3000, 30);
    ok('S-3：全部選完提早公布', await revealed(proj));
    await sleep(300);
    const sc1 = await scores(proj);
    ok('S-3：公布時紅綠 +1', sc1[0] === sc0[0] + 1 && sc1[2] === sc0[2] + 1 && sc1[1] === sc0[1] && sc1[3] === sc0[3], { sc0, sc1 });
    // 橘隊在公布前（最後一組選完 0.3 秒、還在 0.5 秒等待內）改成對的，訊息公布後才送到；紅隊在公布前改成錯的
    await phones[1].evaluate(([k, a]) => window.__team.pickAt(k, a), [r2, lastAt + 300]);
    await phones[0].evaluate(([k, a]) => window.__team.pickAt(k, a), [w2, lastAt + 250]);
    // 藍隊公布之後才按的：不算
    const nowP = await phones[3].evaluate(() => performance.now() + window.__team.offset);
    await phones[3].evaluate(([k, a]) => window.__team.pickAt(k, a), [r2, nowP]);
    await sleep(900);
    const sc2 = await scores(proj);
    ok('S-3：公布前的改選照算（橘錯→對 +1、紅對→錯扣回），公布後才按的藍不算', sc2[1] === sc1[1] + 1 && sc2[0] === sc1[0] - 1 && sc2[3] === sc1[3] && sc2[2] === sc1[2], { sc1, sc2 });
    const p1 = await txt(phones[1], '#body, body'), p0 = await txt(phones[0], '#body, body');
    ok('S-3：橘隊手機寫「答對了」「你們選 ' + L[r2] + '」', /答對了/.test(p1) && new RegExp('你們選 ' + L[r2]).test(p1), p1.slice(0, 80));
    ok('S-3：紅隊手機寫「答錯了」「你們選 ' + L[w2] + '」', /答錯了/.test(p0) && new RegExp('你們選 ' + L[w2]).test(p0), p0.slice(0, 80));
    const pv = await txt(proj, '.bz-status, .bz-picks, .q-body');
    await shot(proj, '投影S3_改選後重算'); await shot(phones[1], '組手機S3_改選算數');
    ok('S-3：投影各組選項跟著更新', pv.length > 0);
    await host.keyboard.press('PageDown'); await sleep(900);
  }

  /* ---- 關卡結算、更多 ---- */
  await host.click('#btn-more'); await sleep(300);
  await shot(host, '主持人14_更多');
  await host.mouse.click(195, 100); await sleep(250);
  ok('更多：點面板上方空白處就關掉', await host.evaluate(() => document.getElementById('sheet').hidden));
  await host.click('#btn-more'); await sleep(250);
  const sheetTxt = await txt(host, '#sheet');
  ok('更多：有手動改分、復原、黑畫面、投影排名、各組連線、再秀 QR', ['手動改分', '復原', '黑畫面', '投影排名', '各組連線', '再秀 QR'].every((w) => new RegExp(w).test(sheetTxt)));
  await host.click('#btn-close'); await sleep(200);

  /* ---- 手機都離線後：原本的主持流程照常（下一步＝公布，組別卡手動加分），一路到關卡結算 ---- */
  for (const p of phones) await p.context().close();
  await sleep(8500);
  await shot(host, '主持人15_沒有手機_原本流程');
  ok('沒有手機連線：題目頁出現組別加分卡', (await host.$$('.tcard')).length === 4 && !(await host.$('[data-cmd="buzzStart"]')));
  await host.click('.tcard .tc-main'); await sleep(300);
  ok('沒有手機：手動加分有效', (await scores(proj)).reduce((a, b) => a + b, 0) > scC.reduce((a, b) => a + b, 0));
  for (let i = 0; i < 150 && (await scr(proj)) !== 'result'; i++) { await host.keyboard.press('PageDown'); await sleep(500); }
  ok('照原本流程走到關卡結算', (await scr(proj)) === 'result', await scr(proj));
  await sleep(500);
  await shot(host, '主持人16_關卡結算'); await shot(proj, '投影10_關卡結算');
  await browser.close();

  console.log(errors.length ? 'ERRORS\n' + errors.join('\n') : 'no errors');
})().catch((e) => { console.error('CRASH', e); process.exit(1); });
