// 念題判斷：是非／選擇／排順序的蓋章由誰控制（老大 2026-12-31「如果題目是需要主持人念的，則蓋章由主持人控制」「文字8字內(含)判斷為不用念」「選擇排序的選項已所有字總和計算」）。
// 題目在 8 字內、且所有選項加起來也在 8 字內（不算標點空白；是非題只看題目；圖片選項不算字）＝出選項 1 秒後自動蓋章；否則停住，主持人按下一步才蓋章。
// 假題目與假關卡只放在測試瀏覽器裡，不改 bank/。
// 前置：python3 -I server/chill_server.py --no-browser --ip 127.0.0.1 &
// 用法：NODE_PATH=/opt/node-tools/node_modules BASE=http://127.0.0.1:8800/ node tests/舞台師/念題判斷.js
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const lib = require('./選關');
const BASE = process.env.BASE || `http://localhost:${process.env.PORT || 8800}/`;
const ROOT = path.join(__dirname, '..', '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [], errors = [];
const ok = (name, cond, extra) => { results.push(!!cond); console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond || extra === undefined ? '' : '  ' + JSON.stringify(extra))); };
async function until(fn, ms = 8000, step = 50) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await sleep(step); } return false; }

const base = (id, o) => Object.assign({ id, level: 1, domain: '生活常識', play: '知識問答', tags: ['#生活'] }, o);
const pic = (n) => ({ image: `bzimg/${n}.svg` });
const QS = [   // [題目, 是否要主持人念, 說明]
  [base('cold-951', { type: 'choice', question: '哪個行星最大？', answer: '木星', wrong: ['土星', '火星', '金星'] }), false, '選擇題：題目 6 字、選項總和 8 字'],
  [base('cold-952', { type: 'choice', question: '「一二三四」五六七八？', answer: '一二三四', wrong: ['甲甲', '乙', '丙'] }), false, '選擇題：題目、選項總和都剛好 8 字（標點不算）'],
  [base('cold-953', { type: 'choice', question: '一二三四五六七八九', answer: '甲', wrong: ['乙', '丙', '丁'] }), true, '選擇題：題目 9 字'],
  [base('cold-954', { type: 'choice', question: '哪一個？', answer: '甲甲甲', wrong: ['乙乙', '丙丙', '丁丁'] }), true, '選擇題：每個選項都短、總和 9 字'],
  [base('cold-955', { type: 'choice', question: '哪一張圖？', answer: pic('a'), wrong: [pic('b'), pic('c'), pic('d')] }), false, '選擇題：圖片選項'],
  [base('cold-956', { type: 'truefalse', question: '香蕉是水果', answer: true }), false, '是非題：8 字內'],
  [base('cold-957', { type: 'truefalse', question: '香蕉是長在樹上的水果', answer: false }), true, '是非題：超過 8 字'],
  [base('cold-958', { type: 'order', question: '依先後排序', order: ['一二', '三四', '五六', '七八'] }), false, '排順序：項目總和剛好 8 字'],
  [base('cold-959', { type: 'order', question: '依先後排序', order: ['一二', '三四', '五六', '七八九'] }), true, '排順序：項目總和 9 字'],
  [base('cold-960', { type: 'choice', question: '墊數', answer: '甲', wrong: ['乙', '丙', '丁'] }), false, '墊數'],
];
const KEY = 'zz-stamp';
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><rect width="600" height="600" fill="#35507a"/></svg>';
async function install(c) {
  await c.route('**/bank/rounds.json*', (r) => {
    const d = JSON.parse(fs.readFileSync(path.join(ROOT, 'bank/rounds.json'), 'utf8'));
    d.freeRounds = [{ key: KEY, name: '蓋章控制測試', category: '知識題', topic: '冷知識', ids: QS.map((x) => x[0].id) }].concat(d.freeRounds || []);
    r.fulfill({ contentType: 'application/json', body: JSON.stringify(d) });
  });
  await c.route(/\/bank\/cold\.js(\?|$)/, (r) => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(ROOT, 'bank/cold.js'), 'utf8') + `\n;window.QUIZ.addQuestions('cold', ${JSON.stringify(QS.map((x) => x[0]))});` }));
  await c.route('**/bzimg/*', (r) => r.fulfill({ contentType: 'image/svg+xml', body: SVG }));
}

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
  let all = [];
  const mk = async (w, h, tag) => {
    const c = await browser.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block' }); all.push(c);
    await install(c);
    const p = await c.newPage();
    p.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource.*404|ERR_ABORTED/.test(m.text() + m.location().url)) errors.push(`[${tag}] ${m.text()}`); });
    p.on('pageerror', (e) => errors.push(`[${tag}] pageerror ${e.message}`));
    return p;
  };
  for (const nPhones of [0, 2]) {
    const L = nPhones ? '有手機' : '沒手機';
    console.log(`\n== ${L}`);
    for (const c of all.splice(0)) await c.close();
    const proj = await mk(1920, 1080, '投影'), host = await mk(390, 844, '主持人'), phones = [];
    const scr = () => proj.evaluate(() => document.getElementById('stage').dataset.screen);
    const look = () => proj.evaluate(() => ({ stamp: (document.querySelector('.stamp b') || {}).textContent || '', revealed: document.getElementById('stage').classList.contains('is-revealed'), opts: !document.querySelector('#qbody.opts-off') && (!!document.querySelector('#qbody .tf') || !!document.querySelector('#qbody .opt.in')) }));
    const btns = () => host.evaluate(() => [...document.querySelectorAll('#host .hb b')].map((b) => b.textContent));
    await proj.goto(BASE + 'index.html'); await proj.evaluate(() => localStorage.clear()); await proj.reload();
    await proj.waitForSelector('[data-act="start"]'); await lib.opened(proj); await proj.click('[data-act="start"]');
    await until(async () => (await scr()) === 'teams'); await sleep(400);
    await host.goto(BASE + 'presenter.html'); await sleep(900);
    for (let i = 0; i < nPhones; i++) { const p = await mk(390, 844, '組' + (i + 1)); await p.goto(BASE + 'team.html'); phones.push(p); await p.waitForSelector(`[data-t="${i}"]`); await p.click(`[data-t="${i}"]`); }
    if (!nPhones) await proj.click('[data-count="2"]');
    await sleep(1500);
    await proj.keyboard.press('Enter'); await until(async () => (await scr()) === 'pick'); await sleep(500);
    await proj.click('[data-cat="知識題"]'); await sleep(400); await proj.click(`[data-single="${KEY}"]`);
    await until(async () => (await scr()) === 'intro', 30000); await sleep(900);
    await proj.keyboard.press('PageDown'); await until(async () => (await scr()) === 'q');
    for (let i = 0; i < QS.length - 1; i++) {
      const [, byHost, label] = QS[i];
      if (i) { await proj.keyboard.press('j'); for (const d of String(i + 1)) await proj.keyboard.press(d); await proj.keyboard.press('Enter'); }
      await sleep(1600);
      await proj.keyboard.press('PageDown'); await sleep(450);
      let a = await look();
      ok(`${L} ${label}：第 1 下出選項、還沒蓋章`, a.opts && !a.stamp && !a.revealed, a);
      if (byHost) {
        await sleep(2000); a = await look();
        ok(`${L} ${label}：等 2.5 秒仍不蓋章`, !a.stamp && !a.revealed, a);
        ok(`${L} ${label}：主持人按鈕「開始作答（蓋章）」`, (await btns()).includes('開始作答（蓋章）'), await btns());
        await proj.keyboard.press('PageDown'); await sleep(200); a = await look();
        ok(`${L} ${label}：主持人按下一步才蓋章`, a.stamp === '開始作答！', a);
      } else ok(`${L} ${label}：不用按，1 秒後自動蓋章`, await until(async () => (await look()).stamp === '開始作答！', 1500), await look());
    }
  }
  ok('沒有主控台錯誤', !errors.length, errors.slice(0, 8));
  const fail = results.filter((r) => !r).length;
  console.log(`\n${results.length - fail}／${results.length} 通過`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
