// 團存檔的「對象」設定（老大 2026-12-26）：一般／有小朋友／有長輩。有小朋友＝tags 有 #兒童不宜 的題目不出（照玩過題目的遞補）；
// 過濾後剩 8 題以上照出、不到 8 題整關不能用（單玩不列、題組換關）。有長輩＝題組裡的音樂關不排 2010 年代以後與西洋流行，換成老歌關。
// 預設一般＝跟沒有這個設定一樣。空耳、周杰倫兩關目前是 hidden、部分空耳題停用中（等上線後命題員改回啟用），只在測試瀏覽器裡打開與啟用（不改 bank/）。
// 本檔自己開連線程式（家目錄用暫存資料夾，不碰真的 ~/CHILL-quiz），結束時只關自己開的。
// 用法：NODE_PATH=/opt/node-tools/node_modules node tests/舞台師/對象設定.js   （PORT 預設 8827；SHOT 截圖資料夾）
const { chromium } = require('playwright');
const lib = require('./選關'); lib.autoSave = false;
const fs = require('fs'), path = require('path'), os = require('os');
const { spawn } = require('child_process');
const ROOT = path.join(__dirname, '..', '..');
const PORT = +(process.env.PORT || 8827);
const HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'chill-aud-'));
const FILE = path.join(HOME, 'CHILL-quiz', '團存檔.json');
const SHOT = process.env.SHOT || '';
if (SHOT) fs.mkdirSync(SHOT, { recursive: true });
const BASE = `http://localhost:${PORT}/`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [], errors = [];
const ok = (name, cond, extra) => { results.push(!!cond); console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? '  ' + JSON.stringify(extra) : '')); };
const LAUNCH = `import builtins, importlib.util, sys
repo, port = sys.argv[1], int(sys.argv[2])
spec = importlib.util.spec_from_file_location('chill_server', repo + '/server/chill_server.py')
m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
m.range = lambda a, b: builtins.range(port, port + 1) if (a, b) == (8800, 8811) else builtins.range(a, b)
sys.argv = ['chill_server.py', '--no-browser', '--ip', '127.0.0.1', '--site', repo]
m.main()`;
const KID = Object.values(lib.questions).filter((q) => (q.tags || []).includes('#兒童不宜')).map((q) => q.id).sort();
KID.forEach((i) => delete lib.questions[i].status);   // 當作已改回啟用
const MON = 'zhMondegreen2', JAY = 'jay1';
const idsOf = (k) => lib.round(k).ids.filter((i) => lib.questions[i] && lib.questions[i].status !== 'off');
const safe = (k) => idsOf(k).filter((i) => !KID.includes(i));
// 邊界用假關卡：濾完剩 8 題／7 題
const PLAIN = idsOf('m2000s2').filter((i) => !KID.includes(i));
const EIGHT = [...KID.slice(0, 2), ...PLAIN.slice(0, 8)], SEVEN = [...KID.slice(0, 2), ...PLAIN.slice(0, 7)];
// 第 1 個題組：第 3 關換成空耳、第 5 關換成 8 題假關卡
const G0 = lib.data.groups[0].rounds.filter((k) => k !== 'demo'), SLOT = G0[2], SLOT8 = G0[4];
async function route(c) {
  await c.route('**/bank/rounds.json*', (r) => {
    const d = JSON.parse(fs.readFileSync(path.join(ROOT, 'bank/rounds.json'), 'utf8'));
    d.rounds.filter((x) => [MON, JAY].includes(x.key)).forEach((x) => delete x.hidden);
    for (const [key, ids] of [['teight', EIGHT], ['tseven', SEVEN]]) d.rounds.push(Object.assign({}, lib.round(MON), { key, family: key, name: '測試・' + key, ids, hidden: false }));
    const g = d.groups[0]; g.rounds[g.rounds.indexOf(SLOT)] = MON; g.rounds[g.rounds.indexOf(SLOT8)] = 'teight';
    r.fulfill({ contentType: 'application/json', body: JSON.stringify(d) });
  });
  await c.route('**/bank/ksong.js*', (r) => {
    const t = fs.readFileSync(path.join(ROOT, 'bank/ksong.js'), 'utf8').split('\n').map((l) => (KID.some((i) => l.includes(`"id": "${i}"`)) ? l.replace(/,\s*"status":\s*"off"/, '') : l)).join('\n');
    r.fulfill({ contentType: 'application/javascript', body: t });
  });
}
let browser;
async function ctx(w, h, dsf) { const c = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dsf, serviceWorkers: 'block' }); await route(c); return c; }
function watch(p, tag) {
  p.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource.*(404|415)|ERR_ABORTED/.test(m.text() + m.location().url)) errors.push(`[${tag}] ${m.text()}`); });
  p.on('pageerror', (e) => errors.push(`[${tag}] pageerror ${e.message}`));
}
const scr = (p) => p.evaluate(() => document.getElementById('stage').dataset.screen);
async function until(fn, ms = 40000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await sleep(100); } return false; }
const is = (p, s) => until(async () => (await scr(p)) === s);
const click = async (p, sel, ms = 700) => { await p.click(sel); await sleep(ms); };
const store = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('chillquiz.saves')));
const saveOf = async (p, name) => (await store(p)).saves.find((s) => s.name === name);
const G = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('chillquiz.game')));
const count = (p, sel) => p.locator(sel).count();
const txt = (p, sel) => p.evaluate((s) => (document.querySelector(s) || {}).innerText || '', sel);
const shot = async (p, n) => { if (!SHOT) return; await sleep(900); await p.screenshot({ path: path.join(SHOT, n + '.png') }); };
async function openPage(c) { const p = await c.newPage(); watch(p, '投影'); await p.goto(BASE + 'index.html'); await lib.opened(p); await sleep(900); return p; }
async function reload(p) { await p.reload(); await lib.opened(p); await sleep(900); }
async function newSave(p, name) { await click(p, '[data-sv="new"]', 300); await p.fill('#sv-name', name); await p.keyboard.press('Enter'); await sleep(900); }
async function useSave(p, name) { const s = await saveOf(p, name); await click(p, `button[data-sv="use:${s.id}"]`, 900); }
const toTeams = async (p) => { if ((await scr(p)) === 'title') await click(p, '[data-act="start"]'); return is(p, 'teams'); };
const toPick = async (p) => { await toTeams(p); await click(p, '[data-act="teamsdone"]', 900); return is(p, 'pick'); };
const audOn = (p) => p.evaluate(() => (document.querySelector('.aud-row .on') || {}).textContent || '');
async function openCat(p) { await click(p, '[data-cat="音樂題"]'); }
async function start(p, key) { await openCat(p); await click(p, `[data-single="${key}"]`, 300); return is(p, 'intro'); }
// 一路公布到結算，回傳實際公布過的題號
async function play(p) {
  const seen = [];
  for (let i = 0; i < 250; i++) {
    const s = await scr(p); if (s === 'result') break;
    if (s === 'q') {
      const g = await G(p), id = g.set.ids[g.qi];
      const rev = await p.evaluate(() => document.getElementById('stage').classList.contains('is-revealed'));
      if (rev && !seen.includes(id)) seen.push(id);
      if (!rev) await p.keyboard.press('Shift+T');
    }
    await p.keyboard.press('ArrowRight'); await sleep(s === 'loading' ? 500 : 200);
  }
  return seen;
}
// 第 i 個題組展開頁的 10 關
const groupKeys = async (p, i = 0, shotName) => { await click(p, `[data-expand="${i}"]`); const l = await p.$$eval('.lv-card', (e) => e.map((x) => x.dataset.from)); if (shotName) await shot(p, shotName); await p.keyboard.press('Escape'); await sleep(500); return l; };
const info = (k) => (k === 'teight' ? lib.round(MON) : lib.round(k));
const isNew = (k) => info(k).slot === 'music' && /西洋|20[12]\d/.test(info(k).topic || '');
const isOld = (k) => info(k).slot === 'music' && /老歌|19\d\d|200\d/.test(info(k).topic || '');
(async () => {
  const server = spawn('python3', ['-I', '-c', LAUNCH, ROOT, String(PORT)], { env: Object.assign({}, process.env, { HOME }), stdio: 'ignore' });
  try {
    await until(async () => { try { return (await fetch(BASE + 'api/info')).ok; } catch (e) { return false; } }, 15000);
    browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
    console.log('兒童不宜題', KID.join(' '), '｜空耳', idsOf(MON).length, '→', safe(MON).length, '｜周杰倫', idsOf(JAY).length, '→', safe(JAY).length);
    const c = await ctx(1280, 720, 2), p = await openPage(c);

    /* 一般（預設） */
    await newSave(p, '一般團'); await toTeams(p);
    ok('分組頁有對象三選項，預設一般', (await count(p, '.aud-row [data-aud]')) === 3 && (await audOn(p)) === '一般');
    ok('沒改過：存檔裡沒有對象欄位', !('aud' in (await saveOf(p, '一般團'))));
    await shot(p, '01_分組頁_一般');
    await toPick(p);
    ok('一般：抬頭沒有小標示', (await count(p, '.aud-tag')) === 0);
    const gN = [];
    for (let i = 0; i < 5; i++) gN.push(await groupKeys(p, i));
    ok('一般：第 1 題組照原樣（含空耳與 8 題假關卡）', gN[0].includes(MON) && gN[0].includes('teight'), gN[0]);
    await openCat(p);
    ok('一般：空耳、7 題邊界假關卡（連兒童不宜共 9 題）都列出', (await count(p, `[data-single="${MON}"]`)) === 1 && (await count(p, '[data-single="tseven"]')) === 1);
    await click(p, `[data-single="${MON}"]`, 300); await is(p, 'intro');
    ok('一般：關卡片頭沒有小標示', (await count(p, '.aud-corner')) === 0);
    ok('一般：空耳關照舊出全部', (await G(p)).set.ids.join() === idsOf(MON).join(), (await G(p)).set.ids.length);

    /* 有小朋友 */
    await reload(p); await newSave(p, '兒童團'); await toTeams(p);
    await click(p, '[data-aud="kids"]');
    ok('選有小朋友：分組頁有標示、存進存檔', (await audOn(p)) === '有小朋友' && /兒童不宜的題目不出/.test(await txt(p, '.aud-row')) && (await saveOf(p, '兒童團')).aud === 'kids');
    ok('另一團不受影響', !(await saveOf(p, '一般團')).aud);
    await shot(p, '02_分組頁_有小朋友');
    await toPick(p);
    ok('有小朋友：抬頭有小標示', (await count(p, '.sv-head .aud-tag')) === 1);
    await shot(p, '03_選關頁_有小朋友');
    const gK = await groupKeys(p);
    ok('有小朋友：剩不到 8 題的空耳換關、剩 8 題的留著，10 關不重複', !gK.includes(MON) && gK.includes('teight') && gK.length === 10 && new Set(gK).size === 10, gK);
    await click(p, '[data-expand="0"]');
    ok('有小朋友：換掉的關卡寫「過濾後題數不足」', /原本那關過濾後題數不足/.test(await txt(p, '.lv-grid')));
    await p.keyboard.press('Escape'); await sleep(500);
    await openCat(p);
    ok('有小朋友：空耳（剩不到 8 題）不列在單玩清單', (await count(p, `[data-single="${MON}"]`)) === 0);
    ok('有小朋友：周杰倫（剩 9 題）照列', (await count(p, `[data-single="${JAY}"]`)) === 1);
    ok('邊界：濾完 7 題不列、8 題照列', (await count(p, '[data-single="tseven"]')) === 0 && (await count(p, '[data-single="teight"]')) === 1);
    await click(p, `[data-single="${JAY}"]`, 300); await is(p, 'intro');
    ok('有小朋友：關卡片頭角落有小標示、寫共 9 題', (await count(p, '.aud-corner')) === 1 && new RegExp(`共 ${safe(JAY).length} 題`).test(await txt(p, '.intro-rules')), await txt(p, '.intro-rules'));
    await shot(p, '04_周杰倫關卡片頭_過濾後');
    ok('有小朋友：周杰倫關出其餘 9 題', (await G(p)).set.ids.join() === safe(JAY).join(), (await G(p)).set.ids);
    await p.keyboard.press('ArrowRight'); await is(p, 'q'); await sleep(800); await shot(p, '05_周杰倫題_過濾後');
    const seenK = await play(p);
    ok('有小朋友：實際公布的 9 題沒有兒童不宜題', seenK.length === 9 && !seenK.some((i) => KID.includes(i)), seenK);

    /* 重開還記得 */
    await reload(p); await useSave(p, '兒童團'); await toTeams(p);
    ok('重開後還記得有小朋友', (await audOn(p)) === '有小朋友');
    const disk = JSON.parse(fs.readFileSync(FILE, 'utf8')).saves.find((s) => s.name === '兒童團');
    ok('連線程式的存檔檔案也記了對象', disk.aud === 'kids' && !!disk.audAt);

    /* 有長輩（電腦選） */
    await reload(p); await newSave(p, '長輩團'); await toTeams(p);
    await click(p, '[data-aud="elder"]');
    ok('選有長輩：分組頁寫「音樂關優先排老歌」', (await audOn(p)) === '有長輩' && /音樂關優先排老歌/.test(await txt(p, '.aud-row')));
    await shot(p, '08_有長輩_分組頁');
    await toPick(p);
    ok('有長輩：抬頭有小標示', /有長輩/.test(await txt(p, '.sv-head .aud-tag')));
    // 題組重排後（2026-12-30）新歌關最多的題組來驗「原本那關是新歌」；老歌關不夠換時，剩下的新歌關照原本出（app.js「沒有就照原本的出」）
    const NI = gN.reduce((b, g, i) => (g.filter(isNew).length > gN[b].filter(isNew).length ? i : b), 0);
    for (let i = 0; i < 5; i++) {
      const l = await groupKeys(p, i, i === NI ? '09_有長輩_題組音樂關' : '');
      const changed = gN[i].map((k, n) => [k, l[n]]).filter(([a, b]) => a !== b);
      const spare = Object.keys(lib.data.rounds.reduce((o, r) => (isOld(r.key) && !r.hidden && !gN[i].includes(r.key) ? Object.assign(o, { [r.key]: 1 }) : o), {})).length;
      const want = Math.min(gN[i].filter(isNew).length, spare);
      if (i === NI) { await click(p, `[data-expand="${i}"]`); const was = await p.$$eval('.lv-was', (e) => e.map((x) => x.textContent)); ok(`有長輩：第 ${i + 1} 題組換掉的 ${want} 關寫「原本那關是新歌」`, want > 0 && was.length === want && was.every((x) => x === '原本那關是新歌'), was); await p.keyboard.press('Escape'); await sleep(500); }
      ok(`有長輩：第 ${i + 1} 題組新歌關換成老歌關（換 ${want} 關，老歌關不夠時其餘照原本）`, l.length === 10 && new Set(l).size === 10 && l.filter(isNew).length === gN[i].filter(isNew).length - want && changed.length === want && changed.every(([a, b]) => isNew(a) && isOld(b)), { changed, want });
    }
    await openCat(p);
    ok('有長輩：單玩清單照舊（新歌關、空耳都在）', (await count(p, '[data-single="mWestern1"]')) === 1 && (await count(p, `[data-single="${MON}"]`)) === 1);
    await click(p, `[data-single="${MON}"]`, 300); await is(p, 'intro');
    ok('有長輩：關卡片頭角落寫「音樂關優先排老歌」、出題照舊', /有長輩｜音樂關優先排老歌/.test(await txt(p, '.aud-corner')) && (await G(p)).set.ids.join() === idsOf(MON).join());

    /* 比賽進行中改對象（手機主持人）：打完的關卡不動，其他照新對象重排 */
    await reload(p); await newSave(p, '手機團'); await toPick(p);
    await click(p, '[data-group="0"]', 300); await is(p, 'intro'); await play(p);
    const url = await p.evaluate((b) => fetch('api/info').then((r) => r.json()).then((j) => b + 'presenter.html?k=' + j.key), BASE);
    const pc = await ctx(390, 844, 2), h = await pc.newPage(); watch(h, '手機'); await h.goto(url);
    const regroup = async (v) => {
      await p.keyboard.press('q'); await is(p, 'pick');
      await h.waitForSelector('#btn-more', { timeout: 20000 }); await click(h, '#btn-more'); await click(h, '#btn-regroup');
      await is(p, 'teams'); await h.waitForSelector(`.aud-row [data-arg="${v}"]`); await click(h, `.aud-row [data-arg="${v}"]`, 900);
    };
    const back = async () => { await click(h, '[data-cmd="backGame"]', 900); await is(p, 'pick'); };
    const planNow = async () => (await G(p)).plans[lib.data.groups[0].key].keys;
    await regroup('kids');
    ok('手機選有小朋友：投影跟著變、手機有標示', (await audOn(p)) === '有小朋友' && (await count(h, '.aud-row .on[data-arg="kids"]')) === 1);
    await shot(h, '06_手機分組頁_有小朋友');
    let pl = await planNow();
    ok('比賽中改有小朋友：打完的第 1 關不動、空耳換掉、8 題關留著', pl[0] === gN[0][0] && !pl.includes(MON) && pl.includes('teight') && new Set(pl).size === 10, pl);
    await back(); await start(p, JAY);
    await h.waitForFunction(() => /兒童不宜/.test(document.querySelector('#host').innerText), null, { timeout: 8000 }).catch(() => {});
    ok('手機片頭有小標示', (await count(h, '.aud-tag')) >= 1);
    await shot(h, '07_手機片頭_有小朋友');
    await regroup('elder');
    pl = await planNow();
    ok('比賽中改有長輩：第 1 關不動、空耳換回、沒有新歌關', pl[0] === gN[0][0] && pl.includes(MON) && !pl.some(isNew) && new Set(pl).size === 10, pl);
    ok('有長輩：存進存檔', (await saveOf(p, '手機團')).aud === 'elder');
    await back(); await start(p, MON);
    await h.waitForFunction(() => /音樂關優先排老歌/.test(document.querySelector('#host').innerText), null, { timeout: 8000 }).catch(() => {});
    ok('手機片頭寫「音樂關優先排老歌」', /音樂關優先排老歌/.test(await txt(h, '#host')));
    await regroup('');
    pl = await planNow();
    ok('改回一般：回到原本的 10 關', pl.join() === gN[0].join(), pl);
    ok('沒有主控台錯誤', !errors.length, errors);
  } catch (e) { ok('執行中斷', false, e.stack); } finally {
    if (browser) await browser.close();
    server.kill();
    fs.rmSync(HOME, { recursive: true, force: true });
  }
  console.log(`\n${results.filter(Boolean).length}／${results.length} 通過`);
  process.exit(results.every(Boolean) ? 0 : 1);
})();
