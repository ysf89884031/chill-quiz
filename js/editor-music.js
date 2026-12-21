/* 題庫編輯頁：聲音分頁（2026-12-20 新版，老大看過樣本說「改」）
   資料來源 bank/music.json（js/editor.js 的 QUIZ.addMusic 建成 ED.items，item.music＝true）；一首歌一個項目，片段 segments 直接用 music.json 的欄位名稱。
   儲存、匯出【編輯結果】沿用 js/editor.js 的草稿機制（自動暫存、只存這台電腦）：
   匯出每筆＝{"mid", 老大改過的欄位, "segments": 整個片段陣列（有改片段時）, "action"}，action＝送審查／不採用／回未審；一般片段不寫 mode。
   左欄：未審查、已核准（先依 play 分第二層）、不採用；右欄一格一行；中欄是音檔名稱、播放鈕、完整音軌波形與片段卡。
   舊格式的聲音項目（songs.json、inbox 的音檔、題庫裡的聲音題）不再列在這個分頁，萬一被打開才沿用 js/editor-media.js。 */
(function () {
  'use strict';
  if (!window.ED || !ED.panes || !ED.panes.audio) return;
  const { $, esc } = ED;
  const OLD = ED.panes.audio, OLD_PRIMARY = ED.audioPrimary;
  const PLAYS = ['空耳', '猜作品', '猜歌手', '猜歌名', '歌詞填空', '系列背景'];
  const PARTS = ['前奏', '主歌', '副歌', '中間', '整首'], ROLES = ['題目', '答案', '素材'], MODES = ['一般', '空耳', '歌詞填空', '倒放'];
  const RC = { 題目: 'nq', 答案: 'na', 素材: 'nm' };
  const SEG_KEYS = ['sid', 'start', 'end', 'part', 'role', 'mode', 'lyrics', 'pause', 'original', 'mondegreen'], TXT = ['lyrics', 'pause', 'original', 'mondegreen'];
  const MODE_FIELDS = { 空耳: ['original', 'mondegreen'], 歌詞填空: ['lyrics', 'pause'] }; // 各片段玩法保留的欄位（music.json：其他玩法不能寫這些）
  const LEN = 10, SK = 'chill-editor-sections';
  const r1 = (v) => Math.round(v * 10) / 10;
  const fmt = (t) => ED.fmt(t);

  ED.audioPrimary = (x) => (x.music ? x : OLD_PRIMARY ? OLD_PRIMARY(x) : x);
  // 匯出、比對用：欄位順序固定、空的不寫、一般片段不寫 mode
  ED.musCleanSegs = (arr) => (Array.isArray(arr) ? arr : []).map((g) => {
    const o = {};
    SEG_KEYS.forEach((k) => { let v = g[k]; if (typeof v === 'string') v = ['lyrics', 'original', 'mondegreen'].includes(k) ? v.trim() : v; if (v == null || v === '' || (k === 'mode' && v === '一般')) return; o[k] = v; });
    return o;
  });

  const mus = () => ED.items.filter((x) => x.music);
  const stOf = (x) => (x === ED.cur && ED.state ? ED.state : ED.stateOf(x));
  const nameOf = (x, s) => { const a = s.singer || s.work; return a ? `${a}｜${s.title || x.id}` : s.title || x.id; };
  const sentOf = (x, s) => !!((s.submit && !ED.wasSent(x.uid)) || x.orig.sent); // 已送出的送審查不再顯示「已送審」（老大 12-21）
  const needFill = (s) => s.play === '歌詞填空' && !(s.segments || []).some((g) => String(g.lyrics || '').trim());
  const fileOf = (x) => { const n = String(x.file || '').split('/').pop(); try { return decodeURIComponent(n); } catch (e) { return n; } };
  const urlOf = (f) => String(f).split('/').map(encodeURIComponent).join('/');
  const cmp = (a, b) => a.name.localeCompare(b.name, 'zh-Hant') || a.x.id.localeCompare(b.x.id);
  const rowsOf = () => mus().map((x) => { const s = stOf(x); return { x, s, name: nameOf(x, s), sent: sentOf(x, s) }; }).sort(cmp);
  ED.musTabText = () => { const r = rowsOf(); return `${r.length}・未審查 ${r.filter((q) => q.s.state === '未審查').length}`; };

  /* ================= 左欄 ================= */
  ED.musList = () => {
    ED.view = 'edit';
    const bar = $('#lbar');
    // 左欄最上方搜尋框（老大 12-21）：比對名稱與素材編號；有字時符合的分組全部展開
    if (bar.dataset.tab !== 'mus3' || !$('#lq')) { bar.dataset.tab = 'mus3'; bar.dataset.by = ''; bar.dataset.cf = ''; bar.innerHTML = '<input type="search" id="lq" class="lq" placeholder="搜尋名稱或素材編號">'; const q = $('#lq'); ED.lq = ''; q.value = ''; q.oninput = () => { ED.lq = q.value; ED.renderList(); }; }
    const qq = (ED.lq || '').trim().toLowerCase();
    const rows = rowsOf().filter((r) => !qq || (r.name + ' ' + r.x.id).toLowerCase().includes(qq)), secs = ED.store.get(SK, {});
    const sec = (id, name, n, body, cls, def, has) => {
      const open = qq ? n > 0 : has && ED._opening ? (secs[id] = true) : id in secs ? secs[id] : def;
      return `<button type="button" class="sec-h ${cls || ''}" data-sec="${esc(id)}"><span class="ar">${open ? '▾' : '▸'}</span><span class="nm">${esc(name)}</span><span class="cnt">${n}</span></button>` + (open ? body() : '');
    };
    const row = (r, cls) => `<button type="button" class="item i2row${cls || ''}${ED.cur === r.x ? ' on' : ''}${ED.draft[r.x.uid] ? ' changed' : ''}" data-uid="${esc(r.x.uid)}"><i></i><span class="lb">${esc(r.name)}${r.s.state === '未審查' && r.sent ? '<em class="i2t sent">已送審</em>' : ''}${needFill(r.s) ? '<em class="i2t fill">待填詞</em>' : ''}</span></button>`;
    const has = (arr) => arr.some((r) => r.x === ED.cur);
    const by = (s) => rows.filter((r) => r.s.state === s);
    const un = by('未審查'), ap = by('已核准'), no = by('不採用');
    const playOf = (r) => (PLAYS.includes(r.s.play) ? r.s.play : '未分配');
    const apBody = () => PLAYS.concat(['未分配']).map((p) => {
      const sub = ap.filter((r) => playOf(r) === p); if (!sub.length) return '';
      return sec('mus3:已核准|' + p, p, sub.length, () => sub.map((r) => row(r, ' in2')).join(''), 'i2k', false, has(sub));
    }).join('');
    $('#list').innerHTML = sec('mus3:未審查', '未審查', un.length, () => un.map((r) => row(r)).join('') || '<p class="empty">沒有項目</p>', '', true, has(un))
      + sec('mus3:已核准', '已核准', ap.length, apBody, '', false, has(ap))
      + sec('mus3:不採用', '不採用', no.length, () => no.map((r) => row(r)).join('') || '<p class="empty">沒有項目</p>', '', false, has(no));
    ED.store.set(SK, secs);
  };

  /* ================= 中欄 ================= */
  let it = null, st = null, el = null, dur = 0, peaks = null, abuf = null, sel = -1, stopAt = null, raf = 0, drag = null, actx = null, usingOld = false, lastUid = '', lastT = 0, rvNode = null, rvIdx = -1;
  const memo = {}, stash = {}; // memo：每首歌用過的最大片段號（刪除的不重用）；stash：切換片段玩法時暫時收起的歌詞、暫停點（切回來還在）
  const segs = () => st.segments;
  const endOf = (s) => (s.end == null ? dur : s.end);
  const pct = (t) => (dur ? (t / dur) * 100 : 0);
  const tOfX = (x) => { const r = $('#tl').getBoundingClientRect(); return Math.max(0, Math.min(dur, ((x - r.left) / r.width) * dur)); };
  const sidNo = (x) => +((String(x || '').match(/-(\d+)$/) || [])[1]) || 0;
  const totalLen = () => dur || (el && el.duration) || 0;
  function nextSid() {
    const m = Math.max(memo[it.uid] || 0, ...(it.orig.segments || []).map((g) => sidNo(g.sid)), ...segs().map((g) => sidNo(g.sid)));
    memo[it.uid] = m + 1; return `${it.id}-${String(m + 1).padStart(2, '0')}`;
  }
  const setHead = () => { const h2 = $('#bar h2'); if (h2) { h2.textContent = fileOf(it); const m = document.createElement('small'); m.className = 'i3mid'; m.textContent = '　' + it.id; h2.appendChild(m); } };

  ED.panes.audio = {
    open(item, state) {
      if (!item.music) { usingOld = true; it = null; return OLD.open(item, state); }
      usingOld = false; stopAll(); lastT = 0;
      if (lastUid !== item.uid) { const sd = $('#side'); if (sd) sd.scrollTop = 0; }
      lastUid = item.uid; it = item; st = state; st.segments = st.segments || []; sel = st.segments.length ? 0 : -1; dur = 0; peaks = null; abuf = null;
      $('#ctl').innerHTML = ''; setHead();
      const stg = $('#stage'); stg.className = 'stage';
      stg.innerHTML = `<div class="media mus"><audio id="m-el" src="${esc(urlOf(it.file))}" preload="auto"></audio>
        <div class="mctl"><button type="button" id="m-play">▶ 播放</button><button type="button" id="m-add">＋ 從播放位置新增一段</button><button type="button" id="m-revert" title="清掉這一首還沒送出的修改，回到題庫目前的版本">還原</button><span class="time" id="m-time">0:00.0 / --</span></div>
        <div class="tl" id="tl"><canvas id="wave"></canvas><div class="ph" id="ph"></div></div><div class="segs" id="segs"></div></div>`;
      el = $('#m-el');
      el.addEventListener('loadedmetadata', () => { dur = el.duration || dur; draw(); });
      el.addEventListener('error', () => { $('#m-time').textContent = '檔案讀取失敗'; });
      el.addEventListener('pause', () => { const b = $('#m-play'); if (b) b.textContent = '▶ 播放'; });
      el.addEventListener('play', () => { const b = $('#m-play'); if (b) b.textContent = '❚❚ 暫停'; tick(); });
      $('#m-play').onclick = () => { stopReverse(); stopAt = null; if (el.paused) el.play(); else el.pause(); };
      $('#m-add').onclick = () => addSeg(el.currentTime || lastT);
      const uid = it.uid;
      $('#m-revert').onclick = () => { delete ED.draft[uid]; ED.saveDraft(); ED.open(uid); };
      waveform(); side(); draw(); cards();
    },
    leave() {
      if (usingOld) { usingOld = false; return OLD.leave(); }
      stopAll(); if (el) { el.pause(); el.removeAttribute('src'); el.load(); }
      cancelAnimationFrame(raf); it = null; el = null; drag = null; abuf = null;
    },
  };

  async function waveform() {
    const file = it.file;
    try {
      const buf = await (await fetch(urlOf(file))).arrayBuffer();
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      const ab = await actx.decodeAudioData(buf);
      if (!it || it.file !== file) return;
      abuf = ab;
      const ch = ab.getChannelData(0), N = 1200, step = Math.floor(ch.length / N) || 1;
      peaks = new Float32Array(N);
      for (let i = 0; i < N; i++) { let m = 0; for (let j = i * step, e = Math.min(ch.length, j + step); j < e; j += 4) m = Math.max(m, Math.abs(ch[j])); peaks[i] = m; }
      dur = dur || ab.duration;
      draw(); cards();
    } catch (e) { /* 沒有聲音或無法解碼：只畫時間軸 */ }
  }
  function draw() {
    const tl = $('#tl'); if (!tl) return;
    const c = $('#wave'), W = (c.width = tl.clientWidth * 2), H = (c.height = tl.clientHeight * 2), g = c.getContext('2d');
    g.clearRect(0, 0, W, H); g.fillStyle = 'rgba(47,109,181,.55)';
    if (peaks) { const n = peaks.length; for (let x = 0; x < W; x++) { const p = peaks[Math.floor((x / W) * n)] || 0, h = Math.max(1, p * H * 0.9); g.fillRect(x, (H - h) / 2, 1, h); } } else g.fillRect(0, H / 2 - 1, W, 2);
    if (dur) {
      g.fillStyle = 'rgba(31,42,55,.5)'; g.font = '20px sans-serif';
      const stepT = dur > 600 ? 60 : dur > 180 ? 30 : 10;
      for (let t = 0; t <= dur; t += stepT) { const x = (t / dur) * W; g.fillRect(x, H - 14, 2, 14); g.fillText(fmt(t).replace(/\.0$/, ''), x + 4, H - 4); }
    }
    tl.querySelectorAll('.seg').forEach((n) => n.remove());
    segs().forEach((s, i) => {
      const d = document.createElement('div');
      d.className = `seg ${RC[s.role] || 'nm'}${i === sel ? ' sel' : ''}`; d.dataset.i = i;
      d.style.left = pct(s.start) + '%'; d.style.width = Math.max(0.4, pct(endOf(s) - s.start)) + '%';
      d.innerHTML = `<b>${i + 1} ${esc(s.part)}</b>`; tl.appendChild(d);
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
  function stopReverse() { if (rvNode) { const n = rvNode; rvNode = null; try { n.stop(); } catch (e) { /* 已停 */ } } rvIdx = -1; refreshRv(); }
  function stopAll() { stopReverse(); stopAt = null; }
  function refreshRv() { document.querySelectorAll('.rvplay').forEach((b) => { const on = +b.closest('.srow').dataset.i === rvIdx; b.textContent = on ? '■' : '▶'; b.classList.toggle('on', on); }); }
  function playSeg(i, to) {
    const s = segs()[i]; if (!s || !el) return;
    stopReverse(); sel = i; el.currentTime = s.start; lastT = s.start; stopAt = to != null ? to : endOf(s); el.play(); draw(); markSel();
  }
  function playReverse(i) {
    const s = segs()[i]; if (!s) return;
    if (rvIdx === i) { stopReverse(); return; }
    stopReverse();
    if (!abuf || !actx) { ED.toast('音檔還在解碼，等波形出現再按'); return; }
    if (el) el.pause(); stopAt = null;
    const sr = abuf.sampleRate, a = Math.floor(s.start * sr), b = Math.min(abuf.length, Math.floor(endOf(s) * sr)), n = b - a; if (n <= 0) return;
    const nb = actx.createBuffer(abuf.numberOfChannels, n, sr);
    for (let c = 0; c < abuf.numberOfChannels; c++) { const src = abuf.getChannelData(c), dst = nb.getChannelData(c); for (let k = 0; k < n; k++) dst[k] = src[b - 1 - k]; }
    const node = actx.createBufferSource(); node.buffer = nb; node.connect(actx.destination);
    node.onended = () => { if (rvNode === node) { rvNode = null; rvIdx = -1; refreshRv(); } };
    rvNode = node; rvIdx = i; sel = i; if (actx.resume) actx.resume(); node.start(); refreshRv(); markSel();
  }

  /* ---------- 片段操作 ---------- */
  function setStart(s, t) {
    const len = endOf(s) - s.start || LEN;
    s.start = r1(Math.max(0, Math.min(t, dur ? dur - Math.min(len, dur) : t)));
    s.end = r1(dur ? Math.min(dur, s.start + len) : s.start + len);
  }
  const NEW_PARTS = ['前奏', '副歌', '中間'];
  // 一首歌只有 1 段時性質只能是素材；2 段以上才能選題目、答案（老大 12-21）
  const solo = () => segs().length === 1, lockMode = (g) => g.mode === '空耳' || g.mode === '歌詞填空';
  function soloFix() { if (solo() && segs()[0].role !== '素材') { segs()[0].role = '素材'; return true; } return false; }
  function addSeg(t) {
    const d = totalLen(), start = r1(d ? Math.min(t, Math.max(0, d - LEN)) : t), end = r1(Math.min(d || start + LEN, start + LEN));
    // 新增片段的預設段落（老大 12-21）：第 1 段＝整首，之後依次 前奏→副歌→中間 循環
    const n = segs().length, part = n === 0 ? '整首' : NEW_PARTS[(n - 1) % NEW_PARTS.length];
    segs().push(part === '整首' ? { sid: nextSid(), start: 0, end: r1(d || LEN), part, role: '素材' } : { sid: nextSid(), start, end, part, role: '題目' }); sel = segs().length - 1;
    soloFix(); ED.changed(); draw(); cards();
  }
  function setMode(s, m) { // 玩法不用的歌詞、暫停點先收起來（music.json 不能寫），切回來再還原
    const bx = (stash[it.uid] = stash[it.uid] || {}), box = (bx[s.sid] = bx[s.sid] || {}), keep = MODE_FIELDS[m] || [];
    TXT.forEach((k) => { if (k in s && !keep.includes(k)) { box[k] = s[k]; delete s[k]; } });
    keep.forEach((k) => { if (!(k in s) && k in box) s[k] = box[k]; });
    if (m === '一般') delete s.mode; else s.mode = m;
    if (m === '空耳' || m === '歌詞填空') s.role = '素材'; // 空耳、歌詞填空固定是素材（老大 12-21）
  }
  function setPart(s, v) {
    const was = s.part, bx = (stash[it.uid] = stash[it.uid] || {}), box = (bx[s.sid] = bx[s.sid] || {});
    s.part = v;
    if (v === '整首') { box.range = [s.start, s.end]; s.start = 0; s.end = r1(totalLen() || s.end || LEN); s.role = '素材'; setMode(s, '一般'); }
    else if (was === '整首') { // 從整首切走：還原切成整首前的範圍；沒有就從 0 秒起 LEN 秒（老大 12-20）
      const [a, b] = box.range && box.range[1] - box.range[0] < (totalLen() || Infinity) - 0.05 ? box.range : [0, LEN];
      s.start = r1(a); s.end = r1(Math.min(b, totalLen() || b)); delete box.range;
    }
    else if (v === '前奏' && (s.mode === '空耳' || s.mode === '歌詞填空')) setMode(s, '一般');
  }
  function nextMode(s) {
    let i = MODES.indexOf(s.mode || '一般');
    do i = (i + 1) % MODES.length; while (s.part === '前奏' && (MODES[i] === '空耳' || MODES[i] === '歌詞填空'));
    return MODES[i];
  }
  const pauseHTML = (s) => `<div class="col"><span class="tip">暫停點：<b>${s.pause != null ? fmt(s.pause) : '還沒設定'}</b>${s.mode === '歌詞填空' ? '（出題時播到這裡停下、顯示空格）' : '（播到這裡停下，等主持人公布）'}</span><div><button type="button" class="small primary" data-pz>⏸ 記下目前播放位置</button> <button type="button" class="small" data-pzmv="-0.5">−0.5</button> <button type="button" class="small" data-pzmv="0.5">+0.5</button> <button type="button" class="small" data-pztry>▶ 試聽到暫停點</button></div></div>`;
  function card(s, i) {
    const whole = s.part === '整首', mode = s.mode || '一般', m = MODES.indexOf(mode), dis = whole ? ' disabled' : '';
    const ex = mode === '空耳' ? `<div class="ex"><div class="two"><label class="col"><span class="tip"><b>原歌詞</b>（公布時顯示並播放這一段）</span><textarea data-f="original">${esc(s.original || '')}</textarea></label><label class="col"><span class="tip"><b>空耳歌詞</b>（出題時大字顯示）</span><textarea data-f="mondegreen">${esc(s.mondegreen || '')}</textarea></label></div></div>` // 空耳不設暫停點（老大 12-21）
      : mode === '歌詞填空' ? `<div class="ex"><label class="col"><span class="tip"><b>歌詞</b>（要挖空的字用 [ ] 框起來，例如：愛像一陣風，吹完它就[走]）</span><textarea data-f="lyrics">${esc(s.lyrics || '')}</textarea></label>${pauseHTML(s)}</div>` : '';
    return `<div class="srow aud ${RC[s.role] || 'nm'}${i === sel ? ' sel' : ''}" data-i="${i}"><div class="sline"><div class="sl"><b>第 ${i + 1} 段</b><span class="t">${fmt(s.start)} – ${fmt(endOf(s))}</span>
      <button type="button" class="small" data-mv="-1"${dis}>−1 秒</button><button type="button" class="small" data-mv="-0.5"${dis}>−0.5</button><button type="button" class="small" data-mv="0.5"${dis}>+0.5</button><button type="button" class="small" data-mv="1"${dis}>+1 秒</button>
      長度 <input type="number" min="1" step="0.5" data-len value="${r1(endOf(s) - s.start)}"${dis}> 秒
      <button type="button" class="small primary" data-try>▶ 試聽</button><button type="button" class="small" data-del>刪除</button></div>
      <div class="caps"><button type="button" class="cap part pt${PARTS.indexOf(s.part)}" data-cap="part" title="按一下切換：前奏→主歌→副歌→中間→整首">${esc(s.part)}<small>↻</small></button>
        <button type="button" class="cap nat ${RC[s.role] || 'nm'}${whole || solo() || lockMode(s) ? ' off' : ''}" data-cap="role" title="${whole ? '整首固定是素材' : lockMode(s) ? '空耳、歌詞填空固定是素材' : solo() ? '只有 1 段時固定是素材，2 段以上才能選題目、答案' : '按一下切換：題目→答案→素材'}">${esc(s.role)}${whole || solo() || lockMode(s) ? '' : '<small>↻</small>'}</button>
        ${mode === '倒放' ? `<button type="button" class="rvplay" data-rv title="倒著播這一段">▶</button>` : ''}<button type="button" class="cap mode m${m}${whole ? ' off' : ''}" data-cap="mode" title="${whole ? '整首固定是一般' : '按一下切換：一般→空耳→歌詞填空→倒放'}">${mode}${whole ? '' : '<small>↻</small>'}</button></div></div>${ex}</div>`;
  }
  function cards() { const b = $('#segs'); if (b) b.innerHTML = segs().length ? segs().map(card).join('') : '<p class="tip">還沒有片段。播放到想要的位置後按「＋ 從播放位置新增一段」。</p>'; refreshRv(); }
  function markSel() { document.querySelectorAll('#segs .srow').forEach((r) => r.classList.toggle('sel', +r.dataset.i === sel)); }
  function rowT(i) { const r = $(`#segs .srow[data-i="${i}"] .t`), s = segs()[i]; if (r && s) r.textContent = `${fmt(s.start)} – ${fmt(endOf(s))}`; }

  document.addEventListener('click', (e) => {
    if (!it || usingOld || !e.target.closest('#segs')) return;
    const row = e.target.closest('.srow'); if (!row) return;
    const i = +row.dataset.i, s = segs()[i]; if (!s) return;
    const t = e.target;
    if (t.hasAttribute('data-pz') || t.dataset.pzmv) {
      const v = t.dataset.pzmv ? (s.pause != null ? s.pause : s.start) + parseFloat(t.dataset.pzmv) : el.currentTime || lastT;
      if (v <= s.start || v >= endOf(s)) { ED.toast('暫停點要在這一段的開始和結束之間：先按「▶ 試聽」，聽到想停的地方按暫停，再按「記下目前播放位置」'); return; }
      s.pause = r1(v); sel = i; ED.changed(); cards(); return;
    }
    if (t.hasAttribute('data-pztry')) { if (s.pause != null) playSeg(i, s.pause); return; }
    const cap = t.closest('[data-cap]');
    if (cap) {
      if (cap.classList.contains('off')) return;
      sel = i; const k = cap.dataset.cap;
      if (k === 'part') setPart(s, PARTS[(PARTS.indexOf(s.part) + 1) % PARTS.length]);
      else if (k === 'role') s.role = ROLES[(ROLES.indexOf(s.role) + 1) % ROLES.length];
      else setMode(s, nextMode(s));
      ED.changed(); draw(); cards(); return;
    }
    if (t.closest('[data-rv]')) { playReverse(i); return; }
    if (t.dataset.mv) { setStart(s, s.start + parseFloat(t.dataset.mv)); sel = i; ED.changed(); draw(); cards(); playSeg(i); }
    else if (t.hasAttribute('data-try')) playSeg(i);
    else if (t.hasAttribute('data-del')) { stopReverse(); segs().splice(i, 1); sel = Math.min(sel, segs().length - 1); soloFix(); ED.changed(); draw(); cards(); }
    else if (!t.matches('input, select, textarea')) { sel = i; draw(); markSel(); }
  });
  document.addEventListener('change', (e) => {
    if (!it || usingOld || !e.target.hasAttribute || !e.target.hasAttribute('data-len')) return;
    const row = e.target.closest('.srow'); if (!row) return;
    const s = segs()[+row.dataset.i], v = parseFloat(e.target.value);
    if (s && v > 0) s.end = r1(dur ? Math.min(dur, s.start + v) : s.start + v);
    ED.changed(); draw(); cards();
  });
  document.addEventListener('input', (e) => {
    if (!it || usingOld || !e.target.dataset || !e.target.dataset.f || !e.target.closest('#segs')) return;
    const row = e.target.closest('.srow'), s = segs()[+row.dataset.i]; if (!s) return;
    s[e.target.dataset.f] = e.target.value; ED.changed();
  });
  // 時間軸：點一下移動播放位置；拖曳片段（整首除外）移動
  document.addEventListener('pointerdown', (e) => {
    const tl = $('#tl'); if (!it || usingOld || !tl || !tl.contains(e.target) || !dur) return;
    e.preventDefault();
    const seg = e.target.closest('.seg'), t = tOfX(e.clientX);
    if (seg) { const i = +seg.dataset.i; sel = i; if (segs()[i].part !== '整首') drag = { i, t0: t, s0: segs()[i].start, moved: false }; draw(); markSel(); return; }
    el.currentTime = t; lastT = t; playhead();
  });
  document.addEventListener('pointermove', (e) => {
    if (!drag || !it) return;
    drag.moved = true; setStart(segs()[drag.i], drag.s0 + tOfX(e.clientX) - drag.t0); draw(); rowT(drag.i);
  });
  document.addEventListener('pointerup', () => {
    if (!drag) return; const g = drag; drag = null;
    if (!g.moved) return;
    ED.changed(); cards(); playSeg(g.i);
  });
  document.addEventListener('keydown', (e) => {
    if (!it || usingOld || !el || e.target.matches('input, select, textarea')) return;
    if (e.key === ' ') { e.preventDefault(); $('#m-play').click(); }
  });
  window.addEventListener('resize', () => { if (it && !usingOld) draw(); });

  /* ================= 右欄：一格一行 ================= */
  const line = (label, body, extra) => `<div class="i3row"><span class="i3l">${label}</span><div class="i3b">${body}${extra ? `<small class="tip">${extra}</small>` : ''}</div></div>`;
  const STATE_BTNS = { 未審查: [['submit', '送審查'], ['reject', '不採用']], 已核准: [['back', '回未審'], ['reject', '不採用']], 不採用: [['back', '回未審'], ['submit', '送審查']] };
  function actHTML() {
    const cur = st.state || '未審查', sent = sentOf(it, st);
    const sb = STATE_BTNS[cur].map(([a, n]) => `<button type="button" class="act-${a}${a === 'submit' && cur === '未審查' && sent ? ' on' : ''}" data-act="${a}">${n}</button>`).join('');
    return line('動作', `<div class="choice i3st">${sb}</div>`, `目前：${cur}${cur === '未審查' && sent ? '（已送審）' : ''}`);
  }
  // 已核准的素材一有改動就自動退回未審查（js/editor.js ED.autoBack）：只重畫動作那一列，不動正在輸入的欄位
  ED.panes.audio.refreshAct = () => { if (!it || usingOld) return; const r = $('#side .i3row'); if (!r) return; r.outerHTML = actHTML(); $('#side').querySelectorAll('[data-act]').forEach((b) => (b.onclick = () => act(b.dataset.act))); };
  function side() {
    const S = $('#side'), keep = S.scrollTop;
    const inp = (k) => `<input data-txt="${k}" value="${esc(st[k] || '')}" autocomplete="off">`;
    S.innerHTML = actHTML()
      + line('歌手', inp('singer')) + line('歌名', inp('title'))
      + line('玩法', `<select data-sel="play"><option value="">未選</option>${PLAYS.map((p) => `<option value="${p}"${p === st.play ? ' selected' : ''}>${p}</option>`).join('')}</select>`)
      + line('作品', inp('work')) + line('年份', inp('year'))
      + line('補充說明', `<textarea data-txt="note" rows="3" placeholder="洩題提醒、待修原因…">${esc(st.note || '')}</textarea>`)
      + line('素材編號', `<div class="ro">${esc(it.id)}</div>`) + line('音檔位置', `<div class="ro">${esc(it.file)}</div>`) + line('審查日期', `<div class="ro">${esc((it.raw && it.raw.date) || '尚未審查')}</div>`);
    S.querySelectorAll('[data-txt]').forEach((n) => n.addEventListener('input', () => { const k = n.dataset.txt; if (n.value === '') delete st[k]; else st[k] = n.value; ED.changed(); }));
    S.querySelectorAll('[data-sel]').forEach((n) => n.addEventListener('change', () => { if (n.value) st.play = n.value; else delete st.play; ED.changed(); }));
    S.querySelectorAll('[data-act]').forEach((b) => (b.onclick = () => act(b.dataset.act)));
    S.scrollTop = keep;
  }
  // 動作按鈕：未審查時按「送審查」「不採用」＝這一首看完，自動跳到下一首「未審查且沒有已送審」的歌（照左欄順序）
  function act(a) {
    const was = st.state || '未審查', order = rowsOf().filter((r) => r.s.state === '未審查'), idx = order.findIndex((r) => r.x === it), me = it;
    ED.patchItem(it, () => {
      if (a === 'submit') { st.state = '未審查'; st.submit = true; }
      else if (a === 'reject') { st.state = '不採用'; delete st.submit; }
      else { st.state = '未審查'; delete st.submit; }
    });
    if (was !== '未審查' || a === 'back') { ED.open(me.uid); return; }
    const rest = idx < 0 ? order : order.slice(idx + 1).concat(order.slice(0, idx));
    const next = rest.map((r) => r.x).find((x) => x !== me && stOf(x).state === '未審查' && !sentOf(x, stOf(x)));
    if (next) ED.open(next.uid);
    else {
      ED.close(); $('#bar').innerHTML = '<h2>未審查已經全部看完</h2>'; $('#side').innerHTML = '';
      $('#stage').innerHTML = '<p class="tip i3done">未審查已經全部看完。已按「送審查」的歌留在未審查，等偏執素材控處理。</p>'; ED.renderList();
    }
  }

  // 格式檢查提醒（不擋匯出；偏執素材控寫進 music.json 時 build.py 會檢查）
  ED.musProblems = (item, s) => {
    const out = [];
    (s.segments || []).forEach((g, i) => {
      const n = `第 ${i + 1} 段`;
      if (!(+g.start >= 0) || !(g.end > g.start)) out.push(`${n}的開始、結束時間不對（結束要比開始晚）`);
      if (g.mode === '空耳' && !(String(g.original || '').trim() && String(g.mondegreen || '').trim())) out.push(`${n}是空耳，原歌詞和空耳歌詞都要填`);
      if (g.mode === '歌詞填空' && !/\[[^\]]+\]/.test(g.lyrics || '')) out.push(`${n}是歌詞填空，歌詞要用 [ ] 框出空格`);
      if (g.pause != null && !(g.pause > g.start && g.pause < g.end)) out.push(`${n}的暫停點要在片段的開始和結束之間`);
    });
    return out;
  };
})();
