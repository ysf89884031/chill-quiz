// 換頁快速切換時素材要停掉（老大 2026-12-25：整關試播跳頁，5 首片頭曲同時播）。
// 影音故意晚 0.7 秒才給（重現「載入完之前就換頁」），檢查任何時刻正在播的媒體只屬於目前這一頁（系列背景音樂另計），2 秒後再查一次。
// 前置：python3 -I tests/舞台師/range_server.py 8765 &（或連線程式）
// 用法：NODE_PATH=$(npm root -g) node tests/舞台師/快速換頁素材停止.js（BASE／PORT 換網址；DELAY 改延遲毫秒；ONLY=animeOP,KN 只跑部分關卡）
const { chromium } = require('playwright');
const { opened } = require('./選關');
const BASE = process.env.BASE || `http://localhost:${process.env.PORT || 8765}/`;
const DELAY = +(process.env.DELAY || 700);
// 音樂關（2026-12-26 起猜歌名、歌詞填空混在同一關）：照 rounds.json 現況挑，不寫死 key
const { most } = require('./選關');
const ROUNDS = (process.env.ONLY || ['animeOP', most('猜歌名'), most('歌詞填空'), 'filmChoice1', 'KN', 'KMY', 'OP'].join()).split(',');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0; const errors = [];
const ok = (n, c, x) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + n + (!c && x !== undefined ? '  ' + JSON.stringify(x) : '')); };

// 記下所有叫過 play() 的媒體；每 20 毫秒看一次，留下「不屬於目前這一頁還在播」與「同時超過一個」的紀錄
const HOOK = () => {
  const all = new Set(), play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () { all.add(this); return play.call(this); };
  window.__bad = [];
  const file = (s) => decodeURIComponent(String(s || '').split('/').pop());
  const blobName = new Map(), mk = URL.createObjectURL, f0 = window.fetch;   // 正式遊戲先預載成 blob：記下對應的檔名
  window.fetch = (u, o) => f0(u, o).then((r) => { const b0 = r.blob.bind(r); r.blob = () => b0().then((b) => { b.__n = file(u); return b; }); return r; });
  URL.createObjectURL = (b) => { const u = mk.call(URL, b); if (b && b.__n) blobName.set(u, b.__n); return u; };
  const name = (m) => blobName.get(m.src) || file(m.src);
  window.__media = () => {
    const playing = [...all].filter((m) => !m.paused && !m.ended && !(m.tagName === 'VIDEO' && m.loop));   // 循環動畫（靜音裝飾）不算
    const bgm = playing.filter((m) => m.tagName === 'AUDIO' && m.loop), fg = playing.filter((m) => !bgm.includes(m));
    const Q = window.QUIZ, stage = document.getElementById('stage'), screen = stage && stage.dataset.screen, cur = window.__cur;
    const own = new Set();
    if (screen === 'q' && cur) {
      const add = (q) => Q.qMedia(q).forEach((x) => own.add(file(x)));
      add(cur.q);
      if (cur.ctx && cur.ctx.carry) own.add(file(cur.ctx.carry.video));   // carry：接續上一題的影片
      if (cur.q.group) Object.values(Q.bank).forEach((l) => l.forEach((x) => { if (x.group === cur.q.group) add(x); }));   // 公布時的副歌
    }
    return { screen, id: cur && cur.q.id, fg: fg.map(name), bgm: bgm.map(name), stale: fg.map(name).filter((n) => !own.has(n)) };
  };
  setInterval(() => {
    if (!window.QUIZ || !window.__wrapped) return;
    const s = window.__media();
    if (s.fg.length > 1 || s.stale.length) window.__bad.push(s);
  }, 20);
};
const wrap = (p) => p.evaluate(() => {
  const Q = window.QUIZ;
  Object.values(Q.types).forEach((t) => { const m = t.mount; t.mount = function (el, q, ctx) { window.__cur = { q, ctx }; return m.call(this, el, q, ctx); }; });
  window.__wrapped = true;
});
const media = (p) => p.evaluate(() => window.__media());
const takeBad = (p) => p.evaluate(() => window.__bad.splice(0));
const short = (list) => ({ n: list.length, first: list[0], last: list[list.length - 1] });

(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const open = async (url) => {
    const c = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
    await c.route(/\.(mp3|mp4|webm|m4a|ogg|wav)(\?.*)?$/i, async (r) => { await sleep(DELAY); r.fallback().catch(() => {}); });
    await c.addInitScript(HOOK);
    const p = await c.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(BASE + url);
    await p.waitForFunction(() => window.QUIZ && window.QUIZ.types && window.QUIZ.types.choice);
    return p;
  };
  const settle = async (p, label) => {
    await sleep(150); const a = await takeBad(p);
    ok(`${label}：切換當下沒有別頁的素材在播`, !a.length, short(a));
    await sleep(2000); const b = await takeBad(p), s = await media(p);
    const bgmOk = ['q', 'setend'].includes(s.screen) ? s.bgm.length <= 1 : !s.bgm.length;
    ok(`${label}：2 秒後仍只有目前這頁的素材（${s.screen} ${s.fg.length} 個＋背景 ${s.bgm.length}）`, !b.length && s.fg.length <= 1 && !s.stale.length && bgmOk, { s, b: short(b) });
  };

  for (const key of ROUNDS) {
    for (const mode of ['正常速度', '連按', 'postMessage']) {
      console.log(`\n== ${key}｜${mode}`);
      const p = await open('index.html?preview=round:' + key);
      await p.waitForSelector('#stage[data-screen="intro"]'); await wrap(p);
      const next = () => (mode === 'postMessage' ? p.evaluate(() => window.postMessage({ chillPreview: 'next' }, '*')) : p.keyboard.press('ArrowRight'));
      if (mode === '正常速度') {
        let carried = false, bgmLater = false; const bad = [];
        for (let i = 0; i < 16; i++) {
          await p.keyboard.press('Shift+T'); await next(); await sleep(1700);
          bad.push(...await takeBad(p));
          const s = await media(p), x = await p.evaluate(() => ({ carry: !!(window.__cur && window.__cur.ctx && window.__cur.ctx.carry), no: (document.querySelector('.q-no') || {}).textContent || '' }));
          if (s.screen === 'q' && x.carry && s.fg.length === 1) carried = true;
          if (s.screen === 'q' && s.bgm.length === 1 && !/(Q0?1\b|第 1)/.test(x.no)) bgmLater = true;
        }
        ok(`${key} 正常速度走 16 步：沒有別頁素材、沒有同時播兩個`, !bad.length, short(bad));
        if (key === 'KN') ok('KN：第 2 題接續第 1 題影片（carry）仍在播', carried);
        // KMY 只有 1 題
        if (['KN', 'OP'].includes(key)) ok(`${key}：系列背景音樂第 2 題起仍在播`, bgmLater);
        await settle(p, `${key} 正常速度結束`);
      } else {
        const sizes = [1, 5, 2, 5, 3, 5, 4, 5];
        for (let b = 0; b < sizes.length; b++) {
          await p.keyboard.press('Shift+T');
          for (let i = 0; i < sizes[b]; i++) { await next(); await sleep(50); if (i % 2) await p.keyboard.press('Shift+T'); }
          await settle(p, `${key} ${mode}第 ${b + 1} 波（${sizes[b]} 次）`);
        }
        if (mode === 'postMessage') {
          for (const a of ['prev', 'prev', 'reset']) { await p.evaluate((a) => window.postMessage({ chillPreview: a }, '*'), a); await sleep(50); }
          await settle(p, `${key} 退回＋重頭（跳題）`);
        }
      }
      await p.context().close();
    }
  }

  console.log('\n== 正式遊戲：跳關、回選單');
  const p = await open('index.html');
  await opened(p); await wrap(p);
  const jump = (key) => p.evaluate((key) => { const b = document.createElement('button'); b.dataset.single = key; document.body.appendChild(b); b.click(); b.remove(); }, key);   // 等同在清單點那一關
  const press = async (n) => { for (let i = 0; i < n; i++) { await p.keyboard.press('Shift+T'); await p.keyboard.press('ArrowRight'); await sleep(50); } };
  const menu = async () => { await p.keyboard.press('q'); await sleep(50); await p.keyboard.press('q'); };
  let cur = ROUNDS[0];
  await jump(cur); await sleep(200);
  for (const key of ROUNDS.slice(1).concat(ROUNDS[0])) {
    await press(2); await settle(p, `${cur} 播放中`);
    await press(3); await jump(key); cur = key; await settle(p, `跳到 ${key}（標題頁）`);
  }
  for (const key of ROUNDS) {
    await menu(); await sleep(100); await p.evaluate(() => localStorage.removeItem('chill-played'));
    await p.reload(); await p.waitForSelector('#stage'); await opened(p).catch(() => {}); await wrap(p);
    await jump(key); await sleep(100); await press(2); await menu(); await settle(p, `${key} 剛按播放就回選單`);
    const s = await media(p);
    ok(`${key} 回選單後完全沒有聲音`, s.screen !== 'q' && !s.fg.length && !s.bgm.length, s);
  }
  ok('沒有網頁錯誤', !errors.length, errors);
  console.log(`\n通過 ${pass}，失敗 ${fail}`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
