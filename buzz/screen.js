/* 搶答原型：投影畫面。以「收到的第一個搶答」為準鎖定，之後同一題的搶答一律忽略。 */
(function () {
  const $ = (s) => document.querySelector(s);
  const ALIVE = 6500;                 // 超過這麼久沒收到某台的訊號，就當作離線（組別手機每 2 秒送一次）
  let round = 1, lock = null, ignored = 0;
  const seen = {};                    // seen[組別][連線代號] = 最後收到訊號的時間
  const wall = () => performance.timeOrigin + performance.now();
  const dbg = window.__buzz = { log: [], get round() { return round; }, get lock() { return lock; }, get ignored() { return ignored; } };

  const net = BuzzNet({
    role: 'buzz-screen',
    onStatus: (s) => { const el = $('#net'); el.className = 'net ' + (s === 'on' ? 'on' : 'off'); el.textContent = s === 'on' ? '● 連線程式已連線' : '● 重新連線中…'; if (s === 'on') sendState(); },
    onMsg,
  });
  const online = () => Object.keys(seen).filter((t) => Object.values(seen[t]).some((x) => Date.now() - x < ALIVE)).map(Number).sort((a, b) => a - b);
  const stateMsg = () => ({ from: 'screen', type: 'state', round, locked: lock ? { team: lock.team, cid: lock.cid, buzzTs: lock.buzzTs, ts: lock.ts } : null, online: online() });
  let st = 0;
  const sendState = () => net.send(stateMsg());
  const soon = () => { if (!st) st = setTimeout(() => { st = 0; sendState(); }, 80); };   // 很多台同時連上時，合併成一次回覆

  function onMsg(m) {
    if (m.from === 'team') {
      const t = Number(m.team);
      if (!(t >= 1 && t <= 99)) return;
      (seen[t] = seen[t] || {})[m.cid || '?'] = Date.now();
      if (m.type === 'hello') { renderTeams(); soon(); }
      else if (m.type === 'buzz') {
        const rx = wall();
        if (lock || m.round !== round) { ignored++; dbg.log.push({ ev: 'ignored', team: t, rx }); return; }
        lock = { team: t, cid: m.cid, buzzTs: m.ts, ts: Date.now() };
        net.send({ from: 'screen', type: 'locked', team: t, cid: m.cid, round, buzzTs: m.ts, ts: lock.ts });
        dbg.log.push({ ev: 'locked', team: t, cid: m.cid, round, buzzTs: m.ts, rx });
        render();
      }
    } else if (m.from === 'host') { if (m.type === 'reopen') reopen(); else if (m.type === 'hello') soon(); }
  }
  function reopen() {
    round++; lock = null;
    net.send({ from: 'screen', type: 'reopen', round, ts: Date.now() });
    dbg.log.push({ ev: 'reopen', round, rx: wall() });
    render();
  }
  window.__buzz.reopen = reopen;

  function render() {
    $('#round').textContent = round;
    $('#main').className = 's-main ' + (lock ? 'lock' : 'wait');
    $('#state').textContent = lock ? `${lock.team} 組先按！` : '等待搶答';
    $('#team').textContent = lock ? lock.team : '';
    $('#detail').textContent = lock ? '其他組已鎖定' : '主持人按「開放」後，各組手機按紅色大按鈕';
    renderTeams();
  }
  function renderTeams() {
    const on = online(), box = $('#teams');
    const chip = (label, isOn, win, extra) => `<div class="chip ${isOn ? 'on' : 'off'} ${win ? 'win' : ''}">${label}<small>${isOn ? '● 已連線' : '○ 未連線'}${extra || ''}</small></div>`;
    let h = '';
    for (let t = 1; t <= 6; t++) {
      const n = seen[t] ? Object.values(seen[t]).filter((x) => Date.now() - x < ALIVE).length : 0;
      h += chip(`${t} 組`, on.includes(t), lock && lock.team === t, n > 1 ? `（${n} 台）` : '');
    }
    const more = on.filter((t) => t > 6);
    if (more.length) h += chip('其他', true, lock && lock.team > 6, `（${more.length} 組）`);
    box.innerHTML = h;
  }
  setInterval(() => { renderTeams(); sendState(); }, 2000);
  $('#reopen').onclick = () => reopen();
  addEventListener('keydown', (e) => { if (e.code === 'Space') { e.preventDefault(); reopen(); } });
  fetch('/api/info', { cache: 'no-store' }).then((r) => r.json()).then((i) => {
    const base = (i.phone || []).map((u) => u.replace('presenter.html', 'buzz/team.html'));
    $('#urls').textContent = base.length ? '組別手機：' + base.join('　') : '組別手機網址：' + location.origin + '/buzz/team.html（遠端連線需加 ?k=密碼）';
  }).catch(() => { $('#urls').textContent = '（不是連線程式提供的網頁）'; });
  render();
})();
