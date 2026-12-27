// 任務三：玩過的關卡變灰、換題組時共用關卡怎麼處理（main 上的「玩過紀錄」；團存檔還在分支）。
// 沒手機、鍵盤操作，用一般本機網站：PORT=8765 node 20_玩過變灰.js
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = `http://localhost:${process.env.PORT || 8765}/`;
const TMP = '/tmp/claude-0/s/534220451700/scratchpad/shots_T', KEEP = path.join(__dirname, '..', '截圖');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch(); const c = await b.newContext({ viewport: { width: 1920, height: 1080 }, serviceWorkers: 'block' }); const p = await c.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const scr = () => p.evaluate(() => document.getElementById('stage').dataset.screen);
  const txt = () => p.evaluate(() => document.getElementById('stage').innerText.replace(/\s+/g, ' '));
  const key = async (k, ms = 500) => { await p.keyboard.press(k); await sleep(ms); };
  const played = () => p.evaluate(() => localStorage.getItem('chill-free-played'));
  const G = () => p.evaluate(() => JSON.parse(localStorage.getItem('chillquiz.game')));
  await p.goto(BASE + 'index.html'); await p.waitForSelector('[data-act="start"]'); await sleep(3500);
  await p.click('[data-act="start"]'); await sleep(800); await p.click('[data-count="4"]'); await sleep(500); await key('Enter', 1000);
  console.log('畫面', await scr()); await p.screenshot({ path: path.join(TMP, '變灰_01選題組頁_開始前.png') });
  // 題組 1 展開看關卡
  const cards = () => p.evaluate(() => [...document.querySelectorAll('[data-play], [data-group], [data-random], [data-cat], [data-open], [data-reset], button')].filter((x) => x.offsetParent).map((x) => `${Object.entries(x.dataset).map(([k, v]) => k + '=' + v).join(',')}${x.disabled ? '〔不能按〕' : ''}｜${x.innerText.replace(/\s+/g, ' ').slice(0, 40)}`));
  console.log('選題組頁按鈕：\n ' + (await cards()).join('\n '));
  // 開始第 1 個題組，把第 1 關（選擇題 10 題）打完
  await p.click('[data-group="0"]'); await sleep(2500);
  console.log('進題組後', await scr(), (await txt()).slice(0, 80));
  let guard = 0;
  while (!['result', 'rest', 'setend', 'chaseend'].includes(await scr()) && guard++ < 120) await key('ArrowRight', 350);
  console.log('第 1 關打完，畫面', await scr(), '｜玩過紀錄', await played(), '｜按了', guard, '下');
  await p.screenshot({ path: path.join(TMP, '變灰_02第1關結算.png') });
  console.log('結算畫面文字', (await txt()).slice(0, 200));
  // 回關卡選單
  await key('q', 800); if ((await scr()) !== 'menu') await key('q', 800);
  console.log('關卡選單', await scr());
  const menu = await p.evaluate(() => [...document.querySelectorAll('[data-play]')].map((x) => `${x.dataset.play}${x.disabled ? '〔不能按〕' : ''}｜${x.className}｜${x.innerText.replace(/\s+/g, ' ').slice(0, 50)}`));
  console.log('關卡選單各關：\n ' + menu.join('\n '));
  await p.screenshot({ path: path.join(TMP, '變灰_03關卡選單_第1關玩過.png') });
  await p.screenshot({ path: path.join(KEEP, 'T10_玩過的第1關在關卡選單變灰.jpg'), type: 'jpeg', quality: 70 });
  // 點玩過的那一關
  const first = (await G()).groupRounds[0];
  await p.evaluate((k) => { const x = document.querySelector(`[data-play="round:${k}"]`); if (x) x.click(); }, first); await sleep(700);
  const fl = await p.evaluate(() => { const e = document.getElementById('flash'); return e && !e.hidden ? e.textContent : ''; });
  console.log('點玩過的第 1 關：畫面', await scr(), '提示「' + fl + '」');
  // 回選題組或選關卡頁：看其他題組共用同一關的顯示
  const back = await p.$('[data-act="pickedit"], [data-act="topick"], .exit-pick, [data-act="pick"]');
  console.log('選單上回選題組的按鈕：', await p.evaluate(() => [...document.querySelectorAll('button')].filter((x) => x.offsetParent && /選題組/.test(x.innerText)).map((x) => Object.entries(x.dataset).map(([k, v]) => k + '=' + v).join(',') + '｜' + x.innerText)));
  await p.evaluate(() => { const x = [...document.querySelectorAll('button')].find((y) => y.offsetParent && /選題組/.test(y.innerText)); if (x) x.click(); }); await sleep(1000);
  console.log('畫面', await scr());
  await p.screenshot({ path: path.join(TMP, '變灰_04選題組頁_玩過1關後.png') });
  console.log('選題組頁按鈕：\n ' + (await cards()).join('\n '));
  console.log('選題組頁文字', (await txt()).slice(0, 900));
  // 展開第 3 個題組（闔家歡樂，第 1 關同樣是 coldChoice1）
  const openBtns = await p.evaluate(() => [...document.querySelectorAll('button')].filter((x) => x.offsetParent && /展開/.test(x.innerText)).map((x) => Object.entries(x.dataset).map(([k, v]) => k + '=' + v).join(',')));
  console.log('展開按鈕', openBtns);
  await p.evaluate(() => { const xs = [...document.querySelectorAll('button')].filter((y) => y.offsetParent && /展開/.test(y.innerText)); if (xs[2]) xs[2].click(); }); await sleep(900);
  console.log('展開第 3 個題組：', (await txt()).slice(0, 700));
  const rows = await p.evaluate(() => [...document.querySelectorAll('[data-play], [data-from], .pl-row, .pk-row, li')].filter((x) => x.offsetParent).slice(0, 14).map((x) => `${x.className}｜${x.disabled ? '〔不能按〕' : ''}${x.innerText.replace(/\s+/g, ' ').slice(0, 60)}`));
  console.log('列：\n ' + rows.join('\n '));
  await p.screenshot({ path: path.join(TMP, '變灰_05展開第3題組.png') });
  await p.screenshot({ path: path.join(KEEP, 'T11_換題組_共用的第1關顯示玩過.jpg'), type: 'jpeg', quality: 70 });
  // 直接開始第 3 個題組：會從哪一關開始
  await key('Escape', 500); await key('ArrowLeft', 500);
  if ((await scr()) === 'pick') { await p.evaluate(() => { const x = document.querySelector('[data-group="2"]'); if (x) x.click(); }); await sleep(2500); }
  console.log('按第 3 個題組「開始遊戲」：畫面', await scr(), '｜', (await txt()).slice(0, 120));
  const g = await G(); console.log('題組', g.groupName, '關卡順序', g.groupRounds, '目前關', g.set && (g.set.round && g.set.round.key || g.set.round));
  await p.screenshot({ path: path.join(TMP, '變灰_06第3題組開始.png') });
  console.log('程式錯誤', errs);
  await b.close();
})().catch((e) => { console.error(e); process.exit(2); });
