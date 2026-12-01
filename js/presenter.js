/* CHILL 益智問答：主持人畫面（雙螢幕時在筆電上顯示答案、下一題、倒數與計分） */
(function () {
  const Q = window.QUIZ;
  const $ = (s) => document.querySelector(s);
  const esc = Q.esc, pad = Q.pad;
  let S = null, got = false, moreOpen = false;
  const SCREEN = { title: '標題畫面', pick: '選擇題組', gap: '過場卡', teams: '分組', loading: '素材預載', menu: '關卡選單', intro: '關卡開場', q: '答題中', result: '本關結算', ranking: '最終排名' };

  let net = 'local';
  const netText = { online: '● 已連線', offline: '● 連線中斷，重新連線中…', local: '' };
  const showNet = () => { const el = $('#net'); el.textContent = netText[net] || ''; el.className = 'net ' + net; };
  const bus = Q.channel((m) => { if (m && m.from === 'main') { got = true; S = m; render(); } }, (st) => { net = st; showNet(); if (st === 'online') send('hello'); });
  const send = (cmd, arg) => bus.post({ from: 'presenter', cmd, arg });
  send('hello');
  setTimeout(() => { if (!got) $('#main').innerHTML = `<p class="empty">${net === 'local' ? '找不到投影畫面。請在投影畫面按 P 開啟主持人視窗，或確認兩個視窗是從同一個網址開啟。' : '已連上電腦，等待投影畫面…請確認電腦上的投影畫面是開著的。'}</p>`; }, 3000);

  function render() {
    $('#where').textContent = `${SCREEN[S.screen] || S.screen}${S.theme ? '｜' + S.theme : ''}${S.q ? `｜Q${pad(S.q.no)} / ${pad(S.q.total)}` : ''}`;
    $('#btn-black').classList.toggle('on', S.blackout);
    const tb = $('#btn-tip'); tb.disabled = !S.q || S.q.revealed || !S.q.tipLeft; tb.textContent = S.q && S.q.tipUsed ? `💡 提示 (I)｜已用 ${S.q.tipUsed}` : '💡 提示 (I)';
    $('#btn-sb').classList.toggle('on', !!S.scorebar); $('#btn-scores').classList.toggle('on', !!S.scoresFull);
    renderMain(); renderTimer(); renderTeams(); renderDisp();
    $('#undo').disabled = !S.canUndo;
    const next = document.querySelector('.nav .next');
    next.textContent = S.q ? (S.q.revealed ? '下一題 →' : S.q.step + 1 >= S.q.reveal ? '公布答案 →' : '下一步 →') : S.screen === 'ranking' ? '揭曉下一名 →' : '下一步 →';
  }

  function renderMain() {
    const m = $('#main');
    if (S.q) {
      const q = S.q;
      m.innerHTML = `
        ${q.demo ? '<p class="demo-note">示範題・不計分</p>' : ''}
        ${q.mode ? `<div class="mode-line"><b>${esc(q.mode)}</b>${q.how ? `<span>${esc(q.how)}</span>` : ''}</div>` : ''}
        <div class="q-meta"><span class="pill">Q${pad(q.no)} / ${pad(q.total)}</span><span>${esc(q.level)}</span>${q.play ? `<span class="play">${esc(q.play)}</span>` : ''}${q.category ? `<span>${esc(q.category)}</span>` : ''}${S.round && S.round.mode && !q.demo ? `<span class="mode">${esc(S.round.mode)}</span>` : ''}<span>${q.demo ? '不計分' : `答對 ${q.points} 分`}</span></div>
        <h1 class="q-text">${esc(q.question)}</h1>
        <ol class="opts">${q.options.map((o) => `<li class="${o.right ? 'right' : ''}"><b>${o.key}</b>${esc(o.text)}</li>`).join('')}</ol>
        <div class="answer"><small>答案</small><b>${esc(q.answer)}</b>${q.note ? `<span>${esc(q.note)}</span>` : ''}</div>
        <p class="status ${q.revealed ? 'done' : ''}">${q.revealed ? '✓ ' : ''}${esc(q.status)}</p>
        ${S.next ? `<div class="upnext"><small>下一題 Q${pad(S.next.no)}</small><p>${esc(S.next.question)}</p><span>答案：${esc(S.next.answer)}</span></div>` : '<div class="upnext"><small>下一題</small><p>這是本關最後一題，下一步進入結算</p></div>'}`;
      return;
    }
    if (S.screen === 'gap' && S.gap) {
      const g = S.gap;
      m.innerHTML = `<p class="hint">過場卡（投影畫面顯示中）</p><div class="gap-card"><small>接下來 ${g.n} 題（第 ${g.from}${g.n > 1 ? `～${g.from + g.n - 1}` : ''} 題）</small><b>${esc(g.name)}</b>${g.how ? `<span>${esc(g.how)}</span>` : ''}</div>${S.next ? `<div class="upnext"><small>下一題 Q${pad(S.next.no)}</small><p>${esc(S.next.question)}</p><span>答案：${esc(S.next.answer)}</span></div>` : ''}<p class="hint">按「下一步」進入題目。</p>`;
      return;
    }
    if (S.screen === 'intro' && S.round && S.round.demo) {
      m.innerHTML = `<h1 class="q-text">示範題：先熟悉答題方式，不計分</h1>${S.demoSteps ? `<ol class="demo-list">${S.demoSteps.map((n) => `<li>${esc(n)}</li>`).join('')}</ol>` : ''}${S.next ? `<div class="upnext"><small>第一題</small><p>${esc(S.next.question)}</p><span>答案：${esc(S.next.answer)}</span></div>` : ''}<p class="hint">示範結束後會回到選單。</p>`;
      return;
    }
    if (S.screen === 'pick') {
      const rs = S.rounds || [];
      const pb = (r) => `<button type="button" class="theme-btn round-btn pick-btn${r.pick ? ' sel' : ''}" data-pick="${esc(r.id)}"><b>${r.pick ? `<i>${r.pick}</i>` : ''}${esc(r.name)}</b><small>${esc(r.mode)}｜${r.n} 題</small></button>`;
      const n = rs.filter((r) => r.pick).length;
      m.innerHTML = `<h1 class="q-text">選擇今天的題組</h1><p class="hint">點一下選取、再點一下取消；數字是出題順序，音樂題組固定排在最後。已選 ${n} 個。</p>
        <div class="theme-list">${rs.filter((r) => !r.music).map(pb).join('')}</div>
        <h2 class="sec">🎵 音樂題組</h2><div class="theme-list">${rs.filter((r) => r.music).map(pb).join('')}</div>
        <div class="row-act"><button type="button" data-cmd="pickRandom">🎲 隨機選擇</button><button type="button" class="go" data-cmd="next">${S.pickFrom === 'menu' ? '確定，回到選單' : '開始分組 →'}</button></div>${preloadLine()}`;
      return;
    }
    if (S.screen === 'intro' && S.next) {
      const r = S.round;
      m.innerHTML = `<h1 class="q-text">${esc(S.theme)}：${r ? '題組開場' : '關卡開場'}</h1>${r ? `<div class="round-rule"><b>作答方式：${esc(r.mode)}</b>${r.modeText ? `<span>${esc(r.modeText)}</span>` : ''}<span class="sc">${esc(r.scoring)}</span></div>` : ''}<div class="upnext"><small>第一題</small><p>${esc(S.next.question)}</p><span>答案：${esc(S.next.answer)}</span></div>`;
      return;
    }
    if (S.screen === 'menu') {
      const rs = S.rounds || [], rb = (r) => `<button type="button" class="theme-btn round-btn${r.done ? ' done' : ''}" data-play="${esc(r.key)}"><b>${r.pick ? `<i>${r.pick}</i>` : ''}${esc(r.name)}</b><small>${esc(r.mode)}｜${r.n} 題${r.done ? '｜✓ 已完成' : ''}</small></button>`;
      const today = rs.filter((r) => r.pick).sort((a, b) => a.pick - b.pick), others = rs.filter((r) => !r.pick);
      const themes = `<div class="theme-list">${S.themes.map((t) => `<button type="button" class="theme-btn" data-play="${t.key}">開始：${esc(t.name)}</button>`).join('')}</div>`;
      const demo = S.demo ? `<button type="button" class="theme-btn round-btn" data-play="${S.demo.key}"><b>示範題</b><small>不計分｜${S.demo.n} 題</small></button>` : '';
      m.innerHTML = `<h1 class="q-text">${today.length ? '今天的題組' : '選擇關卡'}</h1>
        ${rs.length ? `<div class="row-act"><button type="button" data-cmd="pickRandom">🎲 隨機選擇</button><button type="button" data-cmd="pickEdit">修改題組</button></div>` : ''}
        ${today.length ? `<div class="theme-list">${today.map(rb).join('')}</div>
          <details class="more"><summary>其他題組與主題（臨時加題組）</summary>
            <div class="theme-list">${others.map((r) => `<span class="add-wrap">${rb(r)}<button type="button" class="add" data-addpick="${esc(r.id)}">＋ 加入今天</button></span>`).join('')}${demo}</div>
            <h2 class="sec">主題（隨機抽題）</h2>${themes}</details>`
        : `${rs.length ? `<div class="theme-list">${rs.map(rb).join('')}</div><h2 class="sec">主題（隨機抽題）</h2>` : ''}${themes}`}`;
      const det = m.querySelector('details.more'); if (det) { det.open = moreOpen; det.addEventListener('toggle', () => { moreOpen = det.open; }); }
      return;
    }
    if (S.screen === 'ranking') {
      m.innerHTML = `<h1 class="q-text">最終排名</h1><p class="status">已揭曉 ${S.rank.step} / ${S.rank.n} 名</p>`;
      return;
    }
    m.innerHTML = `<h1 class="q-text">${esc(SCREEN[S.screen] || '')}</h1><p class="hint">${S.screen === 'teams' ? '組名請在投影畫面輸入，完成後按「下一步」。' : '按「下一步」繼續。'}</p>${S.screen === 'teams' || S.screen === 'loading' ? preloadLine() : ''}`;
  }
  function preloadLine() {
    const p = S.preload; if (!p || !p.total) return '';
    return p.ready ? '<p class="pl ok">✓ 題目已就緒</p>' : `<p class="pl">載入題目中 ${p.pct}%（${p.done} / ${p.total}）</p>`;
  }

  function renderTimer() {
    const box = $('#timer-box');
    box.hidden = !S.timer.on;
    if (!S.timer.on) return;
    $('#t-num').textContent = S.timer.left;
    $('#t-num').classList.toggle('urgent', S.timer.left <= 5 && S.timer.running);
    $('#t-toggle').textContent = S.timer.running ? '結束倒數 (T)' : S.timer.done ? '再倒數一次 (T)' : '開始倒數 (T)';
  }

  function renderTeams() {
    $('#teams').innerHTML = S.teams.map((t, i) => `
      <div class="team" style="--c:${t.color}">
        <span class="key">${i + 1}</span><span class="name">${esc(t.name)}</span><b class="score">${t.score}</b>
        <button type="button" class="minus" data-score="${i}" data-sign="-1" aria-label="${esc(t.name)} 扣分">−</button>
        <button type="button" class="plus" data-score="${i}" data-sign="1" aria-label="${esc(t.name)} 加分">＋</button>
      </div>`).join('');
  }

  function renderDisp() {
    const d = S.display; if (!d) return;
    $('#d-modes').innerHTML = Q.MODES.map(([k, n]) => `<button type="button" class="${d.mode === k ? 'on' : ''}" data-mode="${k}">${n}</button>`).join('');
    $('#d-custom-row').hidden = d.mode !== 'custom';
    const set = (id, v) => { const el = $(id); if (document.activeElement !== el) el.value = v; };
    set('#d-custom', d.custom); set('#d-bright', d.bright); set('#d-fs', d.fs); set('#d-margin', d.margin);
    $('#d-decor').checked = d.decor; $('#d-decor').disabled = d.mode === 'contrast';
    $('#d-bright-v').textContent = (d.bright > 0 ? '+' : '') + d.bright; $('#d-fs-v').textContent = d.fs + '%'; $('#d-margin-v').textContent = d.margin + '%';
  }
  document.addEventListener('input', (e) => {
    const k = e.target.dataset.disp; if (!k) return;
    const v = k === 'decor' ? e.target.checked : k === 'custom' ? e.target.value : Number(e.target.value);
    send('display', { [k]: v });
  });

  document.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.mode) return send('display', { mode: b.dataset.mode });
    if (b.dataset.cmd) return send(b.dataset.cmd);
    if (b.dataset.score != null) return send('score', { team: +b.dataset.score, sign: +b.dataset.sign });
    if (b.dataset.play) return send('play', b.dataset.play);
    if (b.dataset.pick) return send('pick', b.dataset.pick);
    if (b.dataset.addpick) return send('addPick', b.dataset.addpick);
  });
  document.addEventListener('keydown', (e) => {
    if (e.target.closest('input, select, textarea')) return;
    const digit = /^Digit([1-6])$/.exec(e.code);
    if (digit) { e.preventDefault(); return send('score', { team: +digit[1] - 1, sign: e.shiftKey ? -1 : 1 }); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); return send('undo'); }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const map = { ArrowRight: 'next', PageDown: 'next', ' ': 'next', Enter: 'next', ArrowDown: 'next', ArrowLeft: 'prev', PageUp: 'prev', ArrowUp: 'prev' };
    if (map[e.key]) { e.preventDefault(); return send(map[e.key]); }
    const k = { z: 'undo', s: 'scores', c: 'scorebar', t: 'timer', r: 'timerRestart', b: 'blackout', '.': 'blackout', q: 'menu' }[e.key.toLowerCase()];
    if (k) send(k);
  });
})();
