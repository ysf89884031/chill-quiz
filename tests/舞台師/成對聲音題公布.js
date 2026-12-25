// 題目／答案成對的聲音題（猜歌名、猜歌手，版型 G）公布時播自己的答案片段，不去找同一首歌別題的副歌（2026-12-18 偏執素材控轉老大指示）。
// 2026-12-21 音樂改成一歌一題（中二命題員），改用題庫實際資料：ksong-044 伍思凱〈特別的愛給特別的你〉answer 本身就有答案片段（M-0128-02）。
// 另測：沒有答案片段的題（ksong-107 伍佰〈挪威的森林〉猜歌手，answer 是字串）公布不會亂播別的聲音。
// 用法：python3 -I tests/舞台師/range_server.py 8765 &（要能跳秒）；NODE_PATH=$(npm root -g) node tests/舞台師/成對聲音題公布.js（PORT 可換埠）
const { chromium } = require('playwright');
require('./選關');   // 團存檔：開頁自動選測試存檔
const BASE = `http://localhost:${process.env.PORT || 8765}/`, ID = 'ksong-044';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (n, c, x) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined ? '  ' + JSON.stringify(x) : '')); };
const errors = [];
const HOOK = () => {
  window.__au = [];
  const A = window.Audio;
  window.Audio = function (src) { const a = new A(src); window.__au.push(a); return a; };
  window.Audio.prototype = A.prototype;
};
const state = () => {
  const body = document.querySelector('#qbody'), st = body && body.querySelector('.g-status');
  return {
    playing: (window.__au || []).filter((a) => !a.paused && !a.ended).map((a) => ({ f: a.src.split('/').pop(), t: Math.round(a.currentTime * 10) / 10 })),
    status: st ? st.textContent : '', chorus: !!(body && body.classList.contains('chorus-on')),
  };
};
async function open(browser, draft, id = ID) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
  await ctx.addInitScript(HOOK);
  if (draft) await ctx.addInitScript((d) => { localStorage.setItem('chill-editor-draft-v2', JSON.stringify(d)); }, { [ID]: draft });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(BASE + `index.html?preview=${id}`);
  await sleep(2500);
  return { ctx, p };
}
const files = (s) => s.playing.map((x) => x.f);
(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  // 一、成對題（題庫原樣）
  let { ctx, p } = await open(browser, null);
  await p.keyboard.press('ArrowRight'); await sleep(1200);
  let s = await p.evaluate(state);
  ok('成對題：第一步播題目片段 M-0128-01', files(s).join() === 'M-0128-01.mp3', s);
  await p.keyboard.press('ArrowRight'); await sleep(1500);
  s = await p.evaluate(state);
  ok('成對題：公布只播自己的答案片段 M-0128-02', files(s).join() === 'M-0128-02.mp3', s);
  ok('成對題：公布沒有切到副歌模式', !s.chorus && !/副歌/.test(s.status), s);
  ok('成對題：答案片段從 start 秒開始', s.playing[0] && s.playing[0].t >= 1 && s.playing[0].t < 4, s);
  await sleep(9500);
  s = await p.evaluate(state);
  ok('成對題：播到 end 停下', s.playing.length === 0, s);
  await p.keyboard.press('l'); await sleep(1200);
  s = await p.evaluate(state);
  ok('成對題：公布後按 L 重播答案片段', files(s).join() === 'M-0128-02.mp3' && !s.chorus, s);
  await ctx.close();
  // 二、沒有答案片段的題：公布不播別的聲音
  ({ ctx, p } = await open(browser, null, 'ksong-107'));
  await p.keyboard.press('ArrowRight'); await sleep(1200);
  s = await p.evaluate(state);
  ok('無答案片段題：第一步播題目片段 M-0135-01', files(s).join() === 'M-0135-01.mp3', s);
  await p.keyboard.press('ArrowRight'); await sleep(1500);
  s = await p.evaluate(state);
  ok('無答案片段題：公布沒有播別首歌、沒有副歌模式', !s.chorus && files(s).every((f) => f === 'M-0135-01.mp3'), s);
  await ctx.close();
  await browser.close();
  ok('頁面沒有程式錯誤', !errors.length, errors);
  console.log(`\n通過 ${pass}，失敗 ${fail}`);
  process.exit(fail ? 1 : 0);
})();
