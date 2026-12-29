// 快速跳題（老大 2026-12-29：「活動畫面中需要有快速跳題的機制」）。
// 電腦：題目畫面按 J（點一下，或打題號按 Enter；J／Esc 關閉）；手機主持人：⚙ 更多 → 跳題。
// 前置：HOME=$(mktemp -d) python3 -I server/chill_server.py --no-browser --ip 192.168.1.50 &   （埠 8800）
// 用法：NODE_PATH=/opt/node-tools/node_modules node tests/舞台師/快速跳題.js（BASE／PORT 換網址；SHOT＝截圖資料夾；VIDEO=1 錄影）
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), os = require('os');
const lib = require('./選關');
const sel = lib.pick('文字問答', '選擇題');
const BASE = process.env.BASE || `http://localhost:${process.env.PORT || 8800}/`;
const SHOT = process.env.SHOT || path.join(os.tmpdir(), 'chill-shots-jump');
fs.mkdirSync(SHOT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0; const errors = [];
const ok = (name, c, x) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + name + (!c && x !== undefined ? '  ' + JSON.stringify(x) : '')); };
const watch = (p, tag) => {
  p.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource.*404|ERR_ABORTED/.test(m.text() + m.location().url)) errors.push(`[${tag}] ${m.text()}`); });
  p.on('pageerror', (e) => errors.push(`[${tag}] pageerror ${e.message}`));
};
async function until(fn, ms = 8000, step = 60) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await sleep(step); } return false; }
let browser;

async function session(tag, n, init) {
  const ctxs = [], s = { phones: [] };
  const mk = async (w, h, t, video) => {
    const c = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, serviceWorkers: 'block', recordVideo: video ? { dir: SHOT, size: { width: 1280, height: 720 } } : undefined });
    if (init) await c.addInitScript(init);
    await sel.pin(c);   // 文字搶答關換成純文字問答（只改測試瀏覽器，不動 bank/）
    ctxs.push(c); const p = await c.newPage(); watch(p, tag + t); return p;
  };
  const proj = s.proj = await mk(1920, 1080, '投影', process.env.VIDEO && n === 4);
  await proj.goto(BASE + 'index.html'); await proj.waitForSelector('[data-act="start"]'); await lib.opened(proj); await sleep(1300);
  const host = s.host = await mk(390, 844, '主持人');
  await host.goto(BASE + 'presenter.html'); await sleep(900);
  s.scr = () => proj.evaluate(() => document.getElementById('stage').dataset.screen);
  s.G = () => proj.evaluate(() => JSON.parse(localStorage.getItem('chillquiz.game')));
  s.qi = async () => (await s.G()).qi;
  s.scores = async () => (await s.G()).teams.map((t) => t.score).join();
  s.revealed = () => proj.evaluate(() => document.getElementById('stage').classList.contains('is-revealed'));
  s.key = async (k, ms = 600) => { await proj.keyboard.press(k); await sleep(ms); };
  s.next = () => s.key('ArrowRight', 800);
  s.shot = (name, p = proj) => p.screenshot({ path: path.join(SHOT, name + '.png') });
  s.toTeams = async () => {
    await host.click('[data-cmd="next"]'); await until(async () => (await s.scr()) === 'teams');
    for (let i = 0; i < n; i++) { const p = await mk(390, 844, '組' + (i + 1)); await p.goto(BASE + 'team.html'); await p.click(`[data-t="${i}"]`); s.phones.push(p); }
    if (!n) await proj.click('[data-count="4"]');
    await sleep(1500);
  };
  s.toGroup = async (g) => {
    await s.toTeams(); await host.click('[data-cmd="next"]'); await until(async () => (await s.scr()) === 'pick'); await sleep(500);
    await host.click(`[data-group="${g}"]`); await until(async () => (await s.scr()) === 'intro', 30000);
  };
  s.intoQ = async () => { for (let i = 0; i < 8 && (await s.scr()) !== 'q'; i++) await s.next(); await sleep(400); };
  s.round = async (key) => {
    await s.key('q', 700); if ((await s.scr()) !== 'menu') await s.key('q', 700);
    await proj.$eval(`[data-play="round:${key}"]`, (b) => { b.disabled = false; b.click(); });
    await until(async () => (await s.scr()) === 'intro');
  };
  // 記錄音效、曲名卡片與背景音樂
  s.hook = () => proj.evaluate(() => {
    const Q = window.QUIZ;
    if (!window.__snd) {
      const play = Q.sound.play; window.__snd = []; window.__s = [];
      Q.sound.play = (a, b) => { window.__snd.push(a); return play(a, b); };
      setInterval(() => { const c = document.querySelector('.bgm-chip'), b = Q.bgmState(); window.__s.push({ chip: !!(c && !c.hidden), bgm: !!(b && !b.paused) }); }, 20);
    }
    window.__snd.length = 0; window.__s.length = 0;
  });
  s.snd = () => proj.evaluate(() => window.__snd.slice());
  s.panel = () => proj.evaluate(() => [...document.querySelectorAll('#overlay .jump-item')].map((b) => ({ n: +b.dataset.jump, t: b.querySelector('span').textContent, cur: b.classList.contains('cur'), done: b.classList.contains('done') })));
  s.timer = () => proj.evaluate(() => { const t = document.getElementById('timer'); return t && !t.hidden && !t.classList.contains('bz-hide') ? t.textContent.trim() : ''; });
  s.hostJump = async (num) => { await host.click('#btn-more'); await host.click('#btn-jump'); await host.click(`#jumplist [data-arg="${num}"]`); await sleep(1500); };
  s.hostWhere = () => host.evaluate(() => document.getElementById('where').textContent);
  s.hostTxt = () => host.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
  const ansIdx = async () => 'ABCDEF'.indexOf((await host.evaluate(() => document.querySelector('.box.gold b').innerText)).trim()[0]);
  s.countdown = async () => {
    for (let i = 0; i < 4 && !(await host.$('#host [data-cmd="buzzStart"]')); i++) { await host.keyboard.press('PageDown'); await sleep(700); }
    await sleep(600); await host.click('#host [data-cmd="buzzStart"]');
  };
  s.choice = async (right) => {
    await s.countdown();
    await s.phones[0].waitForSelector('.s4 [data-k]:not([disabled])', { timeout: 7000 });
    const a = await ansIdx();
    await Promise.all(s.phones.map((p, i) => p.locator(`[data-k="${right.includes(i) ? a : (a + 1) % 4}"]`).dispatchEvent('pointerdown')));
    await until(s.revealed, 9000); await sleep(500);
  };
  s.close = async () => {
    const v = proj.video();
    for (const c of ctxs) await c.close();
    if (v) { const to = path.join(SHOT, '快速跳題.webm'); fs.renameSync(await v.path(), to); console.log('影片', to); }
    await sleep(500);
  };
  return s;
}

const ALL = {};
ALL['電腦與手機跳題'] = async () => {
  const s = await session('一般 ', 4);
  const { proj, host } = s;
  try {
    await s.toGroup(sel.group);
    await s.round(sel.keys[1]); await s.intoQ();
    const len = (await s.G()).set.ids.length, sc0 = await s.scores(), h0 = (await s.G()).history.length;
    await s.hook();
    await s.key('j');
    let list = await s.panel();
    ok('J 叫出面板：列出本關全部題目、第 1 題標「目前」、題目文字 13 字以內', list.length === len && list[0].cur && list.every((x) => x.t && Array.from(x.t).length <= 13), list);
    await s.shot('01_投影_J面板');
    await s.key('ArrowRight'); await s.key('1');
    ok('面板開著：下一步、數字加分鍵不動作', (await s.qi()) === 0 && !(await s.revealed()) && (await s.scores()) === sc0);
    await s.key('Escape');
    ok('Esc 關閉', !(await s.panel()).length);
    await s.key('j'); await s.key('j');
    ok('再按 J 關閉', !(await s.panel()).length);
    await s.hook(); await s.key('j'); await proj.click('#overlay [data-jump="4"]'); await sleep(1500);
    ok('點一下跳到第 4 題、面板收起', (await s.qi()) === 3 && !(await s.revealed()) && !(await s.panel()).length && (await s.scr()) === 'q');
    let snd = await s.snd();
    ok('途中不出聲、只有題目出現的音效', snd.join() === 'question', snd);
    ok('跳過的題沒有計分', (await s.scores()) === sc0 && (await s.G()).history.length === h0);
    await s.shot('02_投影_跳到第4題');
    await s.key('j'); await s.key('9', 200); await s.key('9', 200); await s.key('Enter');
    ok('題號超出範圍：面板不關、不跳', (await s.panel()).length === len && (await s.qi()) === 3);
    await s.key('7', 200); await s.key('Enter', 1500);
    ok('打數字 7 再按 Enter 跳到第 7 題', (await s.qi()) === 6 && !(await s.panel()).length && !(await s.revealed()), await s.qi());

    // 公布第 7 題 → 跳走 → 跳回：照「退回已公布的題目」規則
    await s.choice([0, 1]);
    const sc1 = await s.scores();
    ok('第 7 題照常計分', sc1 !== sc0 && (await s.revealed()), sc1);
    await s.key('j'); list = await s.panel();
    ok('第 7 題標「目前」「已公布」，沒公布的沒有', list[6].cur && list[6].done && list.filter((x) => x.done).length === 1, list);
    await s.shot('03_投影_J面板_已公布標記');
    await s.key('2', 200); await s.key('Enter', 1500);
    await s.key('j', 300); await s.key('7', 200); await s.key('Enter', 1500);
    ok('跳回第 7 題：重新出題', (await s.qi()) === 6 && !(await s.revealed()));
    ok('手機顯示「這題已計分，分數不再變動」、投影不顯示', /這題已計分，分數不再變動/.test(await s.hostTxt()) && !/這題已計分/.test(await proj.evaluate(() => document.getElementById('stage').innerText)));
    await s.shot('04_手機_跳回已計分的題', host);
    await s.choice([2, 3]);
    ok('重出後分數不變', (await s.scores()) === sc1, [sc1, await s.scores()]);

    // 倒數／手機作答進行中跳題
    await s.key('j', 300); await s.key('8', 200); await s.key('Enter', 1500);
    await s.countdown(); await s.phones[0].waitForSelector('.s4 [data-k]:not([disabled])', { timeout: 7000 });
    await s.hostJump(9);
    ok('作答中用手機跳到第 9 題', (await s.qi()) === 8 && !(await s.revealed()), await s.qi());
    ok('跳完投影沒有倒數在跑', !(await s.timer()), await s.timer());
    ok('各組手機的舊題作答按鈕收掉', (await Promise.all(s.phones.map((p) => p.locator('.s4 [data-k]:not([disabled])').count()))).every((c) => !c));
    ok('手機主持人回到題目頁、顯示第 9 題', /第 9 題/.test(await s.hostWhere()) && (await host.evaluate(() => document.getElementById('sheet').hidden)) && !(await host.$('[data-cmd="buzzJudge"]')), await s.hostWhere());
    await s.choice([0]);
    ok('新的題各組手機照常作答、公布', await s.revealed());

    // 手機清單
    await host.click('#btn-more'); await host.click('#btn-jump'); await sleep(300);
    ok('手機 ⚙ 更多 → 跳題：列出本關題目', (await host.$$('#jumplist .jumpi')).length === len);
    await host.locator('#jumplist').scrollIntoViewIfNeeded(); await s.shot('05_手機_跳題清單', host);
    await host.click('#jumplist [data-arg="3"]'); await sleep(1500);
    ok('手機點第 3 題就跳', (await s.qi()) === 2 && /第 3 題/.test(await s.hostWhere()) && (await host.evaluate(() => document.getElementById('sheet').hidden)));
    await s.shot('06_手機_跳完回到題目頁', host);

    // 搶答進行中跳題
    await s.round(sel.keys[0]); await s.intoQ();
    await s.countdown(); await sleep(3600);
    ok('搶答已開放', await s.phones[0].locator('#big:not([disabled])').count() === 1);
    await s.hostJump(3);
    ok('搶答中跳到第 3 題：搶答結束', (await s.qi()) === 2 && !(await s.revealed()) && !(await host.$('[data-cmd="buzzJudge"]')), await s.qi());
    ok('各組手機搶答鈕不能按', (await Promise.all(s.phones.map((p) => p.locator('#big:not([disabled])').count()))).every((c) => !c));
    await s.countdown(); await sleep(3600);
    await s.phones[1].locator('#big').dispatchEvent('pointerdown');
    ok('新的題可以照常搶答', !!(await host.waitForSelector('[data-cmd="buzzJudge"]', { timeout: 8000 }).catch(() => null)));
    // 按 J 用鍵盤在回答中跳題
    await s.key('j', 300); await s.key('4', 200); await s.key('Enter', 1500);
    ok('回答中用電腦跳到第 4 題：判定按鈕收掉', (await s.qi()) === 3 && !(await host.$('[data-cmd="buzzJudge"]')));
    await s.shot('07_投影_搶答中跳題之後');
  } finally { await s.close(); }
};

ALL['沒有手機：倒數中跳題'] = async () => {
  const s = await session('無手機 ', 0);
  try {
    await s.toGroup(sel.group);
    await s.round(sel.keys[1]); await s.intoQ(); await sleep(1200);
    for (let i = 0; i < 3 && !(await s.timer()); i++) await s.next();
    await sleep(1200);
    ok('倒數進行中', !!(await s.timer()), await s.timer());
    await s.key('j', 300); await s.key('5', 200); await s.key('Enter', 2000);
    const a = await s.timer(); await sleep(1500);
    ok('跳到第 5 題：倒數停掉、不會自己跑', (await s.qi()) === 4 && !(await s.revealed()) && a === (await s.timer()) && !a, [a, await s.timer()]);
  } finally { await s.close(); }
};

ALL['系列關卡'] = async () => {
  const gi = lib.data.groups.findIndex((g) => g.rounds.some((k) => (lib.round(k) || {}).series));
  const key = lib.data.groups[gi].rounds.find((k) => (lib.round(k) || {}).series);
  const s = await session('系列 ', 0);
  try {
    await s.toGroup(gi);
    await s.round(key); await s.intoQ(); await sleep(1500);
    await s.key('j');
    const list = await s.panel();
    ok(`系列關卡（${key}）面板只寫「第 N 題」`, list.length > 0 && list.every((x) => x.t === ''), list);
    await s.shot('08_投影_系列關卡_J面板');
    await s.key('Escape');
    await s.key('j', 200); await s.key('3', 200); await s.key('Enter', 2000);
    await s.hook(); await s.key('j', 200); await s.key('6', 200); await s.key('Enter', 2000);
    const r = await s.proj.evaluate(() => window.__s.slice());
    const ch = (k) => r.filter((x, i) => i && x[k] !== r[i - 1][k]).length;
    ok('跳題時曲名卡片不閃（最多變化一次）', (await s.qi()) === 5 && ch('chip') <= 1, ch('chip'));
    ok('背景音樂不中斷或只變化一次', ch('bgm') <= 1, ch('bgm'));
    await s.shot('09_投影_系列關卡_跳到第6題');
  } finally { await s.close(); }
};

ALL['追分關'] = async () => {
  const chase = lib.chaseAt(0);
  const s = await session('追分 ', 0, () => { if (!localStorage.getItem('chillquiz.settings')) localStorage.setItem('chillquiz.settings', JSON.stringify({ global: { chase: { on: true } } })); });
  try {
    await s.toGroup(chase.group);
    await s.key('q', 700);
    await s.proj.evaluate(() => { const g = JSON.parse(localStorage.getItem('chillquiz.game')); [30, 10, 10, 10].forEach((v, i) => { g.teams[i].score = v; }); localStorage.setItem('chillquiz.game', JSON.stringify(g)); });
    await s.proj.reload(); await s.proj.waitForSelector('[data-act="resume"]'); await lib.opened(s.proj); await sleep(900);
    await s.proj.click('[data-act="resume"]'); await sleep(900);
    await s.round(chase.key);
    await s.hostJump(3);
    ok('追分還沒公布：不跳（先公布）', (await s.scr()) === 'intro', await s.scr());
    await s.next(); await s.next(); await s.intoQ();
    await s.hostJump(3);
    ok('公布追分後可以跳', (await s.scr()) === 'q' && (await s.qi()) === 2);
    await s.key('2');
    const res = (await s.G()).chase.res;
    ok('跳到的題記答對記在那一題', res[2].join() === '1' && res.filter((x) => x.length).length === 1, res);
  } finally { await s.close(); }
};

(async () => {
  browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  for (const [name, fn] of Object.entries(ALL)) {
    console.log('== ' + name);
    try { await fn(); } catch (e) { ok(name + '：執行完畢', false, e.message.split('\n').slice(0, 3).join(' ')); }
  }
  ok('console 沒有錯誤', !errors.length, errors);
  await browser.close();
  console.log(`通過 ${pass}　失敗 ${fail}　截圖：${SHOT}`);
  process.exit(fail ? 1 : 0);
})();
