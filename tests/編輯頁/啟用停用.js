// 圖片分頁啟用／停用 實測（2026-12-18：老大決定啟用停用由老大決定，圖片分頁加回勾選）
// 用法：python3 -m http.server 8791 後，PORT=8791 NODE_PATH=$(npm root -g) node tests/編輯頁/啟用停用.js
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path');
const BASE = `http://localhost:${process.env.PORT || 8765}/`;
const OUT = path.join(__dirname, '..', '..', 'inbox', '產出', process.env.OUT_DIR || '2026-12-18_編輯頁狂人_啟用停用與欄位一致');
fs.mkdirSync(OUT, { recursive: true });
let fails = 0, passes = 0;
const ok = (n, c, x) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${x !== undefined ? '  → ' + (typeof x === 'string' ? x : JSON.stringify(x)) : ''}`); c ? passes++ : fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
  const p = await ctx.newPage(); const errs = [];
  p.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  await p.goto(BASE + 'editor.html'); 
  await p.waitForFunction(() => window.ED && ED.items && ED.items.length > 100 && ED.cur, null, { timeout: 60000 });
  await sleep(1000);
  const exportText = () => p.evaluate(() => { document.querySelector('#copy').click(); const t = document.querySelector('#out').value; document.querySelector('#close').click(); return t; });
  const open = async (uid) => { await p.evaluate((u) => ED.open(u), uid); await sleep(700); };
  const side = () => p.evaluate(() => ({ on: !!document.querySelector('#side .onbar'), off: !!document.querySelector('#side .offbar'), ro: !!document.querySelector('#side .offbar.ro'), first: (document.querySelector('#side .onbar, #side .offbar') || {}).innerText || '', top: (() => { const e = document.querySelector('#side .onbar, #side .offbar'); return e ? e.getBoundingClientRect().top - document.querySelector('#side').getBoundingClientRect().top : -1; })() }));
  const hasLine = (t, id, v) => new RegExp(`${id}[^\\n]*"status"\\s*:\\s*"${v}"|${id}[^\\n]*status[^\\n]*${v}`).test(t);

  // 1. 停用中的素材卡（新圖入庫但停用）
  const offs = await p.evaluate(() => ED.items.filter((x) => x.tab === 'image' && x.src === 'bank' && x.element && x.raw.status === 'off').map((x) => x.uid));
  ok('找到停用中的素材卡', offs.length > 0, offs);
  const uid = offs.includes('pic-065') ? 'pic-065' : offs[0];
  await open(uid);
  let s = await side();
  ok(`${uid} 右欄有「已停用＋重新啟用」且非唯讀`, s.off && !s.ro && !!(await p.$('#side button[data-status="on"]')), s.first);
  ok(`${uid} 啟用列在右欄最上方（含待確認前）`, s.top >= 0 && s.top < 160, s.top);
  await p.screenshot({ path: path.join(OUT, '啟用停用_01_停用中_' + uid + '.png') });
  await p.click('#side button[data-status="on"]'); await sleep(700);
  s = await side();
  ok('按重新啟用後變「使用中＋停用」', s.on && !!(await p.$('#side button[data-status="off"]')), s.first);
  let t = await exportText();
  ok('匯出【編輯結果】出現 status on 行', hasLine(t, uid, 'on'), t.split('\n').filter((l) => l.includes(uid)).join(' | ').slice(0, 300));
  await p.screenshot({ path: path.join(OUT, '啟用停用_02_重新啟用後.png') });
  await p.click('#side button[data-status="off"]'); await sleep(700);
  t = await exportText();
  ok('改回原狀（停用）後 status 行消失', !t.split('\n').some((l) => l.includes(uid) && /status/.test(l)), t.slice(0, 200));

  // 2. 使用中的素材卡 → 停用
  const on1 = await p.evaluate(() => (ED.items.find((x) => x.tab === 'image' && x.src === 'bank' && x.element && x.raw.mid && x.raw.status !== 'off') || {}).uid);
  await open(on1);
  s = await side();
  ok(`${on1} 使用中：右欄有「使用中＋停用」`, s.on && !s.off, s.first);
  await p.click('#side button[data-status="off"]'); await sleep(700);
  s = await side();
  ok('停用後變「已停用＋重新啟用」', s.off && !s.ro, s.first);
  const lst = await p.evaluate((u) => { const b = document.querySelector(`#list [data-uid="${u}"]`); return b ? b.className : null; }, on1);
  ok('左欄該卡淡化（paused/off 樣式）', lst == null || /paused|off/.test(lst), lst);
  t = await exportText();
  ok('匯出出現 status off 行', hasLine(t, on1, 'off'), t.split('\n').filter((l) => l.includes(on1)).join(' | ').slice(0, 300));
  await p.screenshot({ path: path.join(OUT, '啟用停用_03_停用使用中的卡.png') });
  await p.click('#side button[data-status="on"]'); await sleep(700);
  t = await exportText();
  ok('改回原狀後 status 行消失', !t.split('\n').some((l) => l.includes(on1) && /status/.test(l)));

  // 3. 舊格式圖片題（沒有 mid）
  const oldU = await p.evaluate(() => (ED.items.find((x) => x.tab === 'image' && x.src === 'bank' && !x.element) || {}).uid);
  if (oldU) {
    await open(oldU); s = await side();
    ok(`舊格式題 ${oldU} 右欄有啟用／停用按鈕`, (s.on || s.off) && !s.ro, s.first);
    await p.screenshot({ path: path.join(OUT, '啟用停用_04_舊格式題_' + oldU + '.png') });
    const was = s.on; await p.click(`#side button[data-status="${was ? 'off' : 'on'}"]`); await sleep(700);
    t = await exportText();
    ok('舊格式題匯出出現 status 行', hasLine(t, oldU, was ? 'off' : 'on'), t.split('\n').filter((l) => l.includes(oldU)).join(' | ').slice(0, 200));
    await p.click(`#side button[data-status="${was ? 'on' : 'off'}"]`); await sleep(500);
  } else ok('舊格式題（無則略過）', true, '本庫沒有舊格式圖片題');

  // 4. 左欄開關也可切換
  await open(on1);
  const sw = await p.$(`#list [data-uid="${on1}"] [data-sw]`);
  if (sw) { await sw.click(); await sleep(500); ok('左欄開關可停用', (await side()).off); await sw.click(); await sleep(300); }

  // 5. 已綁定關卡內：不擋、只跳提示
  const lockInfo = await p.evaluate(() => { const lk = ED.mr.lockedKeys().find((k) => !ED.mr.workIds(k)); if (!lk) return null; const ids = ED.mr.lockIds(lk) || []; const it = ED.items.find((x) => x.tab === 'image' && x.element && x.raw.mid && ED.mr.matLock(x.raw.mid)); return it ? { uid: it.uid, lk } : { none: lk }; });
  if (lockInfo && lockInfo.uid) {
    await open(lockInfo.uid); await p.click('#side button[data-status="off"]'); await sleep(500);
    const toast = await p.evaluate(() => document.body.innerText.match(/已綁定的關卡[^\n]*/)?.[0] || '');
    ok('綁定關卡內的素材卡可停用且跳提示', (await side()).off && /已綁定/.test(toast), toast);
    await p.click('#side button[data-status="on"]'); await sleep(300);
  } else ok('綁定關卡內素材（目前資料沒有，略過）', true, JSON.stringify(lockInfo));

  ok('console 沒有錯誤', errs.length === 0, errs.join(' ; ').slice(0, 400));
  console.log(`\n通過 ${passes}／失敗 ${fails}`);
  await browser.close(); process.exit(fails ? 1 : 0);
})();
