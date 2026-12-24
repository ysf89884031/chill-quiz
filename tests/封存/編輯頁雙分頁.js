// 2026-12-24 封存：舊整關試播左欄與意見框、文字分頁、六欄素材標籤、舊歌曲片段畫面，已被新版整關試播與素材卡分頁取代；新測試 tests/編輯頁/整關試播新版.js、音樂新版.js、影片新版.js、快速檢查.js
// 題庫編輯頁「整關試播｜素材編輯」雙分頁實測
//   兩分頁切換、整關試播整關走完（猜 LOGO 1、系列關卡 OP，按到公布 #stage 有 is-revealed）、意見框匯出 opinion 行、
//   「素材編輯」連結跳轉、六欄素材標籤（圖片／影片／音檔各一題）、歌曲片段預設值與重疊警告、console 無錯誤（404 的 /api/info 與缺檔忽略）
// 用法：先在專案根目錄開網站 python3 -m http.server 8765，再
//   NODE_PATH=$(npm root -g) node tests/舞台師/編輯頁雙分頁.js
// 截圖存到 inbox/產出/2026-12-09_浮誇舞台師_編輯頁調整/截圖/
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const BASE = 'http://localhost:8765/';
const OUT = path.join(__dirname, '..', '..', 'inbox', '產出', '2026-12-09_浮誇舞台師_編輯頁調整', '截圖');
fs.mkdirSync(OUT, { recursive: true });
let fails = 0;
const ok = (name, cond, extra) => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra !== undefined ? '  → ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)) : ''}`); if (!cond) fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await browser.newContext({ viewport: { width: 1680, height: 960 } });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://localhost:8765' }).catch(() => {});
  const p = await ctx.newPage();
  const errs = [];
  p.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) errs.push(m.text()); });
  p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  const shot = (name) => p.screenshot({ path: path.join(OUT, name + '.png') });
  const openEditor = async (qs) => {
    await p.goto(BASE + 'editor.html' + (qs || ''));
    await p.waitForFunction(() => window.ED && ED.items && ED.items.length > 100 && ED.rounds && ED.rounds.length, null, { timeout: 40000 });
    await sleep(800);
  };
  const frameOf = async () => { const h = await p.$('#lv-if'); return h ? h.contentFrame() : null; };
  const state = async () => { const f = await frameOf(); if (!f) return {}; return f.evaluate(() => { const s = document.getElementById('stage'); return s ? { screen: s.dataset.screen, rev: s.classList.contains('is-revealed') } : {}; }).catch(() => ({})); };
  const expandAll = () => p.evaluate(() => { let n = 0; for (;;) { const h = [...document.querySelectorAll('#live-list .sec-h')].find((x) => x.querySelector('.ar').textContent === '▸'); if (!h || n++ > 40) break; h.click(); } });
  const toGroup = async () => { await p.click('#lv-mode [data-lmode=group]'); await sleep(900); }; // 2026-12-10：整關試播預設改成「素材」檢視，舊行為在「題組」
  const next = async () => { await p.click('#live-stage [data-lv=next]'); await sleep(450); };

  await openEditor();
  await p.evaluate(() => localStorage.clear());
  await openEditor();

  /* ---------- 1. 兩個分頁 ---------- */
  console.log('\n== 1. 分頁切換 ==');
  ok('最上層有「整關試播」「素材編輯」兩個分頁', JSON.stringify(await p.$$eval('#mtabs button', (b) => b.map((x) => x.textContent))) === '["整關試播","素材編輯"]');
  ok('預設在素材編輯：編輯區看得到、整關試播區看不到', await p.isVisible('#edit-body') && !(await p.isVisible('#live-body')));
  ok('素材編輯底下有 文字／圖片／聲音／影片 分頁', (await p.$$eval('#tabs button', (b) => b.map((x) => x.firstChild.textContent.trim()))).join() .startsWith('文字,圖片,聲音,影片'));
  await shot('01_素材編輯_預設');
  await p.click('#mtabs [data-view=live]'); await sleep(800); await toGroup();
  ok('切到整關試播：編輯區隱藏、整關試播顯示、文字／圖片…分頁隱藏', !(await p.isVisible('#edit-body')) && await p.isVisible('#live-body') && !(await p.isVisible('#tabs')));
  await p.click('#mtabs [data-view=edit]'); await sleep(600);
  ok('切回素材編輯：回到原本的畫面', await p.isVisible('#edit-body') && !(await p.isVisible('#live-body')) && await p.isVisible('#tabs'));

  /* ---------- 2. 實際畫面：猜 LOGO 1 整關 ---------- */
  console.log('\n== 2. 整關試播：logo1 整關 ==');
  await p.click('#mtabs [data-view=live]'); await sleep(500); await toGroup();
  const secNames = await p.$$eval('#live-list .sec-h .nm', (x) => x.map((e) => e.textContent));
  ok('左側分為 系列關卡／示範關／題組／獨立關卡', secNames.includes('系列關卡') && secNames.includes('示範關') && secNames.some((n) => n.startsWith('題組：')) && secNames.includes('獨立關卡'), secNames.slice(0, 5));
  // 展開含 logo1 的題組、獨立關卡
  await expandAll(); await sleep(300);
  ok('獨立關卡（freeRounds）列得出來', (await p.$$eval('#live-list [data-lr]', (x) => x.map((e) => e.dataset.lr))).includes('free-jay1'));
  // logo1 在某個題組裡：直接用網址的方式也行，這裡用清單點
  await p.click('#live-list [data-lr=logo1]');
  await p.waitForFunction(() => document.getElementById('lv-st') && /過場卡/.test(document.getElementById('lv-st').textContent), null, { timeout: 20000 });
  await sleep(1200);
  ok('iframe 網址是 ?preview=round:logo1', (await p.getAttribute('#lv-if', 'src')).includes('preview=round%3Alogo1'));
  ok('右欄列出 10 題，每題有意見框與素材編輯連結', (await p.$$eval('#live-side .lvq', (x) => x.length)) === 10 && (await p.$$eval('#live-side textarea[data-op]', (x) => x.length)) === 10 && (await p.$$eval('#live-side [data-edit]', (x) => x.length)) === 10);
  await shot('02_整關試播_logo1_過場卡');
  // 走完整關：記錄每一題是否按到公布、右欄是否同步到該題
  const seen = {}, synced = {};
  let guard = 0, res = false;
  const capIds = await p.evaluate(() => [...document.querySelectorAll('#live-side .lvq')].map((c) => c.dataset.q));
  while (guard++ < 120) {
    await next();
    const s = await state();
    if (s.screen === 'q') {
      const cur = await p.$eval('#live-side .lvq.cur', (c) => +c.dataset.n).catch(() => -1);
      const idx = await (await frameOf()).evaluate(() => [...document.querySelectorAll('.q-progress i')].findIndex((d) => d.classList.contains('cur')));
      seen[idx] = seen[idx] || s.rev; synced[idx] = cur === idx;
      if (s.rev && idx === 0 && !seen.shot0) { seen.shot0 = true; await sleep(1500); await shot('03_logo1_第1題公布'); }
      if (s.rev && idx === 9 && !seen.shot9) { seen.shot9 = true; await sleep(1500); await shot('04_logo1_第10題公布'); }
    }
    if (s.screen === 'q' && s.rev) seen['r' + (await (await frameOf()).evaluate(() => [...document.querySelectorAll('.q-progress i')].findIndex((d) => d.classList.contains('cur'))))] = true;
    if (s.screen === 'result') { res = true; break; }
  }
  const qn = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
  ok('10 題都播到了', qn.every((i) => i in seen), Object.keys(seen).filter((k) => /^\d+$/.test(k)).join());
  ok('10 題都按到公布（#stage 有 is-revealed）', qn.every((i) => seen['r' + i] === true));
  ok('每題右欄的目前題同步到 iframe 播到的題', qn.every((i) => synced[i] === true), synced);
  ok('走到結算畫面', res);
  await sleep(1500); await shot('05_logo1_結算');
  // 取得的題號和 rounds.json 順序一致（沒有 pick 的關卡）
  const same = await p.evaluate(() => { const r = ED.rounds.find((x) => x.key === 'logo1'); return JSON.stringify([...document.querySelectorAll('#live-side .lvq')].map((c) => c.dataset.q)) === JSON.stringify(r.ids); });
  ok('logo1 的題號順序和 rounds.json 相同', same);
  ok('iframe 內的 #stage 沒有被這頁改動（無額外顯示）：一般首頁沒有編輯頁的東西', await p.evaluate(async () => { const t = await (await fetch('index.html')).text(); return !/editor-live|opinion/.test(t); }));

  /* ---------- 3. 實際畫面：系列關卡 OP ---------- */
  console.log('\n== 3. 整關試播：系列關卡 OP ==');
  await p.click('#live-list [data-lr=OP]');
  await p.waitForFunction(() => /過場卡/.test(document.getElementById('lv-st').textContent), null, { timeout: 20000 });
  await sleep(1000);
  await shot('06_整關試播_OP_過場卡');
  const seenOP = {}; let g2 = 0, res2 = false, shotOP = {};
  while (g2++ < 200) {
    await next();
    const s = await state();
    if (s.screen === 'q') {
      const idx = await (await frameOf()).evaluate(() => [...document.querySelectorAll('.q-progress i')].findIndex((d) => d.classList.contains('cur')));
      if (s.rev) { seenOP['r' + idx] = true; if ((idx === 0 || idx === 4) && !shotOP[idx]) { shotOP[idx] = true; await sleep(1800); await shot(`07_OP_第${idx + 1}題公布`); } }
      seenOP[idx] = true;
    }
    if (s.screen === 'result') { res2 = true; break; }
  }
  ok('OP 10 題都播到並按到公布（is-revealed）', qn.every((i) => seenOP[i] && seenOP['r' + i]), Object.keys(seenOP).join());
  ok('OP 走到結算', res2);
  await sleep(1200); await shot('08_OP_結算');
  // 有抽題的關卡（animeOP：11 題抽 10）：右欄題號＝這一場實際出的題
  await expandAll(); await sleep(300);
  await p.click('#live-list [data-lr=animeOP]');
  await p.waitForFunction(() => /過場卡/.test(document.getElementById('lv-st').textContent), null, { timeout: 20000 });
  await sleep(1200);
  const pick = await p.evaluate(() => { const f = document.getElementById('lv-if').contentWindow; return { cards: document.querySelectorAll('#live-side .lvq').length, ids: [...document.querySelectorAll('#live-side .lvq')].map((c) => c.dataset.q).join(), got: (f.__edIds || []).join(), all: ED.rounds.find((r) => r.key === 'animeOP').ids.length }; });
  ok('animeOP（有 pick）：右欄題號＝iframe 這一場抽到的題（10 題，rounds.json 有 11）', pick.cards === 10 && pick.ids === pick.got && pick.all === 11, pick);

  /* ---------- 4. 意見框 → 【編輯結果】 ---------- */
  console.log('\n== 4. 意見框與匯出 ==');
  await expandAll(); await p.click('#live-list [data-lr=logo1]'); await sleep(2500);
  const qid2 = await p.$eval('#live-side .lvq[data-n="1"]', (c) => c.dataset.q);
  const qid5 = await p.$eval('#live-side .lvq[data-n="4"]', (c) => c.dataset.q);
  await p.fill(`#live-side textarea[data-op="${qid2}"]`, '馬賽克太快清楚了，換成遮罩比較好');
  await p.fill(`#live-side textarea[data-op="${qid5}"]`, '這題的標誌太小');
  await sleep(600);
  ok('意見存進草稿（opinion:logo1:題號）', await p.evaluate((id) => { const d = JSON.parse(localStorage.getItem('chill-editor-draft-v2') || '{}')['opinion:logo1:' + id]; return !!d && d.opinion.text === '馬賽克太快清楚了，換成遮罩比較好' && d.opinion.id === id && d.opinion.round === 'logo1'; }, qid2));
  ok('左欄關卡旁顯示意見數 💬 2', (await p.textContent('#live-list [data-lr=logo1]')).includes('💬 2'));
  await p.reload(); await p.waitForFunction(() => window.ED && ED.items && ED.items.length > 100, null, { timeout: 40000 }); await sleep(800);
  await p.click('#mtabs [data-view=live]'); await sleep(500); await toGroup();
  await p.waitForSelector('#live-side .lvq', { timeout: 20000 }); await sleep(800);
  ok('重新整理後意見還在（暫存在瀏覽器）', (await p.inputValue(`#live-side textarea[data-op="${qid2}"]`)) === '馬賽克太快清楚了，換成遮罩比較好');
  await shot('09_意見框_已填');
  await p.click('#copy'); await sleep(400);
  const out = await p.inputValue('#out');
  const lines = out.split('\n').filter((l) => l.startsWith('{'));
  const ops = lines.map((l) => JSON.parse(l)).filter((o) => o.opinion);
  ok('【編輯結果】含 opinion 行，格式 {"opinion":{"id","round","text"}}', ops.length === 2 && ops.every((o) => Object.keys(o).length === 1 && JSON.stringify(Object.keys(o.opinion)) === '["id","round","text"]' && o.opinion.round === 'logo1'), ops);
  ok('標題行共 2 項', /^【編輯結果】共 2 項/.test(out), out.split('\n')[0]);
  await shot('10_意見_匯出對話框');
  await p.click('#m-copy'); await sleep(700);
  ok('送出後只匯出還沒送出的：已送出標示、再按儲存沒有新修改', (await p.textContent('#live-side .lvq[data-n="1"] .lvq-f small')) === '已送出');
  await p.click('#close'); await p.click('#copy'); await sleep(300);
  ok('再按儲存：沒有重複匯出 opinion', !(await p.inputValue('#out')).includes('"opinion"'));
  await p.click('#close');
  await p.fill(`#live-side textarea[data-op="${qid2}"]`, '改成：遮罩比較好'); await sleep(300);
  await p.click('#copy'); await sleep(300);
  const out3 = (await p.inputValue('#out')).split('\n').filter((l) => l.startsWith('{')).map((l) => JSON.parse(l));
  ok('送出後又改的意見會再匯出一次（只有那一筆）', out3.length === 1 && out3[0].opinion.id === qid2 && out3[0].opinion.text === '改成：遮罩比較好', out3);
  await p.click('#close');

  /* ---------- 5. 「素材編輯」連結 ---------- */
  console.log('\n== 5. 素材編輯連結 ==');
  await p.click(`#live-side [data-edit="${qid2}"]`); await sleep(1200);
  const cur1 = await p.evaluate(() => ({ view: !document.getElementById('edit-body').hidden, live: document.getElementById('live-body').hidden, uid: ED.cur && ED.cur.uid, tab: ED.tab, title: document.querySelector('#bar h2') && document.querySelector('#bar h2').textContent }));
  ok('logo1 第 2 題：切到素材編輯並打開那題素材卡（brand-…）', cur1.view && cur1.live && qid2.startsWith(cur1.uid + '-'), { qid2, ...cur1 });
  const mtb = await p.$$eval('#side .mtbox em.mt', (x) => x.map((e) => e.textContent));
  ok('右欄「素材標籤」有題目與答案兩列', mtb.length === 2 && /\/題目$/.test(mtb[0]) && /^圖片\/LOGO題(、獨立關卡)?\/無遮罩\/無問答\/.+\/答案$/.test(mtb[1]), mtb);
  await shot('11_素材編輯連結_logo1第2題');
  await p.click('#mtabs [data-view=live]'); await sleep(800);
  ok('再按整關試播：回到剛剛的關卡', (await p.getAttribute('#lv-if', 'src')).includes('round%3Alogo1'));
  await p.click('#live-list [data-lr=OP]'); await p.waitForSelector('#live-side .lvq'); await sleep(1500);
  const opIds = await p.$$eval('#live-side .lvq', (x) => x.map((c) => c.dataset.q));
  await p.click(`#live-side [data-edit="${opIds[2]}"]`); await sleep(1800);
  const ser = await p.evaluate(() => ({ tab: ED.tab, key: ED.serKey, sel: document.querySelector('.tlclip.on') && document.querySelector('.tlclip.on').dataset.sel, panel: !!document.querySelector('#ser-panel .tlpanel'), ser: document.body.classList.contains('ser-mode') }));
  ok('系列關卡 OP 第 3 題：開系列關卡分頁並選到第 3 題、展開編輯面板', ser.tab === 'series' && ser.key === 'OP' && ser.sel === '3' && ser.panel && ser.ser, ser);
  await shot('12_素材編輯連結_OP第3題');
  // 冷知識（文字題）
  await p.click('#mtabs [data-view=live]'); await sleep(600);
  await expandAll(); await sleep(300);
  await p.click('#live-list [data-lr=coldOpen1]'); await p.waitForSelector('#live-side .lvq'); await sleep(1500);
  const cid = await p.$eval('#live-side .lvq[data-n="3"]', (c) => c.dataset.q);
  await p.click(`#live-side [data-edit="${cid}"]`); await sleep(1000);
  ok('文字題：開到對應題號', await p.evaluate((id) => ED.cur && ED.cur.id === id && ED.tab === 'text', cid), cid);
  ok('?open=題號 的結果相同（等同網址）', await (async () => { await openEditor('?open=' + cid); return p.evaluate((id) => ED.cur && ED.cur.id === id, cid); })());

  /* ---------- 6. 六欄素材標籤 ---------- */
  console.log('\n== 6. 六欄素材標籤 ==');
  const lab = await p.evaluate(() => {
    const row = (id) => { const it = ED.itemOfQid(id); return it ? ED.matLines(it).map((l) => l.cells.join('/')) : null; };
    const find = (pred) => ED.items.find(pred);
    const brand = find((x) => x.element && x.key === 'brand'), vid = ED.itemOfQid('anime-319'), aud = ED.items.find((x) => x.tab === 'audio' && x.src === 'bank' && ED.roundsOf(x).length);
    const audFree = ED.items.find((x) => x.tab === 'audio' && x.src === 'bank' && ED.freeRounds.some((r) => r.ids.includes(x.id)));
    return { brand: ED.matLines(brand).map((l) => l.cells.join('/')), vid: row('anime-319'), aud: aud ? [aud.id, ...ED.matLines(aud).map((l) => l.cells.join('/'))] : null, audFree: audFree ? [audFree.id, ...ED.matLines(audFree).map((l) => l.cells.join('/'))] : null,
      txtNoMedia: ED.matLines(find((x) => x.tab === 'text' && x.src === 'bank' && !(typeof x.raw.question === 'object') && !(typeof x.raw.answer === 'object'))).length, pep: ED.matLines(ED.itemOfQid('brand-002-brand')).map((l) => l.cells.join('/')) };
  });
  console.log('   ', JSON.stringify(lab));
  const six = (s) => s.split('/').length === 6;
  ok('圖片（LOGO 素材卡）：兩列六欄，題目有遮罩、答案無遮罩', lab.pep.length === 2 && lab.pep.every(six) && /^圖片\/LOGO題(、獨立關卡)?\/馬賽克\/問答\/百事可樂\/題目$/.test(lab.pep[0]) && /^圖片\/LOGO題(、獨立關卡)?\/無遮罩\/無問答\/百事可樂\/答案$/.test(lab.pep[1]), lab.pep);
  ok('影片（系列關卡 KN 第 1 題）：影片／系列關卡Q1／馬賽克（影片一律馬賽克）／問答／名偵探柯南／題目', !!lab.vid && lab.vid.length === 1 && six(lab.vid[0]) && /^影片\/系列關卡Q1\/馬賽克\/問答\/名偵探柯南\/題目$/.test(lab.vid[0]), lab.vid);
  ok('音檔：音檔／用途／無遮罩／問答／作品欄／題目', !!lab.aud && six(lab.aud[1]) && lab.aud[1].startsWith('音檔/') && /\/無遮罩\/問答\/.+\/題目$/.test(lab.aud[1]), lab.aud);
  ok('音檔（獨立關卡）：用途＝獨立關卡', !!lab.audFree && /^音檔\/獨立關卡\//.test(lab.audFree[1]), lab.audFree);
  ok('沒有圖片／影片／聲音的文字題不顯示素材標籤', lab.txtNoMedia === 0);
  // 左側清單與右欄真的有
  await openEditor('?open=brand-002');
  ok('左側清單項目有素材標籤', await p.$$eval('#list .item em.mt', (x) => x.length) > 0, await p.$$eval('#list .item em.mt', (x) => x.slice(0, 2).map((e) => e.textContent)));
  await shot('13_六欄標籤_圖片_素材編輯');
  await p.evaluate(() => { const b = [...document.querySelectorAll('#tabs [data-tab]')].find((x) => x.dataset.tab === 'audio'); b.click(); }); await sleep(800);
  const audLeft = await p.$$eval('#list .item em.mt', (x) => x.slice(0, 3).map((e) => e.textContent));
  ok('聲音分頁左側清單有「音檔/…」標籤', audLeft.length > 0 && audLeft.every((t) => t.startsWith('音檔/')), audLeft);
  await shot('14_六欄標籤_音檔_素材編輯');
  await openEditor('?open=anime-319');
  ok('影片分頁（?open=anime-319）右欄素材標籤＝影片/…', (await p.$$eval('#side .mtbox em.mt', (x) => x.map((e) => e.textContent))).every((t) => t.startsWith('影片/')) );
  await shot('15_六欄標籤_影片_素材編輯');

  /* ---------- 7. 歌曲片段：預設值與重疊警告 ---------- */
  console.log('\n== 7. 歌曲片段 ==');
  await openEditor('?open=ksong-004');
  await p.waitForSelector('#m-add');
  // 先刪掉原本的片段，從空白開始
  while (await p.$('#segs [data-del]')) { await p.click('#segs [data-del]'); await sleep(100); }
  const segInfo = async () => p.$$eval('#segs .srow', (rows) => rows.map((r) => ({ part: (r.querySelector('b') || {}).textContent, plays: [...r.querySelectorAll('.choice.multi button.on')].map((b) => b.textContent), bad: r.classList.contains('bad'), warn: (r.querySelector('.segwarn') || {}).textContent || '' })));
  await p.click('#m-add'); await sleep(200);
  let sg = await segInfo();
  ok('第 1 段預設：猜歌名 → 前奏（只帶一段）', sg.length === 1 && /前奏/.test(sg[0].part) && sg[0].plays.join() === '猜歌名', sg);
  ok('已有題目的歌新增片段：警告「一首歌只對應 1 個題目」', await p.$('#segs .segwarn.soft') !== null && /一首歌只對應 1 個題目/.test(await p.textContent('#segs .segwarn.soft')));
  // 依這首歌已選的玩法決定段落：把第 1 段玩法改成猜主題曲 → 新增＝副歌；改成猜歌手 → 新增＝中間
  await p.click('#segs .srow[data-i="0"] [data-multi="0"] [data-p="猜主題曲"]'); await sleep(100);
  await p.click('#segs .srow[data-i="0"] [data-multi="0"] [data-p="猜歌名"]'); await sleep(150);
  await p.click('#m-add'); await sleep(200);
  sg = await segInfo();
  ok('玩法是猜主題曲 → 新增 1 段＝副歌、玩法猜主題曲（共 2 段，不是一次帶 3 段）', sg.length === 2 && /副歌/.test(sg[1].part) && sg[1].plays.join() === '猜主題曲', sg);
  ok('兩段時間重疊 → 標紅並說明原因', sg[0].bad && sg[1].bad && /重疊/.test(sg[1].warn), sg.map((s) => s.warn));
  await p.click('#segs .srow[data-i="0"] [data-multi="0"] [data-p="猜歌手"]'); await sleep(100);
  await p.click('#segs .srow[data-i="0"] [data-multi="0"] [data-p="猜主題曲"]'); await sleep(150);
  await p.click('#m-add'); await sleep(200);
  sg = await segInfo();
  ok('玩法是猜歌手 → 新增 1 段＝中間、玩法猜歌手（共 3 段）', sg.length === 3 && /中間/.test(sg[2].part) && sg[2].plays.join() === '猜歌手', sg);
  await shot('16_歌曲片段_預設值與重疊警告');
  ok('重疊時匯出被擋住：ED.blocked 有這題，匯出文字不含它', await p.evaluate(() => Object.keys(ED.blocked()).length === 1 && !ED.exportableKeys().includes('ksong-004')));
  ok('#saved 顯示片段重疊警告', /片段重疊/.test(await p.textContent('#saved')));
  await p.click('#copy'); await sleep(300);
  const o4 = await p.inputValue('#out');
  ok('按儲存：沒有匯出該筆，並說明原因', !o4.includes('"id":"ksong-004"') && /時間重疊/.test(o4 + (await p.textContent('#msg'))), o4.slice(0, 160));
  await shot('17_歌曲片段_重疊擋住匯出');
  await p.click('#close');
  // 改到不重疊：第 2、3 段往後移
  const mv = async (i, n) => { for (let k = 0; k < n; k++) await p.evaluate((i) => document.querySelector(`#segs .srow[data-i="${i}"] [data-mv="1"]`).click(), i); await sleep(100); };
  for (const i of [0, 1, 2]) { await p.evaluate((i) => { const n = document.querySelector(`#segs .srow[data-i="${i}"] [data-len]`); n.value = '3'; n.dispatchEvent(new Event('change', { bubbles: true })); }, i); await sleep(80); }
  await mv(1, 4); await mv(2, 8);
  sg = await segInfo();
  ok('移開之後不再重疊、警告消失', sg.every((s) => !s.bad) && !(await p.$('#segs .srow .segwarn')), sg.map((s) => s.bad));
  ok('不重疊後可以匯出（匯出文字有 ksong-004 的 segments）', await p.evaluate(() => ED.exportableKeys().includes('ksong-004')));
  await p.click('#copy'); await sleep(300);
  const o5 = (await p.inputValue('#out')).split('\n').filter((l) => l.startsWith('{')).map((l) => JSON.parse(l)).find((o) => o.id === 'ksong-004');
  ok('匯出的 segments 照既有格式（start、end、part、plays、level）', !!o5 && Array.isArray(o5.segments) && o5.segments.length === 3 && o5.segments.every((g) => 'start' in g && 'end' in g && g.part && Array.isArray(g.plays) && g.level), o5 && o5.segments);
  await p.click('#close');
  // 可更改：把第 2 段的段落改成中間 → 玩法跟著改成猜歌手（還是預設值時）；自己改過的玩法不動
  await p.click('#segs .srow[data-i="1"] [data-choice="part1"] [data-v="中間"]'); await sleep(200);
  sg = await segInfo();
  ok('段落改成中間 → 玩法預設跟著變成猜歌手', /中間/.test(sg[1].part) && sg[1].plays.join() === '猜歌手', sg[1]);
  await p.click('#segs .srow[data-i="1"] [data-multi="1"] [data-p="猜歌名"]'); await sleep(150);
  await p.click('#segs .srow[data-i="1"] [data-choice="part1"] [data-v="副歌"]'); await sleep(200);
  sg = await segInfo();
  ok('自己改過玩法（猜歌手＋猜歌名）後換段落：保留自己的選擇', sg[1].plays.sort().join() === '猜歌名,猜歌手', sg[1]);
  await shot('18_歌曲片段_可更改玩法');
  ok('console 沒有錯誤（404 缺檔不算）', errs.length === 0, errs);

  await browser.close();
  console.log(fails ? `\n失敗 ${fails} 項` : '\n全部通過');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
