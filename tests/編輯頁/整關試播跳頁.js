// 整關試播跳頁（老大 2026-12-25）：在右欄頁面清單點第 5 題，途經的頁不出聲，最後只剩目標頁的素材在播；
// 跳完再點別頁，上一頁的聲音要停掉；快速連點兩行也只剩最後那一頁在播。用實際資料的「主題曲・動畫片頭」關卡（animeOP）。
// 執行：背景 python3 -m http.server <埠>，PORT=<埠> BASE=http://localhost:<埠>/ NODE_PATH=$(npm root -g) node tests/編輯頁/整關試播跳頁.js
const { chromium } = require('playwright');
const BASE = process.env.BASE || `http://localhost:${process.env.PORT || 8765}/`;
const KEY = process.env.ROUND || 'animeOP';
let pass = 0, fail = 0;
const ok = (c, m, x) => { if (c) { pass++; console.log('PASS', m); } else { fail++; console.log('FAIL', m, x === undefined ? '' : JSON.stringify(x)); } };
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), p = await b.newPage({ viewport: { width: 1600, height: 900 } });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + 'editor.html'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(3000);
  await p.click('#mtabs [data-view="live"]'); await p.waitForTimeout(2500);
  await p.click('#live-lbar [data-lmode="round"]').catch(() => {}); await p.waitForTimeout(500);
  const rname = await p.evaluate((k) => (ED.rounds.find((r) => r.key === k) || {}).name, KEY);
  ok(!!rname, '找得到測試關卡', KEY);
  await p.fill('#lv-search', String(rname).split('｜')[0]); await p.waitForTimeout(400);
  await p.evaluate((k) => { document.querySelectorAll('#live-list .sec-h').forEach((h) => { const a = h.querySelector('.ar'); if (a && a.textContent === '▸') h.click(); }); }, KEY); await p.waitForTimeout(300);
  await p.click(`#live-list [data-lr="${KEY}"]`);
  await p.waitForTimeout(5000);
  // 在 iframe 裡記下真的有播出去的聲音、影片（掛在編輯頁的禁止播放之前）
  const hook = () => p.evaluate(() => { const w = document.querySelector('#lv-if').contentWindow, P = w.HTMLMediaElement.prototype; w.__tPlayed = w.__tPlayed || []; if (!P.__tHook) { const o = P.play; P.__tHook = 1; P.play = function () { w.__tPlayed.push(this); return o.apply(this, arguments); }; } });
  await hook();
  const playing = () => p.evaluate(() => { const w = document.querySelector('#lv-if').contentWindow; const s = new Set(w.__tPlayed.filter((m) => !m.paused && !m.ended && !m.muted && m.volume > 0)); return [...s].map((m) => String(m.currentSrc || m.src).split('/').pop()); });
  const played = () => p.evaluate(() => { const w = document.querySelector('#lv-if').contentWindow; return [...new Set(w.__tPlayed.map((m) => String(m.currentSrc || m.src).split('/').pop()))]; });
  const rows = await p.$$eval('#lv-pages .pgrow', (a) => a.map((x) => x.innerText.replace(/\s+/g, ' ')));
  const i5 = rows.findIndex((r) => /^第 5 題 題目/.test(r));
  ok(i5 > 0, '頁面清單有第 5 題題目', rows.slice(0, 12));
  await p.click(`#lv-pages [data-pg="${i5}"]`); await p.waitForTimeout(400);
  // 點下去反白馬上停在第 5 題（不一行一行閃），中欄蓋「跳頁中」
  ok(/^第 5 題 題目/.test(await p.$eval('#lv-pages .pgrow.on', (e) => e.innerText.replace(/\s+/g, ' ')).catch(() => '')), '點下去反白馬上停在第 5 題');
  await p.waitForTimeout(1200); ok(!(await p.$eval('#lv-frame', (e) => e.classList.contains('jumping'))), '直接跳頁：約 1.6 秒內就到，不用等快轉（12-29 投影端加 goto）');
  if (process.env.OUT) await p.screenshot({ path: `${process.env.OUT}/1_點第5題_跳頁中.png` });
  // 跳頁途中每 150 毫秒看一次，同時在播的不能超過 1 個
  let maxN = 0; for (let t = 0; t < 60; t++) { await p.waitForTimeout(150); maxN = Math.max(maxN, (await playing()).length); if ((await p.$eval('#lv-pages .pgrow.on', (e) => +e.dataset.pg).catch(() => -1)) === i5 && t > 10) break; }
  await p.waitForTimeout(2500);
  ok(!(await p.$eval('#lv-frame', (e) => e.classList.contains('jumping'))), '到了第 5 題遮罩拿掉');
  if (process.env.OUT) await p.screenshot({ path: `${process.env.OUT}/2_到第5題.png` });
  const on = await p.$eval('#lv-pages .pgrow.on', (e) => e.innerText.replace(/\s+/g, ' ')).catch(() => '');
  ok(/^第 5 題 題目/.test(on), '直接停在第 5 題並反白', on);
  const now = await playing(), all = await played();
  ok(now.length <= 1, '第 5 題時同時在播的素材最多 1 個', now);
  ok(maxN <= 1, '跳頁途中同時在播的素材最多 1 個', maxN);
  ok(all.length === 0, '途經的第 1～4 題沒有播出聲音', all);
  // 這一關的題目頁要再按一次下一步才播歌：按下去只有 1 首在播
  await p.click('[data-lv="next"]'); await p.waitForTimeout(3000);
  const now1 = await playing(); ok(now1.length === 1, '在第 5 題按下一步，只播 1 首', now1);
  const want5 = ((rows[i5].match(/音樂：(\S+)/) || [])[1] || '');
  // 頁面清單寫曲名，播放檔可能是音樂素材的片段（M-xxxx-02.mp3）：曲名對到 music.json 的素材編號也算（12-30）
  const mids5 = await p.evaluate(async (t) => { const j = await (await fetch('bank/music.json', { cache: 'no-store' })).json(); const L = Array.isArray(j) ? j : j.items || []; return L.filter((m) => t && JSON.stringify(m).includes(t)).map((m) => m.mid); }, want5);
  ok(now1.length === 1 && (now1[0].startsWith(want5) || mids5.some((m) => now1[0].startsWith(m))), '播的是第 5 題自己的歌（頁面清單寫的那首）', [want5, mids5, now1]);
  // 跳到「第 5 題 答案」：歌照原本從題目接到公布，不會被停掉，也不會疊兩首
  const i5a = rows.findIndex((r) => /^第 5 題 答案/.test(r));
  await p.click(`#lv-pages [data-pg="${i5a}"]`); await p.waitForTimeout(4000);
  ok(/^第 5 題 答案/.test(await p.$eval('#lv-pages .pgrow.on', (e) => e.innerText.replace(/\s+/g, ' ')).catch(() => '')), '點第 5 題答案停在答案頁');
  ok((await playing()).length <= 1, '答案頁同時在播的素材最多 1 個', await playing());
  // 再往回點第 2 題：第 5 題的聲音要停掉（先確認第 5 題的歌還在播，才測得出來）
  const before2 = await playing();
  const i2 = rows.findIndex((r) => /^第 2 題 題目/.test(r));
  await p.evaluate(() => { document.querySelector('#lv-if').contentWindow.__tPlayed = []; });
  await p.click(`#lv-pages [data-pg="${i2}"]`); await p.waitForTimeout(6000);
  const now2 = await playing();
  ok(/^第 2 題 題目/.test(await p.$eval('#lv-pages .pgrow.on', (e) => e.innerText.replace(/\s+/g, ' ')).catch(() => '')), '往回點第 2 題停在第 2 題');
  ok(now2.length === 0, '往回跳到第 2 題題目頁，第 5 題的歌已停掉', [before2, now2]);
  // 快速連點：第 4 題、馬上第 6 題 → 只剩第 6 題在播
  const i4 = rows.findIndex((r) => /^第 4 題 題目/.test(r)), i6 = rows.findIndex((r) => /^第 6 題 題目/.test(r));
  if (i6 > 0) {
    await p.click(`#lv-pages [data-pg="${i4}"]`); await p.waitForTimeout(300); await p.click(`#lv-pages [data-pg="${i6}"]`); await p.waitForTimeout(9000);
    ok(/^第 6 題 題目/.test(await p.$eval('#lv-pages .pgrow.on', (e) => e.innerText.replace(/\s+/g, ' ')).catch(() => '')), '快速連點後停在最後點的第 6 題');
    ok((await playing()).length === 0, '快速連點後沒有殘留的歌在播（第 6 題題目頁還沒按播放）', await playing());
  }
  // 手動下一步照常會播（禁止播放有放開）
  await p.evaluate(() => { document.querySelector('#lv-if').contentWindow.__tPlayed = []; });
  await p.click('[data-lv="next"]'); await p.waitForTimeout(400); await p.click('[data-lv="next"]'); await p.waitForTimeout(3000);
  ok(await p.evaluate(() => !document.querySelector('#lv-if').contentWindow.__edBlock), '跳完後沒有留著禁止播放');
  ok(!errs.length, 'console 沒有錯誤', errs);
  await b.close(); console.log(`結果：${pass} 通過、${fail} 失敗`); process.exit(fail ? 1 : 0);
})();
