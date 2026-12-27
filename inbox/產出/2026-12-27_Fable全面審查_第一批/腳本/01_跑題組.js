// 2026-12-27 全面審查第一批：一個題組完整跑一輪（投影 1920×1080＋主持人手機 390×844＋各組手機 390×844，透過連線程式真的互傳）
// 主持人全部用主持人手機頁的按鈕操作；各組在手機上按選項、按搶答；主持人在手機上判對錯。
// 用法：node 01_跑題組.js <題組序號 0～4> ；環境變數 LIMIT＝只跑前幾關（除錯用）、NODEMO=1＝g01 也不玩示範關
// 只測試、不改任何檔案：連線程式自己開、自己關（只關自己開的那一個）；截圖寫到暫存資料夾，資料寫到 ../資料/跑題組_<題組key>.json
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), { spawn } = require('child_process');
const ROOT = path.join(__dirname, '..', '..', '..', '..');
const DATA = path.join(__dirname, '..', '資料');
const SHOTROOT = process.env.SHOTROOT || '/tmp/claude-0/s/534220451700/scratchpad/shots';
const GI = +process.argv[2] || 0;
const LIMIT = +process.env.LIMIT || 99;
const EXP = JSON.parse(fs.readFileSync(path.join(DATA, '題組題目.json'), 'utf8'));
const GROUP = EXP.groups[GI];
const OUTNAME = process.env.OUTNAME || ('跑題組_' + GROUP.key);
const SHOT = path.join(SHOTROOT, process.env.SHOTSUB || GROUP.key);
fs.mkdirSync(SHOT, { recursive: true });
const NT = GI === 4 ? 6 : 4;
const RATE = NT === 6 ? [0.85, 0.72, 0.6, 0.45, 0.3, 0.12] : [0.85, 0.6, 0.4, 0.12];
const NAMES = ['北極熊小隊', '元氣彈小隊', '一眼認牌隊', '鏡頭前的你', '海底撈月隊', '無敵破壞王'];
const PLAY_DEMO = GI === 0 && !process.env.NODEMO;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// 固定亂數種子：同一個題組重跑，各組答對答錯的安排相同
let seed = 20261227 + GI * 7919;
const rnd = () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const between = (a, b) => a + (b - a) * rnd();
const T0 = Date.now();
const log = (...a) => console.log(`[${GROUP.key} ${((Date.now() - T0) / 1000).toFixed(0)}s]`, ...a);
const pad2 = (n) => String(n).padStart(2, '0');

const out = { 題組: GROUP.key, 題組名: GROUP.name, 組數: NT, 組名: NAMES.slice(0, NT), 設定答對率: RATE, 追分預設: null, 開始時間: new Date().toISOString(), 流程: [], rounds: [], 題目: [], 追分: null, 最終排名: null, 卡住: [], 錯誤: [], 備註: [] };
const save = () => fs.writeFileSync(path.join(DATA, OUTNAME + '.json'), JSON.stringify(out, null, 1));
const events = [];   // console error、pageerror、讀取失敗
let srv = null, browser = null;

async function startServer() {
  srv = spawn('python3', ['-I', 'server/chill_server.py', '--no-browser', '--ip', '127.0.0.' + (11 + GI)], { cwd: ROOT, stdio: ['pipe', 'pipe', 'pipe'] });
  let buf = '';
  srv.stdout.on('data', (d) => { buf += d.toString(); });
  srv.stderr.on('data', (d) => { buf += d.toString(); });
  for (let i = 0; i < 100; i++) {
    const m1 = /投影畫面：http:\/\/localhost:(\d+)\//.exec(buf), m2 = /連線密碼：(\d+)/.exec(buf);
    if (m1 && m2) return { port: +m1[1], key: m2[1], pid: srv.pid };
    await sleep(200);
  }
  throw new Error('連線程式沒有印出埠號與密碼：' + buf);
}
const stopAll = async () => { try { if (browser) await browser.close(); } catch (e) {} try { if (srv) srv.kill('SIGTERM'); } catch (e) {} };
process.on('SIGINT', async () => { await stopAll(); process.exit(1); });
process.on('SIGTERM', async () => { await stopAll(); process.exit(1); });

/* ---------- 放進投影頁的量測程式：記下每個聲音、影片的播放狀況，以及載入失敗的圖片 ---------- */
const INIT = () => {
  window.__med = []; window.__imgErr = [];
  const reg = (m) => {
    if (m.__r) return; m.__r = 1; window.__med.push(m); m.__ev = []; m.__lo = null; m.__hi = null; m.__play0 = 0; m.__wall = 0;
    ['error', 'stalled', 'abort', 'ended', 'pause', 'playing', 'seeked'].forEach((e) => m.addEventListener(e, () => {
      if (m.__ev.length < 60) m.__ev.push([e, +m.currentTime.toFixed(2)]);
      if (e === 'playing') { m.__play0 = performance.now(); if (m.__lo === null) m.__lo = m.currentTime; }
      if ((e === 'pause' || e === 'ended') && m.__play0) { m.__wall += performance.now() - m.__play0; m.__play0 = 0; }
    }));
    m.addEventListener('timeupdate', () => { if (m.__lo === null || m.currentTime < m.__lo) m.__lo = m.currentTime; if (m.__hi === null || m.currentTime > m.__hi) m.__hi = m.currentTime; });
  };
  const op = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { reg(this); return op.apply(this, arguments); };
  const ol = HTMLMediaElement.prototype.load; HTMLMediaElement.prototype.load = function () { reg(this); return ol.apply(this, arguments); };
  document.addEventListener('error', (e) => { const t = e.target; if (t && t.tagName === 'IMG') window.__imgErr.push(t.currentSrc || t.src || ''); else if (t && (t.tagName === 'AUDIO' || t.tagName === 'VIDEO' || t.tagName === 'SOURCE')) window.__imgErr.push('媒體:' + (t.currentSrc || t.src || '')); }, true);
};
// 讀出並歸零（每題一份）
const MEDIA_SNAP = (reset) => {
  const base = (u) => decodeURIComponent(String(u || '').split('/').slice(-2).join('/'));
  const list = (window.__med || []).filter((m) => m.currentSrc || m.src).map((m) => {
    const wall = m.__wall + (m.__play0 ? performance.now() - m.__play0 : 0);
    const o = { 檔: base(m.currentSrc || m.src), 種類: m.tagName === 'VIDEO' ? '影片' : '聲音', 循環: !!m.loop, 靜音: !!m.muted, 播放中: !m.paused && !m.ended, 位置: +m.currentTime.toFixed(2), 長度: isFinite(m.duration) ? +m.duration.toFixed(2) : null, readyState: m.readyState, 錯誤碼: m.error ? m.error.code : 0, 播過範圍: m.__lo === null ? null : [+m.__lo.toFixed(2), +(m.__hi === null ? m.__lo : m.__hi).toFixed(2)], 實際播放秒: +(wall / 1000).toFixed(2), 事件: m.__ev.slice(), 在畫面上: document.contains(m) };
    if (reset) { m.__ev = []; m.__lo = null; m.__hi = null; m.__wall = 0; if (m.__play0) m.__play0 = performance.now(); }
    return o;
  });
  const imgs = [...document.images].filter((im) => (im.currentSrc || im.src) && im.complete && im.naturalWidth === 0).map((im) => base(im.currentSrc || im.src));
  const errs = (window.__imgErr || []).map(base); if (reset) window.__imgErr = [];
  return { 媒體: list.filter((x) => x.事件.length || x.播放中 || x.播過範圍), 圖片失敗: [...new Set(imgs.concat(errs))], 圖片數: [...document.images].filter((im) => im.getBoundingClientRect().width > 0).length };
};
/* 投影頁檢查：看得見的文字裡有沒有答案、DOM 裡有沒有；文字超出、被切、字級小於 24 */
const PAGE_CHECK = ({ answers, isChoice }) => {
  const norm = (s) => String(s || '').replace(/[\s〈〉《》「」『』，、。！？!?,.・･·:：；;（）()\-—~～'"“”‘’…]/g, '').toLowerCase();
  const W = innerWidth, H = innerHeight;
  const visOf = (el) => {   // 回傳 ''＝看得見；否則是看不見的原因
    for (let e = el; e && e !== document.documentElement; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.display === 'none') return '隱藏(display)'; if (cs.visibility === 'hidden') return '隱藏(visibility)'; if (+cs.opacity < 0.05) return '透明';
      if (e.hidden) return '隱藏(hidden)';
    }
    const cs = getComputedStyle(el), r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return '大小為零';
    if (parseFloat(cs.fontSize) < 1) return '字級為零';
    const c = /rgba?\(([^)]+)\)/.exec(cs.color); if (c) { const p = c[1].split(',').map(Number); if (p.length === 4 && p[3] < 0.05) return '文字透明'; }
    if (cs.webkitTextFillColor) { const c2 = /rgba\(([^)]+)\)/.exec(cs.webkitTextFillColor); if (c2 && +c2[1].split(',')[3] < 0.05 && cs.backgroundClip !== 'text' && cs.webkitBackgroundClip !== 'text') return '文字透明'; }
    if (r.right < 0 || r.bottom < 0 || r.left > W || r.top > H) return '在畫面外';
    // 翻牌的背面（backface-visibility: hidden 而且轉到背後）
    let m = new DOMMatrix(), back = false;
    for (let e = el; e && e !== document.body; e = e.parentElement) { const c = getComputedStyle(e); if (c.backfaceVisibility === 'hidden') back = true; if (c.transform && c.transform !== 'none') { try { m = new DOMMatrix(c.transform).multiply(m); } catch (x) {} } if (back && m.m33 < 0) return '翻牌背面'; }
    return '';
  };
  // 文字那一點最上面是不是它自己（被別的東西蓋住就不算看得見）
  const covered = (node, el) => {
    const rg = document.createRange(); rg.selectNodeContents(node); const rs = [...rg.getClientRects()].filter((r) => r.width > 1 && r.height > 1); if (!rs.length) return false;
    for (let e = el; e && e !== document.body; e = e.parentElement) if (getComputedStyle(e).pointerEvents === 'none') return false;   // 點不到的元素沒辦法用這個方法判斷
    const r = rs[0], x = Math.min(W - 1, Math.max(0, r.left + r.width / 2)), y = Math.min(H - 1, Math.max(0, r.top + r.height / 2));
    const top = document.elementFromPoint(x, y); if (!top) return false;
    return !(top === el || el.contains(top) || (top.contains(el) && getComputedStyle(top).backgroundColor === 'rgba(0, 0, 0, 0)' && !top.querySelector('canvas')));
  };
  // 扣掉被祖先切掉的部分後，實際看得到的範圍
  const shown = (el) => { let r = el.getBoundingClientRect(), b = { l: r.left, t: r.top, r: r.right, b: r.bottom }; for (let e = el.parentElement; e && e !== document.documentElement; e = e.parentElement) { const c = getComputedStyle(e); if (c.overflowX === 'visible' && c.overflowY === 'visible') continue; const p = e.getBoundingClientRect(); if (c.overflowX !== 'visible') { b.l = Math.max(b.l, p.left); b.r = Math.min(b.r, p.right); } if (c.overflowY !== 'visible') { b.t = Math.max(b.t, p.top); b.b = Math.min(b.b, p.bottom); } } return b; };
  const outOf = (el) => { const b = shown(el); return b.r > b.l && b.b > b.t && (b.r > W + 1 || b.l < -1 || b.b > H + 1 || b.t < -1); };
  const sel = (el) => { const one = (e) => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + [...e.classList].slice(0, 3).map((c) => '.' + c).join(''); return (el.parentElement && el.parentElement !== document.body ? one(el.parentElement) + ' > ' : '') + one(el); };
  let visText = '', hidText = '', visNoOpt = '';
  const small = {}, clip = [], outside = [], hidWhy = {};
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const seen = new Set();
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const tx = n.nodeValue; if (!tx || !tx.trim()) continue;
    const el = n.parentElement; if (!el || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE)$/.test(el.tagName)) continue;
    const why = visOf(el) || (covered(n, el) ? '被蓋住' : '');
    if (why) { hidText += '\u0001' + tx; hidWhy[why] = (hidWhy[why] || '') + tx.trim().slice(0, 30) + '｜'; continue; }
    visText += '\u0001' + tx; if (!el.closest('.opt')) visNoOpt += '\u0001' + tx;
    if (seen.has(el)) continue; seen.add(el);
    const cs = getComputedStyle(el), fs = parseFloat(cs.fontSize), r = el.getBoundingClientRect(), s = sel(el), t = tx.trim().slice(0, 24);
    if (fs < 24) { if (!small[s]) small[s] = { 選擇器: s, 字級: +fs.toFixed(1), 例: t, 數量: 0 }; small[s].數量++; }
    if ((cs.overflowX !== 'visible' && el.scrollWidth > el.clientWidth + 1) || (cs.overflowY !== 'visible' && el.scrollHeight > el.clientHeight + 2)) clip.push({ 選擇器: s, 內容寬高: [el.scrollWidth, el.scrollHeight], 框寬高: [el.clientWidth, el.clientHeight], 字: t });
    if (outOf(el)) outside.push({ 選擇器: s, 位置: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)], 字: t });
  }
  // 往上找有沒有被切掉（祖先 overflow 不是 visible，文字框超出祖先）
  for (const el of seen) {
    const r = el.getBoundingClientRect();
    for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) {
      const cs = getComputedStyle(e); if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue;
      const p = e.getBoundingClientRect();
      if ((cs.overflowX !== 'visible' && (r.right > p.right + 2 || r.left < p.left - 2)) || (cs.overflowY !== 'visible' && (r.bottom > p.bottom + 2 || r.top < p.top - 2))) { clip.push({ 選擇器: sel(el), 被誰切: sel(e), 超出: [Math.round(r.left - p.left), Math.round(r.top - p.top), Math.round(r.right - p.right), Math.round(r.bottom - p.bottom)], 字: (el.textContent || '').trim().slice(0, 24) }); break; }
    }
  }
  [...document.querySelectorAll('#stage img, #stage video, #stage canvas')].forEach((el) => { if (visOf(el)) return; const r = el.getBoundingClientRect(); if (outOf(el)) outside.push({ 選擇器: sel(el), 位置: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)], 字: '(圖或影片)' }); });
  const attrs = []; document.querySelectorAll('#stage *').forEach((e) => { for (const a of e.attributes) { if (!/^(class|style|id|data-oi|d|viewBox|points|transform)$/.test(a.name)) attrs.push(a.value); } });
  const nv = norm(visText), nh = norm(hidText), na = norm(attrs.join('|')), nq = norm(visNoOpt);
  const ans = answers.map((a) => { const k = norm(a); return { 答案: a, 短: k.length < 2, 看得見: !!k && nv.includes(k), 選項外看得見: !!k && nq.includes(k), DOM看不見處有: !!k && nh.includes(k), 看不見的原因: !!k && nh.includes(k) ? Object.keys(hidWhy).filter((w) => norm(hidWhy[w]).includes(k.slice(0, 8))).join('、') : '', 屬性裡有: !!k && na.includes(k) }; });
  const marks = isChoice ? [...document.querySelectorAll('#qbody .opt')].map((o) => o.className.replace(/\s+/g, ' ')) : null;
  return { 答案: ans, 選項類別: marks, 小於24: Object.values(small).slice(0, 14), 被切: clip.slice(0, 8), 超出畫面: outside.slice(0, 8), 橫向捲動: document.documentElement.scrollWidth > W + 1 || document.body.scrollWidth > W + 1 };
};

(async () => {
  const S = await startServer();
  out.連線程式 = S; log('連線程式', JSON.stringify(S));
  const BASE = `http://localhost:${S.port}/`, PBASE = `http://127.0.0.${11 + GI}:${S.port}/`;
  browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  let curRec = null;
  const mk = async (w, h, tag, init) => {
    const c = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, serviceWorkers: 'block', hasTouch: tag !== '投影', isMobile: false });
    if (init) await c.addInitScript(INIT);
    const p = await c.newPage();
    const push = (kind, text) => { const e = { 頁: tag, 種類: kind, 內容: String(text).slice(0, 300), 秒: +((Date.now() - T0) / 1000).toFixed(1) }; events.push(e); if (curRec) curRec.錯誤.push(e); else out.錯誤.push(e); };
    p.on('console', (m) => { if (m.type() === 'error' && !/favicon/.test(m.text() + m.location().url)) push('console error', m.text() + ' @' + m.location().url.split('/').slice(-2).join('/')); });
    p.on('pageerror', (e) => push('pageerror', e.message));
    p.on('requestfailed', (r) => { if (!/favicon|\/ws\?/.test(r.url()) && !/ERR_ABORTED/.test((r.failure() || {}).errorText || '')) push('讀取失敗', decodeURIComponent(r.url().split('/').slice(3).join('/')) + ' ' + ((r.failure() || {}).errorText || '')); });
    p.on('response', (r) => { if (r.status() >= 400 && !/favicon/.test(r.url())) push('HTTP ' + r.status(), decodeURIComponent(r.url().split('/').slice(3).join('/'))); });
    return p;
  };
  const proj = await mk(1920, 1080, '投影', true), host = await mk(390, 844, '主持人');
  const phones = [];

  /* ---------- 讀狀態 ---------- */
  const projState = () => proj.evaluate(() => {
    const st = document.getElementById('stage'); let g = null; try { g = JSON.parse(localStorage.getItem('chillquiz.game')); } catch (e) {}
    const no = document.querySelector('.q-no');
    return { screen: st.dataset.screen, role: st.dataset.role, revealed: st.classList.contains('is-revealed'), qi: g ? g.qi : -1, step: g ? g.step : -1, ids: g && g.set ? g.set.ids : null, rkey: g && g.set && g.set.round ? g.set.round.key : '', scores: g && g.teams ? g.teams.map((t) => t.score) : [], names: g && g.teams ? g.teams.map((t) => t.name) : [], chase: g ? g.chase : null, group: g ? g.group : '', qno: no ? no.textContent.trim() : '', rankStep: g ? g.rankStep : 0 };
  });
  const hostState = () => host.evaluate(() => {
    const h = document.getElementById('host'), vis = (b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
    const gold = h.querySelector('.box.gold b');
    return { where: document.getElementById('where').textContent, gold: gold ? gold.innerText.trim() : '', text: h.innerText.replace(/\s+/g, ' ').trim().slice(0, 900),
      btns: [...h.querySelectorAll('button')].filter(vis).map((b) => ({ t: (b.querySelector('b') ? b.querySelector('b').innerText : b.innerText).replace(/\s+/g, ' ').trim(), sub: b.querySelector('small') ? b.querySelector('small').innerText.trim() : '', cmd: b.dataset.cmd || '', arg: b.dataset.arg || '', group: b.dataset.group, dis: b.disabled, hb: b.classList.contains('hb'), cls: b.className })) };
  });
  const phoneState = (i) => phones[i].evaluate(() => { const T = window.__team, s = T.state || {}; return { phase: s.phase || '', kind: s.kind || '', order: s.order || [], cur: s.cur || 0, wrong: s.wrong || [], openAt: s.openAt || 0, endAt: s.endAt || 0, bid: s.bid || '', noPen: !!s.noPen, pick: T.mine.pick, buzzed: T.mine.buzzed, at: T.mine.at, now: performance.now() + (T.offset || 0), st: document.getElementById('st').textContent, body: document.getElementById('body').innerText.replace(/\s+/g, ' ').trim().slice(0, 200), watch: (s.watch || []), chase: !!s.chase }; });
  const until = async (fn, ms = 6000, step = 80) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await fn()) return true; } catch (e) {} await sleep(step); } return false; };

  /* ---------- 截圖 ---------- */
  const jpg = (p, name) => p.screenshot({ path: path.join(SHOT, name + '.jpg'), type: 'jpeg', quality: 70 }).catch((e) => log('截圖失敗', name, e.message));
  // 三個畫面一起截（投影＋主持人手機＋第 1 組手機）
  const shot3 = async (name, extraPhone) => { await sleep(700); await Promise.all([jpg(proj, '投影_' + name), jpg(host, '主持_' + name), phones[0] ? jpg(phones[0], '組1_' + name) : null, extraPhone != null && phones[extraPhone] ? jpg(phones[extraPhone], `組${extraPhone + 1}_` + name) : null]); };
  const flow = (what, extra) => { out.流程.push(Object.assign({ 秒: +((Date.now() - T0) / 1000).toFixed(1), 事: what }, extra || {})); };

  /* ---------- 主持人按按鈕（全部在主持人手機頁） ---------- */
  let presses = [];   // 目前這一段（題目或過場）按了什麼
  const press = async (cmd, arg, cat) => {
    const sel = `#host button.hb[data-cmd="${cmd}"]${arg ? `[data-arg="${arg}"]` : ''}:not([disabled])`;
    let label = '';
    try { label = await host.$eval(sel, (b) => (b.querySelector('b') ? b.querySelector('b').innerText : b.innerText).replace(/\s+/g, ' ').trim()); } catch (e) { return false; }
    try { await host.click(sel, { timeout: 3000 }); } catch (e) { log('按不到', cmd, e.message.split('\n')[0]); return false; }
    presses.push({ 文字: label, 類別: cat || '流程', 秒: +((Date.now() - T0) / 1000).toFixed(1) });
    return label;
  };
  const pressKey = async (key, why) => { await host.keyboard.press(key); presses.push({ 文字: `（翻頁器／鍵盤 ${key}）${why || ''}`, 類別: '翻頁器', 秒: +((Date.now() - T0) / 1000).toFixed(1) }); };

  /* ---------- 開場 ---------- */
  await proj.goto(BASE + 'index.html'); await proj.waitForSelector('[data-act="start"]');
  await proj.waitForSelector('#stage[data-role="waiting"], #stage[data-role="main"]', { state: 'attached', timeout: 20000 });
  out.追分預設 = await proj.evaluate(() => { const s = window.QUIZ.getSettings(); return { 設定值: s.global.chase, 預設值: (window.QUIZ.DEFAULTS || window.QUIZ.defaults || {}).chase || null }; }).catch((e) => String(e));
  await host.goto(PBASE + 'presenter.html?k=' + S.key);
  await until(async () => (await hostState()).btns.some((b) => b.cmd === 'next'), 8000);
  await shot3('00_開始頁');
  flow('開始頁', { 主持人按鈕: (await hostState()).btns.filter((b) => b.hb).map((b) => b.t) });
  await press('next', '', '流程');
  await until(async () => (await projState()).screen === 'teams');
  for (let i = 0; i < NT; i++) {
    const p = await mk(390, 844, '組' + (i + 1)); phones.push(p);
    await p.goto(PBASE + 'team.html?k=' + S.key);
    await p.waitForSelector(`[data-t="${i}"]`, { timeout: 15000 });
    if (i === 0) await jpg(p, '組1_00_選組別');
    await p.click(`[data-t="${i}"]`); await sleep(350);
  }
  await until(async () => (await projState()).scores.length === NT, 8000);
  await until(() => phones[NT - 1].evaluate(() => window.__team.offset !== null), 5000); await sleep(1200);
  for (let i = 0; i < NT; i++) { await host.fill(`.tn-in[data-ti="${i}"]`, NAMES[i]); await sleep(120); }
  await host.evaluate(() => document.activeElement && document.activeElement.blur()); await sleep(900);
  presses.push({ 文字: `（輸入 ${NT} 個組名）`, 類別: '輸入', 秒: 0 });
  const ps0 = await projState();
  flow('分組頁', { 組數: ps0.scores.length, 組名: ps0.names, 主持人按鈕: (await hostState()).btns.filter((b) => b.hb).map((b) => b.t) });
  if (ps0.names.join() !== NAMES.slice(0, NT).join()) out.備註.push('組名沒有照輸入的顯示：' + ps0.names.join('、'));
  await shot3('00_分組頁');

  /* ---------- 題目資料與我自己算的分數 ---------- */
  const ansTexts = (q) => {
    const a = q.answer, main = typeof a === 'string' ? a : (a && a.text) || '';
    let list = [main];
    if (q.lyrics || /、/.test(main)) list = list.concat(main.split('、'));
    return [...new Set(list.map((s) => String(s).trim()).filter(Boolean))];
  };
  const ptsOf = (r, q) => { const sc = (r && r.scoring) || {}; return sc.level ? +sc.level[q.level] || 1 : +sc.fixed || 1; };
  const chasePlan = (scores) => { const s = scores.slice().sort((a, b) => b - a), T = s[0] - s[1] > 5 ? (s[0] + s[1]) / 2 : s[1], up = [], watch = []; scores.forEach((v, i) => (s[0] - v > 5 && v < T ? up : watch).push(i)); return up.length ? { 目標: T, 上場: up, 旁觀: watch, 開場分數: scores.slice() } : null; };
  let myChase = null;   // 我自己算的追分

  let stuckAgainUsed = false, replayTried = {};
  /* ---------- 一題 ---------- */
  async function playQuestion(ri, rkey, rinfo, typesSeen) {
    const p0 = await projState();
    const qi = p0.qi, id = p0.ids[qi];
    const q = (rinfo.qs || []).find((x) => x.id === id) || await proj.evaluate((i) => JSON.parse(JSON.stringify(window.QUIZ.findQ(i) || null)), id);
    const isChoice = q.type === 'choice' || q.type === 'truefalse';
    const qm = q.question && typeof q.question === 'object' ? q.question : {};
    const tag = `r${pad2(ri)}_q${pad2(qi + 1)}`;
    const inChase = !!(myChase && myChase.key === rkey);
    const rec = curRec = { 關序: ri, 關卡: rkey, 題序: qi + 1, id, 題型: q.type, 玩法: q.play || '', 難度: q.level, 素材種類: qm.audio ? '聲音' : qm.video ? '影片' : qm.image || qm.mid ? '圖片' : q.lyrics ? '歌詞' : '文字', 答案: ansTexts(q)[0], 追分題: inChase, 素材檔: [qm.audio, qm.video, qm.image, qm.mid, q.answer && q.answer.audio, q.answer && q.answer.image, q.seriesMat && (q.seriesMat.audio || q.seriesMat.video)].filter(Boolean),
      按鍵: [], 判斷: [], 步驟: [], 作答: [], 錯誤: [], 分數前: p0.scores.slice(), 開始秒: +((Date.now() - T0) / 1000).toFixed(1) };
    presses = rec.按鍵;
    const tkey = `${q.type}/${rec.素材種類}/${q.play || ''}`;
    const wantPhone = qi === 0 || !typesSeen.has(tkey); typesSeen.add(tkey);
    const answers = ansTexts(q);
    await proj.evaluate(MEDIA_SNAP, true).catch(() => {});
    // 各組這一題「會不會」：照設定的答對率
    const knows = RATE.map((r) => rnd() < r);
    const bluff = knows.map((k) => !k && rnd() < 0.3);
    const bluffStage = knows.map(() => (rnd() < 0.6 ? 0 : 1));
    const fastOne = rnd() < 0.08 ? knows.map((k, i) => (!k ? i : -1)).filter((i) => i >= 0)[0] : -1;   // 這題有一組剛開放就亂按（測 1 秒內答錯扣分）
    const noAnswer = knows.map(() => rnd() < 0.04), change = knows.map(() => rnd() < 0.08);
    const pressD = {}, noPenTeams = new Set(); let afterAgain = false;
    const expect = p0.scores.map(() => 0);   // 我算的這一題各組分數變化
    const chaseRight = [];
    let nShot = 0, lastSig = '', stage = 0, stageSched = -1, finalSched = false, pickSched = false, rushSched = false, pending = 0, phoneMid = false, t0 = Date.now(), waitNoPress = 0, playedWait = false, rightIdx = -1, giveUpCount = 0;

    const stepShot = async (label, st) => {
      nShot++; const name = `投影_${tag}_s${nShot}`;
      await sleep(650);
      const before = (await projState()).revealed; if (before) { nShot--; return; }
      await jpg(proj, name);
      const [chk, med, after] = await Promise.all([proj.evaluate(PAGE_CHECK, { answers, isChoice }).catch((e) => ({ 錯誤: String(e) })), proj.evaluate(MEDIA_SNAP, false).catch(() => null), projState()]);
      let file = name + '.jpg';
      if (after.revealed) { fs.renameSync(path.join(SHOT, name + '.jpg'), path.join(SHOT, `投影_${tag}_公布瞬間${nShot}.jpg`)); file = `投影_${tag}_公布瞬間${nShot}.jpg`; }
      const ph = await Promise.all(phones.map((p) => p.evaluate((ans) => { const n = (s) => String(s || '').replace(/[\s〈〉《》「」『』，、。！？!?,.・･·:：；;（）()\-—~～'"“”‘’…]/g, '').toLowerCase(); const t = n(document.body.innerText); return ans.filter((a) => n(a).length >= 2 && t.includes(n(a))); }, answers).catch(() => [])));
      rec.步驟.push({ 步驟: nShot, 說明: label, 截圖: file, 公布前: !after.revealed, 手機階段: st, 檢查: chk, 素材: med, 組手機看得見答案: ph.map((a, i) => (a.length ? `組${i + 1}：${a.join('、')}` : '')).filter(Boolean) });
    };
    const clickPhone = async (i, sel) => {
      try { await phones[i].locator(sel).click({ timeout: 1500 }); return '點擊'; } catch (e) {
        try { await phones[i].locator(sel).dispatchEvent('pointerdown', {}, { timeout: 800 }); return '補送事件'; } catch (e2) { return ''; }
      }
    };
    // 搶答：在手機上按「搶」
    const buzz = (i, delayMs, why) => { pending++; (async () => { await sleep(delayMs); const how = await clickPhone(i, '#big'); await sleep(120); const s = await phoneState(i).catch(() => null); if (s && how) { pressD[i] = s.openAt ? Math.max(0, (s.at - s.openAt) / 1000) : null; if (afterAgain) noPenTeams.add(i); } rec.作答.push({ 組: i + 1, 動作: '按搶答', 原因: why, 方式: how || '沒按到', 開放後秒: pressD[i] != null ? +pressD[i].toFixed(2) : null, 手機狀態: s ? s.st : '' }); pending--; })().catch(() => { pending--; }); };
    const pickOpt = (i, k, delayMs, note) => { pending++; (async () => { await sleep(delayMs); const how = await clickPhone(i, `[data-k="${k}"]`); await sleep(120); const s = await phoneState(i).catch(() => null); rec.作答.push({ 組: i + 1, 動作: '選 ' + 'ABCDEF'[k], 備註: note, 方式: how || '沒按到', 手機記下的選項: s ? 'ABCDEF'[s.pick] || '' : '' }); pending--; })().catch(() => { pending--; }); };

    const hostAt = await until(async () => new RegExp(`第 ${qi + 1} 題／`).test((await hostState()).where) && !(await hostState()).btns.some((b) => b.cmd === 'next' && /下一題|結算|小結/.test(b.t)), 4000);
    if (!hostAt) rec.主持人頁沒跟上 = (await hostState()).where;
    for (let guard = 0; guard < 2000; guard++) {
      const [pj, hs, ps] = await Promise.all([projState(), hostState(), phoneState(inChase && myChase ? myChase.上場[0] : 0)]);
      if (pj.screen !== 'q' || pj.qi !== qi) { rec.異常 = '還沒公布就離開這一題：' + pj.screen + ' qi=' + pj.qi; break; }
      if (pj.revealed) break;
      if (Date.now() - t0 > 150000) { rec.卡住 = { 主持人畫面: hs.text, 按鈕: hs.btns.filter((b) => b.hb).map((b) => b.t + (b.dis ? '（灰）' : '')), 手機階段: ps.phase, 投影步驟: pj.step }; out.卡住.push({ 關序: ri, 題序: qi + 1, id, ...rec.卡住 }); await jpg(proj, `投影_${tag}_卡住`); await jpg(host, `主持_${tag}_卡住`); log('卡住', id, JSON.stringify(rec.卡住)); await pressKey('PageDown', '卡住後試著往下'); await sleep(1500); if (Date.now() - t0 > 200000) { await proj.keyboard.press('ArrowRight'); rec.卡住.救援 = '改在投影頁按鍵盤 →'; await sleep(1500); } if (Date.now() - t0 > 260000) throw new Error('卡住救不回來：' + id); continue; }
      const B = (cmd, arg) => hs.btns.find((b) => b.hb && !b.dis && b.cmd === cmd && (!arg || b.arg === arg));
      const main = hs.btns.filter((b) => b.hb && !b.dis && ['next', 'buzzStart', 'buzzGiveUp', 'buzzAgain', 'reveal'].includes(b.cmd)).map((b) => b.t).join('｜');
      const sig = `${pj.step}|${ps.phase}|${main}`;
      const wantShot = sig !== lastSig && !['cd', 'hold', 'rank', 'arm', 'wait'].includes(ps.phase);
      const label = ps.phase === 'pick' ? '作答中' : ps.phase === 'ans' ? '回答中' : ps.phase === 'open' ? `開放搶答（第 ${stage + 1} 個畫面）` : ps.phase === 'stuck' ? '全部組鎖住' : `等主持人：${main}`;
      if (rec.步驟.length === 0 && !hs.gold) { await sleep(150); continue; }   // 主持人頁還沒換到這一題
      if (!rec.主持人答案框) { rec.主持人答案框 = hs.gold; rec.主持人位置 = hs.where; }

      /* 搶答題判對錯 */
      if (B('buzzJudge', 'ok')) {
        if (wantShot) { lastSig = sig; await stepShot(label, ps.phase); if (wantPhone && !phoneMid) { phoneMid = true; await Promise.all([jpg(host, `主持_${tag}_中`), jpg(phones[ps.order[ps.cur] != null ? ps.order[ps.cur] : 0], `組${(ps.order[ps.cur] || 0) + 1}_${tag}_中`)]); } }
        const ps2 = await phoneState(0); if (ps2.phase !== 'ans') continue;
        const team = ps2.order[ps2.cur], ok = !!knows[team];
        await sleep(between(500, 1100));
        const fastNote = (await hostState()).btns.find((b) => b.cmd === 'buzzJudge' && b.arg === 'no');
        const done = await press('buzzJudge', ok ? 'ok' : 'no', '判斷');
        if (!done) continue;
        const race = ps2.kind === 'open';
        let pen = 0;
        if (ok) { if (!inChase) expect[team] += ptsOf(rinfo, q); }
        else if (race && pressD[team] != null && pressD[team] < 1 && !noPenTeams.has(team)) { expect[team] -= 1; pen = 1; }
        rec.判斷.push({ 事: '判對錯', 組: team + 1, 判: ok ? '答對' : '答錯', 開放後秒: pressD[team] != null ? +pressD[team].toFixed(2) : null, 我算扣分: pen, 答錯鈕文字: fastNote ? fastNote.t + (fastNote.sub ? '｜' + fastNote.sub : '') : '' });
        await sleep(450); continue;
      }
      /* 全部組鎖住 */
      if (ps.phase === 'stuck' && B('buzzGiveUp')) {
        if (wantShot) { lastSig = sig; await stepShot(label, ps.phase); await jpg(host, `主持_${tag}_全部鎖住`); }
        if (!stuckAgainUsed && B('buzzAgain')) { stuckAgainUsed = true; afterAgain = true; await press('buzzAgain', '', '判斷'); rec.判斷.push({ 事: '全部組鎖住，選「開放新一輪搶答」' }); await sleep(2500); continue; }
        await press('buzzGiveUp', '', '判斷'); rec.判斷.push({ 事: '全部組鎖住，選「直接公布」' }); await sleep(500); continue;
      }
      /* 選擇題作答中 */
      if (ps.phase === 'pick') {
        if (!pickSched) {
          pickSched = true;
          const nOpt = await proj.evaluate(() => document.querySelectorAll('#qbody .opt').length);
          rightIdx = 'ABCDEF'.indexOf((hs.gold || ' ')[0]); rec.正解選項 = 'ABCDEF'[rightIdx] || '?'; rec.選項數 = nOpt;
          const list = inChase && myChase ? myChase.上場 : RATE.map((_, i) => i);
          rec.我記的選擇 = {};
          list.forEach((i) => {
            if (noAnswer[i]) { rec.作答.push({ 組: i + 1, 動作: '不作答' }); return; }
            const wrongs = Array.from({ length: nOpt }, (_, k) => k).filter((k) => k !== rightIdx), wk = wrongs[Math.floor(rnd() * wrongs.length)];
            const fin = knows[i] ? rightIdx : wk, d = between(700, 3200);
            if (change[i]) { const first = knows[i] ? wk : wrongs[(wrongs.indexOf(wk) + 1) % wrongs.length]; pickOpt(i, first, d, '先選'); pickOpt(i, fin, d + between(700, 1300), '改選'); } else pickOpt(i, fin, d, '');
            rec.我記的選擇[i] = fin;
          });
          if (inChase && myChase) { for (const w of myChase.旁觀) { if (rnd() < 0.3) pickOpt(w, rightIdx, between(700, 2500), '旁觀組試著按（應該沒有按鈕）'); } }
        }
        if (wantShot) { lastSig = sig; await sleep(350); await stepShot(label, ps.phase); if (wantPhone && !phoneMid) { phoneMid = true; await Promise.all([jpg(host, `主持_${tag}_中`), jpg(phones[0], `組1_${tag}_中`), inChase && myChase && myChase.旁觀.length ? jpg(phones[myChase.旁觀[0]], `組${myChase.旁觀[0] + 1}_${tag}_中_旁觀`) : null]); } }
        await sleep(150); continue;
      }
      /* 倒數搶答（文字問答、歌詞填空）：倒數結束後各組按 */
      if (['cd', 'wait', 'rank'].includes(ps.phase)) {
        if (ps.phase === 'wait' && !rushSched) {
          rushSched = true;
          knows.forEach((k, i) => { if (k) buzz(i, between(120, 1100), '會'); else if (bluff[i]) buzz(i, between(200, 1500), '亂猜'); });
          if (!knows.some(Boolean) && !bluff.some(Boolean)) waitNoPress = Date.now();
        }
        if (ps.phase === 'cd' && !rushSched && fastOne >= 0 && !rec.太早) { rec.太早 = fastOne + 1; pending++; (async () => { await sleep(600); const how = await clickPhone(fastOne, '#big'); rec.作答.push({ 組: fastOne + 1, 動作: '倒數還沒結束就按（太早）', 方式: how }); pending--; })(); }
        if (waitNoPress && Date.now() - waitNoPress > 2500 && ps.phase === 'wait') {
          rec.沒人搶 = { 主持人手機按鈕: hs.btns.filter((b) => b.hb).map((b) => b.t + (b.dis ? '（灰）' : '')), 做法: '手機上沒有公布鈕，按翻頁器「下一頁」' };
          if (wantPhone || !out.沒人搶截圖) { out.沒人搶截圖 = tag; await jpg(host, `主持_${tag}_沒人搶`); await jpg(proj, `投影_${tag}_沒人搶公布前`); }
          rec.判斷.push({ 事: '沒有組按搶答，主持人決定公布' });
          await pressKey('PageDown', '沒人搶'); waitNoPress = Date.now() + 4000; await sleep(600);
        }
        await sleep(120); continue;
      }
      if (ps.phase === 'hold' || ps.phase === 'arm') { await sleep(100); continue; }
      /* 開放搶答（看圖、聽音、影片） */
      if (ps.phase === 'open') {
        const stepBtn = hs.btns.find((b) => b.hb && !b.dis && b.cmd === 'next' && /purple/.test(b.cls));
        if (stageSched < stage) {
          stageSched = stage;
          if (stage === 0 && fastOne >= 0 && !afterAgain) buzz(fastOne, 0, '剛開放就亂按');
          if (!afterAgain) knows.forEach((k, i) => { if (!k && bluff[i] && i !== fastOne && pressD[i] === undefined && (bluffStage[i] === stage)) buzz(i, between(1500, 3000), '亂猜'); });
        }
        if (wantShot) { lastSig = sig; await stepShot(label + (stepBtn ? '' : '・最後一個畫面'), ps.phase); if (wantPhone && stage === 0 && !rec._ph0) { rec._ph0 = 1; await Promise.all([jpg(host, `主持_${tag}_開放中`), jpg(phones[0], `組1_${tag}_開放中`)]); } continue; }
        if (pending > 0) { await sleep(120); continue; }
        if (stepBtn) { await sleep(between(300, 700)); const l = await press('next', '', '步驟'); if (l) { stage++; await sleep(500); } continue; }
        if (!finalSched && !afterAgain) {
          finalSched = true;
          const media = !!(qm.audio || qm.video);
          let any = false;
          knows.forEach((k, i) => { if (ps.wrong.includes(i) || pressD[i] !== undefined) return; if (k) { buzz(i, between(media ? 1800 : 900, media ? 4500 : 3200), '會'); any = true; } else if (bluff[i]) { buzz(i, between(1200, 3500), '亂猜'); any = true; } });
          if (any) { await sleep(300); continue; }
        }
        // 沒有人要搶了：主持人按「沒人搶・直接公布」
        if (B('buzzGiveUp')) { await sleep(between(900, 1500)); rec.判斷.push({ 事: '沒人搶（或都答錯），主持人決定直接公布' }); await press('buzzGiveUp', '', '判斷'); giveUpCount++; await sleep(600); if (giveUpCount > 3) { await pressKey('PageDown', '直接公布按了沒反應'); } continue; }
        await sleep(150); continue;
      }
      /* 還沒開始：題目剛出現、選項還沒出現、歌還沒播… */
      if (wantShot) { lastSig = sig; await stepShot(label, ps.phase || 'idle'); if (wantPhone && !rec._ph) { rec._ph = 1; await Promise.all([jpg(host, `主持_${tag}_前`), jpg(phones[0], `組1_${tag}_前`)]); } continue; }
      if (B('buzzStart')) {
        // 歌還在播：等它自己停（歌詞填空播到停點；其他聲音題播完）
        const m = await proj.evaluate(MEDIA_SNAP, false).catch(() => null);
        const playing = m ? m.媒體.filter((x) => x.播放中 && !x.循環) : [];
        if (playing.length && !playedWait) {
          playedWait = true; const w0 = Date.now();
          await until(async () => { const mm = await proj.evaluate(MEDIA_SNAP, false); return !mm.媒體.some((x) => x.播放中 && !x.循環); }, 45000, 250);
          rec.等歌停秒 = +((Date.now() - w0) / 1000).toFixed(1); rec.判斷.push({ 事: '等歌播到停點再按開始倒數', 秒: rec.等歌停秒 });
          lastSig = ''; continue;   // 停下後再截一張
        }
        await sleep(between(350, 800));
        await press('buzzStart', '', '流程'); await sleep(400); continue;
      }
      if (B('next')) { await sleep(between(350, 800)); await press('next', '', '流程'); await sleep(600); continue; }
      if (B('reveal')) { await sleep(400); await press('reveal', '', '流程'); await sleep(600); continue; }
      await sleep(150);
    }
    /* ---------- 公布後 ---------- */
    await until(async () => pending === 0, 3000);
    if (isChoice && rec.我記的選擇) {   // 選擇題：照各組手機上最後亮著的選項算分（跟我安排的不一樣就記下來）
      rec.手機上的選擇 = {};
      for (const i of Object.keys(rec.我記的選擇).map(Number)) {
        const s = await phoneState(i).catch(() => null), pk = s ? s.pick : -1;
        rec.手機上的選擇[i] = pk;
        if (pk !== rec.我記的選擇[i]) rec.手機沒收到點擊 = (rec.手機沒收到點擊 || []).concat([{ 組: i + 1, 我要選: 'ABCDEF'[rec.我記的選擇[i]], 手機記下: 'ABCDEF'[pk] || '沒有' }]);
        if (pk === rightIdx && pk >= 0) { if (inChase) chaseRight.push(i); else expect[i] += ptsOf(rinfo, q); }
      }
    }
    await sleep(1000);
    await jpg(proj, `投影_${tag}_公布`);
    const [chk2, pj2, hs2] = await Promise.all([proj.evaluate(PAGE_CHECK, { answers, isChoice }).catch((e) => ({ 錯誤: String(e) })), projState(), hostState()]);
    if (wantPhone) await Promise.all([jpg(host, `主持_${tag}_後`), jpg(phones[0], `組1_${tag}_後`)]);
    // 聲音、影片：等它自己停（最多 40 秒），記下播了幾秒
    const mw0 = Date.now();
    let med2 = await proj.evaluate(MEDIA_SNAP, false).catch(() => null);
    if (med2 && med2.媒體.some((x) => x.播放中 && !x.循環)) { await until(async () => { med2 = await proj.evaluate(MEDIA_SNAP, false); return !med2.媒體.some((x) => x.播放中 && !x.循環); }, 40000, 300); rec.公布後等素材停秒 = +((Date.now() - mw0) / 1000).toFixed(1); rec.公布後素材自己停 = !med2.媒體.some((x) => x.播放中 && !x.循環); }
    // 歌詞填空：每關第一題多按一次「重播影音」看會不會從頭播
    if (q.lyrics && !replayTried[rkey]) {
      replayTried[rkey] = 1;
      try { await host.click('#host .small [data-cmd="replay"]:not([disabled])', { timeout: 1500 }); presses.push({ 文字: '↻ 重播影音', 類別: '選用', 秒: +((Date.now() - T0) / 1000).toFixed(1) }); await sleep(1500); const m3 = await proj.evaluate(MEDIA_SNAP, false); rec.公布後重播 = m3.媒體.filter((x) => !x.循環).map((x) => ({ 檔: x.檔, 播放中: x.播放中, 位置: x.位置 })); rec.判斷.push({ 事: '公布後要不要重播整段歌（測試按了一次）' }); await until(async () => { const mm = await proj.evaluate(MEDIA_SNAP, false); return !mm.媒體.some((x) => x.播放中 && !x.循環); }, 40000, 300); } catch (e) { rec.公布後重播 = '重播鈕按不到'; }
    }
    med2 = await proj.evaluate(MEDIA_SNAP, true).catch(() => null);
    const pj3 = await projState();
    rec.公布後 = { 檢查: chk2, 素材: med2, 主持人畫面: hs2.text.slice(0, 260) };
    rec.分數後 = pj3.scores.slice();
    rec.實際變化 = pj3.scores.map((v, i) => v - rec.分數前[i]);
    rec.我算變化 = expect;
    rec.分數一致 = rec.實際變化.join() === expect.join();
    if (!rec.分數一致) log('分數不一致', id, '實際', rec.實際變化.join(), '我算', expect.join());
    if (inChase && myChase) {
      myChase.答對.push(chaseRight.slice());
      const res = pj3.chase && pj3.chase.res ? pj3.chase.res[qi] : null;
      rec.追分記錄 = { 我記答對的組: chaseRight.map((i) => i + 1), 網站記答對的組: res ? res.map((i) => i + 1) : null };
      rec.追分一致 = !!res && res.slice().sort().join() === chaseRight.slice().sort().join();
      if (!rec.追分一致) log('追分記錄不一致', id, JSON.stringify(rec.追分記錄));
    }
    rec.判斷次數 = rec.判斷.length;
    // 下一題
    const next = hs2.btns.find((b) => b.hb && b.cmd === 'next');
    rec.下一步鈕 = next ? next.t : '';
    for (let k = 0; k < 6; k++) {
      await press('next', '', '流程');
      if (await until(async () => { const s = await projState(); return s.screen !== 'q' || s.qi !== qi; }, 2500)) break;
      if (k === 2) { rec.下一題按不動 = (await hostState()).text.slice(0, 200); log('下一題按不動', id); }
      await sleep(900);
    }
    rec.機器秒 = +((Date.now() - t0) / 1000).toFixed(1); rec.按鍵數 = rec.按鍵.length;
    delete rec._ph; delete rec._ph0;
    curRec = null; presses = [];
    out.題目.push(rec);
    return rec;
  }

  /* ---------- 整個流程 ---------- */
  let ri = 0, round = null, expectTotal = null, done = false, demoPlayed = false, lastScreen = '', typesSeen = new Set(), stall = 0;
  const closeRound = (scores) => {
    if (!round) return;
    const qs = out.題目.filter((r) => r.關序 === round.關序 && r.關卡 === round.關卡);
    const kinds = {}; qs.forEach((r) => { const k = `${r.題型 === 'choice' ? '選擇題' : '問答題'}・${r.素材種類}${r.玩法 ? '・' + r.玩法 : ''}`; kinds[k] = (kinds[k] || 0) + 1; });
    Object.assign(round, { 題數: qs.length, 各題型題數: kinds, 機器秒: +((Date.now() - round._t0) / 1000).toFixed(1), 題目內按鍵數: qs.reduce((a, r) => a + r.按鍵數, 0), 過場按鍵數: round.過場按鍵.length, 步驟按鍵數: qs.reduce((a, r) => a + r.按鍵.filter((p) => p.類別 === '步驟').length, 0), 判斷次數: qs.reduce((a, r) => a + r.判斷次數, 0), 本關後分數: scores, 分數不一致題數: qs.filter((r) => !r.分數一致).length });
    round.主持人總按鍵數 = round.題目內按鍵數 + round.過場按鍵數; round.平均每題按鍵 = qs.length ? +(round.主持人總按鍵數 / qs.length).toFixed(1) : 0;
    delete round._t0; out.rounds.push(round); round = null; save();
  };
  for (let guard = 0; guard < 4000 && !done; guard++) {
    const pj = await projState();
    if (pj.screen !== lastScreen) { stall = 0; lastScreen = pj.screen; } else stall++;
    if (stall > 300) { out.卡住.push({ 畫面: pj.screen, 主持人畫面: (await hostState()).text.slice(0, 300) }); await jpg(proj, `投影_卡住_${pj.screen}`); await jpg(host, `主持_卡住_${pj.screen}`); throw new Error('流程卡在 ' + pj.screen); }
    const hs = await hostState();
    const names = hs.btns.filter((b) => b.hb).map((b) => b.t + (b.dis ? '（灰）' : ''));
    if (pj.screen === 'teams') {
      if (PLAY_DEMO && !demoPlayed) { demoPlayed = true; presses = []; flow('分組頁按「試玩示範關」'); await press('teamDemo', '', '流程'); await sleep(800); continue; }
      if (demoPlayed && !out.示範關後) { out.示範關後 = { 分數: pj.scores, 主持人畫面: hs.text.slice(0, 300) }; await shot3('00_示範關後回分組頁'); }
      presses = []; await press('next', '', '流程'); flow('分組頁按「進入遊戲」'); await sleep(900);
      const z = await projState(); out.進入遊戲後分數 = z.scores; myChase = null; continue;
    }
    if (pj.screen === 'pick') {
      await sleep(600); await shot3('00_選題組'); flow('選題組頁', { 主持人按鈕: names.slice(0, 14) });
      presses = [];
      if (process.env.START) {   // 除錯用：從題組的某一關開始（主持人手機「展開」→ 點那一關）
        await host.click(`#host button.hb[data-pv="group"][data-id="${GI}"]`); await sleep(500); await jpg(host, '主持_00_展開題組');
        await host.click(`#host button.hb[data-gfrom="${process.env.START}"]`); await until(async () => (await projState()).screen !== 'pick', 5000); continue;
      }
      const sel = `#host button.hb[data-group="${GI}"]:not([disabled])`;
      const lab = await host.$eval(sel, (b) => b.innerText.trim()).catch(() => '');
      await host.click(sel); out.選題組按鍵 = lab; flow('按題組「' + GROUP.name + '」的 ' + lab);
      await until(async () => (await projState()).screen !== 'pick', 5000); continue;
    }
    if (pj.screen === 'loading') { if (stall === 1) { await shot3('00_素材預載'); flow('素材預載頁', { 主持人按鈕: names }); } if (stall > 150) { presses = []; await press('next', '', '流程'); flow('預載太久，按「直接開始」'); } await sleep(200); continue; }
    if (pj.screen === 'intro') {
      const key = pj.rkey, isDemo = key === 'demo';
      if (!round || round.關卡 !== key) {
        closeRound(pj.scores);
        if (!isDemo) ri++;
        if (ri > LIMIT) { done = true; break; }
        typesSeen = new Set();
        const rinfo = EXP.rounds[key] || {};
        round = { 關序: isDemo ? 0 : ri, 關卡: key, 關卡名: rinfo.name || key, 口語標題: rinfo.desc || '', 計分: rinfo.scoring || null, 過場按鍵: [], 開場分數: pj.scores.slice(), _t0: Date.now() };
        presses = round.過場按鍵;
        const tag = `r${pad2(round.關序)}`;
        const ptxt = await proj.evaluate(() => document.getElementById('stage').innerText.replace(/\s+/g, ' ').trim().slice(0, 500));
        round.片頭文字 = ptxt; round.主持人片頭 = hs.text.slice(0, 400);
        log('第', round.關序, '關', key, '分數', pj.scores.join('、'));
        // 追分關？
        if (pj.chase && pj.chase.key === key && pj.chase.kind === 'on') {
          const plan = chasePlan(pj.scores);
          myChase = plan ? Object.assign(plan, { key, 題數: pj.ids.length, 答對: [] }) : null;
          out.追分 = { 關序: ri, 關卡: key, 開場分數: pj.scores.slice(), 我算: plan, 網站: { 目標: pj.chase.target, 上場: pj.chase.up, 旁觀: pj.chase.watch, 題數: pj.chase.n }, 公布前投影文字: ptxt, 公布前主持人文字: hs.text.slice(0, 500) };
          out.追分.公布一致 = !!plan && plan.目標 === pj.chase.target && plan.上場.join() === pj.chase.up.join();
          if (plan) out.追分.每題約加幾分 = plan.上場.map((i) => ({ 組: i + 1, 開場: pj.scores[i], 全對加: Math.floor(plan.目標 - pj.scores[i]), 每題約: +((plan.目標 - pj.scores[i]) / pj.ids.length).toFixed(2) }));
          await shot3(`${tag}_追分公布前`, plan ? plan.旁觀[0] : null);
          await press('next', '', '流程'); await sleep(1200);
          const hs2 = await hostState();
          out.追分.公布後投影文字 = await proj.evaluate(() => document.getElementById('stage').innerText.replace(/\s+/g, ' ').trim().slice(0, 600));
          out.追分.公布後主持人文字 = hs2.text.slice(0, 500);
          out.追分.公布後版面 = await proj.evaluate(PAGE_CHECK, { answers: [], isChoice: false }).catch(() => null);
          await shot3(`${tag}_追分公布後`, plan ? plan.旁觀[0] : null);
          flow('追分公布', { 目標: pj.chase.target, 上場: pj.chase.up.map((i) => i + 1) });
        } else {
          if (pj.chase && pj.chase.key === key) out.追分 = { 關序: ri, 關卡: key, 開場分數: pj.scores.slice(), 網站: pj.chase, 說明: '這關是追分關，但網站判定不追分（' + pj.chase.kind + '）', 我算: chasePlan(pj.scores) };
          round.片頭版面 = await proj.evaluate(PAGE_CHECK, { answers: [], isChoice: false }).catch(() => null);
          await shot3(`${tag}_關卡標題頁`);
        }
        continue;
      }
      await sleep(500); await press('next', '', '流程'); await sleep(900); continue;
    }
    if (['gap', 'material', 'setend'].includes(pj.screen)) {
      const nm = { gap: '過場卡', material: '素材頁', setend: '小結' }[pj.screen];
      const tag = `r${pad2(round ? round.關序 : 0)}_${nm}_q${pad2(pj.qi + 1)}`;
      if (round) { round.中間畫面 = (round.中間畫面 || []).concat([{ 畫面: nm, 題序: pj.qi + 1, 投影文字: await proj.evaluate(() => document.getElementById('stage').innerText.replace(/\s+/g, ' ').trim().slice(0, 300)), 主持人文字: hs.text.slice(0, 200) }]); presses = round.過場按鍵; }
      await shot3(tag);
      if (pj.screen === 'material') { const m = await proj.evaluate(MEDIA_SNAP, false).catch(() => null); if (round) round.素材頁素材 = m; }
      await press('next', '', '流程'); await until(async () => (await projState()).screen !== pj.screen || (await projState()).qi !== pj.qi, 4000); continue;
    }
    if (pj.screen === 'q') {
      if (!round) { round = { 關序: ri, 關卡: pj.rkey, 關卡名: pj.rkey, 過場按鍵: [], 開場分數: pj.scores.slice(), _t0: Date.now() }; }
      const rec = await playQuestion(round.關序, pj.rkey, EXP.rounds[pj.rkey] || {}, typesSeen);
      presses = round.過場按鍵;
      if (out.題目.length % 5 === 0) save();
      log(`  Q${rec.題序} ${rec.id} ${rec.題型}/${rec.素材種類} 按${rec.按鍵數} 判${rec.判斷次數} ${rec.機器秒}s 分數 ${rec.分數後.join('、')}${rec.分數一致 ? '' : ' ✗分數不一致'}${rec.卡住 ? ' ✗卡住' : ''}`);
      continue;
    }
    if (pj.screen === 'chaseend') {
      presses = round ? round.過場按鍵 : [];
      await sleep(800);
      const tag = `r${pad2(ri)}_追分結算`;
      const ptxt = await proj.evaluate(() => document.getElementById('stage').innerText.replace(/\s+/g, ' ').trim().slice(0, 700));
      const cnt = pj.scores.map((_, i) => (myChase ? myChase.答對.filter((x) => x.includes(i)).length : 0));
      const mine = pj.scores.map((_, i) => (myChase && myChase.上場.includes(i) ? Math.floor(((myChase.目標 - myChase.開場分數[i]) * cnt[i]) / myChase.題數) : 0));
      const site = await proj.evaluate((c) => { const Q = window.QUIZ, g = JSON.parse(localStorage.getItem('chillquiz.game')).chase; const counts = g.s0.map((_, i) => g.res.filter((x) => x.includes(i)).length); return { 答對題數: counts, 公式算: g.s0.map((_, i) => Q.chaseGain(g, i, counts[i])) }; }).catch((e) => String(e));
      Object.assign(out.追分, { 結算投影文字: ptxt, 結算主持人文字: hs.text.slice(0, 600), 我記答對題數: cnt, 我算加分: mine, 網站: Object.assign(out.追分.網站 || {}, site), 結算版面: await proj.evaluate(PAGE_CHECK, { answers: [], isChoice: false }).catch(() => null) });
      await shot3(tag, myChase ? myChase.旁觀[0] : null);
      await press('next', '', '流程'); await sleep(1200);
      const after = await projState();
      out.追分.確認後分數 = after.scores; out.追分.實際加分 = after.scores.map((v, i) => v - pj.scores[i]);
      out.追分.結算一致 = out.追分.實際加分.join() === mine.join();
      log('追分結算 我算', mine.join('、'), '實際', out.追分.實際加分.join('、'));
      flow('追分結算確認', { 我算: mine, 實際: out.追分.實際加分 });
      myChase = null; continue;
    }
    if (pj.screen === 'result' || pj.screen === 'rest') {
      const r = round; const tag = `r${pad2(r ? r.關序 : ri)}_本關結算`;
      await sleep(900);
      if (r) { r.結算投影文字 = await proj.evaluate(() => document.getElementById('stage').innerText.replace(/\s+/g, ' ').trim().slice(0, 600)); r.結算主持人文字 = hs.text.slice(0, 500); r.結算版面 = await proj.evaluate(PAGE_CHECK, { answers: [], isChoice: false }).catch(() => null); presses = r.過場按鍵; }
      await shot3(tag);
      const lab = await press('next', '', '流程');
      if (r) r.結算後按的鈕 = lab;
      closeRound(pj.scores);
      await until(async () => (await projState()).screen !== pj.screen, 6000); continue;
    }
    if (pj.screen === 'ranking') {
      presses = [];
      const steps = [];
      for (let k = 0; k < 12; k++) {
        await sleep(1300);
        const h = await hostState(), ptxt = await proj.evaluate(() => document.getElementById('stage').innerText.replace(/\s+/g, ' ').trim().slice(0, 700));
        await shot3(`99_最終排名_${k}`);
        steps.push({ 第幾步: k, 投影文字: ptxt, 主持人文字: h.text.slice(0, 400) });
        const nx = h.btns.find((b) => b.hb && b.cmd === 'next' && !b.dis);
        if (!nx) break;
        await press('next', '', '流程');
      }
      const fin = await projState();
      out.最終排名 = { 分數: fin.scores, 組名: fin.names, 排名: fin.names.map((n, i) => ({ 組: n, 分數: fin.scores[i] })).sort((a, b) => b.分數 - a.分數), 畫面步驟: steps, 按鍵: presses.slice(), 版面: await proj.evaluate(PAGE_CHECK, { answers: [], isChoice: false }).catch(() => null) };
      flow('最終排名', { 排名: out.最終排名.排名 });
      done = true; break;
    }
    if (pj.screen === 'menu') { presses = []; out.備註.push('出現選關卡頁（menu），按下一步'); await shot3('00_選關卡頁'); await press('next', '', '流程'); await sleep(800); continue; }
    await sleep(200);
  }
  closeRound((await projState()).scores);
  out.結束時間 = new Date().toISOString(); out.總機器分鐘 = +((Date.now() - T0) / 60000).toFixed(1);
  out.錯誤總數 = events.length; out.全部錯誤 = events.slice(0, 300);
  save();
  log('完成', JSON.stringify(out.最終排名 && out.最終排名.排名));
  await stopAll();
})().catch(async (e) => { console.error('腳本中斷', e); out.中斷 = String(e && e.stack || e); out.全部錯誤 = events.slice(0, 300); try { save(); } catch (x) {} await stopAll(); process.exit(1); });
