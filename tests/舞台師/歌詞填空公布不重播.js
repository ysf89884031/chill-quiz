// 歌詞填空（版型 J）公布答案時不重播音樂（2026-12-18 老大）實測。
// 流程：單題預覽 ksong-494 → 下一步（播到空格前停下）→ 等停下 → 下一步（公布）→ 確認沒有聲音在播、答案已填入；（2026-12-21 舊題 ksong-056 已刪，改用 ksong-494 汪蘇瀧〈有點甜〉）
// 另測「播放中就直接公布」也會停掉聲音；最後按 L 確認手動仍可從頭播。
// 用法：python3 -m http.server 8765 &；NODE_PATH=$(npm root -g) node tests/舞台師/歌詞填空公布不重播.js
const { chromium } = require('playwright');
require('./選關');   // 團存檔：開頁自動選測試存檔
const BASE = 'http://localhost:8765/', ID = 'ksong-494';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (n, c, x) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined ? '  ' + JSON.stringify(x) : '')); };
const errors = [];
// 記下頁面上所有音訊元素（包含沒有放進畫面的 new Audio()）
const HOOK = () => {
  window.__au = [];
  const A = window.Audio;
  window.Audio = function (src) { const a = new A(src); window.__au.push(a); return a; };
  window.Audio.prototype = A.prototype;
};
const state = () => {
  const playing = (window.__au || []).filter((a) => !a.paused && !a.ended).map((a) => a.src.split('/').pop());
  const body = document.querySelector('#qbody');
  const st = body && body.querySelector('.g-status');
  const filled = !!(body && (body.classList.contains('j-filled') || body.querySelector('.j-filled')));
  return { playing, filled, status: st ? st.textContent : '', hasJ: !!(body && body.querySelector('.j-lyrics')) };
};
async function open(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
  await ctx.addInitScript(HOOK);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(BASE + `index.html?preview=${ID}`);
  await sleep(2500);
  return { ctx, p };
}
(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  // 一、停在空格後才公布
  let { ctx, p } = await open(browser);
  let s = await p.evaluate(state);
  ok('題目是歌詞填空畫面', s.hasJ, s);
  await p.keyboard.press('ArrowRight'); await sleep(1200);
  s = await p.evaluate(state);
  ok('第一步：開始播放', s.playing.length === 1, s);
  await sleep(13000);   // ksong-494 從 1.0 秒播到空格前 12.7 秒停
  s = await p.evaluate(state);
  ok('播到空格前停下', s.playing.length === 0 && /空格前/.test(s.status), s);
  await p.keyboard.press('ArrowRight'); await sleep(4300);   // 文字搶答第 3 下：3、2、1 蓋章（沒手機）
  await p.keyboard.press('ArrowRight'); await sleep(2500);
  s = await p.evaluate(state);
  ok('公布：沒有任何聲音在播', s.playing.length === 0, s);
  ok('公布：答案已填入空格', s.filled, s);
  ok('公布：狀態文字提示按 L 播放', /已公布答案/.test(s.status), s);
  await p.keyboard.press('l'); await sleep(1000);
  s = await p.evaluate(state);
  ok('公布後按 L 仍可手動從頭播', s.playing.length === 1, s);
  await ctx.close();
  // 二、播放中就直接公布
  ({ ctx, p } = await open(browser));
  await p.keyboard.press('ArrowRight'); await sleep(1500);
  await p.keyboard.press('ArrowRight'); await sleep(4300);
  await p.keyboard.press('ArrowRight'); await sleep(2000);
  s = await p.evaluate(state);
  ok('播放中直接公布：聲音被停掉', s.playing.length === 0, s);
  ok('播放中直接公布：答案已填入', s.filled, s);
  await ctx.close();
  await browser.close();
  ok('頁面沒有程式錯誤', !errors.length, errors);
  console.log(`\n通過 ${pass}，失敗 ${fail}`);
  process.exit(fail ? 1 : 0);
})();
