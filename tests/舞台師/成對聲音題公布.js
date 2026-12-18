// 題目／答案成對的聲音題（猜歌名、猜歌手，版型 G）公布時播自己的答案片段，不去找同一首歌別題的副歌（2026-12-18 偏執素材控轉老大指示）。
// 不動題庫：用編輯頁草稿把 ksong-044（伍思凱〈特別的愛給特別的你〉前奏，同組 ksong-046 是副歌）的 answer 換成有 audio 的物件。
// 另測：沒有答案片段的舊題（ksong-044 原樣）公布時仍播同組副歌（舊功能不受影響）。
// 用法：python3 -I tests/舞台師/range_server.py 8765 &（要能跳秒，python3 -m http.server 不支援，片段起點會被忽略）；NODE_PATH=$(npm root -g) node tests/舞台師/成對聲音題公布.js
const { chromium } = require('playwright');
const BASE = 'http://localhost:8765/', ID = 'ksong-044';
const ANS = { audio: 'assets/audio/ksong/s10-3.mp3', start: 2, end: 9, text: '伍思凱〈特別的愛給特別的你〉' };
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
async function open(browser, draft) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
  await ctx.addInitScript(HOOK);
  if (draft) await ctx.addInitScript((d) => { localStorage.setItem('chill-editor-draft-v2', JSON.stringify(d)); }, { [ID]: draft });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(BASE + `index.html?preview=${ID}`);
  await sleep(2500);
  return { ctx, p };
}
const files = (s) => s.playing.map((x) => x.f);
(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  // 一、成對題
  let { ctx, p } = await open(browser, { answer: ANS });
  await p.keyboard.press('ArrowRight'); await sleep(1200);
  let s = await p.evaluate(state);
  ok('成對題：第一步播題目片段（前奏 s10-1）', files(s).join() === 's10-1.mp3', s);
  await p.keyboard.press('ArrowRight'); await sleep(1500);
  s = await p.evaluate(state);
  ok('成對題：公布只播自己的答案片段 s10-3', files(s).join() === 's10-3.mp3', s);
  ok('成對題：公布沒有切到副歌模式', !s.chorus && !/副歌/.test(s.status), s);
  ok('成對題：答案片段從 start 秒開始', s.playing[0] && s.playing[0].t >= 2 && s.playing[0].t < 5, s);
  await sleep(6500);
  s = await p.evaluate(state);
  ok('成對題：播到 end 停下', s.playing.length === 0, s);
  await p.keyboard.press('l'); await sleep(1200);
  s = await p.evaluate(state);
  ok('成對題：公布後按 L 重播答案片段', files(s).join() === 's10-3.mp3' && !s.chorus, s);
  await ctx.close();
  // 二、舊題（沒有答案片段）照舊播同組副歌
  ({ ctx, p } = await open(browser, null));
  await p.keyboard.press('ArrowRight'); await sleep(1200);
  await p.keyboard.press('ArrowRight'); await sleep(1500);
  s = await p.evaluate(state);
  ok('舊題：公布仍播同組副歌（s10-2）', files(s).join() === 's10-2.mp3' && s.chorus, s);
  await ctx.close();
  await browser.close();
  ok('頁面沒有程式錯誤', !errors.length, errors);
  console.log(`\n通過 ${pass}，失敗 ${fail}`);
  process.exit(fail ? 1 : 0);
})();
