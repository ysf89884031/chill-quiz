// 圖片編輯頁新版：產品圖派生列（品牌卡 answerImage）實測
// 用法：python3 -m http.server 8772 後，NODE_PATH=$(npm root -g) node tests/舞台師/產品圖列.js
// 輸出（截圖與報告）：inbox/產出/2026-12-14_浮誇舞台師_F14修正/
// 左欄是 F-14 新版（單一清單、分組→種類兩層摺疊），預設全部摺疊，所以用 expandAll 先全部展開再找列
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const BASE = 'http://localhost:8772/';
const OUT = path.join(__dirname, '..', '..', 'inbox', '產出', '2026-12-14_浮誇舞台師_F14修正');
fs.mkdirSync(OUT, { recursive: true });
const REPORT = []; let fails = 0;
const say = (s) => { console.log(s); REPORT.push(s); };
const ok = (name, cond, extra) => { say(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra !== undefined ? '  → ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)) : ''}`); if (!cond) fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function newPage(browser, o) {
  o = o || {};
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
  const p = await ctx.newPage(); const errs = [];
  p.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  if (o.review) await p.route('**/bank/review.json*', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(o.review) }));
  await p.goto(BASE + 'editor.html' + (o.qs === undefined ? '?img=2' : o.qs));
  await p.waitForFunction(() => window.ED && ED.items && ED.items.length > 100 && ED.rounds && ED.rounds.length && ED.cur && ED.mr, null, { timeout: 60000 });
  await sleep(800);
  if (o.expand !== false && (o.qs === undefined || /img=2/.test(o.qs))) await expandAll(p);
  return { p, ctx, errs };
}
const state = (p) => p.evaluate(() => ({ n: document.querySelector('#copy').textContent, keys: Object.keys(ED.draft), extra: ED.extraPending(), ls: localStorage.getItem('chill-editor-draft-v2') }));
const exportText = (p) => p.evaluate(() => { document.querySelector('#copy').click(); const t = document.querySelector('#out').value; document.querySelector('#close').click(); return t; });
const clean = async (p) => { const s = await state(p); const t = await exportText(p); return s.n === '儲存（0 項）' && !s.keys.length && !s.extra && /還沒有修改任何項目/.test(t) && !/產品圖/.test(t); };
const ready = (p) => p.waitForFunction(() => { const c = document.querySelector('#cv'); return c && c.dataset.ready; }, null, { timeout: 10000 });
// 把左欄所有摺疊區展開（逐個點開，直到沒有「▸」）
const expandAll = (p) => p.evaluate(() => { for (let i = 0; i < 200; i++) { const h = [...document.querySelectorAll('#list .sec-h')].find((x) => x.querySelector('.ar').textContent === '▸'); if (!h) return i; h.click(); } return -1; });
const clickProd = async (p, uid) => { await p.evaluate((u) => { const b = document.querySelector(`[data-prod="${u}"]`); b.scrollIntoView(); b.click(); }, uid); await ready(p); await sleep(30); };
const clickCard = async (p, uid) => { await p.evaluate((u) => { const b = document.querySelector(`#list [data-uid="${u}"]`); b.scrollIntoView(); b.click(); }, uid); await ready(p); await sleep(30); };

(async () => {
  const browser = await chromium.launch();
  const t0 = Date.now();
  try {
    // ---- 1. 20 張產品圖列逐一開啟 ----
    {
      const { p, ctx, errs } = await newPage(browser);
      const cards = await p.evaluate(() => ED.items.filter((x) => x.element && x.raw.answerImage).map((x) => ({ uid: x.uid, img: x.raw.answerImage })));
      ok('有 answerImage 的素材卡是 20 張', cards.length === 20, cards.length);
      const rowCount = await p.evaluate(() => document.querySelectorAll('#list [data-prod]').length);
      ok('清單裡每張商標圖正下面都有一列產品圖（20 列）', rowCount === 20, rowCount);
      const place = await p.evaluate(() => [...document.querySelectorAll('#list [data-prod]')].every((b) => b.previousElementSibling && b.previousElementSibling.dataset.uid === b.dataset.prod));
      ok('每個產品圖列都緊接在自己的商標圖列後面', place);
      let bad = 0;
      for (const c of cards) {
        await clickProd(p, c.uid);
        const r = await p.evaluate((img) => ({ src: document.querySelector('#cv img').getAttribute('src'), box: !!document.querySelector('#cv .box'), h2: document.querySelector('#bar h2').textContent, side: document.querySelector('#side').textContent, inputs: document.querySelectorAll('#side input, #side textarea, #side select, #side [data-status], #side [data-ap], #side [data-ask], #side [data-show]').length, tools: document.querySelector('#tools').textContent, rev: !!document.querySelector('.cg:has(#revert)') && getComputedStyle(document.querySelector('.cg:has(#revert)')).display !== 'none', on: [...document.querySelectorAll('#list .item.on')].map((x) => x.className.includes('i2prod') ? 'prod' : 'card'), w: document.querySelector('#cv img').getBoundingClientRect().width }), c.img);
        const good = r.src === c.img && !r.box && /｜產品圖｜/.test(r.h2) && /回到商標圖/.test(r.side) && /隨「.+」一起核准與停用/.test(r.side) && r.inputs === 0 && r.tools === '' && !r.rev && r.on.join() === 'prod' && r.w > 100;
        if (!good || !(await clean(p))) { bad++; say('FAIL ' + c.uid + ' ' + JSON.stringify(r)); }
      }
      ok('20 張產品圖列：圖是 answerImage、沒有框、右欄只讀、儲存 0、匯出空（不含產品圖）', bad === 0, `不合格 ${bad}`);
      // 標題與名稱
      await clickProd(p, 'brand-002');
      const h = await p.evaluate(() => document.querySelector('#bar h2').textContent);
      ok('標題是「分組｜產品圖｜主體」', h === 'logo｜產品圖｜百事可樂', h);
      await p.screenshot({ path: path.join(OUT, '2_點開產品圖列.png') });
      // ---- 2. 來回切 20 次 ----
      let swBad = 0;
      for (let i = 0; i < 20; i++) {
        await clickCard(p, 'brand-002'); if (!(await clean(p))) swBad++;
        const onCard = await p.evaluate(() => [...document.querySelectorAll('#list .item.on')].map((x) => x.className.includes('i2prod') ? 'prod' : 'card').join() + '|' + !!document.querySelector('[data-nm]'));
        if (onCard !== 'card|true') swBad++;
        await clickProd(p, 'brand-002'); if (!(await clean(p))) swBad++;
      }
      ok('在商標圖列與產品圖列之間連續切 20 次，儲存 0、匯出空、高亮與右欄正確', swBad === 0, swBad);
      // 回到商標圖
      await p.click('#i2-back'); await ready(p); await sleep(30);
      const back = await p.evaluate(() => ({ nm: !!document.querySelector('[data-nm]'), on: [...document.querySelectorAll('#list .item.on')].map((x) => x.className.includes('i2prod') ? 'prod' : 'card').join(), ap: !!document.querySelector('#i2-approve') }));
      ok('「回到商標圖」跳到那張卡（右欄是完整的卡片欄位，只高亮商標圖列）', back.nm && back.on === 'card' && back.ap, back);
      ok('回到商標圖後儲存 0、匯出空', await clean(p));
      // 在產品圖畫面按其他卡、其他分頁
      await clickProd(p, 'brand-002'); await clickCard(p, 'pic-001');
      const other = await p.evaluate(() => ({ on: [...document.querySelectorAll('#list .item.on')].length, prod: !!document.querySelector('#list .i2prod.on'), nm: !!document.querySelector('[data-nm]'), cls: document.body.classList.contains('img2-prod') }));
      ok('開別張卡會清掉產品圖檢視', other.on === 1 && !other.prod && other.nm && !other.cls, other);
      await clickProd(p, 'brand-004'); await p.click('#tabs [data-tab="text"]'); await sleep(400);
      ok('切到文字分頁沒有殘留產品圖樣式', await p.evaluate(() => !document.body.classList.contains('img2-prod') && /題庫檔/.test(document.querySelector('#lbar').textContent)));
      await p.click('#tabs [data-tab="image"]'); await sleep(500);
      ok('切回圖片分頁正常、儲存 0', await clean(p));
      // 篩選：產品圖列跟著商標圖
      const fl = await p.evaluate(async () => {
        const out = {}; const sl = (ms) => new Promise((r) => setTimeout(r, ms));
        for (const k of ['pend', 'fix', 'new', 'all']) { document.querySelector(`[data-i2f="${k}"]`).click(); await sl(80); for (let i = 0; i < 200; i++) { const h = [...document.querySelectorAll('#list .sec-h')].find((x) => x.querySelector('.ar').textContent === '▸'); if (!h) break; h.click(); } out[k] = [document.querySelectorAll('#list .i2row:not(.i2prod)[data-uid^="brand-"]').length, document.querySelectorAll('#list [data-prod]').length]; }
        return out;
      });
      ok('篩選時產品圖列數＝篩選出的商標圖列數', ['pend', 'fix', 'new', 'all'].every((k) => fl[k][0] === fl[k][1]) && fl.all[1] === 20, fl);
      // 總數仍是卡的數量
      const cnt = await p.evaluate(() => ({ tip: document.querySelector('#list .lsum').textContent, top: [...document.querySelectorAll('#list .sec-h.i2g .cnt')].reduce((a, c) => a + Number(c.textContent), 0), rows: document.querySelectorAll('#list [data-uid]').length }));
      ok('左欄總數仍以「卡」計（89 張、各分組張數加起來 89、卡列 89），沒有把產品圖列算進去', /^89 張/.test(cnt.tip) && cnt.top === 89 && cnt.rows === 89, cnt);
      ok('全程沒有 console 錯誤', errs.length === 0, errs.slice(0, 3));
      await ctx.close();
    }
    // ---- 2b. 停用的商標卡：產品圖檢視只顯示停用、不能按 ----
    {
      const { p, ctx, errs } = await newPage(browser);
      const uids = await p.evaluate(() => ED.items.filter((x) => x.element && x.raw.answerImage).map((x) => x.uid));
      let bad = 0, first = true;
      for (const uid of uids) {
        await clickCard(p, uid);
        // 資料裡本來就停用的卡（例：法拉利、得正）不用再停用一次：儲存應維持 0 項
        const wasOff = await p.evaluate((u) => ED.stateOf(ED.items.find((x) => x.uid === u)).status === 'off', uid);
        if (!wasOff) { await p.evaluate(() => document.querySelector('#side [data-status="off"]').click()); await ready(p); await sleep(30); }
        const s0 = await state(p), want = wasOff ? '儲存（0 項）' : '儲存（1 項）';
        if (s0.n !== want || s0.keys.join() !== (wasOff ? '' : uid)) { bad++; say('FAIL 停用後狀態 ' + uid + JSON.stringify(s0)); continue; }
        const draft0 = await p.evaluate(() => JSON.stringify(ED.draft));
        await clickProd(p, uid);
        const v = await p.evaluate(() => {
          const bar = document.querySelector('#bar .offbar');
          const vis = (n) => { const r = n.getBoundingClientRect(); return getComputedStyle(n).display !== 'none' && r.width > 0; };
          const btns = [...document.querySelectorAll('#bar button, #ctl button, #side button, #tools button')].filter((b) => vis(b) && b.id !== 'i2-back');
          return { off: !!bar && /已停用/.test(bar.textContent), offBtn: bar ? bar.querySelectorAll('button').length : -1, status: document.querySelectorAll('[data-status]').length, cf: document.querySelectorAll('#ctl .cfcards').length, btns: btns.map((b) => b.textContent.trim().slice(0, 12)) };
        });
        // 點遍中欄、右欄、標題列所有可見按鈕（回到商標圖除外）
        const nBtn = v.btns.length;
        await p.evaluate(() => { [...document.querySelectorAll('#bar button, #ctl button, #side button, #tools button')].filter((b) => b.id !== 'i2-back' && getComputedStyle(b).display !== 'none' && b.getBoundingClientRect().width > 0).forEach((b) => b.click()); });
        await sleep(50);
        const s1 = await state(p), draft1 = await p.evaluate(() => JSON.stringify(ED.draft)), still = await p.evaluate(() => document.body.classList.contains('img2-prod') && !!document.querySelector('#cv img') && !document.querySelector('[data-nm]'));
        const t = await exportText(p);
        const good = v.off && v.offBtn === 0 && v.status === 0 && v.cf === 0 && s1.n === want && draft1 === draft0 && still && !/產品圖/.test(t);
        if (!good) { bad++; say('FAIL ' + uid + ' ' + JSON.stringify({ v, s1, same: draft1 === draft0, still })); }
        if (first) { await p.screenshot({ path: path.join(OUT, '4_停用的商標卡下的產品圖檢視.png') }); first = false; }
        await p.click('#i2-back'); await ready(p); await sleep(30);
        if (!wasOff) { await p.evaluate(() => document.querySelector('[data-status="on"]').click()); await ready(p); await sleep(30); }
        if (!(await clean(p))) { bad++; say('FAIL 重新啟用後沒回 0 ' + uid); }
      }
      ok(`20 張商標卡各停用一次後開產品圖列：只顯示停用橫幅（無按鈕）、無 data-status／問題卡、點遍可見按鈕後儲存仍是「只有那次停用」1 項且草稿不變，回商標圖按「重新啟用」回 0（${uids.length} 張）`, bad === 0 && uids.length === 20, bad);
      ok('停用測試沒有 console 錯誤', errs.length === 0, errs.slice(0, 3));
      await ctx.close();
    }
    // ---- 3. 核准、鎖定 ----
    {
      // 核准以素材 mid 為單位（F-14）：先取三張卡的 mid
      const mids = await (async () => { const t = await newPage(browser, { expand: false }); const m = await t.p.evaluate(() => Object.fromEntries(['brand-002', 'brand-004', 'pic-001'].map((u) => [u, ED.items.find((x) => x.uid === u).raw.mid]))); await t.ctx.close(); return m; })();
      const review = { approved: {}, materials: { [mids['brand-002']]: { date: '2026-12-14' }, [mids['brand-004']]: { date: '2026-12-14' }, [mids['pic-001']]: { date: '2026-12-14' } }, locked: { 'TEST-R1': { ids: ['brand-004-brand'], date: '2026-12-13' } } };
      const { p, ctx, errs } = await newPage(browser, { review });
      const lay = await p.evaluate(() => ({ top: [...document.querySelectorAll('#list .sec-h.i2g')].map((h) => [h.dataset.sec, h.querySelector('.cnt').textContent]), old: !!document.querySelector('#list [data-sec="img2:pending"], #list [data-sec="img2:lib"]'), tip: document.querySelector('#list .lsum').textContent, pendProd: [...document.querySelectorAll('#list [data-prod]')].map((b) => b.dataset.prod) }));
      say('新版清單結構：' + JSON.stringify(lay));
      ok('單一清單（沒有待定區／圖片庫兩區），各分組張數加起來 86＋3 張沒 mid 的卡＝89，摘要寫 3 張已核准', !lay.old && lay.top.reduce((a, c) => a + Number(c[1]), 0) === 89 && /3 張已核准/.test(lay.tip), lay);
      const logoSec = async (ap) => { await p.evaluate((a) => { document.querySelector(`[data-i2a="${a}"]`).click(); }, ap); await sleep(250); await expandAll(p); return p.evaluate(() => { const g = document.querySelector('#list [data-sec="img2:g:logo"]'); const out = []; if (!g) return out; let n = g.nextElementSibling; while (n && !(n.dataset.sec && n.classList.contains('i2g'))) { if (n.dataset.uid || n.dataset.prod) out.push((n.dataset.prod ? 'P:' : 'C:') + (n.dataset.prod || n.dataset.uid) + ':' + n.querySelector('.lb').textContent); n = n.nextElementSibling; } return out; }); };
      const okRows = await logoSec('ok');
      ok('核准篩選「已核准」：logo 分組裡商標圖列後面接產品圖列（brand-002、brand-004 各兩列），名稱不重複分組', okRows.length === 4 && okRows[0].startsWith('C:brand-002') && okRows[1] === 'P:brand-002:產品圖｜百事可樂' && okRows[2].startsWith('C:brand-004') && okRows[3].startsWith('P:brand-004'), okRows);
      await p.evaluate(() => document.querySelector('[data-prod="brand-002"]').scrollIntoView({ block: 'center' }));
      await p.screenshot({ path: path.join(OUT, '3_已核准篩選_logo分組.png') });
      await p.evaluate(() => { document.querySelector('[data-i2a="ok"]').click(); }); await sleep(250); // 取消核准篩選
      const waitRows = await logoSec('wait');
      const wp = await p.evaluate(() => [...document.querySelectorAll('#list [data-prod]')].map((b) => b.dataset.prod));
      ok('核准篩選「待審」：其餘 18 張品牌卡的產品圖列都在（已核准的 2 張不在）', wp.length === 18 && !wp.includes('brand-002') && !wp.includes('brand-004') && waitRows.filter((r) => r.startsWith('P:')).length === 18, wp.length);
      await p.evaluate(() => { document.querySelector('[data-i2a="wait"]').click(); }); await sleep(250); await expandAll(p);
      // 鎖定卡的產品圖列
      await clickProd(p, 'brand-004');
      const lk = await p.evaluate(() => ({ h2: document.querySelector('#bar h2').textContent, side: document.querySelector('#side').textContent, img: document.querySelector('#cv img').getAttribute('src') }));
      ok('鎖定關卡內的卡，產品圖列也能開啟檢視', /產品圖/.test(lk.h2) && /回到商標圖/.test(lk.side) && /brand/.test(lk.img), lk.h2);
      ok('開啟鎖定卡的產品圖後儲存 0、匯出空', await clean(p));
      await clickCard(p, 'brand-004');
      ok('鎖定卡回到商標圖，核准按鈕仍反灰', await p.evaluate(() => { const b = document.querySelector('[data-mat="solo"]'); return !!b && b.disabled; }));
      ok('核准／鎖定測試沒有 console 錯誤', errs.length === 0, errs.slice(0, 3));
      await ctx.close();
    }
    // ---- 4. 停用卡的產品圖列、?open=、舊畫面 ----
    {
      const { p, ctx, errs } = await newPage(browser, { qs: '?img=2&open=brand-002' });
      const o = await p.evaluate(() => ({ cur: ED.cur && ED.cur.id, nm: !!document.querySelector('[data-nm]'), prod: !!document.querySelector('#list .i2prod.on') }));
      ok('?open=brand-002 打開的是商標圖卡（不是產品圖檢視）', o.cur === 'brand-002' && o.nm && !o.prod, o);
      await clickProd(p, 'brand-002'); await p.evaluate(() => ED.cur && 0);
      ok('?open 之後開產品圖儲存仍 0', await clean(p));
      ok('?open 測試沒有 console 錯誤', errs.length === 0, errs.slice(0, 3));
      await ctx.close();
      const old = await newPage(browser, { qs: '?img=1' });
      const r = await old.p.evaluate(() => ({ prod: document.querySelectorAll('[data-prod]').length, newUi: !!window.ED.imgList, lbar: document.querySelector('#lbar').textContent.slice(0, 8) }));
      ok('舊畫面（?img=1）沒有產品圖列、沒載入新模組', r.prod === 0 && !r.newUi && /題庫檔/.test(r.lbar), r);
      ok('舊畫面沒有 console 錯誤', old.errs.length === 0, old.errs.slice(0, 3));
      await old.ctx.close();
    }
    // ---- 5. 待定區截圖 ----
    {
      const { p, ctx } = await newPage(browser);
      await clickCard(p, 'brand-002');
      await p.evaluate(() => document.querySelector('#list [data-uid="brand-002"]').scrollIntoView({ block: 'center' }));
      await sleep(200);
      await p.screenshot({ path: path.join(OUT, '1_待定區_商標圖列與產品圖列.png') });
      say('截圖 1_待定區_商標圖列與產品圖列.png');
      await ctx.close();
    }
  } catch (e) { console.error(e); fails++; }
  await browser.close();
  say(`\n結果：${fails ? '有 ' + fails + ' 項失敗' : '全部通過'}（${Math.round((Date.now() - t0) / 1000)} 秒）`);
  fs.writeFileSync(path.join(OUT, '測試輸出_產品圖列.txt'), REPORT.join('\n') + '\n');
  process.exit(fails ? 1 : 0);
})();
