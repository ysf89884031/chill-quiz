// 亂按測試 19 的補測：手機「不是」從這台電腦連（走區網位址、網址帶連線密碼，跟真手機一樣）時，連線程式關掉再開會怎樣。
// 12-25 與這次的 19 都是同一台電腦上的模擬手機（本機連線不檢查密碼），所以另外用區網位址再測一次。
// 用法：SERVER_PIDFILE=… SERVER_LOG=… LAN=192.0.2.2 PORT=<自己的連線程式埠> node 20_連線程式重開_區網手機.js
const T = require('./20_共用');
const fs = require('fs'), path = require('path'), cp = require('child_process');
const { sleep, until } = T;
const out = []; const log = (...a) => { console.log(...a); out.push(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ')); };
(async () => {
  const pidFile = process.env.SERVER_PIDFILE, logFile = process.env.SERVER_LOG, LAN = process.env.LAN, port = process.env.PORT;
  const key0 = (/連線密碼：(\d+)/.exec(fs.readFileSync(logFile, 'utf8')) || [])[1];
  const lan = (page, key, extra = '') => `http://${LAN}:${port}/${page}?k=${key}${extra}`;
  const s = await T.session('區網', 0);
  // 主持人手機也改走區網位址
  await s.host.goto(lan('presenter.html', key0)); await sleep(1500);
  log('主持人手機（區網位址＋密碼）：', (await s.hostTxt()).slice(0, 80));
  await s.host.click('[data-cmd="next"]'); await until(async () => (await s.scr()) === 'teams');
  for (let i = 0; i < 4; i++) { const p = await s.mk(390, 844, '區網組' + (i + 1)); await p.goto(lan('team.html', key0)); await p.waitForSelector(`[data-t="${i}"]`, { timeout: 10000 }); await p.click(`[data-t="${i}"]`); await sleep(400); s.phones.push(p); }
  await until(async () => (await s.proj.$$('.team-input')).length === 4, 12000); await sleep(1200);
  await s.key('Enter'); await until(async () => (await s.scr()) === 'pick'); await sleep(500);
  await s.proj.click('[data-group="0"]'); await until(async () => (await s.scr()) === 'intro', 20000); await s.round('coldChoice1');
  await s.choice([0, 1]); log('重開前：第 1 題玩完，分數', await s.scores(), '；各組手機', await Promise.all(s.phones.map((p) => p.evaluate(() => document.getElementById('st').textContent))));
  // 錯的密碼連不連得上（確認區網手機真的有檢查密碼）
  const bad = await s.mk(390, 844, '錯密碼'); await bad.goto(lan('team.html', '0000')); await sleep(4000);
  log('對照：區網位址＋錯的密碼開各組手機頁：', (await bad.evaluate(() => document.body.innerText.replace(/\s+/g, ' '))).slice(0, 80)); await bad.close();
  // 關掉 8 秒再重開
  const pid = +fs.readFileSync(pidFile, 'utf8').trim(); process.kill(pid); await sleep(8000);
  const o = fs.openSync(logFile, 'w');
  const child = cp.spawn('python3', ['-I', 'server/chill_server.py', '--no-browser', '--ip', '127.0.0.1'], { cwd: T.ROOT, detached: true, stdio: ['ignore', o, o] }); child.unref(); fs.writeFileSync(pidFile, String(child.pid));
  await sleep(3000);
  const lg = fs.readFileSync(logFile, 'utf8'), key1 = (/連線密碼：(\d+)/.exec(lg) || [])[1], port1 = (/localhost:(\d+)/.exec(lg) || [])[1];
  log(`連線程式重開：埠號 ${port1}，連線密碼 ${key0} → ${key1}`);
  const seen = [];
  for (let t = 5; t <= 45; t += 10) { await sleep(t === 5 ? 2000 : 10000); seen.push(`重開後 ${t} 秒：各組手機 ` + (await Promise.all(s.phones.map((p) => p.evaluate(() => document.getElementById('st').textContent + '／' + (document.querySelector('.big1') || {}).textContent)))).join('、') + `；主持人手機「${(await s.hostTxt()).slice(0, 50)}」`); }
  seen.forEach((x) => log('   ' + x));
  await s.shot('區網_重開後45秒_組手機', s.phones[0]); await s.shot('區網_重開後45秒_主持人手機', s.host); await s.shot('區網_重開後45秒_投影');
  await s.keep('T22_連線程式重開後_真手機網址的各組手機連不回來', s.phones[0]);
  log('投影畫面：', (await s.projTxt()).slice(0, 120), '｜分數', await s.scores(), '｜第', (await s.qi()) + 1, '題');
  // 手機重新整理（同一個舊網址）
  await s.phones[0].reload(); await sleep(5000);
  log('第 1 組手機重新整理（網址還是舊密碼）後：', (await s.phones[0].evaluate(() => document.body.innerText.replace(/\s+/g, ' '))).slice(0, 80));
  // 用新密碼的網址（＝重新掃投影上的 QR）
  await s.phones[0].goto(lan('team.html', key1)); await sleep(4000);
  log('第 1 組手機改開新密碼的網址（＝重新掃 QR）後：', (await s.phones[0].evaluate(() => document.body.innerText.replace(/\s+/g, ' '))).slice(0, 80));
  await s.host.goto(lan('presenter.html', key1)); await sleep(3000);
  log('主持人手機改開新密碼的網址後：', (await s.hostTxt()).slice(0, 80));
  // 投影上怎麼再秀 QR：主持人手機 ⚙ 更多 → 再秀 QR
  await s.host.click('#btn-more').catch(() => {}); await sleep(400); await s.host.click('#btn-qr').catch(() => {}); await sleep(1200);
  await s.shot('區網_再秀QR_投影'); log('按「再秀 QR」後投影：', (await s.proj.evaluate(() => document.body.innerText.replace(/\s+/g, ' '))).slice(0, 200));
  log('程式錯誤：', T.errors);
  fs.writeFileSync(path.join(__dirname, '..', '資料', '連線程式重開_區網手機_實測紀錄.txt'), out.join('\n'));
  await s.close(); await T.close();
})().catch((e) => { console.error(e); fs.writeFileSync(path.join(__dirname, '..', '資料', '連線程式重開_區網手機_實測紀錄.txt'), out.join('\n')); process.exit(2); });
