/* CHILL 益智問答：各組手機（掃投影畫面的 QR code 加入）
   連到電腦上的連線程式（server/chill_server.py）的 /ws，只和投影畫面（js/app.js 的手機搶答區塊）對話。
   時間：每台手機和投影畫面對時（一來一回量往返時間，取往返最短的幾次），按下去的時間用「按下當下」換算成投影畫面的時鐘再送出，所以網路延遲不影響名次。
   訊息：手機→投影 { from:'team', team, cid, type: hello｜sync｜buzz｜pick }；投影→手機 { from:'buzz', type: state｜syncr }（欄位見 js/app.js buzzState） */
(function () {
  const $ = (s) => document.querySelector(s);
  const qs = new URLSearchParams(location.search);
  const KEY = qs.get('k') || '';
  const ls = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
  const cid = (() => { let c = null; try { c = sessionStorage.getItem('chill.cid'); } catch (e) {} if (!c) { c = Math.random().toString(36).slice(2, 8); try { sessionStorage.setItem('chill.cid', c); } catch (e) {} } return c; })();
  let team = (() => { const v = parseInt(qs.get('team') || ls.get('chill.team') || '', 10); return v >= 0 && v < 6 ? v : -1; })();
  let S = null, lastRx = 0, offset = null, ws = null, fails = 0, picking = false;
  let mine = { bid: '', buzzed: false, at: 0, pick: -1 };
  let boot = '';                            // 投影頁這次載入的代號（換了＝投影重新整理過，時鐘重新起算）
  const samples = [];                       // 對時：最近幾次 { rtt, off }（off＝投影時鐘 − 本機時鐘）
  const nowT = () => performance.now();
  const mainNow = () => nowT() + (offset || 0);
  const dbg = window.__team = { get team() { return team; }, get offset() { return offset; }, get state() { return S; }, get mine() { return mine; }, get open() { return !!ws && ws.readyState === 1; }, samples,
    // 測試用：直接指定「投影時鐘」的按下時間／選項時間（js/team.js 真正按下時用 stamp(e)）
    pressAt: (at) => { if (!S || mine.buzzed) return false; const ok = send({ type: 'buzz', bid: S.bid, at }); if (ok) { mine.buzzed = true; mine.at = at; draw(); } return ok; },
    pickAt: (k, at) => { if (!S) return false; const ok = send({ type: 'pick', bid: S.bid, k, at }); if (ok) { mine.pick = k; draw(); } return ok; } };

  /* ---------- 連線 ---------- */
  function send(m) {
    if (!ws || ws.readyState !== 1) return false;
    try { ws.send(JSON.stringify(Object.assign({ from: 'team', team, cid }, m))); return true; } catch (e) { return false; }
  }
  function connect() {
    let s;
    try { s = new WebSocket(`ws://${location.host}/ws?k=${encodeURIComponent(KEY)}&role=team`); } catch (e) { return setTimeout(connect, 1500); }
    ws = s;
    s.onopen = () => { if (ws !== s) return; fails = 0; lastRx = nowT(); hello(); burst(); draw(); };
    s.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch (err) { return; } if (m && m.from === 'buzz') onMsg(m); };
    s.onclose = () => { if (ws !== s) return; ws = null; fails++; draw(); setTimeout(connect, Math.min(1000 + fails * 500, 3000)); };
    s.onerror = () => {};
  }
  const hello = () => send({ type: 'hello' });
  function sync() { send({ type: 'sync', id: Math.random().toString(36).slice(2, 6), t0: nowT() }); }
  function burst() { for (let i = 0; i < 6; i++) setTimeout(sync, i * 160); }
  setInterval(() => { hello(); if (nowT() - lastRx > 9000) { try { ws && ws.close(); } catch (e) {} } }, 2000);
  setInterval(sync, 5000);
  const nudge = () => { if (!ws || ws.readyState !== 1) { connect(); } else burst(); };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) nudge(); });
  addEventListener('online', nudge); addEventListener('pageshow', nudge);

  // 投影重開：舊樣本是舊時鐘量的，全部丟掉（不能只靠「往返最短」慢慢輪掉），馬上重新對時
  function checkBoot(b) {
    if (!b || b === boot) return;
    const old = boot; boot = b;
    if (old) { samples.length = 0; offset = null; burst(); }
  }
  function onMsg(m) {
    lastRx = nowT();
    checkBoot(m.boot);
    if (m.type === 'syncr') {
      if (m.cid !== cid) return;
      const t2 = nowT(), rtt = t2 - m.t0;
      samples.push({ rtt, off: m.t1 - (m.t0 + t2) / 2 }); if (samples.length > 12) samples.shift();
      offset = samples.reduce((a, b) => (b.rtt < a.rtt ? b : a)).off;   // 往返最短的一次最準
      return draw();
    }
    if (m.type === 'state') {
      S = m;
      if (S.bid !== mine.bid) mine = { bid: S.bid, buzzed: false, at: 0, pick: -1 };
      draw();
    }
  }

  /* ---------- 按下去 ---------- */
  const buzz = (p) => { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) {} };
  const stamp = (e) => { const n = nowT(), t = e && e.timeStamp > 0 && Math.abs(e.timeStamp - n) < 1000 ? e.timeStamp : n; return t + (offset || 0); };
  function press(e) {
    if (!canAct() || !S || mine.buzzed) return;
    if (S.kind === 'open') { if (!['open', 'hold', 'ans'].includes(S.phase) || S.wrong.includes(team) || S.order.includes(team)) return; }
    else if (S.kind !== 'rush' || !['cd', 'wait', 'rank', 'ans'].includes(S.phase)) return;
    const at = stamp(e);
    if (send({ type: 'buzz', bid: S.bid, at })) { mine.buzzed = true; mine.at = at; mine.sent = nowT(); buzz(40); draw(); }
  }
  function pickKey(k, e) {
    if (!canAct() || !S || S.kind !== 'choice' || !['cd', 'pick'].includes(S.phase)) return;
    const at = stamp(e);
    if (at < S.endAt || at > S.pickEnd) return;                    // 倒數結束前、5 秒到之後都不能選
    if (send({ type: 'pick', bid: S.bid, k, at })) { mine.pick = k; buzz(25); draw(); }
  }
  const canAct = () => team >= 0 && offset !== null && !!ws && ws.readyState === 1;

  /* ---------- 畫面 ---------- */
  const L = 'ABCDEF', TF = ['○ 對', '✕ 錯'];
  let sig = '';
  const set = (html) => { if (sig !== html) { sig = html; $('#body').innerHTML = html; } };
  function draw() {
    const online = !!ws && ws.readyState === 1, stale = online && S && nowT() - lastRx > 7000;
    const st = $('#st'), tb = $('#team'), hint = $('#hint');
    st.className = 'st' + (online && !stale ? '' : ' off');
    const me = S && S.teams && S.teams[team];
    if (S && S.tone) document.documentElement.dataset.tone = S.tone;   // 第 5 組、第 5 個選項的顏色跟投影一致
    tb.textContent = me ? me.name : team >= 0 ? `第 ${team + 1} 組` : '請選組別';
    tb.style.background = me ? me.color : '#5b6b8a';
    let body = '', status = online ? (stale ? '投影沒回應' : '已連線') : '重新連線中…', tip = '';
    if (!online) { body = `<div class="mid"><div class="big1">連線中斷</div><div class="sub">自動重連中…<br>${fails >= 3 ? '連不上：請確認手機和電腦連到同一個 Wi-Fi' : '組別已記住，連上後自動恢復'}</div></div>`; }
    else if (team < 0 || picking) {
      const n = S ? S.n : 0;
      body = n ? `<div class="join"><h1>你們是哪一組？</h1>${S.teams.map((t, i) => `<button type="button" data-t="${i}" style="--c:${t.color}">${esc(t.name)}<small>第 ${i + 1} 組</small></button>`).join('')}</div>` : '<div class="mid"><div class="big1">等投影畫面分組</div><div class="sub">主持人確定組數後，這裡就會出現各組</div></div>';
      status = '加入中';
    } else if (!S) { body = '<div class="mid"><div class="big1">同步中…</div></div>'; }
    else if (team >= S.n) { body = '<div class="mid"><div class="big1">這一組不存在</div><div class="sub">請點左上角換組別</div></div>'; }
    else {
      const t = mainNow(), ph = S.phase;
      // 有「搶」的畫面一律用這個版型：按鈕固定在上面同一個位置，說明文字放在下面的固定區域（不推動按鈕）
      const qiang = (on, head, line) => `<div class="qb"><button type="button" class="btnR${on ? '' : ' off'}" ${on ? 'id="big"' : 'disabled'}>搶</button><div class="qbt">${head ? `<div class="big1">${head}</div>` : ''}${line ? `<div class="sub">${line}</div>` : ''}</div></div>`;
      if (S.watch && S.watch.includes(team)) {   // 追分關旁觀組：不能作答
        status = '旁觀'; body = '<div class="mid"><div class="big1">本關旁觀</div><div class="sub">這一關由落後的組追分<br>請看投影</div></div>';
      } else if (S.chase) {   // 追分關的問答題不用手機搶答（舊格式沒有這欄＝false）
        status = '追分關'; body = '<div class="mid"><div class="big1">本關不用<br>手機作答</div><div class="sub">請看投影</div></div>';
      } else if (S.kind === 'open' && ['arm', 'open', 'hold', 'ans', 'stuck'].includes(ph)) {
        const locked = S.wrong.includes(team), pos = S.order.indexOf(team), cur = S.order[S.cur];
        if (mine.buzzed && pos < 0 && ph === 'open' && nowT() - (mine.sent || 0) > 1500) mine.buzzed = false;   // 沒被收到（例如剛好重新開放）：可以再按
        const answering = ph === 'ans' && S.teams[cur] ? `${esc(S.teams[cur].name)} 回答中` : '';
        if (locked) { status = '這題鎖住了'; body = qiang(false, '這題不能再搶', S.pen.includes(team) ? '搶到答錯了<br>開放 1 秒內就按，扣 1 分' : '搶到答錯了'); }
        else if (pos >= 0 && ph === 'ans' && cur === team) { status = '輪到你們！'; body = qiang(false, '輪到你們回答！', '5 秒內說出答案'); }
        else if (pos >= 0 || mine.buzzed) { status = '已送出'; body = qiang(false, '已按下', pos > S.cur ? `排隊中，前面還有 ${pos - S.cur} 組` : '等一下…'); }
        else if (ph === 'arm') { status = '準備'; body = qiang(false, '素材開始就能搶', ''); }
        else if (ph === 'stuck') { status = '等主持人'; body = qiang(false, '', '等主持人決定'); }
        else { status = answering || '開放搶答！'; body = qiang(true, '', answering ? '現在按可以排下一個' : ''); tip = S.noPen ? '這一輪答錯不扣分' : '剛開放 1 秒內按、又答錯，扣 1 分'; }
      } else if (S.kind === 'rush' && ['cd', 'wait', 'rank', 'ans'].includes(ph)) {
        const before = t < S.endAt;
        if (!mine.buzzed) {
          status = before ? '倒數中… 現在按算太早' : '開放搶答！';
          body = qiang(true, '', ''); tip = '只按一下，第一次按的時間才算';
        } else {
          const mineRow = S.list.find((x) => x.team === team), d = mineRow ? mineRow.d : (mine.at - S.endAt) / 1000;
          const pos = S.order.indexOf(team), cur = S.order[S.cur];
          let line = '等各組按完…';
          if (ph === 'ans') line = S.wrong.includes(team) ? '這次答錯了' : cur === team ? '輪到你們回答！' : pos > S.cur ? `你們是第 ${pos + 1} 名，等前面答完` : '等主持人公布';
          else if (ph === 'rank') line = d < 0 ? '太早按了，排在後面' : pos === 0 ? '第 1 名，請準備回答！' : `你們是第 ${pos + 1} 名`;
          status = '已送出';
          body = qiang(false, `已送出 ${fmt(d)}`, line);
          if (ph === 'ans' && cur === team) status = '輪到你們！';
        }
      } else if (S.kind === 'choice' && ['cd', 'pick'].includes(ph)) {
        const open = t >= S.endAt && t < S.pickEnd, left = Math.max(0, Math.ceil((S.pickEnd - t) / 1000)), locked = t >= S.pickEnd;
        status = !open && !locked ? '倒數中…等一下才能選' : locked ? (mine.pick >= 0 ? `已鎖定 ${L[mine.pick]}` : '時間到，沒有選') : mine.pick >= 0 ? `剩 ${left} 秒　還可以改` : `選擇題　剩 ${left} 秒`;
        const n = S.tf ? 2 : Math.min(6, S.opts || 4);   // 照這一題實際的選項數（4 個以下直排；5、6 個排兩欄）
        if (S.tf && mine.pick >= 0) status = status.replace(`已鎖定 ${L[mine.pick]}`, `已鎖定 ${TF[mine.pick]}`);
        body = `<div class="s4${S.tf ? ' tf2' : n > 4 ? ' g2' : ''}">${Array.from({ length: n }, (_, k) => `<button type="button" class="k c${S.tf ? (k ? 'A' : 'C') : L[k]}${mine.pick >= 0 && mine.pick !== k ? ' dim' : ''}${mine.pick === k ? ' pick' : ''}${!open ? ' wait' : ''}" data-k="${k}" ${open ? '' : 'disabled'}>${S.tf ? TF[k] : L[k]}</button>`).join('')}</div>`;
        tip = open ? '5 秒內可以改，以最後選的為準' : locked ? '' : '倒數結束才能選';
      } else {
        let line = '看投影幕上的題目<br>倒數 3、2、1 結束後才能按';
        let head = '等主持人開始';
        if (ph === 'done') {
          head = '這題結束了';
          if (S.kind === 'choice') { const r = S.right, got = S.winners && S.winners.includes(team); head = mine.pick < 0 ? '這題沒有作答' : got ? '答對了！' : '答錯了'; line = r != null ? `正確答案是 ${S.tf ? TF[r] : L[r]}` : ''; }
          else if (S.win === team) { head = '答對了！'; line = S.locked ? '這題已計分' : '加分囉'; }
          else if (S.win >= 0 && S.teams[S.win]) { head = `${S.teams[S.win].name} 答對`; line = '等下一題'; }
          else { head = '這題沒有人答對'; line = '等下一題'; }
        }
        body = `<div class="mid"><div class="big1">${head}</div><div class="sub">${line}</div></div>`;
      }
    }
    st.textContent = status; hint.textContent = tip;
    set(body);
    bind();
  }
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = (d) => (d < 0 ? '−' : '＋') + Math.abs(d).toFixed(2) + ' 秒';
  function bind() {
    const big = $('#big'); if (big && !big._b) { big._b = 1; big.addEventListener('pointerdown', (e) => { e.preventDefault(); press(e); }); }
    document.querySelectorAll('[data-k]').forEach((b) => { if (!b._b) { b._b = 1; b.addEventListener('pointerdown', (e) => { e.preventDefault(); pickKey(+b.dataset.k, e); }); } });
    document.querySelectorAll('[data-t]').forEach((b) => { if (!b._b) { b._b = 1; b.addEventListener('click', () => { team = +b.dataset.t; picking = false; ls.set('chill.team', team); mine = { bid: S ? S.bid : '', buzzed: false, at: 0, pick: -1 }; hello(); draw(); }); } });
  }
  $('#team').addEventListener('click', () => { picking = !picking; draw(); });
  setInterval(draw, 100);
  connect(); draw();
})();
