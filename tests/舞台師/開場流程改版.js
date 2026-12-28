// 開場流程改版（2026-12-23）：開始 → 分組與組名（手機自動分組／手動組數、試玩示範關、歸零）→ 選題組或選關卡（展開頁、主題列表頁、已玩過、重置）→ 關卡標題頁 → 直接進第 1 題
// 前置：python3 -I server/chill_server.py --no-browser --ip 192.168.1.50 &（投影的手機 QR code 要靠它）
// 用法：NODE_PATH=/opt/node-tools/node_modules node tests/舞台師/開場流程改版.js   （BASE 換網址；截圖 SHOT，不寫進 inbox/）
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.env.BASE || 'http://localhost:8800/';
const SHOT = process.env.SHOT || '/tmp/claude-0/s/216404801403/scratchpad/pickimpl';
fs.mkdirSync(SHOT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [], errors = [];
const ok = (name, cond, extra) => { results.push(!!cond); console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? '  ' + JSON.stringify(extra) : '')); };
const watch = (p, tag) => {
  p.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource.*404|ERR_ABORTED/.test(m.text() + m.location().url)) errors.push(`[${tag}] ${m.text()}`); });
  p.on('pageerror', (e) => errors.push(`[${tag}] pageerror ${e.message}`));
};
async function until(fn, ms = 20000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await sleep(100); } return false; }

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
  const mk = async (w, h, tag) => { const c = await browser.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block' }); const p = await c.newPage(); watch(p, tag); return p; };
  const p = await mk(1920, 1080, '投影');
  const shot = async (n, pg = p) => { await sleep(900); await pg.evaluate(() => { const st = document.getElementById('stage'); if (st) { st.scrollTop = 0; st.scrollLeft = 0; } });   // 自動點擊重試時會把舞台捲歪（滑鼠實際點擊不會）
    await pg.screenshot({ path: path.join(SHOT, n + '.png') }); };
  const scr = () => p.evaluate(() => document.getElementById('stage').dataset.screen);
  const is = (s) => until(async () => (await scr()) === s);
  const G = () => p.evaluate(() => JSON.parse(localStorage.getItem('chillquiz.game')));
  const n = (sel) => p.locator(sel).count();
  const text = (sel) => p.evaluate((s) => (document.querySelector(s) || {}).innerText || '', sel);
  const key = async (k, ms = 500) => { await p.keyboard.press(k); await sleep(ms); };

  await p.goto(BASE + 'index.html'); await p.waitForSelector('[data-act="start"]'); await require('./選關').opened(p); await sleep(1500);
  await shot('01_開始頁');
  await p.click('[data-act="start"]');
  ok('開始 → 分組與組名', await is('teams'));
  ok('沒有手機：顯示手動選組數 2～6', (await n('[data-count]')) === 5);
  ok('三顆按鈕：全部隨機取名／試玩示範關／進入遊戲', (await p.$$eval('.ps-actions .btn', (e) => e.map((x) => x.textContent).join())) === '全部隨機取名,試玩示範關,進入遊戲');
  ok('分組頁有 QR code', await until(async () => (await n('#join-box .qr svg')) === 1));
  await p.click('[data-count="3"]'); ok('手動選 3 組', (await G()).teams.length === 3);
  await shot('02_分組_沒有手機');
  await key('ArrowLeft'); ok('分組頁上一頁 → 開始頁', (await scr()) === 'title');
  await p.click('[data-act="start"]'); await is('teams');

  const phones = [];
  for (let i = 0; i < 3; i++) {
    const ph = await mk(390, 844, '組' + (i + 1)); phones.push(ph); await ph.goto(BASE + 'team.html');
    await ph.waitForSelector(`[data-t="${i}"]`); await ph.click(`[data-t="${i}"]`); await sleep(500);
  }
  ok('3 支手機 → 自動 3 組、沒有手動組數', await until(async () => (await G()).teams.length === 3 && (await n('.team-phone')) === 3) && (await n('[data-count]')) === 0);
  await shot('03_分組_3支手機');
  for (let i = 3; i < 6; i++) {
    const ph = await mk(390, 844, '組' + (i + 1)); phones.push(ph); await ph.goto(BASE + 'team.html');
    await ph.waitForSelector(`[data-t="${i}"]`); await ph.click(`[data-t="${i}"]`); await sleep(500);
  }
  ok('6 支手機 → 6 組', await until(async () => (await G()).teams.length === 6));
  await shot('03b_分組_6支手機');
  const ph7 = await mk(390, 844, '組7'); await ph7.goto(BASE + 'team.html'); await ph7.waitForSelector('[data-t="0"]'); await sleep(800);
  ok('第 7 支手機：最多只有 6 組可選', (await ph7.locator('[data-t]').count()) === 6);
  await ph7.context().close();
  for (const ph of phones.slice(3)) await ph.context().close();
  ok('手機斷線後組數跟著減回 3 組', await until(async () => (await G()).teams.length === 3, 15000));
  for (const ph of phones.slice(0, 3)) await ph.context().close();
  ok('手機全部離線 → 回到手動選組數', await until(async () => (await n('[data-count]')) === 5, 15000));

  /* 示範關 */
  await p.click('[data-act="demo"]'); ok('試玩示範關', await is('intro'));
  await key('ArrowRight'); ok('示範關第 1 題', await is('q'));
  await key('Digit1'); ok('示範關照常計分', (await G()).teams[0].score > 0, (await G()).teams.map((t) => t.score));
  for (let i = 0; i < 250 && (await scr()) !== 'teams'; i++) { if ((await scr()) === 'q') await p.keyboard.press('Shift+T'); await key('ArrowRight', 350); }
  ok('示範關結束 → 回分組頁', (await scr()) === 'teams');
  ok('分數保留、卡片顯示示範關分數', (await G()).teams[0].score > 0 && /示範關\s*\d+ 分/.test(await text('.team-card')), await text('.team-card'));
  await shot('04_示範關結束_回分組頁');
  await p.click('[data-act="teamsdone"]');
  ok('進入遊戲（按一次）→ 歸零、到選題組', await is('pick') && (await G()).teams.every((t) => t.score === 0));
  await sleep(2500);

  /* 選題組或選關卡 */
  ok('上排 5 張題組卡、下排 5 張主題卡', (await n('.pc-group')) === 5 && (await n('.pc-cat')) === 5);
  ok('沒有舊的「各類型關卡」', (await n('.quick-card')) === 0 && !/各類型關卡/.test(await text('#screen')));
  await shot('05_選題組或選關卡');
  for (const k of ['Escape', 'PageUp']) { await key(k); ok(`比賽進行中：${k} 不回分組頁、有提示`, (await scr()) === 'pick' && /比賽進行中，要重新分組請到 ⚙ 設定/.test(await text('#flash')), await text('#flash')); }
  await p.click('[data-act="pickback"]'); await sleep(300); ok('比賽進行中：左上返回鍵也不回分組頁', (await scr()) === 'pick');
  await shot('05b_比賽進行中按上一頁');
  await key('o'); await p.click('[data-act="regroup"]'); await is('teams');
  ok('⚙ 重新分組：有「回到比賽」、沒有「試玩示範關」', (await n('[data-act="backgame"]')) === 1 && (await n('[data-act="demo"]')) === 0);
  await shot('05c_重新分組_回到比賽');
  await p.click('[data-act="backgame"]'); ok('回到比賽 → 選題組頁', await is('pick'));
  await p.click('[data-expand="0"]');
  ok('展開 → 新頁列出 10 關', (await n('.lv-card')) === 10);
  await shot('06_題組展開頁');
  await key('ArrowLeft'); ok('展開頁 ← 返回', (await n('.pc-group')) === 5);
  await p.click('[data-expand="0"]'); await key('Escape'); ok('展開頁 Esc 返回', (await n('.pc-group')) === 5);
  await p.click('[data-expand="0"]');
  const third = await p.locator('.lv-card').nth(2).getAttribute('data-from');
  await p.click(`[data-from="${third}"]`); ok('點第 3 關 → 標題頁', await is('intro'));
  const info = await p.evaluate((k) => { const r = window.QUIZ.findRound(k); return { desc: r.desc, name: window.QUIZ.roundTitle(r) }; }, third);
  ok('標題頁：第 3／10 關', /第 3／10 關/.test(await text('.intro-kicker')));
  ok('主標題＝desc、副標題＝name', (await text('.intro-name')) === info.desc && (await text('.intro-tag')) === info.name, info);
  ok('沒有「作答方式」與倒數秒數（老大 2026-12-27），有題數、加分', !/作答方式|選擇題|問答題|倒數/.test(await text('.intro-rules')) && (await n('.intro-mode')) === 0 && /共 \d+ 題/.test(await text('.intro-rules')) && /答對/.test(await text('.intro-rules')), await text('.intro-rules'));
  await shot('07_關卡標題頁');
  await key('ArrowRight', 900); ok('標題頁下一步直接進第 1 題（沒有說明頁）', (await scr()) === 'q', await scr());
  await key('Digit1');
  for (let i = 0; i < 250 && (await scr()) !== 'result'; i++) { if ((await scr()) === 'q') await p.keyboard.press('Shift+T'); await key('ArrowRight', 300); }
  ok('打完第 3 關 → 結算，下一關是第 4 關', /開始第 4 關/.test(await text('#screen')));
  await key('o'); ok('⚙ 設定裡有「重新分組」', (await n('[data-act="regroup"]')) === 1);
  await shot('08_設定面板_重新分組');
  await key('Escape');
  await key('q'); ok('結算按 Q → 題組關卡選單', (await scr()) === 'menu');
  ok('選單：打完的關卡按不下去、沒有重新分組鈕', (await n(`.round-card[data-play="round:${third}"]:disabled`)) === 1 && (await n('#screen [data-act="teams"]')) === 0);
  await p.click('[data-act="pickedit"]'); await is('pick');
  await p.click('[data-expand="0"]');
  ok('展開頁：已玩過變灰、按不下去', (await n(`.lv-card[data-from="${third}"]:disabled`)) === 1);
  await shot('09_題組展開頁_已玩過');
  await key('Escape');

  /* 主題 */
  const cats = await p.$$eval('[data-cat]', (e) => e.map((x) => x.dataset.cat));
  ok('5 個主題', cats.join() === '知識題,動漫題,影視題,音樂題,系列關卡', cats);
  await p.click('[data-cat="系列關卡"]');
  const series = await p.$$eval('.lv-card', (e) => e.map((x) => x.innerText));
  ok('系列關卡列表只寫「系列關卡」、不露作品名', series.length > 0 && series.every((t) => t.includes('系列關卡')) && !/航海王|甄嬛|火影|鍊金|柯南|鬼滅/.test(series.join()));
  await shot('10_主題列表_系列關卡');
  await key('ArrowLeft');
  for (const [c, file] of [['知識題', '10b_主題列表_知識題'], ['動漫題', '10c_主題列表_動漫題'], ['音樂題', '10d_主題列表_音樂題']]) { await p.click(`[data-cat="${c}"]`); await shot(file); await key('Escape'); }
  await p.click('[data-cat="影視題"]');
  const film = await p.locator('.lv-card:not([disabled])').first().getAttribute('data-single');   // 命題員 12-23 重分類後第一張可能已玩過
  const teamsBefore = (await G()).teams.map((t) => t.name + t.score).join();
  await p.click(`[data-single="${film}"]`); ok('單玩一關 → 標題頁', await is('intro'));
  ok('單玩一關沿用組別與分數', (await G()).teams.map((t) => t.name + t.score).join() === teamsBefore);
  await key('ArrowRight', 900); await key('Digit2');
  for (let i = 0; i < 250 && (await scr()) !== 'result'; i++) { if ((await scr()) === 'q') await p.keyboard.press('Shift+T'); await key('ArrowRight', 300); }
  ok('單玩一關照常計分', (await G()).teams[1].score > 0);
  await shot('11_單玩一關_結算');
  await key('ArrowRight'); ok('單玩結算下一步 → 選題組或選關卡', (await scr()) === 'pick');
  const filmN = +(/已玩 \d+／(\d+)/.exec(await p.locator('.pc-cat').nth(2).innerText()) || [])[1];   // 關卡數照目前資料（命題員 12-23 重分類後影視題不只 3 關）
  ok('影視題進度 已玩 1～2／全部（前面題組測試可能已玩過 1 關影視題）', new RegExp(`已玩 [12]／${filmN}`).test(await p.locator('.pc-cat').nth(2).innerText()), filmN);
  await p.click('[data-cat="影視題"]'); ok('主題列表：剛玩的那關變灰', (await n(`.lv-card[data-single="${film}"]:disabled`)) === 1); await shot('12_主題列表_已玩過');
  await key('Escape');
  /* 先把影視題標成只剩 2 關沒玩，再隨機開始 2 次 */
  await p.click('[data-cat="影視題"]'); const filmKeys = await p.$$eval('.lv-card:not([disabled])', (e) => e.map((x) => x.dataset.single)); await key('Escape');
  await p.evaluate((ks) => { const had = JSON.parse(localStorage.getItem('chill-free-played') || '[]'); localStorage.setItem('chill-free-played', JSON.stringify(had.concat(ks))); }, filmKeys.slice(2)); await p.click('[data-cat="影視題"]'); await key('Escape');   // 重畫選關卡頁（玩過紀錄每次畫面都重讀）
  for (let k = 0; k < 2; k++) { await p.click('[data-random="影視題"]'); await is('intro'); await key('ArrowRight', 900); for (let i = 0; i < 250 && (await scr()) !== 'result'; i++) { if ((await scr()) === 'q') await p.keyboard.press('Shift+T'); await key('ArrowRight', 300); } await key('ArrowRight'); }
  ok('隨機開始只抽沒玩過的；全部玩過後按鈕不能按', (await n('[data-random="影視題"]:disabled')) === 1 && new RegExp(`已玩 ${filmN}／${filmN}`).test(await p.locator('.pc-cat').nth(2).innerText()));
  await shot('13_隨機開始變灰');
  await p.click('[data-cat="影視題"]'); await p.click('[data-reset="theme"]'); await sleep(300);
  ok('列表頁重置本主題', (await n('.lv-card:disabled')) === 0);
  await key('Escape');
  await p.click('[data-group="0"]'); ok('開始遊戲 → 第 1 關標題頁', await is('intro') && /第 1／10 關/.test(await text('.intro-kicker')));
  await key('q'); await p.keyboard.press('o'); await sleep(300);
  const kept = (await G()).teams.map((t) => t.score).join();
  await p.click('[data-act="regroup"]'); ok('重新分組 → 分組頁', await is('teams'));
  await p.click('[data-act="backgame"]'); ok('回到比賽不歸零', await is('pick') && (await G()).teams.map((t) => t.score).join() === kept, kept);
  await p.reload(); await p.waitForSelector('[data-act="backgame"]'); await require('./選關').opened(p); await shot('13b_開始頁_繼續比賽');
  await p.click('[data-act="backgame"]'); ok('開始頁「繼續比賽」→ 選題組頁、分數照舊', await is('pick') && (await G()).teams.map((t) => t.score).join() === kept);
  await p.keyboard.press('o'); await sleep(300); await p.click('[data-act="regroup"]'); await is('teams');
  await p.click('[data-act="teamsdone"]'); ok('進行中有分數時要按兩次才歸零', (await scr()) === 'teams');
  await p.click('[data-act="teamsdone"]'); ok('第二下 → 歸零並到選題組', await is('pick') && (await G()).teams.every((t) => t.score === 0));

  /* 同一關合一：名稱相同或題目重疊一半以上 */
  // 舊的 coldOpen1、animeOpen7 已改名：照 rounds.json 現況挑題組裡第一個冷知識關、第一個動漫關（不寫死）
  const inG = (pre) => require('./選關').data.groups.flatMap((g) => g.rounds).find((k) => k.startsWith(pre) && !(require('./選關').round(k) || {}).series);
  const PLAYED = [inG('cold'), inG('anime'), 'logo1'], ANIME = PLAYED[1];
  const uni = await p.evaluate((k) => { const Q = window.QUIZ; return { open1: Q.rounds.find((r) => r.key === k).name }; }, PLAYED[0]);
  await p.evaluate((pl) => localStorage.setItem('chill-free-played', JSON.stringify(pl)), PLAYED);
  await p.click('[data-cat="知識題"]');
  const know = await p.$$eval('.lv-card', (e) => e.map((x) => ({ k: x.dataset.single, t: x.querySelector('b').textContent.trim(), off: x.disabled })));
  /* 預期照目前資料算（命題員常改名，不寫死）：玩過的關卡本身、同名關卡、題目重疊過半的關卡都要變灰；其他要能按 */
  const exp = await p.evaluate((PLAYED) => { const Q = window.QUIZ, all = Q.rounds.concat(Q.freeRounds), played = PLAYED.map((k) => all.find((r) => r.key === k)).filter(Boolean);
    const same = (a, b) => a.key === b.key || a.name === b.name || (() => { const ids = new Set(a.ids || []), n = (b.ids || []).filter((x) => ids.has(x)).length; return n > 0 && n * 2 >= Math.min(ids.size, (b.ids || []).length); })();
    const off = {}; all.forEach((r) => { off[r.key] = played.some((pl) => same(pl, r)); }); return off; }, PLAYED);
  const bad = know.filter((x) => x.off !== exp[x.k]);
  ok('題組版玩過 → 單玩同名／重疊關卡變灰', know.some((x) => x.off) && know.some((x) => !x.off) && bad.length === 0, bad);
  ok('同一關只列一次（名稱不重複）', new Set(know.map((x) => x.t)).size === know.length, uni);
  await shot('10e_主題列表_題組版玩過'); await key('Escape');
  await p.click('[data-cat="動漫題"]');
  ok(`題組專用關卡也列出（${ANIME}）且已玩過`, (await n(`.lv-card[data-single="${ANIME}"]:disabled`)) === 1);
  const anime = await n('.lv-card'); await key('Escape');
  ok('進度條分母跟列表一致', new RegExp(`／${anime}`).test(await p.locator('.pc-cat').nth(1).innerText()), anime);
  await p.evaluate(() => localStorage.removeItem('chill-free-played'));

  /* 鍵盤：方向鍵移動、Space 展開、Enter 開始 */
  await key('Digit1'); await key('ArrowRight'); await key('ArrowDown');
  ok('鍵盤：→ ↓ 移到第 2 張主題卡', (await p.locator('.pc.on h2').textContent()) === '動漫題');
  await key(' '); ok('鍵盤：Space 開啟關卡列表（超過一頁可捲動）', (await n('.lv-card')) === anime && await p.evaluate(() => { const a = document.querySelector('.lv-scroll'); const r = a.getBoundingClientRect(), bar = [...document.querySelectorAll('.pick-keys')].map((k) => k.getBoundingClientRect().top).filter((t) => t > r.top).sort((x, y) => x - y)[0]; if (bar === undefined) return false;   // 底部按鍵列一定要找得到
    if (r.bottom > innerHeight + 1 || (bar !== undefined && r.bottom > bar + 1)) return false;   // 列表框不超出畫面、不蓋到底部按鍵列
    if (a.scrollHeight <= a.clientHeight + 1) return true;   // 一頁放得下
    a.scrollTop = a.scrollHeight; const moved = a.scrollTop > 0; a.scrollTop = 0; return moved; }));   // 超過一頁時真的捲得動
  await shot('10c_主題列表_動漫題');
  await key('Escape'); await key('ArrowUp'); await key(' '); ok('鍵盤：↑ 回題組卡、Space 展開', (await n('.lv-card')) === 10);
  await key('Escape'); await key('Enter'); ok('鍵盤：Enter 開始題組', await is('intro'));
  await key('q'); ok('題組中按 Q → 關卡選單', (await scr()) === 'menu');
  await p.click('[data-act="pickedit"]'); await is('pick');

  /* 主持人手機 */
  const h = await mk(390, 844, '主持人'); await h.goto(BASE + 'presenter.html'); await sleep(1200);
  await shot('14_主持人_選題組', h);
  await h.click('[data-pv="cat"][data-id="知識題"]'); ok('主持人：主題關卡清單', (await h.locator('[data-single]').count()) >= 13); await h.click('[data-pv="home"]');
  await h.click('[data-pv="group"][data-id="1"]'); ok('主持人：題組 10 關', (await h.locator('[data-gfrom]').count()) === 10); await h.click('[data-pv="home"]');
  await h.click('[data-random="知識題"]'); ok('主持人：隨機開始主題', await is('intro'));
  await p.keyboard.press('q'); await is('pick'); await sleep(500);
  await h.click('[data-group="0"]'); ok('主持人：開始題組', await is('intro'));
  await p.keyboard.press('q'); await sleep(500); await p.click('[data-act="pickedit"]'); await is('pick'); await sleep(500);
  ok('主持人：比賽進行中沒有「回分組」', (await h.locator('[data-cmd="prev"]').count()) === 0);
  await h.click('#btn-more'); await h.click('#btn-regroup'); ok('主持人：⚙ 更多 → 重新分組', await is('teams')); await sleep(600);
  await shot('15_主持人_分組', h);
  await h.click('[data-cmd="backGame"]'); ok('主持人：回到比賽', await is('pick'));
  await p.click('[data-act="pickback"]');
  await p.goto(BASE + 'index.html'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForSelector('[data-act="start"]'); await require('./選關').opened(p);
  await p.click('[data-act="start"]'); await is('teams'); await sleep(1200);
  await h.click('[data-cmd="teamDemo"]'); ok('主持人：試玩示範關', await is('intro'));
  await sleep(1000);
  ok('示範關字樣：練習計分、沒有「不計分」', /練習計分/.test(await text('#screen')) && !/不計分/.test(await text('#screen')) && /練習計分/.test(await h.locator('#host').innerText()));
  await shot('03c_示範關標題頁');
  await key('q'); ok('示範關中途退出 → 回分組頁', (await scr()) === 'teams');

  await browser.close();
  console.log(errors.length ? 'ERRORS\n' + errors.join('\n') : 'no errors');
  console.log(`通過 ${results.filter(Boolean).length}　失敗 ${results.filter((x) => !x).length}`);
  process.exit(results.every(Boolean) && !errors.length ? 0 : 1);
})().catch((e) => { console.error('CRASH', e); process.exit(1); });
