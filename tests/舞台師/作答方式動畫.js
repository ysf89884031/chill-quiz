// 作答方式動畫（老大 2026-12-26 定案）：投影（1920×1080）＋主持人手機（390×844）＋4 支組手機，透過連線程式真的互傳。
// 假題目與假關卡只放在測試瀏覽器裡（攔截 bank/cold.js、bank/rounds.json），不改題庫檔。
// 前置：python3 -I server/chill_server.py --no-browser --ip 127.0.0.1 &
// 用法：NODE_PATH=/opt/node-tools/node_modules BASE=http://127.0.0.1:8800/ node tests/舞台師/作答方式動畫.js
//   SHOT=資料夾 存截圖（檔名前有編號）；VIDEO=資料夾 另外錄投影畫面（只跑有手機那段）
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const lib = require('./選關');
const BASE = process.env.BASE || `http://localhost:${process.env.PORT || 8800}/`;
const SHOT = process.env.SHOT || '';
const ROOT = path.join(__dirname, '..', '..');
if (SHOT) fs.mkdirSync(SHOT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [], errors = [];
const ok = (name, cond, extra) => { results.push(!!cond); console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? '  ' + JSON.stringify(extra) : '')); };
async function until(fn, ms = 8000, step = 50) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await sleep(step); } return false; }

/* ---------- 假題目 ---------- */
const base = (id, o) => Object.assign({ id, level: 1, domain: '生活常識', play: '知識問答', tags: ['#生活'] }, o);
const QS = [
  base('cold-901', { type: 'choice', question: '飛機餐為何沒味道？', answer: '低壓', wrong: ['包裝', '少鹽', '輻射'] }),
  base('cold-902', { type: 'truefalse', question: '香蕉長在「樹」上。', answer: false }),
  base('cold-903', { type: 'order', question: '依開播先後排序', order: ['金剛', '鋼彈', '龍珠', '鬼滅'], hint: '最早的先按' }),
  base('cold-904', { type: 'open', question: '3 Pin 插頭中，圓形（最粗）的那根端子是接什麼的？', answer: '地線' }),
  base('cold-905', { type: 'open', play: '猜歌名', question: { text: '這是哪一首歌？', audio: 'bzimg/song.wav' }, answer: '測試歌名' }),
  base('cold-906', { type: 'open', question: { text: '這是什麼地方？', image: 'bzimg/wide.svg' }, answer: '測試地點' }),
  base('cold-907', { type: 'open', question: '世界上最高的山是哪一座？', answer: '聖母峰' }),
  base('cold-908', { type: 'open', play: '猜歌名', question: { text: '這是哪一首歌？', audio: 'bzimg/song.wav' }, answer: '測試歌名二' }),
];
const KEY = 'zz-anim';
function wav(sec) {
  const rate = 8000, n = rate * sec, b = Buffer.alloc(44 + n);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate, 28); b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34); b.write('data', 36); b.writeUInt32LE(n, 40);
  for (let i = 0; i < n; i++) b[44 + i] = 128 + Math.round(20 * Math.sin(i / 3));
  return b;
}
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900"><rect width="1600" height="900" fill="#35507a"/><circle cx="800" cy="450" r="300" fill="#ffd27a"/></svg>';
async function install(c) {
  await c.route('**/bank/rounds.json*', (r) => {
    const d = JSON.parse(fs.readFileSync(path.join(ROOT, 'bank/rounds.json'), 'utf8'));
    d.freeRounds = [{ key: KEY, name: '混合測試關卡', category: '知識題', topic: '冷知識', ids: QS.map((q) => q.id) }].concat(d.freeRounds || []);
    r.fulfill({ contentType: 'application/json', body: JSON.stringify(d) });
  });
  await c.route(/\/bank\/cold\.js(\?|$)/, (r) => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(ROOT, 'bank/cold.js'), 'utf8') + `\n;window.QUIZ.addQuestions('cold', ${JSON.stringify(QS)});` }));
  await c.route('**/bzimg/*', (r) => (/wav/.test(r.request().url()) ? r.fulfill({ contentType: 'audio/wav', body: wav(12) }) : r.fulfill({ contentType: 'image/svg+xml', body: SVG })));
}

/* ---------- 投影畫面目前的樣子 ---------- */
const look = (p) => p.evaluate(() => {
  const vis = (e) => !!e && e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && e.getBoundingClientRect().height > 2;
  const t = document.getElementById('timer'), st = document.getElementById('stage'), body = document.getElementById('qbody');
  const badge = document.querySelector('.a-badge'), slot = document.querySelector('.a-slot');
  let cap = null;
  if (badge) { const a = badge.getBoundingClientRect(), s = slot.getBoundingClientRect(), k = st.getBoundingClientRect().width / 1920; cap = { text: badge.querySelector('.at-label').textContent, tone: badge.classList.contains('k-all') ? 'all' : 'buzz', dx: Math.round((a.left - s.left) / k), h: Math.round(a.height / k) }; }
  return {
    cap, stamp: (document.querySelector('.stamp b') || {}).textContent || '', cd: (document.querySelector('.bz-cdn text') || {}).textContent || '',
    timer: t && !t.hidden && !t.classList.contains('bz-hide') ? document.getElementById('tr-num').textContent : '',
    opts: [...document.querySelectorAll('#qbody .opt, #qbody .tf-disc')].filter((e) => vis(e) && getComputedStyle(e).opacity > 0.5).length,
    pic: vis(document.querySelector('#qbody .fig-img')), playing: !!(body && body.classList.contains('playing')),
    revealed: st.classList.contains('is-revealed'), open: st.classList.contains('bz-open'), badTag: !!document.querySelector('.q-head .q-buzz'),
  };
});

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
  const all = [];
  const mk = async (w, h, tag, extra) => {
    const c = await browser.newContext(Object.assign({ viewport: { width: w, height: h }, serviceWorkers: 'block' }, extra)); all.push(c);
    await install(c);
    const p = await c.newPage();
    p.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource.*404|ERR_ABORTED/.test(m.text() + m.location().url)) errors.push(`[${tag}] ${m.text()}`); });
    p.on('pageerror', (e) => errors.push(`[${tag}] pageerror ${e.message}`));
    return p;
  };
  let proj, host, phones = [];
  const shot = async (p, n) => { if (SHOT) await p.screenshot({ path: path.join(SHOT, n + '.png') }); };
  const scr = () => proj.evaluate(() => document.getElementById('stage').dataset.screen);
  const hostTxt = () => host.evaluate(() => document.getElementById('host').innerText.replace(/\s+/g, ' '));
  const mainBtn = () => host.evaluate(() => [...document.querySelectorAll('#host .hb')].map((b) => b.querySelector('b').textContent));
  const st = (i = 0) => phones[i].evaluate(() => window.__team.state);
  const scores = () => proj.evaluate(() => JSON.parse(localStorage.getItem('chillquiz.game')).teams.map((t) => t.score));
  const press = async (ms = 500) => { await host.keyboard.press('PageDown'); await sleep(ms); };
  const pkey = async (ms = 500) => { await proj.keyboard.press('PageDown'); await sleep(ms); };
  const projNow = () => proj.evaluate(() => performance.now());
  const waitProj = async (t) => { for (;;) { const n = await projNow(); if (n >= t) return; await sleep(Math.min(30, t - n)); } };
  const buzzAt = async (i, at) => { await waitProj(at + 20); return phones[i].evaluate((a) => window.__team.pressAt(a), at); };

  async function start(nPhones, videoDir) {
    proj = await mk(1920, 1080, '投影', videoDir ? { recordVideo: { dir: videoDir, size: { width: 1920, height: 1080 } } } : undefined);
    host = await mk(390, 844, '主持人'); phones = [];
    await proj.goto(BASE + 'index.html'); await proj.evaluate(() => localStorage.clear()); await proj.reload();
    await proj.waitForSelector('[data-act="start"]'); await lib.opened(proj); await proj.click('[data-act="start"]');
    await until(async () => (await scr()) === 'teams'); await sleep(400);
    await host.goto(BASE + 'presenter.html'); await sleep(900);
    for (let i = 0; i < nPhones; i++) { const p = await mk(390, 844, '組' + (i + 1)); await p.goto(BASE + 'team.html'); phones.push(p); await p.waitForSelector(`[data-t="${i}"]`); await p.click(`[data-t="${i}"]`); }
    if (nPhones) await until(() => phones[nPhones - 1].evaluate(() => window.__team.offset !== null), 5000);
    else { await proj.click('[data-count="4"]'); await sleep(300); }
    await sleep(1200);
    await proj.keyboard.press('Enter'); await until(async () => (await scr()) === 'pick'); await sleep(500);
    await proj.click('[data-cat="知識題"]'); await sleep(400); await proj.click(`[data-single="${KEY}"]`);
    await until(async () => (await scr()) === 'intro', 30000); await sleep(600);
    await pkey(100); await until(async () => (await scr()) === 'q');
  }
  // 第 1 下後的進場：中央彈出 → 縮到題號旁
  async function intro(no, text, tone) {
    await sleep(500);
    const a = await look(proj);
    ok(`第 ${no} 題進場：中央彈出大膠囊「${text}」`, a.cap && a.cap.text === text && a.cap.tone === tone && a.cap.h > 200, a.cap);
    await shot(proj, `${String(no * 10 + 1).padStart(2, '0')}_第${no}題_${text}_進場`);
    await sleep(1300);
    const b = await look(proj);
    ok(`第 ${no} 題：膠囊縮到題號旁、題目出現、沒有蓋章與倒數圈`, b.cap && Math.abs(b.cap.dx) <= 2 && b.cap.h < 110 && !b.stamp && !b.timer && !b.cd, b);
    await shot(proj, `${String(no * 10 + 2).padStart(2, '0')}_第${no}題_${text}_題目`);
    return b;
  }
  async function nextQ() {
    await sleep(300);
    for (let i = 0; i < 6 && !(await look(proj)).revealed; i++) await press(700);
    await sleep(900); await press(100);
  }

  /* ================= 有手機 ================= */
  console.log('\n== 有手機（4 組）');
  await start(4, process.env.VIDEO || '');

  /* 一起答三題（老大 2026-12-31：第 1 下出選項 → 1 秒後自動蓋章倒數 → 第 2 下揭曉） */
  const ALL = [['選擇題', 'choice', 8, 4], ['是非題', 'truefalse', 5, 2], ['排順序', 'order', 10, 4]];
  for (let k = 0; k < 3; k++) {
    const [name, type, sec, nOpt] = ALL[k], no = k + 1;
    const b = await intro(no, name, 'all');
    ok(`${name}：第 1 下還沒有選項`, b.opts === 0, b.opts);
    ok(`${name}：主持人按鈕是「顯示選項」`, (await mainBtn()).includes('顯示選項'), await mainBtn());
    await press(450);
    const c = await look(proj);
    ok(`${name}：第 1 下顯示 ${nOpt} 個選項、還沒蓋章`, c.opts === nOpt && !c.stamp && !c.timer, c);
    ok(`${name}：主持人按鈕是「馬上開始作答」`, (await mainBtn()).includes('馬上開始作答'), await mainBtn());
    await shot(proj, `${no}3_第${no}題_${name}_選項`); await shot(host, `${no}4_第${no}題_${name}_主持人_選項`);
    const t1 = Date.now();
    ok(`${name}：選項出現 1 秒後自動蓋章（不用按）`, await until(async () => (await look(proj)).stamp === '開始作答！', 2500), Date.now() - t1);
    await sleep(250);
    const d = await look(proj), s = await st();
    ok(`${name}：蓋章「開始作答！」、沒有 3、2、1、倒數圈還沒出現`, d.stamp === '開始作答！' && !d.cd && !d.timer, d);
    ok(`${name}：蓋章時各組手機已可按；作答 ${sec} 秒從章淡掉後算`, s.phase === 'pick' && s.cdAt - s.endAt === 900 && s.pickEnd - s.cdAt === sec * 1000, [s.phase, s.cdAt - s.endAt, s.pickEnd - s.cdAt]);
    await shot(proj, `${no}5_第${no}題_${name}_蓋章`); await shot(phones[0], `${no}6_第${no}題_${name}_組手機`);
    await sleep(900);
    const e = await look(proj);
    ok(`${name}：章淡掉後倒數圈 ${sec} 秒開始`, !e.stamp && +e.timer <= sec && +e.timer >= sec - 1, e);
    await shot(proj, `${no}7_第${no}題_${name}_倒數`);
    ok(`${name}：時間到自動公布`, await until(async () => (await look(proj)).revealed, (sec + 3) * 1000), await look(proj));
    await sleep(900); await shot(proj, `${no}8_第${no}題_${name}_公布`);
    await nextQ();
  }

  /* 第 4 題：文字搶答＋0.5 秒扣分 */
  async function textRush(no, gapWrong, expect) {
    await intro(no, '搶答', 'buzz');
    ok('文字搶答：主持人按鈕是「開始倒數」', (await mainBtn()).includes('開始倒數'), await mainBtn());
    await shot(host, `${no}3_第${no}題_文字搶答_主持人_開始倒數`);
    const s0 = await scores();
    await host.click('[data-cmd="buzzStart"]'); await sleep(400);
    const a = await look(proj);
    ok('文字搶答：按「開始倒數」→ 3、2、1，還沒蓋章', a.cd === '3' && !a.stamp, a);
    await shot(proj, `${no}4_第${no}題_文字搶答_倒數`);
    const s = await st();
    await waitProj(s.endAt + 250);
    const b = await look(proj);
    ok('文字搶答：倒數完蓋章「開始搶答！」（蓋章時刻＝開放時間點）', b.stamp === '開始搶答！' && !b.cd, b);
    await shot(proj, `${no}5_第${no}題_文字搶答_蓋章`);
    await buzzAt(0, s.endAt + gapWrong * 1000);
    await buzzAt(1, s.endAt + 0.9 * 1000);
    await until(async () => (await st()).phase === 'ans', 7000);
    await sleep(500);
    const fast = /0\.5 秒內按的：答錯扣 1 分/.test(await hostTxt());
    ok(`文字搶答：蓋章後 ${gapWrong} 秒按的，主持人${expect ? '看得到' : '看不到'}扣分提醒`, fast === !!expect, fast);
    await shot(host, `${no}6_第${no}題_文字搶答_主持人_判對錯_${gapWrong}秒`);
    await host.click('[data-cmd="buzzJudge"][data-arg="no"]'); await sleep(600);
    const s1 = await scores();
    ok(`文字搶答：蓋章後 ${gapWrong} 秒按又答錯 → ${expect ? '扣 1 分' : '不扣'}`, s1[0] === s0[0] - expect, [s0, s1]);
    await host.click('[data-cmd="buzzJudge"][data-arg="ok"]'); await sleep(1200);
    await shot(proj, `${no}7_第${no}題_文字搶答_公布`);
    await nextQ();
  }
  await textRush(4, 0.3, 1);

  /* 第 5 題：素材搶答（聲音）＋扣分 */
  async function material(no, kind, gapWrong, expect) {
    const b = await intro(no, '搶答', 'buzz');
    ok(`${kind}：第 1 下素材還沒出現`, !b.playing && !b.pic, b);
    const label = kind === '聲音' ? '播放並開放搶答' : '出圖並開放搶答';
    ok(`${kind}：主持人按鈕是「${label}」`, (await mainBtn()).includes(label), await mainBtn());
    await shot(host, `${no}3_第${no}題_素材搶答_主持人_${label}`);
    const s0 = await scores();
    await host.click('[data-cmd="next"]'); await sleep(350);
    const a = await look(proj), sa = await st();
    ok(`${kind}：第 2 下先蓋章「開始搶答！」，章還在時素材沒開始、還不能搶`, a.stamp === '開始搶答！' && !a.playing && !a.pic && sa.phase === 'idle' && !a.cd, [a, sa.phase]);
    await shot(proj, `${no}4_第${no}題_素材搶答_${kind}_蓋章`);
    ok(`${kind}：章淡掉後素材開始、同時開放搶答`, await until(async () => { const x = await look(proj); return !x.stamp && (kind === '聲音' ? x.playing : x.pic) && (await st()).phase === 'open'; }, 4000), await look(proj));
    ok(`${kind}：沒有倒數圈、沒有第 3 下`, !(await look(proj)).timer && !(await mainBtn()).some((t) => /開始倒數|開始作答/.test(t)), await mainBtn());
    await shot(proj, `${no}5_第${no}題_素材搶答_${kind}_開放`);
    const s = await st();
    await buzzAt(0, s.openAt + gapWrong * 1000);
    await until(async () => (await st()).phase === 'ans', 5000); await sleep(400);
    ok(`${kind}：開放後 ${gapWrong} 秒按的，主持人${expect ? '看得到' : '看不到'}扣分提醒`, /0\.5 秒內按的：答錯扣 1 分/.test(await hostTxt()) === !!expect);
    await host.click('[data-cmd="buzzJudge"][data-arg="no"]'); await sleep(700);
    const s1 = await scores();
    ok(`${kind}：開放後 ${gapWrong} 秒按又答錯 → ${expect ? '扣 1 分' : '不扣'}`, s1[0] === s0[0] - expect, [s0, s1]);
    await buzzAt(1, (await projNow())); await until(async () => (await st()).phase === 'ans', 5000);
    await host.click('[data-cmd="buzzJudge"][data-arg="ok"]'); await sleep(1200);
    await nextQ();
  }
  await material(5, '聲音', 0.3, 1);
  await material(6, '圖片', 0.7, 0);
  await textRush(7, 0.7, 0);
  await material(8, '聲音', 0.6, 0);
  ok('混合關卡：8 題一路照各題作答方式走完到結算', await until(async () => (await scr()) === 'result', 5000), await scr());
  if (process.env.VIDEO) { for (const c of all) await c.close(); await browser.close(); return done(); }
  for (const c of all.splice(0)) await c.close();

  /* ================= 沒有手機（鍵盤／翻頁器） ================= */
  console.log('\n== 沒有手機（翻頁器）');
  await start(0);
  for (let k = 0; k < 3; k++) {
    const [name, type, sec, nOpt] = ALL[k];
    await sleep(1800);
    let a = await look(proj);
    ok(`${name}（沒手機）：進題目膠囊「${name}」、沒有選項`, a.cap.text === name && a.opts === 0, a);
    await pkey(450); a = await look(proj);
    ok(`${name}（沒手機）：第 1 下顯示選項、還沒蓋章`, a.opts === nOpt && !a.timer && !a.stamp && !a.revealed, a);
    ok(`${name}（沒手機）：主持人按鈕「馬上開始作答」`, (await mainBtn()).includes('馬上開始作答'), await mainBtn());
    if (!k) await shot(host, '91_沒手機_主持人_選項');
    ok(`${name}（沒手機）：1 秒後自動蓋章`, await until(async () => (await look(proj)).stamp === '開始作答！', 2500)); a = await look(proj);
    ok(`${name}（沒手機）：蓋章「開始作答！」，沒有公布`, a.stamp === '開始作答！' && !a.revealed && !a.timer, a);
    if (type === 'order') {
      await pkey(250); a = await look(proj);
      ok(`${name}（沒手機）：蓋章中按下一步＝章收掉、直接公布`, a.revealed && !a.stamp, a);
    } else {
      await sleep(1000); a = await look(proj);
      ok(`${name}（沒手機）：章淡掉後倒數 ${sec} 秒`, !a.stamp && +a.timer >= sec - 1 && +a.timer <= sec, a);
      if (!k) await shot(proj, '92_沒手機_選擇題_倒數');
      await pkey(900); ok(`${name}（沒手機）：第 2 下公布`, (await look(proj)).revealed);
    }
    await pkey(400); if (!(await look(proj)).cap || (await look(proj)).revealed) await pkey(400);   // 沒加分會先提醒一次
  }
  // 文字搶答
  await sleep(1800);
  await pkey(400); let a = await look(proj);
  ok('文字搶答（沒手機）：第 2 下開始 3、2、1', a.cd === '3' && a.cap.text === '搶答', a);
  await sleep(2900); a = await look(proj);
  ok('文字搶答（沒手機）：倒數完蓋章「開始搶答！」', a.stamp === '開始搶答！' && !a.timer, a);
  await sleep(1000); a = await look(proj);
  ok('文字搶答（沒手機）：之後沒有倒數圈', !a.stamp && !a.timer && !a.cd, a);
  await pkey(900); ok('文字搶答（沒手機）：下一下公布', (await look(proj)).revealed);
  await pkey(400); if ((await look(proj)).revealed) await pkey(400);
  // 素材搶答
  await sleep(1800);
  await pkey(350); a = await look(proj);
  ok('素材搶答（沒手機）：第 2 下蓋章，素材還沒播', a.stamp === '開始搶答！' && !a.playing, a);
  await sleep(1200); a = await look(proj);
  ok('素材搶答（沒手機）：章淡掉後播放', !a.stamp && a.playing && !a.cd && !a.timer, a);
  await proj.keyboard.press('ArrowLeft'); await sleep(900);
  ok('← 回上一題不會留下蓋章', !(await look(proj)).stamp);
  // 蓋章中按 ← 要取消排定的播放
  await pkey(900); await sleep(1500); await pkey(200);
  if ((await look(proj)).stamp) { await proj.keyboard.press('ArrowLeft'); await sleep(1500); const x = await look(proj); ok('蓋章中按 ←：取消，不會晚一步自己播', !x.playing && !x.stamp, x); }

  done();
  async function done() {
    ok('沒有主控台錯誤', !errors.length, errors.slice(0, 8));
    const fail = results.filter((r) => !r).length;
    console.log(`\n${results.length - fail}／${results.length} 通過`);
    await browser.close().catch(() => {});
    process.exit(fail ? 1 : 0);
  }
})().catch((e) => { console.error(e); process.exit(1); });
