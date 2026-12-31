// 只顯示已核准關卡（老大 2026-12-26 關卡核准；12-31「開關預設打開」「示範關不用核准」）：
// 投影端讀 bank/review.json 的 approvedRounds，ids 完全一樣才算核准；題組遞補或少關；⚙ 開關；預覽不受影響；讀不到檔案不出錯。
// 用法：python3 -I -m http.server 8765 &；NODE_PATH=/opt/node-tools/node_modules node tests/舞台師/核准關卡.js
//   BASE 或 PORT 指定網址；SHOT 指定截圖資料夾（不給就不截）。review.json、rounds.json 的假資料只用攔截給測試瀏覽器，不改 bank/。
const { chromium } = require('playwright');
const lib = require('./選關'); lib.approvedOnly = true;   // 這支要用真的預設（開關打開）
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const BASE = process.env.BASE || `http://localhost:${process.env.PORT || 8765}/`;
const SHOT = process.env.SHOT || '';
if (SHOT) fs.mkdirSync(SHOT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [], errors = [];
const ok = (name, cond, extra) => { results.push(!!cond); console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? '  ' + JSON.stringify(extra) : '')); };
const read = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
const data = lib.data, review = read('bank/review.json');
const ALL = data.rounds.concat(data.freeRounds || []);
const byKey = (k) => ALL.find((r) => r.key === k);
const same = (a, b) => Array.isArray(a) && a.length === b.length && a.every((x, i) => x === b[i]);
const approvedKeys = ALL.filter((r) => same(((review.approvedRounds || {})[r.key] || {}).ids, r.ids)).map((r) => r.key);
const own = (i) => data.groups[i].rounds.filter((k) => k !== 'demo');
const fake = (keys) => ({ approved: {}, locked: {}, approvedRounds: Object.fromEntries(keys.map((k) => [k, { date: '2026-12-31', ids: byKey(k).ids }])) });
const json = (body) => (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
let browser;
async function open({ rv, rounds, status, settings, url = 'index.html' } = {}) {
  const c = await browser.newContext({ viewport: { width: 1920, height: 1080 }, serviceWorkers: 'block' });
  if (settings) await c.addInitScript((s) => { if (!localStorage.getItem('chillquiz.settings')) localStorage.setItem('chillquiz.settings', JSON.stringify(s)); }, settings);
  const box = { rv, status, abort: false };
  await c.route(/bank\/review\.json/, (r) => (box.abort ? r.abort() : box.status ? r.fulfill({ status: box.status, body: '' }) : box.rv ? json(box.rv)(r) : r.continue()));
  if (rounds) await c.route(/bank\/rounds\.json/, json(rounds));
  const p = await c.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource|ERR_FAILED|WebSocket/.test(m.text())) errors.push(m.text()); });
  await p.goto(BASE + url);
  return { c, p, box };
}
const scr = (p) => p.evaluate(() => document.getElementById('stage').dataset.screen);
const click = async (p, sel, ms = 500) => { await p.click(sel); await sleep(ms); };
const shot = async (p, n) => { if (!SHOT) return; await sleep(900); await p.screenshot({ path: path.join(SHOT, n + '.png') }); };
async function toPick(p) {
  await lib.opened(p); await sleep(800);
  if ((await scr(p)) === 'title') await click(p, '[data-act="start"]', 700);
  if ((await scr(p)) === 'teams') await click(p, '[data-act="teamsdone"]', 900);
}
// 選題組頁：每個題組卡、每個分類的關卡
const groupCards = (p) => p.evaluate(() => [...document.querySelectorAll('.pc-group')].map((e) => ({ name: e.querySelector('h2').innerText, tag: (e.querySelector('.pc-tag') || {}).innerText || '', disabled: e.querySelector('[data-group]').disabled })));
async function expand(p, i) {
  await click(p, `[data-expand="${i}"]`);
  const keys = await p.$$eval('.lv-card', (a) => a.map((e) => e.dataset.from));
  await click(p, '[data-act="pickback"]');
  return keys;
}
async function groupKeys(p) {
  const cards = await groupCards(p), out = [];
  for (let i = 0; i < cards.length; i++) out.push(cards[i].disabled ? [] : await expand(p, i));
  return out;
}
async function singles(p) {
  const cats = await p.$$eval('[data-cat]', (a) => a.map((e) => e.dataset.cat)), out = {};
  for (const n of cats) {
    await click(p, `[data-cat="${n}"]`);
    out[n] = await p.$$eval('.lv-card', (a) => a.map((e) => e.dataset.single));
    await click(p, '[data-act="pickback"]');
  }
  return out;
}
const flat = (o) => [].concat(...Object.values(o));
async function toggle(p) {
  await p.keyboard.press('o'); await sleep(400);
  await click(p, '#f-approvedOnly-on', 500);
  await click(p, '[data-act="closeov"]', 700);
}

(async () => {
  browser = await chromium.launch();

  // 1. 實際的 review.json、開關預設打開
  let { c, p } = await open(); await toPick(p);
  ok('到選題組頁', (await scr(p)) === 'pick');
  await shot(p, '01_選題組頁_開關打開');
  const cards = await groupCards(p), gk = await groupKeys(p), sg = await singles(p);
  console.log('實測：每個題組 ' + cards.map((x, i) => `${x.name} ${gk[i].length}／${own(i).length} 關（${x.tag}）`).join('；'));
  console.log('實測：單玩清單 ' + Object.entries(sg).map(([n, k]) => `${n} ${k.length}`).join('、') + `，共 ${flat(sg).length} 關：${flat(sg).join(' ')}`);
  console.log('實測：各題組內容 ' + gk.map((k, i) => `${cards[i].name}=[${k.join(' ')}]`).join(' '));
  ok('題組裡只有已核准關卡', gk.every((k) => k.every((x) => approvedKeys.includes(x))));
  ok('題組裡沒有重複的關卡', gk.every((k) => new Set(k).size === k.length));
  ok('單玩清單只有已核准關卡', flat(sg).every((k) => approvedKeys.includes(k)), flat(sg).filter((k) => !approvedKeys.includes(k)));
  const want = approvedKeys.filter((k) => !byKey(k).hidden);
  ok('已核准的關卡都在單玩清單', want.every((k) => flat(sg).includes(k)), want.filter((k) => !flat(sg).includes(k)));
  ok('沒有已核准關卡的題組不能選', cards.every((x, i) => x.disabled === !gk[i].length));
  // 展開一個有未核准關的題組、單玩關卡清單
  const gi = gk.findIndex((k, i) => k.length && own(i).some((x) => !approvedKeys.includes(x)));
  await click(p, `[data-expand="${gi}"]`); await shot(p, '02_展開有未核准關的題組'); await click(p, '[data-act="pickback"]');
  const bigCat = Object.keys(sg).sort((a, b) => sg[b].length - sg[a].length)[0];
  await click(p, `[data-cat="${bigCat}"]`); await shot(p, '03_單玩關卡清單'); await click(p, '[data-act="pickback"]');
  // ⚙ 開關
  await p.keyboard.press('o'); await sleep(500);
  ok('⚙ 有「只顯示已核准關卡」且預設打勾', await p.$eval('#f-approvedOnly-on', (e) => e.checked));
  await p.$eval('#f-approvedOnly-on', (e) => e.scrollIntoView({ block: 'center' })); await shot(p, '04_設定開關');
  await click(p, '#f-approvedOnly-on'); await click(p, '[data-act="closeov"]', 800);
  await shot(p, '05_開關關掉_選題組頁');
  const off = await groupKeys(p), offS = await singles(p);
  ok('關掉：每個題組 10 關、照原本的', off.every((k, i) => same(k, own(i))), off.map((k) => k.length));
  ok('關掉：單玩清單出現未核准關卡', flat(offS).length > flat(sg).length * 3, flat(offS).length);
  await p.reload(); await toPick(p);
  ok('關掉後重新整理仍是關掉', (await groupKeys(p)).every((k) => k.length === 10));
  await toggle(p);
  ok('再打開：回到只有已核准', JSON.stringify(await groupKeys(p)) === JSON.stringify(gk));
  await c.close();

  // 2. 示範關不用核准（review.json 一關都沒有核准）
  ({ c, p } = await open({ rv: fake([]) })); await lib.opened(p); await sleep(800);
  await click(p, '[data-act="start"]', 700);
  ok('一關都沒核准：分組頁仍有示範關', (await p.$('[data-act="demo"]')) !== null);
  await click(p, '[data-act="demo"]', 500); await p.waitForFunction(() => document.getElementById('stage').dataset.screen === 'intro', null, { timeout: 30000 }).catch(() => {});
  ok('示範關開得起來', (await scr(p)) === 'intro', await scr(p));
  await c.close();

  // 3. 改一關的 ids 就消失
  const changed = JSON.parse(JSON.stringify(data));
  const cr = changed.rounds.concat(changed.freeRounds || []).find((r) => r.key === 'logo1'); [cr.ids[0], cr.ids[1]] = [cr.ids[1], cr.ids[0]];
  ({ c, p } = await open({ rv: fake(['logo1', 'newyear1', 'free-logo2']), rounds: changed })); await toPick(p);
  const s3 = flat(await singles(p));
  ok('ids 順序改了＝未核准，其他照出', !s3.includes('logo1') && s3.includes('newyear1') && s3.includes('free-logo2'), s3);
  await c.close();

  // 4. 遞補同分類、沒得補就少一關、整組沒有就不能選。第 1 題組核准 know4、know5；另外核准不在任何題組的知識、影視關
  const g1 = own(0), outside = (cat) => (data.freeRounds || []).filter((r) => r.category === cat && !r.hidden && r.ids.length >= 8).map((r) => r.key);
  const kf = outside('知識題').slice(0, 1), mf = outside('影視題').slice(0, 1);
  ({ c, p } = await open({ rv: fake(['know4', 'know5', ...kf, ...mf]) })); await toPick(p);
  const k4 = await expand(p, 0);
  ok('遞補：已核准的留原位、同分類的沒核准位置被補上、不重複', k4[0] === 'know4' && k4.includes('know5') && k4.includes(kf[0]) && k4.includes(mf[0]) && k4.length === 4 && new Set(k4).size === 4, k4);
  await click(p, '[data-expand="0"]');
  ok('展開頁標「遞補」、原因寫未核准', (await p.$$eval('.lv-was', (a) => a.map((e) => e.innerText))).some((t) => t === '原本那關未核准'));
  await click(p, '[data-act="pickback"]');
  const c4 = await groupCards(p);
  ok('沒有同分類可補的題組（中二之魂）不能選', c4[1].disabled && c4[1].tag === '沒有已核准關卡', c4[1]);
  await c.close();

  // 5. 追分位置：前面的關少了，追分仍在「第 6 個位置」那一關
  const slot6 = own(0)[5], keep = [own(0)[1], slot6, own(0)[6]];
  ({ c, p } = await open({ rv: fake(keep), settings: { global: { chase: { on: true } } } })); await toPick(p);
  const k5 = await expand(p, 0);
  ok('前面沒得補：題組少關，順序照舊', same(k5, keep), k5);
  await click(p, '[data-expand="0"]'); await click(p, `[data-from="${slot6}"]`, 500);
  await p.waitForFunction(() => document.getElementById('stage').dataset.screen === 'intro', null, { timeout: 40000 }).catch(() => {});
  const ch = await p.evaluate(() => (JSON.parse(localStorage.getItem('chillquiz.game') || '{}').chase) || null);
  ok('追分位置的關卡有啟動追分判斷', !!ch && ch.key === slot6, ch && { kind: ch.kind, key: ch.key });
  await c.close();

  // 6. 預覽、整關試播不受影響
  ({ c, p } = await open({ rv: fake([]), url: 'index.html?preview=round:know4' }));
  await p.waitForFunction(() => document.getElementById('stage').dataset.screen === 'intro', null, { timeout: 20000 }).catch(() => {});
  ok('整關試播未核准的關：照常播', (await scr(p)) === 'intro', await scr(p));
  await p.goto(BASE + 'index.html?preview=' + byKey('know4').ids[0]); await sleep(2500);
  ok('單題預覽未核准的題：照常顯示', (await scr(p)) === 'q', await scr(p));
  await c.close();

  // 7. review.json 不存在／沒有 approvedRounds：不出錯，全部未核准；關掉開關就全部出現
  for (const [name, o] of [['不存在（404）', { status: 404 }], ['沒有 approvedRounds', { rv: { approved: {} } }]]) {
    ({ c, p } = await open(o)); await toPick(p);
    const g = await groupCards(p);
    ok(`review.json ${name}：題組都不能選、有說明`, g.every((x) => x.disabled) && !(await p.$('[data-cat]')) && /沒有已核准的關卡/.test(await p.$eval('.pk2', (e) => e.innerText)));
    await toggle(p);
    ok(`review.json ${name}：關掉開關全部出現`, (await groupCards(p)).every((x) => !x.disabled) && (await p.$$('[data-cat]')).length > 0);
    await c.close();
  }

  // 8. 讀得到一次之後斷線：用上次讀到的那一份
  let box;
  ({ c, p, box } = await open()); await toPick(p);
  const before = flat(await singles(p));
  box.abort = true; await p.reload(); await toPick(p);
  ok('review.json 讀不到（斷線）：沿用上次的核准紀錄', before.length > 0 && JSON.stringify(flat(await singles(p))) === JSON.stringify(before), before.length);
  await c.close();

  // 9. 開始過的題組，核准紀錄更新後重開：照新的重排（不會停在少關的舊排法）
  ({ c, p, box } = await open({ rv: fake(['logo1']) })); await toPick(p);
  await click(p, '[data-group="0"]', 500); await p.waitForFunction(() => document.getElementById('stage').dataset.screen === 'intro', null, { timeout: 40000 }).catch(() => {});
  box.rv = fake(['know4', 'logo1']); await p.reload(); await lib.opened(p); await sleep(800);
  await click(p, '[data-act="resume"]', 800);
  await p.keyboard.press('q'); await sleep(600);
  if ((await scr(p)) !== 'pick') await p.evaluate(() => { const b = document.querySelector('[data-act="pickedit"], [data-act="exitok"]'); if (b) b.click(); });
  await sleep(600);
  if ((await scr(p)) !== 'pick') await p.evaluate(() => { const b = document.querySelector('[data-act="pickedit"]'); if (b) b.click(); });
  await sleep(600);
  ok('重開後回到選題組頁', (await scr(p)) === 'pick', await scr(p));
  if ((await scr(p)) === 'pick') { const k9 = await expand(p, 0); ok('新核准的關卡回到題組', k9.includes('know4') && k9.includes('logo1'), k9); }
  await c.close();

  await browser.close();
  ok('沒有程式錯誤', !errors.length, errors.slice(0, 5));
  console.log(`通過 ${results.filter(Boolean).length}／${results.length}`);
  process.exit(results.every(Boolean) ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(2); });
