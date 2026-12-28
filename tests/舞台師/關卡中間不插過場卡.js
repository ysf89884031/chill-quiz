// 關卡中間換作答方式不再插過場卡（老大 2026-12-21：「這種分頁都拿掉」，卡片選「只拿掉②」）。
// 檢查：混玩法關卡 jay1（周杰倫專場：歌名→填空→空耳）、classic1、western1 一路按 → 到關卡結束，
//       整關沒有任何過場卡（2026-12-23 開場卡也拿掉），中間換作答方式直接接下一題；第 4 題前不再出現「接下來 3 題／歌詞填空」。
// 用法：python3 -I tests/舞台師/range_server.py 8765 &；NODE_PATH=$(npm root -g) node tests/舞台師/關卡中間不插過場卡.js（PORT 可換埠）
const { chromium } = require('playwright');
require('./選關');   // 團存檔：開頁自動選測試存檔
const BASE = `http://localhost:${process.env.PORT || 8765}/`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (n, c, x) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined ? '  ' + JSON.stringify(x) : '')); };
const errors = [];
async function walk(browser, key) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { HTMLMediaElement.prototype.play = function () { return Promise.resolve(); }; });   // 不真的播聲音，加快走完整關
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(key + '：' + e.message));
  await p.goto(BASE + `index.html?preview=round:${key}`);
  await sleep(2000);
  const seq = [];
  for (let k = 0; k < 120; k++) {
    const st = await p.evaluate(() => {
      const s = document.querySelector('#stage'); const m = (document.querySelector('#stage').innerText.match(/Q(\d+)\s*\/\s*(\d+)/) || []);
      return { screen: s.dataset.screen, q: m[1] ? +m[1] : null, text: s.innerText.slice(0, 60).replace(/\s+/g, ' ') };
    });
    const last = seq[seq.length - 1];
    if (!last || last.screen !== st.screen || last.q !== st.q) seq.push(st);
    if (!['intro', 'gap', 'q', 'material'].includes(st.screen)) break;
    await p.keyboard.press('ArrowRight'); await sleep(250);
  }
  await ctx.close();
  return seq;
}
(async () => {
  const browser = await chromium.launch();
  // classic1、western1 已改名：改挑現在題組裡的混玩法音樂關（猜歌名→猜歌手→歌詞填空），照 rounds.json 現況挑、不寫死
  const { most } = require('./選關');
  for (const key of ['jay1', most('猜歌手'), most('歌詞填空')]) {
    const seq = await walk(browser, key);
    while (seq.length && seq[0].screen === 'intro') seq.shift();   // 關卡介紹頁不算過場卡
    const gaps = seq.map((x, i) => ({ x, i })).filter((o) => o.x.screen === 'gap');
    const qs = [...new Set(seq.filter((x) => x.screen === 'q').map((x) => x.q))];
    ok(`${key}：標題頁之後直接第 1 題（2026-12-23 拿掉說明頁）`, seq[0] && seq[0].screen === 'q', seq[0]);
    ok(`${key}：中間沒有過場卡`, gaps.length === 0, gaps.map((o) => o.x.text));
    ok(`${key}：10 題都走過`, qs.length === 10, qs);
  }
  ok('頁面沒有程式錯誤', !errors.length, errors);
  await browser.close();
  console.log(`\n通過 ${pass}，失敗 ${fail}`);
  process.exit(fail ? 1 : 0);
})();
