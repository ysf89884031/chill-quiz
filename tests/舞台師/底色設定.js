// 底色設定（2026-12-23 老大）：⚙ 設定選 甲深海藍（預設）／乙深夜炭黑／丙深青綠，整場活動同一個底色；畫面上不再有紫色；重新整理還記得
// 前置：python3 -I -m http.server 8790 &
// 用法：NODE_PATH=/opt/node-tools/node_modules node tests/舞台師/底色設定.js   （BASE 換網址；截圖 SHOT，不寫進儲存庫）
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.env.BASE || 'http://localhost:8790/';
const SHOT = process.env.SHOT || '/tmp/claude-0/s/181997920070/scratchpad/bgimpl';
fs.mkdirSync(SHOT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [], errors = [];
const ok = (name, cond, extra) => { results.push(!!cond); console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? '  ' + JSON.stringify(extra) : '')); };
const watch = (p, tag) => {
  p.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource|ERR_ABORTED|WebSocket/.test(m.text() + m.location().url)) errors.push(`[${tag}] ${m.text()}`); });
  p.on('pageerror', (e) => errors.push(`[${tag}] pageerror ${e.message}`));
};
const BD = { navy: ['甲_深海藍', '#061631', '#0B3C7A'], charcoal: ['乙_深夜炭黑', '#0E1116', '#252C36'], teal: ['丙_深青綠', '#04201F', '#0B4A47'] };
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

// 紫色＝色相 240～320 度、彩度明顯（比規定的 250～300 寬，靛紫也抓）。掃所有看得到的元素（含 ::before／::after）和 :root 的主題變數
const scanPurple = () => {
  const bad = new Set();
  const test = (str, where) => {
    const list = [];
    for (const m of str.matchAll(/rgba?\(([^)]+)\)/g)) { const v = m[1].split(/[ ,/]+/).map(Number); list.push([v[0], v[1], v[2], v[3] === undefined ? 1 : v[3], m[0]]); }
    for (const m of str.matchAll(/color\(srgb ([^)]+)\)/g)) { const v = m[1].split(/[ /]+/).map(Number); list.push([v[0] * 255, v[1] * 255, v[2] * 255, v[3] === undefined ? 1 : v[3], m[0]]); }
    for (const m of str.matchAll(/#([0-9a-f]{6})\b/gi)) list.push([0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)).concat(1, m[0]));
    for (const [r, g, b, a, raw] of list) {
      const max = Math.max(r, g, b), c = max - Math.min(r, g, b);
      if (a < 0.05 || c / 255 <= 0.06) continue;
      const h = 60 * (max === r ? ((g - b) / c + 6) % 6 : max === g ? (b - r) / c + 2 : (r - g) / c + 4);
      if (h >= 240 && h <= 320) bad.add(`${where} ${raw}`);
    }
  };
  const root = getComputedStyle(document.documentElement);
  const vars = new Set();
  for (const n of document.documentElement.style) if (n.startsWith('--')) vars.add(n);
  for (const sh of document.styleSheets) for (const r of sh.cssRules) if (r.selectorText === ':root') for (const n of r.style) if (n.startsWith('--')) vars.add(n);
  vars.forEach((n) => test(root.getPropertyValue(n), ':root ' + n));
  for (const el of document.querySelectorAll('body, body *')) {
    if (el.closest('[hidden]') || el.closest('.qr')) continue;
    for (const pseudo of [null, '::before', '::after']) {
      const s = getComputedStyle(el, pseudo);
      if (pseudo && (s.content === 'none' || s.content === 'normal')) continue;
      const props = ['color', 'backgroundColor', 'backgroundImage', 'boxShadow', 'textShadow', 'fill', 'stroke', 'filter'];
      if (el.matches('input')) props.push('accentColor');
      for (const side of ['Top', 'Right', 'Bottom', 'Left']) if (parseFloat(s['border' + side + 'Width'])) props.push('border' + side + 'Color');
      for (const p of props) test(String(s[p]), `${el.tagName.toLowerCase()}.${el.getAttribute('class') || ''}${pseudo || ''} ${p}`);
    }
  }
  return [...bad].slice(0, 12);
};

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
  const overview = [];
  for (const [key, [label, bg1, bg2]] of Object.entries(BD)) {
    const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, serviceWorkers: 'block' });
    const p = await ctx.newPage(); watch(p, label);
    const scr = () => p.evaluate(() => document.getElementById('stage').dataset.screen);
    const press = async (k, ms = 500) => { await p.keyboard.press(k); await sleep(ms); };
    const click = async (sel, ms = 600) => { await p.click(sel); await sleep(ms); };
    // 實際背景色：舞台底色、背景層漸層、截圖左上角像素
    const check = async (name, shotName) => {
      await sleep(1000);
      const s = await p.evaluate(() => {
        const st = document.getElementById('stage'); st.scrollTop = 0; st.scrollLeft = 0;
        const c = getComputedStyle(document.documentElement);
        return { stage: getComputedStyle(st).backgroundColor, img: getComputedStyle(document.querySelector('.bg-glow')).backgroundImage, v: ['--t-bg1', '--t-bg2'].map((n) => c.getPropertyValue(n).trim().toUpperCase()), screen: st.dataset.screen, theme: st.dataset.theme };
      });
      const buf = await p.screenshot(shotName ? { path: path.join(SHOT, `${label}_${shotName}.png`) } : {});
      const px = await p.evaluate(async (b64) => { const i = new Image(); i.src = 'data:image/png;base64,' + b64; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); return [...g.getImageData(3, 3, 1, 1).data].slice(0, 3); }, buf.toString('base64'));
      const want = `rgb(${rgb(bg1).join(', ')})`, dist = Math.max(...px.map((v, i) => Math.abs(v - rgb(bg1)[i])));
      ok(`${label} ${name}：背景色`, s.stage === want && s.img.includes(want) && s.img.includes(`rgb(${rgb(bg2).join(', ')})`) && s.v.join() === [bg1, bg2].join() && dist <= 24, { theme: s.theme, stage: s.stage, 左上角像素: px });
      const bad = await p.evaluate(scanPurple);
      ok(`${label} ${name}：沒有紫色`, !bad.length, bad.length ? bad : undefined);
    };

    await p.goto(BASE + 'index.html'); await p.waitForSelector('[data-act="start"]'); await sleep(1500);
    if (key === 'navy') ok('沒選過是甲（深海藍）', await p.evaluate(() => window.QUIZ.getDisplay().backdrop) === 'navy');
    await press('o');
    ok(`${label} ⚙ 設定有三種底色`, (await p.$$eval('[data-backdrop]', (e) => e.map((x) => x.textContent).join())) === '深海藍,深夜炭黑,深青綠');
    await click(`[data-backdrop="${key}"]`, 900);
    ok(`${label} 點了馬上換、按鈕亮起`, (await p.getAttribute(`[data-backdrop="${key}"]`, 'aria-pressed')) === 'true' && (await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--t-bg1').trim())) === bg1);
    await check('設定面板', '設定面板');
    await click('[data-act="closeov"]');
    await p.reload(); await p.waitForSelector('[data-act="start"]'); await sleep(1500);
    ok(`${label} 重新整理後還記得`, await p.evaluate(() => window.QUIZ.getDisplay().backdrop) === key);
    await check('開始頁', '開始頁');
    await click('[data-act="start"]'); await click('[data-count="6"]'); await check('分組頁（6 組）', '分組頁');
    await click('[data-act="teamsdone"]', 2500); await check('選題組頁', '選題組頁');
    await click('[data-expand="0"]'); await check('題組展開頁', '題組展開頁'); await press('Escape');
    await click('[data-cat="系列關卡"]'); await check('主題列表頁', '主題列表頁'); await press('Escape');
    await click('[data-group="0"]', 1200); await check('關卡標題頁', '關卡標題頁');
    await press('ArrowRight', 1500); await check('題目頁', '題目頁');
    await press('Digit1');
    const revealed = () => p.evaluate(() => document.getElementById('stage').classList.contains('is-revealed'));
    for (let i = 0; i < 6 && !(await revealed()); i++) await press('ArrowRight', 900);
    ok(`${label} 走到公布答案`, await revealed());
    await check('公布', '公布');
    await press('s'); await check('排名覆蓋層'); await press('s');
    for (let i = 0; i < 80 && (await scr()) !== 'result'; i++) { if ((await scr()) === 'q') await p.keyboard.press('Shift+T'); await press('ArrowRight', 300); }
    ok(`${label} 打到結算`, (await scr()) === 'result', await scr());
    await check('結算', '結算');
    await press('q'); await check('關卡選單', '關卡選單');
    await click('[data-act="pickedit"]');
    // 其他主題的題目頁：底色一樣
    for (const cat of ['知識題', '動漫題', '影視題', '音樂題', '系列關卡']) {
      await click(`[data-cat="${cat}"]`); await click('.lv-card[data-single]:not([disabled])', 1200);
      await press('ArrowRight', 1500);
      await check(`${cat}題目頁`, key === 'navy' ? `題目頁_${cat}` : '');
      await p.reload(); await p.waitForSelector('[data-act="backgame"]'); await click('[data-act="backgame"]', 1000);
    }
    // 手機主持人頁跟著同一個底色
    const h = await ctx.newPage(); watch(h, label + ' 主持人'); await h.setViewportSize({ width: 390, height: 844 });
    await h.goto(BASE + 'presenter.html'); await sleep(1500);
    ok(`${label} 手機主持人頁底色一樣`, (await h.evaluate(() => getComputedStyle(document.body).backgroundColor)) === `rgb(${rgb(bg1).join(', ')})`);
    const hb = await h.evaluate(scanPurple);
    ok(`${label} 手機主持人頁沒有紫色`, !hb.length, hb.length ? hb : undefined);
    await h.screenshot({ path: path.join(SHOT, `${label}_主持人.png`) });
    overview.push([label, path.join(SHOT, `${label}_選題組頁.png`), path.join(SHOT, `${label}_題目頁.png`)]);
    await ctx.close();
  }

  // 淺色模式不受底色影響
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, serviceWorkers: 'block' });
  const p = await ctx.newPage(); watch(p, '淺色');
  await p.goto(BASE + 'index.html'); await p.evaluate(() => window.QUIZ.setDisplay({ mode: 'light', backdrop: 'teal' })); await p.reload(); await p.waitForSelector('[data-act="start"]'); await sleep(1200);
  ok('淺色模式維持原本淺色背景', (await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--t-bg1').trim().toUpperCase())) === '#F4F2FB');
  await p.keyboard.press('o'); await sleep(500);
  ok('淺色模式：設定面板提示改回深色才看得到', /改回深色才看得到/.test(await p.locator('.bd-row').innerText()));
  await ctx.close();

  // 總覽圖：左到右 甲乙丙，上排選題組頁、下排題目頁
  const o = await (await browser.newContext({ viewport: { width: 1920, height: 760 } })).newPage();
  const src = (f) => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64');
  await o.setContent(`<body style="margin:0;background:#fff;font:700 28px sans-serif;display:grid;grid-template-columns:repeat(3,1fr);gap:8px;padding:8px">${overview.map(([l]) => `<div>${l.replace('_', ' ')}</div>`).join('')}${overview.map((v) => `<img style="width:100%" src="${src(v[1])}">`).join('')}${overview.map((v) => `<img style="width:100%" src="${src(v[2])}">`).join('')}</body>`);
  await sleep(500);
  await o.screenshot({ path: path.join(SHOT, '總覽.jpg'), type: 'jpeg', quality: 90, fullPage: true });

  ok('console 沒有錯誤', !errors.length, errors.length ? errors.slice(0, 8) : undefined);
  console.log(`\n${results.filter(Boolean).length}/${results.length} 通過；截圖在 ${SHOT}`);
  await browser.close();
  process.exit(results.every(Boolean) ? 0 : 1);
})();
