// 圖片展示方式只留三種（老大 2026-12-19）：全圖（swap，沒有效果）、馬賽克（mosaic）、放大縮小（zoom）；滑動、遮罩、轉向取消，舊名稱自動換算
// （放大拉遠、滑動→放大縮小；遮罩、轉向→馬賽克；猜台詞的遮罩→全圖，名稱與換算照 inbox/產出/2026-12-19_中二命題員_出題資料格式/方案.md 第三節）。
// 檢查：①所有素材卡展開的題目不再出現 pan／tiles／rotate（猜台詞的 mask＝全圖）②舊名稱換算正確、題目沒有消失
// ③猜台詞只允許全圖、馬賽克。（2026-12-19 素材卡改版後：真實卡的展示方式改由素材卡決定，畫面檢查改在 tests/舞台師/素材卡改版.js、樣本頁.js）
// 用法：python3 -m http.server 8765 &；NODE_PATH=$(npm root -g) node tests/舞台師/展示方式三種.js
const { chromium } = require('playwright');
require('./選關');   // 團存檔：開頁自動選測試存檔
const path = require('path');
const SHOT = path.join(__dirname, '..', '..', 'inbox', '產出', '2026-12-19_浮誇舞台師_展示方式三種', '截圖');
const BASE = `http://localhost:${process.env.PORT || 8765}/`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (n, c, x) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined ? '  ' + JSON.stringify(x) : '')); };
const errors = [];
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(BASE + 'index.html'); await sleep(2500);
  const r = await p.evaluate(() => {
    const Q = window.QUIZ, out = { shows: Object.keys(Q.SHOWS), bad: [], ids: [], quote: [] };
    for (const k in Q.elements) Q.elements[k].forEach((el) => Q.expandElement(el).forEach((q) => {
      out.ids.push(q.id);
      const fx = q.effects || [];
      if (fx.some((e) => ['pan', 'tiles', 'rotate'].includes(e) || (e === 'mask' && q.type !== 'fill'))) out.bad.push([q.id, fx]);
      if (q.play === '猜台詞' || q.play === '台詞填空') out.quote.push([q.id, fx]);
    }));
    out.empty = Q.showsOf({ shows: { 猜人物: [] } }, '猜人物');
    out.conv = [Q.showsOf({ shows: { 猜人物: ['放大拉遠', '滑動', '遮罩', '轉向', '馬賽克'] } }, '猜人物'), Q.showsOf({ shows: { 猜台詞: ['遮罩'] } }, '猜台詞'),
      Q.showsOf({ shows: { 猜台詞: ['滑動'] } }, '猜台詞'), Q.showsOf({}, '猜台詞'), Q.showsOf({}, '猜物品'), Q.showsOf({ shows: { 猜人物: ['全圖'] } }, '猜人物')];
    return out;
  });
  ok('展示方式只剩三種', r.shows.join() === '全圖,馬賽克,放大縮小', r.shows);
  ok('舊名稱換算：放大拉遠、滑動→放大縮小，遮罩、轉向→馬賽克，不重複', r.conv[0].join() === '放大縮小,馬賽克', r.conv[0]);
  ok('猜台詞的遮罩→全圖', r.conv[1].join() === '全圖', r.conv[1]);
  ok('猜台詞換算後不允許（滑動→放大縮小）→ 用預設全圖', r.conv[2].join() === '全圖', r.conv[2]);
  ok('預設：猜台詞＝全圖、猜物品＝放大縮小＋馬賽克', r.conv[3].join() === '全圖' && r.conv[4].join() === '放大縮小,馬賽克', [r.conv[3], r.conv[4]]);
  ok('全圖可以勾選', r.conv[5].join() === '全圖', r.conv[5]);
  ok('所有素材卡題目沒有滑動／遮罩／轉向', r.bad.length === 0, r.bad.slice(0, 5));
  ok('空陣列（不出這種提問）照舊不出題', r.empty.length === 0, r.empty);
  await browser.close();
  ok('頁面沒有程式錯誤', !errors.length, errors);
  console.log(`\n通過 ${pass}，失敗 ${fail}`);
  process.exit(fail ? 1 : 0);
})();
