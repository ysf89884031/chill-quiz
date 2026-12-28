// 各組手機（team.html）的「搶」按鈕位置：逐一切換每個會出現「搶」的狀態，量中心座標與寬高，三種手機尺寸都要一致（≤1px）。
// 不需要連線程式、不占任何埠：網頁檔案與 WebSocket 都由 Playwright 攔截，用假的投影狀態驅動 team 頁。
// 用法：NODE_PATH=/opt/node-tools/node_modules node tests/舞台師/手機搶答_搶鈕位置.js
// 截圖（deviceScaleFactor 1）存 SHOT：390×844 每個狀態一張＋總覽.jpg
const { chromium } = require('playwright');
require('./選關');   // 團存檔：開頁自動選測試存檔
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const SHOT = process.env.SHOT || '/tmp/claude-0/s/515022688786/scratchpad/qbtn';
fs.mkdirSync(SHOT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const SIZES = [[390, 844], [375, 667], [430, 932]];
const teams = ['超級無敵紅色小隊', '超級無敵橘色小隊', '超級無敵綠色小隊', '超級無敵藍色小隊'].map((name, i) => ({ name, color: ['#ff5a6e', '#ffa53c', '#3fd28a', '#4aa3ff'][i] }));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
// [名稱, kind, phase, 其他欄位, 是否已按（按下時間相對倒數結束，秒）]　本機是第 1 組（team 0）
const STATES = [
  ['搶答_倒數中可按', 'rush', 'cd', { left: 2500 }],
  ['搶答_開放可按', 'rush', 'wait', {}],
  ['搶答_名次中還沒按', 'rush', 'rank', { order: [1] }],
  ['搶答_別組回答中還沒按', 'rush', 'ans', { order: [1] }],
  ['搶答_已送出_倒數中太早按', 'rush', 'cd', { left: 2500 }, -0.8],
  ['搶答_已送出等各組', 'rush', 'wait', {}, 0.35],
  ['搶答_名次_太早按', 'rush', 'rank', { order: [1, 0], list: [{ team: 0, d: -0.08 }] }, -0.08],
  ['搶答_名次_第1名', 'rush', 'rank', { order: [0, 1], list: [{ team: 0, d: 0.12 }] }, 0.12],
  ['搶答_名次_第3名', 'rush', 'rank', { order: [1, 2, 0], list: [{ team: 0, d: 12.34 }] }, 12.34],
  ['搶答_輪到你們', 'rush', 'ans', { order: [0, 1] }, 0.12],
  ['搶答_排隊等前面', 'rush', 'ans', { order: [1, 2, 0] }, 0.5],
  ['搶答_這次答錯', 'rush', 'ans', { order: [0, 1], cur: 1, wrong: [0] }, 0.12],
  ['搶答_等主持人公布', 'rush', 'ans', { order: [0, 1], cur: 1 }, 0.12],
  ['開放_準備', 'open', 'arm', {}],
  ['開放_開放搶', 'open', 'open', {}],
  ['開放_新一輪不扣分', 'open', 'open', { noPen: true }],
  ['開放_暫停判定中', 'open', 'hold', {}],
  ['開放_別組回答中可排隊', 'open', 'ans', { order: [1] }],
  ['開放_已按下等一下', 'open', 'hold', { order: [0] }, 0],
  ['開放_輪到你們', 'open', 'ans', { order: [0] }, 0],
  ['開放_排隊中', 'open', 'ans', { order: [1, 2, 0] }, 0],
  ['開放_鎖住答錯', 'open', 'open', { wrong: [0] }],
  ['開放_鎖住扣分', 'open', 'open', { wrong: [0], pen: [0] }],
  ['開放_鎖住別組回答中', 'open', 'ans', { order: [0, 1], cur: 1, wrong: [0], pen: [0] }],
  ['開放_等主持人決定', 'open', 'stuck', {}],
];
let fails = 0;
const errors = [];

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const shots = [];
  for (const [w, h] of SIZES) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, serviceWorkers: 'block', isMobile: true, hasTouch: true });
    await ctx.route('http://team.test/**', (r) => {
      const f = path.join(ROOT, decodeURIComponent(new URL(r.request().url()).pathname));
      if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
      r.fulfill({ contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
    });
    let sock = null;
    await ctx.routeWebSocket(/\/ws\?/, (ws) => {
      sock = ws;
      ws.onMessage((raw) => { const m = JSON.parse(raw); if (m.type === 'sync') ws.send(JSON.stringify({ from: 'buzz', type: 'syncr', cid: m.cid, t0: m.t0, t1: m.t0 })); });
    });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto('http://team.test/team.html?team=0');
    await p.waitForFunction(() => window.__team.offset !== null);
    await p.evaluate(() => document.fonts.ready);
    const got = [];
    for (let i = 0; i < STATES.length; i++) {
      const [name, kind, phase, x, pressed] = STATES[i];
      const now = await p.evaluate(() => performance.now() + window.__team.offset);
      const endAt = now + (x.left != null ? x.left : -20000);
      const state = Object.assign({ from: 'buzz', type: 'state', n: 4, teams, bid: 'b' + i, kind, phase, endAt, pickEnd: 0, order: [], cur: 0, list: [], wrong: [], pen: [], noPen: false, win: null }, x);
      // 已按的狀態：先給「可按」的同一題，按下後再切到目標狀態
      if (pressed != null) {
        sock.send(JSON.stringify(Object.assign({}, state, { phase: kind === 'open' ? 'open' : 'cd', order: [], wrong: [] })));
        await p.waitForFunction((b) => window.__team.state && window.__team.state.bid === b, state.bid);
        await p.evaluate((a) => window.__team.pressAt(a), endAt + pressed * 1000);
      }
      sock.send(JSON.stringify(state));
      await p.waitForFunction(([b, ph]) => window.__team.state && window.__team.state.bid === b && window.__team.state.phase === ph, [state.bid, phase]);
      await sleep(150);
      const r = await p.evaluate(() => {
        const all = document.querySelectorAll('.btnR'), b = all[0];
        if (!b) return null;
        const k = b.getBoundingClientRect(), t = document.querySelector('.qbt'), hint = document.getElementById('hint').getBoundingClientRect();
        const last = t.lastElementChild;
        return { count: all.length, cx: k.x + k.width / 2, cy: k.y + k.height / 2, w: k.width, h: k.height, off: b.disabled,
          text: t.innerText.replace(/\s+/g, ' ').trim(), cut: !!last && (last.getBoundingClientRect().bottom > Math.min(t.getBoundingClientRect().bottom, hint.top) + 1 || [...t.children].some((e) => e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1)),
          hintH: Math.round(hint.height) };
      });
      if (!r || r.count !== 1) { fails++; console.log(`FAIL ${w}×${h} ${name}：沒有「搶」按鈕`); continue; }
      got.push(Object.assign({ name }, r));
      if (w === 390) { const file = path.join(SHOT, `${String(i + 1).padStart(2, '0')}_${name}.png`); await p.screenshot({ path: file }); shots.push({ name, file }); }
    }
    const spread = (k) => Math.max(...got.map((g) => g[k])) - Math.min(...got.map((g) => g[k]));
    console.log(`\n== ${w}×${h}`);
    got.forEach((g) => console.log(`${g.name}｜中心 (${g.cx.toFixed(1)}, ${g.cy.toFixed(1)})｜${g.w.toFixed(1)}×${g.h.toFixed(1)}｜${g.off ? '灰' : '可按'}｜底部提示高 ${g.hintH}｜${g.cut ? '文字被截' : '文字完整'}`));
    const bad = ['cx', 'cy', 'w', 'h'].filter((k) => spread(k) > 1), cut = got.filter((g) => g.cut);
    if (bad.length || cut.length || got.length !== STATES.length) fails++;
    console.log(`${bad.length || cut.length ? 'FAIL' : 'PASS'} ${w}×${h}：${got.length} 個狀態，最大誤差 中心x ${spread('cx')} 中心y ${spread('cy')} 寬 ${spread('w')} 高 ${spread('h')}；文字被截 ${cut.length}`);
    await ctx.close();
  }
  // 總覽：390×844 全部狀態並排（一列 9 張），畫一條按鈕中心線方便比對高度
  const sheet = await browser.newPage({ viewport: { width: 9 * 268 + 8, height: 600 }, deviceScaleFactor: 1 });
  await sheet.setContent(`<body style="margin:0;background:#fff;font:14px sans-serif;display:grid;grid-template-columns:repeat(9,260px);gap:8px;padding:4px">${shots.map((s) => `<figure style="margin:0"><figcaption style="height:20px;overflow:hidden;white-space:nowrap">${s.name}</figcaption><img style="width:260px;display:block" src="data:image/png;base64,${fs.readFileSync(s.file).toString('base64')}"></figure>`).join('')}</body>`);
  await sheet.screenshot({ path: path.join(SHOT, '總覽.jpg'), fullPage: true, type: 'jpeg', quality: 85 });
  await browser.close();
  console.log(errors.length ? 'ERRORS\n' + errors.join('\n') : 'no errors');
  console.log(`失敗 ${fails}，截圖 ${SHOT}`);
  process.exit(fails || errors.length ? 1 : 0);
})().catch((e) => { console.error('CRASH', e); process.exit(1); });
