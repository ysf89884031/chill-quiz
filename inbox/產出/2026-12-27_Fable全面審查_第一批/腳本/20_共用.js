// 第一批審查（畫面實測）共用：開一場比賽（投影＋主持人手機＋n 支各組手機），全部透過自己開的連線程式。
// 環境變數：BASE 或 PORT（自己開的連線程式埠號）。只讀網站、不改任何檔案。
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..', '..', '..');
const lib = require(path.join(ROOT, 'tests/舞台師/選關'));
const BASE = process.env.BASE || `http://localhost:${process.env.PORT || 8801}/`;
const TMP = '/tmp/claude-0/s/534220451700/scratchpad/shots_T';
const KEEP = path.join(__dirname, '..', '截圖');
fs.mkdirSync(TMP, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms = 8000, step = 60) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await sleep(step); } return false; }
const NAMES = ['鏡頭前的你', '一眼認牌隊', '元氣彈小隊', '北極熊小隊', '分數收割機', '亂猜也會中'];
const errors = [];
let browser;
async function open() { browser = browser || await chromium.launch({ executablePath: fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined, args: ['--autoplay-policy=no-user-gesture-required'] }); return browser; }
async function session(tag, n, opt = {}) {
  await open();
  const ctxs = [];
  const mk = async (w, h, t) => {
    const c = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, serviceWorkers: 'block' }); ctxs.push(c);
    if (opt.route) await opt.route(c);
    const p = await c.newPage(); p._ctx = c;
    p.on('pageerror', (e) => errors.push(`[${tag}${t}] 程式錯誤 ${e.message}`)); return p;
  };
  const proj = await mk(1920, 1080, '投影');
  await proj.goto(BASE + 'index.html'); await proj.waitForSelector('[data-act="start"]'); await lib.opened(proj); await sleep(1200);
  const host = await mk(390, 844, '主持人'); await host.goto(BASE + 'presenter.html'); await sleep(900);
  const s = { proj, host, phones: [], mk, ctxs, n };
  s.scr = () => proj.evaluate(() => document.getElementById('stage').dataset.screen);
  s.G = () => proj.evaluate(() => JSON.parse(localStorage.getItem('chillquiz.game')));
  s.scores = async () => (await s.G()).teams.map((t) => t.score);
  s.qi = async () => (await s.G()).qi;
  s.revealed = () => proj.evaluate(() => document.getElementById('stage').classList.contains('is-revealed'));
  s.flash = () => proj.evaluate(() => { const e = document.getElementById('flash'); return e && !e.hidden ? e.textContent : ''; });
  s.key = async (k, ms = 600) => { await proj.keyboard.press(k); await sleep(ms); };
  s.next = () => s.key('ArrowRight', 800);
  s.prev = () => s.key('ArrowLeft', 800);
  s.hostTxt = () => host.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
  s.projTxt = () => proj.evaluate(() => document.getElementById('stage').innerText.replace(/\s+/g, ' '));
  s.phoneTxt = (i) => s.phones[i].evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
  s.hostNext = async (ms = 1200) => { await host.click('#host .hb[data-cmd="next"]'); await sleep(ms); };
  s.hostPrev = async (ms = 1200) => { await host.click('#host [data-cmd="prev"]'); await sleep(ms); };
  s.shot = (name, p = proj) => p.screenshot({ path: path.join(TMP, name + '.png') });
  s.keep = (name, p = proj) => p.screenshot({ path: path.join(KEEP, name + '.jpg'), type: 'jpeg', quality: 70 });
  s.close = async () => { for (const c of ctxs) await c.close().catch(() => {}); await sleep(500); };
  s.addPhone = async (t, tag2) => { const p = await mk(390, 844, tag2 || '組' + (t + 1)); await p.goto(BASE + 'team.html'); await p.waitForSelector(`[data-t="${t}"]`); await p.click(`[data-t="${t}"]`); await sleep(400); return p; };
  s.toTeams = async () => {
    await host.click('[data-cmd="next"]'); await until(async () => (await s.scr()) === 'teams');
    for (let i = 0; i < n; i++) s.phones.push(await s.addPhone(i));
    await until(async () => (await proj.$$('.team-input')).length === n, 12000); await sleep(1200);
    for (let i = 0; i < n; i++) await proj.fill(`#team-${i}`, NAMES[i]);
    await proj.evaluate(() => document.activeElement && document.activeElement.blur()); await sleep(400);
  };
  s.toPick = async () => { await s.toTeams(); await s.key('Enter'); await until(async () => (await s.scr()) === 'pick'); await sleep(500); };
  s.toGroup = async (g) => { await s.toPick(); await proj.click(`[data-group="${g}"]`); await until(async () => (await s.scr()) === 'intro', 20000); };
  // 到關卡選單再開指定關卡，停在第 1 題
  s.round = async (key) => {
    await s.key('q', 700); if ((await s.scr()) !== 'menu') await s.key('q', 700);
    await proj.$eval(`[data-play="round:${key}"]`, (b) => { b.disabled = false; b.click(); });
    await until(async () => (await s.scr()) === 'intro'); await s.intoQ();
  };
  s.intoQ = async () => { for (let i = 0; i < 8 && (await s.scr()) !== 'q'; i++) await s.next(); await sleep(300); };
  // 測試用：直接改瀏覽器暫存裡的分數，再重新整理續玩（不動任何檔案）
  s.setScores = async (sc) => {
    await proj.evaluate((v) => { const g = JSON.parse(localStorage.getItem('chillquiz.game')); g.teams.forEach((t, i) => { t.score = v[i]; }); localStorage.setItem('chillquiz.game', JSON.stringify(g)); }, sc);
    await proj.reload(); await proj.waitForSelector('[data-act="resume"]'); await lib.opened(proj); await proj.click('[data-act="resume"]'); await sleep(2500);
  };
  s.pstate = (i) => s.phones[i].evaluate(() => { const S = window.__team.state; return S ? { phase: S.phase, kind: S.kind, open: window.__team.open, offset: Math.round(window.__team.offset || 0) } : null; });
  // 主持人手機：把題目推進到可以按「開始倒數／開放作答」再按下去
  s.countdown = async () => {
    for (let i = 0; i < 4 && !(await host.$('[data-cmd="buzzStart"]')); i++) { await host.keyboard.press('PageDown'); await sleep(700); }
    await host.click('[data-cmd="buzzStart"]');
  };
  s.ansIdx = async () => 'ABCDEF'.indexOf((await host.evaluate(() => document.querySelector('.box.gold b').innerText)).trim()[0]);
  // 選擇題：right 裡的組選正解、其他組選錯（skip 裡的不按），等自動公布
  s.choice = async (right, skip = []) => {
    await s.countdown();
    await s.phones[0].waitForSelector('.s4 [data-k]:not([disabled])', { timeout: 7000 });
    const a = await s.ansIdx();
    await Promise.all(s.phones.map((p, i) => (skip.includes(i) ? null : p.locator(`[data-k="${right.includes(i) ? a : (a + 1) % 4}"]`).dispatchEvent('pointerdown'))));
    await until(s.revealed, 12000); await sleep(400);
  };
  return s;
}
module.exports = { session, sleep, until, lib, BASE, TMP, KEEP, NAMES, errors, ROOT, close: async () => { if (browser) await browser.close(); } };
