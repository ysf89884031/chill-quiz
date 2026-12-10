/* 搶答原型：主持人手機頁。分數只做示意，存在這支手機的 localStorage。 */
(function () {
  const $ = (s) => document.querySelector(s);
  const ls = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
  let scores = {}; try { scores = JSON.parse(ls.get('buzz.scores') || '{}') || {}; } catch (e) { scores = {}; }
  let round = 0, locked = null, handled = {}, lastScreen = 0;   // handled[題] = 這題已經給過分
  window.__host = { get locked() { return locked; }, get scores() { return scores; }, get round() { return round; } };
  const net = BuzzNet({
    role: 'buzz-host',
    onOpen: () => net.send({ from: 'host', type: 'hello', team: 0 }),
    onStatus: () => draw(),
    onMsg(m) {
      if (m.from !== 'screen') return;
      lastScreen = Date.now();
      if (m.type === 'state') { round = m.round; locked = m.locked || null; }
      else if (m.type === 'locked') { round = m.round; locked = { team: m.team }; }
      else if (m.type === 'reopen') { round = m.round; locked = null; }
      draw();
    },
  });
  setInterval(draw, 2000);
  const give = (n) => {
    if (!locked || handled[round]) return;
    handled[round] = true;
    if (n) { scores[locked.team] = (scores[locked.team] || 0) + n; ls.set('buzz.scores', JSON.stringify(scores)); }
    draw();
  };
  $('#p1').onclick = () => give(1); $('#p2').onclick = () => give(2); $('#p0').onclick = () => give(0);
  $('#reopen').onclick = () => net.send({ from: 'host', type: 'reopen', team: 0 });
  function draw() {
    const on = net.status === 'on', ok = Date.now() - lastScreen < 7000;
    $('#net').className = 'net ' + (on && ok ? 'on' : 'off');
    $('#net').textContent = !on ? '● 重新連線中…' : ok ? '● 已連線' : '● 已連線（投影沒回應）';
    const st = $('#state');
    st.className = 'h-state' + (locked ? ' lock' : '');
    const done = handled[round];
    st.firstChild.textContent = locked ? `${locked.team} 組先按` : '等待搶答';
    $('#stsub').textContent = locked ? (done ? '這題已處理，請重新開放' : '請選要給的分數') : `第 ${round || '?'} 題`;
    for (const id of ['p1', 'p2', 'p0']) $('#' + id).disabled = !locked || !!done;
    const box = $('#score'); let h = '';
    for (let t = 1; t <= 6; t++) h += `<div>${t} 組<b>${scores[t] || 0}</b></div>`;
    box.innerHTML = h;
  }
  draw();
})();
