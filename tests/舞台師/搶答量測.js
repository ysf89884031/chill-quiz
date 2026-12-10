// 搶答原型量測：連線數 × 延遲 × 同時搶答 × 斷線重連 × 連線程式資源
// 先啟動連線程式：python3 -I server/chill_server.py --no-browser --ip 127.0.0.2
// 執行：NODE_PATH=/opt/node22/lib/node_modules node tests/舞台師/搶答量測.js [連接埠=8800] [連線數清單=4,6,20,40,80,100,200] [每種回合數=30]
// 投影端用真的 buzz/screen.html（無頭 Chrome），組別／主持人用 Node 內建 WebSocket 模擬（跟 buzz/team.js 同一套訊息）。
// 輸出只寫到 inbox/產出/2026-12-10_浮誇舞台師_搶答原型/量測資料.json
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const PORT = process.argv[2] || '8800';
const NS = (process.argv[3] || '4,6,20,40,80,100,200').split(',').map(Number);
const ROUNDS = Number(process.argv[4] || 30);
const OUT = path.join(__dirname, '../../inbox/產出/2026-12-10_浮誇舞台師_搶答原型/量測資料.json');
const wall = () => performance.timeOrigin + performance.now();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const stat = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const r = (v) => Math.round(v * 10) / 10; return { n: s.length, 平均: r(s.reduce((x, y) => x + y, 0) / s.length), 中位數: r(s[s.length >> 1]), 最大: r(s[s.length - 1]), p95: r(s[Math.min(s.length - 1, Math.floor(s.length * 0.95))]) }; };

const pid = execSync(`pgrep -f "chill_server.py" | head -1`).toString().trim();
const proc = () => {
  const st = fs.readFileSync(`/proc/${pid}/stat`, 'utf8').split(') ')[1].split(' ');
  const status = fs.readFileSync(`/proc/${pid}/status`, 'utf8');
  return { cpu: (Number(st[11]) + Number(st[12])) / 100, rssMB: Number(/VmRSS:\s+(\d+)/.exec(status)[1]) / 1024, threads: Number(/Threads:\s+(\d+)/.exec(status)[1]) };
};

class C {
  constructor(i, team) { this.i = i; this.team = team; this.cid = 'c' + i + Math.random().toString(36).slice(2, 5); this.ws = null; this.round = 0; this.locked = null; this.online = []; this.lockRx = {}; this.lockCount = {}; this.stateRx = 0; this.ping = null; }
  // 跟 buzz/net.js 一樣：連不上就隔一下再試（每次最多等 4 秒），最多試 6 次；記錄試了幾次
  async connect() {
    this.t0 = wall(); this.attempts = 0;
    for (let a = 0; a < 6; a++) {
      this.attempts++;
      try { await this.once(4000); return; } catch (e) { try { this.ws.close(); } catch (x) {} await sleep(500); }
    }
    throw new Error('試 6 次都連不上');
  }
  once(limit) {
    return new Promise((res, rej) => {
      const ws = (this.ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws?role=${this.team ? 'buzz-team' : 'buzz-host'}`));
      let done = false;
      ws.onopen = () => { this.send({ type: 'hello' }); this.ping = setInterval(() => this.send({ type: 'ping' }), 2000); };
      ws.onmessage = (e) => {
        const rx = wall(); let m; try { m = JSON.parse(e.data); } catch (x) { return; }
        if (m.app !== 'buzz' || m.from !== 'screen') return;
        if (m.type === 'state') { this.round = m.round; this.locked = m.locked; this.online = m.online; this.stateRx = rx; if (!done) { done = true; this.syncMs = rx - this.t0; res(); } }
        else if (m.type === 'locked') { this.lockRx[m.round] = rx; this.lockCount[m.round] = (this.lockCount[m.round] || 0) + 1; this.locked = { team: m.team }; this.lockedRound = m.round; }
        else if (m.type === 'reopen') { this.round = m.round; this.locked = null; }
      };
      ws.onclose = () => { clearInterval(this.ping); if (!done) { done = true; rej(new Error('關閉')); } };
      ws.onerror = () => { if (!done) { done = true; rej(new Error('連不上')); } };
      setTimeout(() => { if (!done) { done = true; rej(new Error('逾時')); } }, limit);
    });
  }
  send(m) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(Object.assign({ app: 'buzz', from: this.team ? 'team' : 'host', team: this.team, cid: this.cid, ts: Date.now() }, m))); }
  close() { clearInterval(this.ping); try { this.ws.close(); } catch (e) {} }
}
const until = async (fn, ms) => { const t = Date.now(); while (Date.now() - t < ms) { if (fn()) return true; await sleep(2); } return fn(); };
const pick = (arr, k) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, k); };

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(`http://localhost:${PORT}/buzz/screen.html`);
  await sleep(800);
  const result = { 環境: { 時間: new Date().toISOString(), 核心: execSync('uname -r').toString().trim(), 處理器數: require('os').cpus().length, 回合數: ROUNDS, 連線程式PID: pid }, 各連線數: {} };
  const host = new C(0, 0); await host.connect();
  const screenRound = () => page.evaluate(() => window.__buzz.round);
  const reopen = async (all) => { const r = await screenRound(); host.send({ type: 'reopen' }); await until(() => all.every((c) => c.round === r + 1) && host.round === r + 1, 3000); return r + 1; };

  for (const N of NS) {
    console.log(`\n=== ${N} 個組別連線 ===`);
    const R = { 連線數: N };
    const cpu0 = proc(); let peakThreads = cpu0.threads, peakRss = cpu0.rssMB;
    const sampler = setInterval(() => { try { const p = proc(); peakThreads = Math.max(peakThreads, p.threads); peakRss = Math.max(peakRss, p.rssMB); } catch (e) {} }, 300);
    const t0 = wall();
    const cs = []; for (let i = 0; i < N; i++) cs.push(new C(i + 1, i + 1));
    const failed = [];
    await Promise.all(cs.map((c) => c.connect().catch((e) => failed.push(c.i + ':' + e.message))));
    R.連線建立 = { 全部同步花費ms: Math.round(wall() - t0), 失敗: failed, 每台同步ms: stat(cs.map((c) => c.syncMs).filter(Boolean)), 需要重試的台數: cs.filter((c) => c.attempts > 1).length, 最多試了幾次: Math.max(...cs.map((c) => c.attempts)) };
    await sleep(500);
    await page.evaluate(() => { window.__buzz.log.length = 0; });
    await reopen(cs);   // 對齊題號

    // 1) 延遲（單一搶答 → 投影 / 其他連線收到 locked）
    const toScreen = [], toOthers = [], toLast = [], roundTrip = [], lockedWrong = [];
    for (let k = 0; k < ROUNDS; k++) {
      const r = await screenRound(), s = cs[Math.floor(Math.random() * N)];
      const tS = wall(); s.send({ type: 'buzz', round: r });
      const okAll = await until(() => cs.every((c) => c.lockRx[r]), 3000);
      if (!okAll) lockedWrong.push({ 回合: k, 說明: '3 秒內有連線沒收到 locked' });
      const rxs = cs.filter((c) => c !== s && c.lockRx[r]).map((c) => c.lockRx[r] - tS);
      toOthers.push(...rxs); if (rxs.length) toLast.push(Math.max(...rxs)); if (s.lockRx[r]) roundTrip.push(s.lockRx[r] - tS);
      const log = await page.evaluate((r) => window.__buzz.log.filter((x) => x.ev === 'locked' && x.round === r), r);
      if (log.length === 1) toScreen.push(log[0].rx - tS); else lockedWrong.push({ 回合: k, 說明: '投影鎖定次數 ' + log.length });
      await reopen(cs);
    }
    R.延遲ms = { 搶答到投影收到: stat(toScreen), 搶答到其他連線收到locked_每台樣本: stat(toOthers), 搶答到最後一台收到locked_每回合: stat(toLast), 按的那台自己收到locked: stat(roundTrip), 異常: lockedWrong };

    // 2) 同時搶答
    const exact = [], bad = [], winners = {};
    for (let k = 0; k < ROUNDS; k++) {
      const r = await screenRound();
      for (const c of cs) c.send({ type: 'buzz', round: r });   // 同一個事件迴圈週期內全部送出
      await sleep(Math.max(400, N * 4));
      const log = await page.evaluate((r) => window.__buzz.log.filter((x) => x.round === r || x.ev === 'ignored').slice(-(0)), r);
      const sc = await page.evaluate(() => ({ lock: window.__buzz.lock, ignored: window.__buzz.ignored }));
      const counts = cs.map((c) => c.lockCount[r] || 0), teams = new Set(cs.map((c) => (c.locked && c.lockedRound === r ? c.locked.team : null)));
      const good = sc.lock && counts.every((x) => x === 1) && teams.size === 1 && [...teams][0] === sc.lock.team;
      if (good) { exact.push(1); winners[sc.lock.team] = (winners[sc.lock.team] || 0) + 1; } else bad.push({ 回合: k, 投影鎖定: sc.lock && sc.lock.team, 各連線收到次數分布: counts.reduce((a, x) => ((a[x] = (a[x] || 0) + 1), a), {}), 連線看到的組別: [...teams] });
      await reopen(cs);
    }
    const w = Object.entries(winners).sort((a, b) => b[1] - a[1]);
    R.同時搶答 = { 回合數: ROUNDS, 剛好鎖定一組且全員一致: exact.length, 比例: Math.round((exact.length / ROUNDS) * 1000) / 10 + '%', 異常: bad, 得勝組別數: w.length, 最常得勝: w.slice(0, 3).map(([t, n]) => `${t}組×${n}`) };

    // 3) 斷線重連（隨機斷 1/5；奇數回合在斷線期間重新開放並由別人先按，檢查回來後同步的是新狀態）
    const REP = Math.min(ROUNDS, 10), back = [], recOk = [], recBad = [], onlineOk = [];
    for (let k = 0; k < REP; k++) {
      let r = await screenRound();
      const first = cs[0]; first.send({ type: 'buzz', round: r }); await until(() => cs.every((c) => c.lockRx[r]), 3000);
      const victims = pick(cs.slice(1), Math.max(1, Math.round(N / 5)));
      victims.forEach((c) => c.close()); await sleep(200);
      const alive = cs.filter((c) => !victims.includes(c));
      if (k % 2) { r = await reopen(alive); const b = alive[alive.length - 1]; b.send({ type: 'buzz', round: r }); await until(() => alive.every((c) => c.lockRx[r]), 3000); }
      const tR = wall();
      await Promise.all(victims.map((c) => c.connect().catch(() => {})));
      const sc = await page.evaluate(() => ({ round: window.__buzz.round, lock: window.__buzz.lock }));
      for (const c of victims) {
        back.push(c.stateRx - tR);
        const good = c.team && c.round === sc.round && ((c.locked && c.locked.team) || null) === (sc.lock ? sc.lock.team : null);
        (good ? recOk : recBad).push(good ? 1 : { 回合: k, 組: c.team, 看到題號: c.round, 看到鎖定: c.locked && c.locked.team, 實際: sc.lock && sc.lock.team });
        onlineOk.push(c.online.includes(c.team) ? 1 : 0);
      }
      await reopen(cs);
    }
    R.斷線重連 = { 回合數: REP, 每回合斷線台數: Math.max(1, Math.round(N / 5)), 重連到收到狀態ms: stat(back), 組別與鎖定狀態同步正確: `${recOk.length}/${recOk.length + recBad.length}`, 投影狀態列表含該組: `${onlineOk.filter(Boolean).length}/${onlineOk.length}`, 異常: recBad };

    // 4) 投影發現離線要多久（只量 N=6、40，各 3 次；等於組別手機每 2 秒的訊號逾時）
    if (N === 6 || N === 40) {
      const det = [];
      for (let k = 0; k < 3; k++) {
        const v = pick(cs.slice(1), 1)[0]; const obs = cs[0];
        v.close(); const t = wall();
        const okd = await until(() => !obs.online.includes(v.team), 15000);
        det.push(okd ? wall() - t : null);
        await v.connect();
      }
      R.投影發現組別離線ms = det;
    }
    clearInterval(sampler);
    const cpu1 = proc();
    R.連線程式資源 = { 這一段CPU秒: Math.round((cpu1.cpu - cpu0.cpu) * 100) / 100, 目前記憶體MB: Math.round(cpu1.rssMB * 10) / 10, 記憶體尖峰MB: Math.round(peakRss * 10) / 10, 執行緒數_開始: cpu0.threads, 執行緒數_尖峰: peakThreads, 執行緒數_結束前: cpu1.threads };
    result.各連線數[N] = R;
    console.log(JSON.stringify(R, null, 1).slice(0, 2500));
    cs.forEach((c) => c.close());
    await sleep(1500);
  }
  result.頁面錯誤 = errs;
  host.close(); await browser.close();
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(result, null, 1));
  console.log('已寫入', OUT);
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(2); });
