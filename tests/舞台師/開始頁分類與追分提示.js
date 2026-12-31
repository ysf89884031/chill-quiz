// 開始頁 5 分類色卡、追分關（不用手機搶答）的投影／主持人／組手機提示、手機主持人頁「正確答案」框每個步驟都在（2026-12-24）
// 前置：連線程式 python3 -I server/chill_server.py --no-browser --ip 192.168.1.50 &（只開這一支測試用）
// 用法：NODE_PATH=/opt/node-tools/node_modules PORT=8800 node tests/舞台師/開始頁分類與追分提示.js
//       BASE 換網址；SHOT 換截圖資料夾（會先清掉裡面的 png）
const CHASE_ON = () => { if (!localStorage.getItem('chillquiz.settings')) localStorage.setItem('chillquiz.settings', JSON.stringify({ global: { chase: { on: true } } })); };   // 追分 ⚙ 預設關（老大 12-27），測試先打開
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), os = require('os');
const lib = require('./選關');
const BASE = process.env.BASE || `http://localhost:${process.env.PORT || 8800}/`;
const SHOT = process.env.SHOT || path.join(os.tmpdir(), 'chill-start-cats-shots');
fs.mkdirSync(SHOT, { recursive: true });
for (const f of fs.readdirSync(SHOT)) if (f.endsWith('.png') && !f.startsWith('改前')) fs.unlinkSync(path.join(SHOT, f));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [], errors = [];
const ok = (name, cond, extra) => { results.push(!!cond); console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? '  ' + JSON.stringify(extra) : '')); };
const watch = (p, tag) => {
  p.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource.*404|ERR_ABORTED/.test(m.text() + m.location().url)) errors.push(`[${tag}] ${m.text()}`); });
  p.on('pageerror', (e) => errors.push(`[${tag}] pageerror ${e.message}`));
};
async function until(fn, ms = 8000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await sleep(80); } return false; }
const CATS = ['知識題', '動漫題', '影視題', '音樂題', '系列關卡'];

// 375×667 裁切量測：念題框被裁掉幾 px、整頁要往下捲幾 px（公布前的念題／倒數／追分頁都要 0）
const measureSmall = (p) => p.evaluate(() => {
  const h = document.getElementById('host'), q = h.querySelector('.qbox'), t = q && q.firstElementChild, s = h.querySelector('.small');
  const cs = q && getComputedStyle(q);
  return {
    裁切: t ? Math.max(0, t.scrollHeight - Math.floor(q.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom))) : 0,
    要捲: Math.max(0, h.scrollHeight - h.clientHeight),
    工具列切掉: s ? Math.max(0, Math.ceil(s.getBoundingClientRect().bottom - innerHeight)) : 0,
    答案框: !!(h.querySelector('.box.gold b') && h.querySelector('.box.gold b').getBoundingClientRect().height > 0),
  };
});

// 追分關：第 1 個題組；一般選擇題關：同題組裡的選擇題關（照 rounds.json 現在的內容挑）
const chase = lib.chaseAt(0);
// 2026-12-26 起各題組的追分關都是純選擇題：要測「追分關問答題不用手機搶答」，測試瀏覽器裡把追分關換成同題組裡問答、選擇混合關卡的題目（不改 bank/）
const mixKey = lib.data.groups[0].rounds.find((k) => { const r = lib.round(k); if (!r || r.series || k === chase.key) return false; const t = r.ids.map((id) => lib.questions[id] && lib.questions[id].status !== 'off' && lib.questions[id].type); return t.every(Boolean) && t.includes('open') && t.includes('choice'); });
if (!mixKey) throw new Error('第 1 個題組裡沒有問答、選擇混合的關卡');
const choiceKeys = lib.data.groups[0].rounds.filter((k) => k !== 'demo' && k !== chase.key)
  .filter((k) => { const r = lib.round(k); return !r.series && r.ids.every((id) => lib.questions[id] && lib.questions[id].type === 'choice'); });

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
  const mk = async (w, h, tag) => { const c = await browser.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block' }); await c.addInitScript(CHASE_ON);
    await c.route('**/bank/rounds.json*', (r) => { const d = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'bank/rounds.json'), 'utf8')); d.rounds.find((x) => x.key === chase.key).ids = d.rounds.find((x) => x.key === mixKey).ids; r.fulfill({ contentType: 'application/json', body: JSON.stringify(d) }); });
    const p = await c.newPage(); watch(p, tag); return p; };
  const proj = await mk(1920, 1080, '投影');
  const shot = (p, n) => p.screenshot({ path: path.join(SHOT, n + '.png') });
  const scr = () => proj.evaluate(() => document.getElementById('stage').dataset.screen);
  const is = (s, ms) => until(async () => (await scr()) === s, ms);
  const txt = (p, s) => p.evaluate((s) => [...document.querySelectorAll(s)].map((e) => e.innerText).join(' ').replace(/\s+/g, ' ').trim(), s);
  const revealed = () => proj.evaluate(() => document.getElementById('stage').classList.contains('is-revealed'));
  const G = () => proj.evaluate(() => JSON.parse(localStorage.getItem('chillquiz.game')));
  // 代替主持人送指令（和手機主持人頁走同一個管道）
  const cmd = (c) => proj.evaluate((c) => { const bc = new BroadcastChannel('chillquiz'); bc.postMessage({ from: 'presenter', cmd: c, _id: 't' + Math.random() }); bc.close(); }, c);

  /* ---------- 1. 開始頁分類色卡 ---------- */
  await proj.goto(BASE + 'index.html'); await proj.waitForSelector('[data-titlecat]'); await lib.opened(proj);
  await sleep(1200);
  const cards = await proj.$$eval('[data-titlecat]', (e) => e.map((x) => x.innerText.replace(/\s+/g, ' ').trim()));
  ok('開始頁色卡＝5 分類（依序）', cards.map((c) => c.split(' ')[0]).join() === CATS.join(), cards);
  ok('每張卡有關卡數（大於 0）', cards.every((c) => /剩 \d+／[1-9]\d* 關$/.test(c)));
  await shot(proj, '改後_開始頁');
  await proj.click('[data-titlecat="動漫題"]');
  ok('沒有進行中的比賽：點卡片先到分組頁', await is('teams'));

  const host = await mk(390, 844, '主持人');
  await host.goto(BASE + 'presenter.html'); await sleep(800);
  const phones = [];
  for (let i = 0; i < 3; i++) { const p = await mk(390, 844, '組' + (i + 1)); await p.goto(BASE + 'team.html'); await p.waitForSelector(`[data-t="${i}"]`); await p.click(`[data-t="${i}"]`); phones.push(p); await sleep(500); }
  const tiny = await mk(375, 667, '小主持人');
  await tiny.goto(BASE + 'presenter.html');
  const small = { n: 0, chase: 0, bad: [] };
  const fit = async (where) => { await sleep(150); const m = await measureSmall(tiny); small.n++; if (m.裁切 || m.要捲 || m.工具列切掉 || !m.答案框) small.bad.push([...where, m]); return m; };
  ok('3 支組手機連上並對時', await until(async () => (await Promise.all(phones.map((p) => p.evaluate(() => window.__team.offset !== null)))).every(Boolean)));
  await proj.click('[data-act="teamsdone"]');
  ok('分組後按「進入遊戲」→ 直接到動漫題的選關卡頁', await is('pick') && /動漫題/.test(await txt(proj, '#screen h1, #screen h2')), await txt(proj, '#screen h1, #screen h2'));
  const catCount = +cards[1].match(/(\d+) 關/)[1];
  ok('選關卡頁的關卡數和色卡一致', (await proj.$$('.lv-card')).length === catCount, [(await proj.$$('.lv-card')).length, catCount]);
  await shot(proj, '色卡_動漫題選關卡頁');
  await proj.reload(); await proj.waitForSelector('[data-titlecat]'); await lib.opened(proj);
  await proj.click('[data-titlecat="音樂題"]');
  ok('有進行中的比賽：點卡片直接到音樂題選關卡頁（不重新分組）', await is('pick') && /音樂題/.test(await txt(proj, '#screen h1, #screen h2')) && (await G()).teams.length === 3);
  await proj.keyboard.press('Escape'); await sleep(600);

  /* ---------- 準備追分：進題組第 1 關 → 回選單 → 設分數 → 重新整理續玩 ---------- */
  await proj.click('[data-group="0"]');
  ok('進題組第 1 關片頭', await is('intro', 20000));
  await proj.keyboard.press('q'); await sleep(600);
  await proj.evaluate(() => { const g = JSON.parse(localStorage.getItem('chillquiz.game')); g.teams.forEach((t, i) => { t.score = [30, 12, 10][i]; }); localStorage.setItem('chillquiz.game', JSON.stringify(g)); });
  await proj.reload(); await proj.waitForSelector('[data-act="resume"]'); await lib.opened(proj); await proj.click('[data-act="resume"]');
  ok('續玩回到關卡選單', await is('menu'));
  // 投影重新整理後時鐘歸零，組手機也重開一次重新對時
  for (const p of phones) { await p.reload(); await until(() => p.evaluate(() => window.__team.offset !== null)); }
  await sleep(1500);

  /* 主持人頁每次重畫都記下：是不是題目頁、有沒有「正確答案」框 */
  await host.evaluate(() => {
    window.__log = [];
    const h = document.getElementById('host');
    new MutationObserver(() => {
      const where = document.getElementById('where').textContent;
      if (!/^第 \d+ 題/.test(where)) return;
      const b = h.querySelector('.box.gold b');
      window.__log.push({ where, gold: !!(b && b.textContent.trim() && b.getBoundingClientRect().height > 0), text: h.innerText.replace(/\s+/g, ' ').slice(0, 90) });
    }).observe(h, { childList: true });
  });
  const goldNow = () => host.evaluate(() => { const b = document.querySelector('#host .box.gold b'); if (!b) return false; const r = b.getBoundingClientRect(), h = document.getElementById('host').getBoundingClientRect(); return !!b.textContent.trim() && r.height > 0 && r.top >= h.top && r.bottom <= h.bottom; });
  const phoneTxt = () => Promise.all(phones.map((p) => txt(p, '#body')));

  /* ---------- 2. 追分關 ---------- */
  await host.click(`[data-play="round:${chase.key}"]`);
  ok('進追分關片頭', await is('intro', 20000));
  // 追分分數 30、12、10：隊A 旁觀。選擇題、是非題照一般手機作答（老大 2026-12-26），問答題不用手機
  ok('追分公布前：組手機照常「等主持人開始」（不先透露誰旁觀）', await until(async () => (await phoneTxt()).every((t) => /等主持人開始/.test(t))), await phoneTxt());
  await host.click('.hb.tall[data-cmd="next"]'); await sleep(900);   // 公布追分
  ok('公布後：隊A 手機「本關旁觀」', await until(async () => /本關旁觀/.test((await phoneTxt())[0])), await phoneTxt());
  await host.click('.hb.tall[data-cmd="next"]');                     // 開始第 1 題
  for (let i = 0; i < 6 && (await scr()) !== 'q'; i++) { await sleep(700); if ((await scr()) !== 'q') await host.keyboard.press('PageDown'); }
  ok('追分開始第 1 題', await is('q'));
  const isAll = async () => { const g = await G(); return ['choice', 'truefalse'].includes(lib.questions[g.set.ids[g.qi]].type); };

  let asked = 0, missing = [], noNote = [], phoneBad = [], marked = -1, opens = 0, choices = 0, choiceBad = [], tried = false, seenQ = -1;
  for (let i = 0; i < 90 && !['chaseend', 'result'].includes(await scr()); i++) {
    if ((await scr()) === 'q') {
      const qi = (await G()).qi, all = await isAll();
      await sleep(250);
      const rev = await revealed();
      if (!rev && seenQ !== qi) {
        seenQ = qi; all ? choices++ : opens++;
        if (!all && !tried) {   // 第一個問答題：提示與指令
          tried = true;
          ok('投影提示「追分關不用手機搶答」', await until(async () => /追分關不用手機搶答/.test(await txt(proj, '#flash:not([hidden])')), 2000), await txt(proj, '#flash'));
          await shot(proj, '追分_投影提示'); await shot(phones[1], '追分_組手機'); await shot(host, '追分_主持人手機');
          await sleep(2300);
          await cmd('buzzStart');
          ok('追分關問答題送「開始搶答」：提示「追分關不用手機搶答」', await until(async () => (await txt(proj, '#flash:not([hidden])')) === '追分關不用手機搶答', 2000), await txt(proj, '#flash'));
          ok('追分關問答題主持人頁：有說明、沒有「開始倒數」鈕', /追分關不用手機搶答/.test(await txt(host, '#host')) && !(await host.$('[data-cmd="buzzStart"]')));
        }
      }
      if (!rev) { small.chase++; await fit([chase.key, qi + 1, '追分']); if (qi === 1) await shot(tiny, '小手機_NA第2題'); }
      if (!(await goldNow())) missing.push([qi, rev, await txt(host, '#host')]);
      const pt = await phoneTxt();
      if (!/本關旁觀/.test(pt[0]) || (!all && !pt.slice(1).every((t) => /本關不用 ?手機作答/.test(t))) || (all && pt.slice(1).some((t) => /本關不用 ?手機作答/.test(t)))) phoneBad.push([qi, all, pt]);
      if (!rev && all) {
        for (let j = 0; j < 8 && !(await host.$('[data-cmd="buzzStart"]')) && !(await lib.answering(host)) && !(await revealed()); j++) { await host.keyboard.press('PageDown'); await sleep(600); }
        if (await host.$('[data-cmd="buzzStart"]') || await lib.answering(host)) await lib.startAns(host); else choiceBad.push(qi);
        if (!(await until(revealed, 14000))) choiceBad.push(qi);
        continue;
      }
      if (!rev) { if (!/追分關不用手機搶答/.test(await txt(host, '#host'))) noNote.push(qi); await host.keyboard.press('Shift+T'); await sleep(150); }
      else if (marked !== qi) { marked = qi; asked++; await host.click('.tcard:nth-child(2) .tc-main'); await sleep(300); ok(`追分第 ${qi + 1} 題公布後：手機主持人可按組別卡記題數`, /題/.test(await txt(host, '.tcard:nth-child(2)'))); }
    }
    await host.keyboard.press('PageDown'); await sleep(650);
  }
  ok('追分走到結算', (await scr()) === 'chaseend', await scr());
  ok('追分每題：主持人「正確答案」框都在', asked > 1 && !missing.length, { 題數: asked, 缺: missing.slice(0, 4) });
  ok('追分問答題作答中：主持人頁都有「追分關不用手機搶答」', opens > 0 && !noNote.length, { opens, noNote });
  ok('追分選擇題：主持人可開始倒數、時間到自動公布', choices > 0 && !choiceBad.length, { choices, choiceBad });
  ok('追分每題組手機：隊A 旁觀；問答題「本關不用手機作答」、選擇題照常作答', !phoneBad.length, phoneBad.slice(0, 3));
  await shot(proj, '追分_結算');
  const before = (await G()).teams.map((t) => t.score);
  await host.click('.hb.tall[data-cmd="next"]'); await sleep(1500);
  const after = (await G()).teams.map((t) => t.score);
  ok('確認加分 → 本關結算、分數寫入', (await scr()) === 'result' && after[1] > before[1], { before, after });
  ok('追分結算完：組手機回到「等主持人開始」', await until(async () => (await phoneTxt()).every((t) => /等主持人開始/.test(t))), await phoneTxt());

  /* ---------- 3. 一般選擇題關：搶答照常、每個步驟都有答案框 ---------- */
  await proj.keyboard.press('q'); await sleep(900);
  if ((await scr()) !== 'menu') { await proj.keyboard.press('q'); await sleep(900); }
  await host.evaluate(() => { window.__log = []; });
  let total = 0, picksOk = 0; const miss = [], seen = { 念題: 0, 作答中: 0, 公布: 0 };
  const rounds = choiceKeys;   // 第 1 題組全部的選擇題關
  for (const key of rounds) {
    if ((await scr()) !== 'menu') { await proj.keyboard.press('q'); await sleep(900); }
    await host.click(`[data-play="round:${key}"]`);
    await is('intro', 20000);
    for (let i = 0; i < 6 && (await scr()) !== 'q'; i++) { await host.keyboard.press('PageDown'); await sleep(700); }
    const n = (await G()).set.ids.length;
    for (let qi = 0; qi < n; qi++) {
      const check = async (stage) => { seen[stage]++; if (!(await goldNow())) miss.push([key, qi + 1, stage, await txt(host, '#host')]); };
      await until(async () => new RegExp(`^第 ${qi + 1} 題`).test(await txt(host, '#where')));
      await sleep(250);
      await check('念題'); await fit([key, qi + 1, '念題']);
      for (let i = 0; i < 3 && !(await host.$('[data-cmd="buzzStart"]')) && !(await lib.answering(host)); i++) { await host.keyboard.press('PageDown'); await sleep(500); await check('念題'); await fit([key, qi + 1, '念題（選項）']); }
      const sc0 = (await G()).teams.map((t) => t.score);
      await lib.startAns(host);
      await until(async () => /作答中/.test(await txt(host, '#host')), 2000);   // 選擇題沒有 3、2、1
      await check('作答中'); await fit([key, qi + 1, '作答中']);
      if (key === 'filmChoice1' && qi === 9) await shot(tiny, '小手機_filmChoice1第10題作答中');
      // 組手機的選項一可以按就檢查（以前就是這一刻主持人頁還停在倒數頁、沒有答案框）
      await phones[0].waitForSelector('.s4 [data-k]:not([disabled])', { timeout: 6000 });
      await check('作答中');
      const ans = (await txt(host, '.box.gold b'))[0], k = 'ABCDEF'.indexOf(ans);
      await phones[0].locator(`[data-k="${k}"]`).dispatchEvent('pointerdown');
      await phones[1].locator(`[data-k="${(k + 1) % 4}"]`).dispatchEvent('pointerdown');
      await until(async () => /已選 2／3/.test(await txt(host, '#host')), 3000);
      await check('作答中');
      if (key === rounds[0] && qi === 0) await shot(host, '選擇題_主持人作答中');
      await until(revealed, 11000); await sleep(400);
      await check('公布');
      const sc1 = (await G()).teams.map((t) => t.score);
      if (k >= 0 && sc1[0] > sc0[0] && sc1[1] === sc0[1] && sc1[2] === sc0[2]) picksOk++;
      total++;
      if (qi < n - 1) { await sleep(500); await host.click('.hb.tall[data-guard]'); }
    }
    await host.click('.hb.tall[data-guard]'); await sleep(900);
  }
  const log = await host.evaluate(() => window.__log);
  ok(`一般選擇題 ${total} 題：手機搶答照常（開始作答 → 手機作答 → 自動公布、只有答對的加分）`, total >= 10 && picksOk === total, { total, picksOk });
  ok('每個步驟（念題／作答中／公布）主持人答案框都在', !miss.length, { 檢查: seen, 缺: miss.length, 例: miss.slice(0, 3) });
  const bad = log.filter((x) => !x.gold);
  ok('主持人頁每一次重畫都有答案框', log.length > total * 3 && !bad.length, { 重畫次數: log.length, 缺: bad.length, 例: bad.slice(0, 3) });

  // 量測次數門檻：2026-12-26 起第 1 個題組只剩 1 個純選擇題關，量測從 100 多次降到約 40 次，門檻改 30
  ok(`375×667：念題／倒數／追分頁裁切、要捲、工具列被切都是 0 px（追分 ${small.chase} 題）`, small.chase >= 8 && small.n >= 30 && !small.bad.length, { 量測次數: small.n, 有問題: small.bad.length, 例: small.bad.slice(0, 5) });

  /* ---------- 4. 沒有手機連線：原本文字、原本流程 ---------- */
  for (const p of phones) await p.context().close();
  await sleep(8500);
  if ((await scr()) !== 'menu') { await proj.keyboard.press('q'); await sleep(900); }
  await proj.$eval(`[data-play="round:${rounds[0]}"]`, (b) => { b.disabled = false; b.click(); });
  await is('intro', 20000);
  for (let i = 0; i < 6 && (await scr()) !== 'q'; i++) { await proj.keyboard.press('Enter'); await sleep(700); }
  await sleep(1500);
  await cmd('buzzStart');
  ok('沒有手機連線：送「開始搶答」仍是原本文字', await until(async () => (await txt(proj, '#flash:not([hidden])')) === '沒有手機連線，照原本方式操作', 2000), await txt(proj, '#flash'));
  ok('沒有手機連線：主持人頁是原本流程（答案框＋組別卡、沒有追分說明）', (await goldNow()) && (await host.$$('.tcard')).length === 3 && !/追分關/.test(await txt(host, '#host')));
  await browser.close();

  ok('console 沒有錯誤', !errors.length, errors.slice(0, 6));
  console.log(`結果：${results.filter(Boolean).length}／${results.length} 通過`);
  process.exit(results.every(Boolean) ? 0 : 1);
})().catch((e) => { console.error('CRASH', e); process.exit(1); });
