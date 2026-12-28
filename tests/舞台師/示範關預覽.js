// 示範關（新規格預覽）整關走完：每題截「題目」「公布」，另外截關卡片頭、過場卡、小結、結算；輸出涵蓋表並自動檢查
//   7 種提問方式、5 種展示動畫、版型 A～K（I 已停用，不檢查）是否都出現；逐張檢查版面（被進度條或快捷鍵列擋住、文字溢出、標頭換行）、
//   console 錯誤、背景音樂（播放、循環）、過場卡有沒有出現。
// 用法：先在專案根目錄開網站 python3 -m http.server 8765，再
//   NODE_PATH=/opt/node-tools/node_modules node tests/舞台師/示範關預覽.js
// 截圖存到 inbox/產出/2026-12-09_浮誇舞台師_畫面盤點/截圖_示範關/（JPG 品質 82）
const { chromium } = require('playwright');
require('./選關');   // 團存檔：開頁自動選測試存檔
const fs = require('fs');
const path = require('path');

const BASE = 'http://localhost:8765/';
const OUT = path.join(__dirname, '..', '..', 'inbox', '產出', '2026-12-09_浮誇舞台師_畫面盤點', '截圖_示範關');
fs.mkdirSync(OUT, { recursive: true });
const pad2 = (n) => String(n).padStart(2, '0');
const SHOW_NAME = { mosaic: '馬賽克', pan: '滑動', tiles: '遮罩', mask: '遮罩', zoom: '放大拉遠', rotate: '轉向' };
const ASKS = ['猜人物', '猜作品', '猜台詞', '猜招式', '猜品牌', '猜物品', '猜地點'];
const SHOWS = ['馬賽克', '滑動', '遮罩', '放大拉遠', '轉向'];
const TPLS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'J', 'K'];

// 在頁面裡逐項檢查版面
const layoutCheck = () => {
  const out = [];
  const R = (el) => el.getBoundingClientRect();
  const visible = (el) => { const c = getComputedStyle(el), r = R(el); return r.width > 2 && r.height > 2 && c.visibility !== 'hidden' && c.display !== 'none' && +c.opacity > 0.05; };
  const prog = document.querySelector('.q-progress'), hints = document.getElementById('hints');
  const pr = prog ? R(prog) : null, hr = hints && !hints.hidden ? R(hints) : null;
  const body = document.getElementById('qbody'), head = document.querySelector('.q-head');
  const SEL = ['.opt', '.e-frame', '.h-frame', '.f-frame', '.g-ans', '.flip', '.ans-card', '.e-banner:not(.in-box)', '.k-say', '.j-lyrics', '.lyric', '.q-text', '.q-note', '.series-eq', '.k-frame', '.d-media', '.kicker-chip', '.tipbox'];
  const blocks = [...(body ? body.children : [])].concat(body ? [...body.querySelectorAll(SEL.join(','))] : []).filter(visible);
  blocks.forEach((el) => {
    const r = R(el), nm = el.className && el.className.baseVal === undefined ? '.' + String(el.className).split(/\s+/)[0] : el.tagName;
    if (pr && r.bottom > pr.top + 1) out.push(`${nm} 壓到進度條（內容底 ${Math.round(r.bottom)} > 進度條頂 ${Math.round(pr.top)}）`);
    if (hr && r.bottom > hr.top + 1 && r.top < hr.bottom) out.push(`${nm} 壓到快捷鍵列`);
    if (r.right > 1921 || r.left < -1) out.push(`${nm} 超出畫面左右（${Math.round(r.left)}～${Math.round(r.right)}）`);
  });
  if (pr && hr && pr.bottom > hr.top + 1) out.push('進度條壓到快捷鍵列');
  // 文字溢出
  ['.q-text', '.opt-txt', '.e-banner b', '.ans-body b', '.ans-body span', '.e-banner span', '.k-say p', '.j-lyrics p', '.e-qbox', '.f-card', '.q-howline', '.q-pill', '.q-mode', '.q-cat', '.h-q b'].forEach((s) => {
    document.querySelectorAll(s).forEach((el) => {
      if (!visible(el)) return;
      if (el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).overflowX !== 'visible') out.push(`${s} 文字橫向溢出`);
      if (el.scrollHeight > el.clientHeight * 1.12 + 3 && el.clientHeight > 0 && !/^(SPAN|B|SMALL|I)$/.test(el.tagName)) out.push(`${s} 內容高度大於框（${el.scrollHeight}>${el.clientHeight}）`);
    });
  });
  // 標頭：不換行、不超出；「怎麼答」說明列不蓋到題目區
  if (head) {
    const kids = [...head.children].filter(visible);
    const tops = kids.map((k) => R(k).top + R(k).height / 2);
    if (Math.max(...tops) - Math.min(...tops) > 40) out.push('標頭換行');
    if (head.scrollWidth > head.clientWidth + 2) out.push('標頭超出寬度');
    const last = kids[kids.length - 1]; if (last && R(last).right > 1921) out.push('標頭超出畫面右側');
    for (let i = 1; i < kids.length; i++) if (R(kids[i]).left < R(kids[i - 1]).right - 2 && !kids[i].classList.contains('grow')) out.push(`標頭項目重疊（${kids[i].className.split(' ')[0]}）`);
  }
  const how = document.querySelector('.q-howline');
  if (how && head) {
    const hw = R(how); if (hw.top < R(head).top) out.push('怎麼答說明列位置異常');
    blocks.forEach((el) => { const r = R(el); if (r.top < hw.bottom && r.bottom > hw.top && r.left < hw.left + hw.width && r.right > hw.left && !el.classList.contains('q-howline')) { const t = (el.textContent || '').trim(); if (t) out.push('怎麼答說明列和題目區內容重疊'); } });
  }
  return out;
};

const infoOf = () => {
  const Q = window.QUIZ, num = (document.querySelector('.q-no') || {}).textContent || '';
  const m = /第\s*(\d+)/.exec(num), idx = m ? +m[1] : 0, id = Q.DEMO_ROUND.ids[idx - 1], q = Q.findQ(id) || {};
  const body = document.getElementById('qbody'), fr = body.querySelector('.e-frame');
  const fx = fr ? ([...fr.classList].find((c) => /^fx-/.test(c)) || '').slice(3) : '';
  const eff = fx || ((q.effects || [])[0] || '');
  // 猜台詞的 ask 欄位是提示文字，所以提問方式先看 play
  const q$ = (s) => (document.querySelector(s) || {}).textContent || '';
  return { idx, id, tpl: body.dataset.tpl || '', mode: q$('.q-mode'), level: q$('.q-level'), domain: q$('.q-cat'), free: q$('.q-free'), pill: q$('.q-pill'), no: num.replace(/\s+/g, ''),
    ask: Q.ASKS[q.play] ? q.play : (Q.ASKS[q.ask] ? q.ask : ''), show: eff, play: q.play || '', type: q.type, how: q$('.q-howline'),
    qfs: (document.querySelector('#qbody .q-text') ? getComputedStyle(document.querySelector('#qbody .q-text')).fontSize : '') };
};

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error' && !/\/api\/info|404 \(File not found\)|favicon/.test(m.text() + m.location().url)) errors.push(m.text() + ' @ ' + m.location().url); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  const shots = [], rows = [], gaps = [], problems = [], bgm = [], stages = [];
  const wait = (ms) => page.waitForTimeout(ms);
  const shot = async (name) => { const f = name + '.jpg'; await page.screenshot({ path: path.join(OUT, f), type: 'jpeg', quality: 82 }); shots.push(f); return f; };
  const screen = () => page.evaluate(() => document.getElementById('stage').dataset.screen);
  const revealed = () => page.evaluate(() => document.getElementById('stage').classList.contains('is-revealed'));
  const sampleBgm = async (tag) => { const b = await page.evaluate(() => (window.QUIZ.bgmState ? window.QUIZ.bgmState() : null)); bgm.push({ tag, t: Date.now(), state: b && { src: (b.src || '').split('/').pop(), loop: b.loop, paused: b.paused, level: b.level, volume: +b.volume.toFixed(2), currentTime: +b.currentTime.toFixed(2), ducked: b.ducked } }); };
  const press = async (ms) => { await page.keyboard.press('ArrowRight'); await wait(ms || 900); };

  await page.goto(BASE + 'index.html?preview=round:DEMO');
  await wait(1800);
  let scr = await screen();
  const hasSpec2 = await page.evaluate(() => document.getElementById('stage').classList.contains('spec2'));
  stages.push({ 畫面: scr, spec2: hasSpec2 });
  const intro = await page.evaluate(() => ({ 名稱: (document.querySelector('.intro-name') || {}).textContent, kicker: (document.querySelector('.intro-kicker') || {}).textContent, 規則: [...document.querySelectorAll('.intro-rules span')].map((x) => x.textContent), 作答: (document.querySelector('.intro-mode') || {}).textContent }));
  await shot('關卡片頭');
  await press(1200);

  for (let guard = 0; guard < 300; guard++) {
    scr = await screen();
    if (scr === 'gap') {
      await wait(900);
      const g = await page.evaluate(() => ({ 前綴: (document.querySelector('.intro-kicker') || {}).textContent, 標題: (document.querySelector('.gap-title') || {}).textContent, 作答: (document.querySelector('.gap-mode') || {}).textContent, 說明: (document.querySelector('.gap-how') || {}).textContent || '', 範圍: (document.querySelector('.gap-range') || {}).textContent }));
      const from = (/第 (\d+)/.exec(g.範圍) || [0, 0])[1];
      g.檔名 = await shot(`過場卡_第${pad2(from)}題前`);
      gaps.push(g);
      await press(900);
    } else if (scr === 'q') {
      await wait(1900);
      const info = await page.evaluate(infoOf);
      const base = `第${pad2(info.idx)}題_版型${info.tpl}_${info.ask || '無'}_${SHOW_NAME[info.show] || '無'}`;
      info.題目檔 = await shot(base + '_題目');
      const pq = await page.evaluate(layoutCheck);
      await sampleBgm(`Q${info.idx} 題目`);
      let k = 0;
      while (!(await revealed()) && k < 10) {
        await press(1300); k++;
        if (!(await revealed())) { await shot(`${base}_題目${k + 1}`); pq.push(...(await page.evaluate(layoutCheck)).map((x) => `（步驟${k + 1}）${x}`)); }
      }
      await wait(2000);
      info.公布檔 = await shot(base + '_公布');
      const pa = await page.evaluate(layoutCheck);
      await sampleBgm(`Q${info.idx} 公布`);
      info.步驟數 = k;
      info.問題 = Array.from(new Set(pq.concat(pa.map((x) => '（公布）' + x))));
      rows.push(info);
      if (info.問題.length) problems.push({ 題: info.idx, 問題: info.問題 });
      await press(1000);
    } else if (scr === 'setend') {
      await wait(1200); await sampleBgm('小結');
      await shot('小結'); await press(1000);
    } else if (scr === 'result') {
      await wait(1500); await shot('結算'); break;
    } else { await press(800); }
  }

  // ---- 檢查與輸出 ----
  const seen = (f) => new Set(rows.map(f).filter(Boolean));
  const asks = seen((r) => r.ask), shows = seen((r) => SHOW_NAME[r.show]), tpls = seen((r) => r.tpl);
  const modeSw = rows.slice(1).filter((r, i) => r.mode !== rows[i].mode).length;
  const miss = { 提問方式: ASKS.filter((x) => !asks.has(x)), 展示動畫: SHOWS.filter((x) => !shows.has(x)), 版型: TPLS.filter((x) => !tpls.has(x)) };
  console.log('| 題 | 版型 | 作答方式 | 提問方式 | 展示動畫 | 難度 | 領域 | 題目字級 |\n|---|---|---|---|---|---|---|---|');
  rows.forEach((r) => console.log(`| ${r.no} | ${r.tpl} | ${r.mode} | ${r.ask || '無'} | ${SHOW_NAME[r.show] || '無'} | ${r.level} | ${r.domain} | ${r.qfs} |`));
  console.log('\n涵蓋檢查：');
  console.log(`  7 種提問方式：${miss.提問方式.length ? '缺 ' + miss.提問方式.join('、') : '全部出現'}`);
  console.log(`  5 種展示動畫：${miss.展示動畫.length ? '缺 ' + miss.展示動畫.join('、') : '全部出現'}`);
  console.log(`  版型 A～K（不含 I）：${miss.版型.length ? '缺 ' + miss.版型.join('、') : '全部出現（' + [...tpls].sort().join('') + '）'}`);
  console.log(`  題數：${rows.length}；作答方式切換次數：${modeSw}；過場卡張數：${gaps.length}`);
  console.log('\n新規格 class（spec2）已掛上：' + hasSpec2 + '；關卡片頭：' + JSON.stringify(intro));
  console.log('\n過場卡：'); gaps.forEach((g) => console.log(`  ${g.前綴}｜${g.標題.trim()}｜${g.作答}｜${g.說明}｜${g.範圍}`));
  console.log('\n標頭固定順序抽查（第 1、2、3 題）：');
  rows.slice(0, 3).forEach((r) => console.log(`  ${r.pill}｜${r.mode}｜${r.no}｜${r.level}｜${r.domain}｜${r.free}｜${r.how}`));
  // 背景音樂：第 1 題用題目自己的聲音，第 2 題起小聲循環；currentTime 出現回頭＝循環
  const ct = bgm.filter((b) => b.state).map((b) => b.state.currentTime);
  let wraps = 0; for (let i = 1; i < ct.length; i++) if (ct[i] < ct[i - 1] - 0.5) wraps++;
  console.log('\n背景音樂（取樣）：');
  bgm.forEach((b) => console.log(`  ${b.tag}：${b.state ? `${b.state.src} loop=${b.state.loop} 暫停=${b.state.paused} 音量等級=${b.state.level} 音量=${b.state.volume} 秒=${b.state.currentTime} 讓位=${b.state.ducked}` : '沒有背景音樂'}`));
  console.log(`  取樣間 currentTime 回頭次數（循環證據）：${wraps}`);
  console.log('\n版面問題：' + (problems.length ? '' : '無'));
  problems.forEach((p) => console.log(`  第 ${p.題} 題：${p.問題.join('；')}`));
  console.log('\nconsole 錯誤：' + (errors.length ? '' : '無')); errors.forEach((e) => console.log('  ' + e));
  console.log('\n截圖（' + shots.length + ' 張）：' + OUT);
  shots.forEach((f) => console.log('  ' + f));
  fs.writeFileSync(path.join(OUT, '涵蓋結果.json'), JSON.stringify({ rows, gaps, intro, miss, modeSw, bgm, problems, errors, shots }, null, 1));
  await browser.close();
  process.exit(miss.提問方式.length || miss.展示動畫.length || miss.版型.length || errors.length ? 1 : 0);
})();
