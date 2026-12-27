// 任務一：舞台師 S 項自己動手再確認一次（不是只看既有測試的 PASS）。
// 用法：NODE_PATH=/opt/node-tools/node_modules PORT=<自己的連線程式埠> node 20_舞台師複查.js [六組] [歌詞]
const T = require('./20_共用');
const fs = require('fs'), path = require('path');
const { sleep, until } = T;
const out = []; const log = (...a) => { console.log(...a); out.push(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ')); };

// S-5、S-10、S-11、Q-7：6 組
async function six() {
  const s = await T.session('六組', 6);
  await s.host.click('[data-cmd="next"]'); await until(async () => (await s.scr()) === 'teams');
  for (let i = 0; i < 6; i++) s.phones.push(await s.addPhone(i));
  await until(async () => (await s.proj.$$('.team-input')).length === 6, 12000); await sleep(1200);
  for (let i = 0; i < 6; i++) await s.proj.fill(`#team-${i}`, T.NAMES[i]);
  await s.proj.evaluate(() => document.activeElement && document.activeElement.blur()); await sleep(900);
  // S-10：主持人手機分組頁 6 組時「進入遊戲」
  const btn = await s.host.evaluate(() => { const b = [...document.querySelectorAll('#host .hb')].find((x) => /進入遊戲/.test(x.innerText)); if (!b) return null; const r = b.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), 畫面高: innerHeight, 整顆看得到: r.bottom <= innerHeight && r.top >= 0, 頁面要捲動: document.documentElement.scrollHeight > innerHeight + 2 }; });
  log('S-10 主持人手機分組頁（6 組、390×844）「進入遊戲」按鈕：', btn); await s.shot('複查_S10_主持人分組頁6組', s.host);
  await s.keep('T17_主持人手機_6組分組頁_進入遊戲', s.host);
  await s.key('Enter'); await until(async () => (await s.scr()) === 'pick'); await sleep(500);
  await s.proj.click('[data-group="0"]'); await until(async () => (await s.scr()) === 'intro', 20000);
  // 各組手機左上角組名
  const names = await Promise.all(s.phones.map((p) => p.evaluate(() => { const e = document.getElementById('team'); return { 字: e.textContent, 被截: e.scrollWidth > e.clientWidth + 1 }; })));
  log('S-10 各組手機左上角組名（5 個字）：', names);
  await s.round('anime1');   // 第 1 題是選擇題，說明裡有「也接受」
  const w = await s.proj.evaluate(() => { const R = (e) => e.getBoundingClientRect(); const q = document.querySelector('#qbody .q-text'), os = [...document.querySelectorAll('#qbody .opt')]; return { 題目框寬: Math.round(R(q).width), 題目最大寬設定: getComputedStyle(q).maxWidth, 選項區寬: os.length ? Math.round(Math.max(...os.map((o) => R(o).right)) - Math.min(...os.map((o) => R(o).left))) : null }; });
  await s.countdown(); await s.phones[0].waitForSelector('.s4 [data-k]:not([disabled])', { timeout: 7000 });
  const k = await s.ansIdx();
  await Promise.all(s.phones.map((p) => p.locator(`[data-k="${k}"]`).dispatchEvent('pointerdown')));
  await until(s.revealed, 12000); await sleep(900);
  const lab = await s.proj.evaluate(() => { const R = (e) => e.getBoundingClientRect(); const tags = [...document.querySelectorAll('#qbody .opt *, #qbody [class*="pick"] *, #stage [class*="who"] *')].filter((e) => !e.children.length && /鏡頭前的你|一眼認牌隊|元氣彈小隊|北極熊小隊|分數收割機|亂猜也會中|鏡頭前…|一眼認…/.test(e.textContent) && R(e).width > 4 && R(e).top < 900); return tags.map((e) => ({ 字: e.textContent, 被截: e.scrollWidth > e.clientWidth + 1, 字級: parseFloat(getComputedStyle(e).fontSize), 出畫面: R(e).right > 1920 || R(e).left < 0 })); });
  log('S-5 6 組都選同一個選項，公布畫面的組名標籤：', lab);
  log('S-11 選擇題題目寬度：', w);
  const note = await s.proj.evaluate(() => { const n = document.querySelector('#qbody .q-note'); return n ? { 字: n.textContent, 看得到: getComputedStyle(n).visibility !== 'hidden' && getComputedStyle(n).opacity !== '0' } : null; });
  log('Q-7 一般關卡選擇題公布後的說明：', note);
  await s.shot('複查_S5_六組同選項公布'); await s.keep('T18_選擇題公布_6組同選項組名完整_說明有也接受');
  // 長題目的選擇題：找這一關下一個選擇題，量題目換行位置
  log('程式錯誤：', T.errors.slice()); T.errors.length = 0;
  await s.close();
}

// S-1：歌詞填空太早按倒數（4 組）。只在測試瀏覽器把音樂關的歌詞填空題排到最前面
async function lyrics() {
  const Qs = T.lib.questions, d0 = T.lib.data;
  const key = T.lib.most('歌詞填空'), r0 = d0.rounds.find((x) => x.key === key);
  const ids = r0.ids.filter((i) => Qs[i].play === '歌詞填空').concat(r0.ids.filter((i) => Qs[i].play !== '歌詞填空'));
  const gi = d0.groups.findIndex((g) => g.rounds.includes(key));
  const route = (ctx) => ctx.route('**/bank/rounds.json*', (r) => { const d = JSON.parse(fs.readFileSync(path.join(T.ROOT, 'bank/rounds.json'), 'utf8')); d.rounds.find((y) => y.key === key).ids = ids; r.fulfill({ contentType: 'application/json', body: JSON.stringify(d) }); });
  const s = await T.session('歌詞', 4, { route });
  await s.toGroup(gi); await s.round(key);
  log(`\nS-1 歌詞填空：關卡 ${key}，歌詞填空題 ${ids.filter((i) => Qs[i].play === '歌詞填空').join('、')}`);
  const state = () => s.proj.evaluate(() => { const b = document.getElementById('qbody'), a = b._audio; const ly = b.querySelector('.j-lyrics'), bl = b.querySelector('.j-blank'); const vis = (e) => !!e && e.getBoundingClientRect().height > 4 && getComputedStyle(e).visibility !== 'hidden' && +getComputedStyle(e).opacity > 0.5; return { 歌在播: !!a && !a.paused, 播到: a ? +a.currentTime.toFixed(1) : null, 歌詞那一行看得到: vis(ly), 空格看得到: vis(bl), 空格數: bl ? bl.querySelectorAll('*').length : 0 }; });
  const delays = [0, 300, 700, 2000];
  for (let n = 0; n < delays.length; n++) {
    await until(async () => (await s.scr()) === 'q' && (await s.qi()) === n, 6000); await sleep(600);
    const qid = (await s.G()).set.ids[n];
    const hostBefore = (await s.hostTxt()).slice(0, 200);
    await s.host.click('#host .hb[data-cmd="next"]');   // ▶ 播放音樂
    await sleep(delays[n]);
    const before = await state();
    const hint = await s.host.evaluate(() => { const b = document.querySelector('[data-cmd="buzzStart"]'); return b ? b.innerText.replace(/\s+/g, ' ') : '（沒有開始倒數鈕）'; });
    if (n % 2) { await s.host.keyboard.press('PageDown'); } else await s.host.click('[data-cmd="buzzStart"]').catch(() => {});
    await sleep(600);
    const cd = await state(), ph = (await s.pstate(0)).phase;
    if (n === 2) { await s.shot('複查_S1_播放0.7秒就按倒數_投影'); await s.keep('T19_歌詞填空_播放0.7秒就按倒數_空格有出現'); }
    await sleep(3000);
    const open = await state(), ph2 = (await s.pstate(0)).phase;
    log(`第 ${n + 1} 題 ${qid}：播放後 ${delays[n] / 1000} 秒按${n % 2 ? '翻頁器' : '「開始倒數」'}（按鈕寫「${hint}」）→ 按之前 ${JSON.stringify(before)}；倒數中（手機 ${ph}）${JSON.stringify(cd)}；開放搶答時（手機 ${ph2}）${JSON.stringify(open)}`);
    await s.phones[0].locator('#big').dispatchEvent('pointerdown'); await s.host.waitForSelector('[data-cmd="buzzJudge"]', { timeout: 8000 }); await s.host.click('[data-cmd="buzzJudge"][data-arg="ok"]');
    await until(s.revealed, 8000); await sleep(600); await s.key('ArrowRight', 900);
  }
  log('程式錯誤：', T.errors.slice()); T.errors.length = 0;
  await s.close();
}

(async () => {
  const want = process.argv.slice(2);
  const all = { 六組: six, 歌詞: lyrics };
  for (const k of (want.length ? want : Object.keys(all))) { try { await all[k](); } catch (e) { log('中斷：' + e.message); console.error(e); } }
  fs.appendFileSync(path.join(__dirname, '..', '資料', '舞台師複查_實測紀錄.txt'), out.join('\n') + '\n');
  await T.close();
})();
