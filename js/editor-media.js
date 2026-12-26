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
  // 聲音分頁（2026-12-18 改版）：名稱「歌手或作品/歌名/出題類型」、片段卡兩個膠囊（段落、性質）、依設定自動算專屬玩法
  const PARTS3 = ['前奏', '副歌', '中間'], NATS = ['題目', '答案', '素材'], NCLS = { 題目: 'q', 答案: 'a', 素材: 'm' };
  const TYPE_PLAY = { 猜歌名: '猜歌名', 猜歌手: '猜歌手', 猜主題曲: '猜主題曲', 歌詞填空: '歌詞填空', 空耳: '空耳（答案播放）', 倒放猜歌: '倒放猜歌', 聽音效: '聽音效' };
  const TYPES = ['猜歌名', '猜歌手', '猜主題曲', '歌詞填空', '空耳', '倒放猜歌', '聽音效', '系列關', '素材'];
  const segsOf = (x) => (ED.stateOf(x).segments || []);
  const natOf = (s, segs) => (segs.length < 2 ? '素材' : NATS.includes(s.nature) ? s.nature : '素材'); // 只剪一段只能是素材；舊資料沒有 nature＝素材
  const partOf = (s, x) => s.part || (x && x.raw && (x.raw.part || ((x.raw.note || '').match(/前奏|副歌|中間/) || [''])[0])) || '前奏';
  const splitNm = (n) => { const a = String(n || '').split('/'); return a.length < 2 ? [a[0] || '', '', ''] : a.length === 2 ? [a[0], a[1], ''] : [a[0], a.slice(1, -1).join('/'), a[a.length - 1]]; };
  const joinNm = (a, b, c) => (c ? `${a}/${b}/${c}` : b ? `${a}/${b}` : a);
  // 自動專屬玩法：由上往下第一個符合（片段對照表.md「自動分配玩法」）
  function autoPlay(g) {
    const sts = g.map((x) => ED.stateOf(x)), segs = sts[0].segments || [];
    const all = sts.flatMap((s) => s.segments || []);
    if (all.some((s) => (s.mondegreen || '').trim()) || g.some((x) => x.raw && x.raw.play === '空耳猜歌')) return '空耳';
    const works = (ED.tags.groups || {})['作品'] || [];
    if (sts.some((s) => (s.tags || []).some((t) => works.includes(t)))) return '猜主題曲';
    if (all.some((s) => s.pause != null) || g.some((x) => x.raw && x.raw.pause != null)) return '歌詞填空';
    const q = segs.find((s) => natOf(s, segs) === '題目'), a = segs.find((s) => natOf(s, segs) === '答案');
    // 老大 2026-12-26（出題偏好.md 第四節）：猜歌名＝題目前奏／主歌（或中間）＋答案副歌；猜歌手＝只有一段副歌、公布不另播
    if (q && a && partOf(a, g[0]) === '副歌') { const qp = partOf(q, g[0]); if (['前奏', '主歌', '中間'].includes(qp)) return '猜歌名'; }
    if (q && !a && partOf(q, g[0]) === '副歌') return '猜歌手';
    return '素材';
  }
  // 名稱三段：存過的（第一個音檔的 name）優先，沒有就從答案、作品標籤、片段推；第三段空白＝自動
  ED.audioInfo = (g) => {
    const p = g[0], sts = g.map((x) => ED.stateOf(x)), st0 = sts[0];
    const works = (ED.tags.groups || {})['作品'] || [], tags = [...new Set(sts.flatMap((s) => s.tags || []))];
    const ans = (x, s) => (s.answer != null ? String(s.answer) : x.raw ? ED.ansText(x.raw.answer) : '');
    let singer = '', title = '';
    for (let i = 0; i < g.length && !title; i++) { const m = /^(.*?)〈(.+?)〉/.exec(ans(g[i], sts[i])); if (m) { singer = m[1].trim(); title = m[2]; } }
    for (let i = 0; i < g.length && !title; i++) { const m = /〈(.+?)〉/.exec((g[i].raw && g[i].raw.note) || sts[i].note || ''); if (m) title = m[1]; }
    if (!singer) { const w = tags.find((t) => works.includes(t)); singer = w ? w.slice(1) : sts.map((s, i) => ans(g[i], s)).find(Boolean) || ''; }
    if (!title) title = p.src === 'inbox' ? p.label : '';
    const nm = typeof st0.name === 'string' && st0.name ? splitNm(st0.name) : ['', '', ''], auto = autoPlay(g);
    const sty = nm[2] || (typeof st0.nameType === 'string' ? st0.nameType : ''); // 還沒有歌手或歌名時，老大選的出題類型單獨記在 nameType（不寫開頭空白的 name）
    const nti = typeof st0.nameTitle === 'string' ? st0.nameTitle : ''; // 沒有歌手時，老大改過的歌名單獨記在 nameTitle（name 優先，沒有才用）
    return { parts: [nm[0] || singer, nm[1] || nti || title, sty || auto], auto, autoTitle: title, autoSinger: singer, segN: (st0.segments || []).length, stored: !!(nm[0] || nti || sty), sty };
  };
  // 同音檔的第一筆；屬於某首歌（bank/songs.json）的題目一律回到「整首歌」項目（2026-12-18）
  ED.audioPrimary = (it) => { const so = it.src === 'bank' && ED.songOf()[it.id]; return so || ED.items.find((x) => x.tab === 'audio' && x.file && x.file === it.file) || it; };
  ED.audioList = true;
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
        ${video ? '' : '<h4 class="mhd">片段卡片</h4>'}<div class="segs" id="segs"></div></div>`;
      if (!video) $('#stage .tlbar').insertAdjacentHTML('beforebegin', '<h4 class="mhd">完整音軌與剪輯</h4>');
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
    g.fillStyle = 'rgba(47,109,181,.55)';
    if (peaks) { const n = peaks.length; for (let x = 0; x < W; x++) { const p = peaks[Math.floor((x / W) * n)] || 0, h = Math.max(1, p * H * 0.9); g.fillRect(x, (H - h) / 2, 1, h); } }
    else { g.fillRect(0, H / 2 - 1, W, 2); }
    if (dur) { // 每 10 秒一條刻度
      g.fillStyle = 'rgba(31,42,55,.5)'; g.font = '20px sans-serif';
      const stepT = dur > 600 ? 60 : dur > 180 ? 30 : 10;
      for (let t = 0; t <= dur; t += stepT) { const x = (t / dur) * W; g.fillRect(x, H - 14, 2, 14); g.fillText(fmt(t).replace(/\.0$/, ''), x + 4, H - 4); }
    }
    tl.querySelectorAll('.seg, .cov').forEach((n) => n.remove());
    const om = overlapMap();
    st.segments.forEach((s, i) => {
      const d = document.createElement('div');
      const au = it.tab === 'audio', nt = au ? natOf(s, st.segments) : '';
      d.className = 'seg' + (au ? ' n' + NCLS[nt] : '') + (i === sel ? ' sel' : '') + (om.has(i) ? ' bad' : ''); d.dataset.i = i;
      d.style.left = pct(s.start) + '%'; d.style.width = Math.max(0.4, pct(endOf(s) - s.start)) + '%';
      d.innerHTML = `<b>${i + 1}${au ? ` ${esc(partOf(s, it))}・${nt}` : ''}</b>`;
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
    const s = { start: r1(dur ? Math.min(t, Math.max(0, dur - LEN)) : t), end: null, plays: it.tab === 'audio' ? [] : [PLAYS[it.tab][0]] };
    s.end = r1(Math.min(dur || s.start + LEN, s.start + LEN));
    if (it.tab === 'audio') {
      // 預設值（2026-12-18）：性質依這首歌已有的片段決定（沒有題目→題目，有題目沒答案→答案，否則素材）；段落依名稱第三段「出題類型」
      const segs = st.segments, cnt = (n) => segs.filter((g) => natOf(g, segs) === n).length, type = info().parts[2];
      let nat = '素材';
      if (segs.length === 1) { // 只有一段時它被當成素材；加第二段時把第一段升成題目、新的是答案，才會成對
        if (!segs[0].nature || segs[0].nature === '素材') { segs[0].nature = '題目'; ED.toast('第 1 段改成「題目」，新片段是「答案」'); }
        nat = segs[0].nature === '答案' ? '題目' : '答案';
      } else if (segs.length > 1) nat = !cnt('題目') ? '題目' : cnt('題目') > cnt('答案') ? '答案' : '素材';
      const part = type === '猜歌名' ? (nat === '答案' ? '副歌' : '前奏') : type === '猜歌手' ? '副歌' : '前奏';   // 猜歌手只播一段副歌（老大 12-26）
      s.part = part; s.level = (PARTS.find((p) => p[0] === part) || [])[1]; s.nature = nat; s.plays = TYPE_PLAY[type] ? [TYPE_PLAY[type]] : [];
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
  const grp = () => (it.tab === 'audio' ? ED.items.filter((x) => x.tab === 'audio' && x.file === it.file) : [it]);
  const info = () => ED.audioInfo(grp());
  const isPrim = () => ED.audioPrimary(it) === it;
  // 名稱三格（歌手或作品／歌名／出題類型）：第三格留空或等於自動算的＝自動；改了才寫 name（匯出 {"id":…,"name":"歌手或作品/歌名/出題類型"}）
  function nameHTML() {
    const g = grp(), inf = ED.audioInfo(g), [a, b] = inf.parts, c = inf.sty; // c＝存過的第三段（name 第三段或 nameType；空白＝自動）
    if (!isPrim()) { const song = it.src === 'bank' && ED.songOf()[it.id]; return `<div class="i2sec"><h3>名稱</h3><p class="hint">這是${song ? '整首歌底下的單一題目' : '同一個音檔的另一題'}（${esc(it.id)}），名稱寫在${song ? '整首歌' : '第一題'}。</p><button type="button" class="small" data-toprim>${song ? '回到整首歌' : '回到音檔的第一題'}</button></div><hr>`; }
    return `<div class="i2sec" id="audname"><h3>名稱${inf.stored ? '' : '<small class="tip">　自動推算（改了才存）</small>'}</h3>
      <label class="col"><span class="tip">歌手或作品</span><input data-nm="0" value="${esc(a)}" placeholder="例如：周杰倫、火影忍者"></label>
      <label class="col"><span class="tip">歌名（OP 順序）</span><input data-nm="1" value="${esc(b)}" placeholder="例如：龍捲風、OP1 hero"></label>
      <label class="col"><span class="tip">出題類型</span><select data-nm="2" id="audtype"><option value=""${c ? '' : ' selected'}>自動（目前算出：${esc(inf.auto)}）</option>${(TYPES.includes(c) || !c ? TYPES : TYPES.concat(c)).map((t) => `<option value="${esc(t)}"${t === c ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>
      <p class="hint">專屬玩法自動算：有歌詞對照→空耳；有作品標籤→猜主題曲；有暫停點→歌詞填空；題目中間＋答案副歌→猜歌手；題目前奏＋答案副歌→猜歌名；其他或只有素材→素材。第三格改過就用你的。</p></div><hr>
      <div class="i2sec" id="audwhole"><h3>整首是素材</h3><label class="whole"><input type="checkbox" data-whole${g.some((x) => ED.stateOf(x).wholeMat) ? ' checked' : ''}> 整首是素材（不剪片段，整首都當素材用）</label><p class="hint">勾了就算「出題」，左欄會移到【出題】；跟片段一樣隨【編輯結果】匯出（wholeMat），由偏執素材控寫進檔案。</p></div><hr>`;
  }
  function bindName() {
    const box = $('#audname'); if (!box) return;
    const myIt = it, myst = st; // 寫入綁定到當時那首：change 事件在換題後才觸發時，不能寫到新打開的那首
    const upd = () => {
      const live = st === myst, tgt = live ? st : (ED.draft[myIt.uid] = ED.draft[myIt.uid] || {});
      const v = [...box.querySelectorAll('[data-nm]')].map((n) => n.value.trim().replace(/\//g, '／'));
      // 第一格空白：只補回「真正推算」的歌手或作品（autoSinger，從答案、作品標籤推的，不含已存 name 的第一段）；還是空白＝不寫 name（原本有的匯出 "name":null），歌名有改記在 nameTitle、類型記在 nameType（匯出 {"nameTitle":"我問天","nameType":"猜歌手"}）
      // 第三格：老大選了類型就一律照選的（就算和自動算的一樣）；選「自動」＝留空
      const g0 = myIt.tab === 'audio' ? ED.items.filter((x) => x.tab === 'audio' && x.file === myIt.file) : [myIt], inf0 = ED.audioInfo(g0), a0 = v[0] || inf0.autoSinger || '';
      if (a0) { tgt.name = joinNm(a0, v[1], v[2]); tgt.nameTitle = ''; tgt.nameType = ''; }
      else { tgt.name = ''; tgt.nameTitle = v[1] && v[1] !== inf0.autoTitle ? v[1] : ''; tgt.nameType = v[2]; } // 舊資料開頭「/」的 name 也走這裡改寫成 nameTitle／nameType
      if (live) ED.changed();
    };
    box.querySelectorAll('[data-nm]').forEach((n) => { n.addEventListener('input', upd); n.addEventListener('change', upd); });
    const w = $('[data-whole]', $('#side')); if (w) w.addEventListener('change', () => { st.wholeMat = w.checked; ED.changed(); });
  }
  function cardHTML(s, i, om, segs) {
    const ps = playsOf(s), nt = natOf(s, segs), part = partOf(s, it), lone = segs.length < 2, type = info().parts[2];
    const showMond = type === '空耳' || ps.includes('空耳（答案播放）') || s.mondegreen || s.original;
    const showLyr = type === '歌詞填空' || ps.includes('歌詞填空') || s.lyrics || s.pause != null;
    return `<div class="srow aud n${NCLS[nt]}${i === sel ? ' sel' : ''}${om.has(i) ? ' bad' : ''}" data-i="${i}">${om.has(i) ? `<div class="segwarn">⚠ 第 ${i + 1} 段${esc(om.get(i).join('、'))}：時間重疊不能出題，請移動或縮短片段</div>` : ''}
      <div class="sline"><div class="sl"><b>第 ${i + 1} 段</b><span class="t">${fmt(s.start)} – ${fmt(endOf(s))}</span>
        <button type="button" class="small" data-mv="-1">−1 秒</button><button type="button" class="small" data-mv="-0.5">−0.5</button><button type="button" class="small" data-mv="0.5">+0.5</button><button type="button" class="small" data-mv="1">+1 秒</button>
        長度 <input type="number" min="1" max="60" step="0.5" data-len value="${r1(endOf(s) - s.start)}"> 秒
        <button type="button" class="small primary" data-try>▶ 試聽</button><button type="button" class="small" data-del>刪除</button></div>
      <div class="caps"><button type="button" class="cap part p${PARTS3.indexOf(part)}" data-part title="按一下切換：前奏→副歌→中間">${esc(part)}<small>↻</small></button><button type="button" class="cap nat n${NCLS[nt]}${lone ? ' off' : ''}" data-nat title="${lone ? '只剪一段的歌，這一段只能是素材' : '按一下切換：題目→答案→素材'}">${nt}${lone ? '' : '<small>↻</small>'}</button></div></div>
      ${showMond ? `<div class="mond" style="flex-basis:100%">
        <label class="col"><span class="tip"><b>題目：空耳歌詞</b>（出題時大字顯示）</span><textarea data-mond rows="2" placeholder="例如：為什麼死去了還要背乘法">${esc(s.mondegreen || '')}</textarea></label>
        <label class="col"><span class="tip"><b>答案：原本的歌詞</b>（公布時顯示，並播放這一段）</span><textarea data-orig rows="2" placeholder="例如：為什麼失去了還要被懲罰">${esc(s.original || '')}</textarea></label></div>` : ''}
      ${showLyr ? `<label class="col" style="flex-basis:100%"><span class="tip">這段的歌詞（要挖空的字用［ ］框起來，例如：愛像一陣風，吹完它就［走］）</span><textarea data-lyr rows="2" placeholder="照這一段實際唱的歌詞填寫">${esc(s.lyrics || '')}</textarea></label>
        <div class="col" style="flex-basis:100%"><span class="tip">暫停點（出題時播到這裡停下、顯示空格；公布時不重播，答案直接填入空格（要聽再按 L 從頭播））：<b>${s.pause != null ? fmt(s.pause) : '還沒設定'}</b></span>
        <div><button type="button" class="small primary" data-pz>⏸ 記下目前播放位置</button> <button type="button" class="small" data-pzmv="-0.5">−0.5</button> <button type="button" class="small" data-pzmv="0.5">+0.5</button> <button type="button" class="small" data-pztry>▶ 試聽到暫停點</button></div></div>` : ''}</div>`;
  }
  function side() {
    const video = it.tab === 'video', om = overlapMap(), segs = st.segments;
    const nq = segs.filter((g) => natOf(g, segs) === '題目').length, na = segs.filter((g) => natOf(g, segs) === '答案').length;
    const head = (om.size ? `<div class="segwarn">⚠ 片段時間重疊，不能出題：這一筆修改不會匯出，請先把片段調到不重疊（片段可以剛好接在一起）。</div>` : '')
      + (video ? '' : `<div class="segrule">每張卡右側兩個膠囊：左＝段落（前奏→副歌→中間）、右＝性質（題目→答案→素材），按一下切換。題目、答案要成對；只剪一段的歌，那一段只能是素材。片段不可重疊。</div>`
        + (segs.length >= 2 && nq !== na ? `<div class="segrule pairwarn" id="pairwarn">題目與答案要成對出現（目前題目 ${nq} 段、答案 ${na} 段）</div>` : ''));
    $('#segs').innerHTML = head + (segs.length ? segs.map((s, i) => {
      if (!video) return cardHTML(s, i, om, segs);
      const ps = playsOf(s), opts = plays(s);
      return `<div class="srow${i === sel ? ' sel' : ''}${om.has(i) ? ' bad' : ''}" data-i="${i}">${om.has(i) ? `<div class="segwarn">⚠ 第 ${i + 1} 段${esc(om.get(i).join('、'))}：時間重疊不能出題，請移動或縮短片段</div>` : ''}
        <b>第 ${i + 1} 段</b><span class="t">${fmt(s.start)} – ${fmt(endOf(s))}</span>
        <button type="button" class="small" data-mv="-1">−1 秒</button><button type="button" class="small" data-mv="-0.5">−0.5</button>
        <button type="button" class="small" data-mv="0.5">+0.5</button><button type="button" class="small" data-mv="1">+1 秒</button>
        長度 <input type="number" min="1" max="60" step="0.5" data-len value="${r1(endOf(s) - s.start)}"> 秒
        <button type="button" class="small primary" data-try>▶ 試看</button><button type="button" class="small" data-del>刪除</button>
        <span class="tip">玩法（可複選，出題時隨機挑一個）</span><div class="choice multi" data-multi="${i}">${opts.map((p) => `<button type="button" class="${ps.includes(p) ? 'on' : ''}" data-p="${esc(p)}">${esc(p)}</button>`).join('')}<button type="button" class="addopt" data-addp>＋ 新增</button><input class="addin" hidden placeholder="新玩法名稱，按 Enter"></div></div>`;
    }).join('')
      : `<p class="tip">還沒有片段。播放到想要的位置後按「＋ 從播放位置新增一段」，或直接點時間軸。</p>`);
    const sib = !video ? (it.done ? it.done.map((id) => ED.items.find((x) => x.id === id)).filter(Boolean) : grp().filter((x) => x !== it)) : [];
    const cover = video ? `<p class="tip">預覽圖：${st.cover != null ? fmt(st.cover) + '（時間軸上的橘色三角形）' : '未指定（用第 1 段的開頭）'}</p>` : '';
    if (sib.length) $('#segs').insertAdjacentHTML('beforeend', `<p class="segrule sibs">${it.done ? `這首歌底下共有 ${sib.length} 題` : `同一個音檔還有 ${sib.length} 題使用`}：${sib.map((x) => `<button type="button" class="small" data-sib="${esc(x.uid)}">${esc(x.id)}</button>`).join(' ')}（點一下單獨編輯那一題）</p>`);
    $('#side').innerHTML = (video ? '' : nameHTML()) + ED.statusHTML(it, st) + '<div id="review"></div>' + (it.src === 'bank' ? ED.songInfoHTML(it) : '') + ED.basicsHTML(it, st) + cover + '<hr><div id="tags"></div>' + ED.aiHTML();
    if (!video) { bindName(); const tp = $('[data-toprim]', $('#side')); if (tp) tp.onclick = () => ED.open(ED.audioPrimary(it).uid); }
    ED.bindBasics($('#side'), st);
    ED.bindSongInfo($('#side'), it);
    ED.bindAI($('#side'));
    ED.review($('#review'), it, st, () => ED.tagEditor($('#tags'), it.tab, st));
    st.segments.forEach((s, i) => {
      const box = $(`[data-multi="${i}"]`, $('#segs')); if (box) {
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
      }
      const m = $(`.srow[data-i="${i}"] [data-mond]`, $('#segs')); if (m) m.addEventListener('input', () => { s.mondegreen = m.value.trim(); ED.changed(); });
      const og = $(`.srow[data-i="${i}"] [data-orig]`, $('#segs')); if (og) og.addEventListener('input', () => { s.original = og.value.trim(); ED.changed(); });
      const ly = $(`.srow[data-i="${i}"] [data-lyr]`, $('#segs')); if (ly) ly.addEventListener('input', () => { s.lyrics = ly.value.trim(); ED.changed(); });
    });
    ED.tagEditor($('#tags'), it.tab, st);
  }
  $('#stage').addEventListener('click', (e) => {
    if (!it || !ED.panes[it.tab] || it.tab === 'image' || it.tab === 'text') return;
    const sb = e.target.closest('[data-sib]'); if (sb) { ED._raw = true; try { ED.open(sb.dataset.sib); } finally { ED._raw = false; } return; }
    const row = e.target.closest('.srow'); if (!row || e.target.closest('.choice')) return;
    const i = +row.dataset.i, s = st.segments[i];
    if (e.target.hasAttribute('data-pz') || e.target.dataset.pzmv) {
      const t = e.target.dataset.pzmv ? (s.pause != null ? s.pause : s.start) + parseFloat(e.target.dataset.pzmv) : (el.currentTime || lastT);
      if (t <= s.start || t >= endOf(s)) { alert('暫停點要在這一段的開始和結束之間。請先按「▶ 試聽」，聽到空格前按暫停，再按「記下目前播放位置」。'); return; }
      s.pause = r1(t); sel = i; ED.changed(); side(); return;
    }
    const cap = e.target.closest('[data-part], [data-nat]');
    if (cap) {
      sel = i;
      if (cap.hasAttribute('data-part')) { const old = partOf(s, it), v = PARTS3[(PARTS3.indexOf(old) + 1) % 3]; s.part = v; s.level = (PARTS.find((p) => p[0] === v) || [])[1]; }
      else if (st.segments.length >= 2) { const old = natOf(s, st.segments); s.nature = NATS[(NATS.indexOf(old) + 1) % 3]; }
      else return;
      ED.changed(); draw(); side(); return;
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
