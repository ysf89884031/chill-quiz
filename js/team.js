/* CHILL 益智問答：各組手機（掃投影畫面的 QR code 加入）
   連到電腦上的連線程式（server/chill_server.py）的 /ws，只和投影畫面（js/app.js 的手機搶答區塊）對話。
   時間：每台手機和投影畫面對時（一來一回量往返時間，取往返最短的幾次），按下去的時間用「按下當下」換算成投影畫面的時鐘再送出，所以網路延遲不影響名次。
   訊息：手機→投影 { from:'team', team, cid, type: hello｜sync｜buzz｜pick｜order }；投影→手機 { from:'buzz', type: state｜syncr }（欄位見 js/app.js buzzState） */
(function () {
  const $ = (s) => document.querySelector(s);
  const qs = new URLSearchParams(location.search);
  const KEY = qs.get('k') || '';
  const ls = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
  const cid = (() => { let c = null; try { c = sessionStorage.getItem('chill.cid'); } catch (e) {} if (!c) { c = Math.random().toString(36).slice(2, 8); try { sessionStorage.setItem('chill.cid', c); } catch (e) {} } return c; })();
  let team = (() => { const v = parseInt(qs.get('team') || ls.get('chill.team') || '', 10); return v >= 0 && v < 6 ? v : -1; })();
  let S = null, lastRx = 0, offset = null, ws = null, fails = 0, picking = false;
  const blank = (bid) => ({ bid, buzzed: false, at: 0, pick: -1, seq: [], done: false, rev: 0, sentAt: 0 });
  let mine = blank('');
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
      if (S.bid !== mine.bid) mine = blank(S.bid);
      orderSync();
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
    if (!canAct() || !S || S.kind !== 'choice' || S.phase !== 'pick') return;
    const at = stamp(e);
    if (at < S.endAt || at > S.pickEnd) return;                    // 開始前、5 秒到之後都不能選
    if (send({ type: 'pick', bid: S.bid, k, at })) { mine.pick = k; buzz(25); draw(); }
  }
  /* ---------- 排順序：依序按 4 個，每按一下都把目前順序送給投影（主持人看得到按到一半）；送出後不能改 ---------- */
  const orderOpen = () => canAct() && S && S.kind === 'order' && S.od && S.phase === 'pick' && !mine.done;
  function orderSend() { mine.sentAt = nowT(); send({ type: 'order', bid: S.bid, seq: mine.seq, rev: mine.rev, send: mine.done, at: mine.at }); }
  function orderTap(what, e) {
    if (!orderOpen()) return;
    const at = stamp(e);
    if (at < S.endAt || at > S.pickEnd) return;                    // 倒數結束前、時間到之後都不能按
    if (what === 'send') { if (mine.seq.length !== 4) return; mine.done = true; }
    else if (what === 'clear') { if (!mine.seq.length) return; mine.seq = []; }
    else { const k = +what; if (mine.seq.includes(k) || mine.seq.length >= 4) return; mine.seq = mine.seq.concat(k); }
    mine.at = at; mine.rev++; orderSend(); buzz(what === 'send' ? 40 : 25); draw();
  }
  // 重新整理、重連：拿投影記得的順序；投影沒收到（斷線時按的）就補送
  function orderSync() {
    if (team < 0 || !S || S.kind !== 'order' || !S.od) return;
    const so = S.od.picks[team];
    if (so && so.rev > mine.rev) { mine.seq = so.seq.slice(); mine.done = so.sent; mine.rev = so.rev; }
    else if (mine.rev > (so ? so.rev : 0) && !(so && so.sent) && S.phase === 'pick' && nowT() - mine.sentAt > 800) orderSend();
  }
  const canAct = () => team >= 0 && offset !== null && !!ws && ws.readyState === 1;

  /* ---------- 畫面 ---------- */
  const L = 'ABCDEF', TF = ['○ 對', '✕ 錯'];
  let sig = '';
  const set = (html) => { if (sig !== html) { sig = html; $('#body').innerHTML = html; fitOpts(); } };
  // 排順序的選項文字：一行、放不下縮字（最小 14px，再放不下才照舊換行）
  function fitOpts() {
    const els = [...document.querySelectorAll('.od-btn > span')]; if (!els.length) return;
    els.forEach((e) => { e.classList.add('one'); e.style.fontSize = ''; });
    let fs = parseFloat(getComputedStyle(els[0]).fontSize);
    const over = () => els.some((e) => e.scrollWidth > e.clientWidth + 1);
    while (fs > 14 && over()) { fs--; els.forEach((e) => { e.style.fontSize = fs + 'px'; }); }
    els.forEach((e) => { if (e.scrollWidth > e.clientWidth + 1) e.classList.remove('one'); });
  }
  addEventListener('resize', fitOpts);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitOpts);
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
      } else if (S.hand) {   // ⚙ 手機搶答關掉的搶答題
        status = '舉手搶答'; body = S.hand === 'done' ? '<div class="mid"><div class="big1">這題結束了</div><div class="sub">請看投影</div></div>' : '<div class="mid"><div class="big1">這題請<br>舉手搶答</div><div class="sub">看主持人</div></div>';
      } else if (S.kind === 'open' && ['arm', 'open', 'hold', 'ans', 'stuck'].includes(ph)) {
        const locked = S.wrong.includes(team), pos = S.order.indexOf(team), cur = S.order[S.cur];
        if (mine.buzzed && pos < 0 && ph === 'open' && nowT() - (mine.sent || 0) > 1500) mine.buzzed = false;   // 沒被收到（例如剛好重新開放）：可以再按
        const answering = ph === 'ans' && S.teams[cur] ? `${esc(S.teams[cur].name)} 回答中` : '';
        if (locked) { status = '這題鎖住了'; body = qiang(false, '這題不能再搶', S.pen.includes(team) ? '搶到答錯了<br>開放 0.5 秒內就按，扣 1 分' : '搶到答錯了'); }
        else if (pos >= 0 && ph === 'ans' && cur === team) { status = '輪到你們！'; body = qiang(false, '輪到你們回答！', S.noAnsRing ? '請說出答案' : '5 秒內說出答案'); }
        else if (pos >= 0 || mine.buzzed) { status = '已送出'; body = qiang(false, '已按下', pos > S.cur ? `排隊中，前面還有 ${pos - S.cur} 組` : '等一下…'); }
        else if (ph === 'arm') { status = '準備'; body = qiang(false, '素材開始就能搶', ''); }
        else if (ph === 'stuck') { status = '等主持人'; body = qiang(false, '', '等主持人決定'); }
        else { status = answering || '開放搶答！'; body = qiang(true, '', answering ? '現在按可以排下一個' : ''); tip = S.noPen ? '這一輪答錯不扣分' : '剛開放 0.5 秒內按、又答錯，扣 1 分'; }
      } else if (S.kind === 'rush' && ['cd', 'wait', 'rank', 'ans'].includes(ph)) {
        const before = t < S.endAt;
        if (!mine.buzzed) {
          status = before ? '倒數中… 現在按算太早' : '開放搶答！';
          body = qiang(true, '', ''); tip = S.noPen ? '只按一下，第一次按的時間才算' : '只按一下算數；開放 0.5 秒內按又答錯扣 1 分';
        } else {
          const mineRow = S.list.find((x) => x.team === team), d = mineRow ? mineRow.d : (mine.at - S.endAt) / 1000;
          const pos = S.order.indexOf(team), cur = S.order[S.cur];
          let line = '等各組按完…';
          if (ph === 'ans') line = S.wrong.includes(team) ? (S.pen.includes(team) ? '答錯了<br>開放 0.5 秒內就按，扣 1 分' : '這次答錯了') : cur === team ? '輪到你們回答！' : pos > S.cur ? `你們是第 ${pos + 1} 名，等前面答完` : '等主持人公布';
          else if (ph === 'rank') line = d < 0 ? '太早按了，排在後面' : pos === 0 ? '第 1 名，請準備回答！' : `你們是第 ${pos + 1} 名`;
          status = '已送出';
          body = qiang(false, `已送出 ${fmt(d)}`, line);
          if (ph === 'ans' && cur === team) status = '輪到你們！';
        }
      } else if (S.kind === 'order' && S.od && ph === 'pick') {
        const od = S.od, open = t >= S.endAt && t < S.pickEnd, locked = t >= S.pickEnd, left = Math.max(0, Math.ceil((S.pickEnd - Math.max(t, S.cdAt)) / 1000)), full = mine.seq.length === 4;
        if (mine.done) {
          status = '已送出'; tip = '送出後不能改';
          body = `<div class="od-done"><div class="big1">已送出</div>${mine.seq.map((k, p) => orderRow(p, k, od.items[k], '')).join('')}<div class="sub">等公布答案</div></div>`;
        } else {
          status = locked ? '時間到' : !open ? '準備…' : S.untimed ? '排順序' : `排順序　剩 ${left} 秒`;
          tip = locked ? (full ? '按滿 4 個了，算送出' : '沒按滿 4 個，這題 0 分') : !open ? '' : full ? '確認順序再按「送出」' : od.hint || '依先後按 4 個選項';
          body = `<div class="od">${od.items.map((tx, k) => { const n = mine.seq.indexOf(k); return `<button type="button" class="od-btn c${L[k]}${[...String(tx)].length > 12 ? ' lg' : ''}${n >= 0 ? ' used' : ''}${!open ? ' wait' : ''}" data-od="${k}" ${open ? '' : 'disabled'}><b>${L[k]}</b><span>${esc(tx)}</span>${n >= 0 ? `<i>${n + 1}</i>` : ''}</button>`; }).join('')}
            <div class="od-seq">${[0, 1, 2, 3].map((p) => `<span class="${p < mine.seq.length ? 'on' : ''}">${p < mine.seq.length ? L[mine.seq[p]] : ''}</span>`).join('<em>→</em>')}</div>
            <div class="od-act"><button type="button" class="od-clear" data-od="clear" ${open && mine.seq.length ? '' : 'disabled'}>清除重按</button><button type="button" class="od-send" data-od="send" ${open && full ? '' : 'disabled'}>送出</button></div></div>`;
        }
      } else if (S.kind === 'order' && S.od && ph === 'done' && S.od.rows) {
        const od = S.od, row = od.rows.find((x) => x.t === team) || { seq: null, n: -1, gain: 0 };
        const head = row.n === 4 ? '全對！' : row.n < 0 ? '沒送出' : `對 ${row.n} 個`;
        status = '這題結束了';
        body = `<div class="od-done res"><div class="big1">${head}　${row.counted ? '' : row.chase ? (row.n === 4 ? '記 1 題' : '') : '+' + row.gain}</div>${row.counted ? '<div class="sub">這題已計分，分數不再變動</div>' : ''}${row.seq ? row.seq.map((k, p) => orderRow(p, k, od.items[k], od.answer[p] === k ? 'ok' : 'no')).join('') : ''}<div class="sub">正確順序<br><b>${od.answer.map((k) => L[k]).join(' → ')}</b></div></div>`;
      } else if (S.kind === 'choice' && ph === 'pick') {
        const open = t >= S.endAt && t < S.pickEnd, left = Math.max(0, Math.ceil((S.pickEnd - Math.max(t, S.cdAt)) / 1000)), locked = t >= S.pickEnd;
        status = !open && !locked ? '準備…' : locked ? (mine.pick >= 0 ? `已鎖定 ${L[mine.pick]}` : '時間到，沒有選') : S.untimed ? (mine.pick >= 0 ? '還可以改' : '選擇題') : mine.pick >= 0 ? `剩 ${left} 秒　還可以改` : `選擇題　剩 ${left} 秒`;
        const n = S.tf ? 2 : Math.min(4, S.opts || 4);   // 照這一題實際的選項數（最多 4 個，直排）
        if (S.tf && mine.pick >= 0) status = status.replace(`已鎖定 ${L[mine.pick]}`, `已鎖定 ${TF[mine.pick]}`);
        body = `<div class="s4${S.tf ? ' tf2' : n > 4 ? ' g2' : ''}">${Array.from({ length: n }, (_, k) => `<button type="button" class="k c${S.tf ? (k ? 'A' : 'C') : L[k]}${mine.pick >= 0 && mine.pick !== k ? ' dim' : ''}${mine.pick === k ? ' pick' : ''}${!open ? ' wait' : ''}" data-k="${k}" ${open ? '' : 'disabled'}>${S.tf ? TF[k] : L[k]}</button>`).join('')}</div>`;
        tip = !open ? '' : S.untimed ? '公布前可以改；各組都選好就公布' : `${Math.round((S.pickEnd - S.cdAt) / 1000)} 秒內可以改；各組都選好就提早公布`;
      } else {
        let line = '看投影幕上的題目<br>主持人開始後才能按';
        let head = '等主持人開始';
        if (ph === 'done') {
          head = '這題結束了';
          if (S.kind === 'choice') {   // S-3：顯示投影算分用的選項（公布前送到的最後一次改選），手機與分數一致
            const r = S.right, got = S.winners && S.winners.includes(team), cnt = S.picks && S.picks[team] != null ? +S.picks[team] : (S.picks ? -1 : mine.pick);
            const nm = (k) => (S.tf ? TF[k] : L[k]);
            head = cnt < 0 ? '這題沒有作答' : got ? '答對了！' : '答錯了'; line = (cnt >= 0 ? `你們選 ${nm(cnt)}　` : '') + (r != null ? `正確答案是 ${nm(r)}` : '');
          }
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
  const orderRow = (p, k, tx, res) => `<div class="od-row ${res}"><i>${p + 1}</i><b>${L[k]}</b><span>${esc(tx)}</span>${res ? `<em>${res === 'ok' ? '✓' : '✕'}</em>` : ''}</div>`;
  const fmt = (d) => (d < 0 ? '−' : '＋') + Math.abs(d).toFixed(2) + ' 秒';
  function bind() {
    const big = $('#big'); if (big && !big._b) { big._b = 1; big.addEventListener('pointerdown', (e) => { e.preventDefault(); press(e); }); }
    document.querySelectorAll('[data-k]').forEach((b) => { if (!b._b) { b._b = 1; b.addEventListener('pointerdown', (e) => { e.preventDefault(); pickKey(+b.dataset.k, e); }); } });
    document.querySelectorAll('[data-od]').forEach((b) => { if (!b._b) { b._b = 1; b.addEventListener('pointerdown', (e) => { e.preventDefault(); orderTap(b.dataset.od, e); }); } });
    document.querySelectorAll('[data-t]').forEach((b) => { if (!b._b) { b._b = 1; b.addEventListener('click', () => { team = +b.dataset.t; picking = false; ls.set('chill.team', team); mine = blank(S ? S.bid : ''); hello(); draw(); }); } });
  }
  $('#team').addEventListener('click', () => { picking = !picking; draw(); });
  setInterval(draw, 100);
  connect(); draw();
})();
