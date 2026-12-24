// 影片舊草稿（12-24）：瀏覽器留著資料更新前的片段草稿（片段編號比資料現有最大號小、資料裡沒有）→ 打開時清掉片段草稿、保留其他欄位、不匯出
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:8000/';
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) { pass++; console.log('PASS', m); } else { fail++; console.log('FAIL', m, x === undefined ? '' : JSON.stringify(x)); } };
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1600, height: 1000 } });
  const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
  await p.goto(BASE + 'editor.html'); await p.evaluate(() => { try { localStorage.clear(); } catch (e) {} }); await p.reload(); await p.waitForTimeout(2500);
  await p.click('#tabs [data-tab="video"]'); await p.waitForTimeout(800); // 先進影片分頁（會自動打開第一部），再放舊草稿
  // 找一部最大片段號 >= 2 的影片；沒有就用第一部並在記憶體把片段號改大
  const info = await p.evaluate(() => {
    const no = (s) => +((String(s).match(/-(\d+)$/) || [])[1]) || 0;
    let it = ED.items.find((x) => x.vid && (x.orig.segments || []).some((g) => no(g.sid) >= 2));
    if (!it) { it = ED.items.find((x) => x.vid); it.orig.segments.forEach((g, i) => { g.sid = it.id + '-0' + (i + 3); }); }
    const old = { sid: it.id + '-01', start: 0, end: 3, role: '素材', state: '未審查' };
    ED.draft[it.uid] = { segments: [old], note: '舊草稿測試' }; ED.saveDraft(true);
    return { uid: it.uid, mid: it.id };
  });
  const lines0 = await p.evaluate((u) => { const it = ED.items.find((x) => x.uid === u); return ED.vidExport(it, ED.draft[u]); }, info.uid);
  ok(!lines0.some((l) => l.sid === info.mid + '-01'), '舊草稿的片段不匯出', lines0);
  ok(lines0.some((l) => l.note === '舊草稿測試'), '其他欄位（補充說明）照常匯出', lines0);
  await p.evaluate((u) => ED.open(u), info.uid); await p.waitForTimeout(800);
  ok(await p.evaluate(() => !!document.querySelector('#stage .vstale')), '打開時顯示「片段草稿已清掉」提示');
  const d = await p.evaluate((u) => ED.draft[u], info.uid);
  ok(d && !d.segments && d.note === '舊草稿測試', '草稿只清掉片段、保留補充說明', d);
  ok(!errs.length, 'console 沒有錯誤', errs);
  console.log(`結果：${pass} 通過、${fail} 失敗`); await b.close(); process.exit(fail ? 1 : 0);
})();
