// 圖片分頁新版（2026-12-19）：載入、左欄三組、送審查跳下一筆、預覽三張循環、匯出格式；順便截圖
// 執行：背景 python3 -m http.server <埠>，PORT=<埠> BASE=http://localhost:<埠>/ NODE_PATH=$(npm root -g) node tests/編輯頁/圖片新版.js
const { chromium } = require('playwright');
const BASE = process.env.BASE || `http://localhost:${process.env.PORT || 8765}/`;
const OUT = process.env.OUT || '';
let pass = 0, fail = 0;
const ok = (c, m, x) => { if (c) { pass++; console.log('PASS', m); } else { fail++; console.log('FAIL', m, x === undefined ? '' : JSON.stringify(x)); } };
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 2 });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/api\/info|404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await p.goto(BASE + 'editor.html'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(3000);
  const shot = async (n) => { if (OUT) await p.screenshot({ path: `${OUT}/${n}.png` }); };
  await p.click('[data-tab="image"]'); await p.waitForTimeout(1200);
  const tab = await p.$eval('[data-tab="image"]', (e) => e.innerText.replace(/\s+/g, ''));
  const cntTab = await p.evaluate(() => { const m = ED.items.filter((x) => x.mat); return [m.length, m.filter((x) => ED.stateOf(x).state === '未審查').length]; });
  ok(cntTab[0] > 0 && tab === `圖片${cntTab[0]}・未審查${cntTab[1]}`, '分頁文字（張數、未審查數和素材卡資料相同）', [tab, cntTab]);
  const heads = await p.$$eval('#list .sec-h:not(.i2k) .nm', (a) => a.map((x) => x.textContent));
  ok(heads.slice(0, 3).join() === '未審查,已核准,不採用', '左欄三組', heads);
  ok(!(await p.$eval('#lbar', (e) => e.innerText.trim())), '左欄上方沒有雜項');
  // 實際資料可能已經沒有未審查的圖片（12-24 全部審完）：只在測試畫面裡借 3 張當未審查，不改資料
  await p.evaluate(() => { const m = ED.items.filter((x) => x.mat && x !== ED.cur); if (m.filter((x) => ED.stateOf(x).state === '未審查').length < 3) { m.filter((x) => x.orig.state !== '未審查').slice(0, 3).forEach((x) => { x.orig.state = '未審查'; delete x.orig.sent; }); ED.renderList(); } });
  const un0 = await p.evaluate(() => ED.items.filter((x) => x.mat && ED.stateOf(x).state === '未審查').length);
  await shot('1_整頁_未審查展開');
  if (!(await p.$('#list .sec-h.i2k'))) { await p.click('#list .sec-h[data-sec="img3:已核准"]'); await p.waitForTimeout(300); }
  const sub = await p.$$eval('#list .sec-h.i2k .nm', (a) => a.map((x) => x.textContent)); ok(sub.length > 0, '已核准分第二層', sub);
  await p.click('#list .sec-h.i2k'); await p.waitForTimeout(300);
  await p.evaluate(() => { const r = document.querySelector('#list .item.in2'); if (r) r.click(); }); await p.waitForTimeout(800);
  await p.evaluate(() => document.querySelector('#list .sec-h[data-sec="img3:未審查"]').click());
  await p.waitForTimeout(300); await shot('2_已核准展開');
  // 右欄
  const labels = await p.$$eval('#side .i3l', (a) => a.map((x) => x.textContent));
  ok(labels.join() === '動作,領域,圖片類型,種類,作品,主體,特效框,單獨出題,作為插圖,補充說明', '右欄順序', labels);
  // 送審查跳下一筆
  const first = await p.evaluate(() => { const x = ED.items.find((x) => x.mat && ED.stateOf(x).state === '未審查'); ED.open(x.uid); return x.uid; });
  await p.waitForTimeout(800);
  const btns = await p.$$eval('#side .i3st button', (a) => a.map((x) => x.textContent)); ok(btns.join() === '送審查,不採用', '未審查兩鈕', btns);
  await p.click('#side [data-act="submit"]'); await p.waitForTimeout(800);
  const now = await p.evaluate(() => ED.cur && ED.cur.uid); ok(now && now !== first, '送審查後跳下一筆', [first, now]);
  const sentTag = await p.$$eval('#list .i2t.sent', (a) => a.length); ok(sentTag === 1, '已送審膠囊', sentTag);
  // 送出（貼給 Claude）後，留在未審查的素材不再顯示已送審
  await p.evaluate(() => { const k = Object.keys(ED.draft).find((u) => ED.draft[u].submit); const sent = ED.store.get('chill-editor-sent', {}) || {}; sent[k] = JSON.parse(JSON.stringify(ED.draft[k])); ED.store.set('chill-editor-sent', sent); ED.renderList(); });
  ok((await p.$$eval('#list .i2t.sent', (a) => a.length)) === 0, '送出後已送審膠囊移除');
  await p.evaluate(() => { ED.store.set('chill-editor-sent', {}); ED.renderList(); });
  await shot('3_送審查後跳下一筆');
  await p.click('#side [data-act="reject"]'); await p.waitForTimeout(600);
  const un1 = await p.evaluate(() => ED.items.filter((x) => x.mat && ED.stateOf(x).state === '未審查').length); ok(un1 === un0 - 1, '未審查數減少', [un0, un1]);
  // 預覽三張循環
  const zuid = await p.evaluate(() => ED.items.find((x) => x.mat && x.orig.effect === '放大縮小').uid);
  const muid = await p.evaluate(() => { const x = ED.items.find((x) => x.mat && x.orig.effect !== '放大縮小'); return x.uid; });
  for (const [uid, nm, want] of [[zuid, '預覽_放大縮小', 3]]) {
    await p.evaluate((u) => ED.open(u), uid); await p.waitForTimeout(900);
    await p.click('#pv'); await p.waitForTimeout(500);
    for (let i = 1; i <= want + 1; i++) {
      const st = await p.$eval('#i3pv', (e) => e.dataset.step); const w = ((i - 1) % want) + 1;
      ok(+st === w, `${nm} 第 ${i} 次點是第 ${w} 張`, st); await shot(`${nm}_${w}`);
      await p.click('#i3f'); await p.waitForTimeout(250);
    }
    await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  }
  await p.evaluate((u) => ED.open(u), muid); await p.waitForTimeout(800);
  await p.click('#side [data-fld="effect"] [data-v="馬賽克"]'); await p.waitForTimeout(400);
  await p.click('#pv'); await p.waitForTimeout(400);
  for (let i = 1; i <= 3; i++) { ok(+(await p.$eval('#i3pv', (e) => e.dataset.step)) === i, `馬賽克第 ${i} 張`); await shot(`預覽_馬賽克_${i}`); await p.click('#i3f'); await p.waitForTimeout(250); }
  await p.keyboard.press('Escape');
  await p.click('#side [data-fld="effect"] [data-v="無特效"]'); await p.click('#pv'); await p.waitForTimeout(300);
  ok((await p.$eval('#i3n', (e) => e.textContent)) === '1/1', '無特效只有全圖');
  ok(await p.$eval('#i3pv', (e) => !!e.closest('#stage')), '預覽在中欄原畫面，不開新視窗');
  ok(/第 1 步／共 1 步：全圖/.test(await p.$eval('#i3s', (e) => e.textContent)), '顯示目前步驟');
  await p.keyboard.press('Escape');
  const puid = await p.evaluate(() => (ED.items.find((x) => x.mat && x.raw.image2) || {}).uid);
  if (puid) { await p.evaluate((u) => ED.open(u), puid); await p.waitForTimeout(1200);
    const tags = await p.$$eval('#stage .ptag', (a) => a.map((x) => x.textContent)); ok(tags.join() === '題目,答案', '一組兩張同頁顯示題目、答案', tags);
    ok(await p.$eval('#ans2', (e) => e.naturalWidth > 0 && e.getBoundingClientRect().width > 50), '答案圖有顯示');
    await shot('5_一組兩張_題目答案'); }
  await p.keyboard.press('Escape');
  // 匯出
  await p.click('#copy'); await p.waitForTimeout(500);
  const out = await p.$eval('#out', (e) => e.value); console.log(out);
  ok(/【編輯結果】/.test(out) && /"mid":"M-/.test(out) && /"action":"送審查"/.test(out) && /"action":"不採用"/.test(out), '匯出格式');
  await p.click('#close').catch(() => {});
  // 全部看完
  await p.evaluate(() => { ED.items.filter((x) => x.mat).forEach((x) => { const s = ED.stateOf(x); if (s.state === '未審查') ED.patchItem(x, (q) => { q.submit = true; }); }); const x = ED.items.find((x) => x.mat); ED.open(x.uid); });
  await p.evaluate(() => { const x = ED.items.find((x) => x.mat && ED.stateOf(x).state === '未審查'); if (x) ED.open(x.uid); });
  await p.waitForTimeout(500);
  if (await p.$('#side [data-act="submit"]')) { await p.click('#side [data-act="submit"]'); await p.waitForTimeout(500); ok(/全部看完/.test(await p.$eval('#bar', (e) => e.innerText)), '全部看完訊息'); }
  await p.evaluate(() => { ED.draft = {}; ED.saveDraft && ED.saveDraft(true); });
  ok(!errs.length, 'console 沒有錯誤', errs);

  // 左欄搜尋框
  await p.evaluate(() => ED.renderList());
  const qid = await p.evaluate(() => ED.items.find((x) => x.mat).id);
  await p.fill('#lq', qid); await p.waitForTimeout(300);
  const hits = await p.$$eval('#list .item', (a) => a.map((x) => x.dataset.uid));
  ok(hits.length === 1, '搜尋框找得到素材編號', hits);
  await p.fill('#lq', ''); await p.waitForTimeout(200);

  // 已核准改欄位 → 自動退回未審查並自動送審查（老大 12-21 退回；12-24 改成自動送審）
  await p.evaluate(() => { ED.draft = {}; const x = ED.items.find((q) => q.mat); x.orig.state = '已核准'; delete x.orig.sent; ED.open(x.uid); });
  await p.waitForTimeout(600);
  ok((await p.$$eval('#side .i3st button', (a) => a.map((x) => x.textContent))).join() === '回未審,不採用', '已核准兩鈕（改前）');
  await p.fill('#side [data-txt="note"]', '自動退回測試'); await p.waitForTimeout(300);
  ok(await p.evaluate(() => ED.state.state === '未審查' && ED.state.submit === true), '改欄位後狀態自動變未審查並自動送審');
  ok((await p.$$eval('#side .i3st button', (a) => a.map((x) => x.textContent))).join() === '送審查,不採用', '右欄動作按鈕變成未審查那組');
  ok((await p.$eval('#side [data-txt="note"]', (e) => e === document.activeElement || e.value)) , '輸入中的欄位沒被重畫掉');
  await p.click('#copy'); await p.waitForTimeout(400);
  const outB = await p.$eval('#out', (e) => e.value); await p.click('#close').catch(() => {});
  ok(/"action":"送審查"/.test(outB) && /自動退回測試/.test(outB), '匯出 action 送審查', outB);
  await p.evaluate(() => { ED.draft = {}; ED.saveDraft && ED.saveDraft(true); });
  await b.close(); console.log(`結果：${pass} 通過、${fail} 失敗`); process.exit(fail ? 1 : 0);
})();
