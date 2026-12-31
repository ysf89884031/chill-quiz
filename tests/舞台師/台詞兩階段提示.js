// 整句猜台詞（老大 2026-12-24；2026-12-30 改流程）：圖片 → 1 秒後字框（一字一格）→（第 1 下）3、2、1、蓋章後開放搶答 →（第 2 下）短提示（開頭字／前一句）→（第 3 下）公布。
// 前置：python3 -I server/chill_server.py --no-browser --ip 192.168.1.50 &   （埠 8800～8810，看啟動訊息）
// 用法：PORT=8800 NODE_PATH=/opt/node-tools/node_modules node tests/舞台師/台詞兩階段提示.js   （也可用 BASE=http://localhost:8800/）
// 截圖（投影 1920×1080、主持人手機 390×844）：設 SHOT=<資料夾> 才存。
// 題目用 bank/ 的真資料：quote.hint／hintBefore 的出題卡所在的獨立關卡；不改任何檔。
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const { data } = require('./選關');
const BASE = process.env.BASE || `http://localhost:${process.env.PORT || 8800}/`;
const SHOT = process.env.SHOT || '';
const ROOT = path.join(__dirname, '..', '..');
if (SHOT) fs.mkdirSync(SHOT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, total = 0; const errors = [];
const ok = (name, cond, extra) => { total++; if (cond) pass++; console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond || extra === undefined ? '' : '  ' + JSON.stringify(extra))); };
async function until(fn, ms = 8000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await sleep(80); } return false; }

// 出題卡 → 產生的 -quote 題
const cards = {};
const m = /\/\*BANK\*\/\s*(\[[\s\S]*?\])\s*\/\*END\*\//g, src = fs.readFileSync(path.join(ROOT, 'bank/pic.js'), 'utf8');
for (let x; (x = m.exec(src));) for (const c of JSON.parse(x[1])) if (c.quote) cards[c.id + '-quote'] = c.quote;
const isStaged = (id) => !!cards[id] && !!(cards[id].hint || cards[id].hintBefore);
const staged = (data.freeRounds || []).find((r) => r.ids.length && r.ids.every(isStaged));
const normal = (data.freeRounds || []).find((r) => cards[r.ids[0]] && !isStaged(r.ids[0]));
const letters = (s) => [...String(s)].filter((c) => /[\p{L}\p{N}]/u.test(c)).join('');

async function session(browser, nPhones, round, tag) {
  const ctxs = [];
  const mk = async (w, h, who) => {
    const c = await browser.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block' }); ctxs.push(c);
    const p = await c.newPage();
    p.on('console', (e) => { if (e.type() === 'error' && !/favicon|404|ERR_ABORTED/.test(e.text() + e.location().url)) errors.push(`[${tag}${who}] ${e.text()}`); });
    p.on('pageerror', (e) => errors.push(`[${tag}${who}] pageerror ${e.message}`));
    return p;
  };
  const proj = await mk(1920, 1080, '投影'), host = await mk(390, 844, '主持人'), phones = [];
  const s = { proj, host, phones, close: () => Promise.all(ctxs.map((c) => c.close())) };
  s.scr = () => proj.evaluate(() => document.getElementById('stage').dataset.screen);
  s.click = async (sel) => { await host.click(sel); await sleep(450); };
  s.scores = () => proj.evaluate(() => JSON.parse(localStorage.getItem('chillquiz.game')).teams.map((t) => t.score));
  s.hostTxt = () => host.evaluate(() => document.getElementById('host').innerText.replace(/\s+/g, ' '));
  s.where = () => host.evaluate(() => document.getElementById('where').innerText);
  // 投影上目前看得到的狀態（透明度 0 的字不算看得到）
  s.view = () => proj.evaluate(() => {
    const st = document.getElementById('stage'), body = document.getElementById('qbody');
    const seen = (e) => !!e && e.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    const card = body.querySelector('.f-card'), frame = body.querySelector('.f-frame'), race = document.querySelector('#buzz .bz-race'), timer = document.getElementById('timer');
    const box = (e) => e.getBoundingClientRect();
    const walker = document.createTreeWalker(st, NodeFilter.SHOW_TEXT); let text = '';
    for (let n = walker.nextNode(); n; n = walker.nextNode()) if (seen(n.parentElement)) text += n.textContent;
    const sq = [...body.querySelectorAll('.sb i')], inside = (a, b) => a.left >= b.left - 1 && a.right <= b.right + 1 && a.top >= b.top - 1 && a.bottom <= b.bottom + 1;
    const cr = box(card), rr = race && seen(race) ? box(race) : null;
    return {
      rev: st.classList.contains('is-revealed'), card: seen(card), race: st.classList.contains('bz-open'), timer: !!timer && !timer.hidden && seen(timer),
      boxes: seen(card) ? sq.length : 0, filled: sq.map((i) => (seen(i.firstElementChild) ? i.textContent : '')).join(''),
      before: [...body.querySelectorAll('.stage-before')].filter(seen).map((e) => e.textContent).join(''),
      ctx: [...body.querySelectorAll('.ctx:not(.stage-before)')].filter(seen).length, text,
      fit: !seen(card) || (card.scrollHeight <= card.clientHeight + 2 && card.scrollWidth <= card.clientWidth + 2 && inside(cr, box(frame)) && sq.every((i) => inside(box(i), cr)) && cr.height <= box(frame).height * 0.46),
      raceHit: !!rr && seen(card) && rr.left < cr.right && cr.left < rr.right && rr.top < cr.bottom && cr.top < rr.bottom
    };
  });
  s.shot = async (name) => { if (!SHOT) return; await sleep(500); await proj.screenshot({ path: path.join(SHOT, name + '_投影.png') }); await host.screenshot({ path: path.join(SHOT, name + '_主持人.png') }); };

  // 主持人手機在 375×667 小螢幕：整頁、念題框、按鈕各被裁掉幾 px（全部要是 0）
  s.clip = async (name) => {
    await host.setViewportSize({ width: 375, height: 667 }); await sleep(200);
    const r = await host.evaluate(() => {
      const h = document.getElementById('host'), q = h.querySelector('.qbox'), over = (e) => Math.max(0, e.scrollHeight - e.clientHeight, e.scrollWidth - e.clientWidth);
      const out = { page: over(h), qbox: 0, btn: 0 };
      if (q) { const a = q.getBoundingClientRect(), b = q.firstElementChild.getBoundingClientRect(); out.qbox = Math.round(Math.max(0, a.top - b.top, b.bottom - a.bottom)); }
      h.querySelectorAll('button').forEach((e) => { const b = e.getBoundingClientRect(); out.btn = Math.round(Math.max(out.btn, over(e), b.bottom - innerHeight)); e.querySelectorAll('b, small').forEach((t) => { const c = t.getBoundingClientRect(); out.btn = Math.round(Math.max(out.btn, b.top - c.top, c.bottom - b.bottom)); }); });
      return out;
    });
    if (SHOT && name) await host.screenshot({ path: path.join(SHOT, name + '_主持人375.png') });
    await host.setViewportSize({ width: 390, height: 844 }); await sleep(100);
    return r;
  };
  const clipOk = (r) => !r.page && !r.qbox && !r.btn;
  s.clipCheck = async (label, name) => { const r = await s.clip(name); ok(`${label}：主持人手機 375×667 裁切 0 px`, clipOk(r), r); };

  await proj.goto(BASE + 'index.html'); await proj.waitForSelector('[data-act="start"]'); await sleep(500);
  await host.goto(BASE + 'presenter.html'); await sleep(800);
  await s.click('[data-cmd="next"]'); await until(async () => (await s.scr()) === 'teams');
  for (let i = 0; i < nPhones; i++) { const p = await mk(390, 844, '組' + (i + 1)); await p.goto(BASE + 'team.html'); phones.push(p); await p.waitForSelector(`[data-t="${i}"]`); await p.click(`[data-t="${i}"]`); }
  if (nPhones) await sleep(1500);
  await s.click('#host [data-cmd="next"]'); await until(async () => (await s.scr()) === 'pick'); await sleep(500);
  await s.click(`[data-pv="cat"][data-id="${round.category}"]`); await s.click(`[data-single="${round.key}"]`);
  await until(async () => (await s.scr()) === 'intro', 30000);
  await host.keyboard.press('PageDown'); await until(async () => (await s.scr()) === 'q'); await sleep(3000);
  return s;
}

// 一個階段的共同檢查。n：0 圖片＋字框、1 短提示、2 公布
async function check(s, id, n, label) {
  await sleep(750);
  const c = cards[id], ans = letters(c.text), v = await s.view(), h = await s.hostTxt();
  const t = `${label} ${id} ${['圖片＋字框', '短提示', '公布'][n]}`;
  const hint = n === 1 && c.hint ? letters(c.hint) : '';
  await s.clipCheck(t, /121|105/.test(id) && !/←/.test(label) ? `${label}_${id}_${n}` : '');
  ok(`${t}：版面不超出字框`, v.fit && !v.raceHit, v);
  ok(`${t}：格子與露出的字`, v.card && v.boxes === [...ans].length && v.filled === (n === 2 ? ans : hint) && !!v.before === (n >= 1 && !!c.hintBefore) && (n === 2 || v.ctx === 0) && v.rev === (n === 2), v);
  if (n < 2) {
    ok(`${t}：投影看不到答案`, !letters(v.text).includes(ans), v.text);
    if (s.phones.length) ok(`${t}：組手機頁沒有答案`, (await Promise.all(s.phones.map((p) => p.evaluate(() => document.body.innerText)))).every((x) => !letters(x).includes(ans)));
    const tip = c.hint ? '提示（開頭字）' : '提示（前一句）';
    if (!s.phones.length && n === 0) v.race = true;
    const now = n === 1 ? tip : v.race ? '搶答中' : '圖片＋題目', nx = n === 1 ? '公布答案' : '給' + tip;
    ok(`${t}：主持人手機階段與按鈕`, h.includes(now) && h.includes(nx), h);
  }
}

(async () => {
  if (!staged || !normal) throw new Error('rounds.json 找不到兩階段台詞關或一般台詞關');
  console.log('兩階段關', staged.key, '一般關', normal.key);
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required'] });

  /* ===== 手機搶答 ===== */
  let s = await session(browser, 4, staged, '手機 ');
  const ids = staged.ids;
  const press = async (i) => { await s.phones[i].evaluate(() => window.__team.pressAt(performance.now() + window.__team.offset)); await until(async () => /答對 ＋/.test(await s.hostTxt()), 3000); await s.clipCheck(`手機 有人搶到、回答中（組 ${i + 1}）`, i === 0 ? '手機_回答中' : ''); };
  const judge = async (a) => { await s.click(`[data-cmd="buzzJudge"][data-arg="${a}"]`); };
  const fwd = () => s.click('#host [data-cmd="next"]:not([disabled])');
  const back = () => s.click('#host [data-cmd="prev"]');
  // 第 1 下：進題目圖片＋字框自動出現、不能搶；按一下倒數 3、2、1、蓋章後才開放
  const countDown = async (go, label) => {
    await sleep(1500);
    const v = await s.view(), pic = await s.proj.evaluate(() => !!document.querySelector('.fig-img') && document.querySelector('.fig-img').checkVisibility({ visibilityProperty: true }));
    ok(`${label}：按之前圖片＋字框已出現、不能搶`, pic && v.card && !v.race && /開始倒數/.test(await s.hostTxt()), v);
    await go(); await sleep(600);
    ok(`${label}：倒數中不能搶`, !(await s.view()).race && /倒數 3、2、1/.test(await s.hostTxt()), await s.hostTxt());
  };
  for (let k = 0; k < ids.length; k++) {
    const id = ids[k], tag = String(k + 1).padStart(2, '0') + '_' + id;
    await countDown(() => fwd(), `手機 ${id}`);
    ok(`手機 ${id}：蓋章後開放搶答`, await until(async () => (await s.view()).race, 6000));
    await check(s, id, 0, '手機'); await s.shot(tag + '_1圖片字框');
    await fwd(); await check(s, id, 1, '手機'); await s.shot(tag + '_2短提示');
    await back(); await check(s, id, 0, '手機←');
    const before = await s.scores();
    if (k < 3) {   // 第 1～3 題：在圖片＋字框（第 1 題）／短提示（第 2、3 題）時答對 → 直接公布
      if (k > 0) await fwd();
      if (k === 2) { await press(0); await judge('no'); ok(`手機 ${id}：答錯不公布、繼續搶`, !(await s.view()).rev); }
      await press(1); await judge('ok'); await sleep(400);
      const v = await s.view(), after = await s.scores();
      ok(`手機 ${id}：${k ? '短提示' : '圖片＋字框'}時答對直接公布、加分`, v.rev && after[1] === before[1] + 1, { v: v.rev, before, after });
    } else if (k === 3) {
      await fwd();
      await s.click('#host [data-cmd="buzzGiveUp"]');
    } else {   // 第 5 題起：沒人搶，第 2 下短提示、第 3 下（翻頁器）公布
      await fwd(); await sleep(900); await s.host.keyboard.press('PageDown');   // 這時按鈕是「公布答案」，翻頁器「下一頁」也可以
    }
    await check(s, id, 2, '手機'); await s.shot(tag + '_3公布');
    if (k === 3) {   // 公布後 ← 一階一階退回
      for (const n of [1, 0]) { await back(); await check(s, id, n, '手機公布後←'); }
      ok(`手機 ${id}：退回後有「開放搶答」`, /開放搶答/.test(await s.hostTxt()), await s.hostTxt());
      await s.click('#host [data-cmd="buzzStart"]'); ok(`手機 ${id}：退回後重新開放`, await until(async () => (await s.view()).race, 3000));
      await fwd(); await s.click('#host [data-cmd="buzzGiveUp"]');
    }
    if (k < ids.length - 1) { await sleep(500); await fwd(); ok(`手機 到第 ${k + 2} 題`, await until(async () => (await s.where()).includes(`第 ${k + 2} 題`), 4000), await s.where()); await sleep(1000); }
  }
  await s.close();

  /* ===== 沒有手機 ===== */
  s = await session(browser, 0, staged, '沒手機 ');
  const key = async (k) => { await s.proj.keyboard.press(k); await sleep(450); };
  for (let k = 0; k < ids.length; k++) {
    const id = ids[k];
    await sleep(1500); await key('ArrowRight'); await sleep(4200);
    await check(s, id, 0, '沒手機');
    let v = await s.view();
    if (k === 0) { await sleep(2500); v = await s.view(); }
    ok(`沒手機 ${id}：沒有作答倒數圈、不開搶答`, !v.timer && !v.race && !v.rev, v);
    await key('ArrowRight'); await check(s, id, 1, '沒手機'); if (k === 1) await s.shot('沒手機_短提示');
    await key('ArrowLeft'); await check(s, id, 0, '沒手機←');
    const before = await s.scores();
    if (k === 0) { await key('2'); ok(`沒手機 ${id}：圖片＋字框時按數字鍵加分＝直接公布`, (await s.view()).rev && (await s.scores())[1] === before[1] + 1, await s.scores()); }
    else if (k === 1 || k === 2) {
      if (k === 2) await key('ArrowRight');
      await s.click('#host [data-score="0"][data-sign="1"]');
      ok(`沒手機 ${id}：${k === 2 ? '短提示' : '圖片＋字框'}時主持人手機點組加分＝直接公布`, (await s.view()).rev && (await s.scores())[0] === before[0] + 1, await s.scores());
    } else if (k === 3) {
      await s.click('#host [data-score="0"][data-sign="-1"]');
      ok(`沒手機 ${id}：扣分不公布`, !(await s.view()).rev);
      for (let i = 0; i < 2; i++) await key('ArrowRight');
    } else for (let i = 0; i < 2; i++) await key('ArrowRight');   // 按鍵一路到公布，不被倒數擋住
    await check(s, id, 2, '沒手機');
    if (k === 0) { for (const n of [1, 0]) { await key('ArrowLeft'); await check(s, id, n, '沒手機公布後←'); } await key('ArrowLeft'); ok('沒手機 第 1 題退到底再按 ← 回關卡標題頁', (await s.scr()) === 'intro', await s.scr()); await key('ArrowRight'); await sleep(1500); await key('ArrowRight'); await sleep(4200); for (let i = 0; i < 2; i++) await key('ArrowRight'); }
    if (k < ids.length - 1) { await key('ArrowRight'); if (!(await until(async () => (await s.where()).includes(`第 ${k + 2} 題`), 700))) await key('ArrowRight');   /* 沒加分換題會先提醒一次（S-8） */ ok(`沒手機 到第 ${k + 2} 題`, await until(async () => (await s.where()).includes(`第 ${k + 2} 題`), 4000), await s.where()); await sleep(900); }
  }
  await s.close();

  /* ===== 台詞填空（沒有兩欄）：流程相同（2026-12-30），但是文字搶答；細節見 台詞三下.js ===== */
  for (const n of [4, 0]) {
    const label = n ? '一般題(手機)' : '一般題(沒手機)';
    s = await session(browser, n, normal, label);
    let v = await s.view();
    ok(`${label}：進題目字框自動出現、還沒開放搶答`, v.card && !v.race && !v.rev, v);
    ok(`${label}：沒有整句的格子`, v.boxes === 0 && !/開放搶答中/.test(await s.hostTxt()), await s.hostTxt());
    ok(`${label}：台詞是文字搶答、沒有作答倒數圈`, !v.timer, v);
    await s.click('#host [data-cmd="next"], #host [data-cmd="buzzStart"]'); v = await s.view();
    ok(`${label}：第 1 下開始倒數`, /倒數 3、2、1/.test(await s.hostTxt()) && !v.rev, await s.hostTxt());
    await sleep(4000);
    if (!n) {
      await s.click('#host [data-score="0"][data-sign="1"]'); ok(`${label}：加分不會公布`, !(await s.view()).rev);
      await s.proj.keyboard.press('ArrowLeft'); await sleep(900); ok(`${label}：第 0 步按 ← 回上一頁`, (await s.scr()) === 'intro', await s.scr());
    }
    await s.close();
  }

  ok('console 沒有錯誤', !errors.length, errors.slice(0, 8));
  console.log(`${pass}/${total} 通過`);
  await browser.close();
  process.exit(pass === total ? 0 : 1);
})().catch((e) => { console.error(e); console.log(errors); process.exit(1); });
