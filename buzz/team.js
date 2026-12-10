/* 搶答原型：組別手機頁 */
(function () {
  const $ = (s) => document.querySelector(s);
  const KEY = 'buzz.team', CID = 'buzz.cid';
  const ls = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
  const cid = (() => { let c = null; try { c = sessionStorage.getItem(CID); } catch (e) {} if (!c) { c = Math.random().toString(36).slice(2, 8); try { sessionStorage.setItem(CID, c); } catch (e) {} } return c; })();
  const valid = (v) => { v = Number(v); return v >= 1 && v <= 6 ? v : 0; };
  let team = valid(new URLSearchParams(location.search).get('team')) || valid(ls.get(KEY));
  if (team) ls.set(KEY, team);
  let round = 0, locked = null, sent = false, lastScreen = 0, ready = false;
  const dbg = window.__team = { get team() { return team; }, get locked() { return locked; }, get round() { return round; }, press: () => press(), msgs: [], get net() { return net; } };

  const net = BuzzNet({
    role: 'buzz-team',
    onOpen: () => { ready = false; hello(); draw(); },
    onStatus: () => draw(),
    onMsg,
  });
  const hello = () => team && net.send({ from: 'team', type: 'hello', team, cid });
  setInterval(() => { if (team) net.send({ from: 'team', type: 'ping', team, cid }); if (net.status === 'on' && net.silent() > 15000) net.reconnect(); draw(); }, 2000);

  function onMsg(m) {
    if (m.from !== 'screen') return;
    dbg.msgs.push(m.type);
    lastScreen = Date.now();
    if (m.type === 'state') {
      ready = true; round = m.round;
      const was = !!locked;
      locked = m.locked || null;
      if (!was && locked) buzzFeel();
    } else if (m.type === 'locked') {
      ready = true; round = m.round; locked = { team: m.team, cid: m.cid, buzzTs: m.buzzTs, ts: m.ts }; buzzFeel();
    } else if (m.type === 'reopen') {
      ready = true; round = m.round; locked = null; sent = false;
    }
    draw();
  }
  const buzz = (p) => { try { if (navigator.vibrate && navigator.userActivation && navigator.userActivation.hasBeenActive) navigator.vibrate(p); } catch (e) {} };   // 震動：沒點過畫面前瀏覽器不准
  function buzzFeel() { buzz(locked && locked.team === team ? [60, 40, 60] : 30); }

  function press() {
    if (!team || !ready || locked || sent || net.status !== 'on') return;
    if (net.send({ from: 'team', type: 'buzz', team, cid, round })) { sent = true; buzz(40); draw(); setTimeout(() => { if (sent && !locked) { sent = false; draw(); } }, 2500); }
  }
  $('#big').addEventListener('pointerdown', (e) => { e.preventDefault(); press(); });
  $('#big').addEventListener('keydown', (e) => { if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); press(); } });

  function draw() {
    const on = net.status === 'on', screenOk = Date.now() - lastScreen < 7000;
    const n = $('#net');
    n.className = 'net ' + (on ? (screenOk || !ready ? 'on' : 'off') : 'off');
    n.textContent = on ? (ready && !screenOk ? '● 已連線（投影沒回應）' : '● 已連線') : '● 重新連線中…';
    $('#name').textContent = team ? `第 ${team} 組` : '請選組別';
    const big = $('#big'), msg = $('#msg'), sub = $('#sub');
    big.className = '';
    let enabled = false, text = '搶答', m = '', s = '';
    if (!team) { m = '請先選你們是第幾組'; }
    else if (!on) { m = '連線中斷，自動重連中…'; s = net.fails >= 3 ? '連不上：確認手機與電腦在同一個 Wi-Fi，網址有帶 k= 密碼' : '組別已記住，連上後自動恢復'; }
    else if (!ready) { m = '同步目前狀態中…'; }
    else if (locked) {
      if (locked.team === team) { text = '你們先答！'; big.className = 'mine'; m = '你們先答！'; s = '請在投影畫面前舉手回答'; }
      else { m = `${locked.team} 組先按了`; s = '等主持人重新開放'; }
    } else if (sent) { m = '已送出，等待確認…'; }
    else { enabled = true; m = '按下去搶答！'; s = '看到題目再按'; }
    big.textContent = text; big.disabled = !enabled;
    msg.textContent = (locked && locked.team === team) ? '' : m; sub.textContent = s;
  }
  // 選組別
  const grid = $('#grid');
  for (let t = 1; t <= 6; t++) { const b = document.createElement('button'); b.type = 'button'; b.textContent = `${t} 組`; b.onclick = () => { team = t; ls.set(KEY, t); $('#pick').hidden = true; hello(); draw(); }; grid.appendChild(b); }
  const openPick = () => { $('#cancel').hidden = !team; $('#pick').hidden = false; };
  $('#sw').onclick = openPick; $('#cancel').onclick = () => { $('#pick').hidden = true; };
  if (!team) openPick();
  draw();
})();
