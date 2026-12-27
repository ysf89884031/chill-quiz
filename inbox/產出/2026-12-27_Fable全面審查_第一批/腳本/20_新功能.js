// 任務三：main 上「是非題、排順序」題型的投影與各組手機畫面（出得來、能作答、能公布）＋進題目前怎麼告訴玩家作答方式。
// 5 個舊題組沒有這兩種題，所以只在測試瀏覽器裡把第 1 個題組第 1 關的題號換成題庫裡的是非題、排順序（不改 bank/）。
// 用法：NODE_PATH=/opt/node-tools/node_modules PORT=<自己的連線程式埠> N=4 node 20_新功能.js
const T = require('./20_共用');
const fs = require('fs'), path = require('path');
const { sleep, until } = T;
const N = +process.env.N || 4;
const IDS = ['cold-177', 'cold-188', 'cold-185', 'cold-191', 'cold-173', 'cold-198'];   // 是非、排順序、是非、排順序、是非（長題目）、排順序
const route = (ctx) => ctx.route('**/bank/rounds.json*', (r) => { const d = JSON.parse(fs.readFileSync(path.join(T.ROOT, 'bank/rounds.json'), 'utf8')); const x = d.rounds.find((y) => y.key === 'coldChoice1'); x.ids = IDS.concat(x.ids.slice(0, 4)); r.fulfill({ contentType: 'application/json', body: JSON.stringify(d) }); });
const out = [];
const log = (...a) => { console.log(...a); out.push(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ')); };
const fitPhone = (p) => p.evaluate(() => { const bs = [...document.querySelectorAll('#body button, #body .od-row')]; const W = innerWidth, H = innerHeight; return { 按鈕數: bs.length, 超出畫面: bs.filter((b) => { const r = b.getBoundingClientRect(); return r.right > W + 1 || r.bottom > H + 1 || r.left < -1; }).length, 字被截: bs.filter((b) => [...b.querySelectorAll('span, b')].some((e) => e.scrollWidth > e.clientWidth + 2)).length, 要捲動: document.documentElement.scrollHeight > H + 2 }; });
const fitProj = (p) => p.evaluate(() => { const R = (e) => e.getBoundingClientRect(); const els = [...document.querySelectorAll('#qbody .q-text, #qbody .opt, #qbody .q-note, #qbody [class*="od-"], #qbody [class*="tf-"]')].filter((e) => R(e).width > 4); const sb = document.getElementById('scorebar'), prog = document.querySelector('.q-progress'); const bottom = prog ? R(prog).top : 1080; return { 元件數: els.length, 超出畫面: els.filter((e) => R(e).right > 1921 || R(e).left < -1).map((e) => e.className).slice(0, 5), 壓到下方進度條: els.filter((e) => R(e).bottom > bottom + 1).map((e) => e.className).slice(0, 5), 題目字級: (() => { const q = document.querySelector('#qbody .q-text'); return q ? parseFloat(getComputedStyle(q).fontSize) : null; })() }; });

(async () => {
  const s = await T.session('新功能', N, { route });
  await s.toGroup(0);
  // 進題目前怎麼告訴玩家作答方式：關卡片頭
  await s.shot('新功能_01片頭_選擇題關'); log('第 1 關片頭（投影）：', await s.projTxt()); log('第 1 關片頭（主持人手機）：', (await s.hostTxt()).slice(0, 160)); log('第 1 關片頭（各組手機）：', await s.phoneTxt(0));
  await s.keep('T06_main片頭_沒有作答方式說明');
  await s.intoQ();
  const scoreLog = [];
  for (let qi = 0; qi < IDS.length; qi++) {
    await until(async () => (await s.scr()) === 'q' && (await s.qi()) === qi, 6000);
    const type = await s.proj.evaluate(() => { const g = JSON.parse(localStorage.getItem('chillquiz.game')); return window.QUIZ.setQ(g.set, g.set.ids[g.qi]).type; });
    const a0 = await s.scores();
    log(`\n--- 第 ${qi + 1} 題 ${IDS[qi]}（${type === 'truefalse' ? '是非題' : type === 'order' ? '排順序' : type}）---`);
    log('題目一出來（投影）：', (await s.projTxt()).slice(0, 200));
    log('主持人手機：', (await s.hostTxt()).slice(0, 260));
    await s.shot(`新功能_Q${qi + 1}_a題目`);
    // 推進到可以開始作答
    for (let i = 0; i < 4 && !(await s.host.$('[data-cmd="buzzStart"]')); i++) { await s.host.keyboard.press('PageDown'); await sleep(800); }
    log('開始作答前（投影）：', (await s.projTxt()).slice(0, 260), '｜版面', await fitProj(s.proj));
    await s.shot(`新功能_Q${qi + 1}_b開始前`); await s.shot(`新功能_Q${qi + 1}_b開始前_主持`, s.host);
    const gold = await s.host.evaluate(() => document.querySelector('.box.gold b').innerText.replace(/\s+/g, ' '));
    log('主持人手機的正確答案：', gold);
    await s.host.click('[data-cmd="buzzStart"]'); await sleep(900);
    if (type === 'truefalse') {
      await s.phones[0].waitForSelector('.s4 [data-k]:not([disabled])', { timeout: 7000 });
      const btns = await s.phones[0].evaluate(() => [...document.querySelectorAll('.s4 [data-k]')].map((b) => b.innerText.replace(/\s+/g, ' ')));
      const right = /對|○|是|正確/.test(gold) && !/錯|✕/.test(gold) ? 0 : 1;
      log('各組手機按鈕：', btns, '狀態列：', await s.phones[0].evaluate(() => document.getElementById('st').textContent), '版面', await fitPhone(s.phones[0]));
      await s.shot(`新功能_Q${qi + 1}_c作答中_組手機`, s.phones[0]); await s.shot(`新功能_Q${qi + 1}_c作答中_投影`); await s.shot(`新功能_Q${qi + 1}_c作答中_主持`, s.host);
      if (qi === 0) { await s.keep('T07_是非題_作答中_投影'); await s.keep('T08_是非題_作答中_各組手機', s.phones[0]); }
      await Promise.all(s.phones.map((p, i) => p.locator(`[data-k="${i < 2 ? right : 1 - right}"]`).dispatchEvent('pointerdown')));
      await until(s.revealed, 12000); await sleep(600);
    } else if (type === 'order') {
      await s.phones[0].waitForSelector('.od [data-od="0"]:not([disabled])', { timeout: 7000 });
      const items = await s.phones[0].evaluate(() => [...document.querySelectorAll('.od .od-btn')].map((b) => b.innerText.replace(/\s+/g, ' ')));
      log('各組手機按鈕：', items, '狀態列：', await s.phones[0].evaluate(() => document.getElementById('st').textContent), '版面', await fitPhone(s.phones[0]));
      // 正確順序從主持人手機的答案讀（例：B → D → A → C）
      const seq = (gold.match(/[A-D]/g) || []).slice(0, 4).map((c) => 'ABCD'.indexOf(c));
      log('正確順序（主持人手機）：', seq.map((k) => 'ABCD'[k]).join('→'));
      await s.shot(`新功能_Q${qi + 1}_c作答中_投影`);
      const tap = async (p, order, send) => { for (const k of order) { await p.locator(`[data-od="${k}"]`).dispatchEvent('pointerdown'); await sleep(150); } if (send) { await sleep(150); await p.locator('[data-od="send"]').dispatchEvent('pointerdown'); } };
      const two = [seq[0], seq[1], seq[3], seq[2]];   // 對 2 個
      const zero = [seq[1], seq[0], seq[3], seq[2]];  // 全錯
      await tap(s.phones[0], seq, true);            // 第 1 組：全對、送出
      await tap(s.phones[1], two, true);            // 第 2 組：對 2 個、送出
      await tap(s.phones[2], seq.slice(0, 3), false);                      // 第 3 組：只按 3 個
      await sleep(300);
      await s.shot(`新功能_Q${qi + 1}_c作答中_組手機_按到一半`, s.phones[2]); await s.shot(`新功能_Q${qi + 1}_c作答中_主持`, s.host);
      if (qi === 1) { await s.keep('T09_排順序_作答中_各組手機', s.phones[2]); }
      log('作答中主持人手機：', (await s.hostTxt()).slice(0, 300));
      for (let i = 3; i < N; i++) await tap(s.phones[i], zero, true);   // 其他組：全錯、送出
      const t0 = Date.now(); await until(s.revealed, 25000); log('等公布花了', ((Date.now() - t0) / 1000).toFixed(1), '秒（第 3 組沒送出，要等時間到）'); await sleep(800);
    } else { await s.choice([0]); }
    const a1 = await s.scores();
    log('公布（投影）：', (await s.projTxt()).slice(0, 420), '｜版面', await fitProj(s.proj));
    log('公布（各組手機）：', (await Promise.all(s.phones.map((_, i) => s.phoneTxt(i)))).map((t, i) => `第${i + 1}組「${t.slice(0, 70)}」`).join('；'));
    log('公布（主持人手機）：', (await s.hostTxt()).slice(0, 260));
    log('分數：', a0, '→', a1);
    scoreLog.push({ 題: IDS[qi], 題型: type, 前: a0, 後: a1 });
    await s.shot(`新功能_Q${qi + 1}_d公布_投影`); await s.shot(`新功能_Q${qi + 1}_d公布_組手機`, s.phones[0]); await s.shot(`新功能_Q${qi + 1}_d公布_主持`, s.host);
    if (qi === 0) await s.keep('T12_是非題_公布_投影');
    if (qi === 1) { await s.keep('T13_排順序_公布_投影'); await s.keep('T14_排順序_公布_各組手機', s.phones[1]); }
    await s.key('ArrowRight', 900);
  }
  log('\n計分紀錄：', scoreLog);
  // 混合關片頭（所有人一起回答＋搶答）怎麼說明
  await s.round('anime1');
  await s.prev(); await s.prev();
  if ((await s.scr()) !== 'intro') { for (let i = 0; i < 4 && (await s.scr()) !== 'intro'; i++) await s.prev(); }
  log('\n混合關片頭（投影）：', await s.projTxt()); await s.shot('新功能_02片頭_混合關'); await s.keep('T15_main片頭_混合關_只寫倒數秒數');
  await s.intoQ();
  log('混合關第 1 題（投影）：', (await s.projTxt()).slice(0, 200)); log('主持人手機：', (await s.hostTxt()).slice(0, 200)); log('各組手機：', await s.phoneTxt(0));
  await s.shot('新功能_03混合關第1題');
  log('題目列上有沒有作答方式標籤：', await s.proj.evaluate(() => [...document.querySelectorAll('.q-head > *')].filter((e) => e.getBoundingClientRect().width > 4).map((e) => e.className + '｜' + e.innerText.replace(/\s+/g, ' '))));
  log('程式錯誤：', T.errors);
  fs.writeFileSync(path.join(__dirname, '..', '資料', `新功能_實測紀錄_${N}組.txt`), out.join('\n'));
  await s.close(); await T.close();
})().catch((e) => { console.error(e); fs.writeFileSync(path.join(__dirname, '..', '資料', `新功能_實測紀錄_${N}組.txt`), out.join('\n')); process.exit(2); });
