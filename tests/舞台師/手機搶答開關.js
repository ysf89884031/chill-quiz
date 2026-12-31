// ⚙「手機搶答」開關（老大 2026-12-28）：投影（1280×720）＋主持人手機＋3 支組手機（390×844），透過連線程式真的互傳。
// 關掉＝搶答題（文字、素材）改舉手、主持人按組別加分；選擇、是非、排順序照樣用手機。假題目與假關卡只放在測試瀏覽器裡，不改題庫檔。
// 前置：python3 -I server/chill_server.py --no-browser --ip 127.0.0.1 &
// 用法：NODE_PATH=/opt/node-tools/node_modules BASE=http://127.0.0.1:8800/ node tests/舞台師/手機搶答開關.js　（SHOT=資料夾 存截圖）
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const lib = require('./選關');
const BASE = process.env.BASE || `http://localhost:${process.env.PORT || 8800}/`;
const SHOT = process.env.SHOT || '';
const ROOT = path.join(__dirname, '..', '..');
if (SHOT) fs.mkdirSync(SHOT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [], errors = [];
const ok = (name, cond, extra) => { results.push(!!cond); console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? '  ' + JSON.stringify(extra) : '')); };
async function until(fn, ms = 8000, step = 50) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await sleep(step); } return false; }

const base = (id, o) => Object.assign({ id, level: 1, domain: '生活常識', play: '知識問答', tags: ['#生活'] }, o);
const QS = [
  base('cold-901', { type: 'open', question: '世界上最高的山是哪一座？', answer: '聖母峰' }),
  base('cold-902', { type: 'choice', question: '飛機餐吃起來沒味道，主要原因是什麼？', answer: '機艙低壓又乾燥', wrong: ['餐盒密封改變氣味', '廚師刻意少放鹽', '高空輻射破壞調味'] }),
  base('cold-903', { type: 'open', play: '猜歌名', question: { text: '這是哪一首歌？', audio: 'bzimg/song.wav' }, answer: '測試歌名' }),
  base('cold-904', { type: 'truefalse', question: '香蕉是長在「樹」上的水果。', answer: false }),
  base('cold-905', { type: 'order', question: '這四部動畫，依開播先後排出順序', order: ['原子小金剛', '機動戰士鋼彈', '七龍珠', '鬼滅之刃'], hint: '最早的先按' }),
  base('cold-906', { type: 'open', question: '3 Pin 插頭中，圓形（最粗）的那根端子是接什麼的？', answer: '地線' }),
  base('cold-907', { type: 'open', question: '一年有幾個月？', answer: '十二個月' }),
  base('cold-908', { type: 'open', question: '一週有幾天？', answer: '七天' }),   // 單玩清單要 8 題以上才列出
];
const KEY = 'zz-buzzsw';
function wav(sec) {
  const rate = 8000, n = rate * sec, b = Buffer.alloc(44 + n);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate, 28); b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34); b.write('data', 36); b.writeUInt32LE(n, 40);
  for (let i = 0; i < n; i++) b[44 + i] = 128 + Math.round(20 * Math.sin(i / 3));
  return b;
}
async function install(c) {
  await c.route('**/bank/rounds.json*', (r) => {
    const d = JSON.parse(fs.readFileSync(path.join(ROOT, 'bank/rounds.json'), 'utf8'));
    d.freeRounds = [{ key: KEY, name: '開關測試關卡', category: '知識題', topic: '冷知識', ids: QS.map((q) => q.id) }].concat(d.freeRounds || []);
    r.fulfill({ contentType: 'application/json', body: JSON.stringify(d) });
  });
  await c.route(/\/bank\/cold\.js(\?|$)/, (r) => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(ROOT, 'bank/cold.js'), 'utf8') + `\n;window.QUIZ.addQuestions('cold', ${JSON.stringify(QS)});` }));
  await c.route('**/bzimg/*', (r) => r.fulfill({ contentType: 'audio/wav', body: wav(12) }));
}

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
  const mk = async (w, h, tag) => {
    const c = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: SHOT ? 2 : 1, serviceWorkers: 'block' });
    await install(c);
    const p = await c.newPage();
    p.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource.*404|ERR_ABORTED/.test(m.text() + m.location().url)) errors.push(`[${tag}] ${m.text()}`); });
    p.on('pageerror', (e) => errors.push(`[${tag}] pageerror ${e.message}`));
    return p;
  };
  const shot = async (p, n) => { if (SHOT) await p.screenshot({ path: path.join(SHOT, n + '.png') }); };
  const proj = await mk(1280, 720, '投影'), host = await mk(390, 844, '主持人'), phones = [];
  const scr = () => proj.evaluate(() => document.getElementById('stage').dataset.screen);
  const revealed = () => proj.evaluate(() => document.getElementById('stage').classList.contains('is-revealed'));
  const hostTxt = () => host.evaluate(() => document.getElementById('host').innerText.replace(/\s+/g, ' '));
  const phoneTxt = (i = 0) => phones[i].evaluate(() => document.getElementById('body').innerText.replace(/\s+/g, ' ').trim());
  const st = (i = 0) => phones[i].evaluate(() => window.__team.state);
  const saved = () => proj.evaluate(() => JSON.parse(localStorage.getItem('chillquiz.game')));
  const scores = async () => (await saved()).teams.map((t) => t.score);
  const has = (s) => host.$(s).then((e) => !!e);
  const press = async (ms = 800) => { await host.keyboard.press('PageDown'); await sleep(ms); };
  const qi = async () => (await saved()).qi;
  const toNext = async () => { const n = await qi(); for (let i = 0; i < 8 && !(await revealed()); i++) await press(1200); await sleep(1000); await press(1300); if ((await qi()) === n) await press(1300); return (await qi()) === n + 1; };   // 舉手題沒人加分時，第一下只提醒
  const toggle = async (want) => {   // 投影按 o 開 ⚙，切開關再關掉
    await proj.keyboard.press('o'); await proj.waitForSelector('#f-phoneBuzz-on');
    await proj.setChecked('#f-phoneBuzz-on', want); await proj.click('[data-act="closeov"]'); await sleep(900);
  };

  await proj.goto(BASE + 'index.html'); await proj.evaluate(() => localStorage.clear()); await proj.reload();
  await proj.waitForSelector('[data-act="start"]'); await lib.opened(proj); await sleep(3200);
  await proj.keyboard.press('o'); await proj.waitForSelector('#f-phoneBuzz-on');
  ok('⚙「手機搶答」預設開', await proj.isChecked('#f-phoneBuzz-on'));
  await proj.selectOption('#scope', { index: 1 }); await sleep(300);
  ok('主題範圍也看得到這個開關、可以改', await proj.isEnabled('#f-phoneBuzz-on'));
  await proj.uncheck('#f-phoneBuzz-on'); await sleep(200);
  ok('在主題範圍關掉 → 寫進全域', await proj.evaluate(() => window.QUIZ.getSettings().global.phoneBuzz.on === false));
  await proj.selectOption('#scope', 'global'); await sleep(300);
  await proj.evaluate(() => document.querySelector('#f-phoneBuzz-on').scrollIntoView({ block: 'center' })); await sleep(300);
  await shot(proj, '01_設定開關');
  await proj.click('[data-act="closeov"]'); await sleep(300);

  await proj.click('[data-act="start"]'); await until(async () => (await scr()) === 'teams'); await sleep(400);
  await host.goto(BASE + 'presenter.html'); await sleep(900);
  for (let i = 0; i < 3; i++) { const p = await mk(390, 844, '組' + (i + 1)); await p.goto(BASE + 'team.html'); phones.push(p); await p.waitForSelector(`[data-t="${i}"]`); await p.click(`[data-t="${i}"]`); }
  await until(() => phones[2].evaluate(() => window.__team.offset !== null), 5000); await sleep(1200);
  await proj.keyboard.press('Enter'); await until(async () => (await scr()) === 'pick'); await sleep(500);
  await proj.click('[data-cat="知識題"]'); await sleep(600);
  await proj.click(`[data-single="${KEY}"]`);
  await until(async () => (await scr()) === 'intro', 30000); await sleep(600);
  await proj.keyboard.press('PageDown'); await until(async () => (await scr()) === 'q'); await sleep(1500);

  console.log('\n== 開關關掉');
  const manual = async (name) => {
    const t = await hostTxt();
    ok(`${name}：主持人手機有組別加分卡、標「舉手搶答」、沒有手機搶答按鈕`, (await has('.tcards')) && /正確答案｜這題舉手搶答/.test(t) && !(await has('[data-cmd="buzzStart"]')), t.slice(0, 120));
    const txt = await Promise.all([0, 1, 2].map(phoneTxt));
    ok(`${name}：各組手機顯示舉手說明、沒有搶鈕`, txt.every((x) => /舉手搶答.*看主持人/.test(x)) && !(await phones[0].$('#big')), txt[0]);
  };
  await manual('文字搶答');
  await shot(host, '02_主持人_搶答題_關'); await shot(phones[0], '03_組手機_搶答題_關'); await shot(proj, '04_投影_搶答題_關');
  const s0 = await scores();
  await proj.keyboard.press('1'); await sleep(600);
  const s1 = await scores();
  ok('文字搶答：投影按數字鍵 1 → 第 1 組加分', s1[0] > s0[0] && s1[1] === s0[1], [s0, s1]);
  await host.click('[data-score="1"][data-sign="1"]'); await sleep(700);
  const s2 = await scores();
  ok('文字搶答：主持人手機點組別卡 → 第 2 組加分', s2[1] > s1[1], [s1, s2]);
  await press(600);   // 開始倒數（舉手版：3、2、1）
  ok('文字搶答：下一步不會啟動手機搶答', (await st()).phase === 'idle' && !(await st()).bid, (await st()).phase);
  await sleep(3500);
  for (let i = 0; i < 3 && !(await revealed()); i++) await press(900);
  ok('文字搶答：下一步公布，各組手機顯示「這題結束了」', (await revealed()) && /這題結束了/.test(await phoneTxt()), await phoneTxt());
  ok('換到下一題（選擇題）', await toNext());

  /* 選擇題：照樣手機作答、自動計分 */
  const pickQ = async (name) => {
    for (let i = 0; i < 3 && !(await has('[data-cmd="buzzStart"]')) && !(await lib.answering(host)); i++) await press(500);
    ok(`${name}：關掉時主持人仍是「開始作答」`, await has('[data-cmd="buzzStart"]'), await hostTxt());
    await lib.startAns(host); await until(async () => (await st()).phase === 'pick', 4000);
    await until(async () => phones[0].$('[data-k="0"]:not([disabled])').then(Boolean), 4000);
    ok(`${name}：各組手機出現選項按鈕`, !!(await phones[0].$('[data-k="0"]:not([disabled])')), await phoneTxt());
  };
  await pickQ('選擇題');
  await shot(phones[0], '05_選擇題_組手機_關'); await shot(host, '05b_選擇題_主持人_關'); await shot(proj, '05c_選擇題_投影_關');
  const a0 = await scores();
  const right = await proj.evaluate(() => [...document.querySelectorAll('#qbody .opt')].findIndex((o) => o.textContent.includes('機艙低壓又乾燥')));
  await phones[0].click(`[data-k="${right}"]`); await phones[1].click(`[data-k="${(right + 1) % 4}"]`); await phones[2].click(`[data-k="${right}"]`);
  await until(revealed, 14000); await sleep(900);
  const a1 = await scores();
  ok('選擇題：答對的組自動加分、答錯的不加', right >= 0 && a1[0] > a0[0] && a1[1] === a0[1] && a1[2] > a0[2], [right, a0, a1]);
  ok('換到下一題（素材搶答）', await toNext());

  /* 素材搶答 */
  await manual('素材搶答（播放前）');
  await press(2000);
  await manual('素材搶答（播放中）');
  ok('素材搶答：素材照樣播放、沒有開放手機搶答', await proj.evaluate(() => document.getElementById('qbody').classList.contains('playing')) && !(await st()).bid);
  ok('換到下一題（是非題）', await toNext());
  await pickQ('是非題');
  await until(revealed, 12000);
  ok('換到下一題（排順序）', await toNext());
  for (let i = 0; i < 3 && !(await has('[data-cmd="buzzStart"]')) && !(await lib.answering(host)); i++) await press(500);
  await lib.startAns(host);
  ok('排順序：關掉時各組手機照樣按順序', await until(async () => phones[0].$('[data-od="0"]:not([disabled])').then(Boolean), 4000));
  for (const p of phones) { for (let k = 0; k < 4; k++) { await p.click(`[data-od="${k}"]`); await sleep(120); } await p.click('[data-od="send"]'); }
  ok('排順序：收齊自動公布', await until(revealed, 8000));
  ok('換到下一題（文字搶答）', await toNext());

  console.log('\n== 比賽中打開');
  await manual('打開前');
  await toggle(true);
  ok('打開後：主持人手機恢復「開始倒數」手機搶答、沒有組別卡', (await has('[data-cmd="buzzStart"]')) && !(await has('.tcards')) && !/舉手/.test(await hostTxt()), await hostTxt());
  ok('打開後：各組手機不再顯示舉手說明', !/舉手/.test(await phoneTxt()), await phoneTxt());
  await host.click('[data-cmd="buzzStart"]'); await until(async () => (await st()).phase === 'cd', 3000);
  ok('打開後：3、2、1，各組手機出現搶鈕', !!(await phones[0].$('#big')));

  console.log('\n== 搶答進行中關掉：這一題照手機流程做完');
  await toggle(false);
  const m = await st();
  ok('關掉後這一題的手機搶答還在', !!m.bid && ['cd', 'wait'].includes(m.phase) && !!(await phones[0].$('#big')) && !(await has('.tcards')), m.phase);
  await until(async () => (await st()).phase === 'wait', 5000); await sleep(200);
  await phones[1].click('#big');
  await until(async () => (await st()).phase === 'ans', 8000); await sleep(600);
  const b0 = await scores();
  await host.click('[data-cmd="buzzJudge"][data-arg="ok"]'); await sleep(1000);
  const b1 = await scores();
  ok('主持人按「答對」照樣加分、公布', b1[1] > b0[1] && (await revealed()), [b0, b1]);
  ok('換到下一題（文字搶答）', await toNext());
  await manual('下一題起生效');

  console.log('\n== 打開後取消搶答再關掉 → 立刻改手動');
  await toggle(true);
  await host.click('[data-cmd="buzzStart"]'); await until(async () => (await st()).phase === 'cd', 3000);
  await toggle(false);
  await host.click('[data-cmd="buzzCancel"]'); await sleep(1200);
  await manual('取消搶答後');

  ok('沒有程式錯誤', !errors.length, errors);
  console.log(`\n通過 ${results.filter(Boolean).length}／失敗 ${results.filter((x) => !x).length}`);
  await browser.close();
  process.exit(results.every(Boolean) ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(2); });
