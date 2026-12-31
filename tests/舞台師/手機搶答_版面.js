// F-12 手機搶答版面量測：6 組（N=4 可改 4 組；組名 8 個字），每種題型、每個搶答狀態，計分板「不顯示／顯示」各量一次，
// 量搶答元素（橫條、回答中、已作答列、說明字、右側名次、組名標籤、倒數圈、名次列）跟計分板、進度條、題目文字、圖片／影片框、選項有沒有重疊。
// 另外量「回答中／作答中」時題目區位置大小跟開放前完全相同。
// 回答中名次（左側直排：色卡＋放大的回答卡，老大 2026-12-22）：每題位置、寬高相同（誤差 0，含計分板開關、直式照片）；
// 不蓋題號標籤、倒數圈、計分板、進度條、手機控制標籤、提示鈕；蓋到題目內容只列出題型與面積。
// 前置：python3 -I server/chill_server.py --no-browser --ip 192.168.1.50 &
// 用法：NODE_PATH=/opt/node-tools/node_modules node tests/舞台師/手機搶答_版面.js   （截圖：SHOT，只存計分板顯示時的）
// 題目只在測試瀏覽器裡改（直式照片、選擇題加圖、打開停用的是非題），不改 bank/。
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.env.BASE || 'http://localhost:8800/';
const SHOT = process.env.SHOT || '/tmp/claude-0/s/515022688786/scratchpad/f12v2/版面';
const ROOT = path.join(__dirname, '..', '..');
// 借用一個文字問答關卡來放測試題（照 rounds.json 現在的內容挑，不寫死關卡 key）
const sel = require('./選關').pick('文字問答'), HOST_KEY = sel.keys[0];
fs.mkdirSync(SHOT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const N = +process.env.N || 6, names = ['超級無敵紅色小隊', '超級無敵橘色小隊', '超級無敵綠色小隊', '超級無敵藍色小隊', '超級無敵紫色小隊', '超級無敵青色小隊'].slice(0, N);
// [題號, 名稱, 類型]
const QS = [['cold-005', '選擇文字', 'choice'], ['cold-008', '選擇橫圖', 'choice'], ['cold-009', '選擇直式照片', 'choice'], ['anime-173', '選擇圖片選項', 'choice'], ['cold-034', '是非', 'choice'],
  ['cold-048', '文字問答D', 'rush'], ['ksong-494', '聽歌填空J', 'rush'], ['pic-068-quote', '長台詞填空F', 'rush'], ['pic-018-quote', '圖片台詞F', 'rush'],
  ['anime-313', '聽音G', 'open'], ['pic-060-person1', '看圖E', 'open'], ['pic-059-person1', '看圖直式', 'open'], ['brand-002-brand', '品牌E', 'open'], ['anime-319', '影片H', 'open']];
let PIMG = '';   // 看圖直式那題的素材圖（換成直式 SVG）
const svg = (w, h) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="#357"/><circle cx="${w / 2}" cy="${h / 2}" r="${Math.min(w, h) / 3}" fill="#fc9"/></svg>`;
const rows = [], errors = [], covers = [], sideBox = {};
let checks = 0, fails = 0;

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
  const got0 = await require('./選關').resolve(browser, BASE, QS.map(([id, label]) => [id, { 長台詞填空F: '台詞', 圖片台詞F: '圖片台詞', 看圖E: '看圖', 看圖直式: '看圖' }[label]]));
  got0.forEach((x, i) => { if (QS[i][1] === '看圖直式') PIMG = x.image; QS[i][0] = x.id; }); console.log('測試題', QS.map((x) => x[0]).join(' '));
  const mk = async (w, h, tag) => {
    const c = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, serviceWorkers: 'block' });
    await c.route('**/bank/rounds.json*', (r) => { const d = JSON.parse(fs.readFileSync(path.join(ROOT, 'bank/rounds.json'), 'utf8')); d.rounds.find((x) => x.key === HOST_KEY).ids = QS.map((x) => x[0]); r.fulfill({ contentType: 'application/json', body: JSON.stringify(d) }); });
    await c.route('**/bank/cold.js*', (r) => {
      let s = fs.readFileSync(path.join(ROOT, 'bank/cold.js'), 'utf8').replace(/("id": "cold-034".*?)"status": "off"/, '$1"status": "on"');
      for (const [id, img] of [['cold-008', 't/wide.svg'], ['cold-009', 't/tall.svg']]) s = s.replace(new RegExp(`("id": "${id}".*?"question": )("(?:[^"\\\\]|\\\\.)*")`), `$1{"text": $2, "image": "${img}"}`);
      r.fulfill({ contentType: 'text/javascript', body: s });
    });
    await c.route('**/t/*.svg', (r) => r.fulfill({ contentType: 'image/svg+xml', body: /tall/.test(r.request().url()) ? svg(900, 1200) : svg(1600, 900) }));
    await c.route((u) => decodeURIComponent(u.pathname).endsWith(PIMG), (r) => r.fulfill({ contentType: 'image/svg+xml', body: svg(900, 1200) }));
    const p = await c.newPage();
    p.on('pageerror', (e) => errors.push(`[${tag}] pageerror ${e.message}`));
    return p;
  };
  const proj = await mk(1920, 1080, '投影'), host = await mk(390, 844, '主持人'), phones = [];
  const scr = () => proj.evaluate(() => document.getElementById('stage').dataset.screen);
  const st = () => phones[0].evaluate(() => window.__team.state);
  const until = async (fn, ms = 6000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await sleep(40); } return false; };
  const waitPhase = async (ph, ms) => { const r = await until(async () => (await st()).phase === ph, ms || 6000); if (!r) { fails++; console.log('FAIL 等不到狀態 ' + ph + '，目前 ' + (await st()).phase); } return r; };
  const now = () => phones[0].evaluate(() => performance.now() + window.__team.offset);
  const revealed = () => proj.evaluate(() => document.getElementById('stage').classList.contains('is-revealed'));
  const where = () => host.evaluate(() => document.querySelector('#where').textContent);

  const measure = () => proj.evaluate(() => {
    const stage = document.getElementById('stage'), sr = stage.getBoundingClientRect(), k = sr.width / 1920;
    const R = (r, pad = 0) => ({ l: (r.left - sr.left) / k - pad, t: (r.top - sr.top) / k - pad, r: (r.right - sr.left) / k + pad, b: (r.bottom - sr.top) / k + pad });
    const vis = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    const texts = (root) => { const out = []; if (!root) return out; const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { if (!n.textContent.trim() || !vis(n.parentElement)) continue; const rg = document.createRange(); rg.selectNodeContents(n); [...rg.getClientRects()].forEach((r) => r.width > 1 && out.push({ name: '文字「' + n.textContent.trim().slice(0, 8) + '」', e: n.parentElement, r: R(r) })); } return out; };
    const buzz = [];
    const bz = document.getElementById('buzz');
    const add = (sel, group, pad) => bz.querySelectorAll(sel).forEach((e) => vis(e) && buzz.push({ group, e, r: R(e.getBoundingClientRect(), pad) }));
    add('.bz-race', '.bz-race', 0); add('.bz-cdn', '倒數大數字', 0); add('.bz-status > span', '.bz-status', 0); add('.bz-side > div', '左側名次', 0); add('.bz-picks > span', '組名標籤', 0); add('.bz-row', '名次列', 0);
    bz.querySelectorAll('.bz-lab, .bz-title, .bz-zero span').forEach((e) => texts(e).forEach((x) => buzz.push({ group: e.className ? '.' + e.className : '倒數結束線', e, r: x.r })));
    const timer = document.getElementById('timer');
    if (timer && !timer.hidden && vis(timer)) buzz.push({ group: '倒數圈', e: timer, r: R(timer.getBoundingClientRect()) });
    if (document.querySelector('.bz-ansbar, .bz-ring')) buzz.push({ group: '舊元素還在', e: bz, r: R(sr) });
    const obs = [];
    const sb = document.getElementById('scorebar'); if (!sb.hidden) obs.push({ name: '計分板', r: R(sb.getBoundingClientRect()) });
    const prog = document.querySelector('.q-progress'); if (prog && !stage.classList.contains('bz-blur')) obs.push({ name: '進度條', r: R(prog.getBoundingClientRect()) });
    const side = bz.querySelector('.bz-side');
    if (side) document.querySelectorAll('.ctl-mode, #tip-btn').forEach((e) => vis(e) && e.getBoundingClientRect().width > 4 && obs.push({ name: e.id === 'tip-btn' ? '提示鈕' : '手機控制標籤', r: R(e.getBoundingClientRect()), hard: true }));
    if (!stage.classList.contains('bz-blur')) {
      const q = document.getElementById('qbody'), head = document.querySelector('.q-head');
      texts(q).concat(texts(head).map((x) => Object.assign(x, { head: true }))).filter((x) => !x.e.closest('.timer')).forEach((x) => obs.push(x));
      q.querySelectorAll('.opt, .tf-disc, .e-frame, .h-frame, .g-disc, .g-eq, .flip, .j-lyrics, .pt-fig, .fig, .br-prod img, figure, img').forEach((e) => vis(e) && e.getBoundingClientRect().width > 4 && obs.push({ name: '框 ' + (String(e.className).split(' ')[0] || e.tagName), e, r: R(e.getBoundingClientRect()) }));
    }
    const hit = (a, b) => a.l < b.r - 1 && b.l < a.r - 1 && a.t < b.b - 1 && b.t < a.b - 1;
    const out = new Set(), cover = new Set();
    const isContent = (o) => !!o.e && !o.head;   // 題目文字、圖片框、字卡
    buzz.forEach((x) => {
      obs.forEach((o) => {
        if (!hit(x.r, o.r) || x.group === '倒數大數字') return;
        if (o.hard && !x.group.startsWith('左側名次')) return;
        if (o.head && x.group.startsWith('左側名次')) { out.add(`${x.group} × 題目列${o.name}`); return; }
        if (x.group.startsWith('左側名次') && isContent(o)) { cover.add(o.name); return; }
        if (x.group === '組名標籤') {   // 組名標籤本來就跨在自己那個選項的上緣：只算蓋到字、別的選項
          const opts = [...document.querySelectorAll('#qbody .opt, #qbody .tf-disc')], own = opts[+x.e.parentElement.dataset.opt];
          if (own && o.e && (o.e === own || (own.contains(o.e) && /^框/.test(o.name)))) return;
        }
        out.add(`${x.group} × ${o.name}`);
      });
      buzz.forEach((y) => { if (y !== x && y.group !== x.group && x.group !== '倒數大數字' && y.group !== '倒數大數字' && !(x.group + y.group).includes('左側名次底') && hit(x.r, y.r) && x.group < y.group) out.add(`${x.group} × ${y.group}`); });
      if (x.group !== '倒數大數字' && (x.r.l < -1 || x.r.r > 1921 || x.r.t < -1 || x.r.b > 1081)) out.add(`${x.group} 超出畫面`);
    });
    let box = null, area = 0;
    if (side) {
      const a = R(side.getBoundingClientRect());
      box = [a.l, a.t, a.r - a.l, a.b - a.t].map((v) => Math.round(v * 10) / 10).join();
      [...side.children].forEach((c) => { const r = R(c.getBoundingClientRect()); for (let y = r.t + 2; y < r.b; y += 4) for (let x = r.l + 2; x < r.r; x += 4) if (obs.some((o) => isContent(o) && x > o.r.l && x < o.r.r && y > o.r.t && y < o.r.b)) area += 16; });
      area = '約 ' + area + ' px²';
    }
    return { groups: [...new Set(buzz.map((x) => x.group))], out: [...out], box, area, cover: [...cover] };
  });
  // 題目區幾何：版面位置大小（不含進場動畫的位移），加上整塊題目區、題目列的縮放與邊距
  const geo = () => proj.evaluate(() => {
    const body = document.getElementById('qbody'), head = document.querySelector('.q-head'), cs = getComputedStyle(body);
    const box = (e) => { let x = 0, y = 0; for (let p = e; p; p = p.offsetParent) { x += p.offsetLeft; y += p.offsetTop; } return [x, y, e.offsetWidth, e.offsetHeight].join(); };
    const out = { body: box(body), head: box(head), 縮放: cs.transform, 邊距: cs.marginRight + ' ' + cs.marginBottom };
    body.querySelectorAll('.q-text, .opts, .e-frame, .h-frame, .f-frame, .f-card, .g-disc, .flip, .j-lyrics, .pt-fig, .br-logo, .br-q h2').forEach((e, i) => { if (e.offsetParent) out[String(e.className || e.tagName).split(' ')[0] + i] = box(e); });
    return out;
  });
  async function same(label, before) {
    const after = await geo(); checks++;
    const diff = Object.keys(Object.assign({}, before, after)).filter((key) => before[key] !== after[key]).map((key) => `${key}: ${before[key]} → ${after[key]}`);
    if (diff.length) { fails++; console.log(`FAIL ${label}｜題目區動了`, diff.join('；')); } else console.log(`${label}｜題目區位置大小與開放前相同（${Object.keys(after).length} 項）`);
  }
  async function audit(label) {
    const res = {};
    for (const sb of ['不顯示', '顯示']) {
      if (sb === '顯示') await proj.keyboard.press('c');
      await sleep(sb === '顯示' ? 420 : 150);
      const g = await measure(); res[sb] = g; checks++;
      if (sb === '不顯示' && label.includes('回答中')) await proj.screenshot({ path: path.join(SHOT, `版面_${label}_無計分板.png`) });
      if (label.includes('回答中')) {
        checks++;
        if (!g.box) { fails++; console.log(`FAIL ${label}｜計分板${sb}：沒有左側名次`); }
        else {
          sideBox.位置 = sideBox.位置 || g.box;
          if (g.box !== sideBox.位置) { fails++; console.log(`FAIL ${label}｜計分板${sb}：名次位置不同 ${g.box} ≠ ${sideBox.位置}`); }
          if (g.cover.length) covers.push(`${label}｜計分板${sb}｜蓋到 ${g.area}｜${g.cover.join('、')}`);
        }
      }
      if (!label.includes('回答中') && g.cover.length) covers.push(`${label}｜計分板${sb}｜${g.cover.join('、')}`);
      if (g.out.length || (!g.groups.length && !/_開放$/.test(label))) { fails++; console.log(`FAIL ${label}｜計分板${sb}`, JSON.stringify(g)); }
      if (sb === '顯示') { await proj.screenshot({ path: path.join(SHOT, `版面_${label}.png`) }); await proj.keyboard.press('c'); await sleep(120); }
    }
    rows.push(`${label}｜${res['顯示'].groups.join('、')}｜${res['不顯示'].out.length}｜${res['顯示'].out.length}`);
    console.log(rows[rows.length - 1]);
  }

  await proj.goto(BASE + 'index.html'); await proj.waitForSelector('[data-act="start"]'); await sleep(500);
  await host.goto(BASE + 'presenter.html'); await sleep(800);
  await host.click('[data-cmd="next"]'); await until(async () => (await scr()) === 'teams'); await sleep(500);
  await host.click(`[data-tcount="${N}"]`); await sleep(500);
  for (let i = 0; i < N; i++) { const p = await mk(390, 844, '組' + (i + 1)); await p.goto(BASE + 'team.html'); phones.push(p); await p.waitForSelector(`[data-t="${i}"]`); await p.click(`[data-t="${i}"]`); }
  await until(() => phones[N - 1].evaluate(() => window.__team.offset !== null), 4000); await sleep(1500);
  for (let i = 0; i < N; i++) await host.fill(`.tn-in[data-ti="${i}"]`, names[i]);
  await host.evaluate(() => document.activeElement && document.activeElement.blur()); await sleep(700);
  await host.click('[data-cmd="next"]'); await until(async () => (await scr()) === 'pick'); await sleep(500);   // 分組頁「進入遊戲」→ 選題組
  await host.click(`[data-group="${sel.group}"]`);
  for (let i = 0; i < 10 && (await scr()) !== 'intro'; i++) { await sleep(700); }   // 預載頁會自動前進，不用按
  await proj.keyboard.press('q'); await sleep(600);
  await host.click(`[data-play="round:${HOST_KEY}"]`); await until(async () => (await scr()) === 'intro');
  await host.keyboard.press('PageDown'); await until(async () => (await scr()) === 'q'); await sleep(600);

  for (let n = 1; n <= QS.length; n++) {
    const [id, label, type] = QS[n - 1];
    for (let i = 0; i < 6 && !(new RegExp(`第 ${n} 題`).test(await where()) && (await scr()) === 'q'); i++) { await sleep(900); await host.keyboard.press('PageDown'); await sleep(600); }
    if (!new RegExp(`第 ${n} 題`).test(await where())) { fails++; console.log('FAIL 到不了第 ' + n + ' 題 ' + id + ' ' + (await where())); break; }
    await sleep(500);
    if (type === 'open') {
      if ((await st()).phase === 'idle' && (await host.$('[data-cmd="next"]'))) await host.click('[data-cmd="next"]');
      await waitPhase('open', 6000); await sleep(600);
      const base = await geo();
      await audit(`${label}_開放`);
      for (let i = 0; i < N; i++) await phones[i].evaluate((a) => window.__team.pressAt(a), await now());
      await waitPhase('ans'); await sleep(900);
      await same(`${label}_回答中`, base);
      await audit(`${label}_回答中${N}組`);
      for (let i = 0; i < N; i++) { await host.click('[data-cmd="buzzJudge"][data-arg="no"]'); await sleep(250); }
      await waitPhase('stuck'); await sleep(600);
      await audit(`${label}_全部鎖住`);
      await host.click('[data-cmd="buzzGiveUp"]'); await sleep(900);
    } else {
      if (!(await host.$('[data-cmd="buzzStart"]')) && !(await require('./選關').answering(host))) { await host.click('[data-cmd="next"]'); await sleep(600); }
      await sleep(900); const base = await geo();
      await require('./選關').startAns(host); await waitPhase(type === 'choice' ? 'pick' : 'cd', 3000); await sleep(200);
      const endAt = (await st()).endAt;
      if (type !== 'choice') await audit(`${label}_倒數`);   // 選擇題沒有 3、2、1
      await until(async () => (await now()) > endAt + 150, 5000);
      if (type === 'choice') {
        const nOpt = id === 'cold-034' ? 2 : 4;
        const pick1 = (i) => phones[i].evaluate(([v]) => window.__team.pickAt(v, performance.now() + window.__team.offset), [i < 3 ? 0 : (i - 2) % nOpt]);
        for (let i = 0; i < N - 1; i++) await pick1(i);   // 最後一組晚點選：全部選完就會提早公布
        await sleep(200);
        await same(`${label}_作答中`, base);
        await audit(`${label}_作答中`);
        await pick1(N - 1);
        await until(revealed, 11000); await sleep(1800);
        if (await proj.evaluate(() => !!document.querySelector('#qbody > .rv.on'))) await sleep(8000);
        await audit(`${label}_公布組名`);
      } else {
        await audit(`${label}_等各組按`);
        for (let i = 0; i < N; i++) await phones[i].evaluate((a) => window.__team.pressAt(a), endAt + 200 + i * 60);
        await waitPhase('rank'); await sleep(1100);
        await audit(`${label}_名次`);
        await waitPhase('ans'); await sleep(900);
        await same(`${label}_回答中`, base);
        await audit(`${label}_回答中${N}組`);
        await host.click('[data-cmd="buzzJudge"][data-arg="ok"]'); await sleep(900);
      }
    }
  }
  await browser.close();
  console.log('\n狀態｜畫面上的搶答元素｜重疊數（計分板不顯示）｜重疊數（顯示）\n' + rows.join('\n'));
  console.log('\n名次固定位置（左,上,寬,高） ' + JSON.stringify(sideBox));
  console.log('名次蓋到題目內容：\n' + (covers.join('\n') || '無'));
  console.log(errors.length ? 'ERRORS\n' + errors.join('\n') : 'no errors');
  console.log(`量了 ${checks} 次，失敗 ${fails}`);
  process.exit(fails || errors.length ? 1 : 0);
})().catch((e) => { console.error('CRASH', e); process.exit(1); });
