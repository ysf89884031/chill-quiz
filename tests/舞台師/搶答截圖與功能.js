// 搶答原型：功能檢查＋截圖（輸出只寫到 inbox/產出/2026-12-10_浮誇舞台師_搶答原型/截圖/）
// 先啟動：python3 -I server/chill_server.py --no-browser --ip 127.0.0.2
// 執行：NODE_PATH=/opt/node22/lib/node_modules node tests/舞台師/搶答截圖與功能.js [密碼]
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const OUT = path.join(__dirname, '../../inbox/產出/2026-12-10_浮誇舞台師_搶答原型/截圖');
fs.mkdirSync(OUT, { recursive: true });
const BASE = 'http://localhost:8800';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fail = 0;
const ok = (c, msg) => { console.log((c ? 'OK   ' : 'FAIL ') + msg); if (!c) fail++; };

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const errs = [];
  const watch = (p, tag) => { p.on('pageerror', (e) => errs.push(tag + ': ' + e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/ERR_INTERNET_DISCONNECTED/.test(m.text())) errs.push(tag + ' console: ' + m.text()); }); };
  const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
  const mk = async (opt, url, tag) => { const ctx = await browser.newContext(opt); const p = await ctx.newPage(); watch(p, tag); await p.goto(url); return { ctx, p }; };

  // 現有投影畫面與主持人頁（確認收到搶答訊息不會出錯）
  const main = await mk({ viewport: { width: 1280, height: 720 } }, BASE + '/', '現有投影');
  const pres = await mk(phone, BASE + '/presenter.html', '現有手機主持人');
  const scr = await mk({ viewport: { width: 1280, height: 720 } }, BASE + '/buzz/screen.html', '搶答投影');
  const t1 = await mk(phone, BASE + '/buzz/team.html?team=1', '1組');
  const t3 = await mk(phone, BASE + '/buzz/team.html?team=3', '3組');
  const host = await mk(phone, BASE + '/buzz/host.html', '主持人');
  const pick = await mk(phone, BASE + '/buzz/team.html', '選組別');
  await sleep(1500);
  await pick.p.screenshot({ path: path.join(OUT, '組別手機_00_選組別.png') });
  await scr.p.screenshot({ path: path.join(OUT, '投影_1_等待搶答.png') });
  await t1.p.screenshot({ path: path.join(OUT, '組別手機_01_等待_1組.png') });
  await host.p.screenshot({ path: path.join(OUT, '主持人_1_等待.png') });
  ok(await t1.p.evaluate(() => !document.querySelector('#big').disabled), '1 組按鈕可按');
  ok(await t1.p.evaluate(() => document.documentElement.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth), '390x844 不用捲動');
  ok(await t1.p.evaluate(() => { const r = document.querySelector('#big').getBoundingClientRect(); return r.width >= 280; }), '搶答按鈕寬度 >= 280px');

  // 3 組按
  await t3.p.tap('#big');
  await sleep(400);
  await t1.p.tap('#big', { force: true }).catch(() => {});   // 已鎖定（按鈕停用），不應有作用
  await sleep(300);
  ok(await scr.p.evaluate(() => window.__buzz.lock && window.__buzz.lock.team === 3), '投影鎖定 3 組');
  ok(await t1.p.evaluate(() => /3 組先按了/.test(document.querySelector('#msg').textContent) && document.querySelector('#big').disabled), '1 組畫面：3 組先按了、按鈕灰');
  ok(await t3.p.evaluate(() => /你們先答/.test(document.querySelector('#big').textContent)), '3 組畫面：你們先答');
  ok(await host.p.evaluate(() => window.__host.locked && window.__host.locked.team === 3), '主持人頁看到 3 組');
  await scr.p.screenshot({ path: path.join(OUT, '投影_2_3組先按.png') });
  await t1.p.screenshot({ path: path.join(OUT, '組別手機_02_被鎖定_3組先按了.png') });
  await t3.p.screenshot({ path: path.join(OUT, '組別手機_03_自己先按_你們先答.png') });
  await host.p.screenshot({ path: path.join(OUT, '主持人_2_3組先按.png') });
  await host.p.tap('#p2');
  await sleep(200);
  ok(await host.p.evaluate(() => window.__host.scores[3] === 2 && document.querySelector('#p1').disabled), '主持人 +2 分記到 3 組，按鈕停用避免重複');
  await host.p.screenshot({ path: path.join(OUT, '主持人_3_已給分.png') });

  // 重新開放
  await host.p.tap('#reopen');
  await sleep(400);
  ok(await scr.p.evaluate(() => window.__buzz.lock === null && window.__buzz.round === 2), '主持人重新開放：投影第 2 題');
  ok(await t1.p.evaluate(() => !document.querySelector('#big').disabled), '1 組按鈕恢復');
  await t1.p.keyboard.press('Tab');
  // 空白鍵重新開放（投影）
  await t1.p.tap('#big'); await sleep(300);
  ok(await scr.p.evaluate(() => window.__buzz.lock && window.__buzz.lock.team === 1), '第 2 題 1 組先按');
  await scr.p.keyboard.press('Space'); await sleep(300);
  ok(await scr.p.evaluate(() => window.__buzz.lock === null && window.__buzz.round === 3), '空白鍵重新開放');

  // 重連：1 組離線 → 期間 3 組搶答 → 1 組恢復，應同步到鎖定狀態且組別不變
  await t1.ctx.setOffline(true);
  await t1.p.evaluate(() => window.__team.net.reconnect());
  await sleep(1200);
  ok(await t1.p.evaluate(() => /重新連線中/.test(document.querySelector('#net').textContent)), '離線時顯示「重新連線中」');
  await t1.p.screenshot({ path: path.join(OUT, '組別手機_04_重新連線中.png') });
  await t3.p.tap('#big'); await sleep(300);
  await t1.ctx.setOffline(false);
  const t0 = Date.now();
  await t1.p.waitForFunction(() => window.__team.locked && window.__team.locked.team === 3, null, { timeout: 12000 }).catch(() => {});
  console.log('重連後同步到鎖定花了 ' + (Date.now() - t0) + ' ms');
  ok(await t1.p.evaluate(() => window.__team.team === 1 && window.__team.locked && window.__team.locked.team === 3 && /已連線/.test(document.querySelector('#net').textContent)), '重連後仍是 1 組、已同步「3 組先按」、顯示已連線');
  // 重新整理後保持組別（不帶 ?team）
  await t1.p.goto(BASE + '/buzz/team.html'); await sleep(800);
  ok(await t1.p.evaluate(() => window.__team.team === 1), '重新整理（網址沒帶組別）仍記得 1 組');
  // 投影看到某組離線
  await sleep(500);
  const tm = await mk(phone, BASE + '/buzz/team.html?team=5', '5組'); await sleep(800);
  await scr.p.screenshot({ path: path.join(OUT, '投影_3_各組連線狀態.png') });
  await tm.ctx.close(); await sleep(9500);
  ok(await scr.p.evaluate(() => !document.querySelector('#teams').textContent.includes('5 組● 已連線') && /5組○未連線/.test(document.querySelector('#teams').textContent.replace(/\s/g, ''))), '5 組離開後約 9 秒投影顯示未連線');
  await scr.p.screenshot({ path: path.join(OUT, '投影_4_有組別離線.png') });

  // 現有畫面是否仍正常
  const mainOk = await main.p.evaluate(() => !!document.body && document.body.innerText.length > 0);
  ok(mainOk, '現有投影畫面仍有內容');
  ok(await pres.p.evaluate(() => document.body.innerText.length > 0), '現有手機主持人頁仍有內容');
  ok(errs.length === 0, '所有頁面沒有程式錯誤' + (errs.length ? '：' + errs.join(' | ') : ''));
  await browser.close();
  console.log(fail ? '有 ' + fail + ' 項失敗' : '全部通過');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
