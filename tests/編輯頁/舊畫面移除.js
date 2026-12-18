// 舊圖片編輯畫面（非素材卡：舊格式圖片題、新上傳圖片；?img=1 也走這裡）比照新畫面 實測
// 用法：python3 -m http.server 8765 後，NODE_PATH=$(npm root -g) node tests/編輯頁/舊畫面移除.js
// 確認：選取的範圍只有「放大起點」（出題效果有放大拉遠才出現）、三格名稱可改並出現在匯出、中欄無「已停用」條、
//   無自訂提示與難度、舊的人物／主體／蓋住類／文字區框與答案圖文字區不顯示也不被匯出動到、有蓋住類框的舊題出現在「需要修圖」。
// 未分組那 3 張（斑胸口、anime-059 爆炸、移植了柱）逐張檢查；為了測放大起點，在瀏覽器記憶體裡替 anime-059 塞入 effects: ['zoom'] 與各種舊框。
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const BASE = 'http://localhost:8765/';
const OUT = path.join(__dirname, '..', '..', 'inbox', '產出', process.env.OUT_DIR || '2026-12-15_編輯頁狂人_舊畫面移除');
fs.mkdirSync(OUT, { recursive: true });
let fails = 0;
const ok = (n, c, x) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${x !== undefined ? '  → ' + (typeof x === 'string' ? x : JSON.stringify(x)) : ''}`); if (!c) fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function run(browser, qs, tag) {
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 });
  const p = await ctx.newPage(); const errs = [];
  p.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  await p.goto(BASE + 'editor.html' + qs);
  await p.waitForFunction(() => window.ED && ED.items && ED.items.length > 100 && ED.cur, null, { timeout: 60000 });
  await sleep(800);
  const exportText = () => p.evaluate(() => { document.querySelector('#copy').click(); const t = document.querySelector('#out').value; document.querySelector('#close').click(); return t; });
  const panel = () => p.evaluate(() => ({
    side: document.querySelector('#side').innerText, bar: document.querySelector('#bar').innerText,
    offbar: !!document.querySelector('#bar .offbar'), boxes: [...document.querySelectorAll('#cv .box')].map((b) => b.dataset.kind), onbar: !!document.querySelector('#side .offbar, #side .onbar'),
    kinds: [...document.querySelectorAll('#side [data-choice="b-kind"] button')].map((b) => b.textContent.trim()),
    names: [...document.querySelectorAll('#side [data-nm]')].map((i) => i.value), hasTip: !!document.querySelector('#side [data-tipask], #side #f-tip'), hasLevel: !!document.querySelector('#side [data-choice="level"]'),
    add: document.querySelector('#add') ? (document.querySelector('#add').hidden ? '' : document.querySelector('#add').textContent) : null }));

  // ---- 三張未分組的卡 ----
  const three = await p.evaluate(() => ED.items.filter((x) => x.tab === 'image' && !x.element && /斑胸口|爆炸|移植了柱|anime-059/.test(x.label + x.id + x.file)).map((x) => ({ uid: x.uid, label: x.label, id: x.id })));
  ok(`${tag}：找到舊格式未分組卡（inbox 新上傳已改成素材卡、不再列；anime-309 已改指向素材卡）`, three.length >= 1, three.map((x) => x.id || x.label).join('、'));
  for (const c of three) {
    await p.evaluate((u) => ED.open(u), c.uid); await sleep(700);
    const s = await panel();
    ok(`${tag}：${c.id || c.label} 右欄有三格名稱、沒有自訂提示與難度、沒有種類清單`, s.names.length === 3 && !s.hasTip && !s.hasLevel && !/自訂提示|難度/.test(s.side) && !s.kinds.length, s.names);
    ok(`${tag}：${c.id || c.label} 中欄沒有「已停用」條`, !s.offbar && !/已停用/.test(s.bar));
    ok(`${tag}：${c.id || c.label} 圖上沒有任何範圍框（效果不是放大拉遠）`, s.boxes.length === 0 && !s.add, s.boxes);
  }
  const bank059 = three.find((x) => x.id === 'anime-059');
  ok(`${tag}：anime-059 在名單裡`, !!bank059);

  // ---- anime-059：塞入舊框，測放大起點、名稱、保留 ----
  const old = { regions: [{ kind: '人物', name: '迪達拉', box: [10, 10, 30, 50] }, { kind: '主體', box: [5, 5, 50, 60] }, { kind: '字幕', box: [10, 80, 80, 12] }, { kind: '標誌', box: [80, 2, 15, 8], hide: 'mosaic' }, { kind: '文字區', box: [5, 60, 40, 30] }],
    focusBox: [20, 20, 40, 40], answerTextBox: [5, 60, 40, 30], tips: { 猜作品: '提示' }, level: 2 };
  await p.evaluate(({ u, old }) => { const it = ED.items.find((x) => x.uid === u); Object.assign(it.orig, old, { effects: ['zoom'] }); it.raw.answerImage = it.file; }, { u: bank059.uid, old });
  await p.evaluate((u) => ED.open(u), bank059.uid); await sleep(800);
  let s = await panel();
  ok(`${tag}：效果有放大拉遠時，圖上只有一個框「放大起點」`, s.boxes.length === 1 && s.boxes[0] === '放大起點', s.boxes);
  await p.click('#cv .box'); await sleep(200);
  s = await panel();
  ok(`${tag}：選取後種類只有「放大起點」`, s.kinds.length === 1 && s.kinds[0] === '放大起點', s.kinds);
  ok(`${tag}：說明舊框不顯示、已列入需要修圖`, /舊資料有 5 個其他範圍框/.test(s.side) && /需要修圖/.test(s.side), s.side.slice(s.side.indexOf('舊資料'), s.side.indexOf('舊資料') + 80));
  ok(`${tag}：沒有答案圖按鈕、沒有「猜招式」`, !(await p.$('#ansmode')) && !/猜招式|答案圖/.test(s.side + (await p.evaluate(() => document.querySelector('#ctl').innerText))));
  ok(`${tag}：新增按鈕在已有放大起點時隱藏`, s.add === '', s.add);
  await p.screenshot({ path: path.join(OUT, `舊畫面_${tag}_調整框.png`), fullPage: false });
  // 改位置（方向鍵）
  await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight'); await sleep(200);
  // 改名稱：分組、種類、主體
  const nm = ['火影忍者', '人物', '迪達拉'];
  const ins = await p.$$('#side [data-nm]');
  for (let i = 0; i < 3; i++) { await ins[i].fill(nm[i]); }
  await sleep(300);
  const h2 = await p.evaluate(() => document.querySelector('#bar h2').textContent);
  ok(`${tag}：中欄標題跟著名稱`, h2 === '火影忍者｜人物｜迪達拉', h2);
  const left = await p.evaluate(() => document.querySelector('#list').innerText);
  if (!qs) ok(`${tag}：左欄不再列舊格式題 anime-059、anime-309（2026-12-18 老大決定改用素材卡 pic-065、pic-066）`, await p.evaluate(() => !document.querySelector('#list [data-uid="anime-059"], #list [data-uid="anime-309"]')));
  const ex = await exportText();
  const line = ex.split('\n').find((l) => l.includes('anime-059')) || '';
  console.log(line);
  const o = line ? JSON.parse(line) : {};
  ok(`${tag}：匯出有 name，且是「分組｜種類｜主體」`, o.name === '火影忍者｜人物｜迪達拉', o.name);
  ok(`${tag}：匯出的 focusBox 是移動後的值`, JSON.stringify(o.focusBox) === '[22,20,40,40]', o.focusBox);
  ok(`${tag}：匯出沒有 regions／answerTextBox／tips／level／effects 變動`, !('regions' in o) && !('answerTextBox' in o) && !('tips' in o) && !('level' in o) && !('effects' in o), Object.keys(o));
  const keep = await p.evaluate((u) => JSON.stringify([ED.state.regions, ED.state.answerTextBox, ED.state.tips, ED.state.level]), bank059.uid);
  ok(`${tag}：編輯狀態的舊框原樣保留`, keep === JSON.stringify([old.regions, old.answerTextBox, old.tips, old.level]), keep.slice(0, 120));
  // 刪除放大起點、再新增
  await p.evaluate(() => document.activeElement.blur()); await p.click('#cv .box'); await p.keyboard.press('Delete'); await sleep(200);
  s = await panel();
  ok(`${tag}：刪除後圖上沒框、可「新增放大起點」`, s.boxes.length === 0 && /新增範圍/.test(s.add), [s.boxes, s.add, await p.evaluate(() => JSON.stringify(ED.state.focusBox))]);
  await p.click('#add'); await sleep(200);
  s = await panel();
  ok(`${tag}：新增後有一個放大起點、按鈕隱藏`, s.boxes.length === 1 && s.add === '');
  // 需要修圖篩選
  if (!qs) {
    await p.click('[data-i2f="fix"]'); await sleep(400);
    const lst = await p.evaluate(() => document.querySelector('#list').innerText);
    ok(`${tag}：舊格式題不列在左欄，「需要修圖」篩選也沒有 anime-059`, await p.evaluate(() => !document.querySelector('#list [data-uid="anime-059"]')), lst.slice(0, 160));
    await p.screenshot({ path: path.join(OUT, `舊畫面_${tag}_需要修圖.png`) });
  }
  if (!qs) await p.click('[data-i2f="all"]');
  // 名稱清空 → 回到沒名稱（原本沒有 name 欄，不該留下）
  await p.evaluate((u) => ED.open(u), bank059.uid); await sleep(500);
  const ins2 = await p.$$('#side [data-nm]');
  for (let i = 0; i < 3; i++) await ins2[i].fill('');
  await sleep(200);
  const nameNow = await p.evaluate(() => JSON.stringify('name' in ED.state ? ED.state.name : '(none)'));
  ok(`${tag}：名稱清空後狀態不留 name`, nameNow === '"(none)"', nameNow);
  ok(`${tag}：沒有 console 錯誤`, errs.length === 0, errs.slice(0, 3));
  await ctx.close();
}
(async () => {
  const browser = await chromium.launch();
  await run(browser, '?img=1', '強制舊畫面');
  await run(browser, '', '一般網址');
  await browser.close();
  console.log(fails ? `失敗 ${fails} 項` : '全部通過'); process.exit(fails ? 1 : 0);
})();
