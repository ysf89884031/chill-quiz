// 搶答原型：只連線、每 2 秒送一次「我還在」訊號（跟 buzz/team.js 一樣），量連線程式 20 秒內的 CPU 與記憶體、執行緒數。
// 執行：NODE_PATH=/opt/node22/lib/node_modules node tests/舞台師/搶答閒置負載.js [連接埠=8800] [連線數清單=20,40,80,100,200] [秒數=20]
// 結果印在畫面上，最後一行 JSON: 開頭是原始數據。程序只取真正的 python 連線程式；抓不到或數值失真會報錯結束。
const fs = require('fs'); const { execSync } = require('child_process');
const PORT = process.argv[2] || '8800', NS = (process.argv[3] || '20,40,80,100,200').split(',').map(Number), SEC = Number(process.argv[4] || 20);
// 只取真正的 python 連線程式：逐一讀 /proc/*/cmdline，第一段要是 python、其中一段以 chill_server.py 結尾（不會抓到外層 shell）
const cands = fs.readdirSync('/proc').filter((d) => /^\d+$/.test(d)).filter((d) => { try { const a = fs.readFileSync(`/proc/${d}/cmdline`, 'utf8').split('\0'); return /(^|\/)python[\d.]*$/.test(a[0]) && a.slice(1).some((x) => /chill_server\.py$/.test(x)); } catch (e) { return false; } });
if (cands.length !== 1) { console.error(`錯誤：找到 ${cands.length} 個連線程式程序（${cands.join(',')}），需要剛好 1 個；請只開一個 chill_server.py`); process.exit(2); }
const pid = cands[0];
const proc = () => { const st = fs.readFileSync(`/proc/${pid}/stat`, 'utf8').split(') ')[1].split(' '); return { cpu: (+st[11] + +st[12]) / 100, rss: +/VmRSS:\s+(\d+)/.exec(fs.readFileSync(`/proc/${pid}/status`, 'utf8'))[1] / 1024, th: +/Threads:\s+(\d+)/.exec(fs.readFileSync(`/proc/${pid}/status`, 'utf8'))[1] }; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const RESULTS = [];
(async () => {
  for (const N of NS) {
    const ws = []; let rx = 0;
    for (let i = 0; i < N; i++) { const w = new WebSocket(`ws://127.0.0.1:${PORT}/ws?role=buzz-team`); w.onmessage = () => { rx++; }; w.onopen = () => { w.timer = setInterval(() => w.send(JSON.stringify({ app: 'buzz', from: 'team', type: 'ping', team: i + 1 })), 2000); }; ws.push(w); }
    await sleep(8000);
    const open = ws.filter((w) => w.readyState === 1).length, a = proc(), c0 = process.cpuUsage(); rx = 0;
    // 量測期間每秒數一次「實際連上」，取平均當分母（連線可能還在陸續連上或被擋掉）
    const samples = [open]; for (let k = 0; k < SEC; k++) { await sleep(1000); samples.push(ws.filter((w) => w.readyState === 1).length); }
    const openEnd = samples[samples.length - 1], openAvg = samples.reduce((x, y) => x + y, 0) / samples.length;
    const b = proc(), c1 = process.cpuUsage(c0);
    const cpuPct = ((b.cpu - a.cpu) / SEC) * 100, selfPct = ((c1.user + c1.system) / 1e6 / SEC) * 100;
    // 失真檢查：連上的連線一直有 ping，CPU 不可能剛好 0；執行緒數也不該少於連上的連線數
    if (open === 0 || cpuPct <= 0 || cpuPct > 100 || b.th < open) { console.error(`錯誤：數值失真（連上 ${open}、CPU ${cpuPct.toFixed(2)}%、執行緒 ${b.th}、PID ${pid}），不採用`); process.exit(3); }
    const per = rx / openAvg / SEC;
    RESULTS.push({ 連線數: N, 實際連上_量測開始時: open, 實際連上_量測結束時: openEnd, 實際連上_量測期間平均: +openAvg.toFixed(1), CPU百分比: +cpuPct.toFixed(2), 記憶體MB: +b.rss.toFixed(1), 執行緒: b.th, 每條連線每秒收到則數_以平均連上數計算: +per.toFixed(1), 測試程式自身CPU百分比: +selfPct.toFixed(1), 秒數: SEC, PID: +pid });
    console.log(`連線數 ${N}（量測開始時連上 ${open}、結束時 ${openEnd}、期間平均 ${openAvg.toFixed(1)}）：連線程式 CPU ${(((b.cpu - a.cpu) / SEC) * 100).toFixed(1)}%（單核心）　記憶體 ${b.rss.toFixed(1)} MB　執行緒 ${b.th}　每條連線每秒收 ${per.toFixed(1)} 則（分母＝期間平均連上數）（測試程式本身 CPU ${(((c1.user + c1.system) / 1e6 / SEC) * 100).toFixed(1)}%）`);
    ws.forEach((w) => { clearInterval(w.timer); w.close(); }); await sleep(2500);
  }
  console.log('JSON:' + JSON.stringify(RESULTS));
  process.exit(0);
})();
