// 聽歌選擇題（question／answer 帶 audio）：投影（1920×1080 邏輯畫面）＋主持人手機（390×844）＋4 支組手機，透過連線程式。
// 假題目與假關卡只放在測試瀏覽器裡（攔截 bank/cold.js、bank/rounds.json），不改題庫檔；聲音用 assets/audio/ksong/ 現有檔案。
// 前置：python3 -I server/chill_server.py --no-browser --ip 127.0.0.1 &
// 用法：NODE_PATH=/opt/node-tools/node_modules BASE=http://127.0.0.1:8800/ node tests/舞台師/選擇題聲音.js
//   SHOT=資料夾 存截圖（1280×720、2 倍解析度）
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

const mp3 = fs.readdirSync(path.join(ROOT, 'assets/audio/ksong')).filter((f) => f.endsWith('.mp3')).sort();
const SQ = 'assets/audio/ksong/' + mp3[0], SA = 'assets/audio/ksong/' + mp3[1];
const base = (id, o) => Object.assign({ id, level: 1, domain: '音樂', play: '猜歌名', tags: ['#生活'], type: 'choice', wrong: ['晴天下的約定', '最後一班公車', '海邊的信'] }, o);
const QS = [
  base('cold-911', { question: { text: '這是哪一首歌？', audio: SQ, start: 1, end: 11 }, answer: { text: '夏夜晚風', audio: SA, start: 0, end: 8 }, note: '題目與答案都有聲音' }),
  base('cold-912', { question: { text: '這首歌是誰唱的？', audio: SQ, start: 1, end: 11 }, answer: '只有題目聲音' }),
  base('cold-913', { play: '知識問答', question: '飛機餐吃起來沒味道，主要原因是什麼？', answer: '機艙低壓又乾燥' }),
  base('cold-914', { play: '知識問答', question: '只有答案有聲音的選擇題', answer: { text: '答案歌', audio: SA, start: 0, end: 8 } }),
].concat([915, 916, 917, 918, 919, 920].map((n) => base('cold-' + n, { play: '知識問答', question: `墊數用題目 ${n}`, answer: '墊數' })));   // 關卡題數太少不會列出來
const KEY = 'zz-caudio';
async function install(c) {
  await c.route('**/bank/rounds.json*', (r) => {
    const d = JSON.parse(fs.readFileSync(path.join(ROOT, 'bank/rounds.json'), 'utf8'));
    d.freeRounds = [{ key: KEY, name: '聽歌選擇測試', category: '知識題', topic: '冷知識', ids: QS.map((q) => q.id) }].concat(d.freeRounds || []);
    r.fulfill({ contentType: 'application/json', body: JSON.stringify(d) });
  });
  await c.route(/\/bank\/cold\.js(\?|$)/, (r) => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(ROOT, 'bank/cold.js'), 'utf8') + `\n;window.QUIZ.addQuestions('cold', ${JSON.stringify(QS)});` }));
}

// 投影畫面目前的樣子；聲音元素由包住 Q.audioFor 記下來（預載後網址是 blob，認不出檔名）
const spy = (p) => p.evaluate(() => {
  const f = window.QUIZ.audioFor; window.__aud = [];
  window.QUIZ.audioFor = (s) => { const a = f(s); a._src = s; window.__aud.push(a); return a; };
});
const look = (p) => p.evaluate(([sq, sa]) => {
  const vis = (e) => !!e && e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && e.getBoundingClientRect().height > 2;
  const body = document.getElementById('qbody'), t = document.getElementById('timer'), st = document.getElementById('stage');
  const on = (src) => (window.__aud || []).filter((a) => a._src === src && !a.paused && !a.ended);
  const bar = document.getElementById('scorebar'), k = st.getBoundingClientRect().height / 1080;
  const kids = [...body.children].filter((c) => getComputedStyle(c).position !== 'absolute' && c.offsetParent);
  const bottom = Math.max(...kids.map((c) => c.getBoundingClientRect().bottom));
  return {
    stamp: (document.querySelector('.stamp b') || {}).textContent || '',
    timer: t && !t.hidden && !t.classList.contains('bz-hide') ? document.getElementById('tr-num').textContent : '',
    opts: [...body.querySelectorAll('.opt')].filter((e) => vis(e) && getComputedStyle(e).opacity > 0.5).length,
    stage: !!body.querySelector('.g-stage'), playing: body.classList.contains('playing'), status: (body.querySelector('.g-status') || {}).textContent || '',
    q: on(sq).length, a: on(sa).length, qt: (on(sq)[0] || {}).currentTime || 0, at: (on(sa)[0] || {}).currentTime || 0,
    revealed: st.classList.contains('is-revealed'), fit: bottom <= body.getBoundingClientRect().bottom + 2 && (!bar || bar.hidden || bottom <= bar.getBoundingClientRect().top + 2),
    over: Math.round((bottom - body.getBoundingClientRect().bottom) / k),
  };
}, [SQ, SA]);

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
  let all = [], proj, host, phones = [], shotNo = 0;
  const mk = async (w, h, tag) => {
    const c = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, serviceWorkers: 'block' }); all.push(c);
    await install(c);
    const p = await c.newPage();
    p.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource.*404|ERR_ABORTED/.test(m.text() + m.location().url)) errors.push(`[${tag}] ${m.text()}`); });
    p.on('pageerror', (e) => errors.push(`[${tag}] pageerror ${e.message}`));
    return p;
  };
  const shot = async (p, n) => { if (SHOT) await p.screenshot({ path: path.join(SHOT, `${String(++shotNo).padStart(2, '0')}_${n}.png`) }); };
  const scr = () => proj.evaluate(() => document.getElementById('stage').dataset.screen);
  const mainBtn = () => host.evaluate(() => [...document.querySelectorAll('#host .hb')].map((b) => b.querySelector('b').textContent));
  const replayBtn = () => host.evaluate(() => { const b = document.querySelector('#host [data-cmd="replay"]'); return b ? !b.disabled : null; });
  const st = () => phones[0].evaluate(() => window.__team.state);
  const press = async (ms = 700) => { await host.keyboard.press('PageDown'); await sleep(ms); };
  const pkey = async (k, ms = 600) => { await proj.keyboard.press(k); await sleep(ms); };

  async function start(nPhones, flow) {
    for (const c of all.splice(0)) await c.close();
    proj = await mk(1280, 720, '投影'); host = await mk(390, 844, '主持人'); phones = [];
    await proj.goto(BASE + 'index.html');
    await proj.evaluate((f) => { localStorage.clear(); if (f) localStorage.setItem('chillquiz.settings', JSON.stringify({ global: { reveal: { flow: f } } })); }, flow || '');
    await proj.reload();
    await proj.waitForSelector('[data-act="start"]'); await lib.opened(proj); await spy(proj);
    // 連線程式不支援跳秒（Range）：先把兩個音檔預載成 blob（同正式比賽的預載），start 秒數才有作用
    await proj.evaluate((l) => Promise.all(l.map((f) => window.QUIZ.preloadOne(f))), [SQ, SA]);
    await proj.click('[data-act="start"]');
    await until(async () => (await scr()) === 'teams'); await sleep(400);
    await host.goto(BASE + 'presenter.html'); await sleep(900);
    for (let i = 0; i < nPhones; i++) { const p = await mk(390, 844, '組' + (i + 1)); await p.goto(BASE + 'team.html'); phones.push(p); await p.waitForSelector(`[data-t="${i}"]`); await p.click(`[data-t="${i}"]`); }
    if (nPhones) await until(() => phones[nPhones - 1].evaluate(() => window.__team.offset !== null), 5000);
    else { await proj.click('[data-count="4"]'); await sleep(300); }
    await sleep(1200);
    await proj.keyboard.press('Enter'); await until(async () => (await scr()) === 'pick'); await sleep(500);
    await proj.click('[data-cat="知識題"]'); await sleep(400); await proj.click(`[data-single="${KEY}"]`);
    await until(async () => (await scr()) === 'intro', 30000); await sleep(600);
    await pkey('PageDown', 100); await until(async () => (await scr()) === 'q'); await sleep(2000);
  }
  async function nextQ() { await sleep(900); await press(2200); }

  console.log('\n== 有手機（4 組）');
  await start(4);
  /* 第 1 題：題目、答案都有聲音 */
  let a = await look(proj);
  ok('第 1 下：有音樂圖示、沒有選項、聲音還沒播', a.stage && a.opts === 0 && !a.q && !a.playing, a);
  ok('第 1 下：主持人按鈕「▶ 顯示選項＋播放音樂」', (await mainBtn()).includes('▶ 顯示選項＋播放音樂'), await mainBtn());
  await shot(proj, '題目_尚未播放'); await shot(host, '主持人_顯示選項＋播放音樂');
  await press(1500); a = await look(proj);
  ok('第 2 下：4 個選項出現、題目聲音播放、狀態「播放中…」、不倒數', a.opts === 4 && a.q === 1 && a.playing && a.status === '播放中…' && !a.timer && a.qt > 1, a);
  ok('版面沒有超出題目區', a.fit, a.over);
  await shot(proj, '選項出現_題目播放中'); await shot(host, '主持人_開始作答');
  await sleep(1500); const t0 = (await look(proj)).qt; await pkey('l', 500); a = await look(proj);
  ok('L 鍵：題目聲音從頭重播', a.q === 1 && a.qt < t0 && a.qt >= 1, [t0, a.qt]);
  await host.click('[data-cmd="buzzStart"]'); await sleep(250);
  if (SHOT) await proj.evaluate(() => {   // 2 倍解析度截圖比章停留的時間久：拍照時先把章定住
    const l = document.querySelector('.stamp-layer'), d = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');
    l.getAnimations({ subtree: true }).forEach((x) => x.pause());
    Object.defineProperty(l, 'innerHTML', { configurable: true, get: d.get, set(v) { if (v) d.set.call(this, v); } });
  });
  a = await look(proj); await shot(proj, '蓋章_開始作答');
  if (SHOT) await proj.evaluate(() => { const l = document.querySelector('.stamp-layer'); delete l.innerHTML; l.innerHTML = ''; });
  ok('第 3 下：蓋章「開始作答！」，題目聲音繼續播', a.stamp === '開始作答！' && a.q === 1 && !a.timer, a);
  await sleep(1200); a = await look(proj);
  ok('章淡掉後倒數 8 秒、題目聲音繼續播', !a.stamp && +a.timer >= 6 && a.q === 1, a);
  await shot(proj, '倒數中_題目播放中'); await shot(host, '主持人_作答中');
  ok('作答中主持人「重播影音」可按', (await replayBtn()) === true);
  const s = await st(); ok('各組手機可作答', s.phase === 'pick', s.phase);
  ok('時間到自動公布', await until(async () => (await look(proj)).revealed, 12000));
  await sleep(1500); a = await look(proj);
  ok('公布：題目聲音停、答案聲音播放、狀態寫答案片段', a.q === 0 && a.a === 1 && a.playing && /答案片段/.test(a.status), a);
  await shot(proj, '公布_答案播放中'); await shot(host, '主持人_公布');
  const t1 = (await look(proj)).at; await pkey('l', 500); a = await look(proj);
  ok('公布後 L：重播答案聲音', a.a === 1 && a.q === 0 && a.at < t1, [t1, a.at]);
  await host.click('[data-cmd="stopMedia"]').catch(async () => { await host.click('[data-cmd="replay"]'); });
  await nextQ();

  /* 第 2 題：只有題目聲音 */
  await press(1500); a = await look(proj);
  ok('只有題目聲音：第 2 下播放', a.q === 1 && a.opts === 4, a);
  await host.click('[data-cmd="buzzStart"]'); await sleep(1500);
  await host.click('[data-cmd="stopMedia"]').catch(() => {});
  await host.click('[data-cmd="replay"]'); await sleep(700); a = await look(proj);
  ok('倒數中手機「重播影音」：題目聲音重播', a.q === 1 && a.qt < 3, a);
  await until(async () => (await look(proj)).revealed, 12000); await sleep(800); a = await look(proj);
  ok('只有題目聲音：公布後不另播聲音（同問答題，題目聲音照播）', a.a === 0 && a.q === 1, a);
  await nextQ();

  /* 第 3 題：一般選擇題 */
  await sleep(500); a = await look(proj);
  ok('一般選擇題：沒有音樂圖示、不播聲音', !a.stage && !a.q && !a.a && !a.playing, a);
  ok('一般選擇題：按鈕照舊「顯示選項」、重播鍵停用', (await mainBtn()).includes('顯示選項') && (await replayBtn()) === false, await mainBtn());
  await press(1100); await pkey('l', 500); a = await look(proj);
  ok('一般選擇題：第 2 下顯示 4 個選項，L 沒有聲音', a.opts === 4 && !a.q && !a.a && !a.playing, a);
  await shot(proj, '一般選擇題_不受影響');
  await host.click('[data-cmd="buzzStart"]'); await until(async () => (await look(proj)).revealed, 14000); await sleep(600); a = await look(proj);
  ok('一般選擇題：公布正常、不播聲音', a.revealed && !a.q && !a.a, a);
  await nextQ();

  /* 第 4 題：只有答案聲音 */
  await sleep(500);
  ok('只有答案聲音：公布前按鈕「顯示選項」、重播鍵停用', (await mainBtn()).includes('顯示選項') && (await replayBtn()) === false, await mainBtn());
  await press(1100); a = await look(proj);
  ok('只有答案聲音：公布前不播', a.opts === 4 && !a.a && !a.stage, a);
  await host.click('[data-cmd="buzzStart"]'); await until(async () => (await look(proj)).revealed, 14000); await sleep(900); a = await look(proj);
  ok('只有答案聲音：公布時播答案聲音', a.a === 1, a);

  console.log('\n== 沒有手機（翻頁器／鍵盤）');
  await start(0);
  a = await look(proj); ok('（沒手機）第 1 下不播', !a.q && a.opts === 0, a);
  await pkey('PageDown', 1500); a = await look(proj); ok('（沒手機）第 2 下選項＋播放', a.q === 1 && a.opts === 4 && !a.timer, a);
  await pkey('PageDown', 300); a = await look(proj); ok('（沒手機）第 3 下蓋章、聲音繼續', a.stamp === '開始作答！' && a.q === 1 && !a.revealed, a);
  await sleep(1200); a = await look(proj); ok('（沒手機）倒數中聲音繼續', +a.timer >= 6 && a.q === 1, a);
  await pkey('PageDown', 1000); a = await look(proj); ok('（沒手機）第 4 下公布：播答案聲音', a.revealed && a.a === 1 && a.q === 0, a);
  await pkey('PageDown', 300); await pkey('PageDown', 1500); a = await look(proj);
  ok('換到下一題：上一題聲音停止', !a.a && !a.q, a);

  for (const [flow, name] of [['direct', '題目和選項一起出現'], ['eliminate', '刪去法']]) {
    console.log(`\n== 流程：${name}`);
    await start(0, flow);
    const late = flow !== 'eliminate';   // 老大 2026-12-30：聲音開始播 1 秒後才出選項（刪去法照舊）
    a = await look(proj); ok(`${name}：第 1 下${late ? '只有題目、還沒有選項' : '有選項'}、不播`, a.opts === (late ? 0 : 4) && !a.q, a);
    await pkey('PageDown', 300); a = await look(proj);
    if (late) ok(`${name}：第 2 下開始播，選項還沒出現`, a.q === 1 && a.opts === 0, a);
    await sleep(late ? 2200 : 900); a = await look(proj);
    ok(`${name}：第 2 下才播放，${late ? '播 1 秒後出現選項，' : ''}不刪選項、不公布`, a.q === 1 && a.opts === 4 && !a.revealed && (await proj.evaluate(() => !document.querySelector('#qbody .opt.out'))), a);
  }

  ok('沒有主控台錯誤', !errors.length, errors.slice(0, 8));
  const fail = results.filter((r) => !r).length;
  console.log(`\n${results.length - fail}／${results.length} 通過`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
