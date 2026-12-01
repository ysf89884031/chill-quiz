/* CHILL 益智問答：主持人畫面（雙螢幕的筆電，或連線程式的手機）
   顯示答案、下一步、倒數、提示、音樂與計分。手機（寬 700 以下）：計分與上下一步固定在畫面下方，不用捲動。 */
(function () {
  const Q = window.QUIZ;
  const $ = (s) => document.querySelector(s);
  const esc = Q.esc, pad = Q.pad;
  let S = null, got = false, moreOpen = false;
  const SCREEN = { title: '標題畫面', pick: '選擇題組', gap: '過場卡', teams: '分組', loading: '素材預載', menu: '關卡選單', intro: '題組片頭', material: '素材', setend: '素材小結', q: '答題中', result: '本關結算', ranking: '最終排名', gallery: '版型展示' };

  let net = 'local';
  const netText = { online: '● 已連線', offline: '● 連線中斷，重新連線中…', local: '' };
  const showNet = () => { const el = $('#net'); el.textContent = netText[net] || ''; el.className = 'net ' + net; };
  const bus = Q.channel((m) => { if (m && m.from === 'main') { got = true; S = m; render(); } else if (m && m.from === 'main-flash') toast(m.msg); }, (st) => { net = st; showNet(); if (st === 'online') send('hello'); });
  const send = (cmd, arg) => bus.post({ from: 'presenter', cmd, arg });
  send('hello');
  setTimeout(() => { if (!got) $('#main').innerHTML = `<p class="empty">${net === 'local' ? '找不到投影畫面。請在投影畫面按 P 開啟主持人視窗，或確認兩個視窗是從同一個網址開啟。' : '已連上電腦，等待投影畫面…請確認電腦上的投影畫面是開著的。'}</p>`; }, 3000);

  // 投影畫面的提示訊息（例如「倒數中，按 T 可提前結束倒數」「示範題不計分」）
  let toastTimer = 0;
  function toast(msg) {
    let el = $('#toast');
    if (!el) { el = document.createElement('div'); el.id = 'toast'; el.className = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
    el.textContent = msg; el.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, 2600);
  }

  // 只有內容真的變了才重畫（避免手指按下去的瞬間按鈕被換掉，按了沒反應）
  const setHTML = (el, html) => { if (el._html !== html) { el._html = html; el.innerHTML = html; return true; } return false; };

  let lastView = '';
  function render() {
    $('#where').textContent = `${SCREEN[S.screen] || S.screen}${S.theme && S.screen !== 'menu' ? '｜' + S.theme : ''}${S.q ? `｜Q${pad(S.q.no)}/${pad(S.q.total)}` : ''}`;
    $('#btn-black').classList.toggle('on', S.blackout);
    $('#black-ind').hidden = !S.blackout;
    $('#btn-sb').classList.toggle('on', !!S.scorebar); $('#btn-scores').classList.toggle('on', !!S.scoresFull);
    $('#btn-sb').innerHTML = `主畫面計分板：${S.scorebar ? '顯示中' : '隱藏'}<span class="k"> (C)</span>`;
    $('#btn-scores').innerHTML = `投影完整排名：${S.scoresFull ? '顯示中' : '關閉'}<span class="k"> (S)</span>`;
    const sb2 = $('#btn-sb2'); sb2.classList.toggle('on', !!S.scorebar); sb2.textContent = S.scorebar ? '計分板：開' : '計分板：關';
    renderMain(); renderTimer(); renderTeams(); renderDisp();
    const next = $('.nav .next');
    next.textContent = S.q ? (S.q.revealed ? (S.q.set && S.q.set.last ? '素材小結 →' : S.q.no >= S.q.total ? '本關結算 →' : '下一題 →') : S.q.step + 1 >= S.q.reveal ? '公布答案 →' : '下一步 →')
      : S.screen === 'ranking' ? (S.rank.step >= S.rank.n ? '已全部揭曉' : '揭曉下一名 →')
      : S.screen === 'title' ? '開始 →' : S.screen === 'pick' ? (S.pickFrom === 'menu' ? '確定 →' : '開始分組 →')
      : S.screen === 'teams' ? '確定分組 →' : S.screen === 'intro' ? '開始第一題 →' : S.screen === 'gap' ? '進入題目 →'
      : S.screen === 'material' ? '進入第 1 題 →' : S.screen === 'setend' ? (S.mat && S.mat.last ? '本關結算 →' : '下一題 →')
      : S.screen === 'result' ? '回到選單 →' : '下一步 →';
    next.disabled = S.screen === 'menu' || (S.screen === 'ranking' && S.rank.step >= S.rank.n);
    next.classList.toggle('reveal', !!(S.q && !S.q.revealed && S.q.step + 1 >= S.q.reveal));
    // 換畫面、換題目時捲回最上面
    const view = S.screen + (S.q ? S.q.no : '');
    if (view !== lastView) { lastView = view; window.scrollTo(0, 0); }
  }

  const upnext = (label) => S.next ? `<div class="upnext"><small>${label || `下一題 Q${pad(S.next.no)}`}</small><p>${esc(S.next.question)}</p><span>答案：${esc(S.next.answer)}</span></div>` : '';
  // note 裡「也接受：…」拆出來單獨顯示
  function splitNote(note) {
    const m = /\s*也接受[:：]\s*(.+?)\s*$/.exec(note || '');
    if (!m) return { explain: note || '', accept: '' };
    return { explain: note.slice(0, m.index).trim(), accept: m[1].replace(/[。．.]$/, '') };
  }

  function viewQ() {
    const q = S.q, n = splitNote(q.note);
    const st = q.set;
    const setLine = st ? `<div class="set-line"><b>${esc(st.label)}｜第 ${st.no}／${st.n} 題</b>${st.caption ? `<span>${esc(st.caption)}</span>` : ''}
        <div class="act-row"><button type="button" data-cmd="matReplay">${st.kind === 'video' || st.kind === 'audio' ? (st.open ? '↺ 從頭重播素材' : '▶ 重播素材') : '🔍 放大素材'}<span class="k"> (R)</span></button>${st.open ? '<button type="button" data-cmd="matClose">✕ 關閉素材</button>' : ''}</div>
        ${st.last && q.revealed ? `<p class="set-tip">下一步顯示小結：${st.n} 題全對的組 +2 全對獎勵</p>` : ''}</div>` : '';
    const media = q.media ? `<div class="act-row media"><button type="button" data-cmd="replay">▶ ${q.media === 'video' ? '播放影片' : '播放音樂'}<span class="k">／重播 (L)</span></button><button type="button" data-cmd="stopMedia">■ 停止</button></div>` : '';
    const tip = q.revealed ? '' : `<div class="tip-row"><button type="button" data-cmd="tip" class="tip-btn"${q.tipLeft ? '' : ' disabled'}>💡 提示${q.tipLeft ? `（還有 ${q.tipLeft} 個）` : '（沒有了）'}</button>
        ${q.tipNext ? `<span class="tip-next">按下去會出現：<b>${esc(q.tipNext)}</b></span>` : ''}
        ${q.tipShown && q.tipShown.length ? `<span class="tip-now">投影上的提示：${q.tipShown.map(esc).join('｜')}</span>` : ''}</div>`;
    return `
      ${q.demo ? '<p class="demo-note">示範題・不計分</p>' : ''}
      <div class="q-top">
        <span class="pill">Q${pad(q.no)} / ${pad(q.total)}</span>
        <span class="pub ${q.revealed ? 'done' : ''}">${q.revealed ? '✓ 投影已公布答案' : '投影尚未公布答案'}</span>
      </div>
      ${setLine}
      ${q.mode ? `<div class="mode-line"><b>${esc(q.mode)}</b>${q.how ? `<span>${esc(q.how)}</span>` : ''}</div>` : ''}
      <h1 class="q-text">${esc(q.question)}</h1>
      <div class="answer"><small>正確答案</small><b>${esc(q.answer)}</b>
        ${n.accept ? `<p class="accept"><em>也接受</em>${esc(n.accept)}</p>` : ''}</div>
      <p class="status ${q.revealed ? 'done' : ''}">${q.revealed ? '✓ ' : '▸ '}${esc(q.status)}</p>
      ${media}
      ${S.timer.on && !q.revealed ? `<div class="act-row timer"><b class="t-num" id="t-num">--</b><button type="button" data-cmd="timer" id="t-toggle">${S.timer.running ? '■ 結束倒數' : S.timer.done ? '▶ 再倒數' : '▶ 開始倒數'}<span class="k"> (T)</span></button><button type="button" data-cmd="timerRestart">↺ 重新${st ? '' : '<span class="k"> (R)</span>'}</button></div>` : ''}
      ${tip}
      ${q.options.length ? `<ol class="opts">${q.options.map((o) => `<li class="${o.right ? 'right' : ''}"><b>${o.key}</b>${esc(o.text)}</li>`).join('')}</ol>` : ''}
      ${n.explain ? `<div class="explain"><small>解析（公布時投影會顯示）</small><p>${esc(n.explain)}</p></div>` : ''}
      <div class="q-meta"><span>${esc(q.level)}</span>${q.play ? `<span class="play">${esc(q.play)}</span>` : ''}${q.category ? `<span>${esc(q.category)}</span>` : ''}<span>${q.demo ? '不計分' : `答對 ${q.points} 分`}</span></div>
      ${S.next ? upnext() : '<div class="upnext"><small>下一題</small><p>這是本關最後一題，下一步進入結算</p></div>'}`;
  }

  function viewTeams() {
    const n = S.teams.length;
    return `<h1 class="q-text">分組與組名</h1>
      <div class="count-row">${[2, 3, 4, 5, 6].map((k) => `<button type="button" class="${k === n ? 'on' : ''}" data-tcount="${k}">${k} 組</button>`).join('')}</div>
      <div class="tn-list">${S.teams.map((t, i) => `<div class="tn" style="--c:${t.color}"><span class="key">${i + 1}</span><input class="tn-in" data-ti="${i}" maxlength="10" aria-label="第 ${i + 1} 組組名" enterkeyhint="done"><button type="button" data-trand="${i}">隨機</button></div>`).join('')}</div>
      <div class="row-act"><button type="button" data-cmd="teamRandAll">🎲 全部隨機取名</button></div>
      ${preloadLine()}`;
  }

  function viewMenu() {
    const rs = S.rounds || [], rb = (r) => `<button type="button" class="theme-btn round-btn${r.done ? ' done' : ''}" data-play="${esc(r.key)}"><b>${r.pick ? `<i>${r.pick}</i>` : ''}${esc(r.name)}</b><small>${esc(r.mode)}｜${r.n} 題${r.done ? '｜✓ 已完成' : ''}</small></button>`;
    const today = rs.filter((r) => r.pick).sort((a, b) => a.pick - b.pick), others = rs.filter((r) => !r.pick);
    const themes = `<div class="theme-list">${S.themes.map((t) => `<button type="button" class="theme-btn" data-play="${t.key}">${esc(t.name)}</button>`).join('')}</div>`;
    const demo = S.demo ? `<button type="button" class="theme-btn round-btn" data-play="${S.demo.key}"><b>示範題</b><small>不計分｜${S.demo.n} 題${S.demo.done ? '｜✓ 已看過' : ''}</small></button>` : '';
    return `<h1 class="q-text">${today.length ? '今天的題組' : '選擇關卡'}</h1><p class="hint">點題組直接開始。</p>
      ${today.length ? `<div class="theme-list">${today.map(rb).join('')}</div>
        ${rs.length ? `<div class="row-act"><button type="button" data-cmd="pickEdit">✎ 修改今天的題組</button><button type="button" data-cmd="pickRandom">🎲 重新隨機</button></div>` : ''}
        <details class="more"><summary>其他題組（臨時加題組）</summary>
          <div class="theme-list">${others.map((r) => `<span class="add-wrap">${rb(r)}<button type="button" class="add" data-addpick="${esc(r.id)}">＋ 加入今天</button></span>`).join('')}${demo}</div>
          <h2 class="sec">主題（隨機抽題）</h2>${themes}</details>`
      : `${rs.length ? `<div class="row-act"><button type="button" data-cmd="pickRandom">🎲 隨機選擇</button><button type="button" data-cmd="pickEdit">✎ 選擇題組</button></div><div class="theme-list">${rs.map(rb).join('')}${demo}</div><h2 class="sec">主題（隨機抽題）</h2>` : ''}${themes}`}
      <div class="row-act end"><button type="button" data-ask="ranking">🏆 活動結束：最終排名</button></div>`;
  }

  function viewRanking() {
    const order = S.teams.map((t, i) => ({ t, i })).sort((a, b) => b.t.score - a.t.score);
    let place = 0, last = null;
    order.forEach((r, k) => { if (r.t.score !== last) { place = k + 1; last = r.t.score; } r.place = place; });
    const n = order.length, shown = S.rank.step;
    return `<h1 class="q-text">最終排名</h1><p class="status">投影已揭曉 ${shown} / ${n} 名${shown < n ? '（從最後一名往前揭曉）' : '，全部揭曉完畢 🎉'}</p>
      <ol class="rank-list">${order.map((r, k) => `<li class="${k >= n - shown ? 'in' : ''}" style="--c:${r.t.color}"><span class="pl">${r.place}</span><b>${esc(r.t.name)}</b><em>${r.t.score}</em><small>${k >= n - shown ? '' : k === n - shown - 1 ? '下一個揭曉' : '未揭曉'}</small></li>`).join('')}</ol>
      <div class="row-act"><button type="button" data-cmd="menu">回到選單</button></div>`;
  }

  function viewResult() {
    const g = S.gain || S.teams.map(() => 0);
    const rows = S.teams.map((t, i) => ({ t, got: g[i] })).sort((a, b) => b.got - a.got);
    return `<h1 class="q-text">本關結算${S.theme ? `：${esc(S.theme)}` : ''}</h1>
      <ol class="rank-list">${rows.map((r, k) => `<li class="in" style="--c:${r.t.color}"><span class="pl">${k + 1}</span><b>${esc(r.t.name)}</b><em>${r.got >= 0 ? '+' : ''}${r.got}</em><small>本關得分｜總分 ${r.t.score}</small></li>`).join('')}</ol>
      <p class="hint">按「回到選單」選下一個題組；全部結束時從選單按「最終排名」。</p>`;
  }

  function renderMain() {
    const m = $('#main');
    if (S.q) return setHTML(m, viewQ());
    let h = '';
    if (S.screen === 'gap' && S.gap) {
      const g = S.gap;
      h = `<p class="hint">過場卡（投影畫面顯示中）</p><div class="gap-card"><small>接下來 ${g.n} 題（第 ${g.from}${g.n > 1 ? `～${g.from + g.n - 1}` : ''} 題）</small><b>${esc(g.name)}</b>${g.how ? `<span>${esc(g.how)}</span>` : ''}</div>${upnext()}<p class="hint">按「進入題目」開始。</p>`;
    } else if (S.screen === 'material' && S.mat) {
      const m = S.mat, av = m.kind === 'video' || m.kind === 'audio';
      h = `<p class="hint">素材畫面（投影${av ? '正在播放' : '顯示中'}）</p><div class="gap-card set-card"><small>素材題組｜共 ${m.n} 題</small><b>${esc(m.label)}</b>${m.caption ? `<span>${esc(m.caption)}</span>` : ''}</div>
        ${av ? '<div class="act-row"><button type="button" data-cmd="matReplay">↺ 重播素材<span class="k"> (R)</span></button></div>' : ''}${upnext('第 1 題')}<p class="hint">看完按「進入第 1 題」。答題時可以隨時重播素材。</p>`;
    } else if (S.screen === 'setend' && S.mat) {
      const m = S.mat;
      h = `<h1 class="q-text">${esc(m.label)} 結束</h1><div class="gap-card set-card bonus"><small>全對獎勵</small><b>${m.n} 題全對的組 +${m.bonus}</b><span>請按下方全對組別的「＋」加獎勵（這個畫面每按一次 +${m.bonus}；按錯按「復原」）。</span></div>${upnext()}`;
    } else if (S.screen === 'intro' && S.round && S.round.demo) {
      h = `<p class="demo-note">示範題・不計分</p><h1 class="q-text">示範題：先熟悉答題方式</h1>${S.demoSteps ? `<ol class="demo-list">${S.demoSteps.map((n) => `<li>${esc(n)}</li>`).join('')}</ol>` : ''}${upnext('第一題')}<p class="hint">示範結束後會回到選單。</p>`;
    } else if (S.screen === 'intro') {
      const r = S.round;
      h = `<h1 class="q-text">${esc(S.theme)}</h1><p class="hint">題組片頭（投影畫面顯示中）｜共 ${S.setN} 題</p>${r ? `<div class="round-rule"><b>作答方式：${esc(r.mode)}</b>${r.modeText ? `<span>${esc(r.modeText)}</span>` : ''}<span class="sc">計分：${esc(r.scoring)}</span></div>` : ''}${upnext('第一題')}`;
    } else if (S.screen === 'pick') {
      const rs = S.rounds || [];
      const pb = (r) => `<button type="button" class="theme-btn round-btn pick-btn${r.pick ? ' sel' : ''}" data-pick="${esc(r.id)}"><b>${r.pick ? `<i>${r.pick}</i>` : ''}${esc(r.name)}</b><small>${esc(r.mode)}｜${r.n} 題</small></button>`;
      const n = rs.filter((r) => r.pick).length;
      h = `<h1 class="q-text">選擇今天的題組</h1><p class="hint">點一下選取、再點一下取消；數字是出題順序，音樂題組固定排在最後。</p>
        <div class="row-act"><button type="button" data-cmd="pickRandom">🎲 隨機選擇</button><span class="pick-n">已選 <b>${n}</b> 個</span></div>
        <div class="theme-list">${rs.filter((r) => !r.music).map(pb).join('')}</div>
        <h2 class="sec">🎵 音樂題組</h2><div class="theme-list">${rs.filter((r) => r.music).map(pb).join('')}</div>${preloadLine()}`;
    } else if (S.screen === 'menu') h = viewMenu();
    else if (S.screen === 'teams') h = viewTeams();
    else if (S.screen === 'ranking') h = viewRanking();
    else if (S.screen === 'result') h = viewResult();
    else if (S.screen === 'title') h = `<h1 class="q-text">CHILL 益智問答</h1><p class="hint">投影畫面在標題頁。按「開始」選今天的題組。</p>${S.canResume ? '<div class="row-act"><button type="button" data-cmd="resume">↻ 繼續上次的比賽</button></div>' : ''}`;
    else if (S.screen === 'loading') h = `<h1 class="q-text">素材預載中</h1>${preloadLine()}<p class="hint">載入完成會自動進入下一步；也可以直接按「下一步」。</p>`;
    else h = `<h1 class="q-text">${esc(SCREEN[S.screen] || '')}</h1><p class="hint">按「下一步」繼續。</p>`;
    setHTML(m, h);
    if (S.screen === 'teams') m.querySelectorAll('.tn-in').forEach((inp) => { const t = S.teams[+inp.dataset.ti]; if (t && document.activeElement !== inp && !inp._dirty) inp.value = t.name; });
    const det = m.querySelector('details.more'); if (det && !det._bound) { det._bound = true; det.open = moreOpen; det.addEventListener('toggle', () => { moreOpen = det.open; }); }
  }
  function preloadLine() {
    const p = S.preload; if (!p || !p.total) return '';
    return p.ready ? '<p class="pl ok">✓ 題目已就緒</p>' : `<div class="pl"><span>載入題目中 ${p.pct}%（${p.done} / ${p.total}）</span><i style="--p:${p.pct}%"></i></div>`;
  }

  function renderTimer() {
    const el = $('#t-num'); if (!el || !S.timer.on) return;
    el.textContent = S.timer.left;
    el.classList.toggle('urgent', S.timer.left <= 5 && S.timer.running);
    el.classList.toggle('run', S.timer.running);
  }

  // 計分：組數、組名、顏色不變時只更新分數，連按多組不會漏按
  const prevScore = [];
  function renderTeams() {
    const box = $('#teams');
    // 不能計分的畫面（選題組、分組、排名）整個收起來，畫面留給內容；示範題只顯示一行說明
    const on = S.canScore, demo = !!((S.q && S.q.demo) || (S.round && S.round.demo && ['intro', 'gap', 'q'].includes(S.screen)));
    $('#sc-off').hidden = !demo;
    $('#sc-off').textContent = '示範題不計分';
    box.hidden = !on; $('#sc-head').hidden = !on;
    $('#sc-pts').textContent = on ? `+${S.pts.plus}／−${S.pts.minus}` : '';
    const u = $('#undo'); u.disabled = !S.canUndo;
    u.textContent = S.last && S.teams[S.last.team] ? `↶ 復原 第${S.last.team + 1}組${S.last.delta > 0 ? '+' : ''}${S.last.delta}` : '↶ 復原';
    box.dataset.n = S.teams.length;
    setHTML(box, S.teams.map((t, i) => `
      <div class="team" style="--c:${t.color}">
        <button type="button" class="plus" data-score="${i}" data-sign="1" aria-label="${esc(t.name)} 加分"><span class="key">${i + 1}</span><span class="name">${esc(t.name)}</span><b class="score"></b></button>
        <button type="button" class="minus" data-score="${i}" data-sign="-1" aria-label="${esc(t.name)} 扣分">−</button>
      </div>`).join(''));
    box.querySelectorAll('.team').forEach((c, i) => {
      const t = S.teams[i];
      c.querySelector('.score').textContent = t.score;
      c.querySelectorAll('button').forEach((b) => { b.disabled = !on; });
      if (prevScore[i] != null && prevScore[i] !== t.score) { c.classList.remove('up', 'down'); void c.offsetWidth; c.classList.add(t.score > prevScore[i] ? 'up' : 'down'); }
      prevScore[i] = t.score;
    });
    prevScore.length = S.teams.length;
  }

  function renderDisp() {
    const d = S.display; if (!d) return;
    setHTML($('#d-modes'), Q.MODES.map(([k, n]) => `<button type="button" class="${d.mode === k ? 'on' : ''}" data-mode="${k}">${n}</button>`).join(''));
    $('#d-custom-row').hidden = d.mode !== 'custom';
    const set = (id, v) => { const el = $(id); if (document.activeElement !== el) el.value = v; };
    set('#d-custom', d.custom); set('#d-bright', d.bright); set('#d-fs', d.fs); set('#d-margin', d.margin);
    $('#d-decor').checked = d.decor; $('#d-decor').disabled = d.mode === 'contrast';
    $('#d-bright-v').textContent = (d.bright > 0 ? '+' : '') + d.bright; $('#d-fs-v').textContent = d.fs + '%'; $('#d-margin-v').textContent = d.margin + '%';
  }
  document.addEventListener('input', (e) => {
    const k = e.target.dataset.disp;
    if (k) { const v = k === 'decor' ? e.target.checked : k === 'custom' ? e.target.value : Number(e.target.value); return send('display', { [k]: v }); }
    if (e.target.dataset.ti != null) { // 組名：打字停 0.3 秒再送出
      const inp = e.target; inp._dirty = true; clearTimeout(inp._t);
      inp._t = setTimeout(() => { inp._dirty = false; send('teamName', { i: +inp.dataset.ti, name: inp.value }); }, 300);
    }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.dataset && e.target.dataset.ti != null) e.target.blur(); }, true);

  /* ---------- 確認對話框（回選單、最終排名） ---------- */
  let cfAct = null;
  const ASK = {
    menu: () => (['q', 'intro', 'gap', 'material', 'setend'].includes(S && S.screen) ? { t: '回到選單？', p: S.round && S.round.demo ? '示範題不計分，之後可以在「其他題組」再看一次。' : '這一關已經加的分數會保留。', ok: '回到選單' } : null),
    ranking: () => ({ t: '進入最終排名？', p: '投影會切到最終排名，從最後一名開始揭曉。', ok: '進入最終排名' })
  };
  function ask(kind) {
    const a = ASK[kind] && ASK[kind]();
    if (!a) return send(kind);
    cfAct = kind;
    $('#cf-title').textContent = a.t; $('#cf-text').textContent = a.p; $('#cf-ok').textContent = a.ok;
    $('#confirm').hidden = false; $('#cf-ok').focus();
  }
  const cfClose = () => { $('#confirm').hidden = true; cfAct = null; };
  $('#cf-no').addEventListener('click', cfClose);
  $('#cf-ok').addEventListener('click', () => { const k = cfAct; cfClose(); if (k) send(k); });
  $('#confirm').addEventListener('click', (e) => { if (e.target.id === 'confirm') cfClose(); });

  /* ---------- 手機的「更多」選單 ---------- */
  const setMore = (on) => { document.body.classList.toggle('tools-open', on); $('#btn-more').setAttribute('aria-expanded', on); $('#btn-more').textContent = on ? '✕ 關閉' : '☰ 更多'; };
  $('#btn-more').addEventListener('click', () => setMore(!document.body.classList.contains('tools-open')));

  // 手機：下方固定區的高度，留給內容底部
  const dock = $('#dock');
  const fitDock = () => document.documentElement.style.setProperty('--dock-h', dock.offsetHeight + 'px');
  if (window.ResizeObserver) new ResizeObserver(fitDock).observe(dock); else window.addEventListener('resize', fitDock);

  document.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || b.id === 'btn-more' || b.closest('#confirm')) return;
    if (b.hasAttribute('data-close')) setMore(false);
    if (b.dataset.mode) return send('display', { mode: b.dataset.mode });
    if (b.dataset.ask) return ask(b.dataset.ask);
    if (b.dataset.cmd) return send(b.dataset.cmd);
    if (b.dataset.score != null) return send('score', { team: +b.dataset.score, sign: +b.dataset.sign });
    if (b.dataset.play) return send('play', b.dataset.play);
    if (b.dataset.pick) return send('pick', b.dataset.pick);
    if (b.dataset.addpick) return send('addPick', b.dataset.addpick);
    if (b.dataset.tcount) return send('teamCount', +b.dataset.tcount);
    if (b.dataset.trand != null) return send('teamRand', +b.dataset.trand);
  });
  document.addEventListener('keydown', (e) => {
    if (e.target.closest('input, select, textarea')) return;
    if (!$('#confirm').hidden) { if (e.key === 'Escape') cfClose(); return; }
    const digit = /^Digit([1-6])$/.exec(e.code);
    if (digit) { e.preventDefault(); return send('score', { team: +digit[1] - 1, sign: e.shiftKey ? -1 : 1 }); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); return send('undo'); }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const map = { ArrowRight: 'next', PageDown: 'next', ' ': 'next', Enter: 'next', ArrowDown: 'next', ArrowLeft: 'prev', PageUp: 'prev', ArrowUp: 'prev' };
    if (map[e.key]) { e.preventDefault(); return send(map[e.key]); }
    const key = e.key.toLowerCase();
    if (key === 'q') return ask('menu');
    const matR = S && (S.screen === 'material' || (S.q && S.q.set));
    const k = { z: 'undo', s: 'scores', c: 'scorebar', t: 'timer', r: matR ? 'matReplay' : 'timerRestart', b: 'blackout', '.': 'blackout', i: 'tip', l: 'replay' }[key];
    if (k) send(k);
  });
})();
