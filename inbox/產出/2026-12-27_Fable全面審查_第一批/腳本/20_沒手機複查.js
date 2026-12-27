// 任務一：沒手機（鍵盤）可以驗的項目：Q-3／M-1（系列關卡單獨選關名單、隨機開始、第 1 題素材）、S-7（倒數起點）、S-8（沒加分換題）、S-12、S-13。
// 用法：NODE_PATH=/opt/node-tools/node_modules PORT=8765 node 20_沒手機複查.js
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = `http://localhost:${process.env.PORT || 8765}/`;
const TMP = '/tmp/claude-0/s/534220451700/scratchpad/shots_T', KEEP = path.join(__dirname, '..', '截圖');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = []; const log = (...a) => { console.log(...a); out.push(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ')); };
(async () => {
  const b = await chromium.launch({ executablePath: fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined, args: ['--autoplay-policy=no-user-gesture-required'] });
  const c = await b.newContext({ viewport: { width: 1920, height: 1080 }, serviceWorkers: 'block' });
  await c.addInitScript(() => { window.__played = []; const play = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { window.__played.push({ src: decodeURIComponent((this.currentSrc || this.src || '').split('/').slice(-2).join('/')), t: Math.round(performance.now()) }); window.__last = this; return play.call(this); }; });
  const p = await c.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const scr = () => p.evaluate(() => document.getElementById('stage').dataset.screen);
  const txt = () => p.evaluate(() => document.getElementById('stage').innerText.replace(/\s+/g, ' '));
  const key = async (k, ms = 500) => { await p.keyboard.press(k); await sleep(ms); };
  const start = async () => { await p.goto(BASE + 'index.html'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForSelector('[data-act="start"]'); await sleep(3500); await p.click('[data-act="start"]'); await sleep(800); await p.click('[data-count="4"]'); await sleep(500); await key('Enter', 1000); };
  await start();
  // Q-3：系列關卡分類的名單
  await p.click('[data-cat="系列關卡"]'); await sleep(900);
  const list = await p.evaluate(() => [...document.querySelectorAll('.lv-card')].map((x) => ({ ds: Object.assign({}, x.dataset), 不能按: !!x.disabled, 字: x.innerText.replace(/\s+/g, ' ') })));
  log('Q-3 「系列關卡」選擇關卡頁列出', list.length, '關：'); list.forEach((x) => log('   ', x.ds, x.字));
  await p.screenshot({ path: path.join(TMP, '沒手機_系列關卡名單.png') }); await p.screenshot({ path: path.join(KEEP, 'T20_單獨選關_系列關卡名單_看不出是哪部作品.jpg'), type: 'jpeg', quality: 70 });
  const keys = list.map((x) => x.ds.single || x.ds.play || x.ds.key || x.ds.round || Object.values(x.ds)[0]);
  log('名單的關卡代號：', keys);
  // 每一關：進去看題數、第 1 題有沒有素材播放／圖
  const res = [];
  for (let i = 0; i < list.length; i++) {
    await start(); await p.click('[data-cat="系列關卡"]'); await sleep(800);
    await p.evaluate((n) => document.querySelectorAll('.lv-card')[n].click(), i); await sleep(600);
    if ((await scr()) === 'pick') await key('Enter', 800);
    for (let g = 0; g < 40 && !['intro', 'q'].includes(await scr()); g++) await sleep(300);
    const G0 = await p.evaluate(() => JSON.parse(localStorage.getItem('chillquiz.game')));
    const rk = G0.set && G0.set.round && (G0.set.round.key || G0.set.round), n = G0.set ? G0.set.ids.length : 0;
    await p.evaluate(() => { window.__played.length = 0; });
    for (let g = 0; g < 6 && (await scr()) !== 'q'; g++) await key('ArrowRight', 800);
    const q1 = await txt(); await sleep(400);
    await key('ArrowRight', 2500);   // 第 1 題：按一下（播放素材或下一步）
    const st = await p.evaluate(() => ({ played: window.__played.slice(), playing: window.__last ? { paused: window.__last.paused, t: +window.__last.currentTime.toFixed(1), src: decodeURIComponent((window.__last.currentSrc || '').split('/').pop()) } : null, img: [...document.querySelectorAll('#qbody img')].filter((e) => e.getBoundingClientRect().width > 50).map((e) => e.complete && e.naturalWidth > 0) }));
    res.push({ rk, n, 第1題: q1.slice(0, 90), 播了: st.played.map((x) => x.src), 正在播: st.playing, 圖: st.img });
    log(`   ${rk}：${n} 題｜第 1 題「${q1.slice(q1.indexOf('Q01'), q1.indexOf('Q01') + 60)}」｜按一下後播了 ${JSON.stringify(st.played.map((x) => x.src))}，目前 ${JSON.stringify(st.playing)}｜圖 ${JSON.stringify(st.img)}`);
    await p.screenshot({ path: path.join(TMP, `沒手機_系列_${rk}_第1題.png`) });
  }
  // 隨機開始 20 次：抽到哪些關
  const drawn = {};
  for (let i = 0; i < 20; i++) { await start(); await p.click('[data-random="系列關卡"]'); for (let g = 0; g < 40 && !['intro', 'q'].includes(await scr()); g++) await sleep(250); const G0 = await p.evaluate(() => JSON.parse(localStorage.getItem('chillquiz.game'))); const rk = G0.set && G0.set.round && (G0.set.round.key || G0.set.round); drawn[rk] = (drawn[rk] || 0) + 1; }
  log('Q-3 「系列關卡」隨機開始 20 次抽到：', drawn);

  // S-7：沒手機，聽歌題倒數從什麼時候開始（音樂關第 1 題）
  await start(); await p.click('[data-cat="音樂題"]'); await sleep(800);
  await p.evaluate(() => document.querySelectorAll('.lv-card')[0].click()); await sleep(600);
  for (let g = 0; g < 40 && !['intro', 'q'].includes(await scr()); g++) await sleep(300);
  for (let g = 0; g < 6 && (await scr()) !== 'q'; g++) await key('ArrowRight', 800);
  await p.evaluate(() => { window.__played.length = 0; });
  await p.keyboard.press('ArrowRight');
  const samples = [];
  for (let i = 0; i < 44; i++) { await sleep(500); samples.push(await p.evaluate(() => { const a = window.__last, t = document.querySelector('#timer, .timer, [class*="timer"]'); return { 秒: 0, 歌: a ? (a.paused ? '停' : '播') + a.currentTime.toFixed(1) : '無', 倒數: t ? t.innerText.replace(/\s+/g, '') : '（沒有倒數元件）', 倒數看得到: t ? t.getBoundingClientRect().width > 4 && !t.hidden : false }; })); samples[i].秒 = (i + 1) * 0.5; }
  const stopAt = samples.find((x, i) => i > 0 && x.歌.startsWith('停') && samples[i - 1].歌.startsWith('播'));
  log('\nS-7 沒手機聽歌題（音樂題第一個關卡第 1 題）按 → 播放後每 0.5 秒：');
  log('   ' + samples.filter((_, i) => i % 2 === 1 || i < 2).map((x) => `${x.秒}秒 歌${x.歌} 倒數${x.倒數}`).join('｜'));
  log('   歌停下的時間：', stopAt ? stopAt.秒 + ' 秒，當時倒數顯示 ' + stopAt.倒數 : '22 秒內沒有停');
  await p.screenshot({ path: path.join(TMP, '沒手機_S7_聽歌題倒數.png') });

  // S-8：公布後沒加分就按下一題
  for (let g = 0; g < 6 && !(await p.evaluate(() => document.getElementById('stage').classList.contains('is-revealed'))); g++) await key('ArrowRight', 700);
  const qn0 = await p.evaluate(() => JSON.parse(localStorage.getItem('chillquiz.game')).qi);
  await key('ArrowRight', 900);
  const after = await p.evaluate(() => ({ qi: JSON.parse(localStorage.getItem('chillquiz.game')).qi, overlay: [...document.querySelectorAll('.overlay, .confirm, dialog, [role="dialog"]')].filter((e) => !e.hidden && e.getBoundingClientRect().width > 4).map((e) => e.innerText.slice(0, 60)), flash: (() => { const e = document.getElementById('flash'); return e && !e.hidden ? e.textContent : ''; })() }));
  log('\nS-8 沒手機：公布後沒加分按 →：第', qn0 + 1, '題 → 第', after.qi + 1, '題；跳出的提醒：', after.overlay.length ? after.overlay : '沒有', '；提示列：「' + after.flash + '」');

  // S-12：重新整理後的開始頁按鈕
  await p.reload(); await p.waitForSelector('[data-act="start"]'); await sleep(3500);
  const btns = await p.evaluate(() => [...document.querySelectorAll('[data-act]')].filter((x) => x.offsetParent).map((x) => x.innerText.replace(/\s+/g, ' ')));
  log('\nS-12 重新整理後開始頁的按鈕：', btns);
  await p.screenshot({ path: path.join(TMP, '沒手機_S12_開始頁.png') }); await p.screenshot({ path: path.join(KEEP, 'T21_開始頁_繼續比賽與繼續上次的比賽兩顆.jpg'), type: 'jpeg', quality: 70 });
  log('程式錯誤：', errs);
  fs.writeFileSync(path.join(__dirname, '..', '資料', '沒手機複查_實測紀錄.txt'), out.join('\n'));
  await b.close();
})().catch((e) => { console.error(e); fs.writeFileSync(path.join(__dirname, '..', '資料', '沒手機複查_實測紀錄.txt'), out.join('\n')); process.exit(2); });
