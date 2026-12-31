// 猜台詞題公布答案時播台詞原音（老大 2026-12-28「上傳的是音檔，當作猜台詞的答案」）實測。
// 素材卡 quote.audio＝{ audio, start?, end? } → 題目 revealAudio；測試時只在測試伺服器／測試瀏覽器裡注入，不改 bank/。
// 驗：公布前沒播、公布後播在 start～end、L 重播、■／下一題／上一步／回選單即停、沒原音的猜台詞題不變、
//     開 Service Worker（原音在離線清單與快取、斷網可播）、連線程式模式（手機主持人頁重播、停止）。
// 用法：NODE_PATH=$(npm root -g) node tests/舞台師/猜台詞原音.js
//   腳本自己開測試網站（PORT，預設 8765）與連線程式（server/chill_server.py）。
//   SHOTS=資料夾：另存公布前／後截圖與公布畫面影片（影片的聲音是事後用 ffmpeg 照實際開播時間疊上去的，瀏覽器錄影不含聲音）。
const fs = require('fs'), path = require('path'), http = require('http'), { spawn, execFileSync } = require('child_process');
const { chromium } = require('playwright');
const lib = require('./選關');   // 團存檔：開頁自動選測試存檔
const ROOT = path.join(__dirname, '..', '..'), PORT = +(process.env.PORT || 8765), BASE = `http://localhost:${PORT}/`, SHOTS = process.env.SHOTS || '';
const AU = 'assets/video/素材/M-0384.mp4';   // 我的阿曼尼啊（影片檔，只播聲音）
const ID = 'pic-006-quote', PLAIN = 'pic-075-quote';   // 有原音（樣本）／沒有原音的猜台詞題
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0; const errors = [];
const ok = (n, c, x) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + n + (!c && x !== undefined ? '  ' + JSON.stringify(x) : '')); };

// 挑一個一般關卡（不是系列、不抽題、不是示範關），測試時換成兩題：有原音 → 沒原音
const inGroup = new Set(lib.data.groups.flatMap((g) => g.rounds));
const KEY = lib.data.rounds.find((r) => inGroup.has(r.key) && !r.series && !r.pick && !r.demo && !r.hidden && !r.music).key;
const inject = (rel, text) => {
  if (rel === 'bank/pic.js') {
    const a = '"text": "我的阿曼尼啊"'; if (!text.includes(a)) throw new Error('pic.js 找不到 pic-006 的台詞');
    return text.replace(a, `"audio": ${JSON.stringify({ audio: AU, start: 0, end: 6.6 })}, ${a}`);
  }
  if (rel === 'bank/rounds.json') { const d = JSON.parse(text); d.rounds.find((r) => r.key === KEY).ids = [ID, PLAIN]; return JSON.stringify(d); }
  return text;
};
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', svg: 'image/svg+xml', mp3: 'audio/mpeg', mp4: 'video/mp4', webm: 'video/webm', woff2: 'font/woff2', webmanifest: 'application/manifest+json' };
const server = http.createServer((req, res) => {
  const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html', f = path.join(ROOT, rel);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404); return res.end(); }
  let body = fs.readFileSync(f);
  if (rel === 'bank/pic.js' || rel === 'bank/rounds.json') body = Buffer.from(inject(rel, body.toString()));
  const head = { 'Content-Type': TYPES[rel.split('.').pop()] || 'application/octet-stream', 'Accept-Ranges': 'bytes' };
  const m = /bytes=(\d+)-(\d*)/.exec(req.headers.range || '');
  if (m) { const a = +m[1], b = m[2] ? +m[2] : body.length - 1; res.writeHead(206, Object.assign(head, { 'Content-Range': `bytes ${a}-${b}/${body.length}`, 'Content-Length': b - a + 1 })); return res.end(body.slice(a, b + 1)); }
  res.writeHead(200, Object.assign(head, { 'Content-Length': body.length })); res.end(body);
});

// 記下所有叫過 play() 的媒體與每次「真的開始出聲」的時間
const HOOK = () => {
  const all = new Set(), play = HTMLMediaElement.prototype.play;
  window.__starts = [];
  HTMLMediaElement.prototype.play = function () {
    if (!all.has(this)) { all.add(this); this.addEventListener('playing', () => window.__starts.push({ at: Date.now(), t: this.currentTime })); }
    return play.call(this);
  };
  window.__playing = () => [...all].filter((m) => !m.paused && !m.ended && !m.muted && !(m.tagName === 'VIDEO' && m.loop)).map((m) => ({ tag: m.tagName, blob: m.src.startsWith('blob:'), t: m.currentTime, d: m.duration }));
};
const state = (p) => p.evaluate(() => {
  const b = document.querySelector('#qbody'), m = b && b.querySelector('.q-voice'), st = document.querySelector('#stage');
  return { screen: st.dataset.screen, revealed: !!(b && b.classList.contains('revealed')), mark: m ? { on: m.classList.contains('on'), opacity: +getComputedStyle(m).opacity } : null,
    playing: window.__playing(), lyric: b && b.querySelector('.lyric') ? b.querySelector('.lyric').textContent : '' };
});
const press = async (p, key, ms) => { await p.keyboard.press(key || 'ArrowRight'); await sleep(ms || 250); };
const next = async (p, ms) => { await p.keyboard.press('Shift+T'); await press(p, 'ArrowRight', ms); };
// 一直按下一步到公布（中間確認公布前沒有任何聲音）
async function toReveal(p, label) {
  const early = [];
  for (let i = 0; i < 8; i++) {
    const s = await state(p);
    if (s.screen === 'q' && s.revealed) return early;
    if (s.playing.length || (s.mark && s.mark.opacity > 0.01)) early.push(s);
    await next(p, 1500);
  }
  ok(label + '：按得到公布答案', false, await state(p));
  return early;
}
const jump = (p) => p.evaluate((key) => { const b = document.createElement('button'); b.dataset.single = key; document.body.appendChild(b); b.click(); b.remove(); }, KEY);   // 等同在清單點那一關
// 公布後換下一題：沒手機、沒幫任何組加分時第一下只會提醒，要再按一次
const nextQ = async (p) => { await press(p, 'ArrowRight', 250); if ((await state(p)).revealed) await press(p, 'ArrowRight', 650); };
const toQ1 = async (p) => { await p.waitForSelector('#stage[data-role="main"]', { state: 'attached' }); await lib.setPlayed(p, [], true); await jump(p); await sleep(600); for (let i = 0; i < 4 && (await state(p)).screen !== 'q'; i++) await press(p, 'ArrowRight', 1000); };
const watch = (p, who) => {
  p.on('pageerror', (e) => errors.push(who + '：' + e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/favicon|api\/|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(m.text())) errors.push(who + '：' + m.text()); });
};
async function open(browser, o) {
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 1920, height: 1080 } }, o));
  await ctx.addInitScript(HOOK);
  const born = Date.now(), p = await ctx.newPage(); watch(p, '投影');
  return { ctx, p, born };
}

(async () => {
  await new Promise((r) => server.listen(PORT, r));
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  console.log(`測試關卡：${KEY}`);

  // ---------- 一、開 Service Worker ----------
  let { ctx, p } = await open(browser);
  await p.goto(BASE + 'index.html');
  await p.evaluate(() => navigator.serviceWorker.ready.then(() => true));   // 安裝完＝離線清單全部快取好
  await p.reload(); await lib.opened(p);
  ok('Service Worker 接管頁面', await p.evaluate(() => !!navigator.serviceWorker.controller));
  ok('原音檔在快取裡', await p.evaluate(async (u) => !!(await caches.match(u)), AU));
  await p.evaluate(() => window.QUIZ.loadRounds());
  const q = await p.evaluate(([id, plain]) => { const Q = window.QUIZ, a = Q.findQ(id), b = Q.findQ(plain); return { a: a && { type: a.type, mode: a.mode, stageHint: a.stageHint, ra: a.revealAudio, answer: a.answer || null, media: Q.qMedia(a) }, b: b && { type: b.type, has: 'revealAudio' in b } }; }, [ID, PLAIN]);
  ok('展開：台詞填空題帶 revealAudio，answer 沒被動到，預載清單含原音', q.a && q.a.type === 'fill' && q.a.ra.audio === AU && q.a.ra.end === 6.6 && !q.a.answer && q.a.media.includes(AU), q.a);
  ok('有原音、沒寫提示：自動兩階段，短提示露開頭「我的」（老大 12-29）', q.a && q.a.mode === 'all' && q.a.stageHint === '我的', q.a);
  ok('展開：沒有 quote.audio 的題目沒有 revealAudio', q.b && q.b.type === 'fill' && !q.b.has, q.b);
  const br = await p.evaluate((AU) => ['stage', 'blanks', 'all', 'fill'].map((k) => {
    const quote = Object.assign({ text: '我天生神力啊，你看看', audio: { audio: AU } }, { stage: { hint: '我天' }, blanks: { blanks: '我天生［神力］啊' }, all: {}, fill: { fill: true } }[k]);
    const out = window.QUIZ.expandElement({ id: 'zz-' + k, asks: ['猜台詞'], work: '測試', quote, image: 'x.jpg' }).filter((x) => x.id.endsWith('-quote'));
    return [k, out.length, out.every((x) => x.revealAudio && x.revealAudio.audio === AU && !x.answer)];
  }), AU);
  ok('展開：兩階段提示、指定空格、整句、台詞填空四種都帶到', br.every((x) => x[1] === 1 && x[2]), br);
  // 斷網：之後全部靠快取
  await ctx.setOffline(true);
  await toQ1(p);
  let early = await toReveal(p, '第 1 題');
  ok('公布前沒有聲音、沒有原音標記', !early.length, early[0]);
  await sleep(300);
  let s = await state(p);
  ok('公布後原音開播（只播聲音、用預載的 blob、不放影片）', s.playing.length === 1 && s.playing[0].tag === 'AUDIO' && s.playing[0].blob && s.playing[0].d > 6 && s.playing[0].t < 3, s);
  ok('播放中「♪ 原音」亮起', s.mark && s.mark.on && s.mark.opacity > 0.9, s);
  ok('畫面沒有多出影片元素', await p.evaluate(() => !document.querySelector('#qbody video')));
  await sleep(7200); s = await state(p);
  ok('播到 end 停住、標記淡掉但保留', !s.playing.length && s.mark && !s.mark.on && s.mark.opacity > 0.3 && s.mark.opacity < 0.7, s);
  await press(p, 'l', 1200); s = await state(p);
  ok('按 L 重播（從 start）', s.playing.length === 1 && s.playing[0].t > 0.3 && s.playing[0].t < 2.5 && s.mark.on, s);
  await press(p, 'l', 500); s = await state(p);
  ok('播放中再按 L：只有一個聲音、從頭來', s.playing.length === 1 && s.playing[0].t < 1.2, s);
  // 上一步（回到上一題或退回未公布）→ 停
  await press(p, 'ArrowLeft', 900); s = await state(p);
  ok('上一步：原音停掉', !s.playing.length, s);
  // 下一題（沒原音）
  await toQ1(p); await toReveal(p, '第 1 題（重出）'); await sleep(400);
  ok('重出再公布：照樣自動播', (await state(p)).playing.length === 1);
  await nextQ(p); s = await state(p);
  ok('換下一題：原音停掉', !s.playing.length && !s.revealed, s);
  early = await toReveal(p, '沒原音的題'); await sleep(1500); s = await state(p);
  ok('沒原音的猜台詞題：公布前後都沒聲音、沒有原音標記', !early.length && !s.playing.length && s.mark === null && /全都要/.test(s.lyric), s);
  await press(p, 'l', 600); s = await state(p);
  ok('沒原音的題按 L 沒反應', !s.playing.length && s.revealed, s);
  // 退回已公布的題：不自動播，按 L 可播
  // 沒原音的整句猜台詞現在也是三下（2026-12-30）：← 先一階一階退（短提示、圖片＋字框），第 3 下才回上一題（步數同前）
  await press(p, 'ArrowLeft', 400); await press(p, 'ArrowLeft', 400);
  await press(p, 'ArrowLeft', 1800); s = await state(p);
  ok('← 退回已公布的上一題：不自動播、標記淡著', s.revealed && !s.playing.length && s.mark && !s.mark.on && s.mark.opacity > 0.3, s);
  await press(p, 'l', 900); s = await state(p);
  ok('退回後按 L 可播', s.playing.length === 1, s);
  // 回選單（播放中）
  await toQ1(p); await toReveal(p, '第 1 題（回選單）'); await sleep(500);
  await press(p, 'q', 60); await press(p, 'q', 1600); s = await state(p);
  ok('回選單：原音停掉', s.screen !== 'q' && !s.playing.length, s);
  // 公布後立刻（還沒開播）按上一步
  await toQ1(p);
  for (let i = 0; i < 8; i++) { await next(p, 100); if ((await state(p)).revealed) break; await sleep(1500); }
  await press(p, 'ArrowLeft', 1600); s = await state(p);
  ok('公布後 0.1 秒就上一步：不會晚一步冒出聲音', !s.playing.length, s);
  // 播放中黑屏（B）要停
  await toQ1(p); await toReveal(p, '第 1 題（黑屏）'); await sleep(500);
  await press(p, 'b', 500); s = await state(p);
  ok('黑屏：原音停掉', !s.playing.length, s);
  await press(p, 'b', 300);
  await ctx.close();

  // ---------- 二、截圖與影片 ----------
  if (SHOTS) {
    fs.mkdirSync(SHOTS, { recursive: true });
    let v = await open(browser, { serviceWorkers: 'block', recordVideo: { dir: SHOTS, size: { width: 1920, height: 1080 } } });
    await v.p.goto(BASE + 'index.html'); await lib.opened(v.p); await v.p.evaluate(() => window.QUIZ.loadRounds());
    await toQ1(v.p);
    await sleep(1500);
    await sleep(2000);   // 進題目：圖片出現 1 秒後字框自動出現
    await next(v.p, 4500);   // 第 1 下：3、2、1、蓋章「開始搶答！」
    await v.p.screenshot({ path: path.join(SHOTS, '猜台詞原音_1公布前_圖片字框.png') });
    await next(v.p, 2500);   // 第 2 下：短提示
    await v.p.screenshot({ path: path.join(SHOTS, '猜台詞原音_1b短提示.png') });
    ok('錄影：公布前沒有聲音', !(await state(v.p)).revealed && !(await state(v.p)).playing.length);
    await v.p.evaluate(() => { window.__starts = []; });
    await toReveal(v.p, '錄影'); await sleep(800);
    await v.p.screenshot({ path: path.join(SHOTS, '猜台詞原音_2公布後_播放中.png') });
    await sleep(7500);
    const starts = await v.p.evaluate(() => window.__starts);
    const video = v.p.video(); await v.ctx.close();
    const raw = await video.path(), out = path.join(SHOTS, '猜台詞原音_公布畫面.webm');
    const off = starts.length ? starts[0].at - v.born : 0, cut = Math.max(0, off / 1000 - 4).toFixed(2);   // 剪掉前面的選單，從開播前 4 秒起
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', raw, '-i', path.join(ROOT, AU), '-filter_complex', `[1:a]atrim=0:6.6,adelay=${off}|${off}[a]`, '-map', '0:v', '-map', '[a]', '-ss', cut, '-c:v', 'libvpx', '-b:v', '3M', '-c:a', 'libopus', out]);
    fs.unlinkSync(raw);
    console.log(`影片：${out}（原音從第 ${(off / 1000 - cut).toFixed(1)} 秒開始）`);
  }

  // ---------- 三、連線程式模式（手機主持人頁） ----------
  const srv = spawn('python3', ['-I', path.join(ROOT, 'server/chill_server.py'), '--no-browser', '--ip', '127.0.0.2'], { env: Object.assign({}, process.env, { PYTHONUNBUFFERED: '1' }) });
  let log = ''; srv.stdout.on('data', (d) => { log += d; }); srv.stderr.on('data', (d) => { log += d; });
  try {
    for (let i = 0; i < 100 && !/:88\d\d/.test(log); i++) await sleep(100);
    const port = (/:(88\d\d)/.exec(log) || [])[1];
    if (!port) throw new Error('連線程式沒開起來：' + log);
    const CS = `http://localhost:${port}/`;
    const proj = await open(browser, { serviceWorkers: 'block' });
    await proj.ctx.route(/bank\/(pic\.js|rounds\.json)/, (r) => { const rel = /bank\/(pic\.js|rounds\.json)/.exec(r.request().url())[0]; r.fulfill({ contentType: TYPES[rel.split('.').pop()], body: inject(rel, fs.readFileSync(path.join(ROOT, rel), 'utf8')) }); });
    p = proj.p;
    await p.goto(CS + 'index.html'); await lib.opened(p); await p.evaluate(() => window.QUIZ.loadRounds());
    // 沒有預載 blob 時直接向連線程式讀（它不支援 Range）：量 start 準不準
    const direct = await p.evaluate(async (u) => { const a = new Audio(u); await new Promise((r) => { window.QUIZ.playSeg(a, 3, 5); a.addEventListener('playing', r, { once: true }); setTimeout(r, 4000); }); const t = a.currentTime; a.pause(); return t; }, encodeURI(AU));
    console.log(`（參考）連線程式直接讀檔、指定從 3 秒播：實際開播位置 ${direct.toFixed(2)} 秒`);
    const hc = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    const host = await hc.newPage(); watch(host, '手機'); await host.goto(CS + 'presenter.html'); await sleep(800);
    await toQ1(p); await sleep(800);
    const re = host.locator('button[data-cmd="replay"], button[data-cmd="mediaPlay"]');
    ok('手機：公布前重播影音按不了', (await re.count()) > 0 && await re.evaluateAll((l) => l.every((b) => b.disabled)), await re.evaluateAll((l) => l.map((b) => b.outerHTML)));
    early = await toReveal(p, '連線程式'); await sleep(500); s = await state(p);
    ok('連線程式模式：公布前沒播、公布後開播（用記憶體裡的檔）', !early.length && s.playing.length === 1 && s.playing[0].tag === 'AUDIO' && s.playing[0].blob, s);
    await sleep(7000);
    ok('播完停住', !(await state(p)).playing.length);
    await host.locator('button[data-cmd="replay"]').first().click(); await sleep(900); s = await state(p);
    ok('手機「↻ 重播影音」可重播', s.playing.length === 1 && s.playing[0].t < 2.5, s);
    await host.locator('button[data-cmd="prev"]').first().click(); await sleep(900);
    ok('手機「上一步」停掉原音', !(await state(p)).playing.length);
    const cut = await p.evaluate(async (u) => { await window.QUIZ.preloadOne(u); const a = window.QUIZ.audioFor(u); await new Promise((r) => { a.addEventListener('playing', r, { once: true }); window.QUIZ.playSeg(a, 3, 4.5); }); const from = a.currentTime; await new Promise((r) => setTimeout(r, 2500)); return { from, to: a.currentTime, paused: a.paused }; }, AU);
    ok('指定 start 3、end 4.5：從 3 秒開播、4.5 秒左右停', cut.from >= 2.9 && cut.from < 3.5 && cut.paused && cut.to >= 4.4 && cut.to < 4.9, cut);
    await proj.ctx.close(); await hc.close();
  } finally { srv.kill(); }

  await browser.close(); server.close();
  ok('console 沒有錯誤', !errors.length, errors.slice(0, 5));
  console.log(`\n通過 ${pass}，失敗 ${fail}`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
