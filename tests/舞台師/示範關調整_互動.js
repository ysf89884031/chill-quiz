// 示範關新規格互動檢查：上一頁（開場／題目／公布／小結／結算都能跳出）、設定鈕（單螢幕才有；雙螢幕、手機控制不顯示）、主題曲跨題（不重播、暫停保持、音量保持）、題目自帶影音。
// 用法：python3 -m http.server 8765 &；NODE_PATH=/opt/node-tools/node_modules node tests/舞台師/示範關調整_互動.js
const { chromium } = require('playwright');
require('./選關');   // 團存檔：開頁自動選測試存檔
const fs = require('fs'), path = require('path');
const OUT = path.join(__dirname, '..', '..', 'inbox', '產出', '2026-12-17_浮誇舞台師_示範關調整');
const SHOT = path.join(OUT, '截圖');
const URL = 'http://localhost:8765/index.html?preview=round:DEMO';
const out = [], ok = (name, cond, extra) => { out.push({ name, pass: !!cond, extra }); console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? ' ' + JSON.stringify(extra) : '')); };
(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { const O = window.Audio; window.__auds = []; window.Audio = function (src) { const a = new O(src); window.__auds.push(a); return a; }; window.Audio.prototype = O.prototype;
    window.__bgm = () => { const a = window.__auds.filter((x) => x.loop).pop(); return a ? { idx: window.__auds.indexOf(a), n: window.__auds.length, paused: a.paused, vol: +a.volume.toFixed(3), t: +a.currentTime.toFixed(2) } : null; }; });
  const errors = [];
  const open = async () => { const p = await ctx.newPage(); p.on('console', (m) => { if (m.type() === 'error' && !/\/api\/info|404 \(File not found\)|favicon/.test(m.text() + m.location().url)) errors.push(m.text()); }); p.on('pageerror', (e) => errors.push('pageerror: ' + e.message)); await p.goto(URL); await p.waitForTimeout(1500); return p; };
  const scr = (p) => p.evaluate(() => document.getElementById('stage').dataset.screen);
  const vis = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); return !!e && !e.hidden && getComputedStyle(e).display !== 'none'; }, sel);
  const goto = async (p, n, reveal) => { // 從開場卡走到第 n 題（題目頁）
    await p.keyboard.press('ArrowRight'); await p.waitForTimeout(700);
    for (let i = 1; i < n; i++) { for (let k = 0; k < 8; k++) { await p.keyboard.press('ArrowRight'); await p.waitForTimeout(500); if (await p.evaluate(() => document.getElementById('stage').classList.contains('is-revealed'))) break; } await p.keyboard.press('ArrowRight'); await p.waitForTimeout(900); }
    if (reveal) { for (let k = 0; k < 8 && !(await p.evaluate(() => document.getElementById('stage').classList.contains('is-revealed'))); k++) { await p.keyboard.press('ArrowRight'); await p.waitForTimeout(700); } await p.waitForTimeout(1500); }
  };
  const bgm = (p) => p.evaluate(() => window.__bgm());

  // A. 上一頁：每種畫面都在，按了直接跳出（離開 DEMO 預覽網址，沒有確認視窗）
  const exitCases = [['開場卡', 0, false], ['題目頁', 2, false], ['公布頁', 2, true], ['小結', -1, false], ['結算', -2, false]];
  for (const [label, n, rev] of exitCases) {
    const p = await open();
    if (n > 0) await goto(p, n, rev);
    else if (n < 0) { await p.keyboard.press('ArrowRight'); await p.waitForTimeout(700); for (let i = 0; i < 80 && (await scr(p)) !== (n === -1 ? 'setend' : 'result'); i++) { await p.keyboard.press('ArrowRight'); await p.waitForTimeout(350); } await p.waitForTimeout(800); }
    const s = await scr(p), v = await vis(p, '.exit-btn'), txt = await p.evaluate(() => document.querySelector('.exit-btn').textContent.trim());
    if (label === '公布頁') ok('公布頁已揭曉', await p.evaluate(() => document.getElementById('stage').classList.contains('is-revealed')));
    await p.screenshot({ path: path.join(SHOT, `上一頁_${label}.png`) });
    await p.click('.exit-btn'); await p.waitForTimeout(1200);
    const u = p.url(), dlg = await p.evaluate(() => !!document.querySelector('.exit-box'));
    ok(`上一頁（${label}，畫面 ${s}）顯示「${txt}」並直接跳出`, v && txt === '上一頁' && !/preview=round/.test(u) && !dlg, { url: u.replace('http://localhost:8765', '') });
    await p.close();
  }

  // B. 設定鈕：單螢幕才出現；雙螢幕（主持人視窗 ping）、手機控制（peers）隱藏
  {
    const p = await open(); await goto(p, 2, false);
    ok('單螢幕：題目頁有設定鈕、左下角顯示單螢幕', (await vis(p, '.set-btn')) && /單螢幕/.test(await p.textContent('.ctl-mode')));
    const rects = await p.evaluate(() => { const r = (s) => { const b = document.querySelector(s).getBoundingClientRect(); return [Math.round(b.left), Math.round(b.right)]; }; return { tip: document.querySelector('#tip-btn').hidden ? null : r('#tip-btn'), set: r('.set-btn') }; });
    ok('設定鈕在提示鈕右側', !rects.tip || rects.tip[1] < rects.set[0], rects);
    // 面板
    await p.click('.set-btn'); await p.waitForTimeout(400);
    ok('點設定打開面板', await vis(p, '.set-panel')); await p.screenshot({ path: path.join(SHOT, '設定面板_題目頁.png') });
    await p.click('.set-btn'); await p.waitForTimeout(300); ok('再按一次設定關閉面板', !(await vis(p, '.set-panel')));
    await p.click('.set-btn'); await p.waitForTimeout(300); await p.mouse.click(300, 700); await p.waitForTimeout(300); ok('點面板外面關閉面板（且不跳下一步）', !(await vis(p, '.set-panel')) && (await scr(p)) === 'q');
    const q0 = await p.evaluate(() => document.querySelector('.q-no').textContent);
    // 雙螢幕
    const hp = await ctx.newPage(); await hp.goto('http://localhost:8765/index.html?preview=x-bus'); await hp.waitForTimeout(500);
    await hp.evaluate(() => { const bc = new BroadcastChannel('chillquiz'); bc.postMessage({ from: 'presenter', cmd: 'ping', _id: 'p1' }); });
    await p.waitForTimeout(2600);
    ok('雙螢幕（主持人視窗 ping）：顯示雙螢幕、設定鈕隱藏', /雙螢幕/.test(await p.textContent('.ctl-mode')) && !(await vis(p, '.set-btn')), await p.textContent('.ctl-mode'));
    await hp.close(); await p.close();
    const p2 = await open(); await goto(p2, 2, false);
    const hp2 = await ctx.newPage(); await hp2.goto('http://localhost:8765/index.html?preview=x-bus'); await hp2.waitForTimeout(300);
    await hp2.evaluate(() => { const bc = new BroadcastChannel('chillquiz'); bc.postMessage({ from: 'server', type: 'peers', phones: 1, _id: 'p2' }); });
    await p2.waitForTimeout(2600);
    ok('手機控制：顯示手機控制、設定鈕隱藏', /手機控制/.test(await p2.textContent('.ctl-mode')) && !(await vis(p2, '.set-btn')), await p2.textContent('.ctl-mode'));
    await hp2.close(); await p2.close();
  }

  // C. 主題曲：換題不重播、暫停保持、音量保持
  {
    const p = await open(); await goto(p, 1, false);
    const b1 = await bgm(p); ok('第 1 題（自己有音檔）：主題曲還沒開始', b1 === null, b1);
    await p.click('.set-btn'); await p.waitForTimeout(300);
    ok('第 1 題面板：背景音樂開關停用（第 2 題起才播）', await p.evaluate(() => document.querySelector('[data-sp="bgmon"]').disabled)); await p.screenshot({ path: path.join(SHOT, '設定面板_第1題.png') });
    await p.mouse.click(300, 700);
    await goto2(p, 1); // 走到第 2 題
    async function goto2(pg, times) { for (let i = 0; i < times; i++) { for (let k = 0; k < 8 && !(await pg.evaluate(() => document.getElementById('stage').classList.contains('is-revealed'))); k++) { await pg.keyboard.press('ArrowRight'); await pg.waitForTimeout(600); } await pg.keyboard.press('ArrowRight'); await pg.waitForTimeout(1100); } }
    await p.waitForTimeout(1800);
    const a = await bgm(p); ok('第 2 題：主題曲小聲播放', a && !a.paused && a.vol > 0.1 && a.vol < 0.3, a);
    await goto2(p, 1); await p.waitForTimeout(500);
    await p.click('.set-btn'); await p.waitForTimeout(300); const iv = await p.evaluate(() => ({ bgm: document.querySelector('[data-sv="bgmvol"]').textContent, media: document.querySelector('[data-sv="mediavol"]').textContent })); await p.mouse.click(300, 700);
    ok('面板初始：音樂音量與題目影音音量一致（都 70%），實際播放音量 0.175', iv.bgm === '70%' && iv.media === '70%' && Math.abs(a.vol - 0.175) < 0.01, { iv, a });
    const b = await bgm(p); ok('第 3 題：同一首繼續（沒有新建、播放位置沒歸零）', b && b.n === a.n && b.t > a.t && !b.paused, { a, b });
    // 暫停
    await p.click('.set-btn'); await p.waitForTimeout(300);
    await p.click('[data-sp="bgmon"]'); await p.waitForTimeout(900); await p.screenshot({ path: path.join(SHOT, '設定面板_音樂已關.png') });
    const c = await bgm(p); ok('面板關閉背景音樂：暫停', c && c.paused, c);
    await p.mouse.click(300, 700); await goto2(p, 2); await p.waitForTimeout(600);
    const d = await bgm(p); ok('換 2 題後仍暫停、位置沒歸零', d && d.paused && d.t >= c.t - 0.05 && d.n === c.n, { c, d });
    // 重新開、調音量
    await p.click('.set-btn'); await p.waitForTimeout(300); await p.click('[data-sp="bgmon"]'); await p.waitForTimeout(1800);
    const e = await bgm(p); ok('再開：同一首從暫停處繼續播（曲長 6.7 秒，循環會回到開頭附近）', e && !e.paused && e.n === d.n && (e.t >= d.t || e.t < 3), { d, e });
    await p.evaluate(() => { const i = document.querySelector('[data-sp="bgmvol"]'); i.value = 40; i.dispatchEvent(new Event('input', { bubbles: true })); });
    await p.waitForTimeout(700); const f = await bgm(p); ok('音樂音量 40%：實際音量＝40%×小聲 25%', f && Math.abs(f.vol - 0.1) < 0.02, f);
    await p.mouse.click(300, 700); await goto2(p, 1); await p.waitForTimeout(1200);
    const g = await bgm(p); ok('換題後音量保持', g && Math.abs(g.vol - 0.1) < 0.02 && g.n === f.n && !g.paused, g);
    // 題目影音與音效
    await p.click('.set-btn'); await p.waitForTimeout(300);
    await p.evaluate(() => { const i = document.querySelector('[data-sp="mediavol"]'); i.value = 30; i.dispatchEvent(new Event('input', { bubbles: true })); });
    const mv = await p.evaluate(() => window.QUIZ.getMediaVolume()); ok('題目影音音量 30%', Math.abs(mv - 0.3) < 0.001, mv);
    const g2 = await bgm(p); ok('題目影音音量不影響背景音樂音量', Math.abs(g2.vol - 0.1) < 0.02, g2);
    await p.click('[data-sp="sfxon"]'); await p.waitForTimeout(200);
    ok('音效開關：關', (await p.textContent('[data-sp="sfxon"]')) === '關');
    await p.evaluate(() => { const i = document.querySelector('[data-sp="sfxvol"]'); i.value = 20; i.dispatchEvent(new Event('input', { bubbles: true })); });
    await p.mouse.click(300, 700); await goto2(p, 1); await p.waitForTimeout(800);
    await p.click('.set-btn'); await p.waitForTimeout(300);
    const st = await p.evaluate(() => ({ mv: window.QUIZ.getMediaVolume(), sfx: document.querySelector('[data-sp="sfxon"]').textContent, sv: document.querySelector('[data-sv="sfxvol"]').textContent, mvs: document.querySelector('[data-sv="mediavol"]').textContent, bv: document.querySelector('[data-sv="bgmvol"]').textContent }));
    ok('換題後題目影音、音效、音樂的設定都保持', Math.abs(st.mv - 0.3) < 0.001 && st.sfx === '關' && st.sv === '20%' && st.bv === '40%', st);
    await p.screenshot({ path: path.join(SHOT, '設定面板_換題後保持.png') });
    await p.close();
  }

  // D. 題目自帶影音：第 10 題（影片，override music mute）靜音、第 11 題接回；第 11 題（歌詞填空，自帶音檔）播題目音檔時讓位
  {
    const p = await open(); await goto(p, 10, false); await p.waitForTimeout(1500);
    const a = await bgm(p); ok('第 10 題（override music mute）：主題曲靜音暫停', a && (a.paused || a.vol === 0), a);
    await p.keyboard.press('ArrowRight'); await p.waitForTimeout(1500); for (let k = 0; k < 6 && !(await p.evaluate(() => document.getElementById('stage').classList.contains('is-revealed'))); k++) { await p.keyboard.press('ArrowRight'); await p.waitForTimeout(700); }
    const a2 = await bgm(p); ok('第 10 題公布後仍靜音', a2 && (a2.paused || a2.vol === 0), a2);
    await p.keyboard.press('ArrowRight'); await p.waitForTimeout(2500);
    const b = await bgm(p); ok('第 11 題：主題曲接回小聲（同一首，沒重建）', b && b.n === a.n && !b.paused && b.vol > 0.1, { a, b });
    await p.close();
  }

  // E. 全卡（第 2～11 題）× 主持人基準（未手動／大聲／小聲／關）：基準換題保持；override mute 題與自帶影音題暫時讓位；回到非影音題恢復基準；位置不歸零、不重建
  const rows = [];
  for (const base of ['未手動', '大聲', '小聲', '關', '大聲後關再開', '小聲後關再開']) {
    const p = await open(); await goto(p, 2, false); await p.waitForTimeout(1500);
    const n0 = (await bgm(p)).idx;
    if (base === '大聲' || base === '大聲後關再開') await p.keyboard.press('k'); else if (base === '小聲' || base === '小聲後關再開') { await p.keyboard.press('k'); await p.waitForTimeout(200); await p.keyboard.press('k'); }
    else if (base === '關') { await p.click('.set-btn'); await p.waitForTimeout(300); await p.click('[data-sp="bgmon"]'); await p.waitForTimeout(300); await p.mouse.click(300, 700); }
    if (/後關再開/.test(base)) { await p.keyboard.press('g'); await p.waitForTimeout(900); const off = await bgm(p); if (!off.paused) rows.push({ 基準: base, 題: 2, 階段: '剛關', 實際: '播', 期望: '暫停', 題目音檔在播: null, pass: false }); await p.keyboard.press('g'); }
    await p.waitForTimeout(1200);
    const base2 = (b) => (/^大聲/.test(b) ? 0.7 : 0.175);
    const want = (qn, phase, b) => { // 回傳期望：'paused'｜數字音量｜'any'
      if (b === '關' || qn === 10) return 'paused';
      if (qn === 11) return phase === '題目' ? (b === '關' ? 'paused' : base2(b)) : phase === '播放中' ? 'paused' : 'any';
      return /^大聲/.test(b) ? 0.7 : 0.175;
    };
    const rev = () => p.evaluate(() => document.getElementById('stage').classList.contains('is-revealed'));
    for (let qn = 2; qn <= 11; qn++) {
      if (qn > 2) { await p.keyboard.press('ArrowRight'); await p.waitForTimeout(1300); }
      for (const phase of qn === 11 ? ['題目', '播放中', '公布'] : ['題目', '公布']) {
        if (phase === '播放中') { await p.keyboard.press('ArrowRight'); await p.waitForTimeout(1300); }
        else if (phase === '公布') { for (let k = 0; k < 8 && !(await rev()); k++) { await p.keyboard.press('ArrowRight'); await p.waitForTimeout(600); } await p.waitForTimeout(900); }
        else await p.waitForTimeout(qn === 11 ? 1000 : 1500);
        const b = await bgm(p), w = want(qn, phase, base);
        const media = qn === 11 && phase === '播放中' ? await p.evaluate(() => window.__auds.filter((x) => !x.loop).some((a) => !a.paused)) : null;
        const pass = b && b.idx === n0 && (w === 'any' ? true : w === 'paused' ? (b.paused || b.vol === 0) : (!b.paused && Math.abs(b.vol - w) < 0.03));
        rows.push({ 基準: base, 題: qn, 階段: phase, 實際: b ? (b.paused ? '暫停' : '播 ' + b.vol) : '無', 期望: w === 'paused' ? '暫停' : w, 題目音檔在播: media, pass: !!pass });
        if (phase === '公布' && qn < 11) { /* 下一輪迴圈開頭按 → 換題 */ }
      }
    }
    // 回到沒有影音的題：基準恢復（←← 回到第 9 題公布狀態）
    for (let i = 0; i < 8 && !/第\s*9/.test(await p.evaluate(() => document.querySelector('.q-no').textContent)); i++) { await p.keyboard.press('ArrowLeft'); await p.waitForTimeout(1000); }
    await p.waitForTimeout(1800);
    const q = await p.evaluate(() => document.querySelector('.q-no').textContent), b9 = await bgm(p), w9 = want(9, '公布', base);
    rows.push({ 基準: base, 題: '回到 ' + q.replace(/\s+/g, ''), 階段: '←', 實際: b9.paused ? '暫停' : '播 ' + b9.vol, 期望: w9 === 'paused' ? '暫停' : w9, 題目音檔在播: null, pass: b9.idx === n0 && (w9 === 'paused' ? b9.paused : !b9.paused && Math.abs(b9.vol - w9) < 0.03) });
    await p.close();
  }
  console.table(rows.map((r) => Object.assign({}, r, { pass: r.pass ? 'PASS' : 'FAIL' })));
  ok('全卡×基準矩陣（' + rows.length + ' 格）全部符合', rows.every((r) => r.pass), rows.filter((r) => !r.pass));
  ok('第 11 題（歌詞填空）題目音檔播放時背景音樂讓位，回到第 9 題恢復基準', rows.filter((r) => r.題 === 11 && r.階段 === '播放中' && r.基準 !== '關').every((r) => r.題目音檔在播 && r.實際 === '暫停'));
  ok('音樂音量初始值與實際播放一致（未手動第 2 題 0.175＝70%×25%，面板顯示 70%）', rows.find((r) => r.基準 === '未手動' && r.題 === 2 && r.階段 === '題目').pass);
  fs.writeFileSync(path.join(OUT, '基準矩陣.json'), JSON.stringify(rows, null, 1));

  // F. 審查員情境：K 設大小聲 → G／面板關 → 走到第 11 題 → 開，要回到 K 設的大小聲（開關與大小聲分開記）
  for (const [lab, presses, want, how] of [['大聲＋G', 1, 0.7, 'g'], ['小聲＋G', 2, 0.175, 'g'], ['大聲＋面板', 1, 0.7, 'panel'], ['小聲＋面板', 2, 0.175, 'panel']]) {
    const p = await open(); await goto(p, 2, false); await p.waitForTimeout(1500);
    for (let i = 0; i < presses; i++) { await p.keyboard.press('k'); await p.waitForTimeout(250); }
    const toggle = async () => { if (how === 'g') await p.keyboard.press('g'); else { await p.click('.set-btn'); await p.waitForTimeout(300); await p.click('[data-sp="bgmon"]'); await p.waitForTimeout(300); await p.mouse.click(300, 700); } await p.waitForTimeout(1500); };
    await toggle(); const off = await bgm(p);
    for (let q = 3; q <= 11; q++) { for (let k = 0; k < 8 && !(await p.evaluate(() => document.getElementById('stage').classList.contains('is-revealed'))); k++) { await p.keyboard.press('ArrowRight'); await p.waitForTimeout(500); } await p.keyboard.press('ArrowRight'); await p.waitForTimeout(900); }
    await p.waitForTimeout(800); const still = await bgm(p);
    await toggle(); const on = await bgm(p);
    ok(`${lab}：關掉後整關保持關，第 11 題再開回到 ${want}`, off.paused && still.paused && !on.paused && Math.abs(on.vol - want) < 0.03, { off, still, on });
    await p.close();
  }
  ok('console 沒有錯誤', errors.length === 0, errors);
  fs.writeFileSync(path.join(OUT, '互動結果.json'), JSON.stringify(out, null, 1));
  await browser.close();
})();
