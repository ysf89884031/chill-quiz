// 影片片段暫停點（pause）：右欄可填、可設為目前播放位置、可清除；超出片段會夾回範圍；匯出 "pause"（老大 12-22）
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const BASE = process.env.BASE || 'http://localhost:8000/';
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) { pass++; console.log('PASS', m); } else { fail++; console.log('FAIL', m, x === undefined ? '' : JSON.stringify(x)); } };
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1600, height: 1000 } });
  const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
  // python3 -m http.server 不支援 Range，影片不能跳秒；這裡攔下影片請求自己回 206，任何靜態伺服器都能跑
  await p.route('**/*.mp4*', (r) => {
    const f = path.join(ROOT, decodeURIComponent(new URL(r.request().url()).pathname));
    if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
    const buf = fs.readFileSync(f), m = /bytes=(\d*)-(\d*)/.exec(r.request().headers().range || '');
    const a = m && m[1] ? +m[1] : 0, z = m && m[2] ? +m[2] : buf.length - 1;
    return r.fulfill({ status: m ? 206 : 200, headers: Object.assign({ 'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes' }, m ? { 'Content-Range': `bytes ${a}-${z}/${buf.length}` } : {}), body: buf.subarray(a, z + 1) });
  });
  await p.goto(BASE + 'editor.html'); await p.evaluate(() => { try { localStorage.clear(); } catch (e) {} }); await p.reload();
  await p.waitForTimeout(2500);
  await p.click('#tabs [data-tab="video"]'); await p.waitForTimeout(1200);
  const pi = await p.$('#side [data-pause]'); ok(!!pi, '右欄有暫停點欄位');
  const rng = await p.evaluate(() => { const n = document.querySelector('#side [data-pause]'); return [+n.min, +n.max]; });
  const mid = Math.round((rng[0] + rng[1]) / 2 * 10) / 10;
  await p.fill('#side [data-pause]', String(mid)); await p.dispatchEvent('#side [data-pause]', 'change'); await p.waitForTimeout(300);
  ok(await p.evaluate(() => !!document.querySelector('#segs .srow.sel .vpause')), '片段卡顯示暫停點');
  await p.fill('#side [data-pause]', String(rng[1] + 999)); await p.dispatchEvent('#side [data-pause]', 'change'); await p.waitForTimeout(300);
  ok(+(await p.inputValue('#side [data-pause]')) === rng[1], '超出片段會夾回結束點', await p.inputValue('#side [data-pause]'));
  await p.fill('#side [data-pause]', String(mid)); await p.dispatchEvent('#side [data-pause]', 'change'); await p.waitForTimeout(300);
  const out = await p.evaluate(() => (ED.exportText ? ED.exportText() : '') || document.body.innerText);
  const txt = await p.evaluate(() => { try { return JSON.stringify(Object.values(ED.draft || {})); } catch (e) { return ''; } });
  ok(/"pause"/.test(txt) || /"pause"/.test(out), '草稿或匯出含 pause', txt.slice(0, 200));
  // 試播停在暫停點，再按一次接著播
  const st0 = await p.evaluate(() => { const v = document.querySelector('#m-el'); return v ? 1 : 0; });
  if (st0) {
    const s0 = rng[0], pz = Math.round((s0 + 1.5) * 10) / 10;
    await p.fill('#side [data-pause]', String(pz)); await p.dispatchEvent('#side [data-pause]', 'change'); await p.waitForTimeout(300);
    await p.click('#segs .srow.sel [data-try]'); await p.waitForTimeout(3500);
    const t1 = await p.evaluate(() => { const v = document.querySelector('#m-el'); return [v.paused, v.currentTime]; });
    ok(t1[0] && Math.abs(t1[1] - pz) < 0.5, '試播停在暫停點', [t1, pz]);
    await p.click('#segs .srow.sel [data-try]'); await p.waitForTimeout(1500);
    const t2 = await p.evaluate(() => { const v = document.querySelector('#m-el'); return v.currentTime; });
    ok(t2 > pz + 0.5, '再按一次從暫停點接著播', [t2, pz]);
  }
  await p.click('#side [data-pclr]'); await p.waitForTimeout(300);
  ok((await p.inputValue('#side [data-pause]')) === '', '清除後暫停點空白');
  ok(!errs.length, 'console 沒有錯誤', errs);
  console.log(`結果：${pass} 通過、${fail} 失敗`); await b.close(); process.exit(fail ? 1 : 0);
})();
