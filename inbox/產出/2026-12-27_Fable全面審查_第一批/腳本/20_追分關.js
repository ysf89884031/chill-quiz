// 追分關實測（D-1 現行規則、S-6 進度列、任務三「追分關流程 4 組與 6 組」）。
// 用法：NODE_PATH=/opt/node-tools/node_modules PORT=<自己的連線程式埠> node 20_追分關.js
// 做法：開一場比賽 → 進題組 → 回選單 → 把各組分數改成指定局面（只改瀏覽器暫存）→ 進第 6 關，各組手機照指定的答對題數作答 → 結算 → 對照手算。
const T = require('./20_共用');
const fs = require('fs'), path = require('path');
const { sleep, until } = T;
const out = [];
const log = (...a) => { console.log(...a); out.push(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ')); };

const measureBar = (p) => p.evaluate(() => {
  const R = (e) => e.getBoundingClientRect(), bar = document.getElementById('chasebar');
  if (!bar || bar.hidden) return null;
  const items = [...bar.querySelectorAll('.cb-chip, .cb-goal')], rs = items.map(R);
  const hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
  const head = [...document.querySelectorAll('.q-head > *')].filter((e) => !e.classList.contains('grow') && R(e).width > 4 && getComputedStyle(e).visibility !== 'hidden');
  const px = (s) => { const e = bar.querySelector(s); return e ? parseFloat(getComputedStyle(e).fontSize) : null; };
  return { 上場組數: bar.querySelectorAll('.cb-chip').length, 超出畫面: rs.filter((r) => r.left < 0 || r.right > 1920 || r.top < 0).length, 最右邊: Math.round(Math.max(...rs.map((r) => r.right))), 互相重疊: rs.filter((a, i) => rs.some((b, j) => j > i && hit(a, b))).length,
    壓到題目列: head.filter((h) => rs.some((r) => hit(r, R(h)))).map((h) => h.className), 字被截: [...bar.querySelectorAll('b, .cb-line')].filter((e) => e.scrollWidth > e.clientWidth + 1).length,
    字級: { 組名: px('.cb-chip b'), 答對幾題: px('small'), 目標: px('.cb-goal b') }, 文字: bar.innerText.replace(/\s+/g, ' ') };
});

// gi：第幾個題組；sc：各組開場分數；corr：各組要答對幾題（旁觀組也會試著按）
async function run(tag, n, gi, sc, corr, shots) {
  const s = await T.session(tag, n);
  const tg = T.lib.chaseAt(gi);
  await s.toGroup(gi); await s.key('q', 700); if ((await s.scr()) !== 'menu') await s.key('q', 700);
  await s.setScores(sc);
  await s.proj.$eval(`[data-play="round:${tg.key}"]`, (b) => b.click()); await sleep(1200);
  const intro0 = await s.projTxt(); await s.shot(`追分_${tag}_01片頭`);
  await s.key('Enter', 1500);
  const intro1 = await s.projTxt(); await s.shot(`追分_${tag}_02公布上場`);
  if (shots && shots.intro) await s.keep(shots.intro);
  const hostIntro = await s.hostTxt(); await s.shot(`追分_${tag}_02公布上場_主持`, s.host);
  const G0 = await s.G();
  log(`\n===== ${tag}：題組「${G0.groupName}」第 6 關 ${tg.key}，${n} 組，開場 ${JSON.stringify(sc)} =====`);
  log('片頭（公布前）：', intro0.slice(0, 120));
  log('片頭（公布後）：', intro1.slice(0, 400));
  log('追分資料：', { 目標: G0.chase && G0.chase.target, 上場: G0.chase && G0.chase.up.map((i) => i + 1), 觀戰: G0.chase && G0.chase.watch.map((i) => i + 1), 題數: G0.chase && G0.chase.n });
  if (!G0.chase || G0.chase.kind !== 'on') { log('沒有啟動追分'); await s.close(); return; }
  await s.key('Enter', 1200);
  const ph = await Promise.all(s.phones.map((_, i) => s.phoneTxt(i)));
  log('第 1 題各組手機：', ph.map((t, i) => `第${i + 1}組「${t.slice(0, 40)}」`).join('；'));
  const bars = [], types = [];
  const nq = G0.chase.n;
  for (let qi = 0; qi < nq; qi++) {
    await until(async () => (await s.scr()) === 'q' && (await s.qi()) === qi, 6000);
    const kind = await s.proj.evaluate(() => { const g = JSON.parse(localStorage.getItem('chillquiz.game')); const q = window.QUIZ.setQ(g.set, g.set.ids[g.qi]); return q.type; });
    types.push(kind);
    bars.push(await measureBar(s.proj));
    if (qi === 0) { await s.shot(`追分_${tag}_03第1題`); if (shots && shots.q1) await s.keep(shots.q1); await s.shot(`追分_${tag}_03第1題_主持`, s.host); await s.shot(`追分_${tag}_03第1題_觀戰組手機`, s.phones[G0.chase.watch[0]]); }
    await s.countdown();
    await s.phones[G0.chase.up[0]].waitForSelector('.s4 [data-k]:not([disabled])', { timeout: 7000 });
    const a = await s.ansIdx();
    // 上場組：還沒答滿指定題數的選正確，其餘選錯；觀戰組：試著按正確答案（應該不收）
    const tried = await Promise.all(s.phones.map(async (p, i) => {
      const b = await p.$(`[data-k="${a}"]`);
      if (!b) return '沒有選項可按';
      await p.locator(`[data-k="${corr[i] > qi ? a : (a + 1) % 4}"]`).dispatchEvent('pointerdown'); return '按了';
    }));
    if (qi === 0) log('第 1 題各組按選項：', tried.map((t, i) => `第${i + 1}組${t}`).join('、'));
    await until(s.revealed, 14000); await sleep(500);
    const b2 = await measureBar(s.proj); bars.push(b2);
    if (qi === 4) { await s.shot(`追分_${tag}_04第5題公布`); if (shots && shots.q5) await s.keep(shots.q5); await s.shot(`追分_${tag}_04第5題公布_主持`, s.host); }
    await s.key('ArrowRight', 900);
  }
  await until(async () => (await s.scr()) === 'chaseend', 6000);
  const endTxt = await s.projTxt(); await s.shot(`追分_${tag}_05結算`); if (shots && shots.end) await s.keep(shots.end);
  await s.shot(`追分_${tag}_05結算_主持`, s.host);
  const before = await s.scores();
  await s.key('Enter', 1500);
  const after = await s.scores();
  // 手算
  const S = sc.slice().sort((x, y) => y - x), target = S[0] - S[1] > 5 ? (S[0] + S[1]) / 2 : S[1];
  const hand = sc.map((v, i) => (S[0] - v > 5 && v < target ? v + Math.floor(((target - v) * Math.min(corr[i], nq)) / nq) : v));
  log('題型：', types.join('、'));
  log('結算畫面：', endTxt.slice(0, 500));
  log('確認加分前：', before, '確認後：', after, '手算：', hand, same(after, hand) ? '✓ 一致' : '✗ 不一致');
  log('第一名：開場', S[0], '→ 結束時最高分', Math.max(...after), Math.max(...after) > S[0] || after.indexOf(Math.max(...after)) !== sc.indexOf(S[0]) ? '✗ 第一名被超過' : '✓ 第一名沒有被超過');
  const worst = bars.filter(Boolean).reduce((m, b) => ({ 超出: Math.max(m.超出, b.超出畫面), 重疊: Math.max(m.重疊, b.互相重疊), 壓題目列: Math.max(m.壓題目列, b.壓到題目列.length), 截字: Math.max(m.截字, b.字被截), 最右: Math.max(m.最右, b.最右邊) }), { 超出: 0, 重疊: 0, 壓題目列: 0, 截字: 0, 最右: 0 });
  log(`進度列量了 ${bars.filter(Boolean).length} 次：`, worst, '字級', bars.find(Boolean) && bars.find(Boolean).字級, '｜', bars.filter(Boolean).pop().文字);
  // 結算後：下一關還會不會追分、Z 復原
  await s.key('z', 900); const undo = await s.scores(), scr2 = await s.scr();
  log('按 Z 復原：', undo, '畫面', scr2, same(undo, sc) ? '✓ 整關加分收回' : '（待確認）');
  if (scr2 === 'chaseend') { await s.key('Enter', 1200); log('再確認一次：', await s.scores()); }
  log('程式錯誤：', T.errors.slice());
  T.errors.length = 0;
  await s.close();
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

(async () => {
  const want = process.argv.slice(2);
  const cases = {
    // 12-25 實測「第二名超車第一名」的同一個局面（中二之魂 36、29、22、13）：第二名全對
    四組: () => run('4組_中二之魂', 4, 1, [36, 29, 22, 13], [10, 10, 7, 4], { intro: 'T01_追分關_公布上場組_4組', end: 'T02_追分結算_第二名全對也沒超過第一名_4組' }),
    // 12-25 的 6 組局面（40、30、22、20、12、5）：5 組上場
    六組: () => run('6組_綜合大亂鬥', 6, 0, [40, 30, 22, 20, 12, 5], [10, 10, 8, 6, 4, 2], { q1: 'T03_追分關_6組5組上場_進度列', q5: 'T04_追分關_6組_第5題公布', end: 'T05_追分結算_6組' }),
    // 第一、二名差 5 分以內：目標＝第二名分數，第二名不上場
    接近: () => run('4組_闔家歡樂_前兩名接近', 4, 2, [30, 27, 12, 6], [0, 0, 10, 5], {}),
  };
  for (const k of (want.length ? want : Object.keys(cases))) { try { await cases[k](); } catch (e) { log('場次 ' + k + ' 中斷：' + e.message); console.error(e); } }
  fs.writeFileSync(path.join(__dirname, '..', '資料', '追分關_實測紀錄.txt'), out.join('\n'));
  await T.close();
})();
