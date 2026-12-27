// 任務三第 1 項：main 上進題目前、題目進行中怎麼告訴玩家「這題怎麼作答」（作答方式動畫還在分支）。
// 用法：NODE_PATH=/opt/node-tools/node_modules PORT=<自己的連線程式埠> node 20_片頭與作答提示.js
const T = require('./20_共用');
const fs = require('fs'), path = require('path');
const { sleep, until } = T;
const out = []; const log = (...a) => { console.log(...a); out.push(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ')); };
(async () => {
  const s = await T.session('片頭', 4);
  await s.toGroup(0);
  const intro = async (key, keep) => {
    await s.key('q', 700); if ((await s.scr()) !== 'menu') await s.key('q', 700);
    await s.proj.click(`[data-play="round:${key}"]`); await until(async () => (await s.scr()) === 'intro'); await sleep(1200);
    log(`\n關卡 ${key} 片頭（投影）：`, await s.projTxt()); log('主持人手機：', (await s.hostTxt()).slice(0, 200));
    await s.shot('片頭_' + key); if (keep) await s.keep(keep);
  };
  const head = () => s.proj.evaluate(() => [...document.querySelectorAll('.q-head > *')].filter((e) => e.getBoundingClientRect().width > 4).map((e) => e.innerText.replace(/\s+/g, ' ')).filter(Boolean));
  await intro('anime1', 'T15_main片頭_混合關_沒寫哪些題搶答');
  // 混合關：逐題看題目列與手機怎麼提示（走前 6 題，各記一次）
  await s.intoQ();
  for (let qi = 0; qi < 6; qi++) {
    await until(async () => (await s.scr()) === 'q' && (await s.qi()) === qi, 6000); await sleep(500);
    const q = await s.proj.evaluate(() => { const g = JSON.parse(localStorage.getItem('chillquiz.game')); const x = window.QUIZ.setQ(g.set, g.set.ids[g.qi]); return { id: x.id, type: x.type, play: x.play }; });
    const where = await s.host.evaluate(() => document.getElementById('where').textContent);
    log(`第 ${qi + 1} 題 ${q.id}（${q.type}／${q.play}）｜投影題目列：`, await head(), '｜主持人手機標題：', where, '｜各組手機：', (await s.phoneTxt(0)).slice(0, 60));
    if (qi < 2 || q.type === 'open') await s.shot(`作答提示_Q${qi + 1}_${q.type}_題目`);
    const ph0 = ((await s.pstate(0)) || {}).phase;
    if (ph0 === 'open' || ph0 === 'arm') {   // 看圖題一出來就開放搶答
      log('   一出題就開放搶答（手機狀態 ' + ph0 + '）；投影畫面提示：', (await s.projTxt()).slice(-80));
      await s.shot(`作答提示_Q${qi + 1}_開放搶答_投影`); await s.shot(`作答提示_Q${qi + 1}_開放搶答_組手機`, s.phones[0]);
      await s.phones[0].locator('#big').dispatchEvent('pointerdown'); await s.host.waitForSelector('[data-cmd="buzzJudge"]', { timeout: 8000 }); await s.host.click('[data-cmd="buzzJudge"][data-arg="ok"]');
    } else {
      await s.countdown(); await sleep(700);
      const st = await s.pstate(0);
      log('   按「開始」後 0.7 秒：手機狀態', st && st.phase, st && st.kind, '｜投影：', (await s.projTxt()).slice(-90), '｜手機：', (await s.phoneTxt(0)).slice(0, 60));
      await s.shot(`作答提示_Q${qi + 1}_開始後_投影`); await s.shot(`作答提示_Q${qi + 1}_開始後_組手機`, s.phones[0]);
      if (st && st.kind === 'rush' && !fs.existsSync(path.join(T.KEEP, 'T16_main文字搶答_倒數321_投影.jpg'))) await s.keep('T16_main文字搶答_倒數321_投影');
      if (st && st.kind === 'choice') { const k = await s.ansIdx(); await Promise.all(s.phones.map((p) => p.locator(`[data-k="${k}"]`).dispatchEvent('pointerdown'))); }
      else { await sleep(2800); await s.phones[0].locator('#big').dispatchEvent('pointerdown'); await s.host.waitForSelector('[data-cmd="buzzJudge"]', { timeout: 8000 }); await s.host.click('[data-cmd="buzzJudge"][data-arg="ok"]'); }
    }
    await until(s.revealed, 12000); await sleep(500); await s.key('ArrowRight', 900);
  }
  await intro('logo1'); await intro('m2000s1'); await intro('NA');
  log('程式錯誤：', T.errors);
  fs.writeFileSync(path.join(__dirname, '..', '資料', '片頭與作答提示_實測紀錄.txt'), out.join('\n'));
  await s.close(); await T.close();
})().catch((e) => { console.error(e); process.exit(2); });
