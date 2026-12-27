// 任務二：亂按測試（照 12-25 報告第五節的 19 種＋上次沒測到的 2 種）。
// 用法：NODE_PATH=/opt/node-tools/node_modules PORT=<自己的連線程式埠> N=4 node 20_亂按測試.js [場次…]
//   場次：A（選擇題關：連按、上一步、重答、復原、Q、各種重新整理、斷網、休眠、同組兩支、多一支手機）
//         B（文字搶答關：取消搶答、跳關、換題組、倒數搶答幾乎同時按、太早按）
//         C（看圖搶答關：開放 1 秒內搶答又答錯、幾乎同時按）
//         D（投影頁重新整理）E（多開投影頁）F（連線程式關掉再開；要給 SERVER_PID 與 SERVER_LOG）
// 只操作網頁，不改任何檔案；結果寫到 資料/亂按測試_原始_<N>組.json
const T = require('./20_共用');
const fs = require('fs'), path = require('path'), cp = require('child_process');
const { sleep, until } = T;
const N = +process.env.N || 4;
const want = process.argv.slice(2).length ? process.argv.slice(2) : ['A', 'B', 'C', 'D', 'E', 'F'];
const OUT = path.join(__dirname, '..', '資料', `亂按測試_原始_${N}組.json`);
const rows = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : [];
const rec = (no, did, result, crash, score, cont, extra) => {
  const r = { no, 組數: N, 故意做的事: did, 結果: result, 當掉: crash ? '是' : '否', 分數亂掉: score, 能接著玩: cont, 補充: extra || '' };
  const i = rows.findIndex((x) => x.no === no); if (i >= 0) rows[i] = r; else rows.push(r);
  fs.writeFileSync(OUT, JSON.stringify(rows, null, 1));
  console.log(`\n【${no}】${did}\n   結果：${result}\n   當掉：${r.當掉}｜分數亂掉：${score}｜能接著玩：${cont}${extra ? '\n   補充：' + extra : ''}`);
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const alive = async (s) => { try { return (await s.proj.evaluate(() => !!document.getElementById('stage'))) && !T.errors.length; } catch (e) { return false; } };

// 換到下一題（還沒公布、沒有作答進行中）；到關卡結尾就回 false
async function nextQ(s) {
  const q0 = await s.qi();
  for (let i = 0; i < 5; i++) {
    if ((await s.scr()) !== 'q') return false;
    if ((await s.qi()) !== q0 && !(await s.revealed())) return true;
    await s.key('ArrowRight', 900);
  }
  return (await s.scr()) === 'q' && !(await s.revealed());
}
// 接著玩確認：下一題（選擇題）第 1 組答對、其他組答錯 → 只有第 1 組多 1 分
async function contChoice(s) {
  if (await s.revealed()) { if (!(await nextQ(s))) return '到關卡結尾，沒有下一題可以確認'; }
  const a = await s.scores(), w = a.indexOf(Math.min(...a));   // 讓目前分數最低的組答對（分數差不要拉大，免得意外啟動追分）
  await s.choice([w]);
  const b = await s.scores();
  const good = b.every((v, i) => v === a[i] + (i === w ? 1 : 0));
  return good ? '可以（下一題 ' + N + ' 組都能選，只有答對的組 +1）' : `有問題（${JSON.stringify(a)} → ${JSON.stringify(b)}）`;
}
const hostBtn = (s) => s.host.evaluate(() => { const b = document.querySelector('#host .hb.blue, #host .hb.purple'); return b ? b.innerText.replace(/\s+/g, ' ') : ''; });
const openMore = async (s) => { await s.host.click('#btn-more'); await sleep(400); };
const closeMore = async (s) => { if (await s.host.evaluate(() => !document.getElementById('sheet').hidden)) { await s.host.click('#btn-close'); await sleep(300); } };
const connText = async (s) => { await openMore(s); await s.host.click('#btn-conn'); await sleep(400); const t = await s.host.evaluate(() => document.getElementById('connbox').innerText.replace(/\s+/g, ' ')); await closeMore(s); return t; };

/* ---------- 場次 A：選擇題關 ---------- */
const pickAll = async (s, rightTeams) => {   // 已經在作答中：rightTeams 選正確、其他選錯，等公布
  const k = await s.ansIdx();
  await Promise.all(s.phones.map((p, i) => p.locator(`[data-k="${rightTeams.includes(i) ? k : (k + 1) % 4}"]`).dispatchEvent('pointerdown')));
  await until(s.revealed, 12000); await sleep(400);
};
async function mash(s, no, did, doit) {
  try {
    if (!(await s.revealed())) await contChoice(s);
    const q0 = await s.qi(), a = await s.scores();
    await doit(); await sleep(1500);
    const q1 = await s.qi(), ph = (await s.pstate(0)).phase, b = await s.scores(), btn = await hostBtn(s);
    let cont;
    if (ph === 'pick') { const w = b.indexOf(Math.min(...b)); await pickAll(s, [w]); const c = await s.scores(); cont = c.every((v, i) => v === b[i] + (i === w ? 1 : 0)) ? '可以（各組照樣能選、照樣加分）' : '有問題 ' + JSON.stringify(c); }
    else cont = await contChoice(s);
    rec(no, did, `前進 ${q1 - q0} 題（沒有跳題）；${ph === 'pick' ? '一路衝過「顯示選項」「開始作答」，直接進入作答中（題目還沒念）' : '停在「' + btn + '」'}`, !(await alive(s)), same(a, b) ? '否' : '是 ' + JSON.stringify([a, b]), cont);
  } catch (e) { rec(no, did, '腳本沒跑完：' + e.message.split('\n')[0], false, '待確認', '待確認'); }
}
async function A() {
  const s = await T.session('A', N);
  await s.toGroup(0); await s.round('coldChoice1');
  await s.choice([0, 1]);
  console.log('第 1 題後分數', await s.scores());
  // 1～3 連按
  await mash(s, '01', '公布後在主持人手機「下一題」同一位置連按 8 下（每下 0.12 秒）', async () => {
    const bb = await s.host.locator('#host .hb[data-cmd="next"]').boundingBox();
    for (let i = 0; i < 8; i++) { await s.host.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2); await sleep(120); }
  });
  await mash(s, '02', '翻頁器「下一頁」連按 10 下（每下 0.08 秒，按在主持人手機）', async () => { for (let i = 0; i < 10; i++) { await s.host.keyboard.press('PageDown'); await sleep(80); } });
  await mash(s, '03', '電腦方向鍵 → 連按 10 下（每下 0.08 秒）', async () => { for (let i = 0; i < 10; i++) { await s.proj.keyboard.press('ArrowRight'); await sleep(80); } });

  // 4 公布後按「上一步」；5 接著按下一步，同一題重答
  try {
    if (!(await s.revealed())) await contChoice(s);
    const q0 = await s.qi(), a = await s.scores();
    await s.hostPrev();
    const q1 = await s.qi(), rv = await s.revealed(), b = await s.scores();
    rec('04', '公布後按主持人手機「上一步」1 下', `從第 ${q0 + 1} 題公布畫面 → ${q1 === q0 ? '同一題' : '第 ' + (q1 + 1) + ' 題'}的${rv ? '公布畫面' : '公布前'}`, !(await alive(s)), same(a, b) ? '否' : '是 ' + JSON.stringify([a, b]), '可以（見 05）');
    await s.hostNext(1200);
    const q2 = await s.qi(), rv2 = await s.revealed(), ht0 = await s.hostTxt();
    await s.shot(`亂按05_重出時_主持_${N}組`, s.host);
    await s.countdown(); await s.phones[0].waitForSelector('.s4 [data-k]:not([disabled])', { timeout: 7000 });
    await pickAll(s, s.phones.map((_, i) => i));
    const c = await s.scores(), ht = await s.hostTxt(), pt = await s.projTxt(), ph = await s.phoneTxt(0);
    await s.shot(`亂按05_重答後_投影_${N}組`); await s.shot(`亂按05_重答後_主持_${N}組`, s.host);
    const cont = await contChoice(s);
    rec('05', '退回已加分的題目重答：上一步後再按「下一題」，同一題重出，全部組都選正確答案', `回到第 ${q2 + 1} 題${rv2 ? '（還是公布畫面）' : '重新出題'}；重出時主持人手機${/已計分/.test(ht0) ? '有' : '沒有'}「這題已計分，分數不再變動」；全部組答對後分數 ${JSON.stringify(b)} → ${JSON.stringify(c)}；投影${/已計分/.test(pt) ? '有' : '沒有'}顯示提示；各組手機寫「${ph.slice(0, 40)}」`, !(await alive(s)), same(b, c) ? '否（沒有重複加分）' : '是（重複加分）', cont);
  } catch (e) { rec('05', '退回已加分的題目重答', '腳本沒跑完：' + e.message.split('\n')[0], false, '待確認', '待確認'); await s.shot('亂按05_失敗'); await s.shot('亂按05_失敗_主持', s.host); }

  // 7 ↶ 復原
  try {
    if (!(await s.revealed())) await contChoice(s);
    const a = await s.scores();
    await openMore(s); const lab = await s.host.evaluate(() => document.getElementById('btn-undo').innerText.replace(/\s+/g, ' ')); await s.host.click('#btn-undo'); await sleep(700); await closeMore(s);
    const b = await s.scores(), diff = a.map((v, i) => b[i] - v), f = await s.flash();
    const cont = await contChoice(s);
    rec('07', '公布加分後按主持人手機 ⚙ 更多 → ↶ 復原', `按鈕寫「${lab}」；分數 ${JSON.stringify(a)} → ${JSON.stringify(b)}；投影提示「${f}」`, !(await alive(s)), diff.filter((d) => d).length === 1 && diff.some((d) => d === -1) ? '否（只收回最後一次加分）' : '待確認 ' + JSON.stringify(diff), cont);
  } catch (e) { rec('07', '↶ 復原', '腳本沒跑完：' + e.message.split('\n')[0], false, '待確認', '待確認'); }

  // 11 各組手機重新整理（作答中）
  try {
    if (await s.revealed()) await nextQ(s);
    const a = await s.scores();
    await s.countdown(); await s.phones[0].waitForSelector('.s4 [data-k]:not([disabled])', { timeout: 7000 });
    const k = await s.ansIdx();
    await s.phones[0].locator(`[data-k="${k}"]`).dispatchEvent('pointerdown'); await sleep(300);
    const t0 = Date.now(); await s.phones[0].reload();
    await s.phones[0].waitForFunction(() => window.__team && window.__team.open && window.__team.state && window.__team.offset !== null, null, { timeout: 15000 });
    const ms = Date.now() - t0; await sleep(250);
    const st = await s.phones[0].evaluate(() => ({ team: window.__team.team, pick: document.querySelector('.k.pick') ? document.querySelector('.k.pick').dataset.k : null, name: document.getElementById('team').textContent, status: document.getElementById('st').textContent }));
    await s.shot(`亂按11_組手機重整後_${N}組`, s.phones[0]);
    for (let i = 1; i < N; i++) await s.phones[i].locator(`[data-k="${(k + 1) % 4}"]`).dispatchEvent('pointerdown');
    await until(s.revealed, 12000); await sleep(400);
    const b = await s.scores();
    rec('11', '第 1 組手機選好正確答案後、作答中重新整理（之後不再按）', `約 ${(ms / 1000).toFixed(1)} 秒恢復；組別${st.team === 0 ? '還在' : '不見了'}（${st.name}）；手機畫面上已選的選項${st.pick !== null ? '還標著' : '沒有再標出來'}（狀態列：${st.status}）；公布後第 1 組${b[0] - a[0] === 1 ? '有拿到分（投影記得重整前選的）' : '沒拿到分'}`, !(await alive(s)), b[0] - a[0] === 1 && b.slice(1).every((v, i) => v === a[i + 1]) ? '否' : '待確認 ' + JSON.stringify([a, b]), await contChoice(s));
  } catch (e) { rec('11', '各組手機重新整理（作答中）', '腳本沒跑完：' + e.message.split('\n')[0], false, '待確認', '待確認'); await s.shot('亂按11_失敗'); }

  // 換一關繼續（題目不夠用）
  await s.round('school1'); console.log('換到 school1，第', (await s.qi()) + 1, '題；分數', await s.scores());

  // 12 主持人手機重新整理
  try {
    const q0 = await s.qi(), a = await s.scores();
    const t0 = Date.now(); await s.host.reload();
    await s.host.waitForFunction((n) => document.body.innerText.includes(`第 ${n} 題`), q0 + 1, { timeout: 15000 });
    const ms = Date.now() - t0;
    rec('12', '題目進行中主持人手機重新整理', `約 ${(ms / 1000).toFixed(1)} 秒回到同一題（第 ${q0 + 1} 題），答案與按鈕都在`, !(await alive(s)), same(a, await s.scores()) ? '否' : '是', await contChoice(s));
  } catch (e) { rec('12', '主持人手機重新整理', '腳本沒跑完：' + e.message.split('\n')[0], false, '待確認', '待確認'); }

  // 13 各組手機斷網 12 秒再恢復
  try {
    if (await s.revealed()) await nextQ(s);
    const a = await s.scores(), p = s.phones[1];
    await p._ctx.setOffline(true);
    await p.evaluate(() => { window.dispatchEvent(new Event('offline')); });
    const seen = [];
    for (let i = 0; i < 12; i++) { await sleep(1000); seen.push(`第${i + 1}秒 ` + await p.evaluate(() => document.getElementById('st').textContent)); }
    const conn = await connText(s);
    await s.shot(`亂按13_斷網12秒_投影_${N}組`);
    const first = (t) => { const x = seen.find((v) => v.includes(t)); return x ? x.split(' ')[0] : '沒出現'; };
    const t0 = Date.now(); await p._ctx.setOffline(false); await p.evaluate(() => { window.dispatchEvent(new Event('online')); });
    await p.waitForFunction(() => window.__team.open && document.getElementById('st').textContent === '已連線', null, { timeout: 20000 }).catch(() => {});
    const ms = Date.now() - t0;
    rec('13', '第 2 組手機斷網 12 秒再恢復', `斷網後手機「投影沒回應」${first('投影沒回應')}出現、「重新連線中」${first('重新連線中')}出現；第 12 秒主持人手機「各組連線」：${conn.slice(0, 90)}；恢復網路後約 ${(ms / 1000).toFixed(1)} 秒自動連回`, !(await alive(s)), same(a, await s.scores()) ? '否' : '是', await contChoice(s), '瀏覽器模擬斷網，真手機要再測');
  } catch (e) { rec('13', '各組手機斷網 12 秒', '腳本沒跑完：' + e.message.split('\n')[0], false, '待確認', '待確認'); }

  // 14 各組手機休眠（凍結 20 秒）
  try {
    if (await s.revealed()) await nextQ(s);
    const a = await s.scores(), p = s.phones[2];
    const cdp = await p._ctx.newCDPSession(p);
    await cdp.send('Page.setWebLifecycleState', { state: 'frozen' });
    await sleep(20000);
    const conn = await connText(s);
    const t0 = Date.now(); await cdp.send('Page.setWebLifecycleState', { state: 'active' });
    await p.waitForFunction(() => window.__team.open && document.getElementById('st').textContent === '已連線', null, { timeout: 20000 }).catch(() => {});
    const ms = Date.now() - t0;
    const cont = await contChoice(s);
    await cdp.detach().catch(() => {});
    rec('14', '第 3 組手機休眠（把頁面凍結 20 秒，模擬）', `凍結 20 秒時主持人手機「各組連線」：${conn.slice(0, 90)}；喚醒後約 ${(ms / 1000).toFixed(1)} 秒恢復`, !(await alive(s)), '否', cont, '模擬，真機要再測');
  } catch (e) { rec('14', '各組手機休眠', '腳本沒跑完：' + e.message.split('\n')[0], false, '待確認', '待確認'); }

  // 16 同一組兩支手機加入
  try {
    if (await s.revealed()) await nextQ(s);
    const a = await s.scores();
    const p2 = await s.addPhone(0, '組1第二支'); await sleep(1200);
    const joined = await p2.evaluate(() => ({ name: document.getElementById('team').textContent, st: document.getElementById('st').textContent }));
    await s.countdown(); await s.phones[0].waitForSelector('.s4 [data-k]:not([disabled])', { timeout: 7000 }); await p2.waitForSelector('.s4 [data-k]:not([disabled])', { timeout: 7000 });
    const k = await s.ansIdx();
    await s.phones[0].locator(`[data-k="${k}"]`).dispatchEvent('pointerdown'); await sleep(500);
    await p2.locator(`[data-k="${(k + 1) % 4}"]`).dispatchEvent('pointerdown'); await sleep(300);
    for (let i = 1; i < N; i++) await s.phones[i].locator(`[data-k="${(k + 1) % 4}"]`).dispatchEvent('pointerdown');
    await until(s.revealed, 12000); await sleep(400);
    const b = await s.scores();
    await p2.close();
    rec('16', '同一組（第 1 組）兩支手機加入：第一支先選正確、第二支再選錯的', `第二支加入成功（${joined.name}，${joined.st}）；公布後第 1 組${b[0] === a[0] ? '沒加分＝以最後按的那支為準' : '加了 ' + (b[0] - a[0]) + ' 分＝以先按的為準'}`, !(await alive(s)), b.slice(1).every((v, i) => v === a[i + 1]) ? '否' : '是', await contChoice(s));
  } catch (e) { rec('16', '同一組兩支手機', '腳本沒跑完：' + e.message.split('\n')[0], false, '待確認', '待確認'); }

  // 17 多一支新手機加入
  try {
    if (await s.revealed()) await nextQ(s);
    const a = await s.scores(), n0 = (await s.G()).teams.length;
    const p = await s.mk(390, 844, '新手機'); await p.goto(T.BASE + 'team.html'); await p.waitForSelector('[data-t]', { timeout: 8000 });
    const opts = await p.evaluate(() => [...document.querySelectorAll('[data-t]')].map((b) => b.innerText.replace(/\s+/g, ' ')));
    await s.shot(`亂按17_新手機選組_${N}組`, p);
    let extra = '';
    if (opts.length > n0) { await p.click(`[data-t="${n0}"]`); await sleep(1500); extra = `選了多出來的第 ${n0 + 1} 組：投影組數 ${n0} → ${(await s.G()).teams.length}`; }
    else { await p.click('[data-t="0"]'); await sleep(800); extra = '只能選現有的組（沒有「第 ' + (n0 + 1) + ' 組」）；選第 1 組後正常加入'; }
    const n1 = (await s.G()).teams.length;
    await p.close();
    rec('17', `比賽中多一支新手機打開各組手機頁（${N} 組）`, `可以選的有 ${opts.length} 個：${opts.join('｜')}；${extra}`, !(await alive(s)), same(a.slice(0, n0), (await s.scores()).slice(0, n0)) ? '否' : '是', await contChoice(s), `組數 ${n0} → ${n1}`);
  } catch (e) { rec('17', '多一支新手機加入', '腳本沒跑完：' + e.message.split('\n')[0], false, '待確認', '待確認'); }

  console.log('A 場結束分數', await s.scores(), '程式錯誤', T.errors);
  await s.close();
}

/* ---------- 場次 G：題目進行中按 Q 回選單，再回同一關 ---------- */
async function G10() {
  const s = await T.session('G', N);
  await s.toGroup(0); await s.round('coldChoice1');
  await s.choice([0, 1]); await contChoice(s); await contChoice(s);   // 先玩 3 題
  // 10 電腦按 Q（題目進行中），再點同一關回來
  try {
    if (await s.revealed()) await nextQ(s);
    const a = await s.scores(), q0 = await s.qi();
    await s.key('q', 500); const f1 = await s.flash(), s1 = await s.scr();
    await s.key('q', 800); const s2 = await s.scr();
    const dis = await s.proj.evaluate(() => { const b = document.querySelector('[data-play="round:coldChoice1"]'); return b ? { disabled: b.disabled, text: b.innerText.replace(/\s+/g, ' ').slice(0, 60) } : null; });
    await s.shot(`亂按10_按Q後選單_${N}組`);
    await s.proj.click('[data-play="round:coldChoice1"]').catch(() => {}); await sleep(1000);
    await s.intoQ();
    const q1 = await s.qi(), ht = await s.hostTxt(), b = await s.scores();
    // 回來後如果從第 1 題重出：一路按到離開時那一題，數要按幾下、花多久
    let presses = 0; const t0 = Date.now();
    while ((await s.scr()) === 'q' && (await s.qi()) < q0 && Date.now() - t0 < 150000) { await s.proj.keyboard.press('ArrowRight'); presses++; await sleep(500); }
    const sec = ((Date.now() - t0) / 1000).toFixed(0), c = await s.scores();
    const cont = (await s.scr()) === 'q' ? await contChoice(s) : '回不到題目（畫面 ' + (await s.scr()) + '）';
    rec('10', '題目進行中電腦按 Q（1 次、再 1 次）回關卡選單，再點同一關回來', `第 1 次：畫面還在${s1 === 'q' ? '題目' : s1}，提示「${f1}」；第 2 次：到${s2 === 'menu' ? '關卡選單' : s2}；同一關按鈕${dis ? (dis.disabled ? '變灰不能按' : '可以按') : '找不到'}；回來後從第 ${q1 + 1} 題開始（離開時在第 ${q0 + 1} 題）${q1 < q0 ? `，主持人手機${/已計分/.test(ht) ? '有' : '沒有'}「這題已計分」；要再走過前面 ${q0 - q1} 題：按了 ${presses} 下 →、花 ${sec} 秒才回到第 ${q0 + 1} 題，這段分數 ${JSON.stringify(b)} → ${JSON.stringify(c)}` : ''}`, !(await alive(s)), same(a, c) ? '否' : '是 ' + JSON.stringify([a, c]), cont);
  } catch (e) { rec('10', '電腦按 Q', '腳本沒跑完：' + e.message.split('\n')[0], false, '待確認', '待確認'); await s.shot('亂按10_失敗'); }
  console.log('G 場結束分數', await s.scores(), '程式錯誤', T.errors);
  await s.close();
}

/* ---------- 場次 B：文字搶答關 ---------- */
async function rushPlay(s, who, ok = true) {   // 倒數 3、2、1 後第 who 組搶到，主持人判對錯
  await s.countdown(); await sleep(3300);
  await s.phones[who].locator('#big').dispatchEvent('pointerdown');
  await s.host.waitForSelector('[data-cmd="buzzJudge"]', { timeout: 8000 });
  await s.host.click(`[data-cmd="buzzJudge"][data-arg="${ok ? 'ok' : 'no'}"]`);
  await sleep(700);
}
async function B() {
  const s = await T.session('B', N, { route: (ctx) => T.lib.pick('文字問答').pin(ctx, 10) });
  const sel = T.lib.pick('文字問答'); const rk = sel.keys[0];
  await s.toGroup(sel.group); await s.round(rk);
  console.log('文字搶答關', rk, '題組', sel.group);
  await rushPlay(s, 0, true); await until(s.revealed); console.log('第 1 題後', await s.scores());

  // 6 倒數中按「取消搶答」
  try {
    await nextQ(s); const a = await s.scores(), q0 = await s.qi();
    await s.countdown(); await sleep(900);
    const ph0 = (await s.pstate(0)).phase;
    await s.host.click('[data-cmd="buzzCancel"]'); await sleep(800);
    const ph1 = (await s.pstate(0)).phase, f = await s.flash(), btn = await hostBtn(s);
    await rushPlay(s, 1, true); await until(s.revealed);
    const b = await s.scores();
    rec('06', '倒數 3、2、1 中按主持人手機「取消搶答」，再重新倒數', `取消前手機狀態 ${ph0}、取消後 ${ph1}；投影提示「${f}」；主持人手機回到「${btn}」；重新倒數後第 2 組搶到答對 ${b[1] - a[1] === 1 ? '+1' : '分數 ' + JSON.stringify(b)}`, !(await alive(s)), b[1] - a[1] === 1 && b.filter((v, i) => i !== 1 && v !== a[i]).length === 0 ? '否' : '是', (await s.qi()) === q0 ? '可以' : '待確認');
  } catch (e) { rec('06', '倒數中取消搶答', '腳本沒跑完：' + e.message, false, '待確認', '待確認'); await s.shot('亂按06_失敗'); }

  // 21b 倒數搶答：太早按、幾乎同時按
  try {
    await nextQ(s); const a = await s.scores();   // 這時第 1 組 1 分、第 2 組 1 分、其他 0 分
    await s.countdown(); await sleep(1200);
    await s.phones[0].locator('#big').dispatchEvent('pointerdown');   // 第 1 組太早按
    await s.phones[0].waitForFunction(() => window.__team.state && window.__team.state.phase === 'wait', null, { timeout: 6000 });
    const endAt = await s.phones[1].evaluate(() => window.__team.state.endAt);
    await s.phones[1].waitForFunction((e) => performance.now() + window.__team.offset > e + 400, endAt, { timeout: 6000 });
    // 第 2 組（1 分）在倒數結束後 0.200 秒按、第 3 組（0 分）在 0.215 秒按（差 0.015 秒）
    await s.phones[1].evaluate((at) => window.__team.pressAt(at), endAt + 200);
    await s.phones[2].evaluate((at) => window.__team.pressAt(at), endAt + 215);
    await s.host.waitForSelector('[data-cmd="buzzJudge"]', { timeout: 9000 });
    const ht = await s.hostTxt(); const m = /順序 (.+?) (?:目前|鏡頭|一眼|元氣|北極|分數|亂猜)/.exec(ht);
    const seq = (/順序 ([^　]+?)(?= [^ →]+　剩| [^ →]+ 剩)/.exec(ht) || [])[1] || ht.slice(ht.indexOf('順序'), ht.indexOf('順序') + 60);
    await s.shot(`亂按21_倒數搶答同時按_主持_${N}組`, s.host); await s.shot(`亂按21_倒數搶答同時按_投影_${N}組`);
    await s.host.click('[data-cmd="buzzJudge"][data-arg="no"]'); await sleep(700);
    const ht2 = await s.hostTxt();
    await s.host.click('[data-cmd="buzzJudge"][data-arg="ok"]'); await sleep(700); await until(s.revealed);
    const b = await s.scores();
    rec('21b', '倒數搶答：第 1 組倒數中太早按；第 2 組（1 分）在倒數結束後 0.200 秒、第 3 組（0 分）在 0.215 秒按（差 0.015 秒）', `主持人手機順序：${seq}；第一個判答錯後換下一組（${(/目前回答.{0,60}/.exec(ht2) || [''])[0].slice(0, 50)}），判答對 → 分數 ${JSON.stringify(a)} → ${JSON.stringify(b)}`, !(await alive(s)), '否（倒數搶答答錯不扣分）', '可以', '規則：差不到 0.03 秒算同時，分數低的先答；太早按排最後');
  } catch (e) { rec('21b', '倒數搶答幾乎同時按', '腳本沒跑完：' + e.message, false, '待確認', '待確認'); await s.shot('亂按21b_失敗'); await s.shot('亂按21b_失敗_主持', s.host); }

  // 8 題目中回選單、跳到別關、再回來
  try {
    if (await s.revealed()) await nextQ(s);
    const a = await s.scores(), q0 = await s.qi();
    await s.key('q', 600); if ((await s.scr()) !== 'menu') await s.key('q', 800);
    const other = (await s.G()).groupRounds.find((k) => k !== rk && /Choice|school1|safety/.test(k));
    await s.proj.click(`[data-play="round:${other}"]`); await until(async () => (await s.scr()) === 'intro'); await s.intoQ();
    await s.choice([2]); const mid = await s.scores();
    await s.key('q', 600); if ((await s.scr()) !== 'menu') await s.key('q', 800);
    const st = await s.proj.evaluate((ks) => ks.map((k) => { const b = document.querySelector(`[data-play="round:${k}"]`); return b ? `${k}：${b.disabled ? '變灰' : '可以選'}｜${b.innerText.replace(/\s+/g, ' ').slice(0, 40)}` : k + '：找不到'; }), [rk, other]);
    await s.shot(`亂按08_跳關後選單_${N}組`);
    await s.proj.click(`[data-play="round:${rk}"]`); await until(async () => (await s.scr()) === 'intro', 5000); await s.intoQ();
    const q1 = await s.qi(), b = await s.scores();
    await rushPlay(s, 3, true); await until(s.revealed); const c = await s.scores();
    rec('08', '題目中按 Q 回選單 → 跳到別關玩 1 題 → 再回選單 → 回原來那關', `別關玩 1 題第 3 組 +${mid[2] - a[2]}；選單上兩關狀態：${st.join('；')}；回原關後從第 ${q1 + 1} 題開始（離開時在第 ${q0 + 1} 題）；分數 ${JSON.stringify(a)} → ${JSON.stringify(b)}`, !(await alive(s)), same(mid, b) ? '否（分數保留）' : '是', c[3] - b[3] === 1 ? '可以' : '有問題');
  } catch (e) { rec('08', '題目中回選單跳別關再回來', '腳本沒跑完：' + e.message, false, '待確認', '待確認'); await s.shot('亂按08_失敗'); }

  // 9 回選題組或選關卡、換另一個題組開始
  try {
    const a = await s.scores();
    await s.key('q', 600); if ((await s.scr()) !== 'menu') await s.key('q', 800);
    await openMore(s); const vis = await s.host.evaluate(() => !document.getElementById('btn-pickedit').hidden);
    if (vis) await s.host.click('#btn-pickedit'); else { await closeMore(s); }
    await sleep(1200);
    const sc1 = await s.scr();
    const g2 = sel.group === 1 ? 2 : 1;
    await s.shot(`亂按09_選題組頁_${N}組`);
    await s.proj.click(`[data-group="${g2}"]`); await until(async () => (await s.scr()) === 'intro', 20000);
    const G = await s.G(), b = await s.scores(), it = (await s.projTxt()).slice(0, 80);
    await s.intoQ(); const cont = (await s.G()).set.round.type === 'choice' ? await contChoice(s) : '進到題目（' + (await s.scr()) + '）';
    rec('09', '比賽中回關卡選單 → 主持人手機「選題組／選關卡」→ 換另一個題組開始', `${vis ? '按鈕有出現' : '按鈕沒出現'}；畫面到 ${sc1}；選第 ${g2 + 1} 個題組後進「${it}」；題組 ${G.groupName}；分數 ${JSON.stringify(a)} → ${JSON.stringify(b)}`, !(await alive(s)), same(a, b) ? '否（分數帶過去）' : '是', cont);
  } catch (e) { rec('09', '換另一個題組開始', '腳本沒跑完：' + e.message, false, '待確認', '待確認'); await s.shot('亂按09_失敗'); await s.shot('亂按09_失敗_主持', s.host); }
  console.log('B 場結束分數', await s.scores(), '程式錯誤', T.errors);
  await s.close();
}

/* ---------- 場次 C：看圖搶答關（開放搶答） ---------- */
async function C() {
  const s = await T.session('C', N);
  await s.toGroup(0); await s.round('logo1');
  const waitOpen = async () => { for (let i = 0; i < 4; i++) { if (await until(async () => ((await s.pstate(0)) || {}).phase === 'open', 2500)) return true; await s.host.keyboard.press('PageDown'); await sleep(600); } return false; };
  // 20 開放 1 秒內搶答又答錯
  try {
    // 先正常玩 1 題（第 4 組搶到答對），下一題才測：先請第 3 組手機盯著，一開放就按
    if (!(await until(async () => ((await s.pstate(0)) || {}).phase === 'open', 4000, 20))) await waitOpen();
    await sleep(1200); await s.phones[3].locator('#big').dispatchEvent('pointerdown');
    await s.host.waitForSelector('[data-cmd="buzzJudge"]', { timeout: 8000 }); await s.host.click('[data-cmd="buzzJudge"][data-arg="ok"]'); await sleep(700); await until(s.revealed);
    const a = await s.scores();
    const watcher = s.phones[2].evaluate(() => new Promise((res) => { const t0 = performance.now(); const iv = setInterval(() => { const S = window.__team.state, b = document.getElementById('big'); if (S && S.kind === 'open' && S.phase === 'open' && b) { clearInterval(iv); b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })); res(Math.round(performance.now() + window.__team.offset - S.openAt)); } else if (performance.now() - t0 > 15000) { clearInterval(iv); res(-1); } }, 10); }));
    await sleep(300); await nextQ(s);
    const lag = await watcher; console.log('第 3 組在開放後', lag, '毫秒按下');
    await s.host.waitForSelector('[data-cmd="buzzJudge"]', { timeout: 8000 });
    const d = await s.phones[2].evaluate(() => { const S = window.__team.state; return S.presses ? null : null; }).catch(() => null);
    const hint = await s.host.evaluate(() => { const b = document.querySelector('[data-cmd="buzzJudge"][data-arg="no"]'); return b ? b.innerText.replace(/\s+/g, ' ') : ''; });
    await s.shot(`亂按20_一秒內搶答_主持_${N}組`, s.host);
    await s.host.click('[data-cmd="buzzJudge"][data-arg="no"]'); await sleep(600);
    const f = await s.flash(), b = await s.scores(), ph = await s.phoneTxt(2);
    await s.shot(`亂按20_一秒內答錯扣分_投影_${N}組`); await s.shot(`亂按20_一秒內答錯扣分_組手機_${N}組`, s.phones[2]);
    // 第 2 組開放超過 1 秒後才按、答錯：不扣
    await sleep(1300);
    await s.phones[1].locator('#big').dispatchEvent('pointerdown');
    await s.host.waitForSelector('[data-cmd="buzzJudge"]', { timeout: 8000 });
    await s.host.click('[data-cmd="buzzJudge"][data-arg="no"]'); await sleep(600);
    const c = await s.scores();
    // 第 1 組按、答對
    await s.phones[0].locator('#big').dispatchEvent('pointerdown');
    await s.host.waitForSelector('[data-cmd="buzzJudge"]', { timeout: 8000 });
    await s.host.click('[data-cmd="buzzJudge"][data-arg="ok"]'); await sleep(700); await until(s.revealed);
    const e = await s.scores();
    rec('20', '看圖搶答：第 3 組一開放就按（1 秒內）又答錯；第 2 組超過 1 秒才按又答錯；第 1 組答對', `第 3 組在開放後 ${lag} 毫秒按下；主持人手機「答錯」鈕寫「${hint}」；判答錯後投影提示「${f}」，第 3 組 ${a[2]} → ${b[2]}；組手機顯示「${ph.slice(0, 60)}」；第 2 組答錯後 ${b[1]} → ${c[1]}（${c[1] === b[1] ? '不扣' : '被扣'}）；第 1 組答對 ${c[0]} → ${e[0]}`, !(await alive(s)), b[2] === a[2] - 1 && c[1] === b[1] && e[0] === c[0] + 1 ? '否（照規則：1 秒內按又答錯扣 1 分）' : '待確認 ' + JSON.stringify([a, b, c, e]), '可以', '規則秒數：1 秒（js/app.js BZ_FAST）');
  } catch (e) { rec('20', '開放 1 秒內搶答又答錯', '腳本沒跑完：' + e.message, false, '待確認', '待確認'); await s.shot('亂按20_失敗'); await s.shot('亂按20_失敗_主持', s.host); }

  // 21a 開放搶答幾乎同時按：分數高的早 0.015 秒
  const simul = async (gapMs, tag) => {
    await nextQ(s); const a = await s.scores();
    if (!(await until(async () => ((await s.pstate(0)) || {}).phase === 'open', 4000, 20))) await waitOpen();
    await sleep(1500);
    const hi = a[0] >= a[2] ? 0 : 2, lo = hi === 0 ? 2 : 0;
    const M = await s.phones[hi].evaluate(() => performance.now() + window.__team.offset);
    await Promise.all([s.phones[hi].evaluate((at) => window.__team.pressAt(at), M - 120), s.phones[lo].evaluate((at) => window.__team.pressAt(at), M - 120 + gapMs)]);
    await s.host.waitForSelector('[data-cmd="buzzJudge"]', { timeout: 9000 });
    const ht = await s.hostTxt(); const seq = ht.slice(ht.indexOf('順序'), ht.indexOf('順序') + 40);
    await s.shot(`亂按21_開放搶答${tag}_主持_${N}組`, s.host); await s.shot(`亂按21_開放搶答${tag}_投影_${N}組`);
    const first = await s.host.evaluate(() => document.querySelector('.cur .n').innerText.replace(/\s+/g, ' '));
    await s.host.click('[data-cmd="buzzJudge"][data-arg="ok"]'); await sleep(700); await until(s.revealed);
    return { a, hi, lo, seq, first, b: await s.scores() };
  };
  try {
    const r1 = await simul(15, '差0.015秒'), r2 = await simul(60, '差0.06秒');
    const nm = (i) => T.NAMES[i];
    rec('21a', '開放搶答幾乎同時按：分數高的組先按，分數低的組晚 0.015 秒；再一題晚 0.06 秒', `差 0.015 秒：分數 ${JSON.stringify(r1.a)}，高分 ${nm(r1.hi)} 先按，主持人手機「${r1.seq}」，先回答的是「${r1.first}」→ ${r1.first.includes(nm(r1.lo)) ? '分數低的先答（照規則）' : '分數高的先答（不照規則）'}；差 0.06 秒：分數 ${JSON.stringify(r2.a)}，先按的是 ${nm(r2.hi)}，先回答的是「${r2.first}」→ ${r2.first.includes(nm(r2.hi)) ? '先按的先答（照規則）' : '不照規則'}`, !(await alive(s)), '否', '可以', '用各組手機頁內建的測試入口指定按下時間（投影時鐘）');
  } catch (e) { rec('21a', '開放搶答幾乎同時按', '腳本沒跑完：' + e.message, false, '待確認', '待確認'); await s.shot('亂按21a_失敗'); await s.shot('亂按21a_失敗_主持', s.host); }
  console.log('C 場結束分數', await s.scores(), '程式錯誤', T.errors);
  await s.close();
}

/* ---------- 場次 D：投影頁重新整理 ---------- */
async function D() {
  const s = await T.session('D', N);
  await s.toGroup(0); await s.round('coldChoice1');
  await s.choice([0, 1]); await nextQ(s);
  try {
    const a = await s.scores(), q0 = await s.qi();
    const t0 = Date.now();
    await s.proj.reload(); await s.proj.waitForSelector('[data-act="start"]'); await T.lib.opened(s.proj);
    const btns = await s.proj.evaluate(() => [...document.querySelectorAll('[data-act]')].filter((b) => b.offsetParent).map((b) => b.innerText.replace(/\s+/g, ' ')));
    await s.shot(`亂按15_投影重整後開始頁_${N}組`);
    await s.proj.click('[data-act="resume"]'); await sleep(1200);
    const sc = await s.scr(), q1 = await s.qi(), b = await s.scores();
    // 馬上出題：連玩 3 題，每題記幾組按得到
    const got = [];
    for (let r = 0; r < 3; r++) {
      if (await s.revealed()) await nextQ(s);
      const before = await s.scores();
      await s.countdown();
      const tOpen = Date.now() - t0;
      await sleep(600);
      const k = await s.ansIdx();
      await Promise.all(s.phones.map((p) => p.locator(`[data-k="${k}"]`).dispatchEvent('pointerdown').catch(() => {})));
      await sleep(400);
      const picked = await Promise.all(s.phones.map((p) => p.evaluate(() => window.__team.mine.pick >= 0)));
      const sts = await Promise.all(s.phones.map((p) => p.evaluate(() => document.getElementById('st').textContent)));
      if (r === 0) await s.shot(`亂按15_重整後第一題_組手機_${N}組`, s.phones[0]);
      await until(s.revealed, 12000); await sleep(400);
      const after = await s.scores();
      got.push({ 重整後幾秒開始作答: +(tOpen / 1000).toFixed(1), 按得到的組數: picked.filter(Boolean).length, 加到分的組數: after.filter((v, i) => v === before[i] + 1).length, 手機狀態: [...new Set(sts)].join('／') });
    }
    const okAll = got.every((g) => g.按得到的組數 === N && g.加到分的組數 === N);
    rec('15', '題目進行中投影頁重新整理 → 按「繼續上次的比賽」→ 馬上連出 3 題', `開始頁按鈕：${btns.join('｜')}；續玩後畫面 ${sc}、第 ${q1 + 1} 題（原本第 ${q0 + 1} 題）、分數 ${JSON.stringify(b)}（原本 ${JSON.stringify(a)}）；之後 3 題：${got.map((g) => `重整後 ${g.重整後幾秒開始作答} 秒出題→${g.按得到的組數}／${N} 組按得到、${g.加到分的組數} 組加分`).join('；')}`, !(await alive(s)), same(a, b) ? '否' : '是', okAll ? `可以（重整後第一題 ${N} 組就都能作答）` : '有問題：有組按不了', JSON.stringify(got));
  } catch (e) { rec('15', '投影頁重新整理', '腳本沒跑完：' + e.message, false, '待確認', '待確認'); await s.shot('亂按15_失敗'); await s.shot('亂按15_失敗_主持', s.host); }
  console.log('D 場結束分數', await s.scores(), '程式錯誤', T.errors);
  await s.close();
}

/* ---------- 場次 E：電腦多開一個投影頁 ---------- */
async function E() {
  const s = await T.session('E', N);
  await s.toGroup(0); await s.round('coldChoice1');
  await s.choice([0, 1]); await nextQ(s);
  try {
    const a = await s.scores(), q0 = await s.qi(), h0 = (await s.hostTxt()).slice(0, 60);
    const p2 = await s.mk(1920, 1080, '第二個投影頁'); await p2.goto(T.BASE + 'index.html'); await sleep(5000);
    const role2 = await p2.evaluate(() => document.getElementById('stage').dataset.role), t2 = await p2.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 160));
    await p2.screenshot({ path: path.join(T.TMP, `亂按18_第二個投影頁_${N}組.png`) });
    const role1 = await s.proj.evaluate(() => document.getElementById('stage').dataset.role), h1 = (await s.hostTxt()).slice(0, 60);
    const open = await Promise.all(s.phones.map((p) => p.evaluate(() => window.__team.open && document.getElementById('st').textContent)));
    await s.shot(`亂按18_多開時主持人手機_${N}組`, s.host); await s.shot(`亂按18_多開時原投影_${N}組`);
    // 在第二個頁面亂按鍵盤
    for (const k of ['Enter', 'ArrowRight', 'ArrowRight', ' ']) { await p2.keyboard.press(k); await sleep(200); }
    await sleep(800);
    const q1 = await s.qi(), sc1 = await s.scr();
    const cont1 = await contChoice(s);   // 第二頁還開著就繼續玩
    await p2.close(); await sleep(1500);
    const cont2 = await contChoice(s);
    rec('18', '比賽中電腦多開一個投影頁（同網址），在新頁面亂按 Enter、→、空白鍵，再關掉', `新頁面狀態：${role2}，畫面寫「${t2}」；原投影狀態 ${role1}、還在第 ${q1 + 1} 題（${sc1}）；主持人手機 前「${h0}」後「${h1}」；各組手機：${[...new Set(open.map(String))].join('／')}`, !(await alive(s)), same(a, await s.scores().then((v) => v.map((x, i) => (i === 0 ? x - 2 : x)))) ? "否" : "待確認", `新頁還開著時：${cont1}；關掉後：${cont2}`);
  } catch (e) { rec('18', '電腦多開一個投影頁', '腳本沒跑完：' + e.message, false, '待確認', '待確認'); await s.shot('亂按18_失敗'); await s.shot('亂按18_失敗_主持', s.host); }
  console.log('E 場結束分數', await s.scores(), '程式錯誤', T.errors);
  await s.close();
}

/* ---------- 場次 F：連線程式關掉 8 秒再重開（只關自己開的那一個） ---------- */
async function F() {
  const pidFile = process.env.SERVER_PIDFILE, logFile = process.env.SERVER_LOG;
  if (!pidFile || !logFile) { console.log('F 場要給 SERVER_PIDFILE、SERVER_LOG'); return; }
  const s = await T.session('F', N);
  await s.toGroup(0); await s.round('coldChoice1');
  await s.choice([0, 1]); await nextQ(s);
  try {
    const a = await s.scores(), q0 = await s.qi();
    const key0 = (/連線密碼：(\d+)/.exec(fs.readFileSync(logFile, 'utf8')) || [])[1];
    const pid = +fs.readFileSync(pidFile, 'utf8').trim();
    process.kill(pid); const t0 = Date.now();
    await sleep(3000);
    const off = await Promise.all(s.phones.map((p) => p.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 40))));
    await s.shot(`亂按19_連線程式關掉_組手機_${N}組`, s.phones[0]);
    await sleep(5000);
    const out = fs.openSync(logFile, 'w');
    const child = cp.spawn('python3', ['-I', 'server/chill_server.py', '--no-browser', '--ip', '127.0.0.1'], { cwd: T.ROOT, detached: true, stdio: ['ignore', out, out] });
    child.unref(); fs.writeFileSync(pidFile, String(child.pid));
    await sleep(3000);
    const log = fs.readFileSync(logFile, 'utf8'), key1 = (/連線密碼：(\d+)/.exec(log) || [])[1], port = (/localhost:(\d+)/.exec(log) || [])[1];
    const tR = Date.now();
    const back = await until(async () => (await Promise.all(s.phones.map((p) => p.evaluate(() => window.__team.open && document.getElementById('st').textContent === '已連線').catch(() => false)))).every(Boolean), 45000, 500);
    const sec = ((Date.now() - tR) / 1000).toFixed(0);
    const hostBack = await until(async () => /第 \d+ 題/.test(await s.hostTxt()), 20000, 500);
    const b = await s.scores(), q1 = await s.qi();
    const cont = back ? await contChoice(s) : '各組手機沒有全部連回';
    rec('19', '比賽中把連線程式關掉 8 秒再重開', `關掉時各組手機顯示「${off[0]}」；重開後埠號 ${port}、連線密碼 ${key0} → ${key1}；重開後約 ${sec} 秒內 ${N} 支各組手機${back ? '全部自動連回' : '沒有全部連回'}，主持人手機${hostBack ? '回到題目' : '沒回來'}；題目第 ${q0 + 1} → ${q1 + 1} 題、分數 ${JSON.stringify(a)} → ${JSON.stringify(b)}`, !(await alive(s)), same(a, b) ? '否' : '是', cont);
  } catch (e) { rec('19', '連線程式關掉再重開', '腳本沒跑完：' + e.message, false, '待確認', '待確認'); await s.shot('亂按19_失敗'); }
  await s.close();
}

(async () => {
  const all = { A, B, C, D, E, F, G: G10 };
  for (const k of want) { console.log(`\n================ 場次 ${k}（${N} 組）================`); try { await all[k](); } catch (e) { console.error('場次 ' + k + ' 中斷：', e); } T.errors.length = 0; }
  await T.close();
})();
