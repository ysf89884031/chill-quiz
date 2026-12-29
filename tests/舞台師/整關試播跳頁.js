// 整關試播直接跳頁（老大 2026-12-29：右欄點哪頁就直接到那頁；不要途中的音效、背景音樂與曲名卡片一直閃）。
// 投影端指令：postMessage({ chillPreview: { goto: { ty, n } } })；只在整關試播生效，啟動後 window.__chillGoto = true。
// 前置：python3 -I tests/舞台師/range_server.py 8765 &
// 用法：NODE_PATH=/opt/node-tools/node_modules node tests/舞台師/整關試播跳頁.js（BASE／PORT 換網址；OUT=截圖資料夾；VIDEO=1 另錄編輯頁連點右欄的影片）
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const BASE = process.env.BASE || `http://localhost:${process.env.PORT || 8765}/`;
const OUT = process.env.OUT || path.join(require('os').tmpdir(), '整關試播跳頁');
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0; const errors = [];
const ok = (n, c, x) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + n + (!c && x !== undefined ? '  ' + JSON.stringify(x) : '')); };

// 在投影頁裡記錄音效、每 20 毫秒取樣曲名卡片與背景音樂
const hook = () => {
  const Q = window.QUIZ, play = Q.sound.play;
  window.__snd = []; window.__s = [];
  Q.sound.play = (n, a) => { window.__snd.push(n); return play(n, a); };
  setInterval(() => {
    const c = document.querySelector('.bgm-chip'), b = Q.bgmState && Q.bgmState();
    window.__s.push({ chip: !!(c && !c.hidden), bgm: !!(b && !b.paused), vol: b ? b.volume : 0 });
  }, 20);
};
const clear = (p) => p.evaluate(() => { window.__snd.length = 0; window.__s.length = 0; });
const send = (p, ty, n) => p.evaluate((g) => window.postMessage({ chillPreview: { goto: g } }, location.origin), { ty, n });
const state = (p) => p.evaluate(() => {
  const st = document.getElementById('stage'), dots = [...document.querySelectorAll('.q-progress i')];
  return { screen: st.dataset.screen, revealed: st.classList.contains('is-revealed'), n: dots.findIndex((d) => d.classList.contains('cur')) + 1,
    right: document.querySelectorAll('#qbody .opt.right').length, text: document.querySelector('#screen, .screen').textContent.replace(/\s+/g, ' ').slice(0, 80) };
});
const samples = (p) => p.evaluate(() => ({ s: window.__s.slice(), snd: window.__snd.slice(), bgm: window.QUIZ.bgmState() }));
const changes = (s, k) => s.filter((x, i) => i && x[k] !== s[i - 1][k]).length;
async function jump(p, ty, n, wait) {
  await clear(p); await send(p, ty, n); await sleep(wait || 1800);
  return Object.assign(await state(p), await samples(p));
}
async function open(browser, key) {
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  p.on('pageerror', (e) => errors.push(key + '：' + e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errors.push(key + '：' + m.text()); });
  await p.goto(BASE + 'index.html?preview=round:' + key);
  await p.waitForFunction(() => window.__chillGoto === true && document.getElementById('stage').dataset.screen === 'intro', null, { timeout: 30000 });
  await p.mouse.click(5, 5); await p.evaluate(() => window.QUIZ.sound.unlock());
  await p.evaluate(hook);
  return p;
}
const shot = (p, name) => p.screenshot({ path: path.join(OUT, name + '.png') });

(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });

  /* ---------- 系列關卡 NA2 ---------- */
  let p = await open(browser, 'NA2');
  let r = await jump(p, 'a', 3);
  ok('NA2 標題頁 → 第 3 題答案：1.8 秒內到位', r.screen === 'q' && r.revealed && r.n === 3, r);
  ok('沒有換頁音效（whoosh）與題目音效', !r.snd.includes('whoosh') && !r.snd.includes('question'), r.snd);
  ok('只播公布音效一次', r.snd.filter((x) => x === 'reveal').length === 1, r.snd);
  ok('曲名卡片只變化一次以內', changes(r.s, 'chip') <= 1, changes(r.s, 'chip'));
  ok('背景音樂沒有先開後關', changes(r.s, 'bgm') <= 1, { n: changes(r.s, 'bgm'), bgm: r.bgm });
  ok('第 3 題答案：背景音樂小聲播放中、曲名卡片顯示', r.bgm && !r.bgm.paused && r.bgm.level === 'low' && r.s.slice(-1)[0].chip, r.bgm);
  await shot(p, 'NA2_第3題答案');
  r = await jump(p, 'a', 7);
  ok('第 3 題答案 → 第 7 題答案：到位', r.screen === 'q' && r.revealed && r.n === 7, r);
  ok('曲名卡片到位後最多變化一次', changes(r.s, 'chip') <= 1, changes(r.s, 'chip'));
  ok('背景音樂不中斷或只變化一次', changes(r.s, 'bgm') <= 1, { n: changes(r.s, 'bgm'), bgm: r.bgm });
  r = await jump(p, 'q', 5);
  ok('跳到第 5 題題目頁', r.screen === 'q' && !r.revealed && r.n === 5, r);
  ok('題目頁只有題目出現的音效', r.snd.join() === 'question', r.snd);
  ok('公布答案還沒標出來', r.right === 0, r.right);
  ok('背景音樂沒有先開後關（第 5 題）', changes(r.s, 'bgm') <= 1, changes(r.s, 'bgm'));
  await shot(p, 'NA2_第5題題目');
  r = await jump(p, 'intro');
  ok('跳到標題頁', r.screen === 'intro' && !r.revealed, r);
  ok('標題頁沒有換頁音效', !r.snd.includes('whoosh'), r.snd);
  ok('標題頁背景音樂停掉、沒有曲名卡片', !r.bgm && r.s.slice(-1)[0].chip === false, r.bgm);
  await shot(p, 'NA2_標題頁');
  r = await jump(p, 'gap', 1);
  ok('跳到說明頁', r.screen === 'gap', r);
  await shot(p, 'NA2_說明頁');
  r = await jump(p, 'result', undefined);
  ok('跳到結果頁', r.screen === 'result' && !r.snd.includes('whoosh'), r);
  await shot(p, 'NA2_結果頁');
  await clear(p); await p.evaluate(() => window.postMessage({ chillPreview: 'prev' }, location.origin)); await sleep(800);
  r = await state(p);
  ok('結果頁按上一步回到小結頁（和一步步走到的一樣）', r.screen === 'setend', r);
  r = await jump(p, 'setend', 10);
  ok('跳到小結頁', r.screen === 'setend' && !r.snd.includes('whoosh') && r.text.includes('10 題完成'), r);
  await shot(p, 'NA2_小結頁');
  await clear(p);
  await send(p, 'a', 2); await send(p, 'q', 8); await send(p, 'a', 4); await sleep(2500);
  r = Object.assign(await state(p), await samples(p));
  ok('連續快速點 3 頁：停在最後一個', r.screen === 'q' && r.revealed && r.n === 4, r);
  await send(p, 'a', 1); await sleep(60); await send(p, 'intro'); await sleep(60); await send(p, 'q', 6); await sleep(2500);
  r = await state(p);
  ok('隔 60 毫秒連點 3 頁：停在最後一個', r.screen === 'q' && !r.revealed && r.n === 6, r);
  await p.close();

  /* ---------- 一般（非系列）關卡 ---------- */
  p = await open(browser, 'coldMix1');
  r = await jump(p, 'q', 4);
  ok('coldMix1 第 4 題題目頁', r.screen === 'q' && !r.revealed && r.n === 4 && r.right === 0, r);
  await shot(p, '一般_第4題題目');
  r = await jump(p, 'a', 6);
  ok('coldMix1 第 6 題答案', r.screen === 'q' && r.revealed && r.n === 6 && r.snd.join() === 'reveal', r);
  await shot(p, '一般_第6題答案');
  // 跳頁看到的公布頁＝一步步走到的公布頁（選項標記）
  const marks = () => p.evaluate(() => ({ timer: ((t) => (t ? [t.hidden, t.classList.contains('bz-hide')].join() : ''))(document.getElementById('timer')), cls: [...document.querySelectorAll('#qbody, #qbody .opt')].map((x) => [...x.classList].sort().join('.')), text: document.querySelector('#qbody').textContent.replace(/\s+/g, ' ') }));
  const byGoto = await marks();
  await send(p, 'q', 6); await sleep(1300);
  for (let i = 0; i < 6 && !(await state(p)).revealed; i++) { await p.evaluate(() => window.postMessage({ chillPreview: 'next' }, location.origin)); await sleep(1500); }
  if (!(await state(p)).revealed) { await p.keyboard.press('Shift+T'); await p.evaluate(() => window.postMessage({ chillPreview: 'next' }, location.origin)); await sleep(1200); }
  const byStep = await marks();
  ok('公布頁和一步步走到的一樣（選項標記、文字）', (await state(p)).revealed && JSON.stringify(byGoto) === JSON.stringify(byStep), { byGoto, byStep });
  await p.close();

  /* ---------- 第 1 題主題曲第 2 題才開始的系列（KN）：跳回第 1 題時背景音樂收掉 ---------- */
  p = await open(browser, 'KN');
  await jump(p, 'q', 5);
  r = await jump(p, 'q', 1);
  ok('KN 跳回第 1 題：背景音樂收掉（和從頭走到一樣）', r.screen === 'q' && r.n === 1 && !r.bgm, r.bgm);
  await p.close();

  /* ---------- 素材題組：素材頁、小結頁（目前沒有關卡用素材題組，在瀏覽器記憶體裡把兩題掛上假素材，不改題庫） ---------- */
  p = await open(browser, 'coldMix1');
  await p.evaluate(() => {
    const Q = window.QUIZ, r = Q.rounds.find((x) => x.key === 'coldMix1');
    const ids = window.__edSet ? window.__edSet.ids : r.ids;
    ids.slice(2, 4).forEach((id, k) => Object.assign(Q.findQ(id), { set: '測試素材', setIndex: k + 1, material: { text: '測試用的素材文字' } }));
  });
  r = await jump(p, 'material', 3);
  ok('素材頁', r.screen === 'material' && !r.snd.includes('whoosh') && r.text.includes('素材'), r);
  await shot(p, '素材頁');
  r = await jump(p, 'setend', 4);
  ok('素材題組的小結頁', r.screen === 'setend' && r.text.includes('題完成'), r);
  await shot(p, '素材題組小結頁');
  await p.close();

  /* ---------- 編輯頁：右欄連點（VIDEO=1 錄影） ---------- */
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, recordVideo: process.env.VIDEO ? { dir: OUT, size: { width: 1600, height: 900 } } : undefined });
  const e = await ctx.newPage();
  e.on('pageerror', (er) => errors.push('editor：' + er.message));
  await e.goto(BASE + 'editor.html?view=live');
  await e.waitForFunction(() => window.ED && ED.items && ED.items.length > 100 && ED.rounds && ED.rounds.length, null, { timeout: 60000 });
  await sleep(2000);
  // 左欄找到 NA2 並點開
  await e.fill('#lv-search', '中忍考試'); await sleep(800);
  await e.locator('#live-list').getByText('中忍考試').first().click();
  await e.waitForFunction(() => document.querySelectorAll('#lv-pages .pgrow').length > 5, null, { timeout: 30000 });
  await sleep(1500);
  // 編輯頁還沒改用新指令時，這裡代它送出（照右欄那一行的文字換成 {ty, n}）
  const native = await e.evaluate(async () => /__chillGoto/.test(await (await fetch('js/editor-live.js')).text()));
  if (!native) await e.evaluate(() => document.addEventListener('click', (ev) => {
    const row = ev.target.closest && ev.target.closest('#lv-pages .pgrow'); if (!row) return;
    ev.stopPropagation();
    const t = row.querySelector('.pt').textContent, m = /第 (\d+) 題　(題目|答案)/.exec(t);
    const goto = m ? { ty: m[2] === '答案' ? 'a' : 'q', n: +m[1] } : { ty: t.startsWith('標題') ? 'intro' : 'gap', n: 1 };
    document.querySelector('#lv-if').contentWindow.postMessage({ chillPreview: { goto } }, location.origin);
  }, true));
  console.log(native ? '編輯頁已用新指令' : '編輯頁尚未改版：由測試代送 goto');
  const frame = () => e.frames().find((f) => /preview=round/.test(f.url()));
  await frame().waitForFunction(() => window.__chillGoto === true, null, { timeout: 30000 });
  const row = async (re) => { await e.locator('#lv-pages .pgrow', { hasText: re }).first().click(); await sleep(2600); return frame().evaluate(() => { const s = document.getElementById('stage'), d = [...document.querySelectorAll('.q-progress i')]; return { screen: s.dataset.screen, revealed: s.classList.contains('is-revealed'), n: d.findIndex((x) => x.classList.contains('cur')) + 1 }; }); };
  for (const [re, ty, n] of [[/第 3 題　答案/, 'a', 3], [/第 8 題　題目/, 'q', 8], [/第 2 題　答案/, 'a', 2], [/第 6 題　答案/, 'a', 6], [/第 1 題　題目/, 'q', 1]]) {
    const s = await row(re);
    ok(`編輯頁右欄點第 ${n} 題${ty === 'a' ? '答案' : '題目'}`, s.screen === 'q' && s.revealed === (ty === 'a') && s.n === n, s);
  }
  await e.screenshot({ path: path.join(OUT, '編輯頁右欄.png') });
  const video = e.video();
  await ctx.close();
  if (video) { const to = path.join(OUT, '編輯頁連點右欄.webm'); fs.renameSync(await video.path(), to); console.log('影片', to); }

  ok('console 沒有錯誤', !errors.length, errors);
  await browser.close();
  console.log(`通過 ${pass}　失敗 ${fail}　截圖：${OUT}`);
  process.exit(fail ? 1 : 0);
})();
