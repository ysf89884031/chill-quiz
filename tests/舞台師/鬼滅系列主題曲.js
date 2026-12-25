// 鬼滅系列關卡 KMY（老大 2026-12-21）：第 1 題 anime-343 題目階段只播〈紅蓮華〉空耳片段（0.9～16.4 秒），主題曲不出聲；
// 公布時主題曲 KMY_gurenge.mp3 從頭整首播、循環（override music {"a":"play"}）。
// 用法：python3 -I tests/舞台師/range_server.py 8765 &；NODE_PATH=$(npm root -g) node tests/舞台師/鬼滅系列主題曲.js（PORT 可換埠）
const { chromium } = require('playwright');
require('./選關');   // 團存檔：開頁自動選測試存檔
const BASE = `http://localhost:${process.env.PORT || 8765}/`;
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
  const all = [...(window.__au || []), ...document.querySelectorAll('audio,video')];
  const st = document.querySelector('#stage');
  return {
    revealed: !!(st && st.classList.contains('is-revealed')),
    text: (document.querySelector('#qbody') || document.body).innerText.slice(0, 120),
    playing: all.filter((a) => !a.paused && !a.ended && a.volume > 0 && !a.muted).map((a) => ({ f: a.src.split('/').pop(), t: Math.round(a.currentTime * 10) / 10, loop: a.loop, v: Math.round(a.volume * 100) / 100 })),
  };
};
(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
  await ctx.addInitScript(HOOK);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(BASE + 'index.html?preview=round:KMY');
  await sleep(2500);
  let s, steps = 0, sawQ = false, qText = '', chipPre = '';
  while (steps < 8) {
    s = await p.evaluate(state);
    if (s.revealed) break;
    if (s.playing.some((x) => x.f === 'KMY_gurenge.mp3')) { chipPre = await p.evaluate(() => [...document.querySelectorAll('.bgm-chip')].filter((e) => e.getClientRects().length).map((e) => e.textContent.trim()).join()); sawQ = true; qText = s.text; ok('題目階段：只有一個聲音在播（題目片段）', s.playing.length === 1, s); ok('題目階段：片段從 0.9 秒附近開始', s.playing[0].t >= 0.8 && s.playing[0].t < 6, s); }
    await p.keyboard.press('ArrowRight'); await sleep(1500); steps++;
  }
  ok('題目階段有播到空耳片段', sawQ);
  ok('公布前不出現歌曲卡（老大 2026-12-24：投影只留「♪ 歌名」，公布前沒有歌名可放）', chipPre === '', chipPre);
  ok('題目畫面有空耳歌詞', /豬油骨拿來滷/.test(qText), qText);
  ok('題目畫面沒有日文原文', !/強くなれる/.test(qText), qText);
  if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT });
  await sleep(2000);
  s = await p.evaluate(state);
  ok('公布後：畫面已公布', s.revealed, s);
  const bg = s.playing.filter((x) => x.f === 'KMY_gurenge.mp3' && x.loop);
  ok('公布後：只有主題曲在播（題目片段已停、不重疊）、會循環', bg.length === 1 && s.playing.length === 1, s);
  ok('公布後：主題曲從頭開始（4 秒內）', bg[0] && bg[0].t < 5, s);
  await sleep(17000);
  s = await p.evaluate(state);
  ok('公布後 19 秒：主題曲還在播（沒有在 16.4 秒停）', s.playing.some((x) => x.f === 'KMY_gurenge.mp3' && x.loop && x.t > 15), s);
  // 審查第一輪退回：公布後按 L 重播題目片段時，主題曲要讓位（不重疊），片段播完再接回
  await p.keyboard.press('l'); await sleep(2500);
  s = await p.evaluate(state);
  ok('公布後按 L：只聽到題目片段，主題曲讓位', s.playing.length === 1 && !s.playing[0].loop, s);
  await sleep(16000);
  s = await p.evaluate(state);
  ok('片段播完：主題曲接回、只剩主題曲', s.playing.length === 1 && s.playing[0].loop, s);
  // 老大 12-22：主持人先按 K 手動調大小聲，再按 L 重播題目片段，也不可以重疊
  await p.keyboard.press('k'); await sleep(1200);
  await p.keyboard.press('l'); await sleep(2500);
  s = await p.evaluate(state);
  ok('按 K 後再按 L：只聽到題目片段，主題曲讓位（不重疊）', s.playing.length === 1 && !s.playing[0].loop, s);
  await sleep(16000);
  s = await p.evaluate(state);
  ok('按 K 後的片段播完：主題曲接回', s.playing.length === 1 && s.playing[0].loop, s);
  ok('沒有網頁錯誤', errors.length === 0, errors);
  console.log(`\n通過 ${pass}，失敗 ${fail}`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
