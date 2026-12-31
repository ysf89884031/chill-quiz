// 50 關逐題走查（只記錄、不改資料）：五個題組各 10 關，用整關試播（?preview=round:key）逐頁按下一步、每一步截圖並記錄狀態。
// 前置：python3 -I server/chill_server.py --no-browser --ip 127.0.0.2（看它印出的埠）
// 用法：PORT=8801 OUT=資料夾 [KEYS=NA,FMA] [JOBS=4] node tests/舞台師/50關檢查.js
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const BASE = `http://localhost:${process.env.PORT || 8800}/`;
const OUT = process.env.OUT || path.join(require('os').tmpdir(), 'check50');
const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'bank/rounds.json'), 'utf8'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const only = (process.env.KEYS || '').split(',').filter(Boolean);
const jobs = [];
for (const g of data.groups) for (const k of g.rounds) if (k !== 'demo' && (!only.length || only.includes(k))) jobs.push({ g: g.key, k });

const look = () => {
  const st = document.getElementById('stage'), S = st.getBoundingClientRect();
  const vis = (e) => !!e && e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && e.getBoundingClientRect().height > 2 && +getComputedStyle(e).opacity > 0.3;
  const txt = (s) => { const e = document.querySelector(s); return vis(e) ? e.textContent.replace(/\s+/g, ' ').trim() : ''; };
  const dots = [...document.querySelectorAll('.q-progress i')];
  const t = document.getElementById('timer'), tip = document.getElementById('tip-btn');
  const bar = document.getElementById('scorebar'), barTop = vis(bar) ? bar.getBoundingClientRect().top : S.bottom;
  const scr = document.getElementById('screen'), body = document.getElementById('qbody');
  const issues = [];
  const name = (e) => (e.tagName + '.' + String(e.className).split(' ').join('.')).slice(0, 50) + ' 「' + (e.textContent || '').replace(/\s+/g, ' ').slice(0, 24) + '」';
  if (scr) for (const e of scr.querySelectorAll('.opt, .q-text, .h-quote, .answer-card, .q-card, .h-card, .note, .ans, .cell, img, video, .oc, .order-card, .tipbox, h1, h2')) {
    if (!vis(e)) continue;
    const r = e.getBoundingClientRect();
    if (r.width < 3) continue;
    const media = /IMG|VIDEO/.test(e.tagName);
    if (!media && (r.bottom > barTop + 4 || r.right > S.right + 3 || r.left < S.left - 3 || r.top < S.top - 3)) issues.push(`超出${r.bottom > barTop + 4 ? '下方/壓計分板 ' + Math.round(r.bottom - barTop) : '畫面'} ${name(e)}`);
    if (!media && e.clientWidth && (e.scrollWidth > e.clientWidth + 6 || e.scrollHeight > e.clientHeight + 8) && /hidden|clip/.test(getComputedStyle(e).overflow)) issues.push('文字被裁 ' + name(e));
  }
  for (const i of document.querySelectorAll('#screen img')) if (i.complete && !i.naturalWidth && i.getAttribute('src') && vis(i)) issues.push('破圖 ' + i.getAttribute('src'));
  for (const v of document.querySelectorAll('video, audio')) if (v.error && v.getAttribute('src')) issues.push('影音錯誤 ' + v.getAttribute('src'));
  return {
    screen: st.dataset.screen, n: dots.findIndex((d) => d.classList.contains('cur')) + 1, total: dots.length,
    rev: st.classList.contains('is-revealed'), stamp: txt('.stamp b'), cdn: txt('.bz-cdn text'), cap: txt('.a-badge .at-label'),
    timer: t && !t.hidden && !t.classList.contains('bz-hide') && vis(t) ? (document.getElementById('tr-num') || {}).textContent : '',
    opts: [...document.querySelectorAll('#qbody .opt, #qbody .tf-disc')].filter(vis).length,
    right: document.querySelectorAll('#qbody .right').length,
    pic: [...document.querySelectorAll('#qbody img')].some(vis), video: [...document.querySelectorAll('#screen video')].some(vis),
    tip: vis(tip), flash: txt('.flash'),
    text: scr ? scr.innerText.replace(/\s+/g, ' ').trim().slice(0, 400) : '', body: body ? body.innerText.replace(/\s+/g, ' ').trim().slice(0, 300) : '',
    plays: (window.__plays || []).splice(0), snd: (window.__snd || []).splice(0), issues,
  };
};
const hook = () => {
  const Q = window.QUIZ; window.__plays = []; window.__snd = []; window.__mounted = [];
  const pl = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () { window.__plays.push(decodeURIComponent((this.currentSrc || this.src || '').replace(location.origin, ''))); return pl.apply(this, arguments); };
  const sp = Q.sound.play; Q.sound.play = (n, a) => { window.__snd.push(n); return sp(n, a); };
  for (const [ty, m] of Object.entries(Q.types)) {
    const mount = m.mount;
    m.mount = function (body, q) {
      let tpl = ''; try { tpl = m.template(q); } catch (e) {}
      const b = q.question && typeof q.question === 'object' ? q.question : {};
      window.__mounted.push({ id: q.id, type: ty, tpl, play: q.play, staged: !!(Q.isStaged && Q.isStaged(q)), three: !!(Q.isThree && Q.isThree(q)), qa: !!b.audio, qi: !!(b.image || q.image), qv: !!(b.video || q.video), carry: !!q.carry });
      return mount.apply(this, arguments);
    };
  }
};
const sig = (s) => [s.screen, s.n, s.rev, s.stamp, s.cdn, s.opts, s.right, s.pic, s.video, s.body].join('|');

async function runRound(browser, job) {
  const dir = path.join(OUT, job.g, job.k); fs.mkdirSync(dir, { recursive: true });
  const rec = { g: job.g, k: job.k, errors: [], http: [], steps: [], stuck: [], ended: '' };
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => rec.errors.push('pageerror ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error') rec.errors.push('console ' + m.text() + ' ' + (m.location().url || '')); });
  p.on('response', (r) => { if (r.status() >= 400) rec.http.push(r.status() + ' ' + decodeURIComponent(r.url().replace(BASE, ''))); });
  p.on('requestfailed', (r) => { const t = (r.failure() || {}).errorText || ''; if (!/ERR_ABORTED/.test(t)) rec.http.push(t + ' ' + decodeURIComponent(r.url().replace(BASE, ''))); });
  let shotNo = 0;
  const shot = async (tag) => { const f = `${String(++shotNo).padStart(3, '0')}_${tag}.png`; await p.screenshot({ path: path.join(dir, f) }); return f; };
  try {
    await p.goto(BASE + 'index.html?preview=round:' + job.k);
    await p.waitForFunction(() => ['intro', 'gap', 'q'].includes(document.getElementById('stage').dataset.screen), null, { timeout: 30000 });
    await p.evaluate(() => window.QUIZ.sound.unlock()); await p.evaluate(hook);
    await sleep(1500);
    let s = await p.evaluate(look);
    rec.intro = { shot: await shot('intro'), text: s.text, issues: s.issues };
    let same = 0;
    for (let press = 1; press <= 80; press++) {
      const before = s;
      await p.keyboard.press('PageDown');
      // 等畫面穩定（章、倒數 3 2 1、自動蓋章）：每 200ms 取樣，狀態 1.8 秒沒變就停（最多 7 秒）
      const trail = []; let last = '', since = Date.now(); const t0 = Date.now(); let mid = '';
      while (Date.now() - t0 < 7000) {
        await sleep(200); s = await p.evaluate(look);
        const g = sig(s); const t = Date.now() - t0;
        trail.push({ t, screen: s.screen, n: s.n, rev: s.rev, stamp: s.stamp, cdn: s.cdn, opts: s.opts, pic: s.pic, video: s.video, timer: s.timer, tip: s.tip, plays: s.plays, snd: s.snd, flash: s.flash });
        if (s.stamp && !mid) mid = await shot(`q${s.n}_p${press}_stamp`);
        if (g !== last) { last = g; since = Date.now(); }
        if (Date.now() - since >= 1800 && t > 2000 && !s.stamp && !s.cdn) break;
      }
      const tag = s.screen === 'q' ? `q${String(s.n).padStart(2, '0')}_p${press}${s.rev ? '_ans' : ''}` : `${s.screen}_p${press}`;
      const m = await p.evaluate(() => window.__mounted.splice(0));
      rec.steps.push({ press, shot: await shot(tag), mid, mounted: m, s: { ...s, plays: undefined, snd: undefined }, trail });
      if (['result', 'ranking', 'menu'].includes(s.screen)) { rec.ended = s.screen; break; }
      if (sig(s) === sig(before) && !trail.some((x) => x.plays.length || x.snd.length || x.stamp)) {
        same++;
        if (same === 2) { rec.stuck.push({ press, n: s.n, screen: s.screen, flash: s.flash }); await p.keyboard.press('Shift+T'); }
        if (same >= 4) break;
      } else same = 0;
    }
  } catch (e) { rec.errors.push('script ' + e.message); }
  await ctx.close();
  fs.writeFileSync(path.join(dir, 'rec.json'), JSON.stringify(rec));
  console.log(`${job.g} ${job.k} 按 ${rec.steps.length} 下 結束=${rec.ended || '沒走完'} 錯誤 ${rec.errors.length} http ${rec.http.length} 卡 ${rec.stuck.length}`);
}

(async () => {
  const list = jobs.slice();
  await Promise.all(Array.from({ length: +process.env.JOBS || 4 }, async () => {
    const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
    while (list.length) await runRound(browser, list.shift());
    await browser.close();
  }));
})();
