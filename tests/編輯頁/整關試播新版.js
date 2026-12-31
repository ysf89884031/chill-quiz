// 整關試播新版（2026-12-21，老大定案）：左欄三種切換（題組｜關卡｜未審查題目）與搜尋、題組頁「N 關」與「未組成題組」、
// 關卡頁 8 組與「未組成關卡」只放散題、「猜人物」顯示、右欄頁面清單（不寫頁數、素材在第二行、無編號）、點一行中欄跳頁、
// 題組確認、關卡核准／回未審匯出、點題組右欄三項、未審查題目送審查自動跳下一題、素材下拉可搜尋並匯出、console 沒有錯誤；OUT=資料夾 會順便截圖
// 執行：背景 python3 -m http.server <埠>，PORT=<埠> BASE=http://localhost:<埠>/ NODE_PATH=$(npm root -g) node tests/編輯頁/整關試播新版.js
const { chromium } = require('playwright');
const BASE = process.env.BASE || `http://localhost:${process.env.PORT || 8765}/`;
const OUT = process.env.OUT || '';
let pass = 0, fail = 0;
const ok = (c, m, x) => { if (c) { pass++; console.log('PASS', m); } else { fail++; console.log('FAIL', m, x === undefined ? '' : JSON.stringify(x)); } };
(async () => {
  const opt = process.env.CHROME ? { executablePath: process.env.CHROME, args: ['--no-sandbox'] } : {};
  const b = await chromium.launch(opt), p = await b.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 2 });
  const errs = []; p.on('pageerror', (e) => { errs.push(e.message); if (process.env.DBG) console.log('ERR@', e.message, String(e.stack).split('\n').slice(0, 3).join(' | ')); });
  p.on('console', (m) => { if (m.type() === 'error' && !/api\/info|404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await p.goto(BASE + 'editor.html'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(3000);
  const shot = async (n) => { if (OUT) await p.screenshot({ path: `${OUT}/${n}.png` }); };
  const txt = (s) => p.$eval(s, (e) => e.innerText);
  const texts = (s) => p.$$eval(s, (a) => a.map((x) => x.innerText.replace(/\s+/g, ' ').trim()));
  const click = async (s) => { await p.click(s); await p.waitForTimeout(500); };
  const openSec = async (id) => { await p.evaluate((i) => { const h = document.querySelector(`#live-list .sec-h[data-sec="${i}"]`); if (h && h.querySelector('.ar').textContent === '▸') h.click(); }, id); await p.waitForTimeout(300); };
  await p.click('#mtabs [data-view="live"]'); await p.waitForTimeout(2500);

  /* ---- 左欄：搜尋框與三個切換 ---- */
  ok(!!(await p.$('#live-lbar #lv-search')), '左欄最上方有搜尋框');
  const tabs = await texts('#live-lbar [data-lmode]'); ok(tabs.join() === '題組,關卡,未審查題目', '三個切換按鈕', tabs);
  ok(!(await p.$('[data-lseries]')) && !(await p.$('[data-lmode="mat"]')), '沒有舊的素材與系列關卡按鈕');

  /* ---- 題組頁 ---- */
  const want = await p.evaluate(() => ({ groups: ED.groups.map((g) => g.rounds.filter((k) => k !== 'demo').length), rest: ED.rounds.concat(ED.freeRounds || []).filter((r) => !r.demo && !ED.groups.some((g) => g.rounds.includes(r.key))).length }));
  const heads = await texts('#live-list .sec-h');
  ok(heads.length === want.groups.length + 1, '題組頁第一層＝題組數＋未組成題組', heads);
  ok(heads.slice(0, want.groups.length).every((h, i) => h.endsWith(`${want.groups[i]} 關`)), '題組右側「N 關」（不含 demo）', heads);
  ok(/^[▸▾] 未組成題組 已核准 \d+ 關｜/.test(heads[heads.length - 1]) && heads[heads.length - 1].endsWith(`｜${want.rest} 關`), '最後一組「未組成題組」（已核准 N 關｜M 關，12-31）', heads[heads.length - 1]);
  // 第一組展開、第二層照 groups.rounds 順序、沒有 demo、沒有散題
  const g0 = await p.evaluate(() => ED.groups[0].rounds.filter((k) => k !== 'demo'));
  const g0rows = await p.$$eval('#live-list [data-lr]', (a) => a.map((x) => x.dataset.lr));
  ok(JSON.stringify(g0rows.slice(0, g0.length)) === JSON.stringify(g0), '第二層＝該題組關卡（照順序）', g0rows);
  ok(await p.$('#live-list .sec-h.on') !== null, '點題組：該題組反白');
  ok((await p.$$eval('#lv-if', (a) => a.length)) === 1, '中欄有投影預覽 iframe');
  const ctl = await texts('#live-stage .lv-ctl button'); ok(ctl.join() === '◀ 上一步,下一步 ▶,↺ 重來,⛶ 全螢幕,▶ 全螢幕整關試播', '中欄按鈕在預覽上方', ctl);
  const above = await p.evaluate(() => document.querySelector('.lv-ctl').getBoundingClientRect().bottom <= document.querySelector('#lv-frame').getBoundingClientRect().top + 1);
  ok(above, '按鈕在預覽上方');
  const pvKey = await p.evaluate(() => document.querySelector('#lv-if').src);
  const firstR = await p.evaluate(() => ED.groups[0].rounds.find((k) => k !== 'demo'));
  ok(pvKey.includes('preview=round%3A' + firstR), '點題組載入該題組第一關預覽', pvKey);
  // 題組右欄三項
  const labs = await texts('#live-side .i3l'); ok(labs.join() === '動作,題組名稱,說明', '題組右欄只三項', labs);
  ok(!/頁面清單|追分/.test(await txt('#live-side')), '題組右欄不放關卡順序與追分');
  ok((await texts('#live-side [data-act]')).join() === '確認,回未審', '題組動作兩按鈕');
  ok((await txt('#live-side')).includes('目前：未確認'), '題組目前狀態');
  const gd = await p.$eval('#lv-gdesc', (e) => e.value); ok(gd === (await p.evaluate(() => ED.groups[0].desc)), '題組說明是 groups 的 desc');
  await shot('1_題組頁');
  // 題組：改名稱、說明、確認
  await p.fill('#lv-gname', '測試題組'); await p.fill('#lv-gdesc', '測試說明\n第二行'); await click('#live-side [data-act="確認"]');
  ok((await txt('#live-side')).includes('目前：已確認'), '按確認：目前已確認');
  // 搜尋
  await p.fill('#lv-search', '知識・'); await p.waitForTimeout(300);
  const sr = await p.$$eval('#live-list [data-lr]', (a) => a.map((x) => x.innerText)); ok(sr.length > 0 && sr.every((t) => /知識・/.test(t)), '搜尋：只留符合的關卡並全展開', sr);
  await p.fill('#lv-search', ''); await p.waitForTimeout(200);

  /* ---- 關卡頁 ---- */
  await click('#live-lbar [data-lmode="round"]');
  const h2 = await texts('#live-list .sec-h'); const names = h2.map((h) => h.replace(/^[▸▾]\s*/, '').replace(/\s+(已核准 \d+ 關｜)?\d+\s*[關題]$/, ''));
  ok(names.join() === '系列關卡,知識題,品牌,動畫,影視,歌曲,未組成關卡', '關卡頁第一層 7 組（冷知識、硬知識合併成知識題）', names);
  const roundTotal = await p.evaluate(() => ED.rounds.length + (ED.freeRounds || []).length);   // 含獨立關卡（12-30）
  const sum = h2.slice(0, 6).reduce((n, h) => n + (+/(\d+)\s*關$/.exec(h)[1]), 0); ok(sum === roundTotal, '六類關卡數相加＝全部關卡（含示範關）', [sum, roundTotal]);
  ok(/關/.test(h2[0]) && h2.slice(0, 6).every((h) => /關$/.test(h)), '關卡組右側「N 關」');
  const looseN = await p.evaluate(() => { const used = new Set(); ED.rounds.concat(ED.freeRounds || []).forEach((r) => r.ids.forEach((i) => used.add(i))); return ED.items.filter((it) => it.src === 'bank' && !it.mat && !it.music && !it.vid && !it.done && it.raw && it.raw.type && (it.raw.status || 'on') !== 'off' && !used.has(it.id)).length; });
  ok(/題$/.test(h2[6]) && +/(\d+)\s*題/.exec(h2[6])[1] >= looseN, '未組成關卡右側「N 題」（至少含一般散題）', [h2[6], looseN]);
  // 展開未組成關卡：只放散題（不是關卡）
  await p.evaluate(() => document.querySelector('#live-list .sec-h[data-sec="loose"]').click()); await p.waitForTimeout(400);
  const lr = await p.$$eval('#live-list [data-lq]', (a) => a.map((x) => x.dataset.lq));
  ok(lr.length > 0 && (await p.$$eval('#live-list [data-lq]', (a) => a.every((x) => x.querySelector('small').textContent === x.dataset.lq))), '未組成關卡列的是題目（文字前 20 字＋題號）', lr.slice(0, 3));
  const usedAny = await p.evaluate((ids) => ids.some((id) => ED.rounds.some((r) => r.ids.includes(id))), lr);
  ok(!usedAny, '散題沒有出現在任何關卡');
  ok(!(await p.evaluate(() => [...document.querySelectorAll('#live-list [data-lq]')].some((x) => ED.itemOfQid(x.dataset.lq) && ED.itemOfQid(x.dataset.lq).raw && ED.itemOfQid(x.dataset.lq).raw.status === 'off'))), '散題不含停用的題目');
  await p.evaluate(() => document.querySelector('#live-list .sec-h[data-sec="loose"]').click()); await p.waitForTimeout(200);
  // 猜人物顯示：只有資料裡還有「我是誰 N」的關卡才檢查（12-23 命題員已拆 who1、who3，who2 改名）
  if (await p.evaluate(() => ED.rounds.some((r) => /^我是誰 \d/.test(r.name)))) {
    await p.fill('#lv-search', '猜人物'); await p.waitForTimeout(300);
    const who = await texts('#live-list [data-lr] .lb'); ok(who.length >= 1 && who.every((t) => /^猜人物 \d/.test(t)), '「我是誰 N」顯示成「猜人物 N」', who);
  }
  await p.fill('#lv-search', ''); await p.waitForTimeout(200);

  /* ---- 點關卡：右欄頁面清單（一般關卡） ---- */
  // 關卡 key 照實際資料挑（命題員會重組關卡，不寫死；12-26）
  const K = await p.evaluate(() => { const rs = ED.rounds.filter((r) => !r.demo && !r.series), pre = (r, k) => r.ids.filter((i) => String(i).startsWith(k + '-')).length > r.ids.length / 2;
    const cold = rs.filter((r) => r.topic === '冷知識'); return { c1: (cold[0] || {}).key, c2: (cold[1] || {}).key, who: (rs.find((r) => pre(r, 'who') || pre(r, 'pic')) || rs.find((r) => r.ids.some((i) => /^(who|pic)-/.test(String(i)))) || {}).key, song: (rs.find((r) => pre(r, 'ksong')) || {}).key }; });
  ok(K.c1 && K.c2 && K.who && K.song, '實際資料找得到測試用的關卡', K);
  await openSec('c:知識題');
  await p.click(`#live-list [data-lr="${K.c1}"]`); await p.waitForTimeout(4500);
  const l3 = await texts('#live-side .i3l'); ok(l3.join() === '動作,關卡名稱', '關卡右欄：動作、關卡名稱', l3);
  const ph = await txt('#lv-pgh'); const rows = await texts('#lv-pages .pgrow');
  ok(new RegExp(`^頁面清單（共 ${rows.length} 頁）$`).test(ph), '頁面清單標題寫總頁數', [ph, rows.length]);
  ok(rows[0].startsWith('標題頁'), '第一行標題頁', rows[0]);
  ok(rows.some((r) => /^第 1 題\s題目：/.test(r)) && rows.some((r) => /^第 1 題\s答案：/.test(r)) && rows.some((r) => /^第 10 題\s答案：/.test(r)), '每題一行題目、一行答案', rows.slice(0, 6));
  ok(!rows.some((r) => /共 \d+ 頁|第 \d+ 頁/.test(r)), '行裡不寫頁數');
  ok(!/^說明頁/.test(rows[1] || ''), '第 1 題前沒有說明頁（跟投影端一樣，12-23 起）', rows.slice(0, 3));
  const cur0 = await p.$$eval('#lv-pages .pgrow.on', (a) => a.length); ok(cur0 === 1, '目前播放行反白（1 行）', cur0);
  ok((await txt('#lv-pages .pgrow.on')).startsWith('標題頁'), '一開始反白標題頁');
  await shot('3_關卡頁_一般');
  // 點一行：跳到那一頁
  const rowI = rows.findIndex((r) => /^第 3 題\s答案：/.test(r));
  await p.click(`#lv-pages [data-pg="${rowI}"]`); await p.waitForTimeout(6500);
  const onT = await txt('#lv-pages .pgrow.on'); ok(/^第 3 題\s答案：/.test(onT), '點「第 3 題 答案」中欄跳到該頁並反白', onT);
  const st3 = await p.evaluate(() => { const d = document.querySelector('#lv-if').contentDocument.getElementById('stage'); return d.dataset.screen + '/' + d.classList.contains('is-revealed'); }); ok(st3 === 'q/true', 'iframe 真的在公布答案畫面', st3);
  await p.click('#live-stage [data-lv="next"]'); await p.waitForTimeout(1500);
  ok(/^第 4 題\s題目：/.test(await txt('#lv-pages .pgrow.on')), '按下一步：反白跟著走到第 4 題題目', await txt('#lv-pages .pgrow.on'));
  await p.click('#live-stage [data-lv="prev"]'); await p.waitForTimeout(1500);
  ok(/^第 3 題\s答案：/.test(await txt('#lv-pages .pgrow.on')), '按上一步：反白退回第 3 題答案');
  // 全螢幕整關試播
  await p.click('#live-stage [data-lv="fsplay"]'); await p.waitForTimeout(2500);
  const fs1 = await p.evaluate(() => !!document.fullscreenElement && document.fullscreenElement.id);
  ok(fs1 === 'lv-frame', '▶ 全螢幕整關試播：進入全螢幕', fs1);
  ok((await txt('#lv-st')).length >= 0 && /標題頁|載入中/.test(await p.$eval('#lv-st', (e) => e.textContent)), '全螢幕整關試播從第 1 頁（標題頁）開始', await p.$eval('#lv-st', (e) => e.textContent));
  await p.keyboard.press('ArrowRight'); await p.waitForTimeout(1200);
  await p.evaluate(() => document.exitFullscreen && document.fullscreenElement && document.exitFullscreen()); await p.waitForTimeout(500);
  // 關卡改名、核准、回未審
  await p.fill('#lv-rname', '改名測試'); await p.waitForTimeout(200);
  ok((await texts('#live-side [data-act]')).join() === '核准關卡,回未審', '關卡動作兩按鈕');
  await click('#live-side [data-act="核准"]');
  ok((await txt('#live-side')).includes('目前：已按核准，尚未送出'), '按核准關卡：目前已按核准，尚未送出');
  ok(!(await p.$eval(`[data-lr="${K.c1}"]`, (e) => !!e.querySelector('.cap-un, .cap-re'))), '核准後沒有膠囊');
  // 還沒核准的關卡要有膠囊（真的 review.json 裡已核准的話就不會有，照實際資料判斷）
  const c2ok = await p.evaluate(async (k) => { const j = await (await fetch('bank/review.json', { cache: 'no-store' })).json(); return !!(j.approvedRounds || {})[k]; }, K.c2);
  ok(c2ok || await p.$(`[data-lr="${K.c2}"] .cap-un`) !== null, '還沒核准的關卡名稱旁有橘色「未核准」膠囊');
  await p.click(`#live-list [data-lr="${K.c2}"]`); await p.waitForTimeout(800);
  await click('#live-side [data-act="回未審"]');
  ok((await txt('#live-side')).includes('目前：未核准'), '關卡回未審：目前未核准');
  const cnt = await txt('#copy'); ok(/儲存（\d+ 項）/.test(cnt) && !/（0 項）/.test(cnt), '儲存計數增加', cnt);
  /* ---- 系列關卡頁面清單 ---- */
  await openSec('c:系列關卡');
  await p.click('#live-list [data-lr="OPID"]'); await p.waitForTimeout(5000);
  const srows = await p.$$eval('#lv-pages .pgrow', (a) => a.map((x) => ({ t: x.querySelector('.pt').textContent, m: [...x.querySelectorAll('.pm')].map((m) => m.textContent) })));
  ok(srows.length >= 17, '系列關卡頁面清單', srows.length);
  const withM = srows.filter((r) => r.m.length);
  ok(withM.length > 0, '有素材的頁，素材寫在第二行', srows.slice(0, 4));
  ok(srows.some((r) => r.m.some((m) => m === '音樂：風をさがして')), '系列關卡主題曲取 rounds 該關 song（音樂：風をさがして）', withM.slice(0, 3));
  ok(!srows.some((r) => /M-\d{4}/.test(r.t + r.m.join())), '不寫素材編號');
  const imgRows = await p.evaluate(async () => { const out = []; for (const id of ['pic-038-person1', 'ksong-004']) { out.push(id); } return out; });
  await shot('2_關卡頁_系列');
  // 有圖片素材的關卡：猜人物
  for (const c of ['系列關卡', '知識題', '品牌', '動畫', '影視', '歌曲']) await openSec('c:' + c);   // 每次展開會重畫左欄，所以一組一組開
  await p.click(`#live-list [data-lr="${K.who}"]`); await p.waitForTimeout(5000);
  const wrows = await p.$$eval('#lv-pages .pgrow', (a) => a.map((x) => ({ t: x.querySelector('.pt').textContent, m: [...x.querySelectorAll('.pm')].map((m) => m.textContent) })));
  ok(wrows.some((r) => r.m.some((m) => /^圖片：/.test(m)) && /題目：|答案：/.test(r.t)), '有圖片題的關卡：圖片素材寫在題目行第二行（圖片：主體）', wrows.slice(0, 4));
  ok(!wrows.some((r) => /M-\d{4}|\.jpg|\.png/.test(r.t + r.m.join())), '有圖片題的關卡：沒有編號、沒有檔名');
  // 歌曲關卡
  for (const c of ['系列關卡', '知識題', '品牌', '動畫', '影視', '歌曲']) await openSec('c:' + c);   // 每次展開會重畫左欄，所以一組一組開
  await p.click(`#live-list [data-lr="${K.song}"]`); await p.waitForTimeout(5000);
  const krows = await p.$$eval('#lv-pages .pgrow', (a) => a.map((x) => ({ t: x.querySelector('.pt').textContent, m: [...x.querySelectorAll('.pm')].map((m) => m.textContent) })));
  ok(krows.some((r) => r.m.some((m) => /^音樂：/.test(m))), '歌曲關卡：音樂素材寫在第二行（音樂：歌名）', krows.slice(0, 3));
  ok(!krows.some((r) => /M-\d{4}|\.mp3/.test(r.t + r.m.join())), '歌曲關卡：沒有編號、沒有檔名');
  // 匯出
  await click('#copy'); const out1 = await p.$eval('#out', (e) => e.value);
  ok(/【編輯結果】/.test(out1), '匯出出現【編輯結果】');
  const lines = out1.split('\n').slice(1).map((l) => { try { return JSON.parse(l); } catch (e) { return null; } });
  const c1ids = await p.evaluate((k) => ED.rounds.find((r) => r.key === k).ids, K.c1);
  ok(lines.some((l) => l && l.round === K.c1 && l.name === '改名測試' && l.action === '核准' && JSON.stringify(l.ids) === JSON.stringify(c1ids)), '關卡行：round、name、action 核准、ids', lines);
  ok(lines.some((l) => l && l.round === K.c2 && l.action === '回未審' && !('name' in l)), '關卡行：回未審（沒改名不帶 name）');
  const gl = lines.find((l) => l && l.group); ok(gl && gl.name === '測試題組' && gl.desc === '測試說明\n第二行' && gl.action === '確認', '題組行：group、name、desc、action', gl);
  ok(!lines.some((l) => l && l.round && Object.keys(l).some((k) => !['round', 'name', 'action', 'ids'].includes(k))), '關卡行只有 round／name／action／ids');
  await p.click('#close');

  /* ---- 未審查題目 ---- */
  const PB = await p.evaluate(async () => { const r = await fetch('bank/pending.json', { cache: 'no-store' }); const j = await r.json(); const it = j.items || [].concat(...Object.values(j.batches || {})); const names = []; it.forEach((q) => { const b = q.batch || '未分類'; if (!names.includes(b)) names.push(b); }); return { names, n: it.length, first: names[0] || '', firstN: it.filter((q) => (q.batch || '未分類') === names[0]).length }; });
  if (PB.n >= 2) {   // 要有兩題以上才測得出「按完跳下一題」
  await p.click('#live-lbar [data-lmode="unrev"]'); await p.waitForTimeout(2500);
  const ub = await texts('#live-list .sec-h'); ok(ub.map((h) => h.replace(/^[▸▾]\s*/, '').replace(/\s+\d+\s*題$/, '')).join() === PB.names.join(), '未審查題目第一層：照 bank/pending.json 的 batch', [ub, PB.names]);
  ok(ub.every((h) => /\d+ 題$/.test(h)), '每組右側「N 題」');
  const total = ub.reduce((n, h) => n + +/(\d+) 題$/.exec(h)[1], 0); ok(total === PB.n, '未審查題目總數＝bank/pending.json 題數', [total, PB.n]);
  ok((await p.$$eval('#live-list [data-uq]', (a) => a.length)) > 0, '展開組第二層是題目');
  ok(!!(await p.$('#live-stage .uq-pv')), '中欄顯示題目預覽');
  const acts = await texts('#live-stage .uq-bar [data-uact]'); ok(acts.map((s) => s.replace(/[A-Z]$/, '')).join() === '送審查,不採用', '中欄上方兩大按鈕：送審查、不採用（中間是略過，見 審題快捷鍵.js）', acts);
  const bs = await p.evaluate(() => { const g = (s) => getComputedStyle(document.querySelector(s)); return { a: g('[data-uact="送審查"]').color, r: g('[data-uact="不採用"]').color, rb: g('[data-uact="不採用"]').backgroundColor }; });
  ok(bs.a === 'rgb(46, 125, 50)' && bs.r === 'rgb(198, 40, 40)' && bs.rb === 'rgb(255, 255, 255)', '送審查綠框綠字、不採用紅框白底紅字', bs);
  const ids = await p.$$eval('#live-list [data-uq]', (a) => a.map((x) => x.dataset.uq));
  // 挑一題有錯誤選項的未審查題目來測（命題員的待審題可能第一題是問答題；12-26）
  const wq = await p.evaluate(async () => { const j = await (await fetch('bank/pending.json', { cache: 'no-store' })).json(); const it = j.items || [].concat(...Object.values(j.batches || {})); const q = it.find((x) => Array.isArray(x.wrong) && x.wrong.length); return q && q.id; });
  if (wq && !(await p.$(`#live-list [data-uq="${wq}"]`))) { const hs = await p.$$('#live-list .sec-h'); for (const h of hs) { if (await p.$(`#live-list [data-uq="${wq}"]`)) break; await h.click().catch(() => {}); await p.waitForTimeout(200); } }
  if (wq) { await p.click(`#live-list [data-uq="${wq}"]`); await p.waitForTimeout(600); }
  const labsU = await texts('#live-side .i3l'); ok(labsU.filter((s) => s !== '審題備註').slice(0, 4).join() === '作答方式,題目,答案,錯誤選項' && labsU.includes('補充說明') && labsU.includes('題目用素材') && labsU.includes('答案用素材'), '右欄欄位：題目、答案、錯誤選項、補充說明、題目用素材、答案用素材', labsU);
  const nW = await p.$$eval('[data-uw]', (a) => a.length); const nDD = await p.$$eval('#live-side .mdd', (a) => a.length);
  ok(nDD === nW + 3, '答案與每個錯誤選項旁各一個素材選單（另有題目用、答案用）', [nW, nDD]);
  // 改字
  const first = wq || ids[0];   // 目前打開的那一題
  await p.fill('[data-uf="question"]', '改過的題目？'); await p.fill('[data-uf="note"]', '改過的說明'); await p.fill('[data-uw="0"]', '改過的錯誤一'); await p.waitForTimeout(300);
  ok((await txt('#live-stage .uq-q')).includes('改過的題目'), '改字後中欄預覽即時更新');
  // 素材下拉
  await p.click('[data-mdd="q"] .mdd-cur'); await p.waitForTimeout(200);
  const grp0 = await texts('.mdd-box .mdd-g'); ok(grp0.join() === '圖片,音樂' || grp0.join() === '圖片,音樂,影片', '下拉分類：圖片／音樂（／影片）', grp0);
  const imgCnt = await p.evaluate(() => ED.items.filter((x) => x.mat && ED.stateOf(x).state === '已核准').length);
  const optN = await p.$$eval('.mdd-box .mdd-o:not(.clear)', (a) => a.length);
  const musCnt = await p.evaluate(() => ED.items.filter((x) => x.music && ED.stateOf(x).state === '已核准').length);
  const vidCnt = await p.evaluate(() => ED.items.filter((x) => x.vid).reduce((n, x) => n + ((x.orig && x.orig.segments) || []).filter((g) => g.state === '已核准').length, 0));
  ok(optN === imgCnt + musCnt + vidCnt, '只列已核准的素材（圖片＋音樂＋影片片段）', [optN, imgCnt, musCnt, vidCnt]);
  ok(!(await p.$$eval('.mdd-box .mdd-o', (a) => a.some((x) => /M-\d{4}/.test(x.textContent)))), '下拉不顯示編號');
  ok(!!(await p.$('.mdd-box .mdd-o.clear')), '有「不使用素材」可清除');
  await p.fill('.mdd-q', '周杰倫'); await p.waitForTimeout(300);
  const filtered = await texts('.mdd-box .mdd-o:not(.clear)'); ok(filtered.length > 0 && filtered.every((t) => /周杰倫/.test(t)), '打字搜尋（比對名稱與作品／歌手）', filtered.slice(0, 3));
  const pickTxt = filtered[0]; await p.click('.mdd-box .mdd-o:not(.clear)'); await p.waitForTimeout(200);
  ok((await txt('[data-mdd="q"] .mdd-cur')).includes(pickTxt.split(' ')[0]), '選好後下拉顯示所選素材', await txt('[data-mdd="q"] .mdd-cur'));
  // 答案用素材：選圖片
  await p.click('[data-mdd="a"] .mdd-cur'); await p.fill('.mdd-q', '五條悟'); await p.waitForTimeout(200); await p.click('.mdd-box .mdd-o:not(.clear)'); await p.waitForTimeout(200);
  // 錯誤選項旁素材
  await p.click('[data-uw="0"] ~ .mdd .mdd-cur'); await p.fill('.mdd-q', '五條悟'); await p.waitForTimeout(200); await p.click('.mdd-box .mdd-o:not(.clear)'); await p.waitForTimeout(200);
  await shot('4_未審查題目');
  // 送審查 → 自動跳下一題
  await click('[data-uact="送審查"]');
  const nowId = await p.evaluate(() => document.querySelector('#live-list .item.on').dataset.uq);
  ok(nowId && nowId !== first, '按送審查自動跳到下一題（別的未審查題目）', [first, nowId]);
  ok(await p.$(`#live-list [data-uq="${first}"] .cap-ok`) !== null, '送審後左欄該題出現「已送審」膠囊');
  await click('[data-uact="不採用"]');
  const nowId2 = await p.evaluate(() => (document.querySelector('#live-list .item.on') || {}).dataset?.uq); ok(nowId2 && nowId2 !== nowId && nowId2 !== first, '按不採用自動跳到下一題', [nowId, nowId2]);
  ok(await p.$(`#live-list [data-uq="${nowId}"] .cap-no`) !== null, '不採用的題目左欄有膠囊');
  await click('#copy'); const out2 = await p.$eval('#out', (e) => e.value);
  const l2 = out2.split('\n').slice(1).map((l) => { try { return JSON.parse(l); } catch (e) { return null; } }).filter(Boolean);
  const qa = l2.find((l) => l.id === first);
  ok(qa && qa.question === '改過的題目？' && qa.note === '改過的說明' && qa.wrong && qa.wrong[0] === '改過的錯誤一' && qa.action === '送審查', '匯出：題號、改過的 question／note／wrong、action 送審查', qa);
  ok(qa && /^M-\d{4}/.test(qa.qMat || '') && /^M-\d{4}/.test(qa.aMat || '') && qa.optMat && qa.optMat['改過的錯誤一'] && /^M-\d{4}/.test(qa.optMat['改過的錯誤一']), '匯出：qMat、aMat、optMat（選項文字→素材編號）', qa);
  ok(!('answer' in qa), '沒改的欄位不匯出');
  const qb = l2.find((l) => l.id === nowId); ok(qb && qb.action === '不採用' && Object.keys(qb).join() === 'id,action', '匯出：不採用一行', qb);
  await p.click('#close');
  // 搜尋（未審查）
  await p.fill('#lv-search', PB.first); await p.waitForTimeout(300);
  ok((await p.$$eval('#live-list [data-uq]', (a) => a.length)) >= PB.firstN, '未審查搜尋：批次名稱符合時列出該批全部題目', [PB.first, PB.firstN]);
  await p.fill('#lv-search', '');
  // 重新整理後草稿還在
  await p.reload(); await p.waitForTimeout(3500);
  const kept = await p.evaluate(() => Object.keys(ED.draft).filter((k) => k.startsWith('act:')).length); ok(kept >= 5, '重新整理後草稿保留', kept);
  await p.evaluate(() => { ED.draft = {}; ED.saveDraft && ED.saveDraft(true); });
  } else console.log('略過 未審查題目檢查：bank/pending.json 不到 2 題');
  ok(!errs.length, 'console 沒有錯誤', errs);
  await b.close();
  console.log(`結果：${pass} 通過、${fail} 失敗`); process.exit(fail ? 1 : 0);
})();
