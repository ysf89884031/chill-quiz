// F-29（全面實測 S-7～S-14＋4 個舊版面問題）實測與截圖。投影 1920×1080、手機 390×844（另量 375×667），透過連線程式。
// 假題目見 F29假題目.js（測試瀏覽器攔截，不改 bank/）。
// 前置：python3 -I server/chill_server.py --no-browser --ip 192.168.1.50 &
// 用法：NODE_PATH=/opt/node-tools/node_modules node tests/舞台師/F29小修正.js [場景…]
//   場景：版面 標籤 手機 流程 倒數 選單；不指定就全跑。BASE 換網址（或 PORT 換埠）；SHOT 截圖資料夾；TAG 截圖檔名尾巴（預設「後」）；SOFT=1 失敗不影響結束碼（拍改前圖用）
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const lib = require('./選關'), fake = require('./F29假題目');
const BASE = process.env.BASE || `http://localhost:${process.env.PORT || 8800}/`;
const SHOT = process.env.SHOT || path.join(require('os').tmpdir(), 'chill-f29');
const TAG = process.env.TAG || '後';
fs.mkdirSync(SHOT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0; const errors = [];
const ok = (n, c, x) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined ? '  ' + JSON.stringify(x) : '')); };
async function until(fn, ms = 8000, step = 80) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await sleep(step); } return false; }
const NAMES = ['鏡頭前的你', '一眼認牌隊', '元氣彈小隊', '北極熊小隊', '分數收割機', '亂猜也會中'];
const shot = (p, name) => p.screenshot({ path: path.join(SHOT, `${name}_${TAG}.png`) });
let browser;

async function world(n) {
  const all = [];
  const mk = async (w, h, tag) => {
    const c = await browser.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block' });
    await fake.install(c);
    const p = await c.newPage(); all.push(c);
    p.on('pageerror', (e) => errors.push(`[${tag}] pageerror ${e.message}`));
    return p;
  };
  const proj = await mk(1920, 1080, '投影');
  const W = { proj, mk, phones: [], host: null };
  W.scr = () => proj.evaluate(() => document.getElementById('stage').dataset.screen);
  W.press = async (k, ms = 600) => { await proj.keyboard.press(k); await sleep(ms); };
  W.close = async () => { for (const c of all) await c.close(); };
  W.addHost = async (w = 390, h = 844) => { W.host = await mk(w, h, '主持人'); await W.host.goto(BASE + 'presenter.html'); await sleep(900); return W.host; };
  W.addPhones = async (k) => {
    for (let i = 0; i < k; i++) { const p = await mk(390, 844, '組' + (i + 1)); await p.goto(BASE + 'team.html'); await p.waitForSelector(`[data-t="${i}"]`); await p.click(`[data-t="${i}"]`); W.phones.push(p); }
    await until(() => W.phones[k - 1].evaluate(() => window.__team.offset !== null), 5000); await sleep(1200);
  };
  // 分組：n 組、5 個字組名
  W.teams = async () => {
    await proj.goto(BASE + 'index.html'); await proj.evaluate(() => { localStorage.clear(); localStorage.setItem('chillquiz.settings', JSON.stringify({ global: { set: { optionCount: 6 } } })); }); await proj.reload();   // ⚙ 存過 5、6（舊設定）：畫面最多還是 4 個（老大 2026-12-26）
    await proj.waitForSelector('[data-act="start"]'); await lib.opened(proj); await proj.click('[data-act="start"]');
    await until(async () => (await W.scr()) === 'teams'); await sleep(400);
    await proj.click(`[data-count="${n}"]`); await sleep(300);
    for (let i = 0; i < n; i++) await proj.fill(`#team-${i}`, NAMES[i]);
    await proj.evaluate(() => document.activeElement && document.activeElement.blur()); await sleep(300);
  };
  W.toPick = async () => { await W.press('Enter'); await until(async () => (await W.scr()) === 'pick'); await sleep(500); };
  // 單玩一個假關卡到第 1 題
  W.open = async (key) => {
    await proj.click('[data-cat="知識題"]'); await sleep(400); await proj.click(`[data-single="${key}"]`);
    await until(async () => (await W.scr()) === 'intro', 20000); await sleep(500); await W.press('Enter', 900);
    await until(async () => (await W.scr()) === 'q'); await sleep(900);
  };
  W.revealed = () => proj.evaluate(() => document.getElementById('stage').classList.contains('is-revealed'));
  W.reveal = async () => { for (let i = 0; i < 6 && !(await W.revealed()); i++) await W.press('Enter', 700); await sleep(1400); };
  W.options = async () => { if (await proj.evaluate(() => !!document.querySelector('.opt:not(.in), .q-body.opts-off'))) await W.press('Enter', 900); await sleep(600); };
  W.scorebar = async () => { if (await proj.evaluate(() => document.getElementById('stage').dataset.sb !== 'on')) await W.press('c', 900); };
  return W;
}

/* ---------- 投影版面 ---------- */
const measure = (p) => p.evaluate(() => {
  const R = (e) => e.getBoundingClientRect(), k = R(document.getElementById('stage')).height / 1080;
  const seen = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && R(e).height > 4;
  const sb = document.getElementById('scorebar'), sbt = !sb.hidden ? R(sb).top : 1080 * k;
  const cells = [...sb.querySelectorAll('.sb-team')];
  const body = document.getElementById('qbody');
  const els = [...body.querySelectorAll('.opt, .q-text, .q-note, .tf-disc, .opt-cap, .pt-fig')].filter(seen);
  const prog = document.querySelector('.q-progress');
  const bottom = Math.min(sbt, prog ? R(prog).top : 1080 * k);
  const qt = body.querySelector('.q-text'), opts = body.querySelector('.opts');
  let textW = 0;
  if (qt) { const rg = document.createRange(); rg.selectNodeContents(qt); textW = Math.max(...[...rg.getClientRects()].map((r) => r.width)); }
  return {
    below: els.filter((e) => !e.classList.contains('pt-fig') && R(e).bottom > bottom + 1).map((e) => e.className.split(' ').slice(0, 2).join('.') + ':' + Math.round(R(e).bottom - bottom)),
    sbNarrow: cells.filter((c) => R(c).width < 140 * k || c.querySelector('.sb-name').offsetHeight > 40).length, sbNameCut: cells.filter((c) => { const s = c.querySelector('.sb-name'); return s.scrollWidth > s.clientWidth + 1; }).length,
    sbOverFig: [...body.querySelectorAll('.pt-fig, .opt')].filter((e) => { const a = R(e); return cells.some((c) => { const b = R(c); return a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1; }); }).length,
    textW: Math.round(textW), optsW: opts ? Math.round(R(opts).width) : 0,
  };
});

async function layout() {
  console.log('\n== 投影版面（6 組、計分板叫出）');
  const cases = [
    ['S-11_選擇題', 'f29-901', 6], ['版面3_五個圖片選項', 'f29-905', 6], ['版面3_六個圖片選項', 'f29-906', 6], ['版面2_直式照片', 'f29-907', 6], ['版面2_直式照片六選項', 'f29-922', 6],
    ['版面4_五選項', 'f29-902', 6], ['版面4_六選項', 'f29-903', 6], ['版面4_圖片題六選項', 'f29-910', 6], ['S-14_是非題', 'f29-904', 6],
  ];
  const W = await world(6); await W.teams(); await W.toPick();
  for (const [name, key] of cases) {
    await W.open(key); await W.options(); await W.scorebar(); await sleep(600);
    const a = await measure(W.proj);
    await shot(W.proj, name);
    if (key !== 'f29-904') { const c = await W.proj.evaluate(() => document.querySelectorAll('#qbody .opt').length); ok(`${name}：設 6 也只出 4 個選項`, c === 4, c); }
    await W.reveal(); const b = await measure(W.proj);
    await shot(W.proj, name + '_公布');
    for (const [s, m] of [['題目', a], ['公布', b]]) {
      ok(`${name} ${s}：內容不超出計分板／進度列`, !m.below.length, m.below);
      ok(`${name} ${s}：計分板組名一行不切、不蓋到選項或照片`, !m.sbNarrow && !m.sbOverFig && !m.sbNameCut, [m.sbNarrow, m.sbOverFig, m.sbNameCut]);
    }
    if (key === 'f29-901') ok('S-11：題目排到跟選項區差不多寬', a.textW > a.optsW * 0.9, [a.textW, a.optsW]);
    await W.proj.keyboard.press('q'); await sleep(300); await W.proj.keyboard.press('q'); await sleep(700);
    if ((await W.scr()) !== 'pick') { await W.teams(); await W.toPick(); }
  }
  // 不叫計分板：選擇題、五個圖片
  for (const [name, key] of [['S-11_選擇題_無計分板', 'f29-901'], ['版面3_五個圖片選項_無計分板', 'f29-905']]) {
    await W.teams(); await W.toPick(); await W.open(key); await W.options();
    await shot(W.proj, name); await W.reveal(); await shot(W.proj, name + '_公布');
    const m = await measure(W.proj); ok(`${name}：內容不超出`, !m.below.length, m.below);
  }
  await W.close();
}

/* ---------- 組名標籤、加分提示（6 組、5～6 個選項） ---------- */
async function tags() {
  console.log('\n== 組名標籤與加分提示（6 組同選）');
  const cases = [['版面4_六選項同選B', 'f29-903', 1], ['版面4_六選項同選D', 'f29-903', 3], ['版面4_五選項同選B', 'f29-902', 1], ['版面4_圖片題六選項同選C', 'f29-910', 2], ['版面2_直式照片加分提示', 'f29-907', -1], ['版面1_加分提示', 'f29-901', -1], ['版面4_六圖片同選D', 'f29-906', 3]];
  const W = await world(6); await W.teams(); await W.addPhones(6);
  for (let i = 0; i < 6; i++) await W.proj.fill(`#team-${i}`, NAMES[i]);
  await W.proj.evaluate(() => document.activeElement && document.activeElement.blur()); await W.addHost(); await W.toPick();
  for (const [name, key, pickK] of cases) {
    await W.open(key); await W.options();
    await W.host.click('[data-cmd="buzzStart"]');
    if (!(await until(() => W.phones[0].evaluate(() => window.__team.state.phase === 'pick')))) { ok(name + '：進入作答', false); break; }
    // -1＝各組都選正解（6 組都加分）
    const k = pickK >= 0 ? pickK : await W.proj.evaluate(() => [...document.querySelectorAll('.opt')].findIndex((o) => o.dataset.oi === 'a'));
    for (const p of W.phones) await p.evaluate((k) => window.__team.pickAt(k, performance.now() + window.__team.offset), k);
    await until(() => W.proj.evaluate(() => !!document.querySelector('.bz-picks span')), 9000); await sleep(1100);
    const m = await W.proj.evaluate(() => {
      const R = (e) => e.getBoundingClientRect(), hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
      const body = document.getElementById('qbody');
      const keys = [...body.querySelectorAll('.opt-key')].map(R);
      const txt = [...body.querySelectorAll('.q-text, .opt .opt-txt, .q-note')].filter((e) => !e.querySelector('img') && +getComputedStyle(e).opacity > 0).flatMap((e) => { const g = document.createRange(); g.selectNodeContents(e); return [...g.getClientRects()].map((r) => ({ left: r.left, right: r.right, top: r.top + 8, bottom: r.bottom - 8 })); });
      const tags = [...document.querySelectorAll('.bz-picks span')].map(R);
      const toasts = [...document.querySelectorAll('.sb-toast')].map(R);
      return { tags: tags.length, onKey: tags.filter((a) => keys.some((b) => hit(a, b))).length, onText: tags.filter((a) => txt.some((b) => hit(a, b))).length,
        toasts: toasts.length, toastTall: toasts.filter((r) => r.height > 64).length, toastOn: toasts.filter((a) => txt.some((b) => hit(a, b)) || [...body.querySelectorAll('.opt, .pt-fig')].some((e) => hit(a, R(e)))).length, toastOut: toasts.filter((r) => r.left < 0 || r.right > 1920 || r.bottom > 1080).length };
    });
    await shot(W.proj, name);
    ok(`${name}：組名標籤不蓋字母框與文字`, m.tags === 6 && !m.onKey && !m.onText, m);
    if (pickK < 0) ok(`${name}：加分提示一排矮框、不蓋題目／選項／照片／說明`, m.toasts === 6 && !m.toastTall && !m.toastOn && !m.toastOut, m);
    await W.proj.keyboard.press('q'); await sleep(300); await W.proj.keyboard.press('q'); await sleep(900);
    if ((await W.scr()) !== 'pick') { ok(name + '：回選關', false, await W.scr()); break; }
  }
  await W.close();
}

/* ---------- 流程：S-8 沒加分提醒、S-9 換題後 1 秒、S-7 倒數、S-12 按鈕名稱、S-13 選單 ---------- */
const qno = (p) => p.evaluate(() => (document.querySelector('.q-no') || {}).textContent || '');
const flashTxt = (p) => p.evaluate(() => { const e = document.getElementById('flash'); return e && !e.hidden ? e.textContent : ''; });
const num = (p) => p.evaluate(() => { const e = document.getElementById('tr-num'); return e && !document.getElementById('timer').hidden ? +e.textContent : null; });
async function flow() {
  console.log('\n== S-8 沒手機：公布後沒加分就按下一題先提醒');
  const W = await world(4); await W.teams(); await W.toPick(); await W.open('f29-901'); await W.options(); await W.reveal();
  await W.press('Enter', 500);
  await shot(W.proj, 'S-8_沒加分提醒');
  ok('S-8 第一次按下一步：停在原題、出現提醒', /01/.test(await qno(W.proj)) && /沒有人加分/.test(await flashTxt(W.proj)), [await qno(W.proj), await flashTxt(W.proj)]);
  await W.press('Enter', 900);
  ok('S-8 再按一次：換到下一題', /02/.test(await qno(W.proj)), await qno(W.proj));
  await W.options(); await W.reveal(); await W.press('1', 500); await W.press('Enter', 900);
  ok('S-8 有加分：直接換下一題', /03/.test(await qno(W.proj)), await qno(W.proj));
  await W.options(); await W.reveal(); await W.press('2', 500); await W.press('Shift+2', 500); await W.press('Enter', 600);
  ok('S-8 加了又扣回：照樣提醒', /03/.test(await qno(W.proj)) && /沒有人加分/.test(await flashTxt(W.proj)), await qno(W.proj));
  await W.press('Enter', 900);
  await W.options(); await W.reveal(); await W.press('3', 500); await W.press('z', 500); await W.press('Enter', 600);
  ok('S-8 加了又復原：照樣提醒', /04/.test(await qno(W.proj)) && /沒有人加分/.test(await flashTxt(W.proj)), await qno(W.proj));
  await W.close();

  console.log('\n== S-9 換題後 1 秒內不接受開始（有手機）');
  const V = await world(4); await V.teams(); await V.addPhones(4); await V.addHost(); await V.toPick();
  await V.proj.click('[data-cat="知識題"]'); await sleep(400); await V.proj.click('[data-single="f29-901"]');
  await until(async () => (await V.scr()) === 'intro', 20000); await sleep(600);
  const phase = () => V.phones[0].evaluate(() => window.__team.state.phase);
  await V.proj.keyboard.press('Enter'); await until(async () => (await V.scr()) === 'q', 3000, 20);
  for (let i = 0; i < 10; i++) { await V.proj.keyboard.press('ArrowRight'); await sleep(70); }
  await sleep(500);
  await shot(V.proj, 'S-9_連按10下');
  const p1 = await phase();
  ok('S-9 換題後連按 10 下：沒有進入倒數作答', !['cd', 'pick'].includes(p1) && !(await V.revealed()), p1);
  await sleep(600); await V.proj.keyboard.press('ArrowRight');
  ok('S-9 1 秒後按：照常開始倒數', await until(async () => ['cd', 'pick'].includes(await phase()), 2000), await phase());
  await V.close();
}

async function countdown() {
  console.log('\n== 沒手機的開始流程（老大 2026-12-26：搶答不倒數；所有人一起答按「開始作答」後才倒數）');
  const W = await world(4); await W.teams(); await W.toPick(); await W.open('f29-911');
  await W.press('Enter', 300);
  ok('聽歌題：第 2 下蓋章「開始搶答！」、還沒播', await W.proj.evaluate(() => (document.querySelector('.stamp b') || {}).textContent === '開始搶答！' && !document.getElementById('qbody').classList.contains('playing')));
  await sleep(1300);
  ok('聽歌題：章淡掉後播放、沒有倒數圈', await W.proj.evaluate(() => !document.querySelector('.stamp') && document.getElementById('qbody').classList.contains('playing') && document.getElementById('timer').hidden));
  await shot(W.proj, '聽歌_播放中');
  await W.press('q', 300); await W.press('q', 900); if ((await W.scr()) !== 'pick') { await W.teams(); await W.toPick(); }
  await W.open('f29-901'); await W.options(); await sleep(2500);
  const waiting = () => W.proj.evaluate(() => { const t = document.getElementById('timer'); return t.classList.contains('bz-hide'); });
  ok('選擇題：選項出現後沒按開始，倒數圈不出現', await waiting());
  await W.press('Enter', 1600);
  const n = await num(W.proj);
  await shot(W.proj, '選擇題_倒數中');
  ok('選擇題：按「開始作答」後倒數 8 秒', !(await waiting()) && n >= 6 && n <= 8, n);
  await W.close();
}

async function menu() {
  console.log('\n== S-12 開始頁兩顆按鈕、S-13 沒做完的關卡不列');
  const W = await world(4); await W.teams(); await W.toPick();
  await W.proj.click('[data-cat="系列關卡"]'); await sleep(600);
  await shot(W.proj, 'S-13_系列關卡清單');
  const keys = await W.proj.$$eval('[data-single]', (e) => e.map((x) => x.dataset.single));
  ok('S-13 正常的系列關卡照列', keys.includes('F29OK') && keys.includes('OP'), keys);
  ok('S-13 只有一題、第 1 題沒素材的關卡不列', !keys.includes('F29ONE') && !keys.includes('F29NOMAT'), keys);
  await W.proj.click('[data-act="pickback"]'); await sleep(400);
  await W.open('f29-901');
  await W.proj.reload(); await W.proj.waitForSelector('[data-act="resume"]'); await sleep(900);
  await shot(W.proj, 'S-12_開始頁');
  const t = await W.proj.$$eval('.title-actions button', (e) => e.map((x) => x.textContent));
  ok('S-12 兩顆按鈕名稱分得出差別', t.join('|') === '開始|選下一關（分數保留）|回到上次停的畫面', t);
  await W.addHost(); await sleep(800);
  await shot(W.host, 'S-12_主持人開始頁');
  ok('S-12 主持人頁同名', /選下一關/.test(await W.host.evaluate(() => document.getElementById('host').innerText)) && /回到上次停的畫面/.test(await W.host.evaluate(() => document.getElementById('host').innerText)));
  await W.close();
}

/* ---------- 手機版面 ---------- */
// 切字：文字比自己的框寬；折行：指定的短字串排成兩行以上
const cut = (p, sel) => p.evaluate((sel) => [...document.querySelectorAll(sel)].filter((e) => e.getBoundingClientRect().width && (e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().right > innerWidth + 1)).map((e) => e.textContent.trim().slice(0, 16)), sel);
const wraps = (p, sel) => p.evaluate((sel) => [...document.querySelectorAll(sel)].filter((e) => {
  if (!e.getBoundingClientRect().width) return false;
  const rg = document.createRange(), t = [...e.childNodes].find((n) => n.nodeType === 3 && n.textContent.trim()); if (!t) return false; rg.selectNodeContents(t);
  return new Set([...rg.getClientRects()].map((r) => Math.round(r.top / 6))).size > 1;
}).map((e) => e.textContent.trim().slice(0, 16)), sel);
const SIZES = [[390, 844, ''], [375, 667, '_375']];
async function both(W, name, fn) {
  for (const [w, h, s] of SIZES) { await W.host.setViewportSize({ width: w, height: h }); await sleep(500); await shot(W.host, name + s); await fn(w + '×' + h); }
  await W.host.setViewportSize({ width: 390, height: 844 }); await sleep(300);
}

async function mobile() {
  console.log('\n== 手機版面');
  // 分組頁 6 組、組手機組名、搶答「剩 N 秒」
  {
    const W = await world(6); await W.teams(); await W.addHost(); await sleep(600);
    await W.addPhones(6);
    for (let i = 0; i < 6; i++) await W.proj.fill(`#team-${i}`, NAMES[i]);
    await W.proj.evaluate(() => document.activeElement && document.activeElement.blur()); await sleep(900);
    await both(W, 'S-10_分組頁6組', async (sz) => {
      const m = await W.host.evaluate(() => { const b = document.querySelector('#host [data-cmd="next"]').getBoundingClientRect(); return { bottom: Math.round(b.bottom), h: innerHeight, scroll: document.getElementById('host').scrollHeight - document.getElementById('host').clientHeight }; });
      ok(`S-10 分組頁 6 組 ${sz}：「進入遊戲」整顆在畫面內、不用捲`, m.bottom <= m.h && m.scroll <= 1, m);
      ok(`S-10 分組頁 6 組 ${sz}：組名不切字`, !(await cut(W.host, '.tn-in, .tn .cs')).length, await cut(W.host, '.tn-in, .tn .cs'));
    });
    await shot(W.phones[0], 'S-10_組手機組名');
    ok('S-10 組手機 390：組名不截斷', !(await cut(W.phones[0], '.team')).length, await cut(W.phones[0], '.team'));
    await W.phones[0].setViewportSize({ width: 375, height: 667 }); await sleep(300); await shot(W.phones[0], 'S-10_組手機組名_375');
    ok('S-10 組手機 375：組名不截斷、頂列不折行', !(await cut(W.phones[0], '.team')).length, await cut(W.phones[0], '.team'));
    await W.phones[0].setViewportSize({ width: 390, height: 844 });
    await W.toPick(); await W.open('f29-909');
    await W.host.click('[data-cmd="buzzStart"]'); await sleep(3600);
    await W.phones[3].click('#btn-buzz, .btnR').catch(() => {}); await sleep(2500);
    ok('S-10 有進到回答中', /剩 \d+ 秒/.test(await W.host.evaluate(() => document.getElementById('host').innerText)));
    await both(W, 'S-10_回答中剩秒', async (sz) => {
      const c = await cut(W.host, '.cur .n'), box = await W.host.evaluate(() => { const e = document.querySelector('.cur .n'); if (!e) return null; const r = document.createRange(); r.selectNodeContents(e); const a = [...r.getClientRects()], c = e.closest('.cur').getBoundingClientRect(); return { left: Math.min(...a.map((x) => x.left)), right: Math.max(...a.map((x) => x.right)), l: c.left, r: c.right }; });
      ok(`S-10 回答中 ${sz}：「剩 N 秒」不被切`, !c.length && box && box.left >= box.l && box.right <= box.r, [c, box]);
    });
    // S-14：是非題、5／6 選項的組手機與主持人頁
    await W.close();
  }
  for (const [key, name] of [['f29-904', 'S-14_是非題'], ['f29-902', 'S-14_五選項'], ['f29-903', 'S-14_六選項']]) {
    const W = await world(4); await W.teams(); await W.addHost(); await W.addPhones(4); await W.toPick(); await W.open(key);
    for (let i = 0; i < 3 && (await W.host.$('[data-cmd="next"]:not([data-guard])')); i++) { await W.host.click('[data-cmd="next"]'); await sleep(800); }
    await sleep(600);
    if (key !== 'f29-904') { const c = await W.host.evaluate(() => document.querySelectorAll('.opts-l .ol').length); ok(`${name}：主持人頁只列 4 個選項`, c === 4, c); }
    await W.host.click('[data-cmd="buzzStart"]'); await sleep(1200);
    await shot(W.phones[0], name + '_組手機');
    if (key !== 'f29-904') { const c = await W.phones[0].evaluate(() => document.querySelectorAll('.k').length); ok(`${name}：組手機只有 4 顆按鈕`, c === 4, c); }
    for (const [w, h, s] of SIZES) {
      await W.phones[0].setViewportSize({ width: w, height: h }); await sleep(300); if (s) await shot(W.phones[0], name + '_組手機' + s);
      const m = await W.phones[0].evaluate(() => [...document.querySelectorAll('.k')].map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.height), r.bottom <= innerHeight && r.right <= innerWidth, e.scrollHeight <= e.clientHeight + 1]; }));
      ok(`${name} 組手機 ${w}×${h}：按鈕都在畫面內、字放得下`, m.length > 1 && m.every((x) => x[0] >= 70 && x[1] && x[2]), m);
    }
    await sleep(3500);
    await both(W, name + '_主持人', async (sz) => {
      const m = await W.host.evaluate(() => { const h = document.getElementById('host'); return { scroll: h.scrollHeight - h.clientHeight, q: (() => { const q = document.querySelector('.qbox'); return q ? q.scrollHeight - q.clientHeight : 0; })() }; });
      ok(`${name} 主持人 ${sz}：不用捲、念題框不裁字`, m.scroll <= 1 && m.q <= 1, m);
    });
    await W.close();
  }
  // 字數標籤
  {
    const W = await world(4); await W.teams(); await W.toPick(); await W.open('f29-908'); await W.press('Enter', 1200);
    await shot(W.proj, 'S-10_字數標籤');
    const m = await W.proj.evaluate(() => {
      const card = document.querySelector('.f-card').getBoundingClientRect(), cs = [...document.querySelectorAll('.blank .ch:not(.pu)')];
      return { n: cs.length, label: document.querySelectorAll('.blank .bn, .lyric .count').length, out: cs.filter((c) => { const r = c.getBoundingClientRect(); return r.left < card.left - 1 || r.right > card.right + 1 || r.bottom > card.bottom + 1; }).length };
    });
    ok('填空空格是一個字一個圓圈、不寫「N 字」、不超出字卡', m.n > 0 && !m.label && !m.out, m);
    await W.close();
  }
  // 追分：主持人頁組別卡、上場名單、結算（3／4／6 組）
  for (const [n, sc] of [[3, [40, 5, 6]], [4, [40, 5, 6, 7]], [6, [40, 5, 6, 7, 8, 9]]]) {
    const W = await world(n), tg = lib.chaseAt(0);
    await W.teams(); await W.toPick();
    await W.proj.click('[data-group="0"]'); if (!(await until(async () => (await W.scr()) === 'intro', 20000))) throw new Error('沒進片頭');
    await W.press('q', 700);
    await W.proj.evaluate((s) => { const g = JSON.parse(localStorage.getItem('chillquiz.game')); g.teams.forEach((t, i) => { t.score = s[i]; }); localStorage.setItem('chillquiz.game', JSON.stringify(g)); }, sc);
    await W.proj.reload(); await W.proj.waitForSelector('[data-act="resume"]'); await lib.opened(W.proj); await W.proj.click('[data-act="resume"]'); await sleep(700);
    await W.proj.$eval(`[data-play="round:${tg.key}"]`, (b) => { b.disabled = false; b.click(); }); await until(async () => (await W.scr()) === 'intro', 20000); await sleep(700);
    await W.addHost(); await sleep(700);
    await both(W, `S-10_追分上場名單${n}組`, async (sz) => {
      const w = await wraps(W.host, '.li, .li b');
      ok(`S-10 追分上場名單 ${n} 組 ${sz}：組名不折行、不切`, !w.length && !(await cut(W.host, '.li, .li b, .li span')).length, w);
    });
    for (let i = 0; i < 4 && (await W.scr()) !== 'q'; i++) await W.press('Enter', 900);
    await W.options(); await W.reveal(); await sleep(600);
    await both(W, `S-10_追分組別卡${n}組`, async (sz) => {
      const m = await W.host.evaluate(() => [...document.querySelectorAll('.tcard > b, .tcard .tc-minus, .tcard .tc-main')].filter((e) => {
        const t = e.firstChild; if (!t || t.nodeType !== 3 || !t.textContent.trim()) return false; const r = document.createRange(); r.selectNodeContents(t);
        return new Set([...r.getClientRects()].map((x) => Math.round(x.top / 6))).size > 1 || e.scrollWidth > e.clientWidth + 1;
      }).map((e) => e.textContent));
      ok(`S-10 追分組別卡 ${n} 組 ${sz}：「0題」「取消」組名不折行不切`, !m.length, m);
    });
    await W.close();
  }
}

(async () => {
  const want = process.argv.slice(2);
  browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
  const all = { 版面: layout, 標籤: tags, 手機: mobile, 流程: flow, 倒數: countdown, 選單: menu };
  for (const [k, f] of Object.entries(all)) if (!want.length || want.includes(k)) {
    try { await f(); } catch (e) { fail++; console.log('FAIL ' + k + ' 中斷：' + e.stack.split('\n').slice(0, 4).join(' | ')); }
  }
  await browser.close();
  ok('頁面沒有程式錯誤', !errors.length, errors.slice(0, 8));
  console.log(`\n通過 ${pass}，失敗 ${fail}；截圖 ${SHOT}`);
  process.exit(fail && !process.env.SOFT ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
