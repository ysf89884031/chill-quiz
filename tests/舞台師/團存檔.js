// F-09 團存檔（2026-12-25 老大「像玩遊戲，從記錄檔開始」）：選存檔、新增、換、改名、清紀錄、刪除與復原、匯出匯入、玩完記錄、
// 避開玩過的關卡與素材、題組遞補、題庫用完、主持人手機、連線程式的檔案存檔、舊資料轉換、重新整理後保留。
// 本檔自己開連線程式（兩個埠、家目錄用暫存資料夾，不碰真的 ~/CHILL-quiz），結束時只關自己開的。
// 用法：NODE_PATH=/opt/node-tools/node_modules node tests/舞台師/團存檔.js [段落…]   （PORT 第一個埠，預設 8823，另用 PORT+1；SHOT 截圖資料夾）
const { chromium } = require('playwright');
const lib = require('./選關'); lib.autoSave = false;   // 這支自己操作選存檔畫面
const fs = require('fs'), path = require('path'), os = require('os');
const { spawn } = require('child_process');
const ROOT = path.join(__dirname, '..', '..');
const PORT = +(process.env.PORT || 8823);
const HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'chill-save-'));
const FILE = path.join(HOME, 'CHILL-quiz', '團存檔.json');
const SHOT = process.env.SHOT || '';
if (SHOT) fs.mkdirSync(SHOT, { recursive: true });
const base = (port = PORT) => `http://localhost:${port}/`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [], errors = [], servers = [];
const ok = (name, cond, extra) => { results.push(!!cond); console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? '  ' + JSON.stringify(extra) : '')); };
const LAUNCH = `import builtins, importlib.util, sys
repo, port = sys.argv[1], int(sys.argv[2])
spec = importlib.util.spec_from_file_location('chill_server', repo + '/server/chill_server.py')
m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
m.range = lambda a, b: builtins.range(port, port + 1) if (a, b) == (8800, 8811) else builtins.range(a, b)
sys.argv = ['chill_server.py', '--no-browser', '--ip', '127.0.0.1', '--site', repo]
m.main()`;
function serve(port) { const s = spawn('python3', ['-I', '-c', LAUNCH, ROOT, String(port)], { env: Object.assign({}, process.env, { HOME }), stdio: 'ignore' }); servers.push(s); return s; }
async function until(fn, ms = 15000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await sleep(100); } return false; }
let browser;
process.env.LC_ALL = 'C.UTF-8';   // 下載檔名有中文
function watch(p, tag) {
  p.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource.*(404|415)|ERR_ABORTED/.test(m.text() + m.location().url)) errors.push(`[${tag}] ${m.text()}`); });
  p.on('pageerror', (e) => errors.push(`[${tag}] pageerror ${e.message}`));
}
const open_ = [];
const CHASE_ON = () => { if (!localStorage.getItem('chillquiz.settings')) localStorage.setItem('chillquiz.settings', JSON.stringify({ global: { chase: { on: true } } })); };   // 追分 ⚙ 預設關（老大 12-27），測試先打開
async function ctx(w = 1920, h = 1080) { const c = await browser.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block', acceptDownloads: true }); await c.addInitScript(CHASE_ON); open_.push(c); return c; }
const fresh = () => fs.rmSync(path.join(HOME, 'CHILL-quiz'), { recursive: true, force: true });
async function open(c, port, tag = '投影') { const p = await c.newPage(); watch(p, tag); await p.goto(base(port) + 'index.html'); await lib.opened(p); await sleep(700); return p; }
const reload = async (p) => { await p.reload(); await lib.opened(p); await sleep(700); };
const scr = (p) => p.evaluate(() => document.getElementById('stage').dataset.screen);
const is = (p, s, ms) => until(async () => (await scr(p)) === s, ms);
const store = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('chillquiz.saves') || 'null'));
const G = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('chillquiz.game') || 'null'));
const saveOf = async (p, name) => ((await store(p)) || { saves: [] }).saves.find((s) => s.name === name);
const names = async (p) => ((await store(p)) || { saves: [] }).saves.map((s) => s.name);
const text = (p, sel) => p.evaluate((s) => (document.querySelector(s) || {}).innerText || '', sel);
const count = (p, sel) => p.locator(sel).count();
const click = async (p, sel, ms = 500) => { await p.click(sel); await sleep(ms); };
const key = async (p, k, ms = 350) => { await p.keyboard.press(k); await sleep(ms); };
const shot = async (p, n) => { if (!SHOT) return; await sleep(700); await p.screenshot({ path: path.join(SHOT, n + '.png') }); };
const disabled = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); return !!e && e.disabled; }, sel);
async function newSave(p, name) { await click(p, '[data-sv="new"]', 300); await p.fill('#sv-name', name); await p.keyboard.press('Enter'); await sleep(800); }
const useSave = async (p, name) => { const s = await saveOf(p, name); await click(p, `button[data-sv="use:${s.id}"]`, 800); };
async function toPick(p) { if ((await scr(p)) === 'title') await click(p, '[data-act="start"]', 700); if ((await scr(p)) === 'teams') await click(p, '[data-act="teamsdone"]', 900); return is(p, 'pick'); }
// 目前這一關一路按 → 到結算（stop＝公布幾題後停住）
async function play(p, stop) {
  let n = 0, last = '';
  for (let i = 0; i < 200; i++) {
    const st = await p.evaluate(() => ({ s: document.getElementById('stage').dataset.screen, r: document.getElementById('stage').classList.contains('is-revealed'), no: (document.querySelector('.q-no') || {}).textContent || '' }));
    if (st.s === 'result') return n;
    if (st.s === 'q' && st.r && st.no !== last) { last = st.no; n++; if (stop && n >= stop) return n; }
    await p.keyboard.press(st.s === 'q' && !st.r ? 'Shift+T' : 'Shift');
    await p.keyboard.press('ArrowRight'); await sleep(st.s === 'loading' ? 500 : 130);
  }
  return n;
}
// 某個題組現在的 10 關（展開頁）：[{key, done, tag, was}]
const cards = (p) => p.$$eval('.lv-card', (l) => l.map((c) => ({ key: c.dataset.from || c.dataset.single, done: c.disabled, tag: (c.querySelector('.lv-done') || {}).textContent || '', was: (c.querySelector('.lv-was') || {}).textContent || '' })));
// 把紀錄直接寫進目前的存檔（世代 +1，檔案合併時以這份為準），重新整理後選回同一個存檔
async function seed(p, name, data, go = true) {
  await p.evaluate(([name, data]) => {
    const d = JSON.parse(localStorage.getItem('chillquiz.saves')), s = d.saves.find((x) => x.name === name), t = new Date().toISOString();
    s.gen++; s.rounds = {}; s.qs = {}; s.assets = {};
    Object.entries(data.rounds || {}).forEach(([k, v]) => { s.rounds[k] = v || t; });
    (data.qs || []).forEach((k) => { s.qs[k] = t; });
    (data.assets || []).forEach((k) => { s.assets[k] = t; });
    s.last = t; localStorage.setItem('chillquiz.saves', JSON.stringify(d)); localStorage.removeItem('chillquiz.game');
  }, [name, data]);
  await reload(p);
  if (go) { await useSave(p, name); await toPick(p); }
}
// 分類清單裡代表某一關的卡（題組版與單玩版是同一關時清單只列一次，key 可能是單玩版）
const listKey = (p, key) => p.evaluate((key) => {
  const Q = window.QUIZ, ids = new Set(Q.findRound(key).ids), name = Q.findRound(key).name, shown = [...document.querySelectorAll('[data-single]')].map((x) => x.dataset.single);
  return shown.includes(key) ? key : shown.find((k) => { const r = Q.findRound(k); return r.name === name || r.ids.filter((i) => ids.has(i)).length * 2 >= Math.min(ids.size, r.ids.length); });
}, key);
const groupKeys = (i) => lib.data.groups[i].rounds.filter((k) => k !== 'demo');

const PARTS = {};
PARTS['新增選換改名'] = async () => {
  fresh();
  const c = await ctx(), p = await open(c);
  ok('開頁先到選存檔畫面', (await scr(p)) === 'saves' && (await count(p, '.sv.new')) === 1 && (await count(p, '[data-act="start"]')) === 0);
  await key(p, 'ArrowRight', 1200); ok('沒有存檔時按 → 不會亂跑', (await scr(p)) === 'saves');
  await newSave(p, '新傳');
  ok('新增「新傳」→ 開始頁、顯示目前存檔', (await scr(p)) === 'title' && /目前存檔\s*新傳/.test(await text(p, '.sv-head')), await text(p, '.sv-head'));
  ok('分類卡寫「剩 N／M 關」', /剩 \d+／\d+ 關/.test(await text(p, '.title-rounds')), await text(p, '.title-rounds'));
  await shot(p, 'c1_開始頁');
  await reload(p);
  ok('重新整理：回選存檔、存檔還在', (await scr(p)) === 'saves' && (await names(p)).join() === '新傳');
  await key(p, 'Enter', 800); ok('Enter 選目前框住的存檔', (await scr(p)) === 'title');
  await click(p, '.sv-head [data-sv="switch"]');
  ok('換存檔 → 選存檔畫面（有返回）', (await scr(p)) === 'saves' && (await count(p, '[data-sv="back"]')) === 1);
  await key(p, 'Escape', 600); ok('Esc 回原本畫面', (await scr(p)) === 'title');
  await click(p, '.sv-head [data-sv="switch"]'); await newSave(p, '業務部');
  ok('在換存檔畫面新增第二個', (await names(p)).join() === '新傳,業務部' && /業務部/.test(await text(p, '.sv-head')));
  await click(p, '.sv-head [data-sv="switch"]'); await newSave(p, '業務部');
  ok('同名不重複建立，直接用原本的', (await names(p)).length === 2);
  await click(p, '.sv-head [data-sv="switch"]'); await useSave(p, '新傳');
  ok('換回新傳', /新傳/.test(await text(p, '.sv-head')));
  await click(p, '.sv-head [data-sv="switch"]'); await click(p, '[data-sv="manage"]');
  const id = (await saveOf(p, '業務部')).id;
  await click(p, `[data-sv="rename:${id}"]`, 300); await p.fill('#sv-name', '新傳'); await p.keyboard.press('Enter'); await sleep(400);
  ok('改成已有的名稱：不准', (await names(p)).join() === '新傳,業務部' && /同名/.test(await text(p, '#flash')));
  await p.fill('#sv-name', '業務部<二>'); await p.keyboard.press('Enter'); await sleep(500);
  ok('改名（特殊字元照字面顯示）', (await names(p)).join() === '新傳,業務部<二>' && /業務部<二>/.test(await text(p, '.sv-rows')));
  ok('連線程式模式：檔案裡有兩個存檔', fs.existsSync(FILE) && JSON.parse(fs.readFileSync(FILE, 'utf8')).saves.map((s) => s.name).join() === '新傳,業務部<二>');
  ok('畫面註明寫在這台電腦的檔案', /團存檔\.json/.test(await text(p, '.sv-where')));
  await c.close();
};

PARTS['玩完記錄'] = async () => {
  fresh();
  const c = await ctx(), p = await open(c);
  await newSave(p, '新傳'); await toPick(p);
  ok('沒玩過的題組有「這團沒玩過」', (await count(p, '.pc-tag.new')) === 5);
  const g = groupKeys(0);
  await click(p, '[data-group="0"]', 300); ok('開始第 1 個題組', await is(p, 'intro', 40000));
  await key(p, 'Digit1');
  const n = await play(p);
  let s = await saveOf(p, '新傳');
  ok('打完第 1 關：記下關卡、題目、素材、日期', n === 10 && !!s.rounds[g[0]] && Object.keys(s.qs).length === 10 && /^\d{4}-\d\d-\d\dT/.test(s.rounds[g[0]]), { n, rounds: Object.keys(s.rounds), qs: Object.keys(s.qs).length, assets: Object.keys(s.assets).length });
  const before = Object.keys(s.qs).length;
  await key(p, 'z'); await key(p, 'ArrowLeft'); await key(p, 'ArrowLeft');
  s = await saveOf(p, '新傳');
  ok('↶ 復原分數、← 退回題目：出過的紀錄照留', Object.keys(s.qs).length === before && !!s.rounds[g[0]]);
  // 中途離開第 2 關
  await p.evaluate(() => { location.hash = ''; });
  await key(p, 'q', 400); await key(p, 'q', 600);
  if ((await scr(p)) === 'menu') await click(p, '[data-act="pickedit"]');
  ok('回選題組頁：這個題組剩 9 關', /剩 9 關沒玩/.test(await text(p, '.pc-group:nth-child(1) .pc-tag')), await text(p, '.pc-group:nth-child(1)'));
  await shot(p, 'c2_選題組_剩9關');
  await click(p, '[data-expand="0"]');
  let l = await cards(p);
  ok('展開頁：剛打完的那關變灰、標「新傳玩過」', l[0].done && l[0].tag === '新傳玩過' && l.filter((x) => x.done).length === 1, l.slice(0, 2));
  await shot(p, 'c3_展開_玩過變灰');
  await click(p, `[data-from="${g[1]}"]`, 300); await is(p, 'intro', 40000);
  ok('打第 2 關 3 題就離開', (await play(p, 3)) === 3);
  const ids10 = (await G(p)).set.ids.join();
  await key(p, 'q', 400); await key(p, 'q', 600);
  s = await saveOf(p, '新傳');
  ok('中途離開：3 題記下、關卡不算玩過', Object.keys(s.qs).length === before + 3 && !s.rounds[g[1]], { qs: Object.keys(s.qs).length });
  if ((await scr(p)) === 'menu') await click(p, '[data-act="pickedit"]');
  await click(p, '[data-group="0"]', 300); await is(p, 'intro', 40000);
  ok('同一場再進第 2 關：照舊 10 題', (await G(p)).set.ids.join() === ids10 && (await G(p)).set.round.key === g[1]);
  // 下一次活動
  await reload(p); ok('重新整理：紀錄保留', (await saveOf(p, '新傳')).rounds[g[0]] !== undefined);
  await useSave(p, '新傳');
  ok('開始頁：有「繼續上次的比賽」、玩過 1 關', (await count(p, '[data-act="resume"]')) === 1 && /玩過 1 關/.test(await text(p, '.sv-head')));
  await click(p, '[data-act="start"]'); await toPick(p);
  ok('下一次活動：題組卡標遞補', /剩 9 關沒玩，1 關遞補/.test(await text(p, '.pc-group:nth-child(1) .pc-tag')), await text(p, '.pc-group:nth-child(1) .pc-tag'));
  await click(p, '[data-expand="0"]');
  l = await cards(p);
  ok('玩過的那關換成沒玩過的（註明原本那關玩過）', l[0].key !== g[0] && l[0].tag === '遞補' && l[0].was === '原本那關新傳玩過' && !l.some((x) => x.done), l.slice(0, 2));
  const info = await p.evaluate(([a, b]) => [a, b].map((k) => { const r = window.QUIZ.findRound(k); return [r.category, window.QUIZ.roundQs(r)[0].play]; }), [g[0], l[0].key]);
  ok('遞補的是同分類同玩法', info[0].join() === info[1].join(), info);
  await shot(p, 'c3b_展開_遞補');
  await click(p, `[data-from="${g[1]}"]`, 300); await is(p, 'intro', 40000);
  const set = (await G(p)).set;
  ok('打到一半的第 2 關：只出還沒公布過的 7 題', set.round.key === g[1] && set.ids.length === 7 && !set.ids.some((i) => s.qs[i]), set.ids);
  ok('片頭題數照實際', /共 7 題/.test(await text(p, '.intro-rules')));
  await c.close();
};

PARTS['避開素材'] = async () => {
  fresh();
  const c = await ctx(), p = await open(c);
  await newSave(p, '素材團'); await toPick(p);
  // 找一關歌曲題，和它的素材卡
  const t = await p.evaluate((key) => {
    const Q = window.QUIZ, r = Q.findRound(key), qs = Q.roundQs(r), q = qs.find((x) => x.mid && (x.question || {}).audio);
    return { key: r.key, id: q && q.id, mid: q && q.mid, audio: q && q.question.audio, n: qs.length };
  }, lib.most('猜歌名'));
  const startSingle = async () => { await click(p, '[data-cat="音樂題"]'); await click(p, `[data-single="${t.key}"]`, 300); await is(p, 'intro', 40000); return (await G(p)).set.ids; };
  for (const [label, assets] of [['素材卡編號', ['mid:' + t.mid]], ['音檔路徑', [t.audio]]]) {
    await seed(p, '素材團', { assets });
    const ids = await startSingle();
    ok(`玩過的${label}：用到它的題目跳過、其他照出`, ids.length === t.n - 1 && !ids.includes(t.id), { n: ids.length });
  }
  // 同一首歌（歌名相同、不同素材卡與檔案）
  const song = await p.evaluate((id) => /〈([^〉]+)〉/.exec([window.QUIZ.findQ(id).answer.text || window.QUIZ.findQ(id).answer, window.QUIZ.findQ(id).note].join(' '))[1], t.id);
  await seed(p, '素材團', { assets: ['song:' + song.replace(/\s/g, '').toLowerCase()] });
  const ids2 = await startSingle();
  ok('同一首歌（歌名）也跳過', !ids2.includes(t.id), { song });
  // 記錄時三種鍵都有
  await seed(p, '素材團', {});
  await startSingle(); await play(p, 1);
  const a = Object.keys((await saveOf(p, '素材團')).assets);
  ok('公布一題：記下檔案、素材卡、歌名', a.some((x) => x.startsWith('assets/')) && a.some((x) => x.startsWith('mid:M-')) && a.some((x) => x.startsWith('song:')), a);
  // 整關素材都出現過＝整關當玩過
  const all = await p.evaluate((k) => window.QUIZ.roundQs(window.QUIZ.findRound(k)).map((q) => q.id), t.key);
  await seed(p, '素材團', { qs: all });
  await click(p, '[data-cat="音樂題"]');
  ok('整關沒題可出＝當玩過（灰色）', await disabled(p, `[data-single="${t.key}"]`));
  // 系列主題曲出現過：不播背景音樂
  const ser = await p.evaluate(() => { const Q = window.QUIZ; const r = Q.rounds.find((x) => x.key === 'KN'); return { key: r.key, song: Q.seriesMat(r).audio }; });
  await seed(p, '素材團', { assets: [ser.song] });
  await click(p, '[data-cat="系列關卡"]'); await click(p, `[data-single="${ser.key}"]`, 300); await is(p, 'intro', 40000);
  await key(p, 'ArrowRight', 900); await key(p, 'ArrowRight', 900); await key(p, 'Shift+T'); await key(p, 'ArrowRight', 900); await key(p, 'ArrowRight', 1200);
  ok('系列主題曲玩過：整關不播背景音樂', (await p.evaluate(() => window.QUIZ.bgmState())) === null && (await G(p)).nobgm[ser.key] === true, await p.evaluate(() => window.QUIZ.bgmState()));
  await c.close();
};

PARTS['遞補與追分'] = async () => {
  fresh();
  const c = await ctx(), p = await open(c);
  await newSave(p, '遞補團');
  const g = groupKeys(0), chase = lib.data.groups[0].chase - 1;
  // added 新的優先：把同分類同玩法、清單最後面的一關標成最新
  await toPick(p); await click(p, '[data-cat="知識題"]');
  const newest = { keys: await p.evaluate((used) => {
    const Q = window.QUIZ, r = Q.findRound(used[0]), play = Q.roundQs(r)[0].play;
    const same = (a, b) => a.ids.filter((i) => b.ids.includes(i)).length * 2 >= Math.min(a.ids.length, b.ids.length);
    return [...document.querySelectorAll('[data-single]')].map((x) => Q.findRound(x.dataset.single)).filter((x) => Q.roundQs(x)[0].play === play && !used.some((k) => same(Q.findRound(k), x))).map((x) => x.key);
  }, g) };
  const last = newest.keys[newest.keys.length - 1];
  await click(p, '[data-act="pickback"]');
  const newAdded = async (rounds) => {
    await seed(p, '遞補團', { rounds }, false);
    await p.evaluate((k) => { window.QUIZ.freeRounds.find((r) => r.key === k).added = '2026-12-30'; }, last);
    await useSave(p, '遞補團'); await toPick(p); await click(p, '[data-expand="0"]');
    return cards(p);
  };
  let l = await newAdded({ [g[0]]: '' });
  ok('一般位置：沒玩過的裡面 added 新的優先', l[0].key === last, { got: l[0].key, want: last, list: newest.keys });
  const kinds = (k) => p.evaluate((k) => [...new Set(window.QUIZ.roundQs(window.QUIZ.findRound(k)).map((q) => q.type))], k);
  const together = async (k) => (await kinds(k)).every((t) => ['choice', 'truefalse', 'order'].includes(t));
  // 追分位置只收整關「所有人一起回答」的關卡（2026-12-28 題庫重排後，同玩法最後一關不一定符合）：改挑清單裡最後一個符合的
  let lastT = '';
  for (const k of newest.keys) if (await together(k)) lastT = k;
  if (!lastT) { const pool = await p.evaluate((used) => window.QUIZ.freeRounds.filter((r) => !used.includes(r.key)).map((r) => r.key), g); for (const k of pool) if (await together(k)) lastT = k; }
  await seed(p, '遞補團', { rounds: { [g[0]]: '', [g[chase]]: '' } }, false);
  await p.evaluate((k) => { window.QUIZ.freeRounds.find((r) => r.key === k).added = '2026-12-30'; }, lastT || last);
  await useSave(p, '遞補團'); await toPick(p); await click(p, '[data-expand="0"]');
  l = await cards(p);
  if (lastT) ok('追分位置先挑：added 新的排到追分關', l[chase].key === lastT && l[0].key !== lastT, { chase: l[chase].key, first: l[0].key, want: lastT });
  else console.log('略過：同玩法清單沒有整關一起回答的關卡', newest.keys);
  ok('追分關位置：遞補整關「所有人一起回答」的關卡（不限系列、分類）', l[chase].key !== g[chase] && (await together(l[chase].key)) && l[chase].tag === '遞補', [l[chase].key, await kinds(l[chase].key)]);
  ok('十關不重複', new Set(l.map((x) => x.key)).size === 10);
  // 打到第 6 關：遞補後的系列關卡照樣是追分關
  await click(p, `[data-from="${l[chase].key}"]`, 300); await is(p, 'intro', 40000);
  await p.evaluate(() => { const g = JSON.parse(localStorage.getItem('chillquiz.game')); g.teams.forEach((t, i) => { t.score = [20, 18, 16, 2][i] || 0; }); localStorage.setItem('chillquiz.game', JSON.stringify(g)); });
  await reload(p); await useSave(p, '遞補團'); await click(p, '[data-act="resume"]', 900);
  await key(p, 'q', 600);
  if ((await scr(p)) === 'menu') await p.$eval(`[data-play="round:${l[chase].key}"]`, (b) => b.click());
  await sleep(900);
  ok('遞補的第 6 關照追分規則（落後組上場）', /追分關卡/.test(await text(p, '.intro')), await text(p, '.intro'));
  // 追分關跳過玩過的題目後不到 8 題：照實際題數追分，不換關
  await seed(p, '遞補團', { rounds: { [g[0]]: '', [g[chase]]: '' } }, false);   // 先用同一個紀錄狀態查出這次遞補到哪一關
  await useSave(p, '遞補團'); await toPick(p); await click(p, '[data-expand="0"]');
  const sub6 = (await cards(p))[chase].key;
  const some = await p.evaluate((k) => window.QUIZ.roundQs(window.QUIZ.findRound(k)).slice(0, 4).map((q) => q.id), sub6);
  await seed(p, '遞補團', { rounds: { [g[0]]: '', [g[chase]]: '' }, qs: some }, false);
  await useSave(p, '遞補團'); await toPick(p); await click(p, '[data-expand="0"]');
  l = await cards(p);
  await click(p, `[data-from="${l[chase].key}"]`, 300); await is(p, 'intro', 40000);
  await p.keyboard.press('q'); await sleep(600);
  for (const [k, n] of [['1', 20], ['2', 18], ['3', 16], ['4', 2]]) for (let i = 0; i < n; i++) await p.keyboard.press('Digit' + k);
  await sleep(500);
  await p.$eval(`[data-play="round:${l[chase].key}"]`, (b) => b.click()); await sleep(900);
  let gm = await G(p);
  ok('追分關剩不到 8 題：照樣追分、題數照實際', gm.chase && gm.chase.kind === 'on' && gm.set.ids.length < 8 && gm.chase.n === gm.set.ids.length, { n: gm.set.ids.length, chase: gm.chase && [gm.chase.kind, gm.chase.n] });
  // 一起答的關卡全部玩過：拿最久以前玩過的同類關卡
  const pool = await p.evaluate(() => window.QUIZ.rounds.concat(window.QUIZ.freeRounds).filter((r) => !r.hidden && window.QUIZ.roundQs(r).every((q) => ['choice', 'truefalse', 'order'].includes(q.type))).map((r) => r.key));
  await seed(p, '遞補團', { rounds: Object.fromEntries(pool.concat(g[chase]).map((k) => [k, '2026-12-20T00:00:00.000Z'])) });
  await click(p, '[data-expand="0"]');
  l = await cards(p);
  ok('沒有沒玩過的同類關卡：重玩最久以前的同類關卡', l[chase].tag === '重玩' && (await together(l[chase].key)), [l[chase].key, l[chase].tag]);
  await click(p, '[data-act="pickback"]');
  // 整組原本的 10 關都玩過：變灰不能按
  await seed(p, '遞補團', { rounds: Object.fromEntries(g.map((k) => [k, ''])) });
  ok('整組玩過：標籤「全部玩過了」、展開與開始都不能按', /全部玩過了/.test(await text(p, '.pc-group:nth-child(1) .pc-tag')) && await disabled(p, '[data-group="0"]') && await disabled(p, '[data-expand="0"]'));
  await shot(p, 'c2b_整組玩過變灰');
  await c.close();
};

PARTS['追分關排順序'] = async () => {
  fresh();
  const c = await ctx(), p = await open(c);
  await newSave(p, '排序團');
  const chaseKey = groupKeys(0)[lib.data.groups[0].chase - 1];
  // 只在這個分頁裡：把第 1 個題組的第 6 關換成兩題排順序
  await p.evaluate((key) => {
    const Q = window.QUIZ, base = { type: 'order', domain: '影視動漫', play: '知識問答', level: 1, tags: [] };
    Q.bank.cold.push(Object.assign({ id: 'cold-901', question: '由小到大排出順序', order: ['螞蟻', '貓', '馬', '鯨魚'] }, base), Object.assign({ id: 'cold-902', question: '依先後排出順序', order: ['甲', '乙', '丙', '丁'] }, base));
    const i = Q.rounds.findIndex((r) => r.key === key);
    Q.rounds[i] = Object.assign({}, Q.rounds[i], { series: false, song: null, override: {}, ids: ['cold-901', 'cold-902'], scoring: { fixed: 1 } });
  }, chaseKey);
  const phones = [];
  await toPick(p);
  for (let i = 0; i < 4; i++) { const hc = await ctx(390, 844), h = await hc.newPage(); watch(h, '組' + (i + 1)); await h.goto(base() + 'team.html'); await h.waitForSelector(`[data-t="${i}"]`); await h.click(`[data-t="${i}"]`); phones.push(h); }
  await sleep(1500);
  await click(p, '[data-group="0"]', 300); await is(p, 'intro', 40000);
  await p.keyboard.press('q'); await sleep(600);
  for (const [k, n] of [['1', 20], ['2', 18], ['3', 8], ['4', 2]]) for (let i = 0; i < n; i++) await p.keyboard.press('Digit' + k);
  await sleep(500);
  await p.$eval(`[data-play="round:${chaseKey}"]`, (b) => b.click()); await sleep(900);
  ok('排順序關當追分關：公布畫面寫排順序的作答方式', (await G(p)).chase.kind === 'on' && (await key(p, 'ArrowRight', 900), /排順序：上場組一起作答，全部排對才算/.test(await text(p, '.intro'))), await text(p, '.intro'));
  await key(p, 'ArrowRight', 1200);   // 進第 1 題
  await key(p, 'ArrowRight', 800);    // 出 4 個選項
  await key(p, 'ArrowRight', 800);    // 開始作答（2026-12-26 作答方式定案）
  ok('上場組手機出現排順序按鈕', await until(async () => (await count(phones[2], '[data-od]:not([disabled])')) >= 4 && (await count(phones[3], '[data-od]:not([disabled])')) >= 4));
  ok('旁觀組手機不能作答', (await count(phones[0], '[data-od]')) === 0 && (await count(phones[1], '[data-od]')) === 0, await text(phones[0], 'body'));
  const lay = await p.$$eval('#qbody .opt', (l) => l.map((o) => +o.dataset.oi));
  for (const [i, order] of [[2, [0, 1, 2, 3]], [3, [3, 2, 1, 0]]]) {
    for (const v of order) await phones[i].locator(`[data-od="${lay.indexOf(v)}"]`).dispatchEvent('pointerdown');
    await phones[i].locator('[data-od="send"]').dispatchEvent('pointerdown');
  }
  ok('時間到公布', await until(async () => p.evaluate(() => document.getElementById('stage').classList.contains('is-revealed')), 40000));
  await sleep(900);
  const gm = await G(p);
  ok('只有全部排對的上場組記答對、總分不變', gm.chase.res[0].join() === '2' && gm.teams.map((t) => t.score).join() === '20,18,8,2', { res: gm.chase.res, s: gm.teams.map((t) => t.score) });
  ok('結果卡：只有上場組、寫「記 1 題」、沒有「+0」', (await count(p, '.od-card')) === 2 && /記 1 題/.test(await text(p, '.od-foot')) && !/\+0/.test(await text(p, '.od-foot')), await text(p, '.od-foot'));
  ok('上場組手機寫「記 1 題」', /記 1 題/.test(await text(phones[2], '#body')), await text(phones[2], '#body'));
  ok('排順序題記進存檔', !!(await saveOf(p, '排序團')).qs['cold-901']);
};

PARTS['題庫用完'] = async () => {
  fresh();
  const c = await ctx(), p = await open(c);
  await newSave(p, '老團');
  // 全部單玩清單的 key（分類列表）
  await toPick(p);
  const keys = [];
  for (const cat of await p.$$eval('[data-cat]', (l) => l.map((x) => x.dataset.cat))) { await click(p, `[data-cat="${cat}"]`, 300); keys.push(...(await cards(p)).map((x) => x.key)); await click(p, '[data-act="pickback"]', 300); }
  ok('單玩清單總關卡數', keys.length >= 50, keys.length);
  await seed(p, '老團', { rounds: Object.fromEntries(keys.slice(0, -5).map((k) => [k, ''])) }, false);
  ok('存檔卡提醒「剩不到一組」', /剩不到一組題組/.test(await text(p, '.sv')), await text(p, '.sv'));
  // 全部玩過；其中一個知識題關卡是最久以前玩的
  const know = await p.evaluate((keys) => keys.filter((k) => (window.QUIZ.findRound(k) || {}).category === '知識題'), keys);
  const rounds = Object.fromEntries(keys.map((k) => [k, '2026-12-20T00:00:00.000Z']));
  rounds[know[3]] = '2026-10-01T00:00:00.000Z';
  await seed(p, '老團', { rounds }, false);
  ok('存檔卡「這團全部玩過了」', /這團全部玩過了/.test(await text(p, '.sv')));
  await shot(p, 'e1_存檔卡_全部玩過');
  await useSave(p, '老團'); await toPick(p);
  ok('選題組頁提示「這團全部玩過了」＋重玩鈕', (await count(p, '[data-act="replayold"]')) === 1 && (await count(p, '.pc-cat [data-random]:disabled')) === 5);
  await shot(p, 'e2_全部玩過提示');
  await click(p, '[data-act="replayold"]', 900);
  ok('重玩模式：題組與主題可以按、紀錄沒清', !(await disabled(p, '[data-group="0"]')) && (await count(p, '.pc-cat [data-random]:disabled')) === 0 && Object.keys((await saveOf(p, '老團')).rounds).length === keys.length);
  await click(p, '[data-expand="0"]');
  const l = await cards(p);
  ok('重玩遞補：最久以前玩過的排進題組', l.some((x) => x.key === know[3]) && l.every((x) => !x.done && x.tag.startsWith('重玩')), l.map((x) => x.key));
  await shot(p, 'e3_重玩');
  await click(p, '[data-act="pickback"]');
  await click(p, '[data-random="知識題"]', 300); await is(p, 'intro', 40000);
  ok('重玩模式隨機開始：最久以前玩過的先', (await G(p)).set.round.key === know[3], (await G(p)).set.round.key);
  await play(p);
  await click(p, '[data-act="quickhome"]');
  await click(p, '[data-cat="知識題"]');
  ok('重玩打完的關卡變灰、日期更新', await disabled(p, `[data-single="${know[3]}"]`) && (await saveOf(p, '老團')).rounds[know[3]] > '2026-12-21');
  await c.close();
};

PARTS['管理'] = async () => {
  fresh();
  const c = await ctx(), p = await open(c);
  await newSave(p, '甲'); await seed(p, '甲', { rounds: { coldChoice1: '' }, qs: ['cold-001'] }, false);
  await click(p, '[data-sv="manage"]');
  const id = (await saveOf(p, '甲')).id;
  await click(p, `[data-sv="clear:${id}"]`, 300);
  ok('清紀錄第一次按只確認', Object.keys((await saveOf(p, '甲')).rounds).length === 1 && /再按一次/.test(await text(p, `[data-sv="clear:${id}"]`)));
  await sleep(4500); ok('4 秒沒按就取消', /^清紀錄$/.test((await text(p, `[data-sv="clear:${id}"]`)).trim()));
  await click(p, `[data-sv="clear:${id}"]`, 300); await click(p, `[data-sv="clear:${id}"]`, 700);
  ok('按兩次清掉', Object.keys((await saveOf(p, '甲')).rounds).length === 0 && Object.keys((await saveOf(p, '甲')).qs).length === 0);
  await reload(p); ok('重新整理後仍是清掉的（檔案不會救回來）', Object.keys((await saveOf(p, '甲')).rounds).length === 0);
  await click(p, '[data-sv="undo"]', 700);
  ok('復原清紀錄', Object.keys((await saveOf(p, '甲')).rounds).length === 1 && (await count(p, '[data-sv="undo"]')) === 0);
  await reload(p); ok('復原後重新整理仍在', Object.keys((await saveOf(p, '甲')).rounds).length === 1);
  await click(p, '[data-sv="manage"]'); await click(p, `[data-sv="delete:${id}"]`, 300); await click(p, `[data-sv="delete:${id}"]`, 700);
  ok('按兩次刪除', (await names(p)).length === 0);
  await reload(p); ok('重新整理後仍是刪掉的', (await names(p)).length === 0 && JSON.parse(fs.readFileSync(FILE, 'utf8')).saves.length === 0);
  await click(p, '[data-sv="undo"]', 700); await reload(p);
  ok('復原刪除（含紀錄）', (await names(p)).join() === '甲' && Object.keys((await saveOf(p, '甲')).rounds).length === 1);
  // 列表頁重置
  await useSave(p, '甲'); await toPick(p); await click(p, '[data-cat="知識題"]');
  const cc = await listKey(p, 'coldChoice1');
  ok('列表頁玩過的是灰的', await disabled(p, `[data-single="${cc}"]`), cc);
  await click(p, '[data-reset="theme"]', 700);
  ok('重置本主題：這個存檔的紀錄拿掉', !(await disabled(p, `[data-single="${cc}"]`)) && Object.keys((await saveOf(p, '甲')).rounds).length === 0);
  await c.close();
};

PARTS['換存檔重新分組'] = async () => {
  fresh();
  const c = await ctx(), p = await open(c);
  await newSave(p, '甲'); await click(p, '.sv-head [data-sv="switch"]'); await newSave(p, '乙');
  await toPick(p); await click(p, '[data-group="0"]', 300); await is(p, 'intro', 40000);
  await key(p, 'ArrowRight', 800); await key(p, 'Digit2');
  await key(p, 'q', 400); await key(p, 'q', 700);
  if ((await scr(p)) === 'menu') await click(p, '[data-act="pickedit"]');
  ok('比賽中有分數', (await G(p)).teams[1].score > 0);
  await click(p, '.pk2-head [data-sv="switch"]');
  await useSave(p, '乙'); ok('選回同一個存檔：回原畫面、分數照舊', (await scr(p)) === 'pick' && (await G(p)).teams[1].score > 0);
  await click(p, '.pk2-head [data-sv="switch"]');
  await useSave(p, '甲'); ok('換別團且有分數：先要確認', (await scr(p)) === 'saves' && /再按一次/.test(await text(p, '#flash')));
  await useSave(p, '甲');
  ok('換存檔 → 回分組、分數歸零', (await scr(p)) === 'teams' && (await G(p)).teams.every((t) => t.score === 0) && !(await G(p)).started);
  await click(p, '[data-act="teamsdone"]', 900);
  ok('新的一場掛在換過去的存檔', (await G(p)).saveId === (await saveOf(p, '甲')).id);
  await reload(p); await useSave(p, '乙');
  ok('別團的存檔看不到這場的「繼續」', (await count(p, '[data-act="resume"]')) === 0 && (await count(p, '[data-act="backgame"]')) === 0);
  await c.close();
};

PARTS['匯出匯入'] = async () => {
  fresh();
  const c = await ctx(), p = await open(c);
  await newSave(p, '甲'); await seed(p, '甲', { rounds: { coldChoice1: '' } }, false);
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-sv="export"]')]);
  const out = path.join(HOME, 'export.json'); await dl.saveAs(out);
  const data = JSON.parse(fs.readFileSync(out, 'utf8'));
  ok('匯出成 .json（檔名帶日期）', /CHILL團存檔_\d{8}\.json/.test(dl.suggestedFilename()) && data.type === 'chill-saves' && data.saves[0].name === '甲', dl.suggestedFilename());
  await c.close();
  // 另一台電腦：同名但不同 id 的存檔，再匯入
  fresh();
  const c2 = await ctx(), q = await open(c2);
  await newSave(q, '甲'); await seed(q, '甲', { rounds: { coldChoice2: '' } }, false);
  data.saves.push({ id: 'sother', name: '丙', gen: 0, rounds: { logo1: '2026-12-01T00:00:00.000Z' }, qs: {}, assets: {} });
  fs.writeFileSync(out, JSON.stringify(data));
  await q.setInputFiles('#sv-file', out); await sleep(900);
  ok('匯入：同名合併、其他新增', (await names(q)).sort().join() === ['丙', '甲'].sort().join() && Object.keys((await saveOf(q, '甲')).rounds).sort().join() === 'coldChoice1,coldChoice2', await names(q));
  ok('匯入訊息', /新增 1 個、合併 1 個/.test(await text(q, '#flash')), await text(q, '#flash'));
  fs.writeFileSync(out, '{"hello":1}'); await q.setInputFiles('#sv-file', out); await sleep(700);
  ok('不是團存檔的檔案：擋下、資料不動', /不是團存檔/.test(await text(q, '#flash')) && (await names(q)).length === 2);
  await c2.close();
};

PARTS['檔案存檔'] = async () => {
  fresh();
  const c = await ctx(), p = await open(c);
  await newSave(p, '甲'); await toPick(p); await click(p, '[data-cat="知識題"]'); const cc = await listKey(p, 'coldChoice1');
  await click(p, `[data-single="${cc}"]`, 300); await is(p, 'intro', 40000);
  await play(p); await sleep(800);
  let f = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  ok('玩完寫進電腦上的檔案', !!f.saves[0].rounds[cc] && Object.keys(f.saves[0].qs).length === 10);
  await c.close();
  const c2 = await ctx(), q = await open(c2, PORT + 1);
  ok('換埠（localStorage 是空的）：從檔案讀回', (await names(q)).join() === '甲' && /玩過 1／/.test(await text(q, '.sv')), await text(q, '.sv'));
  await c2.close();
  // 瀏覽器有、檔案沒有的也合併上去
  const c3 = await ctx();
  await c3.addInitScript(() => { if (!localStorage.getItem('chillquiz.saves')) localStorage.setItem('chillquiz.saves', JSON.stringify({ v: 1, saves: [{ id: 'sweb', name: '瀏覽器團', gen: 0, rounds: {}, qs: {}, assets: {} }], tomb: {}, undo: null, last: '' })); });
  const r = await open(c3);
  ok('開頁合併：檔案和瀏覽器的都在', await until(async () => (await names(r)).length === 2), await names(r));
  await useSave(r, '瀏覽器團'); await sleep(900);
  ok('合併結果寫回檔案', JSON.parse(fs.readFileSync(FILE, 'utf8')).saves.length === 2);
  await c3.close();
  fs.writeFileSync(FILE, '{壞掉');
  const c4 = await ctx(), s = await open(c4);
  ok('檔案壞掉：改名保留、不當機', (await scr(s)) === 'saves' && fs.readdirSync(path.dirname(FILE)).some((x) => x.includes('壞掉')), fs.readdirSync(path.dirname(FILE)));
  const bad = await s.evaluate(async () => (await fetch('api/saves', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: '{"saves":[]}' })).status);
  ok('不是 application/json 的寫入不收', bad === 415, bad);
  await c4.close();
};

PARTS['舊資料轉換'] = async () => {
  fresh();
  const c = await ctx();
  await c.addInitScript(() => { if (!sessionStorage.getItem('x')) { sessionStorage.setItem('x', '1'); localStorage.setItem('chill-free-played', JSON.stringify(['coldChoice1', 'logo1', 'KN'])); } });
  const p = await open(c);
  ok('舊的「已玩過」轉成「預設」存檔', await until(async () => (await names(p)).join() === '預設'), await names(p));
  let s = await saveOf(p, '預設');
  ok('關卡、題目、素材都帶過去', Object.keys(s.rounds).sort().join() === 'KN,coldChoice1,logo1' && Object.keys(s.qs).length >= 25 && Object.keys(s.assets).length > 0, { qs: Object.keys(s.qs).length, assets: Object.keys(s.assets).length });
  ok('存檔卡：日期不明、至少玩過 3 關（素材全部重複的關卡也算）', /日期不明/.test(await text(p, '.sv')) && +/玩過 (\d+)／/.exec(await text(p, '.sv'))[1] >= 3 && /玩過 /.test(await text(p, '.sv')), await text(p, '.sv'));
  ok('舊資料原樣留著', await p.evaluate(() => !!localStorage.getItem('chill-free-played')));
  await reload(p); ok('重新整理不會重複轉', (await names(p)).join() === '預設' && (await count(p, '.sv:not(.new)')) === 1);
  await click(p, '[data-sv="manage"]'); s = await saveOf(p, '預設');
  await click(p, `[data-sv="delete:${s.id}"]`, 300); await click(p, `[data-sv="delete:${s.id}"]`, 700);
  await reload(p); ok('刪掉後不會再生出來', (await names(p)).length === 0);
  await c.close();
};

PARTS['主持人手機'] = async () => {
  fresh();
  const c = await ctx(), p = await open(c);
  const info = await (await fetch(base() + 'api/info')).json();
  const hc = await ctx(390, 844), h = await hc.newPage(); watch(h, '主持人');
  await h.goto(`${base()}presenter.html?k=${info.key}`);
  ok('手機看到選存檔', await until(async () => /這次是哪一群人/.test(await text(h, '#host'))));
  await click(h, '[data-sv="new"]'); await h.fill('#sv-name', '手機團'); await click(h, '[data-sv="ok"]', 1500);
  ok('手機打字新增 → 投影到開始頁', (await scr(p)) === 'title' && (await names(p)).join() === '手機團');
  ok('手機開始頁顯示目前存檔', /手機團/.test(await text(h, '.svbar')), await text(h, '#host'));
  await click(h, '.svbar [data-cmd="saveSwitch"]', 900);
  ok('手機換存檔', (await scr(p)) === 'saves');
  await click(h, '[data-sv="new"]'); await h.fill('#sv-name', '第二團'); await h.press('#sv-name', 'Enter'); await sleep(1200);
  await click(h, '.svbar [data-cmd="saveSwitch"]', 900);
  await shot(h, 'd_手機_選存檔');
  const s1 = await saveOf(p, '手機團');
  await click(h, `.svm [data-sv="one"][data-id="${s1.id}"]`);
  await click(h, '[data-sv="rename"]'); await h.fill('#sv-name', '手機團改'); await click(h, '[data-sv="ok"]', 900);
  ok('手機改名', (await names(p)).includes('手機團改'));
  await seed(p, '手機團改', { rounds: { coldChoice1: '' } }, false); await sleep(900);
  await click(h, `.svm [data-sv="one"][data-id="${s1.id}"]`); await shot(h, 'd2_手機_管理');
  await click(h, '[data-sv="clear"]');
  ok('手機清紀錄要按兩次', Object.keys((await saveOf(p, '手機團改')).rounds).length === 1 && /再按一次/.test(await text(h, '[data-sv="clear"]')));
  await click(h, '[data-sv="clear"]', 1000);
  ok('手機清紀錄', Object.keys((await saveOf(p, '手機團改')).rounds).length === 0);
  await click(h, '[data-cmd="saveUndo"]', 1000);
  ok('手機復原', Object.keys((await saveOf(p, '手機團改')).rounds).length === 1);
  await click(h, `.svm [data-sv="one"][data-id="${s1.id}"]`); await click(h, '[data-sv="delete"]'); await click(h, '[data-sv="delete"]', 1000);
  ok('手機刪除（兩次）', (await names(p)).join() === '第二團');
  await click(h, '[data-cmd="saveUndo"]', 1000);
  ok('手機復原刪除', (await names(p)).length === 2);
  await click(h, `.hb[data-save="${s1.id}"]`, 1500);
  ok('手機選存檔', (await scr(p)) === 'title' && /手機團改/.test(await text(p, '.sv-head')));
  await click(h, '[data-cmd="next"]', 900); await click(h, '[data-cmd="next"]', 1500);
  ok('手機一路到選題組', (await scr(p)) === 'pick');
  ok('手機題組有剩幾關、主題寫「剩 N／M 關」', /遞補|沒玩/.test(await text(h, '.list')) && /剩 \d+／\d+ 關/.test(await text(h, '#host')), await text(h, '#host'));
  await shot(h, 'd3_手機_選題組');
  await click(h, '[data-pv="group"][data-id="0"]');
  await click(h, '[data-pv="home"]');
  // 全部玩過 → 手機重玩
  const keys = await p.evaluate(() => window.QUIZ.rounds.concat(window.QUIZ.freeRounds).map((r) => r.key));
  await seed(p, '手機團改', { rounds: Object.fromEntries(keys.map((k) => [k, ''])) }); await sleep(900);
  ok('手機顯示「這團全部玩過了」', await until(async () => (await count(h, '[data-cmd="replayOld"]')) === 1));
  await click(h, '[data-cmd="replayOld"]', 1200);
  ok('手機按重玩', /重玩中/.test(await text(h, '#host')) && !(await disabled(h, '[data-group="0"]')));
  const w = await h.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
  ok('手機畫面沒有左右超出', w[0] <= w[1], w);
  await hc.close(); await c.close();
};

(async () => {
  serve(PORT); serve(PORT + 1); await sleep(1200);
  browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
  const want = process.argv.slice(2);
  for (const [name, fn] of Object.entries(PARTS)) {
    if (want.length && !want.includes(name)) continue;
    console.log('── ' + name);
    try { await fn(); } catch (e) { ok(name + ' 中斷', false, e.message.split('\n').slice(0, 4).join(' / ')); }
    for (const c of open_.splice(0)) await c.close().catch(() => {});
  }
  ok('沒有程式錯誤', !errors.length, errors.slice(0, 8));
  await browser.close();
  console.log(`通過 ${results.filter(Boolean).length}／${results.length}`);
})().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => { servers.forEach((s) => s.kill()); fs.rmSync(HOME, { recursive: true, force: true }); if (results.includes(false)) process.exitCode = 1; });
