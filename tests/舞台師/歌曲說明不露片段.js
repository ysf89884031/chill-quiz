// Fable 第二批審查（2026-12-27）：歌曲題 note 的「前奏／副歌／主歌／中間片段」不投影；題庫原文不改，找副歌（js/app.js songPart）照常。
// 用法：python3 -m http.server 8765（儲存庫根目錄）後 node tests/舞台師/歌曲說明不露片段.js（BASE=、SHOT=）
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.env.BASE || 'http://localhost:8765/', SHOT = process.env.SHOT || '';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const res = []; const ok = (n, c, x) => { res.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined ? '  ' + JSON.stringify(x) : '')); };
const MARK = /〉\s*(前奏|副歌|主歌|中間片段)/;
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const c = await b.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: SHOT ? 2 : 1, serviceWorkers: 'block' });
  const p = await c.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + 'index.html'); await sleep(4500);
  const r = await p.evaluate((src) => { const Q = window.QUIZ, re = new RegExp(src); let n = 0, left = [], same = 0;
    for (const k in Q.bank) Q.bank[k].forEach((q) => { if (!re.test(q.note || '')) return; n++; const s = Q.noteShow(q); if (re.test(s)) left.push(q.id + '：' + s); if (!s.includes('〈')) same++; });
    return { n, left: left.slice(0, 5), lost: same }; }, MARK.source);
  ok('有片段標記的歌曲題 note 全部清掉（題數 ' + r.n + '）', r.n > 100 && r.left.length === 0, r.left);
  ok('清完歌名〈〉仍保留', r.lost === 0);
  ok('題庫原文沒改（note 仍有片段標記，找副歌照常）', await p.evaluate(() => /前奏$/.test((window.QUIZ.bank.ksong.find((q) => q.id === 'ksong-512') || {}).note || '')));
  ok('不是片段標記的字不動', await p.evaluate(() => window.QUIZ.noteShow({ note: '〈副歌之王〉是首歌' }) === '〈副歌之王〉是首歌'));
  // 實際投影：mClassic1 第 1 題 ksong-512（劉德華〈忘情水〉前奏）公布答案
  await p.goto(BASE + 'index.html?preview=round:mClassic1'); await sleep(4500);
  for (let i = 0; i < 12 && !(await p.evaluate(() => document.getElementById('stage').classList.contains('is-revealed'))); i++) { await p.keyboard.press('ArrowRight'); await sleep(900); }
  const t = await p.evaluate(() => document.getElementById('stage').innerText.replace(/\s+/g, ' '));
  ok('投影公布畫面：有歌名、沒有「前奏」', /忘情水/.test(t) && !/〉\s*前奏/.test(t) && !/前奏/.test(t), t.slice(0, 160));
  if (SHOT) { fs.mkdirSync(SHOT, { recursive: true }); await p.screenshot({ path: path.join(SHOT, '01_公布_說明不露前奏.png') }); }
  ok('頁面沒有程式錯誤', errs.length === 0, errs);
  await b.close();
  console.log(`通過 ${res.filter(Boolean).length}／${res.length}`);
})();
