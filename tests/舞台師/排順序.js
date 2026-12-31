// 排順序題型（type: order）實測：投影（1920×1080）＋主持人手機（390×844）＋6 支組手機（含一支 375×667），透過連線程式真的互傳。
// 假題目只放在測試瀏覽器裡（攔截 bank/cold.js、bank/rounds.json），不改題庫檔。
// 前置：python3 -I server/chill_server.py --no-browser --ip 192.168.1.50 &（埠 8800；別的埠用 BASE=）
// 用法：NODE_PATH=/opt/node-tools/node_modules node tests/舞台師/排順序.js
//   SHOT=資料夾 才存截圖；DSF=2 用兩倍解析度。
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.env.BASE || 'http://localhost:8800/';
const SHOT = process.env.SHOT || '', DSF = +process.env.DSF || 1;
const ROOT = path.join(__dirname, '..', '..');
const sel = require('./選關').pick('選擇題'), KEY = sel.keys[0];
if (SHOT) fs.mkdirSync(SHOT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [], errors = [];
const ok = (name, cond, extra) => { results.push(!!cond); console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? '  ' + JSON.stringify(extra) : '')); };
async function until(fn, ms = 6000, step = 60) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await sleep(step); } return false; }

const base = { type: 'order', domain: '影視動漫', play: '知識問答', tags: ['#火影忍者'] };
const LONG = ['甲甲甲甲甲甲甲甲甲甲甲甲甲甲甲甲甲甲甲甲', '這是一個剛好二十個中文字長度的超長選項乙', 'ABCDEFGHIJ1234567890', '丁丁丁丁丁丁丁丁丁丁丁丁丁丁丁丁丁丁丁丁'];
const TQ = [
  Object.assign({ id: 'cold-901', level: 3, question: '這四部動畫，依開播先後排出順序', order: ['原子小金剛', '機動戰士鋼彈', '七龍珠', '鬼滅之刃'], orderLabel: ['1963', '1979', '1986', '2019'], hint: '最早的先按' }, base),
  Object.assign({ id: 'cold-902', level: 3, question: '依發明的先後，把下面四樣東西由早到晚排出順序（題目刻意寫長一點測試兩行）', order: LONG, orderLabel: ['西元前 3000 年', '1450', '1876', '1969'], hint: '最早的先按', note: '這是公布後的說明文字，測試說明與結果卡同時出現時版面放不放得下。' }, base),
  Object.assign({ id: 'cold-903', level: 1, question: '由小到大排出順序', order: ['螞蟻', '貓', '馬', '鯨魚'] }, base)
];

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
  const mk = async (w, h, tag) => {
    const c = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: DSF, serviceWorkers: 'block' });
    await c.route('**/bank/rounds.json*', (r) => { const d = JSON.parse(fs.readFileSync(path.join(ROOT, 'bank/rounds.json'), 'utf8')); const x = d.rounds.find((y) => y.key === KEY); x.ids = TQ.map((q) => q.id); x.scoring = { level: { 1: 1, 2: 2, 3: 3 }, penalty: 0 }; r.fulfill({ contentType: 'application/json', body: JSON.stringify(d) }); });
    await c.route('**/bank/cold.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(ROOT, 'bank/cold.js'), 'utf8').replace(/\n\]\/\*END\*\//, () => ',\n' + TQ.map((q) => JSON.stringify(q)).join(',\n') + '\n]/*END*/') }));
    const p = await c.newPage();
    p.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource.*404|ERR_ABORTED/.test(m.text() + m.location().url)) errors.push(`[${tag}] ${m.text()}`); });
    p.on('pageerror', (e) => errors.push(`[${tag}] pageerror ${e.message}`));
    return p;
  };
  const shot = async (p, n) => { if (!SHOT) return; if (/投影/.test(n)) await sleep(900); await p.screenshot({ path: path.join(SHOT, n + '.png') }); };

  const names = ['紅隊', '橘隊', '綠隊', '藍隊', '紫隊', '粉紅超級無敵霹靂隊'];
  let proj, host, phones = [];
  const scr = () => proj.evaluate(() => document.getElementById('stage').dataset.screen);
  const game = () => proj.evaluate(() => JSON.parse(localStorage.getItem('chillquiz.game')));
  const scores = async () => (await game()).teams.map((t) => t.score);
  const revealed = () => proj.evaluate(() => document.getElementById('stage').classList.contains('is-revealed'));
  const txt = (p, s) => p.evaluate((q) => { const e = document.querySelector(q); return e ? e.innerText.replace(/\s+/g, ' ').trim() : ''; }, s);
  const phase = () => phones[0].evaluate(() => (window.__team.state || {}).phase);
  // 投影畫面第 k 格是 order 的第幾個
  const layout = () => proj.evaluate(() => [...document.querySelectorAll('#qbody .opt')].map((o) => +o.dataset.oi));
  // 依序按：items＝order 的編號
  const tap = async (i, items, send) => {
    const o = await layout();
    for (const v of items) await phones[i].locator(`[data-od="${o.indexOf(v)}"]`).dispatchEvent('pointerdown');
    if (send) await phones[i].locator('[data-od="send"]').dispatchEvent('pointerdown');
  };
  // 版面：投影題目區不超出、不壓到進度條／計分板
  const fitCheck = (tag) => proj.evaluate(() => {
    const body = document.getElementById('qbody'), br = body.getBoundingClientRect(), k = document.getElementById('stage').getBoundingClientRect().width / 1920;
    const prog = document.querySelector('.q-progress').getBoundingClientRect(), sb = document.getElementById('scorebar');
    const bad = [...body.querySelectorAll('.q-text, .opt, .q-note, .od-foot, .od-card, .od-card p, .od-chips span, .od-ask')].filter((e) => { const r = e.getBoundingClientRect(); return r.height && (r.bottom > prog.top + 1 || r.right > br.right + 2 || r.left < br.left - 2 || (!sb.hidden && r.bottom > sb.getBoundingClientRect().top + 1)); }).map((e) => e.className);
    const clip = [...body.querySelectorAll('.opt-txt, .od-card p, .od-chip4')].filter((e) => e.scrollWidth > e.clientWidth + 2).map((e) => e.className + ':' + e.textContent.trim());
    return { bad, clip, k };
  }).then((g) => ok(`版面 ${tag}：不超出、不壓進度條與計分板、沒有裁字`, !g.bad.length && !g.clip.length, g));
  const geo = () => proj.evaluate(() => [...document.querySelectorAll('#qbody > .q-text, #qbody .opt, #qbody .od-foot, #qbody .opt-txt')].map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.height), Math.round(r.width)].join(); }));
  const phoneFit = (i, tag) => phones[i].evaluate(() => {
    const out = [...document.querySelectorAll('.od-btn, .od-seq, .od-act button, .od-row, .hint')].filter((e) => { const r = e.getBoundingClientRect(); return r.bottom > innerHeight + 1 || r.right > innerWidth + 1; }).map((e) => e.className);
    const small = [...document.querySelectorAll('.od-btn')].map((e) => Math.round(e.getBoundingClientRect().height));
    const cut = [...document.querySelectorAll('.od-btn > span')].filter((e) => { const r = e.getBoundingClientRect(), b = e.parentElement.getBoundingClientRect(); return e.scrollHeight > e.clientHeight + 2 || r.top < b.top + 2 || r.bottom > b.bottom - 4; }).length;
    return { out, small, cut, w: innerWidth, h: innerHeight };
  }).then((g) => ok(`手機版面 ${tag}（${g.w}×${g.h}）：按鈕都在畫面內、長字沒被裁`, !g.out.length && !g.cut && g.small.every((h) => h >= 60), g));

  async function start(n) {
    proj = await mk(1920, 1080, '投影'); host = await mk(390, 844, '主持人'); phones = [];
    await proj.goto(BASE + 'index.html'); await proj.waitForSelector('[data-act="start"]'); await sleep(3800);
    await host.goto(BASE + 'presenter.html'); await sleep(800);
    await host.click('[data-cmd="next"]'); await until(async () => (await scr()) === 'teams'); await sleep(600);
    if (!n) await host.click('[data-tcount="4"]');
    for (let i = 0; i < n; i++) { const p = await mk(i === 4 ? 375 : 390, i === 4 ? 667 : 844, '組' + (i + 1)); await p.goto(BASE + 'team.html'); phones.push(p); await p.waitForSelector(`[data-t="${i}"]`); await p.click(`[data-t="${i}"]`); }
    if (n) await until(() => phones[n - 1].evaluate(() => window.__team.offset !== null), 4000);
    await sleep(1200);
    for (let i = 0; i < (n || 4); i++) await host.fill(`.tn-in[data-ti="${i}"]`, names[i]);
    await host.evaluate(() => document.activeElement && document.activeElement.blur()); await sleep(600);
    await host.click('[data-cmd="next"]'); await until(async () => (await scr()) === 'pick'); await sleep(500);
    await host.click(`[data-group="${sel.group}"]`);
    for (let i = 0; i < 12 && (await scr()) !== 'intro'; i++) await sleep(700);
    await proj.keyboard.press('q'); await sleep(600);
    await host.click(`[data-play="round:${KEY}"]`); await until(async () => (await scr()) === 'intro');
    ok('關卡片頭計分說明寫固定分數', /全對 \+2，對 2 個 \+1/.test(await txt(proj, '.intro-score')), await txt(proj, '.intro-score'));
    ok('關卡片頭不寫倒數秒數（老大 2026-12-27）', !/秒|倒數/.test(await txt(proj, '.intro-rules')), await txt(proj, '.intro-rules'));
    // 手機長流程（按到一半、重整手機、量版面）10 秒做不完：有手機那段改用 ⚙ 設定成 20 秒；預設 10 秒在 提早收卷.js 驗
    if (n) await proj.evaluate(() => localStorage.setItem('chillquiz.settings', JSON.stringify({ global: { countdown: { seconds: { order: 20 } } } })));
    await host.keyboard.press('PageDown'); await until(async () => (await scr()) === 'q'); await sleep(1500);
  }
  // 作答方式定案（2026-12-26）：第 2 下顯示 4 個選項、第 3 下「開始作答」蓋章，章淡掉後倒數
  const showOpts = async () => { if (!(await host.$('[data-cmd="buzzStart"]')) && !(await require('./選關').answering(host))) { await host.keyboard.press('PageDown'); await sleep(900); } };
  const countdown = async () => { await showOpts(); await require('./選關').startAns(host); await until(async () => (await phase()) === 'pick', 6000); await sleep(1100); };

  /* ================= 有手機（6 組） ================= */
  await start(6);
  ok('第 1 下：只有題目、膠囊寫「排順序」、4 個選項還沒出現', (await txt(proj, '.a-badge')) === '排順序' && (await proj.evaluate(() => [...document.querySelectorAll('#qbody .opt')].every((o) => !o.checkVisibility({ visibilityProperty: true })))));
  await showOpts();
  const head = await txt(proj, '#qbody');
  ok('投影：題目後不再重複「排順序」標籤（寫在膠囊）、下方作答說明（含 hint）與 6 組名', !/排順序/.test(head) && /各組在手機依先後按 4 個選項（最早的先按）/.test(head) && names.every((n) => head.includes(n)), head);
  ok('打亂後的顯示順序不是正確順序', (await layout()).join() !== '0,1,2,3', await layout());
  const lay1 = await layout();
  await fitCheck('第 1 題 倒數前'); await shot(phones[0], '組手機_0_倒數前');
  await countdown();
  ok('倒數圈顯示作答秒數（約 20）', +(await txt(proj, '#tr-num')) >= 18, await txt(proj, '#tr-num'));
  ok('組手機狀態列寫「排順序 剩 N 秒」、送出鈕未亮', /排順序　?\s*剩 \d+ 秒/.test(await txt(phones[0], '#st')) && await phones[0].locator('[data-od="send"]').isDisabled(), await txt(phones[0], '#st'));
  await phoneFit(0, '未按'); await phoneFit(4, '未按（小手機）');
  // 紅：全對（送出）；橘：對 2 個（送出）；綠：按到一半；藍：按滿不送出、對 0；紫：清除重按後全對；粉紅：沒按
  await tap(0, [0, 1], false); await sleep(200);
  ok('按兩個：按鈕標 1、2，送出仍不能按', (await txt(phones[0], '.od-seq')).replace(/[^A-D]/g, '').length === 2 && await phones[0].locator('[data-od="send"]').isDisabled());
  await shot(phones[0], '組手機_1_按到一半');
  await phones[0].locator(`[data-od="${lay1.indexOf(0)}"]`).dispatchEvent('pointerdown');
  ok('同一個再按一次不會重複', (await txt(phones[0], '.od-seq')).replace(/[^A-D]/g, '').length === 2);
  await tap(0, [2, 3], false); await sleep(200);
  ok('按滿 4 個：送出亮', !(await phones[0].locator('[data-od="send"]').isDisabled()));
  await shot(phones[0], '組手機_2_按滿待送出');
  await tap(0, [], true); await tap(1, [0, 2, 1, 3], true); await tap(2, [3, 0], false); await tap(3, [1, 0, 3, 2], false);
  await tap(4, [3, 2], false); await phones[4].locator('[data-od="clear"]').dispatchEvent('pointerdown'); await sleep(150);
  ok('清除重按：順序清空', (await txt(phones[4], '.od-seq')).replace(/[^A-D]/g, '') === '');
  await tap(4, [0, 1, 2, 3], false); await phoneFit(4, '按滿（小手機）'); await tap(4, [], true);
  await sleep(700);
  ok('送出後手機顯示「已送出」與自己的順序、沒有按鈕', /已送出/.test(await txt(phones[0], '#body')) && /原子小金剛.*鬼滅之刃/.test(await txt(phones[0], '#body')) && !(await phones[0].locator('[data-od]').count()));
  await shot(phones[0], '組手機_3_已送出');
  await phones[0].evaluate(() => { const s = window.__team.state; const ws = new WebSocket(`ws://${location.host}/ws?k=&role=team`); ws.onopen = () => { ws.send(JSON.stringify({ from: 'team', team: 0, cid: 'x', type: 'order', bid: s.bid, seq: [3, 2, 1, 0], rev: 99, send: true, at: s.endAt + 500 })); ws.close(); }; });
  const chips = await txt(proj, '.od-chips');
  ok('投影已作答列：只有送出的 3 組打勾', (await proj.locator('.od-chips span.ok').count()) === 3, chips);
  const hostMid = await txt(host, '#host');
  ok('主持人：正確順序、已送出 3／6、按到一半、還沒按、還沒按送出', /→/.test(await txt(host, '.box.gold')) && /已送出 3／6 組/.test(hostMid) && /按到一半/.test(hostMid) && /還沒按/.test(hostMid) && /沒按送出/.test(hostMid), hostMid);
  await shot(proj, '投影_1_作答中'); await shot(host, '主持人_1_作答中'); await fitCheck('第 1 題 作答中');
  const before = await geo();
  // 重新整理組手機：順序留著
  await phones[2].reload(); await until(async () => (await phones[2].locator('[data-od]').count()) > 0, 5000); await sleep(600);
  ok('組手機重新整理：按到一半的順序還在', (await txt(phones[2], '.od-seq')).replace(/[^A-D]/g, '').length === 2, await txt(phones[2], '.od-seq'));
  await until(revealed, 22000, 200); await sleep(1200);
  ok('時間到自動公布', await revealed());
  const sc = await scores();
  ok('計分：全對固定 2（困難題也是）、對 2 個 1、按滿沒送出照算、按到一半與沒按 0', sc.join() === '2,1,0,0,2,0', sc);
  const cards = await proj.$$eval('.od-card', (l) => l.map((e) => e.innerText.replace(/\s+/g, ' ')));
  ok('公布：6 張卡（全對 +2／對 2 個 +1／沒送出 +0／對 0 個 +0／全對 +2／沒送出 +0）', cards.length === 6 && /全對 \+2/.test(cards[0]) && /對 2 個 \+1/.test(cards[1]) && /沒送出 \+0/.test(cards[2]) && /對 0 個 \+0/.test(cards[3]) && /全對 \+2/.test(cards[4]) && /沒送出 \+0/.test(cards[5]), cards);
  ok('公布：順位大數字與年份出現', (await proj.$$eval('.od-no', (l) => l.every((e) => getComputedStyle(e).visibility === 'visible'))) && /1963/.test(await txt(proj, '.od-opts')));
  const after = await geo();
  const moved = before.map((v, i) => [v, after[i]]).filter(([a, b]) => { const x = a.split(',').map(Number), y = b.split(',').map(Number); return x.some((n, j) => Math.abs(n - y[j]) > 8); });
  ok('公布時版面不跳動（題目、選項、作答區位置大小不變）', !moved.length, moved);
  await fitCheck('第 1 題 公布 6 組'); await shot(proj, '投影_2_公布_6組');
  await shot(phones[0], '組手機_4_結果_全對'); await shot(phones[1], '組手機_4_結果_對2個');
  ok('組手機結果：對 2 個 +1、正確順序', /對 2 個　?\s*\+1/.test(await txt(phones[1], '#body')) && /正確順序/.test(await txt(phones[1], '#body')), await txt(phones[1], '#body'));
  ok('組手機結果：沒按滿＝沒送出 +0', /沒送出　?\s*\+0/.test(await txt(phones[2], '#body')));
  await shot(host, '主持人_2_公布');
  ok('主持人公布頁：各組結果', /全對 \+2/.test(await txt(host, '#host')) && /對 2 個 \+1/.test(await txt(host, '#host')));
  await proj.keyboard.press('c'); await sleep(1200); await fitCheck('公布＋計分板'); await shot(proj, '投影_3_公布_計分板'); await proj.keyboard.press('c'); await sleep(700);
  // ↶ 復原（一次一組）
  await proj.keyboard.press('z'); await sleep(500);
  ok('↶ 復原：最後加分的那組（紫）扣回', (await scores()).join() === '2,1,0,0,0,0', await scores());
  // 投影重新整理後續玩：分數與結果卡都在
  await proj.reload(); await sleep(4500); await host.click('[data-cmd="resume"]'); await until(async () => (await scr()) === 'q'); await sleep(1500);
  ok('投影重整續玩：分數在、結果卡還在', (await scores()).join() === '2,1,0,0,0,0' && (await proj.locator('.od-card').count()) === 6, [await scores(), await proj.locator('.od-card').count()]);
  ok('重整後打亂順序不變', (await layout()).join() === lay1.join(), [lay1, await layout()]);
  // S-4：退回重出不再計分
  await proj.keyboard.press('ArrowLeft'); await sleep(900); await proj.keyboard.press('ArrowRight'); await until(async () => (await scr()) === 'q'); await sleep(2000);
  await showOpts();
  ok('重出：回到作答前', !(await revealed()) && /依先後按/.test(await txt(proj, '#qbody')));
  await countdown(); await tap(0, [0, 1, 2, 3], true); await tap(2, [0, 1, 2, 3], true); await sleep(500);
  ok('重出時主持人有「這題已計分」', /這題已計分/.test(await txt(host, '#host')));
  await until(revealed, 22000, 200); await sleep(1200);
  ok('重出公布：分數不動、卡片與手機寫已計分', (await scores()).join() === '2,1,0,0,0,0' && /全對 已計分/.test(await txt(proj, '.od-cards')) && /已計分/.test(await txt(phones[0], '#body')), [await scores(), await txt(proj, '.od-cards')]);

  /* 第 2 題：長選項、兩行題目、有說明；投影中途重整 */
  await sleep(900); await host.keyboard.press('PageDown'); await sleep(1800);
  await countdown(); await tap(0, [0, 1], false);
  await proj.reload(); await sleep(4500); await host.click('[data-cmd="resume"]'); await until(async () => (await scr()) === 'q'); await sleep(1500);
  ok('作答中投影重整：回到題目、手機回等待', !(await revealed()) && /等主持人開始/.test(await txt(phones[0], '#body')), await txt(phones[0], '#body'));
  await countdown();
  ok('重新倒數：手機順序清空重按', (await txt(phones[0], '.od-seq')).replace(/[^A-D]/g, '') === '');
  for (let i = 0; i < 6; i++) await tap(i, i % 2 ? [0, 1, 3, 2] : [0, 1, 2, 3], false);
  await sleep(600);
  for (let i = 0; i < 6; i += 4) await phoneFit(i, '長選項 20 字');
  await shot(phones[0], '組手機_5_長選項'); await shot(phones[4], '組手機_5_長選項_375x667');
  await shot(proj, '投影_4_長選項_作答中'); await fitCheck('長選項 作答中');
  for (let i = 0; i < 5; i++) await tap(i, [], true);
  await sleep(400); await shot(phones[4], '組手機_6_已送出_375x667');
  await until(revealed, 22000, 200); await sleep(1300);
  await fitCheck('長選項 公布＋說明'); await shot(proj, '投影_5_長選項_公布'); await shot(phones[4], '組手機_6_結果_375x667'); await phoneFit(4, '結果（小手機）');
  await proj.keyboard.press('c'); await sleep(1200); await fitCheck('長選項 公布＋計分板'); await proj.keyboard.press('c'); await sleep(600);
  ok('計分：6 組（粉紅按滿沒送出，時間到算送出）', (await scores()).join() === '4,2,2,1,2,1', await scores());

  /* 第 3 題：簡單題照樣固定分數（全對 2、對 2 個 1、對 1 個 0）；沒有 orderLabel、hint */
  await sleep(900); await host.keyboard.press('PageDown'); await sleep(1800);
  await showOpts();
  ok('沒有 hint、orderLabel 也正常', /各組在手機依先後按 4 個選項$/.test((await txt(proj, '.od-ask')).trim()) && !(await proj.locator('.od-label').count()), await txt(proj, '.od-ask'));
  const s0 = await scores();
  // 紅：對 2 個；橘：全對；綠：對 1 個；藍：對 0 個
  await countdown(); await tap(0, [0, 1, 3, 2], true); await tap(1, [0, 1, 2, 3], true); await tap(2, [0, 2, 3, 1], true); await tap(3, [1, 0, 3, 2], true);
  await tap(4, [3, 2, 1, 0], true); await tap(5, [3, 2], false); await sleep(900);
  ok('5 組送出、1 組按到一半：不提早公布', !(await revealed()));
  await tap(5, [1, 0], true);
  const early = await until(revealed, 2500, 100), leftSec = await phones[0].evaluate(() => (window.__team.state.pickEnd - window.__team.state.now) / 1000);
  ok('6 組都送出：不等倒數立刻公布', early && leftSec > 5, leftSec);
  await sleep(1200);
  const c3 = await txt(proj, '.od-cards');
  ok('簡單題：對 2 個 +1、全對 +2、對 1 個 +0、對 0 個 +0', (await scores()).join() === s0.map((v, i) => v + ([1, 2, 0, 0][i] || 0)).join() && /對 2 個 \+1/.test(c3) && /全對 \+2/.test(c3) && /對 1 個 \+0/.test(c3) && /對 0 個 \+0/.test(c3), [s0, await scores(), c3]);
  ok('組手機結果：對 1 個 +0', /對 1 個　?\s*\+0/.test(await txt(phones[2], '#body')), await txt(phones[2], '#body'));
  await shot(proj, '投影_7_公布_全對_對2_對1'); await shot(phones[1], '組手機_7_結果_全對'); await shot(phones[0], '組手機_7_結果_對2個'); await shot(phones[2], '組手機_7_結果_對1個');
  for (const p of phones.concat(proj, host)) await p.context().close();

  /* ================= 沒有手機 ================= */
  await start(0);
  await sleep(1200); await host.keyboard.press('PageDown'); await sleep(900); await host.keyboard.press('PageDown'); await sleep(2000);
  ok('沒手機：投影寫「排出正確順序」、倒數 10 秒在跑', /排出正確順序（最早的先按）/.test(await txt(proj, '#qbody')) && +(await txt(proj, '#tr-num')) <= 10 && +(await txt(proj, '#tr-num')) >= 5, await txt(proj, '#tr-num'));
  ok('公布前沒有「對 2 個」鈕', !(await host.locator('[data-half]').count()));
  await host.click('[data-cmd="reveal"], [data-cmd="next"]'); await until(revealed); await sleep(1000);
  ok('沒手機公布：順位亮、沒有結果卡', (await proj.locator('.od-card').count()) === 0 && await revealed());
  await host.locator('.tc-main[data-score="0"]').click(); await sleep(300);
  await host.locator('[data-half][data-score="1"]').click(); await sleep(400);
  ok('主持人點組：全對 +2、對 2 個 +1（鈕上寫「對 2 個 +1」）', /對 2 個 \+1/.test(await txt(host, '#host')) && (await scores()).join() === '2,1,0,0', await scores());
  await shot(host, '主持人_3_沒手機公布'); await shot(proj, '投影_6_沒手機公布');
  await host.setViewportSize({ width: 375, height: 667 }); await sleep(600);
  ok('375×667 主持人：沒有水平捲動', await host.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await host.setViewportSize({ width: 390, height: 844 });
  await proj.keyboard.press('z'); await sleep(500);
  ok('↶ 復原對 2 個的 1 分', (await scores()).join() === '2,0,0,0', await scores());

  ok('沒有程式錯誤', !errors.length, errors.slice(0, 8));
  await browser.close();
  console.log(`\n通過 ${results.filter(Boolean).length}／${results.length}`);
  process.exit(results.every(Boolean) ? 0 : 1);
})().catch((e) => { console.error(e); console.log(errors.slice(0, 8)); process.exit(1); });
