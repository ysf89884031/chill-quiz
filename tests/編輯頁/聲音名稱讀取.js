// 聲音名稱讀取（2026-12-18）：songs.json／inbox/index.json 寫的 name、nameTitle、nameType、wholeMat，編輯頁重開後要讀得回來
// 執行：背景 python3 -m http.server <埠>，PORT=<埠> BASE=http://localhost:<埠>/ NODE_PATH=$(npm root -g) node tests/編輯頁/聲音名稱讀取.js
const { chromium } = require('playwright');
const BASE = process.env.BASE || `http://localhost:${process.env.PORT || 8765}/`;
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('PASS', m); } else { fail++; console.log('FAIL', m); } };
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1400, height: 900 } });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  let A = '', B = '', S = '';
  await p.route('**/inbox/index.json*', async (r) => {
    const res = await r.fetch(), j = await res.json();
    const au = j.filter((f) => f.type === 'audio' && !/已採用/.test(f.file));
    A = au[0].file; B = au[1].file;
    au[0].nameTitle = '測試歌名甲'; au[0].nameType = '猜歌手';
    au[1].name = '測試歌手乙/測試歌名乙/空耳'; au[1].wholeMat = true;
    r.fulfill({ response: res, json: j });
  });
  await p.route('**/bank/songs.json*', async (r) => {
    const res = await r.fetch(), j = await res.json();
    S = Object.keys(j.items)[0]; j.items[S].name = '測試歌手丙/測試歌名丙/倒放猜歌';
    r.fulfill({ response: res, json: j });
  });
  await p.goto(BASE + 'editor.html'); await p.waitForTimeout(2500);
  await p.click('[data-tab="audio"]'); await p.waitForTimeout(800);
  const info = (f) => p.evaluate((f) => { const it = ED.items.find((x) => x.uid === 'inbox:' + f); return { parts: ED.audioInfo([it]).parts, whole: !!ED.stateOf(it).wholeMat }; }, f);
  const ia = await info(A), ib = await info(B), is = await info(S);
  ok(ia.parts[1] === '測試歌名甲' && ia.parts[2] === '猜歌手', '新上傳：nameTitle、nameType 讀回 ' + ia.parts.join('/'));
  ok(ib.parts.join('/') === '測試歌手乙/測試歌名乙/空耳', '新上傳：name 讀回 ' + ib.parts.join('/'));
  ok(ib.whole, '新上傳：wholeMat 讀回');
  ok(is.parts.join('/') === '測試歌手丙/測試歌名丙/倒放猜歌', 'songs.json：name 讀回 ' + is.parts.join('/'));
  const list = await p.$eval('#list', (e) => e.innerText);
  ok(list.includes('測試歌名甲') && list.includes('測試歌手乙／測試歌名乙'), '左欄顯示讀回的名稱');
  const sec = await p.evaluate((f) => { const row = document.querySelector(`#list [data-uid="inbox:${CSS.escape(f)}"]`); let n = row && row.previousElementSibling; while (n && !n.classList.contains('sec-h')) n = n.previousElementSibling; while (n && n.classList.contains('sec-h') && !/^(出題|未出題)/.test(n.querySelector('.nm').textContent)) { n = n.previousElementSibling; while (n && !n.classList.contains('sec-h')) n = n.previousElementSibling; } return n ? n.querySelector('.nm').textContent : ''; }, B);
  ok(sec === '出題', '勾整首是素材的歌在【出題】（實際：' + sec + '）');
  // 打開後右欄下拉顯示讀回的類型
  await p.evaluate((f) => ED.open('inbox:' + f), A); await p.waitForTimeout(500);
  const sel = await p.$eval('#side select', (s) => s.value).catch(() => '');
  ok(sel === '猜歌手', '右欄出題類型下拉＝猜歌手（實際：' + sel + '）');
  // 沒改動時不產生草稿
  ok(await p.evaluate((f) => !ED.draft['inbox:' + f], A), '只是打開不產生草稿');
  // 讀回值後清掉，匯出要有 null（file 行）
  const exp = async () => { await p.click('#copy'); await p.waitForTimeout(500); const t = await p.evaluate(() => document.querySelector('#out').value); await p.click('#close'); return t; };
  const reset = () => p.evaluate(() => { ED.draft = {}; ED.saveDraft(true); });
  await p.selectOption('#side [data-nm="2"]', ''); await p.waitForTimeout(300);
  let t = await exp(); ok(t.includes('"nameType":null'), '選回自動 → 匯出 nameType:null');
  await reset();
  await p.evaluate((f) => ED.open('inbox:' + f), B); await p.waitForTimeout(600);
  await p.uncheck('#side [data-whole]'); await p.waitForTimeout(300);
  t = await exp(); ok(t.includes('"wholeMat":null'), '取消整首是素材 → 匯出 wholeMat:null');
  await reset();
  // songs.json：原本 nameTitle＋nameType，補上歌手後寫 name，舊兩欄要清掉
  await p.evaluate((f) => ED.open('inbox:' + f), A); await p.waitForTimeout(600);
  await p.fill('#side [data-nm="0"]', '某歌手'); await p.press('#side [data-nm="0"]', 'Tab'); await p.waitForTimeout(300);
  t = await exp(); ok(/"name":"某歌手\/測試歌名甲\/猜歌手"/.test(t) && t.includes('"nameTitle":null') && t.includes('"nameType":null'), '補歌手 → 寫 name，並清 nameTitle、nameType');
  await reset();
  ok(!errs.length, 'console 沒有錯誤 ' + errs.join(' | '));
  await b.close();
  console.log(`結果：${pass} 通過、${fail} 失敗`); process.exit(fail ? 1 : 0);
})();
