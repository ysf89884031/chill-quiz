/* 題庫編輯頁：聲音、影片分頁
   - 波形／時間軸：點一下設定起點，從起點往後擷取（預設 10 秒）；片段可以拖曳移動
   - 每一段可以試聽、用 ±0.5／±1 秒微調、改長度、選玩法；一個檔案可以切好幾段，每段一題
   - 影片可以指定預覽圖的時間點 */
(function () {
  'use strict';
  const { $, esc, fmt } = ED;
  const LEN = 10;
  const PLAYS = {
    audio: ['猜歌名', '猜歌手', '空耳（答案播放）', '歌詞填空', '倒放猜歌', '猜主題曲', '聽音效'],
    video: ['看片猜作品', '猜劇情', '靜音猜台詞', '廣告猜品牌'],
  };
  let lastT = 0, it = null, st = null, el = null, dur = 0, peaks = null, sel = 0, stopAt = null, raf = 0, drag = null, actx = null;
  const r1 = (v) => Math.round(v * 10) / 10;
  // 玩法選項：內建＋自己新增過的（存在這台電腦）＋這段目前的
  const CUSTOM = 'chill-editor-plays';
  const plays = (s) => [...new Set(PLAYS[it.tab].concat(ED.store.get(CUSTOM, []), Array.isArray(s.plays) ? s.plays : s.play ? [s.play] : []))];

  ED.panes.audio = ED.panes.video = {
    open(item, state) {
      lastT = 0; it = item; st = state; st.segments = st.segments || []; sel = st.segments.length ? 0 : -1; dur = 0; peaks = null; oneWarn = '';
      const video = it.tab === 'video';
      $('#tools').innerHTML = `<button type="button" id="m-add">＋ 從播放位置新增一段</button>${video ? '<button type="button" id="m-cover">用目前畫面當預覽圖</button>' : ''}`;
      $('#stage').innerHTML = `<div class="media">
        ${video ? `<video id="m-el" src="${esc(it.file)}" preload="auto" playsinline></video>` : `<audio id="m-el" src="${esc(it.file)}" preload="auto"></audio>`}
        <div class="tlbar"><button type="button" id="m-play">▶ 播放</button><span class="time" id="m-time">0:00.0 / --</span>
          <span>點時間軸設定選取片段的起點，片段可以拖曳移動</span></div>
        <div class="tl" id="tl"><canvas id="wave"></canvas><div class="ph" id="ph"></div></div>
        <div class="segs" id="segs"></div></div>`;
      el = $('#m-el');
      el.addEventListener('loadedmetadata', () => { dur = el.duration || dur; draw(); });
      el.addEventListener('error', () => { $('#m-time').textContent = '檔案讀取失敗'; });
      el.addEventListener('pause', () => { $('#m-play').textContent = '▶ 播放'; });
      el.addEventListener('play', () => { $('#m-play').textContent = '❚❚ 暫停'; tick(); });
      $('#m-play').onclick = () => { stopAt = null; if (el.paused) el.play(); else el.pause(); };
      $('#m-add').onclick = () => addSeg(el.currentTime || lastT);
      if ($('#m-cover')) $('#m-cover').onclick = () => { st.cover = r1(el.currentTime || lastT); ED.changed(); draw(); side(); };
      waveform();
      side(); draw();
    },
    leave() { if (el) { el.pause(); el.removeAttribute('src'); el.load(); } cancelAnimationFrame(raf); it = null; el = null; drag = null; },
  };

  async function waveform() {
    const file = it.file;
    try {
      const buf = await (await fetch(file)).arrayBuffer();
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      const ab = await actx.decodeAudioData(buf);
      if (!it || it.file !== file) return;
      const ch = ab.getChannelData(0), N = 1200, step = Math.floor(ch.length / N) || 1;
      peaks = new Float32Array(N);
      for (let i = 0; i < N; i++) { let m = 0; for (let j = i * step, e = Math.min(ch.length, j + step); j < e; j += 4) m = Math.max(m, Math.abs(ch[j])); peaks[i] = m; }
      dur = dur || ab.duration;
      draw();
    } catch (e) { /* 沒有聲音或無法解碼：只畫時間軸 */ }
  }

  const tOfX = (x) => { const r = $('#tl').getBoundingClientRect(); return Math.max(0, Math.min(dur, ((x - r.left) / r.width) * dur)); };
  const pct = (t) => (dur ? (t / dur) * 100 : 0);
  const endOf = (s) => (s.end == null ? dur : s.end);

  function draw() {
    const tl = $('#tl'); if (!tl) return;
    const c = $('#wave'), W = (c.width = tl.clientWidth * 2), H = (c.height = tl.clientHeight * 2), g = c.getContext('2d');
    g.clearRect(0, 0, W, H);
    g.fillStyle = 'rgba(169,147,255,.55)';
    if (peaks) { const n = peaks.length; for (let x = 0; x < W; x++) { const p = peaks[Math.floor((x / W) * n)] || 0, h = Math.max(1, p * H * 0.9); g.fillRect(x, (H - h) / 2, 1, h); } }
    else { g.fillRect(0, H / 2 - 1, W, 2); }
    if (dur) { // 每 10 秒一條刻度
      g.fillStyle = 'rgba(255,255,255,.35)'; g.font = '20px sans-serif';
      const stepT = dur > 600 ? 60 : dur > 180 ? 30 : 10;
      for (let t = 0; t <= dur; t += stepT) { const x = (t / dur) * W; g.fillRect(x, H - 14, 2, 14); g.fillText(fmt(t).replace(/\.0$/, ''), x + 4, H - 4); }
    }
    tl.querySelectorAll('.seg, .cov').forEach((n) => n.remove());
    const om = overlapMap();
    st.segments.forEach((s, i) => {
      const d = document.createElement('div');
      d.className = 'seg' + (i === sel ? ' sel' : '') + (om.has(i) ? ' bad' : ''); d.dataset.i = i;
      d.style.left = pct(s.start) + '%'; d.style.width = Math.max(0.4, pct(endOf(s) - s.start)) + '%';
      d.innerHTML = `<b>${i + 1}</b>`;
      tl.appendChild(d);
    });
    if (st.cover != null) { const m = document.createElement('div'); m.className = 'cov'; m.style.left = pct(st.cover) + '%'; m.title = '預覽圖'; tl.appendChild(m); }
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
  function playSeg(i) {
    const s = st.segments[i]; if (!s || !el) return;
    sel = i; el.currentTime = s.start; lastT = s.start; stopAt = endOf(s); el.play(); draw(); side();
  }

  function addSeg(t) {
    const s = { start: r1(dur ? Math.min(t, Math.max(0, dur - LEN)) : t), end: null, plays: it.tab === 'audio' ? ['猜歌名'] : [PLAYS[it.tab][0]] };
    s.end = r1(Math.min(dur || s.start + LEN, s.start + LEN));
    if (it.tab === 'audio') {
      // 預設值：一次只帶一段，依這首歌已選的玩法決定段落（猜歌名→前奏、猜主題曲→副歌、猜歌手→中間；看不出來＝前奏／猜歌名）；要多段請再按「新增片段」，段落與玩法可以在下面改
      const sp = songPlay(), part = PLAY_PART[sp] || '前奏';
      s.part = part; s.level = (PARTS.find((p) => p[0] === part) || [])[1]; s.plays = [PLAY_PART[sp] ? sp : '猜歌名'];
      // 一首歌只對應 1 個題目：這首歌已經有題目（或已經有片段）時，新增片段會變成另一題，先警告
      const had = (it.done && it.done.length ? it.done : (ED.songOf()[it.id] || {}).done) || [];
      if (had.length || st.segments.length || it.src === 'bank') {
        oneWarn = `一首歌只對應 1 個題目：這首歌${had.length ? `已經有題目（${had.slice(0, 3).join('、')}${had.length > 3 ? '…' : ''}）` : '已經有片段'}，新增的片段會變成另一題。確定要多一題再保留這一段。`;
        ED.toast('⚠ 一首歌只對應 1 個題目，這首歌已經有題目了');
      }
    }
    st.segments.push(s); sel = st.segments.length - 1; ED.changed(); draw(); side();
  }
  function setStart(s, t) {
    const len = endOf(s) - s.start || LEN;
    s.start = r1(Math.max(0, Math.min(t, dur ? dur - Math.min(len, dur) : t)));
    s.end = r1(dur ? Math.min(dur, s.start + len) : s.start + len);
  }

  // 段落：前奏（中等）／副歌（簡單）／中間（中等）；玩法可以複選，出題時隨機挑一個
  const PARTS = [['前奏', 2], ['副歌', 1], ['中間', 2]];
  // 預設玩法：猜歌名用前奏、猜作品（歌曲的猜作品＝猜主題曲）用副歌、猜歌手用中間；合唱不出猜歌手，中間改猜歌名
  const DEF_PLAY = { 前奏: '猜歌名', 副歌: '猜主題曲', 中間: '猜歌手' };
  const PLAY_PART = { 猜歌名: '前奏', 猜主題曲: '副歌', 猜歌手: '中間' };
  // 這首歌已選的玩法：先看已有片段的第一個玩法，沒有片段就看題目的玩法（play）
  const songPlay = () => { const g = st.segments[0], ps = g ? playsOf(g) : []; return ps[0] || (it.raw && it.raw.play) || ''; };
  const ansOfSong = () => { const so = ED.songOf()[it.id]; return st.answer != null ? st.answer : so ? ED.stateOf(so).answer || '' : ''; };
  const isDuet = () => /、|&|＆|／| x | X |feat/.test((ansOfSong().split('〈')[0]) || '');
  const defPlay = (part) => (part === '中間' && isDuet() ? '猜歌名' : DEF_PLAY[part]);
  // 片段重疊：回傳 Map（第幾段 → 說明）；只檢查聲音分頁
  const overlapMap = () => {
    const m = new Map();
    if (!it || it.tab !== 'audio') return m;
    const segs = st.segments, end = (g) => (g.end == null ? Infinity : +g.end);
    for (let i = 0; i < segs.length; i++) for (let j = i + 1; j < segs.length; j++) {
      if ((+segs[i].start || 0) < end(segs[j]) && (+segs[j].start || 0) < end(segs[i])) {
        m.set(i, (m.get(i) || []).concat(`和第 ${j + 1} 段重疊`)); m.set(j, (m.get(j) || []).concat(`和第 ${i + 1} 段重疊`));
      }
    }
    return m;
  };
  let oneWarn = '';
  const LV = ['', '簡單', '中等', '困難'];
  const playsOf = (s) => (Array.isArray(s.plays) ? s.plays : s.play ? [s.play] : []);
  function side() {
    const video = it.tab === 'video', om = overlapMap();
    const head = (om.size ? `<div class="segwarn">⚠ 片段時間重疊，不能出題：這一筆修改不會匯出，請先把片段調到不重疊（片段可以剛好接在一起）。</div>` : '')
      + (oneWarn ? `<div class="segwarn soft">⚠ ${esc(oneWarn)}</div>` : '')
      + (video ? '' : '<div class="segrule">新增片段一次一段，段落依這首歌選的玩法帶入（猜歌名→前奏、猜作品＝猜主題曲→副歌、猜歌手→中間）；改段落時玩法跟著變，可以自己改。要多段請再按「新增片段」。片段不可重疊。</div>');
    $('#segs').innerHTML = head + (st.segments.length ? st.segments.map((s, i) => {
      const ps = playsOf(s), opts = plays(s), lv = s.level || (PARTS.find((p) => p[0] === s.part) || [])[1];
      return `<div class="srow${i === sel ? ' sel' : ''}${om.has(i) ? ' bad' : ''}" data-i="${i}">${om.has(i) ? `<div class="segwarn">⚠ 第 ${i + 1} 段${esc(om.get(i).join('、'))}：時間重疊不能出題，請移動或縮短片段</div>` : ''}
        <b>第 ${i + 1} 段${s.part ? `・${esc(s.part)}` : ''}</b><span class="t">${fmt(s.start)} – ${fmt(endOf(s))}</span>
        <button type="button" class="small" data-mv="-1">−1 秒</button><button type="button" class="small" data-mv="-0.5">−0.5</button>
        <button type="button" class="small" data-mv="0.5">+0.5</button><button type="button" class="small" data-mv="1">+1 秒</button>
        長度 <input type="number" min="1" max="60" step="0.5" data-len value="${r1(endOf(s) - s.start)}"> 秒
        <button type="button" class="small primary" data-try>▶ 試${video ? '看' : '聽'}</button><button type="button" class="small" data-del>刪除</button>
        ${video ? '' : `<span class="tip">段落</span>${ED.choiceHTML('part' + i, PARTS.map((p) => p[0]), s.part || '')}<span class="tip">難度：自動（依熱門程度、段落、填空字數）</span>`}
        <span class="tip">玩法（可複選，出題時隨機挑一個）</span><div class="choice multi" data-multi="${i}">${opts.map((p) => `<button type="button" class="${ps.includes(p) ? 'on' : ''}" data-p="${esc(p)}">${esc(p)}</button>`).join('')}<button type="button" class="addopt" data-addp>＋ 新增</button><input class="addin" hidden placeholder="新玩法名稱，按 Enter"></div>
        ${ps.includes('空耳（答案播放）') ? `<div class="mond" style="flex-basis:100%">
          <label class="col"><span class="tip"><b>題目：空耳歌詞</b>（出題時大字顯示）</span><textarea data-mond rows="2" placeholder="例如：為什麼死去了還要背乘法">${esc(s.mondegreen || '')}</textarea></label>
          <label class="col"><span class="tip"><b>答案：原本的歌詞</b>（公布時顯示，並播放這一段）</span><textarea data-orig rows="2" placeholder="例如：為什麼失去了還要被懲罰">${esc(s.original || '')}</textarea></label></div>` : ''}
        ${ps.includes('歌詞填空') ? `<label class="col" style="flex-basis:100%"><span class="tip">這段的歌詞（要挖空的字用［ ］框起來，例如：愛像一陣風，吹完它就［走］）</span><textarea data-lyr rows="2" placeholder="照這一段實際唱的歌詞填寫">${esc(s.lyrics || '')}</textarea></label>
          <div class="col" style="flex-basis:100%"><span class="tip">暫停點（出題時播到這裡停下、顯示空格；公布時從頭播，播到這裡填入答案）：<b>${s.pause != null ? fmt(s.pause) : '還沒設定'}</b></span>
          <div><button type="button" class="small primary" data-pz>⏸ 記下目前播放位置</button> <button type="button" class="small" data-pzmv="-0.5">−0.5</button> <button type="button" class="small" data-pzmv="0.5">+0.5</button> <button type="button" class="small" data-pztry>▶ 試聽到暫停點</button></div></div>` : ''}</div>`;
    }).join('')
      : `<p class="tip">還沒有片段。播放到想要的位置後按「＋ 從播放位置新增一段」，或直接點時間軸。</p>`);
    const cover = video ? `<p class="tip">預覽圖：${st.cover != null ? fmt(st.cover) + '（時間軸上的橘色三角形）' : '未指定（用第 1 段的開頭）'}</p>` : '';
    $('#side').innerHTML = ED.statusHTML(it, st) + '<div id="review"></div>' + (it.src === 'bank' ? ED.songInfoHTML(it) : '') + ED.basicsHTML(it, st) + cover + '<hr><div id="tags"></div>' + ED.aiHTML();
    ED.bindBasics($('#side'), st);
    ED.bindSongInfo($('#side'), it);
    ED.bindAI($('#side'));
    ED.review($('#review'), it, st, () => ED.tagEditor($('#tags'), it.tab, st));
    st.segments.forEach((s, i) => {
      ED.bindChoice($('#segs'), 'part' + i, (v) => {
        const old = s.part, ps = playsOf(s);
        // 玩法還是預設（沒有、或等於舊段落的預設、或還沒選過段落的舊預設組合）就換成新段落的預設；已經自己改過的不動
        if (it.tab === 'audio' && (!ps.length || (old && ps.length === 1 && ps[0] === defPlay(old)) || (!old && JSON.stringify(ps) === '["猜歌名","猜歌手"]'))) { s.plays = [defPlay(v)]; delete s.play; }
        s.part = v; s.level = (PARTS.find((p) => p[0] === v) || [])[1]; sel = i; ED.changed(); side();
      });
      const box = $(`[data-multi="${i}"]`, $('#segs')); if (!box) return;
      box.addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b) return; e.stopPropagation();
        if (b.hasAttribute('data-addp')) { const inp = box.querySelector('.addin'); inp.hidden = false; inp.focus(); return; }
        const cur = new Set(playsOf(s)); if (cur.has(b.dataset.p)) cur.delete(b.dataset.p); else cur.add(b.dataset.p);
        s.plays = plays(s).filter((p) => cur.has(p)); delete s.play; sel = i; ED.changed(); side();
      });
      box.querySelector('.addin').addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return; e.preventDefault(); const v = e.target.value.trim(); if (!v) return;
        ED.store.set(CUSTOM, [...new Set(ED.store.get(CUSTOM, []).concat(v))]);
        s.plays = [...new Set(playsOf(s).concat(v))]; delete s.play; ED.changed(); side();
      });
      const m = $(`.srow[data-i="${i}"] [data-mond]`, $('#segs')); if (m) m.addEventListener('input', () => { s.mondegreen = m.value.trim(); ED.changed(); });
      const og = $(`.srow[data-i="${i}"] [data-orig]`, $('#segs')); if (og) og.addEventListener('input', () => { s.original = og.value.trim(); ED.changed(); });
      const ly = $(`.srow[data-i="${i}"] [data-lyr]`, $('#segs')); if (ly) ly.addEventListener('input', () => { s.lyrics = ly.value.trim(); ED.changed(); });
    });
    ED.tagEditor($('#tags'), it.tab, st);
  }
  $('#stage').addEventListener('click', (e) => {
    if (!it || !ED.panes[it.tab] || it.tab === 'image' || it.tab === 'text') return;
    const row = e.target.closest('.srow'); if (!row || e.target.closest('.choice')) return;
    const i = +row.dataset.i, s = st.segments[i];
    if (e.target.hasAttribute('data-pz') || e.target.dataset.pzmv) {
      const t = e.target.dataset.pzmv ? (s.pause != null ? s.pause : s.start) + parseFloat(e.target.dataset.pzmv) : (el.currentTime || lastT);
      if (t <= s.start || t >= endOf(s)) { alert('暫停點要在這一段的開始和結束之間。請先按「▶ 試聽」，聽到空格前按暫停，再按「記下目前播放位置」。'); return; }
      s.pause = r1(t); sel = i; ED.changed(); side(); return;
    }
    if (e.target.hasAttribute('data-pztry')) { if (s.pause == null) return; sel = i; el.currentTime = s.start; lastT = s.start; stopAt = s.pause; el.play(); return; }
    if (e.target.dataset.mv) { setStart(s, s.start + parseFloat(e.target.dataset.mv)); sel = i; ED.changed(); draw(); side(); playSeg(i); }
    else if (e.target.hasAttribute('data-try')) playSeg(i);
    else if (e.target.hasAttribute('data-del')) { st.segments.splice(i, 1); sel = Math.min(sel, st.segments.length - 1); ED.changed(); draw(); side(); }
    else if (!e.target.matches('input, select, textarea')) { sel = i; draw(); side(); }
  });
  $('#stage').addEventListener('change', (e) => {
    if (!it || (it.tab !== 'audio' && it.tab !== 'video') || !e.target.hasAttribute('data-len')) return;
    const row = e.target.closest('.srow'); if (!row) return;
    const s = st.segments[+row.dataset.i];
    if (e.target.hasAttribute('data-len')) { const v = parseFloat(e.target.value); if (v > 0) { s.end = r1(dur ? Math.min(dur, s.start + v) : s.start + v); } }
    ED.changed(); draw(); side();
  });

  // 時間軸：點空白處設定起點（沒有片段就新增）；拖曳片段移動
  document.addEventListener('pointerdown', (e) => {
    const tl = $('#tl'); if (!it || !tl || !tl.contains(e.target) || !dur) return;
    e.preventDefault();
    const seg = e.target.closest('.seg'), t = tOfX(e.clientX);
    if (seg) { const i = +seg.dataset.i; sel = i; drag = { i, t0: t, s0: st.segments[i].start }; draw(); side(); return; }
    el.currentTime = t; lastT = t; playhead();
    if (sel >= 0 && st.segments[sel]) { setStart(st.segments[sel], t); ED.changed(); draw(); side(); }
    else addSeg(t);
  });
  document.addEventListener('pointermove', (e) => {
    if (!drag || !it) return;
    setStart(st.segments[drag.i], drag.s0 + tOfX(e.clientX) - drag.t0); draw();
    const row = $(`.srow[data-i="${drag.i}"] .t`); const s = st.segments[drag.i]; if (row) row.textContent = `${fmt(s.start)} – ${fmt(endOf(s))}`;
  });
  document.addEventListener('pointerup', () => { if (!drag) return; const i = drag.i; drag = null; ED.changed(); side(); playSeg(i); });
  document.addEventListener('keydown', (e) => {
    if (!it || !el || (it.tab !== 'audio' && it.tab !== 'video') || e.target.matches('input, select, textarea')) return;
    if (e.key === ' ') { e.preventDefault(); $('#m-play').click(); }
  });
  window.addEventListener('resize', () => { if (it && (it.tab === 'audio' || it.tab === 'video')) draw(); });
})();
