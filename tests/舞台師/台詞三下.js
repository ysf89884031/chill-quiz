// 有圖片的猜台詞（老大 2026-12-30）：整句、台詞填空、指定空格三種流程相同。
//   進題目：圖片 → 1 秒後字框自動出現 →（第 1 下）3、2、1、蓋章「開始搶答！」→（第 2 下）公布。
//   短提示（開頭字）是「💡 提示」按鈕的效果（老大 2026-12-31），之後一字一字往下揭（最後一個字不揭），不佔步驟。
//   整句＝開放搶答（core.js 自動露開頭字），蓋章時才開放；台詞填空、指定空格＝文字搶答。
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
// 進題目的時序：在按下進題目之前掛上，量「圖片完全淡入」→「字框出現」隔幾毫秒（不按任何鍵）
const entryTiming = (p) => p.evaluate(() => new Promise((done) => {
  const old = document.getElementById('qbody'), t0 = performance.now(); let pic = 0, early = false;
  const seen = (e) => !!e && e.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  const tick = () => {
    const b = document.getElementById('qbody'), now = performance.now();
    if (b && b !== old) {
      const img = b.querySelector('.fig-img'), card = b.querySelector('.f-card');
      if (!pic && seen(img) && +getComputedStyle(b).opacity > 0.99) { pic = now; early = seen(card); }
      if (pic && seen(card)) return done({ gap: Math.round(now - pic), early });
    }
    if (now - t0 > 12000) return done({ gap: -1, early, pic: !!pic });
    requestAnimationFrame(tick);
  };
  tick();
}));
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
  // 按主持人手機的 💡 提示，直到字框多露字（有自訂提示的題，第 1 下是自訂提示）
  s.tip = async () => { const was = (await s.view()).shown; for (let i = 0; i < 3; i++) { await s.click('#host [data-cmd="tip"]'); if ((await s.view()).shown !== was) break; } };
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
  const timing = entryTiming(proj);
  await s.next(); await until(async () => (await s.scr()) === 'q');
  s.entry = await timing; await sleep(300);
  return s;
}

const STEP = ['圖片＋字框', '短提示', '公布'];   // 短提示＝按了 💡 提示，不是一個步驟
const info = {};   // 題型 → { ans: 所有格子的字, k: 短提示露幾個字 }
const ckEntry = (label, e) => ok(`${label}：圖片出現約 1 秒後字框自動出現（實測 ${e.gap} ms）`, !e.early && e.gap >= 850 && e.gap <= 1400, e);
// n：0 圖片＋字框、1 短提示、2 公布。st：'wait'＝還沒倒數、'open'＝倒數完搶答中、'back'＝倒數過、這時沒有開著的搶答
async function check(s, kind, n, label, st) {
  await sleep(600);
  const v = await s.view(), h = await s.hostTxt(), t = `${label} ${kind}「${STEP[n]}」`;
  if (!info[kind]) { const ans = v.all; info[kind] = { ans, k: Math.min(4, Math.max(1, Math.floor([...ans].length / 3))) }; }
  ok(`${t}：圖片與字框`, v.pic && v.card && v.rev === (n === 2) && v.fit, v);
  const { ans, k } = info[kind], want = n === 0 ? '' : n === 1 ? [...ans].slice(0, k).join('') : ans;
  ok(`${t}：格子與露出的字`, v.all === ans && v.cells === [...ans].length && v.shown === want, { shown: v.shown, want, ans });
  if (n < 2) {
    ok(`${t}：投影看不到答案`, !letters(v.text).includes(ans), v.text);
    if (s.phones.length) ok(`${t}：組手機看不到答案`, (await Promise.all(s.phones.map((p) => p.evaluate(() => document.body.innerText)))).every((x) => !letters(x).includes(ans)));
    const now = st === 'open' ? '搶答中' : '圖片＋題目';
    ok(`${t}：主持人手機階段文字`, n === 1 || h.includes('目前：' + now) || (h.includes('目前回答') && h.includes(now)), h);
    const nx = st === 'wait' ? '開始倒數' : '公布';
    ok(`${t}：主持人手機按鈕文字「${nx}」`, h.includes(nx), h);
    if (n === 0 && st === 'wait') ok(`${t}：倒數前沒有給提示、沒有開放搶答鈕`, !/給提示|開放搶答/.test(h), h);
  }
  await s.clip(t);
}

(async () => {
  console.log('測試關卡（注入）', KEY, ITEMS.map((x) => x[1]).join('、'));
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
  const nextQ = async (s, k) => {
    const timing = entryTiming(s.proj);
    await s.next(300); if (!(await s.where()).includes(`第 ${k + 2} 題`)) await s.next(300);
    ok(`到第 ${k + 2} 題`, await until(async () => (await s.where()).includes(`第 ${k + 2} 題`), 4000), await s.where());
    ckEntry(`到第 ${k + 2} 題`, await timing); await sleep(300);
  };
  const waitOpen = (s, whole) => until(async () => (whole ? (await s.view()).race : /倒數結束，等各組按下/.test(await s.hostTxt())), 8000);
  const press = async (s, i) => { await s.phones[i].evaluate(() => window.__team.pressAt(performance.now() + window.__team.offset)); return until(async () => /答對 ＋/.test(await s.hostTxt()), 9000); };
  const hasStamp = (s) => s.proj.evaluate(() => (document.querySelector('.stamp-layer') || {}).textContent || '');

  /* ===== 手機搶答 ===== */
  let s = await session(browser, 4, '手機 ');
  ckEntry('手機 第 1 題', s.entry);
  for (let k = 0; k < ITEMS.length; k++) {
    const [kind] = ITEMS[k], whole = kind === '整句', L = '手機';
    await sleep(2000);
    ok(`手機 ${kind}：倒數前不開放搶答（等 2 秒仍沒有）`, !(await s.view()).race && !/開放搶答中|等各組按下/.test(await s.hostTxt()), await s.hostTxt());
    await check(s, kind, 0, L, 'wait');
    await s.next(1000);   // 第 1 下
    ok(`手機 ${kind}：第 1 下倒數 3、2、1`, /倒數 3、2、1/.test(await s.hostTxt()) && !(await s.view()).race, await s.hostTxt());
    ok(`手機 ${kind}：蓋章「開始搶答！」`, await until(async () => /開始搶答/.test(await hasStamp(s)), 4000));
    ok(`手機 ${kind}：倒數蓋章後開放搶答`, await waitOpen(s, whole), await s.hostTxt());
    await check(s, kind, 0, L, 'open');
    await s.tip(); await check(s, kind, 1, L);
    ok(`手機 ${kind}：短提示時搶答仍開著`, whole ? (await s.view()).race : /倒數結束，等各組按下/.test(await s.hostTxt()), await s.hostTxt());
    if (k === 0) {   // 整句：短提示時有人按、答錯繼續搶、另一組答對公布
      ok(`手機 ${kind}：提示後各組還能搶`, await press(s, 1), await s.hostTxt());
      await s.click('[data-cmd="buzzJudge"][data-arg="no"]');
      ok(`手機 ${kind}：答錯不公布、繼續開放`, !(await s.view()).rev && (await s.view()).race, await s.hostTxt());
    }
    if (k < 2) {   // 短提示時有人按、答對公布
      ok(`手機 ${kind}：有人按得到回答`, await press(s, 2), await s.hostTxt());
      await s.clip(`手機 ${kind} 回答中`);
      const before = await s.scores();
      await s.click('[data-cmd="buzzJudge"][data-arg="ok"]'); await sleep(500);
      ok(`手機 ${kind}：答對公布並加分`, (await s.view()).rev && (await s.scores())[2] === before[2] + 1, await s.scores());
    } else {
      await s.next(1200);   // 第 2 下
      ok(`手機 ${kind}：第 2 下公布`, (await s.view()).rev, await s.hostTxt());
    }
    await check(s, kind, 2, L);
    await s.back(); await check(s, kind, 1, '手機公布後←', 'back');
    await s.back();   // 再退一步：離開這一題
    ok(`手機 ${kind}：退到底再按 ← 回上一頁`, k === 0 ? (await s.scr()) === 'intro' : (await s.where()).includes(`第 ${k} 題`), [await s.scr(), await s.where()]);
    await s.next(1200); if (k > 0 && !(await s.where()).includes(`第 ${k + 1} 題`)) await s.next(1200);
    ok(`手機 ${kind}：回到本題`, await until(async () => (await s.scr()) === 'q' && (await s.where()).includes(`第 ${k + 1} 題`), 4000), await s.where());
    await sleep(2500);
    // 重新走到公布（用「直接公布」）
    await s.next(5000);
    if (!(await s.view()).rev) {
      const sel = '#host [data-cmd="reveal"], #host [data-cmd="buzzGiveUp"]';
      if (await s.host.$(sel)) await s.click(sel); else await s.next(1200);
    }
    ok(`手機 ${kind}：可以直接公布`, (await s.view()).rev, await s.hostTxt());
    if (k < ITEMS.length - 1) await nextQ(s, k);
  }
  await s.close();

  /* ===== 字框還沒出現就按下一步：字框立刻出現、開始倒數 ===== */
  s = await session(browser, 0, '搶先按 ');
  await s.proj.keyboard.press('ArrowLeft'); await sleep(900);
  await s.proj.keyboard.press('ArrowRight'); await sleep(1300);
  ok('搶先按：按之前字框還沒出現', !(await s.view()).card);
  await s.proj.keyboard.press('ArrowRight'); await sleep(300);
  ok('搶先按：字框立刻出現、開始倒數（不跳到提示）', (await s.view()).card && (await s.view()).shown === '' && /倒數 3、2、1/.test(await s.hostTxt()), await s.hostTxt());
  await s.proj.keyboard.press('ArrowRight'); await sleep(300);
  ok('倒數中多按＝直接蓋章，不跳到提示、不公布', (await s.view()).shown === '' && !(await s.view()).rev && /開始搶答/.test(await hasStamp(s)), await hasStamp(s));
  await s.close();

  /* ===== 台詞填空、指定空格有人答錯：繼續開放、可給短提示、主持人按公布才公布（老大 2026-12-31「跟整句一樣繼續搶」） ===== */
  for (const [no, kind, together] of [[2, '台詞填空', false], [3, '指定空格', true]]) {
    s = await session(browser, 4, '答錯 ' + kind + ' ');
    await s.proj.keyboard.press('j'); await s.proj.keyboard.press(String(no)); await s.proj.keyboard.press('Enter');
    await until(async () => (await s.where()).includes(`第 ${no} 題`)); await sleep(2500);
    await s.next(300); ok(`${kind} 答錯：倒數蓋章後開放`, await waitOpen(s, false), await s.hostTxt());
    const tap = (i) => s.phones[i].evaluate(() => window.__team.pressAt(performance.now() + window.__team.offset));
    const judge = async (arg) => { await s.click(`[data-cmd="buzzJudge"][data-arg="${arg}"]`); };
    const can = (i) => s.phones[i].evaluate(() => !!document.querySelector('#big'));
    const alive = async (label) => ok(label, !(await s.view()).rev && /開放搶答中/.test(await s.hostTxt()), await s.hostTxt());
    await sleep(700);
    if (together) {   // 指定空格：倒數後 4 組都先按了（排隊），一組一組答錯
      for (let i = 0; i < 4; i++) { await tap(i); await sleep(80); }
      ok(`${kind} 答錯：第 1 名回答`, await until(async () => /答對 ＋/.test(await s.hostTxt())), await s.hostTxt());
      for (let i = 0; i < 3; i++) await judge('no');
      ok(`${kind} 答錯：最後一組回答時按鈕寫「繼續搶」`, /答錯 繼續搶/.test(await s.hostTxt()), await s.hostTxt());
      await judge('no');
      ok(`${kind} 答錯：全部組都答錯＝鎖住、不公布，主持人有「開放新一輪搶答」「直接公布」`, !(await s.view()).rev && /開放新一輪搶答/.test(await s.hostTxt()) && /直接公布/.test(await s.hostTxt()), await s.hostTxt());
      await s.click('[data-cmd="buzzGiveUp"]');
      ok(`${kind} 答錯：按「直接公布」才公布`, (await s.view()).rev, await s.hostTxt());
    } else {   // 台詞填空：一組答錯 → 其他組可再搶 → 給短提示 → 全部答錯 → 開放新一輪
      await press(s, 0); await judge('no');
      await alive(`${kind} 答錯：第 1 組答錯後不公布、繼續開放`);
      await sleep(300);
      ok(`${kind} 答錯：答錯的組鎖住、其他組可以再搶`, !(await can(0)) && (await can(1)), await s.phones[0].evaluate(() => document.body.innerText));
      await s.tip(); ok(`${kind} 答錯：之後還能給短提示`, (await s.view()).shown.length > 0 && !(await s.view()).rev, await s.view());
      await alive(`${kind} 答錯：給提示後搶答仍開著`);
      for (const i of [1, 2, 3]) { ok(`${kind} 答錯：第 ${i + 1} 組搶得到`, await press(s, i), await s.hostTxt()); await judge('no'); }
      ok(`${kind} 答錯：全部鎖住、不公布`, !(await s.view()).rev && /開放新一輪搶答/.test(await s.hostTxt()), await s.hostTxt());
      await s.click('[data-cmd="buzzAgain"]'); await sleep(300);
      ok(`${kind} 答錯：開放新一輪後每組都能按`, (await Promise.all([0, 1, 2, 3].map(can))).every(Boolean));
      const before = await s.scores();
      await press(s, 0); await judge('ok');
      ok(`${kind} 答錯：新一輪答對＝公布並加分`, (await s.view()).rev && (await s.scores())[0] === before[0] + 1, [before, await s.scores()]);
    }
    await s.close();
  }

  /* ===== 沒有手機 ===== */
  s = await session(browser, 0, '沒手機 ');
  ckEntry('沒手機 第 1 題', s.entry);
  const key = async (k, ms) => { await s.proj.keyboard.press(k); await sleep(ms || 700); };
  for (let k = 0; k < ITEMS.length; k++) {
    const [kind] = ITEMS[k], whole = kind === '整句';
    await sleep(1000);
    await check(s, kind, 0, '沒手機', 'wait');
    await key('ArrowRight', 4500); await check(s, kind, 0, '沒手機倒數後', 'open');
    await s.tip(); await check(s, kind, 1, '沒手機');
    const before = await s.scores();
    await s.click('#host [data-score="0"][data-sign="1"]'); await sleep(600);   // 第一次走到這題（還沒公布過，分數才會算）
    ok(`沒手機 ${kind}：短提示時點組加分${whole ? '＝直接公布' : '照舊只加分'}`, (await s.view()).rev === whole && (await s.scores())[0] === before[0] + 1, await s.scores());
    if (!whole) await key('ArrowRight', 1200);
    await check(s, kind, 2, '沒手機');
    await key('ArrowLeft'); await check(s, kind, 1, '沒手機公布後←', 'open');
    // 一字一字往下揭，最後一個字不揭
    for (let i = 0; i < 20 && (await s.host.$('#host [data-cmd="tip"]:not([disabled])')); i++) await s.click('#host [data-cmd="tip"]');
    ok(`沒手機 ${kind}：提示用完只剩最後一個字沒揭`, (await s.view()).shown === [...info[kind].ans].slice(0, -1).join(''), await s.view());
    await key('ArrowRight', 1200);
    ok(`沒手機 ${kind}：再走到公布`, (await s.view()).rev);
    if (k < ITEMS.length - 1) { const timing = entryTiming(s.proj); await key('ArrowRight', 300); if (!(await until(async () => (await s.where()).includes(`第 ${k + 2} 題`), 700))) await key('ArrowRight', 300); ok(`沒手機 到第 ${k + 2} 題`, await until(async () => (await s.where()).includes(`第 ${k + 2} 題`), 4000), await s.where()); ckEntry(`沒手機 到第 ${k + 2} 題`, await timing); }
  }
  await s.close();

  ok('console 沒有錯誤', !errors.length, errors.slice(0, 8));
  console.log(`${pass}/${total} 通過`);
  await browser.close();
  process.exit(pass === total ? 0 : 1);
})().catch((e) => { console.error(e); console.log(errors); process.exit(1); });
