/* 題庫編輯頁：影片分頁（2026-12-21 新版，版面比照聲音新版 js/editor-music.js）
   資料來源 bank/videos.json（js/editor.js 的 QUIZ.addVideos 建成 ED.items，item.vid＝true）；一部影片一個項目，每一段 segments 自己有 state（審查狀態）、subject（內容：主題或台詞）。
   舊格式（片段沒有 state、subject）也能讀：沒有 state 當未審查、沒有 subject 當空白；影片層的 state、domain、masks 一律忽略。
   儲存、匯出【編輯結果】沿用 js/editor.js 的草稿機制（自動暫存、只存這台電腦）：
   匯出一段一行 {"mid","sid", 改過的欄位（start、end、subject）, "action": 送審查／不採用／回未審}；新增的段寫完整欄位加 "new": true；刪掉的段 action＝刪除；
   作品（work）、補充說明（note）有改時另一行 {"mid", "work"/"note"}。
   左欄：未審查、已核准、不採用（一部影片一列，依「還有沒有未審查的段」分組）；右欄顯示被選的那一段。
   舊格式的影片項目（題庫裡的影片題、inbox 的影片）不再列在這個分頁，萬一被打開才沿用 js/editor-media.js。 */
(function () {
  'use strict';
  if (!window.ED || !ED.panes || !ED.panes.video) return;
  const { $, esc } = ED;
  const OLD = ED.panes.video;
  const SEG_KEYS = ['sid', 'start', 'end', 'pause', 'role', 'subject', 'state', 'sent', 'date', 'submit']; // pause＝暫停點秒數（可不寫，在 start～end 之間，影片檔時間軸；老大 12-22）
  const LEN = 10, SK = 'chill-editor-sections', SENT_K = 'chill-editor-sent';
  const r1 = (v) => Math.round(v * 10) / 10;
  const fmt = (t) => ED.fmt(t);
  const stOfSeg = (g) => g.state || '未審查';

  // 匯出、比對用：欄位順序固定、空的不寫
  ED.vidCleanSegs = (arr) => (Array.isArray(arr) ? arr : []).map((g) => {
    const o = {};
    SEG_KEYS.forEach((k) => { let v = g[k]; if (typeof v === 'string') v = k === 'subject' ? v.trim() : v; if (v == null || v === '' || v === false) return; o[k] = v; });
    return o;
  });

  const vids = () => ED.items.filter((x) => x.vid);
  const stOf = (x) => (x === ED.cur && ED.state ? ED.state : ED.stateOf(x));
  const sidNo = (x) => +((String(x || '').match(/-(\d+)$/) || [])[1]) || 0;
  const fileOf = (x) => { const n = String(x.file || '').split('/').pop(); try { return decodeURIComponent(n); } catch (e) { return n; } };
  const urlOf = (f) => String(f).split('/').map(encodeURIComponent).join('/');
  // 這部影片本次送審的段（本機記下的 submit，且之前沒送出過）
  const segWasSent = (uid, sid) => { const d = (ED.store.get(SENT_K, {}) || {})[uid]; return !!(d && (d.segments || []).some((g) => g.sid === sid && g.submit)); };
  const sentSeg = (x, g) => !!(g.sent || (g.submit && !segWasSent(x.uid, g.sid))); // 已送出的送審查不再顯示「已送審」（老大 12-21）
  const nameOf = (x, s) => {
    const g0 = (s.segments || []).find((g) => g.subject), sub = (g0 && g0.subject) || (x.raw && x.raw.subject) || '';
    return [s.work, sub].filter(Boolean).join('｜') || fileOf(x).replace(/\.[^.]+$/, '') || x.id;
  };
  // 分組：只要還有任何一段是未審查（或根本沒有片段）放未審查；全部不採用放不採用；其餘放已核准
  const groupOf = (s) => {
    const sg = s.segments || [];
    if (!sg.length || sg.some((g) => stOfSeg(g) === '未審查')) return '未審查';
    return sg.every((g) => stOfSeg(g) === '不採用') ? '不採用' : '已核准';
  };
  const cmp = (a, b) => a.name.localeCompare(b.name, 'zh-Hant') || a.x.id.localeCompare(b.x.id);
  const rowsOf = () => vids().map((x) => {
    const s = stOf(x), sg = s.segments || [];
    return { x, s, name: nameOf(x, s), grp: groupOf(s), n: sg.filter((g) => stOfSeg(g) === '未審查').length, sent: sg.some((g) => stOfSeg(g) === '未審查' && sentSeg(x, g)) };
  }).sort(cmp);
  ED.vidTabText = () => { const r = rowsOf(); return `${r.length}・未審查 ${r.filter((q) => q.grp === '未審查').length}`; };

  /* ================= 左欄 ================= */
  ED.vidList = () => {
    ED.view = 'edit';
    const bar = $('#lbar');
    // 左欄最上方搜尋框：比對名稱與素材編號；有字時符合的分組全部展開；切分頁清空
    if (bar.dataset.tab !== 'vid3' || !$('#lq')) { bar.dataset.tab = 'vid3'; bar.dataset.by = ''; bar.dataset.cf = ''; bar.innerHTML = '<input type="search" id="lq" class="lq" placeholder="搜尋名稱或素材編號">'; const q = $('#lq'); ED.lq = ''; q.value = ''; q.oninput = () => { ED.lq = q.value; ED.renderList(); }; }
    const qq = (ED.lq || '').trim().toLowerCase();
    const rows = rowsOf().filter((r) => !qq || (r.name + ' ' + r.x.id).toLowerCase().includes(qq)), secs = ED.store.get(SK, {});
    const sec = (id, name, n, body, def, has) => {
      const open = qq ? n > 0 : has && ED._opening ? (secs[id] = true) : id in secs ? secs[id] : def;
      return `<button type="button" class="sec-h" data-sec="${esc(id)}"><span class="ar">${open ? '▾' : '▸'}</span><span class="nm">${esc(name)}</span><span class="cnt">${n}</span></button>` + (open ? body() : '');
    };
    const row = (r) => `<button type="button" class="item i2row${ED.cur === r.x ? ' on' : ''}${ED.draft[r.x.uid] ? ' changed' : ''}" data-uid="${esc(r.x.uid)}"><i></i><span class="lb">${esc(r.name)}${r.n ? `<em class="i2t un3">未審查 ${r.n} 段</em>` : ''}${r.sent ? '<em class="i2t sent">已送審</em>' : ''}</span></button>`;
    const has = (arr) => arr.some((r) => r.x === ED.cur);
    const by = (g) => rows.filter((r) => r.grp === g);
    const un = by('未審查'), ap = by('已核准'), no = by('不採用');
    const body = (arr) => () => arr.map(row).join('') || '<p class="empty">沒有項目</p>';
    $('#list').innerHTML = sec('vid3:未審查', '未審查', un.length, body(un), true, has(un))
      + sec('vid3:已核准', '已核准', ap.length, body(ap), false, has(ap))
      + sec('vid3:不採用', '不採用', no.length, body(no), false, has(no));
    ED.store.set(SK, secs);
  };

  /* ================= 中欄 ================= */
  let it = null, st = null, el = null, dur = 0, sel = -1, wantSel = null, stopAt = null, raf = 0, drag = null, usingOld = false, lastUid = '', lastT = 0;
  const memo = {}; // 每部影片用過的最大片段號（刪除的不重用）
  const segs = () => st.segments;
  const span = () => dur || Math.max(1, ...segs().map((g) => +g.end || 0));
  const pct = (t) => (t / span()) * 100;
  const tOfX = (x) => { const r = $('#tl').getBoundingClientRect(); return Math.max(0, Math.min(span(), ((x - r.left) / r.width) * span())); };
  // 舊草稿偵測（12-24）：草稿裡「資料沒有的片段」編號一定比資料現有最大號大（nextSid 的規則）；不是的話＝草稿是在資料更新前存的（例如偏執素材控刪掉 01、02、改成 03～05 之後，瀏覽器還留著舊的 01、02），片段部分作廢
  ED.vidStale = (item, d) => {
    if (!d || !Array.isArray(d.segments)) return false;
    const os = (item.orig && item.orig.segments) || [], has = new Set(os.map((g) => g.sid)), mx = Math.max(0, ...os.map((g) => sidNo(g.sid)));
    return d.segments.some((g) => !has.has(g.sid) && sidNo(g.sid) <= mx);
  };
  function nextSid() {
    const m = Math.max(memo[it.uid] || 0, ...(it.orig.segments || []).map((g) => sidNo(g.sid)), ...segs().map((g) => sidNo(g.sid)));
    memo[it.uid] = m + 1; return `${it.id}-${String(m + 1).padStart(2, '0')}`;
  }
  const setHead = () => { const h2 = $('#bar h2'); if (h2) { h2.textContent = fileOf(it); const m = document.createElement('small'); m.className = 'i3mid'; m.textContent = '　' + it.id; h2.appendChild(m); } };

  ED.panes.video = {
    open(item, state) {
      if (!item.vid) { usingOld = true; it = null; return OLD.open(item, state); }
      usingOld = false; stopAll(); lastT = 0;
      if (lastUid !== item.uid) { const sd = $('#side'); if (sd) sd.scrollTop = 0; }
      let staleNote = false;
      if (ED.vidStale(item, ED.draft[item.uid])) { // 舊草稿的片段丟掉，其他欄位（作品、補充說明）保留
        const d = ED.draft[item.uid]; delete d.segments; if (!Object.keys(d).length) delete ED.draft[item.uid]; ED.saveDraft(true);
        state.segments = JSON.parse(JSON.stringify(item.orig.segments || [])); staleNote = true;
      }
      lastUid = item.uid; it = item; st = state; st.segments = st.segments || [];
      sel = wantSel != null && wantSel < st.segments.length ? wantSel : st.segments.length ? 0 : -1; wantSel = null; dur = 0;
      $('#ctl').innerHTML = ''; setHead();
      const stg = $('#stage'); stg.className = 'stage';
      stg.innerHTML = `<div class="media mus vid"><div class="mctl"><button type="button" id="m-play">▶ 播放</button><button type="button" id="m-add">＋ 從播放位置新增一段</button><button type="button" id="m-revert" title="清掉這一部還沒送出的修改，回到題庫目前的版本">還原</button><span class="time" id="m-time">0:00.0 / --</span></div>
        <video id="m-el" src="${esc(urlOf(it.file))}" preload="auto" playsinline></video>
        <div class="tl" id="tl"><canvas id="wave"></canvas><div class="ph" id="ph"></div></div><div class="segs" id="segs"></div></div>`;
      el = $('#m-el');
      el.addEventListener('loadedmetadata', () => { dur = el.duration || dur; draw(); });
      el.addEventListener('error', () => { $('#m-time').textContent = '影片讀取失敗'; });
      el.addEventListener('pause', () => { const b = $('#m-play'); if (b) b.textContent = '▶ 播放'; });
      el.addEventListener('play', () => { const b = $('#m-play'); if (b) b.textContent = '❚❚ 暫停'; tick(); });
      $('#m-play').onclick = () => { stopAt = null; if (el.paused) el.play().catch(() => {}); else el.pause(); };
      $('#m-add').onclick = () => addSeg(el.currentTime || lastT);
      const uid = it.uid;
      $('#m-revert').onclick = () => { delete ED.draft[uid]; ED.saveDraft(); ED.open(uid); };
      side(); draw(); cards();
      if (staleNote) setTimeout(() => { const g = $('#stage'); if (!g || g.querySelector('.vstale')) return; const n = document.createElement('p'); n.className = 'tip vstale'; n.textContent = '這部影片的片段資料已經更新過，瀏覽器裡較舊的片段草稿已清掉（作品、補充說明的修改保留）。請重新確認片段。'; g.prepend(n); }, 50);
    },
    leave() {
      if (usingOld) { usingOld = false; return OLD.leave(); }
      stopAll(); if (el) { el.pause(); el.removeAttribute('src'); el.load(); }
      cancelAnimationFrame(raf); it = null; el = null; drag = null;
    },
    // 已核准的段一有改動就自動退回未審查：只重畫動作列與片段卡，不動正在輸入的欄位
    refreshAct() { if (!it || usingOld) return; const r = $('#side .i3row'); if (r) { r.outerHTML = actHTML(); bindAct(); } cards(); draw(); },
  };

  function draw() {
    const tl = $('#tl'); if (!tl) return;
    const c = $('#wave'), W = (c.width = tl.clientWidth * 2), H = (c.height = tl.clientHeight * 2), g = c.getContext('2d'), D = span();
    g.clearRect(0, 0, W, H); g.fillStyle = 'rgba(47,109,181,.25)'; g.fillRect(0, H / 2 - 1, W, 2);
    g.fillStyle = 'rgba(31,42,55,.5)'; g.font = '20px sans-serif';
    const stepT = D > 600 ? 60 : D > 180 ? 30 : D > 60 ? 10 : 5;
    for (let t = 0; t <= D; t += stepT) { const x = (t / D) * W; g.fillRect(x, H - 14, 2, 14); g.fillText(fmt(t).replace(/\.0$/, ''), x + 4, H - 4); }
    tl.querySelectorAll('.seg').forEach((n) => n.remove());
    segs().forEach((s, i) => {
      const d = document.createElement('div');
      d.className = `seg nm${i === sel ? ' sel' : ''}`; d.dataset.i = i;
      d.style.left = pct(s.start) + '%'; d.style.width = Math.max(0.4, pct(s.end - s.start)) + '%';
      d.innerHTML = `<b>${i + 1}</b>`; tl.appendChild(d);
    });
    playhead();
  }
  function playhead() { if (!el || !$('#ph')) return; $('#ph').style.left = pct(el.currentTime || 0) + '%'; $('#m-time').textContent = `${fmt(el.currentTime || 0)} / ${dur ? fmt(dur) : '--'}`; }
  function tick() {
    cancelAnimationFrame(raf);
    const loop = () => {
      if (!el) return;
      if (stopAt != null && el.currentTime >= stopAt) { el.pause(); stopAt = null; }
      playhead();
      if (!el.paused) raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
  }
  function stopAll() { stopAt = null; }
  function playSeg(i) {
    const s = segs()[i]; if (!s || !el) return;
    // 有暫停點：第一次試播從起點播到暫停點就停；停在暫停點時再按一次，從暫停點接著播到結束（跟投影時題目停、公布後接著播一樣）
    const hasP = s.pause != null && s.pause > s.start && s.pause < s.end;
    const atP = hasP && el.paused && sel === i && Math.abs(el.currentTime - s.pause) < 0.3;
    sel = i;
    if (atP) { stopAt = s.end; }
    else { el.currentTime = s.start; lastT = s.start; stopAt = hasP ? s.pause : s.end; }
    el.play().catch(() => {}); draw(); markSel();
  }

  /* ---------- 片段操作 ---------- */
  function setStart(s, t) {
    const len = s.end - s.start || LEN;
    s.start = r1(Math.max(0, Math.min(t, dur ? dur - Math.min(len, dur) : t)));
    s.end = r1(dur ? Math.min(dur, s.start + len) : s.start + len);
  }
  function addSeg(t) {
    const start = r1(dur ? Math.max(0, Math.min(t, dur - LEN)) : t), end = r1(dur ? Math.min(dur, start + LEN) : start + LEN);
    segs().push({ sid: nextSid(), start, end, role: '素材', state: '未審查' }); sel = segs().length - 1;
    ED.changed(); draw(); cards(); side();
  }
  const stateChip = (g) => { const s = stOfSeg(g); return `<span class="vst ${s === '已核准' ? 'ap' : s === '不採用' ? 'no' : ''}">${s}${s === '未審查' && sentSeg(it, g) ? '・已送審' : ''}</span>`; };
  function card(s, i) {
    return `<div class="srow aud nm${i === sel ? ' sel' : ''}" data-i="${i}"><div class="sline"><div class="sl"><b>第 ${i + 1} 段</b><span class="t">${fmt(s.start)} – ${fmt(s.end)}</span>
      <button type="button" class="small" data-mv="-1">−1 秒</button><button type="button" class="small" data-mv="-0.5">−0.5</button><button type="button" class="small" data-mv="0.5">+0.5</button><button type="button" class="small" data-mv="1">+1 秒</button>
      長度 <input type="number" min="1" step="0.5" data-len value="${r1(s.end - s.start)}"> 秒
      <button type="button" class="small primary" data-try>▶ 試播</button><button type="button" class="small" data-del>刪除</button>${s.pause != null ? `<span class="t vpause${s.pause < s.start || s.pause > s.end ? ' bad' : ''}">暫停 ${fmt(s.pause)}${s.pause < s.start || s.pause > s.end ? '（超出片段）' : ''}</span>` : ''}</div>
      <div class="caps">${stateChip(s)}<button type="button" class="cap nat nm off" title="影片的片段固定是素材">素材</button></div></div></div>`;
  }
  function cards() { const b = $('#segs'); if (b) b.innerHTML = segs().length ? segs().map(card).join('') : '<p class="tip">還沒有片段。播放到想要的位置後按「＋ 從播放位置新增一段」。</p>'; }
  function markSel() { document.querySelectorAll('#segs .srow').forEach((r) => r.classList.toggle('sel', +r.dataset.i === sel)); }
  function rowT(i) { const r = $(`#segs .srow[data-i="${i}"] .t`), s = segs()[i]; if (r && s) r.textContent = `${fmt(s.start)} – ${fmt(s.end)}`; }

  document.addEventListener('click', (e) => {
    if (!it || usingOld || !e.target.closest('#segs')) return;
    const row = e.target.closest('.srow'); if (!row) return;
    const i = +row.dataset.i, s = segs()[i]; if (!s) return;
    const t = e.target, was = sel;
    if (t.dataset.mv) { setStart(s, s.start + parseFloat(t.dataset.mv)); sel = i; ED.changed(); draw(); cards(); side(); playSeg(i); return; }
    if (t.hasAttribute('data-try')) { if (was !== i) { sel = i; side(); } playSeg(i); return; }
    if (t.hasAttribute('data-del')) { segs().splice(i, 1); sel = Math.min(sel, segs().length - 1); ED.changed(); draw(); cards(); side(); return; }
    if (t.matches('input, select, textarea')) { if (was !== i) { sel = i; draw(); markSel(); side(); } return; }
    sel = i; draw(); markSel(); side();
  });
  document.addEventListener('change', (e) => {
    if (!it || usingOld || !e.target.hasAttribute || !e.target.hasAttribute('data-len')) return;
    const row = e.target.closest('.srow'); if (!row) return;
    const s = segs()[+row.dataset.i], v = parseFloat(e.target.value);
    if (s && v > 0) s.end = r1(dur ? Math.min(dur, s.start + v) : s.start + v);
    ED.changed(); draw(); cards(); side();
  });
  // 時間軸：點一下移動播放位置；拖曳片段移動
  document.addEventListener('pointerdown', (e) => {
    const tl = $('#tl'); if (!it || usingOld || !tl || !tl.contains(e.target)) return;
    e.preventDefault();
    const seg = e.target.closest('.seg'), t = tOfX(e.clientX);
    if (seg) { const i = +seg.dataset.i; sel = i; drag = { i, t0: t, s0: segs()[i].start, moved: false }; draw(); markSel(); side(); return; }
    if (el) { el.currentTime = t; lastT = t; playhead(); }
  });
  document.addEventListener('pointermove', (e) => {
    if (!drag || !it) return;
    drag.moved = true; setStart(segs()[drag.i], drag.s0 + tOfX(e.clientX) - drag.t0); draw(); rowT(drag.i);
  });
  document.addEventListener('pointerup', () => {
    if (!drag) return; const g = drag; drag = null;
    if (!g.moved) return;
    ED.changed(); cards(); side(); playSeg(g.i);
  });
  document.addEventListener('keydown', (e) => {
    if (!it || usingOld || !el || e.target.matches('input, select, textarea')) return;
    if (e.key === ' ') { e.preventDefault(); $('#m-play').click(); }
  });
  window.addEventListener('resize', () => { if (it && !usingOld) draw(); });

  /* ================= 右欄：被選的那一段，一格一行 ================= */
  const line = (label, body, extra) => `<div class="i3row"><span class="i3l">${label}</span><div class="i3b">${body}${extra ? `<small class="tip">${extra}</small>` : ''}</div></div>`;
  const STATE_BTNS = { 未審查: [['submit', '送審查'], ['reject', '不採用']], 已核准: [['back', '回未審'], ['reject', '不採用']], 不採用: [['back', '回未審'], ['submit', '送審查']] };
  const segName = (g) => `${fileOf(it).replace(/\.[^.]+$/, '')}-${sidNo(g.sid) || segs().indexOf(g) + 1}`;
  function actHTML() {
    const g = segs()[sel];
    if (!g) return line('動作', '<span class="tip">這部影片還沒有片段</span>');
    const cur = stOfSeg(g), sent = sentSeg(it, g);
    const sb = STATE_BTNS[cur].map(([a, n]) => `<button type="button" class="act-${a}${a === 'submit' && cur === '未審查' && sent ? ' on' : ''}" data-act="${a}">${n}</button>`).join('');
    return line('動作', `<div class="choice i3st">${sb}</div>`, `目前：${cur}${cur === '未審查' && sent ? '（已送審）' : ''}`);
  }
  function bindAct() { $('#side').querySelectorAll('[data-act]').forEach((b) => (b.onclick = () => act(b.dataset.act))); }
  function side() {
    const S = $('#side'), keep = S.scrollTop, g = segs()[sel];
    const seg = g ? line('名稱', `<div class="ro">${esc(segName(g))}</div>`)
      + line('內容', `<textarea data-seg="subject" rows="3" placeholder="主題或台詞">${esc(g.subject || '')}</textarea>`)
      + line('暫停點', `<input type="number" step="0.1" min="${g.start}" max="${g.end}" data-pause value="${g.pause != null ? g.pause : ''}" placeholder="不暫停" style="width:7em"> 秒 <button type="button" class="small" data-pnow>設為目前播放位置</button> <button type="button" class="small" data-pclr>清除</button>`, `可不填；要在 ${fmt(g.start)}～${fmt(g.end)} 之間（影片檔的時間）`) : '';
    S.innerHTML = actHTML() + seg
      + line('作品', `<input data-txt="work" value="${esc(st.work || '')}" autocomplete="off">`, '整部影片共用')
      + line('補充說明', `<textarea data-txt="note" rows="3" placeholder="洩題提醒、待修原因…">${esc(st.note || '')}</textarea>`, '整部影片共用')
      + (g ? line('素材編號', `<div class="ro">${esc(g.sid)}</div>`) : line('素材編號', `<div class="ro">${esc(it.id)}</div>`))
      + line('影片位置', `<div class="ro">${esc(it.file)}</div>`)
      + (g ? line('審查日期', `<div class="ro">${esc(g.date || '尚未審查')}</div>`) : '');
    S.querySelectorAll('[data-txt]').forEach((n) => n.addEventListener('input', () => { const k = n.dataset.txt; if (n.value === '') delete st[k]; else st[k] = n.value; ED.changed(); }));
    S.querySelectorAll('[data-seg]').forEach((n) => n.addEventListener('input', () => { const s = segs()[sel]; if (!s) return; if (n.value === '') delete s.subject; else s.subject = n.value; ED.changed(); }));
    const setPause = (v) => { const s = segs()[sel]; if (!s) return; if (v == null || v === '' || isNaN(v)) delete s.pause; else s.pause = r1(Math.max(s.start, Math.min(s.end, +v))); ED.changed(); cards(); side(); };
    const pi = S.querySelector('[data-pause]'); if (pi) pi.addEventListener('change', () => setPause(pi.value));
    const pn = S.querySelector('[data-pnow]'); if (pn) pn.onclick = () => { if (el) setPause(el.currentTime); };
    const pc = S.querySelector('[data-pclr]'); if (pc) pc.onclick = () => setPause(null);
    bindAct();
    S.scrollTop = keep;
  }
  // 順序：先同一部影片後面的段，再下一部影片（照左欄順序），繞回前面；只找「未審查且還沒送審」的段
  function findNext(me, mySel) {
    const order = rowsOf().map((r) => r.x), idx = order.indexOf(me), ok = (x, g) => stOfSeg(g) === '未審查' && !sentSeg(x, g);
    const mine = stOf(me).segments;
    for (let i = mySel + 1; i < mine.length; i++) if (ok(me, mine[i])) return { x: me, i };
    for (let k = 1; k < order.length; k++) {
      const x = order[(idx + k) % order.length], sg = stOf(x).segments, i = sg.findIndex((g) => ok(x, g));
      if (i >= 0) return { x, i };
    }
    for (let i = 0; i < Math.min(mySel, mine.length); i++) if (ok(me, mine[i])) return { x: me, i };
    return null;
  }
  // 動作按鈕：未審查時按「送審查」「不採用」＝這一段看完，自動跳到下一個未審查的段
  function act(a) {
    const g = segs()[sel]; if (!g) return;
    const was = stOfSeg(g), me = it, mySel = sel;
    if (a === 'submit') { g.state = '未審查'; g.submit = true; }
    else if (a === 'reject') { g.state = '不採用'; delete g.submit; }
    else { g.state = '未審查'; delete g.submit; delete g.sent; }
    ED.changed();
    if (was !== '未審查' || a === 'back') { side(); cards(); draw(); return; }
    const next = findNext(me, mySel);
    if (next && next.x === me) { sel = next.i; side(); cards(); draw(); }
    else if (next) { wantSel = next.i; ED.open(next.x.uid); }
    else {
      ED.close(); $('#bar').innerHTML = '<h2>未審查已經全部看完</h2>'; $('#side').innerHTML = '';
      $('#stage').innerHTML = '<p class="tip i3done">未審查已經全部看完。已按「送審查」的段留在未審查，等偏執素材控處理。</p>'; ED.renderList();
    }
  }

  /* ================= 自動退回與匯出 ================= */
  const core = (g) => ({ start: g.start, end: g.end, pause: g.pause == null ? null : g.pause, subject: String(g.subject || '').trim() });
  // 已核准的段，自己的起訖、內容有改，或整部共用的作品、補充說明有改，就退回未審查並自動送審查（老大 12-24）；回傳是否有退回
  ED.vidAutoBack = (item, s) => {
    const o = item.orig, bySid = {}; (o.segments || []).forEach((g) => { bySid[g.sid] = g; });
    const shared = (s.work || '') !== (o.work || '') || (s.note || '') !== (o.note || '');
    let hit = false;
    (s.segments || []).forEach((g) => {
      if (stOfSeg(g) !== '已核准') return;
      const b = bySid[g.sid];
      if (shared || !b || JSON.stringify(core(g)) !== JSON.stringify(core(b))) { g.state = '未審查'; g.submit = true; hit = true; }
    });
    return hit;
  };
  // 匯出：回傳這部影片要寫進【編輯結果】的每一行（物件）
  ED.vidExport = (item, d) => {
    if (ED.vidStale(item, d)) { d = Object.assign({}, d); delete d.segments; } // 舊草稿的片段不匯出
    const o = item.orig, s = Object.assign({}, o, d), out = [], bySid = {}, seen = {};
    (o.segments || []).forEach((g) => { bySid[g.sid] = g; });
    (s.segments || []).forEach((g) => {
      const b = bySid[g.sid]; seen[g.sid] = 1;
      const act = g.submit ? '送審查' : stOfSeg(g) === '不採用' && (!b || stOfSeg(b) !== '不採用') ? '不採用' : stOfSeg(g) === '未審查' && b && stOfSeg(b) !== '未審查' ? '回未審' : '';
      if (!b) { const l = { mid: item.id, sid: g.sid, start: g.start, end: g.end, subject: String(g.subject || '').trim(), new: true }; if (g.pause != null) l.pause = g.pause; if (act) l.action = act; out.push(l); return; }
      const l = { mid: item.id, sid: g.sid }, c = core(g), cb = core(b);
      ['start', 'end', 'pause', 'subject'].forEach((k) => { if (c[k] !== cb[k]) l[k] = c[k]; }); // pause 清除時匯出 null
      if (act) l.action = act;
      if (Object.keys(l).length > 2) out.push(l);
    });
    (o.segments || []).forEach((b) => { if (!seen[b.sid]) out.push({ mid: item.id, sid: b.sid, action: '刪除' }); });
    const sh = { mid: item.id };
    if ((s.work || '') !== (o.work || '')) sh.work = s.work || '';
    if ((s.note || '') !== (o.note || '')) sh.note = s.note || '';
    if (Object.keys(sh).length > 1) out.push(sh);
    return out;
  };
})();
