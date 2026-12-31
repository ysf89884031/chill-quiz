// F-12 手機搶答第二版實測（老大 2026-12-22）：投影（1920×1080）＋主持人手機＋4 個各組手機（390×844），透過連線程式真的互傳。
// 前置：python3 -I server/chill_server.py --no-browser --ip 192.168.1.50 &   （埠 8800）
// 用法：NODE_PATH=/opt/node-tools/node_modules node tests/舞台師/手機搶答_第二版.js
// 做法：只在測試瀏覽器裡把一個文字問答關卡的題目換成每種各一題（不改 bank/）；是非題題庫目前全部停用，測試時打開 cold-034。
// 截圖（deviceScaleFactor 1）存 SHOT（預設 /tmp/claude-0/s/515022688786/scratchpad/f12v2/）
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.env.BASE || 'http://localhost:8800/';
const SHOT = process.env.SHOT || '/tmp/claude-0/s/515022688786/scratchpad/f12v2';
const ROOT = path.join(__dirname, '..', '..');
// 借用一個文字問答關卡來放測試題（照 rounds.json 現在的內容挑，不寫死關卡 key）
const sel = require('./選關').pick('文字問答'), HOST_KEY = sel.keys[0];
fs.mkdirSync(SHOT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [], errors = [];
const ok = (name, cond, extra) => { results.push(!!cond); console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? '  ' + JSON.stringify(extra) : '')); };
// [偏好題號, 種類]：偏好的題目素材被撤下時，自動換同種類的另一題（見 選關.js resolve）
const WANT = [['cold-005'], ['cold-034'], ['cold-048'], ['ksong-494'], ['pic-068-quote', '台詞'], ['pic-018-quote', '圖片台詞'], ['anime-313'], ['ksong-004'], ['pic-060-person1', '看圖放大'], ['anime-319'], ['pic-059-person1', '看圖']];
let IDS = [], PIMG = '';
// 第 11 題：直式照片版型（把那題的素材圖換成測試用的直式 SVG）
const PORTRAIT = '<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1200"><rect width="900" height="1200" fill="#357"/><circle cx="450" cy="500" r="260" fill="#fc9"/></svg>';
const shot = async (p, n) => { if (/投影/.test(n)) await sleep(900); await p.screenshot({ path: path.join(SHOT, n + '.png') }); };   // 投影等動畫走完
const txt = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); return e ? e.innerText.replace(/\s+/g, ' ').trim() : ''; }, sel);
async function until(fn, ms = 6000, step = 60) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await sleep(step); } return false; }

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
  const got0 = await require('./選關').resolve(browser, BASE, WANT);
  IDS = got0.map((x) => x.id); PIMG = got0[10].image; console.log('測試題', IDS.join(' '), '直式圖換在', PIMG);
  const mk = async (w, h, tag) => {
    const c = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, serviceWorkers: 'block' });
    await c.route('**/bank/rounds.json*', (r) => { const d = JSON.parse(fs.readFileSync(path.join(ROOT, 'bank/rounds.json'), 'utf8')); d.rounds.find((x) => x.key === HOST_KEY).ids = IDS; r.fulfill({ contentType: 'application/json', body: JSON.stringify(d) }); });
    await c.route('**/bank/cold.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(ROOT, 'bank/cold.js'), 'utf8').replace(/("id": "cold-034".*?)"status": "off"/, '$1"status": "on"') }));
    await c.route((u) => decodeURIComponent(u.pathname).endsWith(PIMG), (r) => r.fulfill({ contentType: 'image/svg+xml', body: PORTRAIT }));
    const p = await c.newPage();
    p.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource.*404|ERR_ABORTED/.test(m.text() + m.location().url)) errors.push(`[${tag}] ${m.text()}`); });
    p.on('pageerror', (e) => errors.push(`[${tag}] pageerror ${e.message}`));
    return p;
  };
  const proj = await mk(1920, 1080, '投影'), host = await mk(390, 844, '主持人');
  const phones = [];
  const scr = () => proj.evaluate(() => document.getElementById('stage').dataset.screen);
  const scores = () => proj.evaluate(() => JSON.parse(localStorage.getItem('chillquiz.game')).teams.map((t) => t.score));
  const revealed = () => proj.evaluate(() => document.getElementById('stage').classList.contains('is-revealed'));
  const st = (i) => phones[i].evaluate(() => window.__team.state);
  const phase = async () => (await st(0)).phase;
  const waitPhase = (ph, ms) => until(async () => (await phase()) === ph, ms || 5000);
  const media = () => proj.evaluate(() => { const b = document.getElementById('qbody'); const list = [b._audio, b._ansAudio, b.querySelector('.h-frame video'), b.querySelector('.rv video')]; return list.map((m) => (m ? { playing: !m.paused && !m.ended, t: +m.currentTime.toFixed(2) } : null)); });
  const now = () => phones[0].evaluate(() => performance.now() + window.__team.offset);
  const waitTo = async (t) => { for (;;) { const n = await now(); if (n >= t) return; await sleep(Math.min(40, t - n)); } };
  // 按下：at＝開放時間後 d 秒（d 省略＝現在）
  const press = async (i, d) => { let at; if (d != null) { const o = (await st(0)).openAt; at = o + d * 1000; await waitTo(at + 10); } else at = await now(); await phones[i].evaluate((a) => window.__team.pressAt(a), at); };
  const hostTxt = () => txt(host, '#host');
  const judge = async (arg) => { await host.click(`[data-cmd="buzzJudge"][data-arg="${arg}"]`); await sleep(350); };
  const where = () => txt(host, '#where');
  const skipGap = async () => { for (let i = 0; i < 4 && (await scr()) !== 'q'; i++) { await sleep(500); await host.keyboard.press('PageDown'); await sleep(800); } };   // 換作答方式時的過場卡
  const nextQ = async (n) => {   // 公布後 → 下一題
    for (let i = 0; i < 4 && !new RegExp(`第 ${n} 題`).test(await where()); i++) { await sleep(850); await host.keyboard.press('PageDown'); await sleep(600); }
    await skipGap();
    ok(`—— 到第 ${n} 題（${IDS[n - 1]}）`, new RegExp(`第 ${n} 題`).test(await where()), await where());
  };

  await proj.goto(BASE + 'index.html'); await proj.waitForSelector('[data-act="start"]'); await sleep(500);
  await host.goto(BASE + 'presenter.html'); await sleep(800);
  await host.click('[data-cmd="next"]'); await until(async () => (await scr()) === 'teams'); await sleep(500);
  for (let i = 0; i < 4; i++) { const p = await mk(390, 844, '組' + (i + 1)); await p.goto(BASE + 'team.html'); phones.push(p); await p.waitForSelector(`[data-t="${i}"]`); await p.click(`[data-t="${i}"]`); }
  await until(() => phones[3].evaluate(() => window.__team.offset !== null), 4000); await sleep(1200);
  const names = ['紅隊', '橘隊', '綠隊', '藍隊'];
  for (let i = 0; i < 4; i++) await host.fill(`.tn-in[data-ti="${i}"]`, names[i]);
  await host.evaluate(() => document.activeElement && document.activeElement.blur()); await sleep(600);
  await host.click('[data-cmd="next"]'); await until(async () => (await scr()) === 'pick'); await sleep(500);   // 分組頁「進入遊戲」→ 選題組
  await host.click(`[data-group="${sel.group}"]`);
  for (let i = 0; i < 10 && (await scr()) !== 'intro'; i++) { await sleep(700); }   // 預載頁會自動前進，不用按
  await proj.keyboard.press('q'); await sleep(600);
  await host.click(`[data-play="round:${HOST_KEY}"]`); await until(async () => (await scr()) === 'intro');
  await host.keyboard.press('PageDown'); await until(async () => (await scr()) === 'q');
  await sleep(600);

  // 主畫面計分板叫出（C 鍵）時：橫條不壓計分板、不蓋圖片與題目文字
  async function sbCheck(n, tag, sel) {
    await proj.keyboard.press('c'); await sleep(900);
    const g = await proj.evaluate((s) => {
      const box = (e) => e.getBoundingClientRect(), bar = document.querySelector(s), sb = document.getElementById('scorebar');
      if (!bar || sb.hidden) return { miss: true };
      const b = box(bar), hit = (r) => r.width && r.left < b.right - 1 && b.left < r.right - 1 && r.top < b.bottom - 1 && b.top < r.bottom - 1;
      const covered = [...document.querySelectorAll('#qbody .e-frame, #qbody .h-frame, #qbody .pt-fig, #qbody .g-status, #qbody .q-text, #qbody .flip')].filter((e) => hit(box(e))).map((e) => e.className);
      return { bar: [Math.round(b.top), Math.round(b.bottom)], sbTop: Math.round(box(sb).top), sbHit: hit(box(sb)), progHit: hit(box(document.querySelector('.q-progress'))), covered };
    }, sel);
    const side = sel === '.bz-side';   // 回答中放大卡蓋到內容允許（只記下來）
    ok(`計分板顯示時 ${tag}：${sel} 不壓計分板、進度條${side ? '' : '、不蓋圖片與文字'}`, !g.miss && !g.sbHit && !g.progHit && (side || !g.covered.length), g);
    await shot(proj, `${n}${tag}_投影_計分板_${sel === '.bz-race' ? '開放' : '回答中'}`);
    await proj.keyboard.press('c'); await sleep(500);
  }

  // 計分板叫出時：「已作答」組名列、倒數說明不壓計分板；組名列也不蓋選項、題目與說明
  async function sbCheck2(sel, label, file) {
    await proj.keyboard.press('c'); await sleep(350);
    const g = await proj.evaluate((s) => {
      const box = (e) => e.getBoundingClientRect(), bar = document.querySelector(s), sb = document.getElementById('scorebar');
      if (!bar || sb.hidden) return { miss: true };
      const els = s === '.bz-status' ? [...bar.children] : [bar];
      const rs = els.map(box), hit = (r) => r.width && r.height && rs.some((b) => r.left < b.right - 1 && b.left < r.right - 1 && r.top < b.bottom - 1 && b.top < r.bottom - 1);
      const covered = s === '.bz-status' ? [...document.querySelectorAll('#qbody .opt, #qbody .tf-disc, #qbody .q-text, #qbody .q-note')].filter((e) => getComputedStyle(e).opacity !== '0' && !e.matches('.q-note') && hit(box(e))).map((e) => e.className) : [];
      return { bar: [Math.round(Math.min(...rs.map((r) => r.top))), Math.round(Math.max(...rs.map((r) => r.bottom)))], sbTop: Math.round(box(sb).top), sbHit: hit(box(sb)), progHit: s !== '.bz-cd' && hit(box(document.querySelector('.q-progress'))), covered };
    }, sel);
    ok(`計分板顯示時 ${label}：${sel} 不壓計分板${sel === '.bz-status' ? '、不蓋選項與題目' : ''}`, !g.miss && !g.sbHit && !g.progHit && !g.covered.length, g);
    if (file) await proj.screenshot({ path: path.join(SHOT, file + '.png') });
    await proj.keyboard.press('c'); await sleep(200);
  }

  /* ===== 1 選擇題、2 是非題：公布顯示各組選擇 ===== */
  async function pickQ(n, tag, picks) {
    const s0 = await scores();
    if (!(await host.$('[data-cmd="buzzStart"]'))) { ok(`${tag}題：「顯示選項」和「開始倒數」分開按`, /顯示選項/.test(await hostTxt())); await host.click('[data-cmd="next"]'); await sleep(900); }
    await sleep(400);   // 剛換題 1 秒內不接受開始（S-9）
    await host.click('[data-cmd="buzzStart"]'); await waitPhase('pick', 3000);
    const endAt = (await st(0)).endAt;
    await waitTo(endAt + 200);
    if (tag === '是非') { ok('是非題：各組手機是兩格（○ 對／✕ 錯）', (await phones[0].$$('.k')).length === 2 && /○ 對/.test(await txt(phones[0], '#body')), await txt(phones[0], '#body')); }
    const ans = await txt(host, '.box.gold b');
    const right = tag === '是非' ? (/○/.test(ans) ? 0 : 1) : 'ABCD'.indexOf(ans[0]);
    const n2 = tag === '是非' ? 2 : 4;
    const ch = picks.map((p) => (p == null ? null : p === 'r' ? right : (right + 1) % n2));
    const pick1 = (i) => phones[i].evaluate(([k]) => window.__team.pickAt(k, performance.now() + window.__team.offset), [ch[i]]);
    const hold = ch.every((k) => k != null) ? 3 : -1;   // 每組都要選時，最後一組等量完版面再選（全部選完就提早公布）
    for (let i = 0; i < 4; i++) if (ch[i] != null && i !== hold) await pick1(i);
    await sleep(300);
    await sbCheck2('.bz-status', `${tag}題作答中`, `${n}${tag}_投影_計分板_作答中`);
    await shot(phones[0], `${n}${tag}_組手機_作答中`);
    if (hold >= 0) await pick1(hold);
    await until(revealed, 11000); await sleep(1500);
    const s1 = await scores(), got = s1.map((v, i) => v - s0[i]);
    ok(`${tag}題：自動公布（全部選完或 8／5 秒到），答對的組各 +1`, got.every((g, i) => g === (ch[i] === right ? 1 : 0)), got);
    const chips = await proj.evaluate(() => [...document.querySelectorAll('.bz-picks')].map((e) => ({ opt: +e.dataset.opt, names: [...e.children].map((c) => c.textContent) })));
    const want = {}; ch.forEach((k, i) => { if (k != null) (want[k] = want[k] || []).push(names[i]); });
    ok(`${tag}題：投影每個選項旁列出選它的組`, chips.length === Object.keys(want).length && chips.every((c) => c.names.join() === (want[c.opt] || []).join()), chips);
    const over = await proj.evaluate(() => { const rs = [...document.querySelectorAll('.bz-picks span')].map((e) => e.getBoundingClientRect()); const sb = document.getElementById('scorebar'); const top = sb.hidden ? 1080 : sb.getBoundingClientRect().top; return { out: rs.filter((r) => r.left < 0 || r.right > 1920 || r.bottom > top).length, hit: rs.filter((a, i) => rs.some((b, j) => j > i && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1)).length }; });
    ok(`${tag}題：組名標籤不出畫面、不互相重疊、不壓計分板`, !over.out && !over.hit, over);
    await shot(proj, `${n}${tag}_投影_公布各組選擇`);
    await shot(phones[0], `${n}${tag}_組手機_結果`);
    await shot(host, `${n}${tag}_主持人_公布後`);
  }
  await skipGap();
  await pickQ(1, '選擇', ['r', 'w', 'r', null]);
  await nextQ(2);
  await pickQ(2, '是非', ['r', 'w', 'w', 'r']);

  /* ===== 3 文字問答 D、4 聽歌填空 J、5／6 歌詞（台詞）填空 F：倒數制 ===== */
  const nowCard = () => txt(proj, '.bz-side > .now');
  const cdNum = () => proj.evaluate(() => { const t = document.getElementById('timer'); return t && !t.hidden && getComputedStyle(t).visibility === 'visible' ? t.querySelector('#tr-num').textContent : ''; });
  async function cdQ(n, tag, before) {
    if (before) await before();
    const s0 = await scores();
    await sleep(400);   // 剛換題 1 秒內不接受開始（S-9）
    await host.click('[data-cmd="buzzStart"]'); await waitPhase('cd', 3000);
    ok(`${tag}：有手機時走倒數制（3、2、1）`, (await st(0)).kind === 'rush', (await st(0)).kind);
    const endAt = (await st(0)).endAt;
    await waitTo(endAt + 500);
    for (const [i, d] of [[0, 0.1], [1, 0.3]]) await phones[i].evaluate((a) => window.__team.pressAt(a), endAt + d * 1000);
    await waitPhase('ans', 6000);
    ok(`${tag}：回答 5 秒（右上角倒數圈）`, /^[45]$/.test(await cdNum()), await cdNum());
    ok(`${tag}：沒有下方橫條、左側名次放大回答中的組`, !(await proj.$('.bz-ansbar')) && /紅隊/.test(await nowCard()) && !/回答中|秒/.test(await nowCard()), await nowCard());
    await shot(proj, `${n}${tag}_投影_回答中`);
    if (n === 3) await sbCheck(n, tag, '.bz-side');
    await judge('no');
    ok(`${tag}：蓋章後 0.5 秒內按又答錯扣 1 分、換下一名`, (await scores()).join() === [s0[0] - 1].concat(s0.slice(1)).join() && /橘隊/.test(await nowCard()), [s0, await scores()]);
    await judge('ok'); await sleep(900);
    ok(`${tag}：答對 +1、公布`, (await scores())[1] === s0[1] + 1 && (await revealed()));
    await shot(proj, `${n}${tag}_投影_公布`);
  }
  await nextQ(3);
  await cdQ(3, '文字問答D');
  await nextQ(4);
  await cdQ(4, '聽歌填空J', async () => { await host.click('[data-cmd="next"]'); await sleep(1500); });
  await nextQ(5);
  await cdQ(5, '台詞填空F', async () => { if (!(await host.$('[data-cmd="buzzStart"]'))) { await host.click('[data-cmd="next"]'); await sleep(700); } });   // 有圖的台詞填空：先顯示字卡
  await nextQ(6);
  await cdQ(6, '圖片台詞填空F', async () => {
    await sleep(2500);   // 2026-12-30：進題目圖片出現 1 秒後字卡自動出現，不用按
    ok('圖片台詞填空：倒數前先顯示空格字卡', await proj.evaluate(() => document.querySelector('#qbody').classList.contains('card-on')) && !!(await host.$('[data-cmd="buzzStart"]')));
  });

  /* ===== 7 聽音 G（沒有答案片段）：1 秒扣分、暫停與接著播、排隊、全鎖住、新一輪、答對接著播 ===== */
  await nextQ(7);
  ok('聽音：還沒播放時手機不能搶', (await phase()) === 'idle');
  await shot(host, '7聽音_主持人_播放前');
  await sleep(900); await host.click('[data-cmd="next"]'); ok('聽音：按播放 → 蓋章、章淡掉後開放（不倒數）', await waitPhase('open', 4000), await phase());
  await sleep(300);
  let m = await media();
  ok('聽音：開放時聲音在播', m[0] && m[0].playing, m[0]);
  await shot(proj, '7聽音_投影_開放搶');
  ok('聽音：剛開放只有蓋章，沒有「開放搶答」標籤', !(await proj.$('.bz-race'))); await shot(phones[0], '7聽音_組手機_開放搶'); await shot(host, '7聽音_主持人_開放中');
  let s0 = await scores();
  await press(0, 0.4);
  await waitPhase('ans', 3000);
  const t1 = (await media())[0];
  ok('聽音：有組按下 → 聲音暫停、投影顯示搶到的組 5 秒', !t1.playing && /紅隊/.test(await nowCard()) && /^[45]$/.test(await cdNum()), [t1, await nowCard(), await cdNum()]);
  await press(1, 1.6);   // 排隊（開放 1 秒後按）
  await sleep(400);
  await shot(proj, '7聽音_投影_回答中'); await shot(phones[1], '7聽音_組手機_排隊'); await shot(host, '7聽音_主持人_判對錯');
  ok('聽音：主持人看得到「0.5 秒內按的：答錯扣 1 分」', /0\.5 秒內按的：答錯扣 1 分/.test(await hostTxt()));
  await judge('no');
  let s1 = await scores();
  ok('聽音：0.5 秒內按又答錯 → 扣 1 分', s1[0] === s0[0] - 1, [s0, s1]);
  ok('聽音：換下一組（橘隊），聲音仍暫停', /橘隊/.test(await nowCard()) && !(await media())[0].playing);
  await judge('no');
  let s2 = await scores();
  ok('聽音：0.5 秒後按的答錯 → 不扣分', s2.join() === s1.join(), s2);
  await sleep(500);
  m = await media();
  ok('聽音：沒有下一組 → 從停的地方接著播', m[0].playing && m[0].t >= t1.t && m[0].t < t1.t + 2, { 暫停在: t1.t, 現在: m[0].t });
  ok('聽音：繼續開放，紅、橘手機鎖住並顯示原因', (await phase()) === 'open' && /這題不能再搶/.test(await txt(phones[0], '#body')) && /扣 1 分/.test(await txt(phones[0], '#body')) && /搶到答錯了/.test(await txt(phones[1], '#body')) && !!(await phones[2].$('#big')));
  await shot(phones[0], '7聽音_組手機_鎖住_扣分'); await shot(phones[1], '7聽音_組手機_鎖住'); await shot(proj, '7聽音_投影_繼續開放');
  await press(0); await sleep(400);
  ok('聽音：鎖住的組再按無效', (await phase()) === 'open');
  await press(2); await waitPhase('ans', 3000); await judge('no');
  await press(3); await waitPhase('ans', 3000); await judge('no');
  ok('聽音：全部組都鎖住 → 停住等主持人、聲音暫停', (await phase()) === 'stuck' && !(await media())[0].playing && !(await revealed()), await phase());
  const btns = await hostTxt();
  ok('聽音：主持人手機有「開放新一輪搶答」「直接公布」', /開放新一輪搶答/.test(btns) && /直接公布/.test(btns), btns);
  await shot(host, '7聽音_主持人_全錯兩顆按鈕'); await shot(proj, '7聽音_投影_全部鎖住');
  await host.keyboard.press('PageDown'); await sleep(500);
  ok('聽音：全鎖住時翻頁器不會誤公布', !(await revealed()));
  await host.click('[data-cmd="buzzAgain"]'); await sleep(600);
  ok('聽音：新一輪 → 全部組解鎖、聲音接著播', (await phase()) === 'open' && (await st(0)).wrong.length === 0 && !!(await phones[0].$('#big')) && (await media())[0].playing);
  await shot(phones[0], '7聽音_組手機_新一輪');
  s0 = await scores();
  await press(0); await waitPhase('ans', 3000); await judge('no');
  ok('聽音：新一輪答錯不扣分', (await scores()).join() === s0.join());
  await press(1); await waitPhase('ans', 3000);
  const t2 = (await media())[0];
  await judge('ok'); await sleep(900);
  m = await media();
  ok('聽音：答對 +1、公布；沒有答案素材 → 原素材接著播', (await scores())[1] === s0[1] + 1 && (await revealed()) && m[0].playing && m[0].t >= t2.t, { 暫停在: t2.t, 現在: m[0] });
  await shot(proj, '7聽音_投影_公布');

  /* ===== 8 聽音 G（有答案片段）：直接公布、答對都播答案片段 ===== */
  // 開放橫條／左側名次跟圖片、影片框、題目有沒有重疊
  const overlap = () => proj.evaluate(() => { const bar = document.querySelector('.bz-side, .bz-race'); if (!bar) return null; const b = bar.getBoundingClientRect(); const hit = [...document.querySelectorAll('#qbody .e-frame, #qbody .h-frame, #qbody .g-stage, #qbody > .q-text, #qbody .pt-fig')].map((e) => ({ c: e.className, r: e.getBoundingClientRect() })).filter((x) => x.r.width && x.r.left < b.right - 1 && b.left < x.r.right - 1 && x.r.top < b.bottom - 1 && b.top < x.r.bottom - 1).map((x) => x.c); return { ok: bar.classList.contains('bz-side') || !hit.length, hit }; });
  await nextQ(8);
  await sleep(900); await host.click('[data-cmd="next"]'); await waitPhase('open', 4000);
  for (let i = 0; i < 4; i++) { await press(i); await waitPhase('ans', 3000); await judge('no'); }
  ok('聽音（有答案片段）：全錯 → 停住', (await phase()) === 'stuck');
  s0 = await scores();
  await host.click('[data-cmd="buzzGiveUp"]'); await sleep(1200);
  m = await media();
  ok('聽音：直接公布 → 播答案片段、原素材不重播、沒人加分', (await revealed()) && m[1] && m[1].playing && !m[0].playing && (await scores()).join() === s0.join(), m);
  await shot(proj, '8聽音_投影_直接公布播答案');
  await proj.keyboard.press('ArrowLeft'); await sleep(900); await proj.keyboard.press('ArrowRight'); await sleep(900);   // 回上一題再回來
  ok('聽音：回上一題再回來，已結束的題目不會亂開放', ['idle', 'open', 'arm', 'done'].includes(await phase()), await phase());
  await host.click('[data-cmd="buzzCancel"]').catch(() => {});
  for (let i = 0; i < 4 && !(await revealed()); i++) { await sleep(500); await host.keyboard.press('PageDown'); await sleep(900); }

  /* ===== 9 看圖 E（放大縮小）：圖片出現就開放 ===== */
  await nextQ(9);
  await sleep(900); await host.click('[data-cmd="next"]');
  ok('看圖：按「出圖並開放搶答」→ 蓋章後出圖、開放、不倒數', await waitPhase('open', 4000), await phase());
  await sleep(400);
  let ov = await overlap(); ok('看圖：開放時沒有任何搶答元素蓋到圖片（不掛標籤）', !ov || ov.ok, ov);
  await shot(proj, '9看圖_投影_開放搶');
  await shot(phones[0], '9看圖_組手機_開放搶'); await shot(host, '9看圖_主持人_開放中');
  await press(2); await waitPhase('ans', 3000); await sleep(900);
  const fit = () => proj.evaluate(() => { const e = document.querySelector('.bz-side'); if (!e) return null; const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top)].join(); });
  const f = await fit();
  ok('看圖：回答中名次固定在左側直排', f === '16,176', f);
  ov = await overlap(); ok('看圖：回答中名次（蓋到的內容列出）', ov && ov.ok, ov);
  await shot(proj, '9看圖_投影_回答中');
  await sbCheck(9, '看圖', '.bz-side');
  const step0 = await txt(host, '#host');
  await host.click('[data-cmd="next"]'); await sleep(900);
  ok('看圖：回答中仍可翻到下一步（拉遠），不公布', /拉遠一點|清楚一點|看原圖/.test(step0) && !(await revealed()) && (await phase()) === 'ans', step0);
  await judge('no');
  await sleep(600);
  ok('看圖：答錯沒有下一組 → 繼續開放', (await phase()) === 'open');
  await host.keyboard.press('PageDown'); await sleep(900);
  ok('看圖：開放中翻頁器下一步＝看原圖（不公布）', !(await revealed()) && (await phase()) === 'open');
  await press(3); await waitPhase('ans', 3000); await judge('ok'); await sleep(1200);
  ok('看圖：答對公布', await revealed());
  await shot(proj, '9看圖_投影_公布');

  /* ===== 10 影片 H ===== */
  await nextQ(10);
  await sleep(900); await host.click('[data-cmd="next"]'); ok('影片：按播放 → 開放', await waitPhase('open', 5000), await phase());
  await sleep(1200);
  ov = await overlap(); ok('影片：開放時沒有任何搶答元素蓋到影片（不掛標籤）', !ov || ov.ok, ov);
  await shot(proj, '10影片_投影_開放搶'); await shot(host, '10影片_主持人_開放中');
  await press(0); await waitPhase('ans', 3000); await sleep(800);
  const v1 = (await media())[2];
  ok('影片：有組按下 → 影片暫停', !v1.playing && v1.t > 0, v1);
  ov = await overlap(); ok('影片：回答中名次（蓋到的內容列出）', ov && ov.ok, ov);
  await shot(proj, '10影片_投影_回答中');
  await judge('no'); await sleep(700);
  m = await media();
  ok('影片：答錯 → 從停的地方接著播', m[2].playing && m[2].t >= v1.t && m[2].t < v1.t + 2, { 暫停在: v1.t, 現在: m[2].t });
  await press(1); await waitPhase('ans', 3000);
  const v2 = (await media())[2];
  await judge('ok'); await sleep(1500);
  m = await media();
  ok('影片：答對公布；沒有答案素材 → 原影片接著播', (await revealed()) && m[2].playing && m[2].t >= v2.t, { 暫停在: v2.t, 現在: m[2] });
  await shot(proj, '10影片_投影_公布');

  /* ===== 11 直式照片版型 ===== */
  await nextQ(11);
  await sleep(900); await host.click('[data-cmd="next"]');
  ok('直式照片：開放搶答', await waitPhase('open', 4000) && (await proj.evaluate(() => !!document.querySelector('.pt-fig'))), await phase());
  await press(0); await waitPhase('ans', 3000); await sleep(900);
  await sbCheck(11, '直式照片', '.bz-side');

  await browser.close();
  console.log(errors.length ? 'ERRORS\n' + errors.join('\n') : 'no errors');
  console.log(`${results.filter(Boolean).length}/${results.length} 通過`);
})().catch((e) => { console.error('CRASH', e); console.log(errors.join('\n')); process.exit(1); });
