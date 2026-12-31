// 長字不超出（2026-12-31）：公布的品牌名稱、看圖題答案名稱、排順序公布標籤、手機主持人按鈕裡的字，都要完整在容器內。
// 假題目與假關卡只放在測試瀏覽器裡（攔截 bank/cold.js、bank/rounds.json），不改題庫檔。
// 前置：python3 -I server/chill_server.py --no-browser &
// 用法：NODE_PATH=/opt/node-tools/node_modules node tests/舞台師/長字不超出.js（BASE= 換網址）
//   SHOT=資料夾 存對照截圖，TAG=改前／改後
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const lib = require('./選關');
const BASE = process.env.BASE || `http://localhost:${process.env.PORT || 8800}/`;
const SHOT = process.env.SHOT || '', TAG = process.env.TAG || '改後';
const ROOT = path.join(__dirname, '..', '..');
if (SHOT) fs.mkdirSync(SHOT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [], errors = [];
const ok = (name, cond, extra) => { results.push(!!cond); console.log((cond ? 'PASS ' : 'FAIL ') + name + (!cond && extra !== undefined ? '  ' + JSON.stringify(extra) : '')); };

const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'bank/rounds.json'), 'utf8'));
const BRANDS = [...new Set(data.rounds.flatMap((r) => r.ids || []).filter((i) => /^brand-.*-brand$/.test(i)))].filter((i) => i !== 'brand-006-brand');
const mp3 = fs.readdirSync(path.join(ROOT, 'assets/audio/ksong')).filter((f) => f.endsWith('.mp3')).sort()[0];
const LONGNAME = '財團法人中華民國消費者文教基金會附設超長名稱研究中心';
const PORTRAIT = 'assets/img/brand/mazda-cut.webp';   // 直式照片
const open = (id, img, answer) => ({ id, level: 1, domain: '生活', play: '知識問答', tags: ['#生活'], type: 'open', question: { text: '這是哪一家公司？', image: img }, answer });
const FAKES = [
  { id: 'cold-931', level: 1, domain: '音樂', play: '猜歌名', tags: ['#生活'], type: 'choice', question: { text: '這是哪一首歌？', audio: 'assets/audio/ksong/' + mp3, start: 1, end: 11 }, answer: '夏夜晚風', wrong: ['晴天下的約定', '最後一班公車', '海邊的信'] },
  open('cold-932', 'samples/media/el-conan.jpg', LONGNAME),
  open('cold-933', PORTRAIT, '台灣積體電路製造股份有限公司'),
  open('cold-934', 'samples/media/el-naruto.jpg', 'Taiwan Semiconductor Manufacturing Company Limited'),
];
const IDS = ['cold-931', 'brand-006-brand', ...BRANDS, 'cold-382', 'cold-381', 'cold-932', 'cold-933', 'cold-934'];
const KEY = 'zz-long';
// 對照截圖的編號與說明
const SHOTS = { 'brand-006-brand': [1, '台積電公布'], [BRANDS[0]]: [3, '短品牌名公布_對照'], 'cold-382': [5, '排順序長標籤公布'], 'cold-381': [7, '排順序短標籤公布_對照'], 'cold-932': [13, '看圖題超長中文名公布'], 'cold-933': [15, '直式照片長名公布'], 'cold-934': [17, '看圖題超長英文名公布'] };
const shot = async (p, no, name) => { if (SHOT) await p.screenshot({ path: path.join(SHOT, `${String(no + (TAG === '改後' ? 1 : 0)).padStart(2, '0')}_${name}_${TAG}.png`) }); };

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
  const mk = async (w, h, tag) => {
    const c = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, serviceWorkers: 'block' });
    await c.route('**/bank/rounds.json*', (r) => {
      const d = JSON.parse(fs.readFileSync(path.join(ROOT, 'bank/rounds.json'), 'utf8'));
      d.freeRounds = [{ key: KEY, name: '長字測試', category: '知識題', topic: '冷知識', ids: IDS }].concat(d.freeRounds || []);
      r.fulfill({ contentType: 'application/json', body: JSON.stringify(d) });
    });
    await c.route(/\/bank\/cold\.js(\?|$)/, (r) => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(ROOT, 'bank/cold.js'), 'utf8') + `\n;window.QUIZ.addQuestions('cold', ${JSON.stringify(FAKES)});` }));
    const p = await c.newPage();
    p.on('pageerror', (e) => errors.push(`[${tag}] ${e.message}`));
    return p;
  };
  const proj = await mk(1920, 1080, '投影'), host = await mk(390, 844, '主持人');
  const scr = () => proj.evaluate(() => document.getElementById('stage').dataset.screen);
  const revealed = () => proj.evaluate(() => document.getElementById('stage').classList.contains('is-revealed'));
  const until = async (fn, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await sleep(100); } return false; };

  await proj.goto(BASE + 'index.html'); await proj.evaluate(() => localStorage.clear()); await proj.reload();
  await proj.waitForSelector('[data-act="start"]'); await lib.opened(proj);
  await proj.click('[data-act="start"]'); await until(async () => (await scr()) === 'teams'); await sleep(400);
  await host.goto(BASE + 'presenter.html'); await sleep(900);
  await proj.click('[data-count="4"]'); await sleep(600);
  await proj.keyboard.press('Enter'); await until(async () => (await scr()) === 'pick'); await sleep(500);
  await proj.click('[data-cat="知識題"]'); await sleep(400); await proj.click(`[data-single="${KEY}"]`);
  await until(async () => (await scr()) === 'intro', 30000); await sleep(600);
  await proj.keyboard.press('PageDown'); await until(async () => (await scr()) === 'q'); await sleep(2500);

  // 手機主持人按鈕：每個子元素都在按鈕範圍內
  const buttons = () => host.evaluate(() => [...document.querySelectorAll('#host .hb')].map((b) => {
    const r = b.getBoundingClientRect();
    const out = [...b.children].filter((c) => { const x = c.getBoundingClientRect(); return x.height && (x.top < r.top - 0.5 || x.bottom > r.bottom + 0.5 || x.left < r.left - 0.5 || x.right > r.right + 0.5 || c.scrollWidth > c.clientWidth + 1); });
    return { text: b.innerText.replace(/\s+/g, ' ').slice(0, 30), h: Math.round(r.height), out: out.length };
  }));
  const hostCheck = async (tag) => { const l = await buttons(); ok(`手機 ${tag}：按鈕內容都在按鈕內 ${l.map((b) => b.h).join()}`, l.length && l.every((b) => !b.out), l); };

  // 公布名稱／標籤的範圍
  const measure = () => proj.evaluate(() => {
    const bad = [], R = (e) => e.getBoundingClientRect();
    const inside = (e, box, what) => { const a = R(e), b = R(box); if (a.left < b.left - 1 || a.right > b.right + 1 || a.top < b.top - 1 || a.bottom > b.bottom + 1) bad.push(`${what} 超出 ${[a.left, a.right, a.top, a.bottom].map(Math.round)} / ${[b.left, b.right, b.top, b.bottom].map(Math.round)}`); };
    const body = document.getElementById('qbody'), stage = document.getElementById('stage');
    const names = body.querySelectorAll('.br-ans b, .e-banner b, .pt-ans b, .od-label');
    names.forEach((n) => {
      const box = n.classList.contains('od-label') ? n.closest('.opt') : n.parentElement;
      inside(n, box, n.textContent); inside(n, stage, n.textContent);
      n.querySelectorAll('.w').forEach((w) => { const a = R(w), b = R(n); if (a.left < b.left - 1 || a.right > b.right + 1) bad.push(w.textContent + ' 左右超出 ' + [a.left, a.right, b.left, b.right].map(Math.round)); });
      if (n.scrollWidth > n.clientWidth + 1) bad.push(`${n.textContent} 被裁 ${n.scrollWidth}>${n.clientWidth}`);
    });
    const ans = body.querySelector('.br-ans'); if (ans) [...ans.children].forEach((c) => inside(c, ans, '品牌答案區 ' + c.tagName));
    const bn = body.querySelector('.e-banner:not(.in-box)'); if (bn) inside(bn, bn.parentElement, '答案框');
    return { bad, n: names.length, fs: [...names].map((n) => getComputedStyle(n).fontSize) };
  });

  for (let i = 0; i < IDS.length; i++) {
    const id = IDS[i];
    if (id === 'cold-931') { await shot(host, 9, '手機聽歌開始作答按鈕'); await hostCheck('聽歌選擇題'); for (const [w, h] of [[360, 780], [375, 667]]) { await host.setViewportSize({ width: w, height: h }); await sleep(300); await hostCheck(`聽歌選擇題 ${w}×${h}`); } await host.setViewportSize({ width: 390, height: 844 }); }
    if (id === 'brand-006-brand') { await shot(host, 11, '手機一般按鈕_對照'); await hostCheck('品牌題'); }
    for (let k = 0; k < 30 && !(await revealed()); k++) { await proj.keyboard.press('PageDown'); await sleep(900); }
    await sleep(2600);
    if (id !== 'cold-931') { const m = await measure(); ok(`公布 ${id}：名稱完整在容器內（${m.fs.join()}）`, m.n && !m.bad.length, m); }
    if (SHOTS[id]) await shot(proj, ...SHOTS[id]);
    if (i < IDS.length - 1) {
      for (let k = 0; k < 8 && (await revealed()); k++) { await proj.keyboard.press('PageDown'); await sleep(1500); }
      await sleep(1500);
    }
  }
  ok('沒有程式錯誤', !errors.length, errors);
  await browser.close();
  console.log(`\n通過 ${results.filter(Boolean).length}／${results.length}`);
  process.exit(results.every(Boolean) ? 0 : 1);
})();
