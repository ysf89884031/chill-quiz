// S-5（全面實測第 6 項）選擇題公布：同一選項 3 組以上選時，選項上方的組名標籤要看得出是哪幾組。
// 投影（1920×1080）＋主持人手機＋6 個組手機，透過連線程式真的互傳；每題讓 3～6 組選同一個選項（上排、下排），含圖片選項、帶圖題。
// 量：組名完整（沒有被截、沒被換成組號——10 個字組名放不下時才允許組號）、標籤不互疊、不出畫面、不壓計分板、不蓋題目文字與選項文字。
// 前置：python3 -I server/chill_server.py --no-browser --ip 192.168.1.50 &
// 用法：NODE_PATH=/opt/node-tools/node_modules node tests/舞台師/選擇題組名標籤.js
//   BASE 換網址（或 PORT 換埠）；SHOT 截圖資料夾；LEN=5（預設）或 10（組名字數）；IMG=6 圖片選項改 6 組同選
// 題目只在測試瀏覽器裡改（借一個文字問答關卡放測試題、幫兩題加圖），不改 bank/。
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const { pick, questions, data } = require('./選關');
const sel = pick('文字問答'), HOST_KEY = sel.keys[0];
const BASE = process.env.BASE || `http://localhost:${process.env.PORT || 8800}/`;
const SHOT = process.env.SHOT || path.join(require('os').tmpdir(), 'chill-s5');
const LEN = +process.env.LEN || 5;
const NAMES = LEN === 5 ? ['鏡頭前的你', '一眼認牌隊', '元氣彈小隊', '北極熊小隊', '分數收割機', '亂猜也會中'] : ['超級無敵宇宙紅色小隊', '超級無敵宇宙橘色小隊', '超級無敵宇宙綠色小隊', '超級無敵宇宙藍色小隊', '超級無敵宇宙紫色小隊', '超級無敵宇宙青色小隊'];
fs.mkdirSync(SHOT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0; const errors = [];
const ok = (n, c, x) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined ? '  ' + JSON.stringify(x) : '')); };
async function until(fn, ms = 8000, step = 60) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await sleep(step); } return false; }
// [題號, 說明, 6 組各選第幾個選項]　同一關不能放重複題號（會被去掉），每個情境各用一題
const inRound = new Set(data.rounds.concat(data.freeRounds || []).flatMap((r) => r.ids));   // 只挑關卡裡有的題（素材沒核准的題畫面上不存在）
const usable = (f) => Object.values(questions).filter((q) => inRound.has(q.id)).filter((q) => q.type === 'choice' && q.status !== 'off' && f(q)).map((q) => q.id);
const obj = (v) => v && typeof v === 'object';
const textQ = usable((q) => !q.reveal && !obj(q.question) && q.wrong.every((w) => !obj(w)) && !obj(q.answer));   // 有揭曉影片的題公布時會蓋住標籤，不挑
const imgQ = ['anime-173', ...usable((q) => q.answer && q.answer.mid && q.wrong.every((w) => w.mid) && q.id !== 'anime-173')];   // 圖片選項（素材卡）
const long = textQ.slice().sort((a, b) => String(questions[b].question).length - String(questions[a].question).length);
const SC = [
  [textQ[0], '文字-下排4組', [2, 2, 2, 2, 0, 1]], [textQ[1], '文字-上排3+3組', [0, 0, 0, 1, 1, 1]], [textQ[2], '文字-下排5組', [3, 3, 3, 3, 3, 0]],
  [textQ[3], '文字-上排6組', [0, 0, 0, 0, 0, 0]], [textQ[4], '文字-下排6組', [2, 2, 2, 2, 2, 2]], [long[0], '長題目-上排6組', [1, 1, 1, 1, 1, 1]],
  [textQ[5], '橫圖-6組', [0, 0, 0, 0, 0, 0]], [textQ[6], '直式照片-6組', [1, 1, 1, 1, 1, 1]],
  process.env.IMG === '6' ? [imgQ[0], '圖片選項-6組', [2, 2, 2, 2, 2, 2]] : [imgQ[0], '圖片選項-4組', [0, 0, 0, 0, 1, 1]],   // 題庫關卡裡只有一題圖片選項：IMG=6 換成 6 組同選
].filter((s) => s[0]);
const svg = (w, h) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="#357"/><circle cx="${w / 2}" cy="${h / 2}" r="${Math.min(w, h) / 3}" fill="#fc9"/></svg>`;

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
  const mk = async (w, h, tag) => {
    const c = await browser.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block' });
    await c.route('**/bank/rounds.json*', (r) => { const d = JSON.parse(fs.readFileSync(path.join(ROOT, 'bank/rounds.json'), 'utf8')); d.rounds.find((x) => x.key === HOST_KEY).ids = SC.map((s) => s[0]); r.fulfill({ contentType: 'application/json', body: JSON.stringify(d) }); });
    await c.route(/\/bank\/[a-z]+\.js(\?|$)/, (r) => {
      const file = new URL(r.request().url()).pathname.split('/').pop();
      let s = fs.readFileSync(path.join(ROOT, 'bank', file), 'utf8');
      for (const [id, img] of [[SC[6][0], 't/wide.svg'], [SC[7][0], 't/tall.svg']]) s = s.replace(new RegExp(`("id": "${id}".*?"question": )("(?:[^"\\\\]|\\\\.)*")`), `$1{"text": $2, "image": "${img}"}`);
      r.fulfill({ contentType: 'text/javascript', body: s });
    });
    await c.route('**/t/*.svg', (r) => r.fulfill({ contentType: 'image/svg+xml', body: /tall/.test(r.request().url()) ? svg(900, 1200) : svg(1600, 900) }));
    const p = await c.newPage();
    p.on('pageerror', (e) => errors.push(`[${tag}] pageerror ${e.message}`));
    return p;
  };
  const proj = await mk(1920, 1080, '投影'), host = await mk(390, 844, '主持人'), phones = [];
  const scr = () => proj.evaluate(() => document.getElementById('stage').dataset.screen);
  const phase = () => phones[0].evaluate(() => window.__team.state.phase);
  const where = () => host.evaluate(() => (document.querySelector('#where') || {}).innerText || '');
  await proj.goto(BASE + 'index.html'); await proj.evaluate(() => localStorage.clear()); await proj.reload(); await proj.waitForSelector('[data-act="start"]'); await sleep(500);
  await host.goto(BASE + 'presenter.html'); await sleep(800);
  await host.click('[data-cmd="next"]'); await until(async () => (await scr()) === 'teams'); await sleep(500);
  for (let i = 0; i < 6; i++) { const p = await mk(390, 844, '組' + (i + 1)); await p.goto(BASE + 'team.html'); phones.push(p); await p.waitForSelector(`[data-t="${i}"]`); await p.click(`[data-t="${i}"]`); await sleep(500); }
  await until(() => phones[5].evaluate(() => window.__team.offset !== null)); await sleep(1500);
  for (let i = 0; i < 6; i++) await host.fill(`.tn-in[data-ti="${i}"]`, NAMES[i]);
  await host.evaluate(() => document.activeElement && document.activeElement.blur()); await sleep(600);
  await host.click('[data-cmd="next"]'); await until(async () => (await scr()) === 'pick'); await sleep(500);
  await host.click(`[data-pv="group"][data-id="${sel.group}"]`); await host.click(`[data-gfrom="${HOST_KEY}"]`);
  await until(async () => (await scr()) === 'intro', 20000); await sleep(500);
  await host.keyboard.press('PageDown'); await until(async () => (await scr()) === 'q'); await sleep(800);

  for (let n = 0; n < SC.length; n++) {
    const [, label, picks] = SC[n], tag = `${n + 1} ${label}`;
    for (let i = 0; i < 4 && !new RegExp(`第 ${n + 1} 題`).test(await where()); i++) { await sleep(900); await host.keyboard.press('PageDown'); await sleep(900); }
    if (await proj.evaluate(() => !document.querySelector('#qbody .opt.in'))) { await host.keyboard.press('PageDown'); await sleep(1200); }   // 顯示選項
    await sleep(600);
    await host.waitForSelector('[data-cmd="buzzStart"]', { timeout: 4000 }).catch(() => {});
    if (!(await host.$('[data-cmd="buzzStart"]'))) { ok(tag + '：主持人頁沒有「開始倒數」', false, await host.evaluate(() => document.querySelector('#host').innerText)); break; }
    await host.click('[data-cmd="buzzStart"]');
    if (!(await until(async () => (await phase()) === 'pick'))) { ok(tag + '：進入作答', false, await phase()); break; }
    for (let i = 0; i < 6; i++) await phones[i].evaluate((k) => window.__team.pickAt(k, performance.now() + window.__team.offset), picks[i]);
    await until(() => proj.evaluate(() => !!document.querySelector('.bz-picks')), 9000); await sleep(1800);
    const g = await proj.evaluate(() => {
      const R = (e) => e.getBoundingClientRect(), hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
      const texts = (root) => [...root.querySelectorAll('.q-text, .opt-txt, .opt-key, .opt-mark')].filter((e) => !e.querySelector('img') && +getComputedStyle(e).opacity > 0).flatMap((e) => { const rg = document.createRange(); rg.selectNodeContents(e); return e.classList.contains('opt-key') || e.classList.contains('opt-mark') ? [R(e)] : [...rg.getClientRects()].map((r) => ({ left: r.left, right: r.right, top: r.top + 8, bottom: r.bottom - 8 })); });   // 文字行框上下各留 8px 空白
      const spans = [...document.querySelectorAll('.bz-picks span')], rs = spans.map(R);
      const sb = document.getElementById('scorebar'), top = sb.hidden ? 1080 : R(sb).top, tx = texts(document.getElementById('qbody'));
      return {
        stack: !!document.querySelector('#qbody .stack'),
        groups: [...document.querySelectorAll('.bz-picks')].map((e) => ({ opt: +e.dataset.opt, mode: (e.classList.contains('num') ? '組號' : e.classList.contains('sm') ? '縮字' : '一般') + '×' + new Set([...e.children].map((c) => c.offsetTop)).size + ' 排', names: [...e.children].map((c) => c.textContent), titles: [...e.children].map((c) => c.title) })),
        cut: spans.filter((s) => s.scrollWidth > s.clientWidth + 1).length,
        overlap: rs.filter((a, i) => rs.some((b, j) => j > i && hit(a, b))).length,
        out: rs.filter((r) => r.left < 0 || r.right > 1920 || r.top < 0 || r.bottom > top).length,
        cover: rs.filter((a) => tx.some((b) => hit(a, b))).length,
        hits: spans.flatMap((s) => tx.filter((b) => hit(R(s), b)).map((b) => [s.textContent, Math.round(R(s).top), Math.round(R(s).bottom), '蓋到', Math.round(b.left), Math.round(b.top), Math.round(b.right), Math.round(b.bottom)])).slice(0, 4),
      };
    });
    const want = {}; picks.forEach((k, i) => { (want[k] = want[k] || []).push(NAMES[i]); });
    const right = g.groups.length === Object.keys(want).length && g.groups.every((x) => x.titles.join() === (want[x.opt] || []).join());
    const named = g.groups.every((x) => (/^組號/.test(x.mode) ? LEN > 5 || g.stack : x.names.join() === x.titles.join()));
    ok(`${tag}：組名看得到、不重疊、不出畫面、不蓋文字`, right && named && !g.cut && !g.overlap && !g.out && !g.cover, { stack: g.stack, mode: g.groups.map((x) => x.opt + ':' + x.names.length + ' 組 ' + x.mode), right, named, cut: g.cut, overlap: g.overlap, out: g.out, cover: g.cover, hits: g.cover ? g.hits : undefined });
    await proj.screenshot({ path: path.join(SHOT, `${LEN}字-${n + 1}-${label.replace(/[｜ ＋]/g, '_')}.png`) });
  }
  await browser.close();
  ok('頁面沒有程式錯誤', !errors.length, errors.slice(0, 8));
  console.log(`\n通過 ${pass}，失敗 ${fail}；截圖 ${SHOT}`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
