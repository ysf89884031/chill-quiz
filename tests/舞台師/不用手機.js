// 不用手機（老大 2026-12-31：1/1 活動全部舉手搶答）：倒數、蓋章四個開關預設全部關掉（舊設定、主題設定蓋不回去），關掉時每種題型一直按下一步都能順順公布。
// 投影（1280×720）＋主持人頁＋組手機，透過連線程式真的互傳。假題目與假關卡只放在測試瀏覽器裡（歌詞填空用題庫的 ksong-058），不改 bank/。
// 前置：python3 -I server/chill_server.py --no-browser --ip 127.0.0.1 &
// 用法：NODE_PATH=/opt/node-tools/node_modules BASE=http://127.0.0.1:8800/ node tests/舞台師/不用手機.js [段落 A B C D…]
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const lib = require('./選關'); lib.newDefaults = true;   // 這支要照真的預設（全部關）
const BASE = process.env.BASE || `http://localhost:${process.env.PORT || 8800}/`;
const ROOT = path.join(__dirname, '..', '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [], errors = [];
const ok = (name, cond, extra) => { results.push(!!cond); console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond || extra === undefined ? '' : '  ' + JSON.stringify(extra))); };
async function until(fn, ms = 8000, step = 50) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await sleep(step); } return false; }

const base = (id, o) => Object.assign({ id, level: 1, domain: '生活常識', play: '知識問答', tags: ['#生活'] }, o);
const open = (id, t) => base(id, { type: 'open', question: t, answer: '答案' });
const choice = (id, t) => base(id, { type: 'choice', question: t, answer: '機艙低壓又乾燥', wrong: ['餐盒密封改變氣味', '廚師刻意少放鹽', '高空輻射破壞調味'] });
const order = (id) => base(id, { type: 'order', question: '這四部動畫，依開播先後排出順序', order: ['原子小金剛', '機動戰士鋼彈', '七龍珠', '鬼滅之刃'], hint: '最早的先按' });
const song = (id) => base(id, { type: 'open', play: '猜歌名', question: { text: '這是哪一首歌？', audio: 'bzimg/song.wav' }, answer: '測試歌名' });
const QS = [
  open('cold-901', '世界上最高的山是哪一座？'),
  choice('cold-902', '飛機餐吃起來沒味道，主要原因是什麼？'),
  base('cold-903', { type: 'choice', question: { text: '這段聲音是什麼？', audio: 'bzimg/song.wav' }, answer: '海浪', wrong: ['下雨', '風聲', '車聲'] }),
  base('cold-904', { type: 'truefalse', question: '香蕉是長在「樹」上的水果。', answer: false }),
  order('cold-905'), song('cold-906'), open('cold-907', '一年有幾個月？'),
  open('cold-911', '一週有幾天？'), open('cold-912', '一天有幾小時？'), open('cold-913', '一打是幾個？'), song('cold-914'),
  choice('cold-915', '下列哪一個是飛機餐沒味道的原因？'), choice('cold-916', '飛機上吃東西覺得淡，是因為什麼？'),
  order('cold-917'), choice('cold-918', '高空中的食物味道變淡，原因是？'), open('cold-919', '紅綠燈有幾種顏色？'),
];
const ROUNDS = {
  A: ['cold-901', 'cold-902', 'cold-903', 'cold-904', 'cold-905', 'ksong-058', 'cold-906', 'ksong-080'],
  B: ['cold-911', 'cold-912', 'cold-913', 'cold-914', 'cold-915', 'cold-916', 'cold-917', 'cold-918', 'cold-919'],
};
function wav(sec) {
  const rate = 8000, n = rate * sec, b = Buffer.alloc(44 + n);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate, 28); b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34); b.write('data', 36); b.writeUInt32LE(n, 40);
  for (let i = 0; i < n; i++) b[44 + i] = 128 + Math.round(20 * Math.sin(i / 3));
  return b;
}
async function install(c) {
  await c.route('**/bank/rounds.json*', (r) => {
    const d = JSON.parse(fs.readFileSync(path.join(ROOT, 'bank/rounds.json'), 'utf8'));
    d.freeRounds = Object.keys(ROUNDS).map((k) => ({ key: 'zz-nophone-' + k, name: '不用手機' + k, category: '知識題', topic: '冷知識', ids: ROUNDS[k] })).concat(d.freeRounds || []);
    r.fulfill({ contentType: 'application/json', body: JSON.stringify(d) });
  });
  await c.route(/\/bank\/cold\.js(\?|$)/, (r) => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(ROOT, 'bank/cold.js'), 'utf8') + `\n;window.QUIZ.addQuestions('cold', ${JSON.stringify(QS)});` }));
  await c.route('**/bzimg/*', (r) => r.fulfill({ contentType: 'audio/wav', body: wav(12) }));
}

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
  const want = process.argv.slice(2);
  const on = (k) => !want.length || want.includes(k);
  const mk = async (w, h, tag) => {
    const c = await browser.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block' });
    await install(c);
    const p = await c.newPage();
    p.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource.*404|ERR_ABORTED/.test(m.text() + m.location().url)) errors.push(`[${tag}] ${m.text()}`); });
    p.on('pageerror', (e) => errors.push(`[${tag}] pageerror ${e.message}`));
    return p;
  };

  // 開一場：投影＋主持人頁，settings＝先寫進這台電腦的設定，round＝A／B
  async function game(round, settings, hostSize = [390, 844]) {
    const proj = await mk(1280, 720, '投影'), host = await mk(hostSize[0], hostSize[1], '主持人');
    const G = { proj, host, phones: [] };
    G.scr = () => proj.evaluate(() => document.getElementById('stage').dataset.screen);
    G.revealed = () => proj.evaluate(() => document.getElementById('stage').classList.contains('is-revealed'));
    G.saved = () => proj.evaluate(() => JSON.parse(localStorage.getItem('chillquiz.game')));
    G.qi = async () => (await G.saved()).qi;
    G.scores = async () => (await G.saved()).teams.map((t) => t.score);
    G.press = async (ms = 1200) => { await host.keyboard.press('PageDown'); await sleep(150); G.lastStamp = !!(await G.view()).stamp; await sleep(ms); };
    G.view = () => proj.evaluate(() => {
      const t = document.querySelector('#timer'), bz = document.querySelector('#buzz');
      return { timer: !!t && !t.hidden && !t.classList.contains('bz-hide'), cdn: !!document.querySelector('.bz-cdn'), bz: bz ? bz.innerText.replace(/\s+/g, ' ').trim() : '', stamp: (document.querySelector('.stamp') || {}).innerText || '', flash: (document.querySelector('.flash') || {}).innerText || '' };
    });
    // 按下一步直到公布，回傳按了幾下；中途看到的倒數一併記下來
    G.toReveal = async (max = 6) => {
      let n = 0; G.saw = { timer: false, cdn: false, stamp: false };
      while (!(await G.revealed()) && n < max) { await G.press(1100); n++; const v = await G.view(); G.saw.timer = G.saw.timer || v.timer; G.saw.cdn = G.saw.cdn || v.cdn; G.saw.stamp = G.saw.stamp || !!v.stamp || G.lastStamp; }
      return (await G.revealed()) ? n : -1;
    };
    G.toNext = async () => { const q = await G.qi(); await sleep(500); await G.press(1300); if ((await G.qi()) === q) await G.press(1300); return (await G.qi()) === q + 1; };   // 舉手題沒人加分時，第一下只提醒
    G.join = async (n = 3) => {
      for (let i = 0; i < n; i++) { const p = await mk(390, 844, '組' + (i + 1)); G.phones.push(p); await p.goto(BASE + 'team.html'); await p.waitForSelector(`[data-t="${i}"]`); await p.click(`[data-t="${i}"]`); }
      await until(() => G.phones[n - 1].evaluate(() => window.__team.offset !== null), 5000); await sleep(1500);
    };
    G.leave = async () => { for (const p of G.phones.splice(0)) await p.context().close(); };
    await proj.goto(BASE + 'index.html');
    await proj.evaluate((s) => { localStorage.clear(); if (s) localStorage.setItem('chillquiz.settings', JSON.stringify(s)); }, settings);
    await proj.reload();
    await proj.waitForSelector('[data-act="start"]'); await lib.opened(proj); await sleep(2500);
    await host.goto(BASE + 'presenter.html'); await sleep(900);
    G.start = async () => {
      await proj.click('[data-act="start"]'); await until(async () => (await G.scr()) === 'teams'); await sleep(400);
      await proj.keyboard.press('Enter'); await until(async () => (await G.scr()) === 'pick'); await sleep(500);
      await proj.click('[data-cat="知識題"]'); await sleep(600);
      await proj.click(`[data-single="zz-nophone-${round}"]`);
      await until(async () => (await G.scr()) === 'intro', 30000); await sleep(600);
      await G.press(100); await until(async () => (await G.scr()) === 'q'); await sleep(1500);
    };
    G.end = async () => { await G.leave(); await proj.context().close(); await host.context().close(); };
    return G;
  }
  // 老大電腦上可能存著的舊設定：舊欄位打開、不能公布也打開、主題自訂值全部打開
  const OLD = { global: { countdown: { enabled: true, lockReveal: true, autoReveal: true } }, themes: { cold: { countdown: { enabled: true, answerOn: true, preOn: true, ansRingOn: true, stamp: true, lockReveal: true } } } };
  const ALL_ON = { global: { countdown: { answerOn: true, preOn: true, ansRingOn: true, stamp: true } } };
  const KEYS = ['answerOn', 'preOn', 'ansRingOn', 'stamp'];

  if (on('A')) {
    console.log('\n== A ⚙ 四個開關');
    const G = await game('A', OLD), p = G.proj;
    const eff = await p.evaluate(() => window.QUIZ.effective('cold').countdown);
    ok('舊設定、主題自訂值都打開也蓋不回去：四個都是關', KEYS.every((k) => eff[k] === false), eff);
    await p.keyboard.press('o'); await p.waitForSelector('#f-countdown-answerOn');
    ok('⚙ 四個開關預設都沒勾', (await Promise.all(KEYS.map((k) => p.isChecked('#f-countdown-' + k)))).every((x) => !x));
    for (const k of KEYS) await p.check('#f-countdown-' + k);
    const eff2 = await p.evaluate(() => { const s = window.QUIZ.getSettings(); s.themes = {}; window.QUIZ.setSettings(s); return window.QUIZ.effective('cold').countdown; });
    ok('⚙ 勾起來就打開', KEYS.every((k) => eff2[k] === true), eff2);
    await G.end();
  }

  if (on('B')) {
    console.log('\n== B 預設（全部關）、沒有手機：每種題型一直按下一步就能公布');
    const G = await game('A', OLD); await G.start();
    const names = ['文字搶答', '選擇題', '聽聲音選擇題', '是非題', '排順序', '歌詞填空（歌唱完才按）', '素材搶答（猜歌名）', '歌詞填空（歌沒唱完就按）'];
    for (let i = 0; i < names.length; i++) {
      if (i === 5) { await G.press(1100); await sleep(7000); ok('歌詞填空：歌停了不會自己公布', !(await G.revealed())); }
      if (i === 7) { await G.press(1100); await sleep(300); await G.press(600); ok('歌詞填空：歌沒唱完就按，先停歌顯示空格、不公布', !(await G.revealed()) && await G.proj.evaluate(() => document.getElementById('qbody').classList.contains('j-show'))); }
      const n = await G.toReveal();
      ok(`${names[i]}：再按 ${n} 下公布`, n >= 1 && n <= 2, n);
      ok(`${names[i]}：沒有倒數圈、沒有 3、2、1、沒有蓋章`, !G.saw.timer && !G.saw.cdn && !G.saw.stamp, G.saw);
      const s0 = await G.scores();
      await G.host.click('[data-score="0"][data-sign="1"]'); await sleep(600);
      const s1 = await G.scores();
      ok(`${names[i]}：公布後點組名加分`, s1[0] > s0[0], [s0, s1]);
      if (i < names.length - 1) ok(`${names[i]}：換到下一題`, await G.toNext());
    }
    await G.press(1500);
    ok('最後一題之後進到本關結算', (await G.scr()) === 'result', await G.scr());
    await G.end();
  }

  if (on('C')) {
    console.log('\n== C 打開：3、2、1 和蓋章照舊；只開蓋章：按一下蓋章');
    let G = await game('A', ALL_ON); await G.start();
    await G.press(600);
    ok('全部打開：文字搶答按下一步出現 3、2、1', (await G.view()).cdn, await G.view());
    await G.end();
    G = await game('A', { global: { countdown: { stamp: true } } }); await G.start();
    await G.press(300);
    let v = await G.view();
    ok('只開蓋章：按一下直接蓋「開始搶答！」、沒有 3、2、1', /開始搶答/.test(v.stamp) && !v.cdn, v);
    await G.press(1200);
    ok('只開蓋章：再按一下公布', await G.revealed());
    await G.end();
  }

  if (on('D')) {
    console.log('\n== D 有手機、答題倒數關掉：不限時，全部送出或主持人按下一步收卷');
    const G = await game('B', null); await G.start();
    await G.join(2);
    const phase = () => G.phones[0].evaluate(() => window.__team.state.phase);
    for (let i = 0; i < 4; i++) { await G.toReveal(2); await G.toNext(); }   // 搶答題用手機的流程另有舊測試
    const open = async () => { for (let i = 0; i < 3 && (await phase()) !== 'pick'; i++) await G.press(1100); return (await phase()) === 'pick'; };
    ok('選擇題：手機可以作答', await open(), await phase());
    await G.phones[0].click('[data-k="0"]'); await sleep(9500);
    ok('選擇題：過了 8 秒還沒公布、沒有倒數圈', !(await G.revealed()) && !(await G.view()).timer);
    await G.press(800);
    ok('選擇題：主持人按下一步收卷公布', await G.revealed(), await G.view());
    await G.toNext();
    ok('第二題選擇題可作答', await open());
    for (const p of G.phones) await p.click('[data-k="0"]');
    ok('全部組都選了就自己公布', await until(G.revealed, 4000));
    await G.end();
  }

  if (on('E')) {
    console.log('\n== E 手機橫拿的加分畫面（844×390）');
    const G = await game('A', null, [844, 390]); await G.start();
    const look = () => G.host.evaluate(() => {
      const box = (e) => { const r = e.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; };
      const top = [...document.querySelectorAll('.ls')], cards = document.querySelector('.lcards'), h = document.getElementById('host');
      return { names: top.map((e) => e.querySelector('b').textContent.replace(/ \d+$/, '')), top: JSON.stringify(top.map(box)), cards: JSON.stringify([...document.querySelectorAll('.lcard button')].map(box)),
        ratio: cards ? cards.getBoundingClientRect().height / innerHeight : 0, over: h.scrollHeight > h.clientHeight + 1 || h.scrollWidth > h.clientWidth + 1, q: !!document.querySelector('.qbox') };
    });
    const first = await look();
    ok('上排：上一頁最左、下一頁最右，中間素材播放、重播、提示、更多', first.names.join() === '上一頁,素材播放,重播,提示,更多,下一頁', first.names);
    ok('加分卡片超過畫面 2/3 左右、不用捲動、沒有題目文字', first.ratio > 0.64 && !first.over && !first.q, [first.ratio, first.over, first.q]);
    for (const name of ['文字搶答公布', '選擇題出題', '選擇題公布']) {
      await G.press(1300); if (name === '選擇題出題') await G.press(1300);
      const v = await look();
      ok(`${name}：按鈕位置、大小跟第一題一樣`, v.top === first.top && v.cards === first.cards && !v.over, [v.top, v.cards]);
    }
    const s0 = await G.scores();
    await G.host.click('.lc-plus[data-score="1"]'); await sleep(600);
    const s1 = await G.scores();
    await G.host.click('.lc-minus[data-score="1"]'); await sleep(600);
    const s2 = await G.scores();
    ok('點組名加分、按扣回扣掉', s1[1] > s0[1] && s2[1] === s0[1], [s0, s1, s2]);
    const q0 = await G.qi();
    await G.host.click('.ltop [data-cmd="prev"]'); await sleep(900);
    ok('上一頁照原本行為（回上一題）', (await G.qi()) === q0 - 1, [q0, await G.qi()]);
    await G.host.setViewportSize({ width: 390, height: 844 }); await sleep(600);
    ok('直拿回到原本版面', !(await G.host.$('.lcards')) && !!(await G.host.$('.small')));
    await G.end();
  }

  if (on('F')) {
    console.log('\n== F 筆電主持人視窗大字版');
    for (const size of [[1280, 800], [1920, 1080]]) {
      const G = await game('A', null, size); await G.start();
      const look = () => G.host.evaluate(() => {
        const t = (s) => (document.querySelector(s) || {}).textContent || '', h = document.getElementById('host'), card = document.querySelector('.qa');
        const over = [h, ...document.querySelectorAll('#host .col')].some((e) => e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1);
        const cr = card && card.getBoundingClientRect(), inner = card ? [...card.querySelectorAll('p, li, .qa-a')] : [];
        const inCard = inner.every((e) => { const r = e.getBoundingClientRect(); return r.top >= cr.top - 1 && r.bottom <= cr.bottom + 1 && r.right <= cr.right + 1 && e.scrollWidth <= e.clientWidth + 1; });
        return { a: t('.qa-a'), q: t('.qa-q'), opts: [...document.querySelectorAll('.qa-opts li span')].map((e) => e.textContent), right: [...document.querySelectorAll('.qa-opts li.right span')].map((e) => e.textContent),
          boxes: document.querySelectorAll('.col-info .qbox, .col-info .gold').length, over, inCard, w: Math.round(h.getBoundingClientRect().width), fs: card ? parseFloat(getComputedStyle(card.firstElementChild).fontSize) : 0 };
      });
      const tag = size.join('×');
      let v = await look();
      ok(`${tag} 搶答題：一張卡片，題目在上、答案在下，占滿寬度、不超出`, v.boxes === 1 && /答案/.test(v.a) && /世界上最高/.test(v.q) && v.w === size[0] && !v.over && v.inCard && v.fs >= 45, v);
      await G.host.click('.small [data-cmd="tip"]'); await sleep(900);
      ok(`${tag} 筆電按提示，投影出現提示`, await G.proj.evaluate(() => !document.getElementById('tipbox').hidden));
      const nextQ = async () => { await G.toReveal(); await G.toNext(); await sleep(400); };
      await G.press(1300); await G.toNext(); await sleep(400);
      const choiceOk = (v) => v.boxes === 1 && v.opts.length === 4 && v.right.join() === '機艙低壓又乾燥' && !v.a && !v.over && v.inCard && v.fs >= 30;
      v = await look();
      ok(`${tag} 選擇題：投影還沒出選項就看得到 4 個，正確的框起來、不另寫答案`, choiceOk(v), v);
      await G.toReveal(); await sleep(400);
      v = await look();
      ok(`${tag} 選擇題公布後卡片照樣在`, choiceOk(v), v);
      await G.toNext(); await nextQ(); await sleep(400);
      v = await look();
      ok(`${tag} 是非題：○／✕ 框出正確的`, v.boxes === 1 && v.opts.join() === '對,錯' && v.right.join() === '錯' && !v.a && v.inCard, v);
      await nextQ();
      v = await look();
      ok(`${tag} 排順序：直接照正確順序列出`, v.boxes === 1 && v.opts.join() === '原子小金剛,機動戰士鋼彈,七龍珠,鬼滅之刃' && !v.a && !v.over && v.inCard, v);
      await G.host.evaluate(() => {});
      await G.end();
    }
  }

  ok('沒有程式錯誤', !errors.length, errors);
  console.log(`\n通過 ${results.filter(Boolean).length}／失敗 ${results.filter((x) => !x).length}`);
  await browser.close();
  process.exit(results.every(Boolean) ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(2); });
