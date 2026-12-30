// 三下的猜台詞（老大 2026-12-30「一律三下」）：整句、台詞填空、指定空格三種。
//   還沒出圖 →（第 1 下）圖片＋字框／空格 →（第 2 下）短提示（開頭字）→（第 3 下）公布。
//   整句＝圖片搶答（core.js 自動露開頭字）；台詞填空、指定空格＝作答方式不變（文字搶答：第 1 下同時 3、2、1）。
// 前置：python3 -I server/chill_server.py --no-browser --ip 192.168.1.50 &   （埠 8800～8810，看啟動訊息）
// 用法：PORT=8800 NODE_PATH=$(npm root -g) node tests/舞台師/台詞三下.js
// 三種題目湊在一關只在測試瀏覽器裡注入 bank/rounds.json，不改 bank/。
const { chromium } = require('playwright');
const { data } = require('./選關');
const BASE = process.env.BASE || `http://localhost:${process.env.PORT || 8800}/`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, total = 0; const errors = [];
const ok = (name, cond, extra) => { total++; if (cond) pass++; console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond || extra === undefined ? '' : '  ' + JSON.stringify(extra))); };
async function until(fn, ms = 9000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await sleep(100); } return false; }
const letters = (s) => [...String(s)].filter((c) => /[\p{L}\p{N}]/u.test(c)).join('');

const KEY = 'free-quote1';
const ITEMS = [['整句', 'pic-075-quote'], ['台詞填空', 'pic-106-quote'], ['指定空格', 'pic-018-quote']];
const injected = JSON.parse(JSON.stringify(data));
const round = injected.freeRounds.find((r) => r.key === KEY);
round.ids = ITEMS.map((x) => x[1]).concat(round.ids.filter((id) => !ITEMS.some((x) => x[1] === id)));   // 後面留原本的題（關卡題數太少會不列出）

async function session(browser, nPhones, tag) {
  const ctxs = [];
  const mk = async (w, h, who) => {
    const c = await browser.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block' }); ctxs.push(c);
    await c.route(/bank\/rounds\.json/, (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(injected) }));
    const p = await c.newPage();
    p.on('console', (e) => { if (e.type() === 'error' && !/favicon|404|ERR_ABORTED/.test(e.text() + e.location().url)) errors.push(`[${tag}${who}] ${e.text()}`); });
    p.on('pageerror', (e) => errors.push(`[${tag}${who}] pageerror ${e.message}`));
    return p;
  };
  const proj = await mk(1920, 1080, '投影'), host = await mk(390, 844, '主持人'), phones = [];
  const s = { proj, host, phones, close: () => Promise.all(ctxs.map((c) => c.close())) };
  s.scr = () => proj.evaluate(() => document.getElementById('stage').dataset.screen);
  s.click = async (sel) => { await host.click(sel); await sleep(500); };
  s.next = async (ms) => { await host.keyboard.press('PageDown'); await sleep(ms || 900); };   // 翻頁器「下一頁」
  s.back = async () => { await host.click('#host [data-cmd="prev"]'); await sleep(900); };
  s.scores = () => proj.evaluate(() => JSON.parse(localStorage.getItem('chillquiz.game')).teams.map((t) => t.score));
  s.hostTxt = () => host.evaluate(() => document.getElementById('host').innerText.replace(/\s+/g, ' '));
  s.where = () => host.evaluate(() => document.getElementById('where').innerText);
  // 投影上目前看得到的狀態：透明的字（還沒露的格子）不算看得到
  s.view = () => proj.evaluate(() => {
    const st = document.getElementById('stage'), body = document.getElementById('qbody');
    const seen = (e) => !!e && e.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    const clear = (e) => /rgba\([^)]*,\s*0\)|transparent/.test(getComputedStyle(e).color);
    const card = body.querySelector('.f-card'), frame = body.querySelector('.f-frame'), img = body.querySelector('.fig-img');
    const cells = [...body.querySelectorAll('.blank .ch:not(.pu), .sb i')];
    const shownChar = (c) => { const e = c.querySelector('b') || c; return seen(e) && !clear(e); };
    const walker = document.createTreeWalker(st, NodeFilter.SHOW_TEXT); let text = '';
    for (let n = walker.nextNode(); n; n = walker.nextNode()) if (seen(n.parentElement) && !clear(n.parentElement)) text += n.textContent;
    const box = (e) => e.getBoundingClientRect(), inside = (a, b) => a.left >= b.left - 1 && a.right <= b.right + 1 && a.top >= b.top - 1 && a.bottom <= b.bottom + 1;
    return {
      pic: seen(img), card: seen(card), rev: st.classList.contains('is-revealed'), race: st.classList.contains('bz-open'),
      cells: seen(card) ? cells.length : 0, all: cells.map((c) => c.textContent).join(''), shown: cells.filter(shownChar).map((c) => c.textContent).join(''), text,
      fit: !seen(card) || (card.scrollHeight <= card.clientHeight + 2 && card.scrollWidth <= card.clientWidth + 2 && inside(box(card), box(frame)) && cells.every((i) => inside(box(i), box(card))))
    };
  });
  // 主持人手機 375×667、390×844：整頁、按鈕裁掉幾 px（最後停在 390×844）
  s.clip = async (label) => {
    for (const [w, h0] of [[375, 667], [390, 844]]) {
      await host.setViewportSize({ width: w, height: h0 }); await sleep(200);
      const r = await host.evaluate(() => {
        const h = document.getElementById('host'), over = (e) => Math.max(0, e.scrollHeight - e.clientHeight, e.scrollWidth - e.clientWidth);
        const out = { page: over(h), btn: 0 };
        h.querySelectorAll('button').forEach((e) => { const b = e.getBoundingClientRect(); out.btn = Math.round(Math.max(out.btn, over(e), b.bottom - innerHeight)); });
        return out;
      });
      ok(`${label}：主持人手機 ${w}×${h0} 裁切 0 px`, !r.page && !r.btn, r);
    }
    await sleep(100);
  };

  await proj.goto(BASE + 'index.html'); await proj.waitForSelector('[data-act="start"]'); await sleep(500);
  await host.goto(BASE + 'presenter.html'); await sleep(800);
  await s.click('[data-cmd="next"]'); await until(async () => (await s.scr()) === 'teams');
  for (let i = 0; i < nPhones; i++) { const p = await mk(390, 844, '組' + (i + 1)); await p.goto(BASE + 'team.html'); phones.push(p); await p.waitForSelector(`[data-t="${i}"]`); await p.click(`[data-t="${i}"]`); }
  if (nPhones) await sleep(1500);
  await s.click('#host [data-cmd="next"]'); await until(async () => (await s.scr()) === 'pick'); await sleep(500);
  await s.click(`[data-pv="cat"][data-id="${round.category}"]`); await s.click(`[data-single="${round.key}"]`);
  await until(async () => (await s.scr()) === 'intro', 30000);
  await s.next(); await until(async () => (await s.scr()) === 'q'); await sleep(1500);
  return s;
}

const STEP = ['還沒出圖', '圖片＋字框', '短提示', '公布'];
const info = {};   // 題型 → { ans: 所有格子的字, k: 短提示露幾個字 }
// n：0 還沒出圖、1 圖片＋字框、2 短提示、3 公布
async function check(s, kind, n, label) {
  await sleep(600);
  const v = await s.view(), h = await s.hostTxt(), t = `${label} ${kind}「${STEP[n]}」`;
  if (n >= 1 && !info[kind]) { const ans = v.all; info[kind] = { ans, k: Math.min(4, Math.max(1, Math.floor([...ans].length / 3))) }; }
  ok(`${t}：圖片與字框`, v.pic === (n > 0) && v.card === (n > 0) && v.rev === (n === 3) && v.fit, v);
  if (n > 0) {
    const { ans, k } = info[kind], want = n === 1 ? '' : n === 2 ? [...ans].slice(0, k).join('') : ans;
    ok(`${t}：格子與露出的字`, v.all === ans && v.cells === [...ans].length && v.shown === want, { shown: v.shown, want, ans });
  }
  if (n < 3 && info[kind]) {
    const ans = info[kind].ans;
    ok(`${t}：投影看不到答案`, !letters(v.text).includes(ans), v.text);
    if (s.phones.length) ok(`${t}：組手機看不到答案`, (await Promise.all(s.phones.map((p) => p.evaluate(() => document.body.innerText)))).every((x) => !letters(x).includes(ans)));
  }
  if (n < 3) {
    const now = ['圖片還沒出現', kind === '整句' ? '圖片＋字框（字數）' : '圖片＋字框（空格）', '提示（開頭字）'][n];
    ok(`${t}：主持人手機階段文字`, h.includes('目前：' + now) || (h.includes('目前回答') && h.includes(now)), h);
    const nx = n === 0 ? (kind === '整句' ? '出圖並開放搶答' : '出圖片和字框，開始倒數') : n === 1 ? '給提示（開頭字）' : '公布';
    // 台詞填空、指定空格退回後（手機搶答已收掉）：下一顆是「開始倒數」
    ok(`${t}：主持人手機按鈕文字`, h.includes(nx) || /開始倒數/.test(h), h);
  }
  await s.clip(t);
}

(async () => {
  console.log('測試關卡（注入）', KEY, ITEMS.map((x) => x[1]).join('、'));
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
  const nextQ = async (s, k) => { await s.next(600); if (!(await s.where()).includes(`第 ${k + 2} 題`)) await s.next(600); ok(`到第 ${k + 2} 題`, await until(async () => (await s.where()).includes(`第 ${k + 2} 題`), 4000), await s.where()); await sleep(900); };
  const waitOpen = (s) => until(async () => /倒數結束，等各組按下/.test(await s.hostTxt()), 8000);
  const press = async (s, i) => { await s.phones[i].evaluate(() => window.__team.pressAt(performance.now() + window.__team.offset)); return until(async () => /答對 ＋/.test(await s.hostTxt()), 9000); };

  /* ===== 手機搶答 ===== */
  let s = await session(browser, 4, '手機 ');
  for (let k = 0; k < ITEMS.length; k++) {
    const [kind] = ITEMS[k], whole = kind === '整句', L = '手機';
    await check(s, kind, 0, L);
    await s.next(whole ? 2500 : 1000);   // 第 1 下
    if (!whole) {
      ok(`手機 ${kind}：第 1 下同時 3、2、1`, /倒數 3、2、1/.test(await s.hostTxt()), await s.hostTxt());
      ok(`手機 ${kind}：倒數完開放搶答`, await waitOpen(s), await s.hostTxt());
    } else ok(`手機 ${kind}：第 1 下圖片一出現就開放搶答`, await until(async () => (await s.view()).race, 4000));
    await check(s, kind, 1, L);
    await s.next(); await check(s, kind, 2, L);
    if (!whole) ok(`手機 ${kind}：短提示時搶答仍開著`, /倒數結束，等各組按下/.test(await s.hostTxt()), await s.hostTxt());
    await s.back(); await check(s, kind, 1, '手機←');
    await s.next(); if ((await s.view()).shown === '') await s.next();   // 搶答收掉時先倒數一次再給提示
    await check(s, kind, 2, '手機←→');
    if (k === 1) {   // 台詞填空：短提示時有人按、答錯換下一組、答對公布
      ok(`手機 ${kind}：提示後各組還能搶`, await press(s, 2), await s.hostTxt());
      await s.clip(`手機 ${kind} 回答中`);
      const before = await s.scores();
      await s.click('[data-cmd="buzzJudge"][data-arg="ok"]'); await sleep(500);
      ok(`手機 ${kind}：答對公布並加分`, (await s.view()).rev && (await s.scores())[2] === before[2] + 1, await s.scores());
    } else {
      await s.next(1200);   // 第 3 下
      ok(`手機 ${kind}：第 3 下公布`, (await s.view()).rev, await s.hostTxt());
    }
    await check(s, kind, 3, L);
    for (const n of [2, 1]) { await s.back(); await check(s, kind, n, '手機公布後←'); }
    await s.back();   // 再退一步：離開這一題
    ok(`手機 ${kind}：退到底再按 ← 回上一頁`, k === 0 ? (await s.scr()) === 'intro' : (await s.where()).includes(`第 ${k} 題`), [await s.scr(), await s.where()]);
    await s.next(1200); if (k > 0 && !(await s.where()).includes(`第 ${k + 1} 題`)) await s.next(1200);
    ok(`手機 ${kind}：回到本題`, await until(async () => (await s.scr()) === 'q' && (await s.where()).includes(`第 ${k + 1} 題`), 4000), await s.where());
    await sleep(1200);
    // 重新走到公布（用「直接公布」）
    await s.next(whole ? 3000 : 5000);
    if (!(await s.view()).rev) {
      const sel = '#host [data-cmd="reveal"], #host [data-cmd="buzzGiveUp"]';
      if (await s.host.$(sel)) await s.click(sel); else { await s.next(); await s.next(); await s.next(); }
    }
    ok(`手機 ${kind}：可以直接公布`, (await s.view()).rev, await s.hostTxt());
    if (k < ITEMS.length - 1) await nextQ(s, k);
  }
  await s.close();

  /* ===== 沒有手機 ===== */
  s = await session(browser, 0, '沒手機 ');
  const key = async (k, ms) => { await s.proj.keyboard.press(k); await sleep(ms || 700); };
  for (let k = 0; k < ITEMS.length; k++) {
    const [kind] = ITEMS[k], whole = kind === '整句', wait = whole ? 2500 : 5000;
    await check(s, kind, 0, '沒手機');
    await key('ArrowRight', wait); await check(s, kind, 1, '沒手機');
    await key('ArrowRight'); await check(s, kind, 2, '沒手機');
    await key('ArrowLeft'); await check(s, kind, 1, '沒手機←');
    await key('ArrowRight'); await check(s, kind, 2, '沒手機←→（不重新倒數）');
    const before = await s.scores();
    await s.click('#host [data-score="0"][data-sign="1"]'); await sleep(600);   // 第一次走到這題（還沒公布過，分數才會算）
    ok(`沒手機 ${kind}：短提示時點組加分${whole ? '＝直接公布' : '照舊只加分'}`, (await s.view()).rev === whole && (await s.scores())[0] === before[0] + 1, await s.scores());
    if (!whole) await key('ArrowRight', 1200);
    await check(s, kind, 3, '沒手機');
    await key('ArrowLeft'); await check(s, kind, 2, '沒手機公布後←');
    await key('ArrowLeft'); await check(s, kind, 1, '沒手機公布後←');
    await key('ArrowRight'); await key('ArrowRight', 1200);
    ok(`沒手機 ${kind}：再走到公布`, (await s.view()).rev);
    if (k < ITEMS.length - 1) { await key('ArrowRight'); if (!(await until(async () => (await s.where()).includes(`第 ${k + 2} 題`), 700))) await key('ArrowRight'); ok(`沒手機 到第 ${k + 2} 題`, await until(async () => (await s.where()).includes(`第 ${k + 2} 題`), 4000), await s.where()); await sleep(900); }
  }
  await s.close();

  ok('console 沒有錯誤', !errors.length, errors.slice(0, 8));
  console.log(`${pass}/${total} 通過`);
  await browser.close();
  process.exit(pass === total ? 0 : 1);
})().catch((e) => { console.error(e); console.log(errors); process.exit(1); });
