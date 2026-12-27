// 底色設定（2026-12-23 老大）：⚙ 設定選 甲深海藍（預設）／乙深夜炭黑／丙深青綠，整場活動同一個底色；畫面上不再有紫色；重新整理還記得；淺色模式用同色系淺色
// 前置：python3 -I -m http.server 8790 &
// 用法：NODE_PATH=/opt/node-tools/node_modules node tests/舞台師/底色設定.js   （BASE 換網址；截圖 SHOT，不寫進儲存庫）
const { chromium } = require('playwright');
require('./選關');   // 團存檔：開頁自動選測試存檔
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
const BD = { navy: ['甲_深海藍', '#061631', '#0B3C7A'], charcoal: ['乙_深夜炭黑', '#0E1116', '#252C36'], teal: ['丙_深青綠', '#04201F', '#0B4A47'], sand: ['丁_沙色', '#1A120B', '#3E2C1C'] };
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
  // 淺色系：漸層相鄰兩色中間取 9 點（桃紅接藍的中段會混出紫色，只看端點抓不到）。深色系的 K 歌之王漸層本來就有這個現象，另案回報，不在這裡擋
  if (document.documentElement.dataset.tone === 'light') {
    const colors = (g) => [...g.matchAll(/rgba?\(([^)]+)\)|color\(srgb ([^)]+)\)/g)].map((m) => { const v = (m[1] || m[2]).split(/[ ,/]+/).filter(Boolean).map(Number), k = m[1] ? 1 : 255; return [v[0] * k, v[1] * k, v[2] * k, v[3] === undefined ? 1 : v[3]]; });
    document.querySelectorAll('#stage *').forEach((e) => {
      if (!e.getClientRects().length) return;
      for (const ps of [null, '::before', '::after']) {
        const cs = getComputedStyle(e, ps); if ((ps && cs.content === 'none') || !cs.backgroundImage.includes('gradient')) continue;
        for (const g of cs.backgroundImage.split(/(?=(?:repeating-)?(?:linear|radial|conic)-gradient\()/)) {
          const c = colors(g);
          for (let i = 0; i + 1 < c.length; i++) for (let k = 1; k < 10; k++) {
            const t = k / 10, a = c[i][3] + (c[i + 1][3] - c[i][3]) * t; if (a < 0.05) continue;
            const v = [0, 1, 2].map((n) => Math.round((c[i][n] * c[i][3] * (1 - t) + c[i + 1][n] * c[i + 1][3] * t) / a));
            test(`rgba(${v.join(', ')}, ${a.toFixed(2)})`, `漸層中段 ${e.className || e.tagName}${ps || ''}`);
          }
        }
      }
    });
  }
  return [...bad].slice(0, 12);
};

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
  const overview = [];
  const lightShots = [];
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

    await p.goto(BASE + 'index.html'); await p.waitForSelector('[data-act="start"]'); await require('./選關').opened(p); await sleep(1500);
    if (key === 'navy') ok('沒選過是甲（深海藍）', await p.evaluate(() => window.QUIZ.getDisplay().backdrop) === 'navy');
    await press('o');
    ok(`${label} ⚙ 設定有四種底色`, (await p.$$eval('[data-backdrop]', (e) => e.map((x) => x.textContent).join())) === '深海藍,深夜炭黑,深青綠,沙色');
    await click(`[data-backdrop="${key}"]`, 900);
    ok(`${label} 點了馬上換、按鈕亮起`, (await p.getAttribute(`[data-backdrop="${key}"]`, 'aria-pressed')) === 'true' && (await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--t-bg1').trim())) === bg1);
    await check('設定面板', '設定面板');
    await click('[data-act="closeov"]');
    await p.reload(); await p.waitForSelector('[data-act="start"]'); await require('./選關').opened(p); await sleep(1500);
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
      await p.reload(); await p.waitForSelector('[data-act="backgame"]'); await require('./選關').opened(p); await click('[data-act="backgame"]', 1000);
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

  // 淺色模式跟著底色走、沒有紫色（老大 2026-12-23）
  // 實際畫面取色：半透明、光暈、濾鏡疊出來的紫只有截圖看得到。圖片與影片先藏起來；每 4px 取平均，上下左右都是紫（實心 12px 以上）才算，細框的反鋸齒邊不算
  const an = await (await browser.newContext()).newPage();
  const pixelPurple = async (pg) => {
    const hide = await pg.addStyleTag({ content: 'img,video,canvas,iframe{visibility:hidden!important}' });
    const buf = await pg.screenshot(); await hide.evaluate((e) => e.remove());
    return an.evaluate(async (u) => {
      const im = new Image(); im.src = u; await im.decode();
      const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
      const g = c.getContext('2d'); g.drawImage(im, 0, 0);
      const D = g.getImageData(0, 0, c.width, c.height).data, W = Math.floor(c.width / 4), H = Math.floor(c.height / 4), hit = new Uint8Array(W * H), col = [];
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const v = [0, 0, 0];
        for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const o = ((y * 4 + j) * c.width + x * 4 + i) * 4; for (let n = 0; n < 3; n++) v[n] += D[o + n] / 16; }
        const [r, gg, b] = v, mx = Math.max(r, gg, b), d = mx - Math.min(r, gg, b); if (d < 30) continue;
        let h = mx === r ? ((gg - b) / d) % 6 : mx === gg ? (b - r) / d + 2 : (r - gg) / d + 4; h = (h * 60 + 360) % 360;
        if (h >= 250 && h <= 300) { hit[y * W + x] = 1; col[y * W + x] = v.map(Math.round).join(); }
      }
      const out = [];
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const k = y * W + x; if (hit[k] && hit[k - 1] && hit[k + 1] && hit[k - W] && hit[k + W]) out.push(`${x * 4},${y * 4} rgb(${col[k]})`); }
      return out.length ? { 點數: out.length, 例: out.slice(0, 4) } : null;
    }, 'data:image/png;base64,' + buf.toString('base64'));
  };
  const hx = (h) => `rgb(${rgb(h).join(', ')})`;
  const pc = (h, a) => `color(srgb ${rgb(h).map((v) => +(v / 255).toPrecision(6)).join(' ')} / ${a})`;
  const LIGHT = { navy: ['淺藍', '#F2F7FF', '#DCEBFF', '#0A1A36', '#2F7BD0'], charcoal: ['淺灰白', '#F6F7F9', '#E6E9EE', '#14181F', '#4A6A8C'], teal: ['淺青綠', '#F0FAF8', '#D6F0EB', '#06302C', '#14908A'], sand: ['淺沙色', '#F5EEE2', '#E8DAC1', '#24180C', '#A87434'] };
  const T5 = '#5F7FA6', MUSIC = '#3FA34D', OPT5 = '#c2337f' /* 只剩各組手機頁用 */, INK = '#0A1424';
  for (const [key, [label, bg1, bg2, text, cold]] of Object.entries(LIGHT)) {
    const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, serviceWorkers: 'block' });
    const p = await ctx.newPage(); watch(p, label);
    const css = (sel, prop) => p.evaluate(([s, k]) => { const e = document.querySelector(s); return e ? getComputedStyle(e)[k] : '(找不到)'; }, [sel, prop]);
    const eq = async (name, sel, prop, want) => { const got = await css(sel, prop); ok(`${label} ${name}`, got.includes(want), got.includes(want) ? undefined : { 實際: got, 應為: want }); };
    const root = (v) => p.evaluate((k) => getComputedStyle(document.documentElement).getPropertyValue(k).trim().toUpperCase(), v);
    const press = async (k, w = 700) => { await p.keyboard.press(k); await sleep(w); };
    const click = async (s, w = 700) => { await p.click(s); await sleep(w); };
    const scr = () => p.evaluate(() => document.getElementById('stage').dataset.screen);
    const check = async (name) => {
      const bad = await p.evaluate(scanPurple);
      ok(`${label} ${name}沒有紫色`, !bad.length, bad.length ? bad : undefined);
      const px = await pixelPurple(p);
      ok(`${label} ${name}畫面取色沒有紫色`, !px, px || undefined);
      ok(`${label} ${name}背景是淺色`, (await root('--t-bg1')) === bg1 && (await root('--t-bg2')) === bg2 && (await root('--t-text')) === text, [await root('--t-bg1'), await root('--t-bg2'), await root('--t-text')]);
      await p.screenshot({ path: path.join(SHOT, `${label}_${name}.png`) });
    };
    await p.goto(BASE + 'index.html');
    await p.evaluate((k) => { window.QUIZ.setDisplay({ mode: 'light', backdrop: k }); window.QUIZ.save('settings', { global: { set: { optionCount: 6 } } }); }, key);
    await p.reload(); await p.waitForSelector('[data-act="start"]'); await require('./選關').opened(p); await sleep(1200);
    await eq('開始頁冷知識標籤外框', '.title-rounds button:first-child', 'borderTopColor', pc('#3DD6C6', 0.7));   // 開始頁色卡＝分類色（第一張知識題）
    await check('開始頁');
    ok(`${label} 大標題漸層沒有粉紅（粉紅接藍會變紫）`, (await root('--t-logo3')) === '#0E8F5A');
    await press('o');
    await check('設定面板');
    ok(`${label} 設定面板提示改了`, !/改回深色/.test(await p.locator('.bd-row').innerText()));
    ok(`${label} 底色按鈕色塊是淺色`, (await p.$$eval('[data-backdrop]', (e) => e.map((x) => x.style.getPropertyValue('--a')).join())) === Object.values(LIGHT).map((v) => v[1]).join());
    await click('[data-act="closeov"]');
    await click('[data-act="start"]'); await click('[data-count="6"]', 1000);
    await eq('第 5 組號碼方塊', '.team-card:nth-of-type(5) .team-no', 'backgroundColor', hx(T5));
    await eq('號碼字色', '.team-card:nth-of-type(5) .team-no', 'color', hx(INK));
    await check('分組頁');
    await click('[data-act="teamsdone"]', 3000);
    await eq('第 5 張題組卡外框', '.pc-group:nth-of-type(5)', 'borderTopColor', pc(T5, 0.7));
    await eq('音樂題卡外框', '.pc-cat:has([data-cat="音樂題"])', 'borderTopColor', pc(MUSIC, 0.7));
    await check('選題組頁');
    for (let i = 0; i < 5; i++) {
      await click(`[data-expand="${i}"]`);
      if (await p.$('.lv-card[data-from="coldChoice1"]')) break;
      await press('Escape');
    }
    await click('.lv-card[data-from="coldChoice1"]', 1200);
    await check('關卡標題頁');
    await press('ArrowRight', 2000); await press('ArrowRight', 2000);
    await check('題目頁');
    await press('Digit5');
    const revealed = () => p.evaluate(() => document.getElementById('stage').classList.contains('is-revealed'));
    for (let i = 0; i < 6 && !(await revealed()); i++) { await press('Shift+T', 200); await press('ArrowRight', 900); }
    ok(`${label} 走到公布答案`, await revealed());
    await check('公布');
    await press('s', 1000); await check('排名覆蓋層'); await press('s');
    await press('c', 900); await check('計分板'); await press('c');
    for (let i = 0; i < 80 && (await scr()) !== 'result'; i++) { if ((await scr()) === 'q') await p.keyboard.press('Shift+T'); await press('ArrowRight', 300); }
    ok(`${label} 打到結算`, (await scr()) === 'result', await scr());
    await sleep(2500); await check('結算');
    await press('v'); await check('投影調整'); await click('[data-act="closedock"]');
    await press('q', 900); await click('[data-act="pickedit"]', 900); await click('[data-act="ranking"]', 2000); await check('最終排名');
    // 手機頁：主持人、各組
    const h = await ctx.newPage(); watch(h, label + ' 主持人'); await h.setViewportSize({ width: 390, height: 844 });
    await h.goto(BASE + 'presenter.html'); await sleep(1500);
    const hb = await h.evaluate(scanPurple);
    ok(`${label} 手機主持人頁沒有紫色、第 5 組是藍灰`, !hb.length && (await h.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--team5').trim())) === T5, hb.length ? hb : undefined);
    await h.screenshot({ path: path.join(SHOT, `${label}_主持人.png`) });
    const tp = await ctx.newPage(); watch(tp, label + ' 各組'); await tp.setViewportSize({ width: 390, height: 844 });
    await tp.goto(BASE + 'team.html'); await sleep(1200);
    await tp.evaluate(() => { document.documentElement.dataset.tone = 'light'; });
    ok(`${label} 各組手機頁第 5 組、第 5 個選項顏色`, await tp.evaluate(([a, b]) => { const c = getComputedStyle(document.documentElement); return c.getPropertyValue('--team5').trim() === a && c.getPropertyValue('--opt5').trim() === b; }, [T5, OPT5]));
    const tb = await tp.evaluate(scanPurple);
    ok(`${label} 各組手機頁沒有紫色`, !tb.length, tb.length ? tb : undefined);
    await tp.screenshot({ path: path.join(SHOT, `${label}_各組.png`) });
    // 各主題的題目頁與公布頁（含 K 歌之王的波形長條、歌詞填空、空耳）
    const ids = await p.evaluate(() => {
      const seen = {}, out = [];
      for (const [k, list] of Object.entries(window.QUIZ.bank)) {
        if (k.startsWith('topic:')) continue;
        for (const q of list) { const key = [k, q.type, q.play, q.template || ''].join('|'); if (q.status !== 'off' && !seen[key]) { seen[key] = 1; out.push([q.id, k]); } }
      }
      return out;
    });
    const themes = new Set();
    for (const [id, th] of ids) {
      await p.goto(BASE + 'index.html?preview=' + id); await sleep(1300);
      const first = !themes.has(th); themes.add(th);
      for (const stage of ['題目', '播放', '公布']) {
        if (stage === '播放') await press('ArrowRight', 900);
        if (stage === '公布') { for (let i = 0; i < 6 && !(await revealed()); i++) { await press('Shift+T', 200); await press('ArrowRight', 500); } await sleep(1200); }
        const bad = await p.evaluate(scanPurple), px = await pixelPurple(p);
        if (bad.length || px) { ok(`${label} ${id} ${stage}頁沒有紫色`, false, { bad, px }); await p.screenshot({ path: path.join(SHOT, `紫_${label}_${id}_${stage}.png`) }); }
        else ok(`${label} ${id} ${stage}頁沒有紫色`, true);
        if (first && th === 'ksong' && stage !== '題目') await p.screenshot({ path: path.join(SHOT, `${label}_K歌_${stage}.png`) });
      }
    }
    // K 歌之王關卡（系列波形長條）：歌詞填空題最多的音樂關（照 rounds.json 現況挑）
    await p.goto(BASE + 'index.html'); await p.waitForSelector('[data-act="backgame"]'); await require('./選關').opened(p); await click('[data-act="backgame"]', 1500);
    await click('[data-cat="音樂題"]'); await click(`.lv-card[data-single="${require('./選關').most('歌詞填空')}"]`, 1500);
    await check('K歌_關卡標題頁');
    await press('ArrowRight', 1500); await press('ArrowRight', 1500);
    await check('K歌_關卡題目頁');
    // 進度條只有 8px 高，畫面取色（實心 12px 以上）抓不到：用計算後的顏色疊到底色 bg1／bg2 上檢查
    const bars = await p.evaluate(([b1, b2]) => {
      const nums = (s) => { const m = s.match(/[\d.]+/g).map(Number), k = s.startsWith('color(') ? 255 : 1; return [m[0] * k, m[1] * k, m[2] * k, m[3] === undefined ? 1 : m[3]]; };
      const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
      const els = [...document.querySelectorAll('.q-progress i')], bad = [];
      for (const e of els) {
        const [r, g, b, a] = nums(getComputedStyle(e).backgroundColor);
        for (const under of [b1, b2]) {
          const v = [r, g, b].map((x, i) => x * a + hex(under)[i] * (1 - a)), mx = Math.max(...v), d = mx - Math.min(...v); if (d < 15) continue;
          let h = mx === v[0] ? ((v[1] - v[2]) / d) % 6 : mx === v[1] ? (v[2] - v[0]) / d + 2 : (v[0] - v[1]) / d + 4; h = (h * 60 + 360) % 360;
          if (h >= 240 && h <= 320) bad.push(`${e.className || '未到'} rgb(${v.map(Math.round)}) 色相 ${Math.round(h)}`);
        }
      }
      return { n: els.length, bad: [...new Set(bad)] };
    }, [bg1, bg2]);
    ok(`${label} K 歌進度條疊在底色上沒有紫色`, bars.n > 1 && !bars.bad.length, bars);
    // 影片遮罩標籤（作品名、字幕）：各主題的淺色強調色疊在遮罩底上，對比都要 ≥ 3:1
    await p.goto(BASE + 'index.html?preview=anime-319'); await sleep(1500); await press('ArrowRight', 1500);
    const mask = await p.evaluate(() => {
      const nums = (s) => { const m = s.match(/[\d.]+/g).map(Number), k = s.startsWith('color(') ? 255 : 1; return [m[0] * k, m[1] * k, m[2] * k]; };
      const lum = (v) => { const [r, g, b] = v.map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
      const root = document.documentElement, keep = root.style.getPropertyValue('--t-accent'), out = [];
      const spans = [...document.querySelectorAll('.fig-mask.m-mask span')];
      for (const [name, t] of [['目前', null], ...Object.entries(window.QUIZ.themes)]) {
        if (t) root.style.setProperty('--t-accent', t.light.accent);
        for (const e of spans) {
          const c = getComputedStyle(e), bg = nums(getComputedStyle(e.parentElement).backgroundColor), op = +c.opacity, fg = nums(c.color).map((x, i) => x * op + bg[i] * (1 - op));
          const x = lum(fg), y = lum(bg); out.push([name, e.textContent, +((Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)).toFixed(2)]);
        }
      }
      root.style.setProperty('--t-accent', keep);
      return out;
    });
    ok(`${label} 影片遮罩標籤對比 ≥ 3:1`, mask.length > 0 && mask.every((m) => m[2] >= 3), { 最低: Math.min(...mask.map((m) => m[2])), 目前: mask.filter((m) => m[0] === '目前') });
    await p.screenshot({ path: path.join(SHOT, `${label}_遮罩題.png`) });
    lightShots.push([label, ['分組頁', '選題組頁', '題目頁', '結算'].map((n) => path.join(SHOT, `${label}_${n}.png`))]);
    await ctx.close();
  }

  // 淺色總覽圖：每種一排（分組頁、選題組頁、題目頁、結算）
  const lo = await (await browser.newContext({ viewport: { width: 1920, height: 400 } })).newPage();
  const uri = (f) => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64');
  await lo.setContent(`<body style="margin:0;background:#333;color:#fff;font:700 28px 'Noto Sans CJK TC',sans-serif;padding:10px">${lightShots.map(([l, fsx]) => `<div style="margin:12px 0 6px">${l}</div><div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px">${fsx.map((f) => `<img style="width:100%" src="${uri(f)}">`).join('')}</div>`).join('')}</body>`);
  await sleep(1000);
  await lo.screenshot({ path: path.join(SHOT, '淺色總覽.jpg'), type: 'jpeg', quality: 90, fullPage: true });

  // 選擇題選項（老大 2026-12-23：不要各選項各一色，跟底色同一個風格）：四格同一組顏色（⚙ 存過 6 也只出 4 個，老大 2026-12-26）、字母標籤對比 ≥ 4.5、公布時正解轉綠；另查高對比與自訂顏色
  for (const d of [...['dark', 'light'].flatMap((mode) => Object.keys(BD).map((backdrop) => ({ mode, backdrop }))), { mode: 'contrast' }, { mode: 'custom', custom: '#4A1620' }, { mode: 'custom', custom: '#F5EFE0' }]) {
    const tag = `選項 ${d.mode} ${d.backdrop || d.custom || ''}`;
    const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, serviceWorkers: 'block' });
    const p = await ctx.newPage(); watch(p, tag);
    await p.goto(BASE + 'index.html');
    await p.evaluate((v) => { window.QUIZ.setDisplay(v); window.QUIZ.save('settings', { global: { set: { optionCount: 6 } } }); }, d);
    await p.goto(BASE + 'index.html?preview=cold-012'); await sleep(1500); await p.keyboard.press('ArrowRight'); await sleep(1800);
    const look = () => p.evaluate(() => {
      const rgba = (s) => { const m = s.match(/[\d.]+/g).map(Number), k = s.startsWith('color(') ? 255 : 1; return [m[0] * k, m[1] * k, m[2] * k]; };
      const lum = (s) => { const [r, g, b] = rgba(s).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
      const cr = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
      return [...document.querySelectorAll('.q-body.type-choice .opts .opt')].map((o) => {
        const s = getComputedStyle(o), k = getComputedStyle(o.querySelector('.opt-key'));
        return { right: o.classList.contains('right'), style: [s.backgroundColor, s.borderTopColor, k.backgroundColor, k.color].join('|'), bg: s.backgroundColor, key: cr(k.color, k.backgroundColor), text: cr(s.color, s.backgroundColor), border: s.borderTopColor };
      });
    });
    let o = await look();
    ok(`${tag}：${o.length} 格同一組顏色`, o.length === 4 && new Set(o.map((x) => x.style)).size === 1, o.map((x) => x.style).slice(0, 2));
    ok(`${tag}：字母標籤與選項字對比 ≥ 4.5`, o.every((x) => x.key >= 4.5 && x.text >= 4.5), o.map((x) => [+x.key.toFixed(1), +x.text.toFixed(1)])[0]);
    if (d.mode === 'light' || d.mode === 'dark') { const bad = await p.evaluate(scanPurple); ok(`${tag}：題目頁沒有紫色`, !bad.length, bad.length ? bad : undefined); }
    for (let i = 0; i < 6 && !(await p.evaluate(() => document.getElementById('stage').classList.contains('is-revealed'))); i++) { await p.keyboard.press('Shift+T'); await p.keyboard.press('ArrowRight'); await sleep(900); }
    await sleep(4000); o = await look();
    const r = o.find((x) => x.right), rest = o.filter((x) => !x.right);
    ok(`${tag}：公布時正解和其他格不同、字仍看得清楚`, !!r && rest.every((x) => x.bg !== r.bg && x.border !== r.border) && r.text >= 4.5 && r.key >= 4.5, r && { bg: r.bg, key: +r.key.toFixed(1), text: +r.text.toFixed(1) });
    if (d.mode === 'light') { const px = await pixelPurple(p); ok(`${tag}：公布頁畫面取色沒有紫色`, !px, px || undefined); }
    await ctx.close();
  }

  // 總覽圖：左到右 甲乙丙丁，上排選題組頁、下排題目頁
  const o = await (await browser.newContext({ viewport: { width: 1920, height: 760 } })).newPage();
  const src = (f) => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64');
  await o.setContent(`<body style="margin:0;background:#fff;font:700 28px sans-serif;display:grid;grid-template-columns:repeat(4,1fr);gap:8px;padding:8px">${overview.map(([l]) => `<div>${l.replace('_', ' ')}</div>`).join('')}${overview.map((v) => `<img style="width:100%" src="${src(v[1])}">`).join('')}${overview.map((v) => `<img style="width:100%" src="${src(v[2])}">`).join('')}</body>`);
  await sleep(500);
  await o.screenshot({ path: path.join(SHOT, '總覽.jpg'), type: 'jpeg', quality: 90, fullPage: true });

  ok('console 沒有錯誤', !errors.length, errors.length ? errors.slice(0, 8) : undefined);
  console.log(`\n${results.filter(Boolean).length}/${results.length} 通過；截圖在 ${SHOT}`);
  await browser.close();
  process.exit(results.every(Boolean) ? 0 : 1);
})();
