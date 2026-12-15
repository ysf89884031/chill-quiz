// 舊圖片編輯畫面（?img=1 與非素材卡）移除放大起點框、答案圖文字區 實測
// 用法：python3 -m http.server 8765 後，NODE_PATH=$(npm root -g) node tests/編輯頁/舊畫面移除.js
// 題庫裡目前沒有 focusBox／answerTextBox 的題，所以在瀏覽器記憶體裡替一題舊格式圖片題塞入這兩欄（含 answerImage），確認：
//   不顯示放大起點框、沒有答案圖切換按鈕、改人物／標誌框後匯出內容不含這兩欄的變動
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const BASE = 'http://localhost:8765/';
const OUT = path.join(__dirname, '..', '..', 'inbox', '產出', '2026-12-15_編輯頁狂人_舊畫面移除');
fs.mkdirSync(OUT, { recursive: true });
let fails = 0;
const ok = (n, c, x) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${x !== undefined ? '  → ' + (typeof x === 'string' ? x : JSON.stringify(x)) : ''}`); if (!c) fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function run(browser, qs, tag) {
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 });
  const p = await ctx.newPage(); const errs = [];
  p.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  await p.goto(BASE + 'editor.html' + qs);
  await p.waitForFunction(() => window.ED && ED.items && ED.items.length > 100 && ED.cur, null, { timeout: 60000 });
  await sleep(800);
  const uid = await p.evaluate(() => {
    const it = ED.items.find((x) => x.tab === 'image' && !x.element && x.src === 'bank' && x.raw) || ED.items.find((x) => x.tab === 'image' && !x.element);
    it.orig.focusBox = [10, 10, 30, 30]; it.orig.answerTextBox = [5, 60, 40, 30];
    if (it.raw) it.raw.answerImage = it.file; // 讓舊畫面以前會出現「答案圖的文字區」按鈕
    return it.uid;
  });
  ok(`${tag}：找到非素材卡`, !!uid, uid);
  await p.evaluate((u) => ED.open(u), uid); await sleep(800);
  const info = await p.evaluate(() => ({
    focus: document.querySelectorAll('#cv .box.focus').length,
    ansBtn: !!document.querySelector('#ansmode'),
    tools: document.querySelector('#tools').textContent,
    legend: document.querySelector('.legend') ? document.querySelector('.legend').textContent : '',
    kinds: [...document.querySelectorAll('#side [data-v]')].map((b) => b.textContent.trim()).join('|'),
    boxes: document.querySelectorAll('#cv .box').length }));
  ok(`${tag}：沒有放大起點框、沒有答案圖切換按鈕`, info.focus === 0 && !info.ansBtn && !/答案圖/.test(info.tools), info.tools);
  ok(`${tag}：說明文字不提放大起點與猜招式`, !/放大起點|猜招式/.test(info.legend), info.legend);
  // 新增一個框、改位置
  await p.click('#add'); await sleep(200);
  await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight'); await sleep(200);
  const side = await p.evaluate(() => document.querySelector('#side').textContent);
  ok(`${tag}：種類選項沒有「放大起點」`, !/放大起點/.test(side.slice(side.indexOf('選取的範圍'), side.indexOf('選取的範圍') + 80)));
  const ex = await p.evaluate(() => { document.querySelector('#copy').click(); const t = document.querySelector('#out').value; document.querySelector('#close').click(); return t; });
  console.log(ex.split('\n').slice(0, 6).join('\n').slice(0, 600));
  ok(`${tag}：匯出有 regions 改動`, /regions/.test(ex));
  ok(`${tag}：匯出沒有 focusBox／answerTextBox 變動`, !/focusBox|answerTextBox/.test(ex));
  const stFocus = await p.evaluate(() => JSON.stringify([ED.state.focusBox, ED.state.answerTextBox]));
  ok(`${tag}：編輯狀態的 focusBox／answerTextBox 原樣保留`, stFocus === '[[10,10,30,30],[5,60,40,30]]', stFocus);
  await p.screenshot({ path: path.join(OUT, `舊畫面_${tag}_調整框.png`) });
  ok(`${tag}：沒有 console 錯誤`, errs.length === 0, errs.slice(0, 3));
  await ctx.close();
}
(async () => {
  const browser = await chromium.launch();
  await run(browser, '?img=1', '強制舊畫面');
  await run(browser, '', '一般網址');
  await browser.close();
  console.log(fails ? `失敗 ${fails} 項` : '全部通過'); process.exit(fails ? 1 : 0);
})();
