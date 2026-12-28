// 團存檔的「對象」設定（老大 2026-12-26）：一般／有小朋友／有長輩。有小朋友＝tags 有 #兒童不宜 的題目不出（照玩過題目的遞補）；
// 有長輩只記設定。預設一般＝跟沒有這個設定一樣。兩個有兒童不宜題的關卡目前是 hidden，只在測試瀏覽器裡打開（不改 bank/）。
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
const MON = 'zhMondegreen1', JAY = 'jay1';
const idsOf = (k) => lib.round(k).ids.filter((i) => lib.questions[i] && lib.questions[i].status !== 'off');
const safe = (k) => idsOf(k).filter((i) => !KID.includes(i));
// 第 1 個題組第 3 關換成整關都是兒童不宜題的假關卡（驗遞補）
const SLOT = lib.data.groups[0].rounds.filter((k) => k !== 'demo')[2];
async function route(c) {
  await c.route('**/bank/rounds.json*', (r) => {
    const d = JSON.parse(fs.readFileSync(path.join(ROOT, 'bank/rounds.json'), 'utf8'));
    d.rounds.filter((x) => [MON, JAY].includes(x.key)).forEach((x) => delete x.hidden);
    d.rounds.push(Object.assign({}, lib.round(MON), { key: 'tkid', family: 'tkid', name: '測試・整關兒童不宜', ids: KID, hidden: false }));
    const g = d.groups[0]; g.rounds[g.rounds.indexOf(SLOT)] = 'tkid';
    r.fulfill({ contentType: 'application/json', body: JSON.stringify(d) });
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
const groupKeys = async (p) => { await click(p, '[data-expand="0"]'); const l = await p.$$eval('.lv-card', (e) => e.map((x) => x.dataset.from)); await p.keyboard.press('Escape'); await sleep(500); return l; };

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
    const gN = await groupKeys(p);
    ok('一般：第 1 題組照原樣（含整關兒童不宜的假關卡）', gN.includes('tkid'), gN);
    ok('一般：開始空耳關', await start(p, MON));
    ok('一般：關卡片頭沒有小標示', (await count(p, '.aud-corner')) === 0);
    ok('一般：空耳關照舊 10 題', (await G(p)).set.ids.join() === idsOf(MON).join(), (await G(p)).set.ids.length);
    const seenN = await play(p);
    ok('一般：實際公布 10 題、兒童不宜題照舊出現', seenN.length === 10 && KID.filter((k) => idsOf(MON).includes(k)).every((k) => seenN.includes(k)), seenN);

    /* 有小朋友 */
    await reload(p); await click(p, '[data-sv="new"]', 300); await p.fill('#sv-name', '兒童團'); await p.keyboard.press('Enter'); await sleep(900);
    await toTeams(p);
    await click(p, '[data-aud="kids"]');
    ok('選有小朋友：分組頁有標示、存進存檔', (await audOn(p)) === '有小朋友' && /兒童不宜的題目不出/.test(await txt(p, '.aud-row')) && (await saveOf(p, '兒童團')).aud === 'kids');
    ok('另一團不受影響', !(await saveOf(p, '一般團')).aud);
    await shot(p, '02_分組頁_有小朋友');
    await toPick(p);
    ok('有小朋友：抬頭有小標示', (await count(p, '.sv-head .aud-tag')) === 1);
    await shot(p, '03_選關頁_有小朋友');
    const gK = await groupKeys(p);
    ok('有小朋友：整關兒童不宜的位置換成別的關卡（10 關不變）', !gK.includes('tkid') && gK.length === gN.length && new Set(gK).size === gK.length, gK);
    await openCat(p);
    ok('有小朋友：整關兒童不宜的關卡不列在單玩清單', (await count(p, '[data-single="tkid"]')) === 0);
    await click(p, `[data-single="${MON}"]`, 300); await is(p, 'intro');
    ok('有小朋友：關卡片頭角落有小標示、寫共 5 題', (await count(p, '.aud-corner')) === 1 && new RegExp(`共 ${safe(MON).length} 題`).test(await txt(p, '.intro-rules')), await txt(p, '.intro-rules'));
    await shot(p, '04_空耳關卡片頭_過濾後');
    ok('有小朋友：空耳關出的是其餘 5 題', (await G(p)).set.ids.join() === safe(MON).join(), (await G(p)).set.ids);
    await p.keyboard.press('ArrowRight'); await is(p, 'q'); await sleep(800); await shot(p, '05_空耳題_過濾後');
    const seenK = await play(p);
    ok('有小朋友：實際公布的 5 題沒有兒童不宜題', seenK.length === 5 && !seenK.some((i) => KID.includes(i)), seenK);

    /* 重開還記得 */
    await reload(p); await useSave(p, '兒童團'); await toTeams(p);
    ok('重開後還記得有小朋友', (await audOn(p)) === '有小朋友');
    const disk = JSON.parse(fs.readFileSync(FILE, 'utf8')).saves.find((s) => s.name === '兒童團');
    ok('連線程式的存檔檔案也記了對象', disk.aud === 'kids' && !!disk.audAt);
    await toPick(p); ok('周杰倫關開始', await start(p, JAY));
    ok('有小朋友：周杰倫關 9 題', (await G(p)).set.ids.join() === safe(JAY).join(), (await G(p)).set.ids.length);

    /* 手機主持人：打到一半改對象，題目重抽；有長輩只記設定 */
    await reload(p); await newSave(p, '手機團'); await toPick(p); await start(p, MON);
    ok('手機團先用一般抽了 10 題', (await G(p)).set.ids.length === 10);
    const url = await p.evaluate((BASE_) => fetch('api/info').then((r) => r.json()).then((j) => BASE_ + 'presenter.html?k=' + j.key), BASE);
    const pc = await ctx(390, 844, 2), h = await pc.newPage(); watch(h, '手機'); await h.goto(url);
    await p.keyboard.press('q'); await is(p, 'pick');
    await h.waitForSelector('#btn-more', { timeout: 20000 }); await click(h, '#btn-more'); await click(h, '#btn-regroup');
    ok('手機：重新分組到分組頁', await is(p, 'teams'));
    await h.waitForSelector('.aud-row [data-arg="kids"]');
    await click(h, '.aud-row [data-arg="kids"]', 900);
    ok('手機選有小朋友：投影跟著變、手機有標示', (await audOn(p)) === '有小朋友' && (await count(h, '.aud-row .on[data-arg="kids"]')) === 1);
    await shot(h, '06_手機分組頁_有小朋友');
    await click(h, '[data-cmd="backGame"]', 900); await is(p, 'pick');
    await start(p, MON);
    ok('打到一半改成有小朋友：空耳關重抽成 5 題', (await G(p)).set.ids.join() === safe(MON).join(), (await G(p)).set.ids);
    await h.waitForFunction(() => /兒童不宜/.test(document.querySelector('#host').innerText), null, { timeout: 8000 }).catch(() => {});
    ok('手機片頭有小標示', (await count(h, '.aud-tag')) >= 1);
    await shot(h, '07_手機片頭_有小朋友');
    await p.keyboard.press('q'); await is(p, 'pick'); await click(h, '#btn-more'); await click(h, '#btn-regroup'); await is(p, 'teams');
    await click(h, '.aud-row [data-arg="elder"]', 900);
    ok('有長輩：存進存檔、投影沒有過濾標示', (await saveOf(p, '手機團')).aud === 'elder' && (await audOn(p)) === '有長輩' && (await count(p, '.aud-tag')) === 0);
    await click(h, '[data-cmd="backGame"]', 900); await is(p, 'pick'); await start(p, MON);
    ok('有長輩：出題跟一般一樣（10 題）', (await G(p)).set.ids.join() === idsOf(MON).join(), (await G(p)).set.ids.length);
    ok('沒有主控台錯誤', !errors.length, errors);
  } catch (e) { ok('執行中斷', false, e.stack); } finally {
    if (browser) await browser.close();
    server.kill();
    fs.rmSync(HOME, { recursive: true, force: true });
  }
  console.log(`\n${results.filter(Boolean).length}／${results.length} 通過`);
  process.exit(results.every(Boolean) ? 0 : 1);
})();
