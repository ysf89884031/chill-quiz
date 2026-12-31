// 測試共用：依條件從 bank/rounds.json 挑關卡與題組（不寫死關卡 key，資料重排後不會壞）
const fs = require('fs'), path = require('path');
/* 團存檔（2026-12-25）：投影頁開啟後要先選存檔。require 本檔的測試，每個瀏覽器分身自動建一個空的測試存檔並在開頁時選它
   （要自己操作選存檔畫面的測試：require 後設 lib.autoSave = false；只建存檔不自動選：'seed'，或在頁面的 localStorage 設 chillquiz.testnopick）。存檔寫進 localStorage，id 記在 chillquiz.testsave。 */
function SEED(pick) {
  try {
    let id = localStorage.getItem('chillquiz.testsave');
    if (!id) { id = 't' + Math.random().toString(36).slice(2, 8); localStorage.setItem('chillquiz.testsave', id); }
    const d = JSON.parse(localStorage.getItem('chillquiz.saves') || 'null') || { v: 1, saves: [], tomb: {}, undo: null, last: '' };
    if (!d.saves.some((s) => s.id === id)) { d.saves.push({ id, name: '測試團' + id.slice(1, 4), nameAt: '', gen: 0, created: new Date().toISOString(), last: '', rounds: {}, qs: {}, assets: {} }); localStorage.setItem('chillquiz.saves', JSON.stringify(d)); }
    if (!pick || localStorage.getItem('chillquiz.testnopick')) return;   // 只建存檔、不自動選（測試要自己點）
    const tick = () => {
      const st = document.getElementById('stage');
      if (st && st.dataset.screen === 'saves' && /waiting|main/.test(st.dataset.role)) { const b = st.querySelector(`button[data-sv="use:${id}"]`); if (b) return b.click(); }
      if (st && st.dataset.screen && !['saves', 'title'].includes(st.dataset.screen)) return;
      setTimeout(tick, 60);
    };
    tick();
  } catch (e) { /* 非網頁 */ }
}
const { chromium } = require('playwright');
const launch = chromium.launch.bind(chromium);
/* 「只顯示已核准關卡」（2026-12-31）投影頁預設打開；舊測試寫的時候沒有這個開關，測試瀏覽器裡把預設值改成關掉
   （攔 js/core.js 只改預設值，不動 localStorage，不影響各測試自己放的設定）。要照真的預設：require 後設 lib.approvedOnly = true。 */
const APPR_DEFAULT = 'approvedOnly: { on: true }';
const approvedOff = (c) => c.route(/\/js\/core\.js(\?|$)/, (r) => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'js', 'core.js'), 'utf8');
  if (!src.includes(APPR_DEFAULT)) throw new Error('js/core.js 找不到 ' + APPR_DEFAULT);
  r.fulfill({ contentType: 'application/javascript; charset=utf-8', body: src.replace(APPR_DEFAULT, 'approvedOnly: { on: false }') });
});
/* 倒數、蓋章四個開關（2026-12-31）預設全部關掉；舊測試寫的時候是開著的，測試瀏覽器裡把預設值改回打開（同上，只改預設值）。要照真的預設：require 後設 lib.newDefaults = true。 */
const CD_DEFAULT = 'answerOn: false, preOn: false, ansRingOn: false, stamp: false';
const cdOn = (c) => c.route(/\/js\/core\.js(\?|$)/, (r) => {
  let src = fs.readFileSync(path.join(__dirname, '..', '..', 'js', 'core.js'), 'utf8');
  if (!src.includes(CD_DEFAULT)) throw new Error('js/core.js 找不到 ' + CD_DEFAULT);
  src = src.replace(CD_DEFAULT, 'answerOn: true, preOn: true, ansRingOn: true, stamp: true');
  if (!module.exports.approvedOnly) src = src.replace(APPR_DEFAULT, 'approvedOnly: { on: false }');
  r.fulfill({ contentType: 'application/javascript; charset=utf-8', body: src });
});
chromium.launch = async (...a) => {
  const b = await launch(...a), newContext = b.newContext.bind(b);
  b.newContext = async (...o) => { const c = await newContext(...o); if (Object.keys(PINS).length) await routePins(c); if (!module.exports.approvedOnly) await approvedOff(c); if (!module.exports.newDefaults) await cdOn(c); const mode = module.exports.autoSave; if (mode !== false) await c.addInitScript(SEED, mode !== 'seed'); return c; };
  return b;
};
const ROOT = path.join(__dirname, '..', '..');
const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'bank/rounds.json'), 'utf8'));
const Q = {};   // 題號 → 題目
for (const f of fs.readdirSync(path.join(ROOT, 'bank'))) {
  if (!f.endsWith('.js')) continue;
  const m = /addQuestions\([^,]+,\s*\/\*BANK\*\/([\s\S]*?)\/\*END\*\//.exec(fs.readFileSync(path.join(ROOT, 'bank', f), 'utf8'));
  if (m) for (const q of JSON.parse(m[1])) Q[q.id] = q;
}
const round = (key) => data.rounds.find((r) => r.key === key);
const all = (r, f) => !r.series && r.ids.every((id) => Q[id] && Q[id].status !== 'off' && f(Q[id]));
// 前面連續幾題符合條件（2026-12-26：題組裡已沒有整關都是純文字問答的關卡，改成「前 LEAD 題都是」就算；手機搶答.js 會用到第 4 題）
const LEAD = 4;
const lead = (r, f) => { if (r.series) return 0; let n = 0; for (const id of r.ids) { if (!Q[id] || Q[id].status === 'off' || !f(Q[id])) break; n++; } return n; };
const plain = (v) => !v || typeof v !== 'object' || !(v.image || v.audio || v.video || v.anim);
const KINDS = {
  選擇題: (r) => all(r, (q) => q.type === 'choice' && plain(q.question) && q.wrong.every(plain)),
  文字問答: (r) => lead(r, (q) => q.type === 'open' && plain(q.question)) >= LEAD,   // 手機走「倒數 3、2、1」搶答
};
// 第一個同時含指定種類關卡的題組 → { group: 題組序號, keys: [關卡 key…] }
function pick(...kinds) {
  for (let i = 0; i < data.groups.length; i++) {
    const rs = data.groups[i].rounds.map(round).filter((r) => r && !r.demo);
    const keys = kinds.map((k) => (rs.find(KINDS[k]) || {}).key);
    if (keys.every(Boolean)) return { group: i, keys, pin: (ctx, n) => pin(ctx, keys[kinds.indexOf('文字問答')], n) };
  }
  // 題庫重排後題組裡可能沒有「整關都是純文字選擇題」「前幾題都是純文字問答」的關卡：缺的那種挑同題組另一個一般關卡，
  // 整關換成該種題目（開分身時自動套用；手機搶答.js 另用 pin 指定題數）
  const WANT = { 選擇題: (q) => q.type === 'choice' && plain(q.question) && q.wrong.every(plain), 文字問答: (q) => q.type === 'open' && plain(q.question) };
  for (let i = 0; i < data.groups.length; i++) {
    const rs = data.groups[i].rounds.map(round).filter((r) => r && !r.demo);
    const keys = kinds.map((k) => (rs.find(KINDS[k]) || {}).key);
    let done = true;
    kinds.forEach((k, j) => {
      if (keys[j]) return;
      const other = rs.find((r) => !r.series && !keys.includes(r.key) && r.key !== 'animeOP');
      if (!other) { done = false; return; }
      keys[j] = other.key;
      PINS[other.key] = idsOf(WANT[k], 10);
    });
    if (done) return { group: i, keys, pinned: true, pin: (ctx, n) => pin(ctx, keys[kinds.indexOf('文字問答')], n) };
  }
  throw new Error('rounds.json 裡沒有同時含「' + kinds.join('、') + '」關卡的題組');
}
// 要用到更多題純文字問答時（例如手機搶答.js 用到第 5 題）：只在測試瀏覽器裡把這個關卡換成 n 題純文字問答（題號取自題組裡的關卡，不改 bank/）
function pin(ctx, key, n = 10) {
  if (!key) throw new Error('pin 要先 pick 文字問答');
  PINS[key] = idsOf((q) => q.type === 'open' && plain(q.question), n);
  return routePins(ctx);
}
// 題組裡的一般關卡中挑 n 題符合條件的題號
function idsOf(f, n) {
  const inG = new Set(data.groups.flatMap((g) => g.rounds)), seen = new Set(), ids = [];
  for (const r of data.rounds) if (!r.series && inG.has(r.key)) for (const id of r.ids) { const q = Q[id]; if (q && q.status !== 'off' && f(q) && !seen.has(id)) { seen.add(id); ids.push(id); } }
  if (ids.length < n) throw new Error('題組裡符合條件的題目只有 ' + ids.length + ' 題');
  return ids.slice(0, n);
}
const PINS = {};   // 關卡 key → 換成的題號（只在測試瀏覽器裡換，不改 bank/）
function routePins(ctx) {
  return ctx.route('**/bank/rounds.json*', (r) => { const d = JSON.parse(fs.readFileSync(path.join(ROOT, 'bank/rounds.json'), 'utf8')); d.rounds.forEach((x) => { if (PINS[x.key]) x.ids = PINS[x.key]; }); r.fulfill({ contentType: 'application/json', body: JSON.stringify(d) }); });
}
// 題組裡含某玩法（play，例如「猜歌名」「歌詞填空」）題數最多的一般關卡 key（2026-12-26 起音樂關各玩法混在同一關，舊的 zhSongName1、zhLyrics1 已不在）
function most(play) {
  const inG = new Set(data.groups.flatMap((g) => g.rounds)), n = (r) => r.ids.filter((i) => Q[i] && Q[i].status !== 'off' && Q[i].play === play).length;
  const r = data.rounds.filter((x) => !x.series && !x.hidden && inG.has(x.key) && n(x)).sort((a, b) => n(b) - n(a))[0];
  if (!r) throw new Error('rounds.json 的題組裡沒有含「' + play + '」的關卡');
  return r.key;
}
// 第 i 個題組的追分關（題組的 chase＝第幾關，示範關不算；系列或一般關卡都行）→ { group, groupKey, key, series, title: 關卡名（系列＝作品名）, first: 第 1 關 key }
function chaseAt(i) {
  const g = data.groups[i], keys = g ? g.rounds.filter((k) => k !== 'demo') : [], r = g && round(keys[(g.chase || 0) - 1]);
  if (!r) throw new Error('rounds.json 第 ' + (i + 1) + ' 個題組沒有指定追分關');
  return { group: i, groupKey: g.key, key: r.key, series: !!r.series, title: r.name.replace(/^系列(關卡：|・)/, '').split(' ')[0], first: keys[0] };
}
// 要放進測試關卡的題目：素材被撤下（未審查）的題目畫面上不存在，所以先開一次網頁確認。
// wants：[[偏好題號, 種類?]…]；偏好題號還在（也符合種類）就用它，否則從 rounds.json 出現過的題號找同種類的另一題。回傳 [{ id, image }]
async function resolve(browser, base, wants) {
  const ctx = await browser.newContext({ serviceWorkers: 'block' }), p = await ctx.newPage();
  await p.goto(base + 'index.html'); await p.waitForSelector('[data-act="start"]');
  const cand = [...new Set((data.rounds.concat(data.freeRounds || [], [data.demo || { ids: [] }])).flatMap((r) => r.ids))];
  p.on('console', (m) => { if (/台詞填空可用/.test(m.text())) console.log(m.text()); });
  const out = await p.evaluate(([wants, cand]) => {
    const Q = window.QUIZ, used = new Set(), img = (q) => q.image || (q.question || {}).image || '';
    const is = (q, kind) => {
      const t = Q.types[q.type].template(q);
      return kind === '台詞' ? q.type === 'fill' && t === 'F' && !img(q) : kind === '圖片台詞' ? q.type === 'fill' && t === 'F' && !!img(q) : kind === '看圖' ? q.type === 'open' && t === 'E' && !!img(q)
        : kind === '看圖放大' ? is(q, '看圖') && Q.types.open.plan(q, { flow: 'direct', opts: Q.types.open.build(q, 4, () => 0) }).reveal > 2 : true;
    };
    return wants.map(([id, kind]) => {
      const ok = (i) => { const q = Q.findQ(i); return !!q && !used.has(i) && is(q, kind); };
      const other = () => cand.find((i) => ok(i) && !wants.some((w) => w[0] === i));
      let hit = ok(id) ? id : other();
      if (!hit && kind === '台詞') { kind = '圖片台詞'; hit = other(); if (hit) console.log('沒有不帶圖的台詞填空可用，改用帶圖的'); }
      if (!hit) return { id: null, want: id, kind };
      used.add(hit); return { id: hit, image: img(Q.findQ(hit)) };
    });
  }, [wants, cand]);
  await ctx.close();
  const miss = out.filter((x) => !x.id);
  if (miss.length) throw new Error('找不到可用的測試題：' + miss.map((x) => x.kind + '（原本 ' + x.want + '）').join('、'));
  return out;
}
// 投影頁開啟後先等約 3 秒看有沒有別的投影頁（等待中不收任何操作），接著待命／主控
const opened = (p) => p.waitForSelector('#stage[data-role="waiting"], #stage[data-role="main"]', { state: 'attached', timeout: 20000 });
// 停用中的頁面按兩次接手
async function takeOver(p) { await p.click('[data-gd="ask"]'); await p.click('[data-gd="yes"]'); await p.waitForSelector('#stage[data-role="main"]', { state: 'attached' }); }
// 把「玩過的關卡」寫進目前的測試存檔：keys＝關卡 key；replace＝true 時整份換掉（給空清單＝清掉紀錄）。下一次畫面重畫就生效
const setPlayed = (p, keys, replace) => p.evaluate(([keys, replace]) => {
  const d = JSON.parse(localStorage.getItem('chillquiz.saves')), id = localStorage.getItem('chillquiz.testsave'), s = d.saves.find((x) => x.id === id);
  s.gen++; if (replace) { s.rounds = {}; s.qs = {}; s.assets = {}; }
  const t = new Date().toISOString(); keys.forEach((k) => { s.rounds[k] = t; });
  localStorage.setItem('chillquiz.saves', JSON.stringify(d));
}, [keys, !!replace]);
// 一起答的題（2026-12-31）：出選項 1 秒後自動蓋章開始作答。answering＝主持人手機已在作答中；
// startAns＝還沒開始就按「開始作答／開始倒數」，已經自動開始就不用按
const answering = (host) => host.evaluate(() => /作答中/.test((document.getElementById('host') || {}).innerText || ''));
async function startAns(host) {
  for (let i = 0; i < 100; i++) {
    const b = await host.$('[data-cmd="buzzStart"]');
    if (b && await b.click({ timeout: 800 }).then(() => true, () => false)) return;
    if (await answering(host)) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error('主持人頁沒有「開始作答／開始倒數」，也沒有自動開始');
}
module.exports = { answering, startAns, setPlayed, autoSave: true, approvedOnly: false, opened, takeOver, resolve, data, questions: Q, pick, chaseAt, round, most };
