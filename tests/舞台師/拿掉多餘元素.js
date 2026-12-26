// 投影畫面拿掉多餘元素（老大 2026-12-24「照建議全部改」）：13 項＋系列小結文字，逐項檢查
// 前置：python3 -I -m http.server 8790 &
// 用法：NODE_PATH=/opt/node-tools/node_modules node tests/舞台師/拿掉多餘元素.js   （BASE 換網址；截圖 SHOT，不寫進儲存庫）
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.env.BASE || 'http://localhost:8790/';
const SHOT = process.env.SHOT || '/tmp/claude-0/s/181997920070/scratchpad/redund2/test';
fs.mkdirSync(SHOT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [], errors = [];
const ok = (name, cond, extra) => { results.push(!!cond); console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? '  ' + JSON.stringify(extra) : '')); };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, serviceWorkers: 'block' });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  const scr = () => p.evaluate(() => document.getElementById('stage').dataset.screen);
  const press = async (k, ms = 500) => { await p.keyboard.press(k); await sleep(ms); };
  const click = async (s, ms = 800) => { await p.click(s); await sleep(ms); };
  // 看得到＝有這個元素、沒被 display:none／visibility:hidden
  const vis = (sel) => p.evaluate((s) => [...document.querySelectorAll(s)].some((e) => e.getClientRects().length && getComputedStyle(e).visibility === 'visible'), sel);
  const text = (sel) => p.evaluate((s) => [...document.querySelectorAll(s)].map((e) => e.innerText.trim()).join('｜'), sel);
  const shot = (n) => p.screenshot({ path: path.join(SHOT, n + '.png') });
  const revealed = () => p.evaluate(() => document.getElementById('stage').classList.contains('is-revealed'));
  const reveal = async () => { for (let i = 0; i < 8 && !(await revealed()); i++) { await press('Shift+T', 150); await press('ArrowRight', 700); } await sleep(1500); };
  const until = async (target) => { for (let i = 0; i < 150 && (await scr()) !== target; i++) { if ((await scr()) === 'q') await p.keyboard.press('Shift+T'); await press('ArrowRight', 300); } return (await scr()) === target; };
  const home = async () => { await p.goto(BASE + 'index.html'); await p.waitForSelector('[data-act="start"]'); await require('./選關').opened(p); await sleep(300); };   // 開頁先等約 3 秒看有沒有別的投影頁，這段不收按鍵
  const toPick = async () => { await home(); if (await p.$('[data-act="backgame"]')) await click('[data-act="backgame"]', 1200); else { await click('[data-act="start"]'); await click('[data-act="teamsdone"]', 2500); } };
  const single = async (cat, key) => { await toPick(); await click(`[data-cat="${cat}"]`); await click(`.lv-card[data-single="${key}"]`, 1500); };

  await home();
  await p.evaluate(() => { localStorage.clear(); });
  await home();
  // 1、2、3 按鍵提示預設隱藏、H 顯示並記住；單螢幕；‹ 選單
  ok('1 開始頁的按鍵說明預設隱藏', !(await vis('.title-sub')));
  ok('2 左下角不顯示「單螢幕」', !(await vis('.ctl-mode')));
  await press('h');
  ok('1 按 H 顯示', await vis('.title-sub'));
  await home();
  ok('1 重新整理後記得顯示', await vis('.title-sub'));
  await press('o');
  ok('1 ⚙ 設定的開關跟 H 一致（勾著）', await p.isChecked('[data-f="display|showKeys|bool"]'));
  await click('[data-f="display|showKeys|bool"]');
  await click('[data-act="closeov"]');
  ok('1 在設定取消勾選 → 隱藏', !(await vis('.title-sub')));
  await click('[data-act="start"]');
  ok('1 分組頁底部提示隱藏', !(await vis('.teams-page .ps-foot')));
  await click('[data-act="demo"]', 1200); await press('ArrowRight', 1500);
  ok('3 題目頁左上「‹ 選單」預設隱藏', (await scr()) === 'q' && !(await vis('.exit-btn')));
  ok('1 題目頁按鍵提示列隱藏', !(await vis('#hints')));
  ok('5 示範關沒有作答方式標籤、仍有「練習計分」', (await p.$('.q-how')) === null && (await text('.q-free')) === '練習計分' && !/所有人一起回答/.test(await text('.q-head')));
  await shot('05_示範關題目');
  await press('h');
  ok('3 按 H 後「‹ 選單」和提示列一起出現', (await vis('.exit-btn')) && (await vis('#hints')));
  await press('h');
  ok('4 公布前倒數圈看得到', await vis('#timer'));
  await reveal();
  ok('4 公布後倒數圈收起', (await revealed()) && !(await vis('#timer')));
  await toPick(); await click('[data-group="0"]', 1200); await press('ArrowRight', 1500);
  await press('q', 300); await press('q', 900);
  ok('3 按鈕隱藏時 Q（按兩次）照樣能回選單', (await scr()) !== 'q', await scr());

  // 題組頁、關卡列表的按鍵列
  await toPick();
  ok('1 選題組頁按鍵列隱藏', !(await vis('.pick-keys')));
  await press('h'); ok('1 按 H 顯示按鍵列', await vis('.pick-keys')); await press('h');
  await click('[data-cat="系列關卡"]'); ok('1 關卡列表按鍵列隱藏', !(await vis('.pick-keys')));

  // 6、7 標題頁
  await single('系列關卡', 'KN');
  ok('6 系列關卡標題頁「系列關卡」只出現一次、沒有「｜音樂」', ((await text('.title-page')).match(/系列關卡/g) || []).length === 1 && !/🎵/.test(await text('.title-page')), await text('.title-page'));
  await shot('06_系列標題');
  // 8、9 系列題目頁
  await press('ArrowRight', 2000);
  const qtext = await p.evaluate(() => window.QUIZ.blk(window.QUIZ.findRound('KN') && window.QUIZ.roundQs(window.QUIZ.findRound('KN'))[0].question).text);
  ok('9 影片遮罩卡只有一句＝題目文字', (await text('.v-cover b')) === qtext && (await p.$('.v-cover small')) === null && !/聽聲音猜猜看/.test(await text('.v-cover')), await text('.v-cover'));
  ok('8 系列題目頁右上沒有「系列 A」「第 N／M 題」「G 背景音樂」', !/系列 A|第 \d+／\d+ 題|背景音樂|第 2 題起/.test(await text('.q-head')) && (await p.$('.series-chip')) === null, await text('.q-head'));
  await shot('08_09_系列第1題');
  await reveal(); await press('ArrowRight', 2500);
  ok('8 歌名公布前沒有東西可放：整張不出現', !(await vis('.bgm-chip')));
  await reveal();
  const chip = (await text('.bgm-chip')).replace(/\s+/g, ''), cap = await p.evaluate(() => (window.QUIZ.findRound('KN').song || {}).caption || '');
  ok('8 公布後只剩一條「♪ 歌名」', (await vis('.bgm-chip.now-playing')) && cap && chip === ('♪' + cap).replace(/\s+/g, ''), { chip, cap });
  await shot('08_系列第2題');
  ok('14 系列關卡打完會到小結', await until('setend'));
  await sleep(800);
  const se1 = await text('.set-end');
  ok('14 單玩系列小結：沒有「系列」字樣，寫「本關完成」', !/系列/.test(se1) && (await text('.se-title b')) === '本關完成', se1);
  ok('1 小結頁底部提示隱藏', !(await vis('.set-end .ps-foot')));
  // 7 音樂題、11 播放提示
  await single('音樂題', require('./選關').most('猜歌名'));   // 照 rounds.json 現況挑音樂關（舊 zhSongName1 已不在）
  ok('7 音樂題標題頁上方只寫「音樂題」', (await text('.intro-kicker')) === '音樂題', await text('.intro-kicker'));
  await shot('07_音樂標題');
  await press('ArrowRight', 1500);
  ok('11 K 歌沒有「按下一步開始播放」', (await scr()) === 'q' && !/按下一步/.test(await text('#qbody')), await text('.g-status'));
  await shot('11_K歌題目');
  await press('ArrowRight', 1500);
  ok('11 播放時仍顯示「播放中…」', /播放中/.test(await text('.g-status')), await text('.g-status'));
  // 10 猜品牌
  await toPick();
  for (const cat of await p.$$eval('[data-cat]', (e) => e.map((x) => x.dataset.cat))) {
    await click(`[data-cat="${cat}"]`, 500);
    if (await p.$('.lv-card[data-single="free-logo1"]')) { await click('.lv-card[data-single="free-logo1"]', 1500); break; }
    await press('Escape');
  }
  await press('ArrowRight', 1500);
  ok('10 猜品牌題目上方沒有「猜品牌」小標籤', (await p.$('.br-q')) !== null && (await p.$('.br-q .kicker-chip')) === null);
  await shot('10_猜品牌');

  // 12、14 題組：第 1 關結算
  await home(); await p.evaluate(() => localStorage.clear()); await home();
  await click('[data-act="start"]'); await click('[data-act="teamsdone"]', 2500);
  await click('[data-group="0"]', 1200);
  ok('6 題組裡的標題頁上方仍有關次', /第 1／10 關/.test(await text('.intro-kicker')), await text('.intro-kicker'));
  ok('12 打到本關結算', await until('result'));
  await sleep(2000);
  ok('12 右上沒有「題組進度」與圓點，上方那行還在', (await p.$('.ea-prog')) === null && /第 1／10 關｜/.test(await text('.ea-top')));
  ok('12 下一關卡片沒有作答方式與說明、題數還在', (await p.$('.nx-how')) === null && (await p.$('.ea-nx .k-mode')) === null && /\d+ 題/.test(await text('.nx-chips')) && !/所有人|每組一起/.test(await text('.ea-nx')), await text('.ea-nx'));
  ok('12 底部三顆按鈕預設隱藏', !(await vis('.ea-foot button')));
  await shot('12_本關結算');
  await press('h'); ok('12 按 H 顯示三顆按鈕', (await p.$$('.ea-foot button')).length === 3 && (await vis('.ea-foot button'))); await press('h');
  await press('w', 900); ok('12 隱藏時 W 照樣能叫休息卡', (await scr()) === 'rest', await scr()); await press('w', 900);

  // 14 題組中的系列關卡小結；15 最後一關 → 題組完成
  const playNA = async () => { await toPick(); await click('[data-expand="0"]'); await click('.lv-card[data-from="NA"]', 1500); ok('14 題組中打完系列關卡', await until('setend')); await sleep(800); };
  await playNA();
  ok('14 題組中途：寫題組名稱＋「本關完成」，沒有「系列」', (await text('.set-end .intro-kicker')) === '綜合大亂鬥' && (await text('.se-title b')) === '本關完成' && !/系列/.test(await text('.set-end')), await text('.set-end'));
  await shot('14_題組中小結');
  await p.evaluate(() => { const Q = window.QUIZ, g = Q.groups[0]; localStorage.setItem('chill-free-played', JSON.stringify(g.rounds.filter((k) => k !== 'demo' && k !== 'NA'))); });
  await playNA();
  ok('14 題組最後一關：題組名稱＋「題組完成」', (await text('.set-end .intro-kicker')) === '綜合大亂鬥' && (await text('.se-title b')) === '題組完成', await text('.set-end'));
  await shot('14_題組完成');
  await press('ArrowRight', 2500);
  ok('14 最後的結算卡寫「綜合大亂鬥｜題組完成」', (await text('.ea-nx .nx-k')).replace(/\s/g, '') === '綜合大亂鬥｜題組完成', await text('.ea-nx .nx-k'));
  // 13 最終排名
  await press('ArrowRight', 2000);
  ok('13 最終排名沒有「按下一步揭曉下一名」', (await scr()) === 'ranking' && (await text('#rank-hint')) === '' && !/揭曉下一名|從最後一名開始/.test(await text('#screen')), await text('#screen'));
  await shot('13_最終排名');

  ok('沒有程式錯誤', !errors.length, errors.slice(0, 5));
  console.log(`\n${results.filter(Boolean).length}/${results.length} 通過；截圖在 ${SHOT}`);
  await browser.close();
  process.exit(results.every(Boolean) ? 0 : 1);
})().catch((e) => { console.error('CRASH', e); process.exit(1); });
