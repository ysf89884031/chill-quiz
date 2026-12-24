// 聲音分頁新版（2026-12-20，讀 bank/music.json）：三組與第二層、右欄順序、送審查跳下一筆與已送審／待填詞膠囊、
// 片段三膠囊切換與整首灰掉、前奏限制、空耳／歌詞填空展開、倒放鍵、匯出格式、console 無錯誤；OUT=資料夾 會順便截圖
// 執行：背景 python3 -m http.server <埠>，PORT=<埠> BASE=http://localhost:<埠>/ NODE_PATH=$(npm root -g) node tests/編輯頁/音樂新版.js
const { chromium } = require('playwright');
const BASE = process.env.BASE || `http://localhost:${process.env.PORT || 8765}/`;
const OUT = process.env.OUT || '';
let pass = 0, fail = 0;
const ok = (c, m, x) => { if (c) { pass++; console.log('PASS', m); } else { fail++; console.log('FAIL', m, x === undefined ? '' : JSON.stringify(x)); } };
(async () => {
  const opt = process.env.CHROME ? { executablePath: process.env.CHROME, args: ['--no-sandbox'] } : {};
  const b = await chromium.launch(opt), p = await b.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 2 });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/api\/info|404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await p.goto(BASE + 'editor.html'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(3000);
  // 測試起點固定：全部當成未審查、沒送審（資料會隨審查進度變，測試不受影響）
  await p.evaluate(() => { ED.items.filter((x) => x.music).forEach((x) => { x.orig.state = '未審查'; delete x.orig.sent; delete x.orig.date; }); if (ED.state && ED.cur && ED.cur.music) { ED.state.state = '未審查'; delete ED.state.sent; } ED.store.set('chill-editor-sections', {}); ED.renderTabs(); ED.renderList(); });
  const shot = async (n) => { if (OUT) await p.screenshot({ path: `${OUT}/${n}.png` }); };
  const open = async (uid) => { await p.evaluate((u) => ED.open(u), uid); await p.waitForTimeout(900); };
  await p.click('[data-tab="audio"]'); await p.waitForTimeout(1200);
  const tab = await p.$eval('[data-tab="audio"]', (e) => e.innerText.replace(/\s+/g, ''));
  const nAll = await p.evaluate(() => ED.items.filter((x) => x.music).length), nUn = await p.evaluate(() => ED.items.filter((x) => x.music && (x.orig.state || '未審查') === '未審查').length);
  ok(new RegExp(`聲音.*${nAll}.*未審查${nUn}`).test(tab), '分頁文字', tab);
  ok(nAll >= 183, '讀到 music.json 全部', nAll);
  const heads = await p.$$eval('#list .sec-h:not(.i2k) .nm', (a) => a.map((x) => x.textContent));
  ok(heads.slice(0, 3).join() === '未審查,已核准,不採用', '左欄三組', heads);
  ok(!(await p.$eval('#lbar', (e) => e.innerText.trim())), '左欄上方沒有雜項');
  const names = await p.$$eval('#list .item .lb', (a) => a.map((x) => x.childNodes[0].textContent));
  ok(names.length === nUn, '未審查直接列全部', [names.length, nUn]);
  const sorted = names.slice().sort((x, y) => x.localeCompare(y, 'zh-Hant')); ok(JSON.stringify(sorted) === JSON.stringify(names), '依名稱排序');
  const fmtOk = await p.evaluate(() => ED.items.filter((x) => x.music && (x.orig.state || '未審查') === '未審查').every((x) => { const o = x.orig, a = o.singer || o.work, want = a ? a + '｜' + o.title : o.title; return [...document.querySelectorAll('#list .item')].some((r) => r.dataset.uid === x.uid && r.querySelector('.lb').childNodes[0].textContent === want); }));
  ok(fmtOk, '名稱格式 歌手｜歌名／作品｜歌名／歌名');
  const nF = await p.$$eval('#list .i2t.fill', (a) => a.length), want = await p.evaluate(() => ED.items.filter((x) => x.music && (x.orig.state || '未審查') === '未審查' && x.orig.play === '歌詞填空' && !(x.orig.segments || []).some((g) => g.lyrics)).length);
  ok(nF === want && want > 0, '待填詞膠囊', [nF, want]);
  // 準備：把一部分改成已核准（各玩法）、一首不採用
  await p.evaluate(() => { const m = ED.items.filter((x) => x.music); const plays = ['空耳', '猜作品', '猜歌手', '猜歌名', '歌詞填空', '系列背景', '']; plays.forEach((pl, i) => { const x = m.find((q) => (q.orig.play || '') === pl && ED.stateOf(q).state === '未審查'); if (x) ED.patchItem(x, (s) => { s.state = '已核准'; }); }); ED.patchItem(m[m.length - 1], (s) => { s.state = '不採用'; }); });
  await p.waitForTimeout(300);
  await p.click('#list .sec-h[data-sec="mus3:已核准"]'); await p.waitForTimeout(300);
  const sub = await p.$$eval('#list .sec-h.i2k .nm', (a) => a.map((x) => x.textContent)); ok(sub.join() === PL(), '已核准第二層（依玩法，沒填的未分配）', sub);
  function PL() { return '空耳,猜作品,猜歌手,猜歌名,歌詞填空,系列背景,未分配'; }
  await p.evaluate(() => document.querySelector('#list .sec-h[data-sec="mus3:未審查"]').click());
  for (const id of sub.map((n) => 'mus3:已核准|' + n)) { await p.evaluate((i) => document.querySelector(`#list .sec-h[data-sec="${i}"]`).click(), id); await p.waitForTimeout(100); }
  await p.waitForTimeout(300); await shot('2_已核准展開到第二層');
  await p.evaluate(() => document.querySelector('#list .sec-h[data-sec="mus3:未審查"]').click()); await p.waitForTimeout(300);
  // 右欄
  const first = await p.evaluate(() => { const x = ED.items.find((q) => q.music && ED.stateOf(q).state === '未審查' && !q.orig.segments.length && !q.orig.sent); return x.uid; });
  await open(first); await shot('1_整頁_未審查展開');
  const labels = await p.$$eval('#side .i3l', (a) => a.map((x) => x.textContent));
  ok(labels.join() === '動作,歌手,歌名,玩法,作品,年份,補充說明,素材編號,音檔位置,審查日期', '右欄順序', labels);
  const sel = await p.$$eval('#side select[data-sel="play"] option', (a) => a.map((x) => x.textContent)); ok(sel.join() === '未選,空耳,猜作品,猜歌手,猜歌名,歌詞填空,系列背景', '玩法是 select', sel);
  const btns = await p.$$eval('#side .i3st button', (a) => a.map((x) => x.textContent)); ok(btns.join() === '送審查,不採用', '未審查兩鈕', btns);
  const mid = await p.$eval('#bar h2', (e) => e.innerText); ok(/\.mp3.*M-\d{4}/s.test(mid), '標題＝檔名＋素材編號', mid);
  ok((await p.$$eval('#ctl *', (a) => a.length)) === 0, '中欄沒有檢視／工具／修改那排');
  ok((await p.$$eval('#stage .mctl button', (a) => a.map((x) => x.textContent.replace(/\s/g, '')))).join() === '▶播放,＋從播放位置新增一段,還原', '三個按鈕');
  // 玩法 select 改值
  await p.selectOption('#side select[data-sel="play"]', '猜歌手'); await p.waitForTimeout(300);
  ok(await p.evaluate((u) => ED.stateOf(ED.items.find((x) => x.uid === u)).play === '猜歌手', first), '改玩法');
  // 片段：新增（第 1 段預設整首＋素材，之後 前奏→副歌→中間 循環；sid 接續）
  await p.click('#m-add'); await p.waitForTimeout(300);
  const g0 = await p.evaluate(() => ED.state.segments[0]); ok(g0.part === '整首' && g0.role === '素材' && g0.start === 0 && /^M-\d{4}-01$/.test(g0.sid) && !('mode' in g0), '第 1 段預設整首、素材', g0);
  ok(await p.$eval('#segs .srow[data-i="0"] [data-cap="role"]', (e) => e.classList.contains('off')), '只有 1 段時性質鎖定');
  await p.evaluate(() => { const a = document.querySelector('#m-add'); a.click(); a.click(); a.click(); a.click(); }); await p.waitForTimeout(200);
  ok((await p.evaluate(() => ED.state.segments.map((g) => g.part).join())) === '整首,前奏,副歌,中間,前奏', '新增段落預設 整首→前奏→副歌→中間→前奏', await p.evaluate(() => ED.state.segments.map((g) => g.part)));
  await p.evaluate(() => { ED.state.segments.splice(3); }); await p.click('#segs .srow[data-i="0"]'); await p.waitForTimeout(100);
  ok((await p.evaluate(() => ED.state.segments.map((g) => g.sid.slice(-2)).join())) === '01,02,03', 'sid 接續');
  await p.click('#segs .srow[data-i="2"] [data-del]'); await p.click('#m-add'); await p.waitForTimeout(200);
  ok((await p.evaluate(() => ED.state.segments.map((g) => g.sid.slice(-2)).join())) === '01,02,06', '刪除的號不重用（04、05 已用過）');
  await p.click('#segs .srow[data-i="2"] [data-del]'); await p.waitForTimeout(200);
  // 膠囊切換：段落
  const cap = (i, k) => `#segs .srow[data-i="${i}"] [data-cap="${k}"]`, txt = (i, k) => p.$eval(cap(i, k), (e) => e.textContent.replace('↻', '').trim());
  const seq = []; for (let i = 0; i < 5; i++) { await p.click(cap(0, 'part')); seq.push(await txt(0, 'part')); }
  ok(seq.join() === '前奏,主歌,副歌,中間,整首', '段落切換 整首→前奏→主歌→副歌→中間→整首', seq);
  const g1 = await p.evaluate(() => ED.state.segments[0]); ok(g1.part === '整首' && g1.start === 0 && g1.role === '素材' && !('mode' in g1) && g1.end > 30, '整首自動 0 到結尾、素材、一般', g1);
  ok(await p.$eval(cap(0, 'role'), (e) => e.classList.contains('off')) && await p.$eval(cap(0, 'mode'), (e) => e.classList.contains('off')), '整首的性質與片段玩法灰掉');
  await p.click(cap(0, 'role')); await p.click(cap(0, 'mode'));
  ok((await txt(0, 'role')) === '素材' && (await txt(0, 'mode')) === '一般', '整首灰掉不能切');
  await shot('3a_整首灰');
  await p.click(cap(0, 'part')); // 整首→前奏
  const gBack = await p.evaluate(() => ED.state.segments[0]);
  ok(gBack.part === '前奏' && gBack.end - gBack.start <= 10.05 && gBack.end - gBack.start > 0, '整首切回前奏時長度還原（不再是整首）', gBack);
  await p.click(cap(0, 'part')); await p.click(cap(0, 'part')); await p.click(cap(0, 'part')); await p.click(cap(0, 'part')); // 前奏→主歌→副歌→中間→整首
  // 第 2 段：先切到副歌，再測性質、玩法
  while ((await txt(1, 'part')) !== '副歌') await p.click(cap(1, 'part'));
  const rs = []; for (let i = 0; i < 3; i++) { await p.click(cap(1, 'role')); rs.push(await txt(1, 'role')); }
  ok(rs.join() === '答案,素材,題目', '性質切換 題目→答案→素材→題目', rs);
  const ms = []; for (let i = 0; i < 4; i++) { await p.click(cap(1, 'mode')); ms.push(await txt(1, 'mode')); }
  ok(ms.join() === '空耳,歌詞填空,倒放,一般', '片段玩法切換', ms);
  // 前奏限制
  await p.click(cap(1, 'mode')); // 空耳
  await p.fill('#segs .srow[data-i="1"] [data-f="original"]', '原歌詞一'); await p.fill('#segs .srow[data-i="1"] [data-f="mondegreen"]', '空耳歌詞一');
  ok((await p.$$('#segs .srow[data-i="1"] .ex textarea')).length === 2, '空耳展開兩個文字框');
  ok((await txt(1, 'role')) === '素材' && await p.$eval(cap(1, 'role'), (e) => e.classList.contains('off')), '空耳固定是素材');
  ok(!/暫停點/.test(await p.$eval('#segs .srow[data-i="1"] .ex', (e) => e.innerText)), '空耳沒有暫停點');
  await p.click(cap(1, 'part')); await p.click(cap(1, 'part')); await p.click(cap(1, 'part')); await p.click(cap(1, 'part')); await p.click(cap(1, 'part')); // 副歌→中間→整首→前奏
  // 以上 5 下：副歌→中間→整首→前奏→主歌→副歌，所以再回到前奏
  while ((await txt(1, 'part')) !== '前奏') await p.click(cap(1, 'part'));
  ok((await txt(1, 'mode')) === '一般', '切到前奏時空耳自動改回一般');
  const ms2 = []; for (let i = 0; i < 4; i++) { await p.click(cap(1, 'mode')); ms2.push(await txt(1, 'mode')); }
  ok(ms2.join() === '倒放,一般,倒放,一般', '前奏的片段玩法只剩 一般／倒放', ms2);
  while ((await txt(1, 'part')) !== '副歌') await p.click(cap(1, 'part'));
  await p.click(cap(1, 'mode')); await p.click(cap(1, 'mode')); // 倒放、(循環)一般→空耳
  while ((await txt(1, 'mode')) !== '空耳') await p.click(cap(1, 'mode'));
  ok((await p.$eval('#segs .srow[data-i="1"] [data-f="original"]', (e) => e.value)) === '原歌詞一', '切回空耳文字還在');
  // 歌詞填空 + 暫停點
  await p.click('#m-add'); await p.waitForTimeout(200);
  await p.evaluate(() => { const g = ED.state.segments[2]; g.start = 100; g.end = 110; });
  while ((await txt(2, 'mode')) !== '歌詞填空') await p.click(cap(2, 'mode'));
  await p.fill('#segs .srow[data-i="2"] [data-f="lyrics"]', '愛像一陣風，吹完它就[走]');
  await p.click('#segs .srow[data-i="2"] [data-pzmv="0.5"]'); await p.waitForTimeout(200);
  ok((await p.evaluate(() => ED.state.segments[2].pause)) === 100.5, '暫停點 +0.5', await p.evaluate(() => ED.state.segments[2]));
  // 倒放鍵
  await p.click('#m-add'); await p.waitForTimeout(200);
  while ((await txt(3, 'mode')) !== '倒放') await p.click(cap(3, 'mode'));
  ok(!!(await p.$('#segs .srow[data-i="3"] .rvplay')), '倒放片段有播放鍵');
  ok(!(await p.$('#segs .srow[data-i="1"] .rvplay')), '非倒放沒有播放鍵');
  await p.evaluate(() => { ED.state.segments[3].start = 20; ED.state.segments[3].end = 30; ED.state.segments[3].sid = ED.state.segments[3].sid; });
  await p.click('#segs .srow[data-i="3"] .rvplay'); await p.waitForTimeout(400);
  const rvOn = await p.$eval('#segs .srow[data-i="3"] .rvplay', (e) => e.classList.contains('on')); console.log('倒放按下後狀態', rvOn);
  await p.click('#segs .srow[data-i="3"] .rvplay').catch(() => {});
  await p.evaluate(() => document.querySelector('#side').scrollTop = 0);
  await shot('3_多段片段_空耳_歌詞填空_倒放_整首灰');
  await p.evaluate(() => { document.querySelector('#stage').scrollTop = 999; }); await shot('3b_片段卡往下');
  // 送審查跳下一筆
  const cur = await p.evaluate(() => ED.cur.uid);
  const sentBefore = await p.$$eval('#list .i2t.sent', (a) => a.length);
  await p.click('#side [data-act="submit"]'); await p.waitForTimeout(900);
  const now = await p.evaluate(() => ED.cur && ED.cur.uid); ok(now && now !== cur, '送審查後跳下一筆', [cur, now]);
  ok((await p.evaluate((u) => ED.items.find((x) => x.uid === u).orig.sent !== true && ED.stateOf(ED.items.find((x) => x.uid === u)).submit === true, cur)), '本機記下已送審');
  const sentAfter = await p.$$eval('#list .i2t.sent', (a) => a.length); ok(sentAfter === sentBefore + 1, '已送審膠囊', [sentBefore, sentAfter]);
  ok(await p.evaluate(() => !ED.stateOf(ED.cur).submit && !ED.cur.orig.sent), '下一筆是還沒送審的');
  await shot('4_送審查後跳下一筆');
  await p.click('#side [data-act="reject"]'); await p.waitForTimeout(600);
  // 已核准的按鈕
  const apUid = await p.evaluate(() => ED.items.find((x) => x.music && ED.stateOf(x).state === '已核准').uid); await open(apUid);
  ok((await p.$$eval('#side .i3st button', (a) => a.map((x) => x.textContent))).join() === '回未審,不採用', '已核准兩鈕');
  const noUid = await p.evaluate(() => ED.items.find((x) => x.music && ED.stateOf(x).state === '不採用').uid); await open(noUid);
  ok((await p.$$eval('#side .i3st button', (a) => a.map((x) => x.textContent))).join() === '回未審,送審查', '不採用兩鈕');
  // 匯出
  await p.click('#copy'); await p.waitForTimeout(500);
  const out = await p.$eval('#out', (e) => e.value); console.log(out);
  const lines = out.split('\n').slice(1).map((l) => JSON.parse(l));
  const me = lines.find((l) => l.mid === first.slice(4));
  ok(/【編輯結果】/.test(out) && me && me.action === '送審查' && me.play === '猜歌手' && Array.isArray(me.segments) && me.segments.length === 4, '匯出：mid、改過欄位、整個片段陣列、action', me);
  ok(me.segments.every((g) => !('mode' in g) || ['空耳', '歌詞填空', '倒放'].includes(g.mode)) && !('mode' in me.segments[0]) && me.segments[1].mode === '空耳' && me.segments[1].original === '原歌詞一' && me.segments[2].lyrics.includes('[走]') && me.segments[2].pause === 100.5, '匯出：一般片段不寫 mode、片段用 music.json 欄位');
  ok(lines.some((l) => l.action === '不採用') && lines.some((l) => l.action === '回未審' || l.action === '送審查'), '匯出各種 action');
  await p.click('#close').catch(() => {});
  // 全部看完
  await p.evaluate(() => { ED.items.filter((x) => x.music).forEach((x) => { if (ED.stateOf(x).state === '未審查') ED.patchItem(x, (q) => { q.submit = true; }); }); });
  const lastUn = await p.evaluate(() => { const x = ED.items.find((q) => q.music && ED.stateOf(q).state === '未審查'); return x && x.uid; });
  if (lastUn) { await open(lastUn); await p.click('#side [data-act="submit"]'); await p.waitForTimeout(500); ok(/全部看完/.test(await p.$eval('#bar', (e) => e.innerText)), '全部看完訊息'); await shot('5_全部看完'); }
  await p.evaluate(() => { ED.draft = {}; ED.saveDraft && ED.saveDraft(true); });
  ok(!errs.length, 'console 沒有錯誤', errs);

  // 左欄搜尋框
  await p.evaluate(() => ED.renderList());
  const qid = await p.evaluate(() => ED.items.find((x) => x.music).id);
  await p.fill('#lq', qid); await p.waitForTimeout(300);
  const hits = await p.$$eval('#list .item', (a) => a.map((x) => x.dataset.uid));
  ok(hits.length === 1, '搜尋框找得到素材編號', hits);
  await p.fill('#lq', ''); await p.waitForTimeout(200);

  // 已核准改欄位 → 自動退回未審查並自動送審查（老大 12-21 退回；12-24 改成自動送審）
  await p.evaluate(() => { ED.draft = {}; const x = ED.items.find((q) => q.music); x.orig.state = '已核准'; delete x.orig.sent; ED.open(x.uid); });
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
