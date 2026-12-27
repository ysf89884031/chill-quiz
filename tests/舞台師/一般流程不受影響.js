// 確認新規格（示範關預覽）沒有影響一般流程與版型展示頁：
//   1. 一般流程（不帶 preview 參數）：標題 → 分組 → 試玩示範關第 1 題，全程沒有載入 samples/demo/demo.js、#stage 沒有 spec2 class、
//      標頭仍是舊格式（Q01 / 09、怎麼答在標頭裡）；
//   2. 版型展示頁（templates.html）A、E（含公布）各截一張，和「改前」截圖（inbox/產出/2026-12-09_浮誇舞台師_畫面盤點/截圖/）逐像素比對。
// 用法：先 python3 -m http.server 8765，再 NODE_PATH=/opt/node-tools/node_modules node tests/舞台師/一般流程不受影響.js
// 截圖存到 inbox/產出/2026-12-09_浮誇舞台師_畫面盤點/截圖_一般流程比對/；比對用 python3（PIL）算差異比例，所以要有 python3 與 PIL
const { chromium } = require('playwright');
require('./選關');   // 團存檔：開頁自動選測試存檔
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { opened } = require('./選關');

const BASE = process.env.BASE || 'http://localhost:' + (process.env.PORT || 8765) + '/';
const DIR = path.join(__dirname, '..', '..', 'inbox', '產出', '2026-12-09_浮誇舞台師_畫面盤點');
const OUT = path.join(DIR, '截圖_一般流程比對');
fs.mkdirSync(OUT, { recursive: true });

const diff = (a, b) => {
  const py = `import sys\nfrom PIL import Image, ImageChops\nA=Image.open(sys.argv[1]).convert('RGB');B=Image.open(sys.argv[2]).convert('RGB')\nd=ImageChops.difference(A,B).convert('L').point(lambda v:255 if v>24 else 0)\nprint(round(sum(1 for v in d.getdata() if v)/ (A.size[0]*A.size[1])*100,3))`;
  return parseFloat(execFileSync('python3', ['-I', '-W', 'ignore', '-c', py, a, b]).toString());
};

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const errors = [], reqs = [];
  page.on('request', (r) => reqs.push(r.url()));
  page.on('console', (m) => { if (m.type() === 'error' && !/\/api\/info|404 \(File not found\)|favicon/.test(m.text() + m.location().url)) errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  const wait = (ms) => page.waitForTimeout(ms);
  const shot = async (name) => { const f = path.join(OUT, name + '.jpg'); await page.screenshot({ path: f, type: 'jpeg', quality: 82 }); return f; };
  const st = () => page.evaluate(() => ({ screen: document.getElementById('stage').dataset.screen, spec2: document.getElementById('stage').classList.contains('spec2'), demoRound: typeof window.QUIZ.DEMO_ROUND, demoTheme: !!window.QUIZ.themes.demo }));
  const res = { 一般流程: [], 比對: [] };

  // 1. 一般流程
  await page.goto(BASE + 'index.html'); await opened(page); await wait(300);   // 開啟後先等約 3 秒看有沒有別的投影頁，這段不收操作
  res.一般流程.push(await st());
  await page.click('[data-act="start"]'); await page.waitForSelector('[data-act="demo"]', { timeout: 8000 });
  res.一般流程.push(await st());
  await page.click('[data-act="demo"]'); await wait(1000);                 // 分組頁「試玩示範關」
  for (let i = 0; i < 20 && (await st()).screen !== 'q'; i++) { await page.keyboard.press('ArrowRight'); await wait(1200); }
  await wait(1500);
  const q1 = await page.evaluate(() => ({ screen: document.getElementById('stage').dataset.screen, no: (document.querySelector('.q-no') || {}).textContent, 有怎麼答在標頭: !!document.querySelector('.q-head .q-how'), 有不計分標籤: !!document.querySelector('.q-head .q-free'), 領域顯示: !!document.querySelector('.q-head .q-cat'), howline: !!document.querySelector('.q-howline'), 題目字級: document.querySelector('#qbody .q-text') ? getComputedStyle(document.querySelector('#qbody .q-text')).fontSize : null, spec2: document.getElementById('stage').classList.contains('spec2') }));
  res.一般流程.push(q1);
  await shot('一般流程_示範關第1題');
  res.載入demo_js = reqs.filter((u) => /demo\.js/.test(u));

  // 2. 版型展示頁 A、E 與「改前」截圖比對
  const gal = async (tpl, nth, name, beforeQ, beforeA) => {
    await page.goto(BASE + 'templates.html'); await wait(700);
    await page.click(`[data-gal="${tpl}"]`); await wait(1500);
    const f1 = await shot(name + '_題目');
    const d1 = fs.existsSync(beforeQ) ? diff(f1, beforeQ) : null;
    for (let k = 0; k < 8 && !(await page.evaluate(() => document.getElementById('stage').classList.contains('is-revealed'))); k++) { await page.keyboard.press('ArrowRight'); await wait(700); }
    await wait(2500);
    const f2 = await shot(name + '_公布');
    const d2 = fs.existsSync(beforeA) ? diff(f2, beforeA) : null;
    res.比對.push({ 版型: tpl, 題目差異像素比例: d1, 公布差異像素比例: d2, spec2: (await st()).spec2 });
  };
  await gal('A', 0, '版型A', path.join(DIR, '截圖', '版型A_題目.jpg'), path.join(DIR, '截圖', '版型A_公布.jpg'));
  await gal('E', 0, '版型E', path.join(DIR, '截圖', '版型E_題目.jpg'), path.join(DIR, '截圖', '版型E_公布.jpg'));

  console.log(JSON.stringify(res, null, 1));
  console.log('console 錯誤：', errors.length ? JSON.stringify(errors) : '無');
  const bad = res.一般流程.some((x) => x.spec2) || res.載入demo_js.length || res.比對.some((x) => x.spec2);
  console.log(bad ? '結果：有影響' : '結果：一般流程沒有載入 demo.js、沒有 spec2');
  await browser.close();
  process.exit(bad || errors.length ? 1 : 0);
})();
