// 影片分頁新版（2026-12-21，讀 bank/videos.json）：左欄三組與「未審查 N 段」膠囊、搜尋、右欄順序（沒有領域、沒有遮罩）、
// 點片段卡切換右欄、內容欄寫入並匯出、送審查後跳下一段、新增與刪除片段匯出、舊格式可讀、已核准改欄位自動退回未審查並自動送審查；OUT=資料夾 會順便截圖
// 執行：背景 python3 -m http.server <埠>，PORT=<埠> BASE=http://localhost:<埠>/ NODE_PATH=$(npm root -g) node tests/編輯頁/影片新版.js
const { chromium } = require('playwright');
const BASE = process.env.BASE || `http://localhost:${process.env.PORT || 8765}/`;
const OUT = process.env.OUT || '';
let pass = 0, fail = 0;
const ok = (c, m, x) => { if (c) { pass++; console.log('PASS', m); } else { fail++; console.log('FAIL', m, x === undefined ? '' : JSON.stringify(x)); } };
(async () => {
  const opt = process.env.CHROME ? { executablePath: process.env.CHROME, args: ['--no-sandbox'] } : {};
  const b = await chromium.launch(opt), p = await b.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 2 });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/api\/info|404|Failed to load resource|MEDIA_ERR|media resource/.test(m.text())) errs.push(m.text()); });
  await p.goto(BASE + 'editor.html'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(3000);
  const shot = async (n) => { if (OUT) await p.screenshot({ path: `${OUT}/${n}.png` }); };
  const open = async (uid) => { await p.evaluate((u) => ED.open(u), uid); await p.waitForTimeout(700); };
  const exportLines = async () => { await p.click('#copy'); await p.waitForTimeout(400); const out = await p.$eval('#out', (e) => e.value); await p.click('#close').catch(() => {}); return { out, lines: out.split('\n').slice(1).filter(Boolean).map((l) => JSON.parse(l)) }; };
  // 測試起點固定：用假資料覆蓋前 4 部影片的片段（A＝未審查＋已核准；B＝全已核准；C＝全不採用；D＝舊格式 3 段沒有 state、subject）
  const seed = () => p.evaluate(() => {
    const v = ED.items.filter((x) => x.vid), mk = (x, segs, work) => { x.orig.segments = segs.map((g, i) => Object.assign({ sid: x.id + '-0' + (i + 1), role: '素材' }, g)); if (work) x.orig.work = work; else delete x.orig.work; };
    mk(v[0], [{ start: 1, end: 11, state: '未審查', subject: '甲一' }, { start: 20, end: 30, state: '已核准', subject: '甲二', date: '2026-12-20' }], '作品甲');
    mk(v[1], [{ start: 1, end: 9, state: '已核准', subject: '乙一', date: '2026-12-20' }, { start: 12, end: 18, state: '已核准', subject: '乙二' }], '作品乙');
    mk(v[2], [{ start: 1, end: 5, state: '不採用', subject: '丙一' }], '作品丙');
    mk(v[3], [{ start: 0, end: 10 }, { start: 12, end: 20 }, { start: 25, end: 35 }], '作品丁');
    v.slice(4).forEach((x) => mk(x, [{ start: 1, end: 5, state: '未審查', subject: '其他' }], '其他作品')); // 第 5 部起也固定成未審查，不受實際審查進度影響
    ED.close(); ED.draft = {}; ED.store.set('chill-editor-sections', {}); ED.renderTabs(); ED.renderList();
    return v.slice(0, 4).map((x) => x.uid);
  });
  await p.click('[data-tab="video"]'); await p.waitForTimeout(1200);
  const [uA, uB, uC, uD] = await seed();
  const n = await p.evaluate(() => ED.items.filter((x) => x.vid).length); ok(n >= 4, '讀到 videos.json', n);
  const tab = await p.$eval('[data-tab="video"]', (e) => e.innerText.replace(/\s+/g, '')); ok(new RegExp(`影片.*${n}.*未審查`).test(tab), '分頁文字', tab);
  const heads = await p.$$eval('#list .sec-h .nm', (a) => a.map((x) => x.textContent)); ok(heads.join() === '未審查,已核准,不採用', '左欄三組', heads);
  const cnts = await p.$$eval('#list .sec-h .cnt', (a) => a.map((x) => +x.textContent)); ok(cnts[0] === n - 2 && cnts[1] === 1 && cnts[2] === 1, '三組數量（含全部影片）', cnts);
  ok(await p.evaluate((u) => { const r = document.querySelector(`#list .item[data-uid="${u}"]`); return r && /作品甲｜甲一/.test(r.innerText) && /未審查 1 段/.test(r.innerText); }, uA), '甲：名稱＝作品｜內容、膠囊 未審查 1 段');
  ok(await p.evaluate((u) => { const r = document.querySelector(`#list .item[data-uid="${u}"]`); return r && /作品丁/.test(r.innerText) && /未審查 3 段/.test(r.innerText); }, uD), '丁（舊格式）：未審查 3 段');
  ok(!(await p.evaluate((u) => { const r = document.querySelector(`#list .item[data-uid="${u}"]`); return r && /未審查 \d/.test(r.innerText); }, uC)), '全不採用沒有未審查膠囊'); // 不採用組預設收合，下面搜尋再看
  ok(!(await p.$eval('#lbar', (e) => e.innerText.trim())), '左欄上方只有搜尋框');
  // 搜尋：mid 與名稱；有字時符合的分組展開
  await p.fill('#lq', await p.evaluate((u) => ED.items.find((x) => x.uid === u).id, uB)); await p.waitForTimeout(300);
  ok((await p.$$eval('#list .item', (a) => a.length)) === 1 && (await p.$eval('#list .item', (e) => /作品乙/.test(e.innerText))), '搜尋素材編號（已核准組自動展開）');
  await p.fill('#lq', '作品丙'); await p.waitForTimeout(300);
  ok((await p.$$eval('#list .item', (a) => a.length)) === 1 && (await p.$eval('#list .item', (e) => /作品丙/.test(e.innerText))), '搜尋名稱（不採用組自動展開）');
  await p.click('[data-tab="audio"]'); await p.waitForTimeout(500); await p.click('[data-tab="video"]'); await p.waitForTimeout(700);
  ok((await p.$eval('#lq', (e) => e.value)) === '', '切分頁後搜尋框清空');
  // 打開甲：中欄與右欄
  await open(uA); await shot('1_整頁_未審查');
  const labels = await p.$$eval('#side .i3l', (a) => a.map((x) => x.textContent));
  ok(labels.join() === '動作,名稱,內容,暫停點,作品,補充說明,素材編號,影片位置,審查日期', '右欄順序（沒有領域）', labels);
  ok(!/領域|遮罩/.test(await p.$eval('#main', (e) => e.innerText)), '沒有領域、遮罩框字樣');
  ok((await p.$$('#stage .mask, #stage [data-mask], #stage .box')).length === 0, '沒有遮罩框元素');
  ok((await p.$$eval('#stage .mctl button', (a) => a.map((x) => x.textContent.replace(/\s/g, '')))).join() === '▶播放,＋從播放位置新增一段,還原', '三個按鈕');
  ok(/\.mp4.*M-\d{4}/s.test(await p.$eval('#bar h2', (e) => e.innerText)), '標題＝檔名＋素材編號');
  ok((await p.$$eval('#side .i3st button', (a) => a.map((x) => x.textContent))).join() === '送審查,不採用', '未審查兩鈕');
  ok(await p.$eval('#side textarea[data-seg="subject"]', (e) => e.placeholder === '主題或台詞' && e.value === '甲一'), '內容欄（提示文字、值）');
  const nm = await p.$eval('#side .i3row:nth-child(2) .ro', (e) => e.textContent); ok(/^[^\s]+-1$/.test(nm) && !/\.mp4/.test(nm), '名稱＝檔名去副檔名-段號', nm);
  ok((await p.$eval('#side .i3row:last-child .ro', (e) => e.textContent)) === '尚未審查', '審查日期尚未審查');
  ok((await p.$$eval('#segs .srow', (a) => a.length)) === 2 && (await p.$$eval('#tl .seg', (a) => a.length)) === 2, '兩張片段卡、時間軸兩段');
  ok(await p.$eval('#segs .srow[data-i="0"]', (e) => e.classList.contains('sel')) && /素材/.test(await p.$eval('#segs .srow[data-i="0"] .caps', (e) => e.innerText)), '預設選第 1 段、右側灰色素材');
  // 點片段卡切換右欄
  await p.click('#segs .srow[data-i="1"] .sl b'); await p.waitForTimeout(200);
  ok(await p.$eval('#side textarea[data-seg="subject"]', (e) => e.value === '甲二') && (await p.$eval('#side .i3row:nth-child(2) .ro', (e) => /-2$/.test(e.textContent))), '點第 2 段，右欄換成第 2 段');
  ok((await p.$$eval('#side .i3st button', (a) => a.map((x) => x.textContent))).join() === '回未審,不採用', '已核准段兩鈕');
  ok((await p.$eval('#side .i3row:last-child .ro', (e) => e.textContent)) === '2026-12-20', '審查日期顯示該段 date');
  ok(await p.$eval('#segs .srow[data-i="1"]', (e) => e.classList.contains('sel')), '被選的卡有 sel 框線');
  await shot('2_選第2段右欄');
  // 內容欄寫入並匯出（先回第 1 段）
  await p.click('#segs .srow[data-i="0"] .sl b'); await p.waitForTimeout(150);
  await p.fill('#side textarea[data-seg="subject"]', '改過的內容'); await p.waitForTimeout(200);
  ok(await p.evaluate(() => ED.state.segments[0].subject === '改過的內容'), '內容寫入該段 subject');
  ok(await p.evaluate((u) => /改過的內容/.test(document.querySelector(`#list .item[data-uid="${u}"]`).innerText), uA), '左欄名稱跟著更新');
  await p.fill('#side [data-txt="work"]', '作品甲改'); await p.waitForTimeout(150);
  let ex = await exportLines();
  ok(ex.lines.some((l) => l.sid === uA.slice(4) + '-01' && l.subject === '改過的內容' && !('action' in l)), '匯出：一段一行、改過的欄位', ex.out);
  ok(ex.lines.some((l) => l.mid === uA.slice(4) && l.work === '作品甲改' && !('sid' in l)), '匯出：作品另一行');
  // 作品改了，同一部已核准的段全部退回（甲二）
  ok(ex.lines.some((l) => l.sid === uA.slice(4) + '-02' && l.action === '送審查'), '改整部共用欄位，該部已核准的段退回未審並自動送審', ex.out);
  // 新增、刪除片段
  await p.click('#m-add'); await p.waitForTimeout(200);
  const newSid = await p.evaluate(() => ED.state.segments[ED.state.segments.length - 1].sid); ok(newSid === uA.slice(4) + '-03', '新增段 sid＝mid-下一號', newSid);
  await p.fill('#side textarea[data-seg="subject"]', '新的一段'); await p.waitForTimeout(150);
  await p.click('#segs .srow[data-i="1"] [data-del]'); await p.waitForTimeout(200);
  await p.click('#m-add'); await p.waitForTimeout(200);
  ok((await p.evaluate(() => ED.state.segments.map((g) => g.sid.slice(-2)).join())) === '01,03,04', '刪掉的號不重用（02 已用過）');
  await p.click('#segs .srow[data-i="2"] [data-del]'); await p.waitForTimeout(200);
  ex = await exportLines();
  ok(ex.lines.some((l) => l.sid.endsWith('-02') && l.action === '刪除' && Object.keys(l).length === 3), '匯出：刪除的段', ex.out);
  ok(ex.lines.some((l) => l.sid.endsWith('-03') && l.new === true && l.subject === '新的一段' && 'start' in l && 'end' in l), '匯出：新增的段 new＋完整欄位', ex.out);
  ok(!ex.lines.some((l) => (l.sid || '').endsWith('-04')), '新增又刪掉的段不匯出');
  // 送審查後跳下一段：丁（舊格式 3 段）
  await open(uD);
  ok(await p.$eval('#side textarea[data-seg="subject"]', (e) => e.value === ''), '舊格式：沒有 subject 當空白');
  ok((await p.$$eval('#side .i3st button', (a) => a.map((x) => x.textContent))).join() === '送審查,不採用', '舊格式：沒有 state 當未審查');
  await p.click('#side [data-act="submit"]'); await p.waitForTimeout(500);
  ok((await p.evaluate(() => ED.cur.uid)) === uD && await p.$eval('#segs .srow[data-i="1"]', (e) => e.classList.contains('sel')), '送審查後跳到同一部的下一段');
  ok(await p.evaluate((u) => /已送審/.test(document.querySelector(`#list .item[data-uid="${u}"]`).innerText) && /未審查 3 段/.test(document.querySelector(`#list .item[data-uid="${u}"]`).innerText), uD), '已送審膠囊，未審查段數不變');
  await p.click('#side [data-act="reject"]'); await p.waitForTimeout(400);
  ok(await p.$eval('#segs .srow[data-i="2"]', (e) => e.classList.contains('sel')), '不採用後跳第 3 段');
  ok(await p.evaluate((u) => /未審查 2 段/.test(document.querySelector(`#list .item[data-uid="${u}"]`).innerText), uD), '不採用後未審查段數減 1');
  await p.click('#side [data-act="submit"]'); await p.waitForTimeout(700);
  const cur = await p.evaluate(() => ED.cur && ED.cur.uid);
  ok(cur === uA, '同一部都處理完，跳到下一部未審查影片（甲）', cur);
  ex = await exportLines();
  const sidD = uD.slice(4);
  ok(ex.lines.filter((l) => l.mid === sidD).map((l) => l.action).join() === '送審查,不採用,送審查', '匯出：丁三段 action', ex.out);
  // 已核准改欄位→自動退回未審查（乙：全已核准）
  await open(uB); await shot('3a_已核准未改');
  ok((await p.$$eval('#side .i3st button', (a) => a.map((x) => x.textContent))).join() === '回未審,不採用', '乙第 1 段是已核准');
  await p.evaluate(() => { ED.draft = {}; });
  await p.fill('#side textarea[data-seg="subject"]', '乙一改'); await p.waitForTimeout(300);
  ok((await p.$$eval('#side .i3st button', (a) => a.map((x) => x.textContent))).join() === '送審查,不採用', '改內容後，右欄按鈕變成未審查那組');
  ok(await p.evaluate(() => ED.state.segments[0].state === '未審查' && ED.state.segments[1].state === '已核准'), '只退回被改的那一段');
  ok(await p.evaluate((u) => /未審查 1 段/.test(document.querySelector(`#list .item[data-uid="${u}"]`).innerText), uB), '左欄：乙出現在未審查組、膠囊 1 段');
  await shot('3_已核准改欄位後退回未審查');
  await p.click('#segs .srow[data-i="1"] [data-mv="1"]'); await p.waitForTimeout(300);
  ok(await p.evaluate(() => ED.state.segments[1].state === '未審查'), '改起訖也退回未審');
  ex = await exportLines();
  ok(ex.lines.some((l) => l.sid.endsWith('-01') && l.subject === '乙一改' && l.action === '送審查') && ex.lines.some((l) => l.sid.endsWith('-02') && 'start' in l && l.action === '送審查'), '匯出：自動送審查', ex.out);
  ok(!errs.length, 'console 沒有錯誤', errs);
  await p.evaluate(() => { ED.draft = {}; ED.saveDraft && ED.saveDraft(true); });
  await b.close(); console.log(`結果：${pass} 通過、${fail} 失敗`); process.exit(fail ? 1 : 0);
})();
