/* CHILL 益智問答：內容區塊與多媒體
   題目、選項、答案都是「內容區塊」：
     "文字"                                      純文字
     {"image": "路徑", "text": "說明"}            圖片（可加說明）
     {"video": "路徑", "start": 0, "end": 5}      影片（可只播一段）；加 "muted": true＝靜音播放（看片猜作品的靜音片段）
     {"audio": "路徑", "start": 0, "end": 10}     聲音
     {"anim": "路徑"}                             動畫（循環播放的短片，MP4／WebM）
   預載後的影片與聲音存在記憶體（blob），播放不受網速影響。 */
(function () {
  const Q = window.QUIZ;
  const esc = Q.esc;
  const blobs = {};

  Q.blk = (b) => (b == null ? { text: '' } : typeof b === 'string' ? { text: b } : b);
  Q.blkText = (b) => {
    b = Q.blk(b);
    if (b.text) return b.text;
    if (b.image) return '（圖片）' + b.image.split('/').pop();
    if (b.video) return '（影片）' + b.video.split('/').pop();
    if (b.audio) return '（聲音）' + b.audio.split('/').pop();
    if (b.anim) return '（動畫）' + b.anim.split('/').pop();
    return '';
  };
  Q.blkMedia = (b) => { b = Q.blk(b); return ['image', 'video', 'audio', 'anim'].map((k) => b[k]).filter(Boolean); };
  Q.hasKind = (b, kind) => !!Q.blk(b)[kind];

  // 題目文字（給主持人畫面、預覽清單使用）
  Q.qText = (q) => {
    if (q.segments) return `${q.mode === 'pick' ? '台詞填空' : (q.ask || '猜台詞')}${q.title ? '｜' + q.title : ''}${q.before ? '　前文：' + q.before : ''}`;
    const b = Q.blk(q.question);
    const t = (b.text || '').replace(/\{([^}]*)\}/g, (_, s) => '＿'.repeat(Math.min(8, Math.max(2, s.length))))
      .replace(/［([^］|]*)\|[^］|]*\|[^］]*］/g, '$1');   // 錯棚現場：只顯示畫面上的錯詞
    return (q.title ? q.title + '：' : '') + (t || Q.blkText(b));
  };
  // 一題用到的所有媒體檔
  Q.qMedia = (q) => {
    const list = [].concat(Q.blkMedia(q.question), Q.blkMedia(q.answer), q.image ? [q.image] : [], q.material ? Q.blkMedia(q.material) : [], q.reveal ? Q.blkMedia(q.reveal) : []);
    (q.wrong || []).forEach((w) => list.push(...Q.blkMedia(w)));
    return list;
  };

  Q.url = (src) => blobs[src] || src;
  Q.isAV = (src) => /\.(mp4|webm|mov|m4v|mp3|m4a|ogg|wav|aac)$/i.test(src);
  // 預載單一檔案：圖片解碼；影音下載成 blob
  Q.preloadOne = (src) => {
    if (Q.isAV(src)) {
      if (blobs[src]) return Promise.resolve(true);
      return fetch(src).then((r) => { if (!r.ok) throw new Error(r.status); return r.blob(); })
        .then((b) => { blobs[src] = URL.createObjectURL(b); return true; }).catch(() => false);
    }
    return new Promise((res) => {
      const im = new Image();
      im.onload = () => (im.decode ? im.decode().catch(() => {}) : Promise.resolve()).then(() => res(true));
      im.onerror = () => res(false);
      im.src = src;
    });
  };

  // 產生區塊的 HTML。opts.cls 額外 class；opts.noAuto 影片不自動播放
  Q.blkHTML = (b, opts) => {
    b = Q.blk(b); opts = opts || {};
    const cls = opts.cls || '';
    const cap = b.text ? `<span class="blk-cap">${esc(b.text)}</span>` : '';
    if (b.image) return `<figure class="blk blk-img ${cls}"><img src="${esc(Q.url(b.image))}" alt="${esc(b.text || '')}" draggable="false">${opts.noCap ? '' : cap}</figure>`;
    if (b.anim) return `<figure class="blk blk-anim ${cls}"><video src="${esc(Q.url(b.anim))}" autoplay loop muted playsinline></video>${opts.noCap ? '' : cap}</figure>`;
    if (b.video) return `<figure class="blk blk-video ${cls}"><video src="${esc(Q.url(b.video))}" playsinline preload="auto"${b.muted ? ' muted data-muted="1"' : ''} data-start="${+b.start || 0}" data-end="${b.end != null ? +b.end : ''}"></video>${opts.noCap ? '' : cap}</figure>`;
    if (b.audio) return `<div class="blk blk-audio ${cls}" data-src="${esc(b.audio)}">${cap}</div>`;
    return `<span class="blk blk-text ${cls}">${esc(b.text || '')}</span>`;
  };

  /* ---------- 播放控制 ---------- */
  let volume = 0.8;
  Q.mediaVolume = (v) => { volume = v; document.querySelectorAll('video:not([muted]), audio').forEach((m) => { m.volume = v; }); if (Q.onVolume) Q.onVolume(v); };
  Q.getMediaVolume = () => volume;
  const players = new Set();
  // 題目自己的聲音／影片開始或停止時通知（系列專題的背景音樂要先淡出、結束後接回）
  const watched = new WeakSet();
  const watch = (el) => {
    if (watched.has(el)) return; watched.add(el);
    ['play', 'pause', 'ended', 'emptied'].forEach((ev) => el.addEventListener(ev, () => { if (Q.onMediaChange) Q.onMediaChange(); }));
  };
  Q.mediaBusy = () => { for (const m of players) { if (!m.paused && !m.ended && !m.muted) return true; } return false; };

  // 播放一段（影片元素或聲音），結束時呼叫 onEnd
  Q.playSeg = (el, start, end, onEnd) => {
    if (!el) return;
    const s = +start || 0, e = end === '' || end == null ? null : +end;
    const done = () => { el.pause(); el.removeEventListener('timeupdate', tick); el.removeEventListener('ended', done); onEnd && onEnd(); };
    const tick = () => { if (e != null && el.currentTime >= e) done(); };
    el.addEventListener('timeupdate', tick);
    el.addEventListener('ended', done);
    el.volume = volume;
    if (el.dataset && el.dataset.muted) el.muted = true;   // 靜音片段：重播也保持靜音，不讓背景音樂讓位（Q.mediaBusy 不算靜音的）
    watch(el);
    const go = () => { try { el.currentTime = s; } catch (err) {} const p = el.play(); if (p && p.catch) p.catch(() => {}); };
    if (el.readyState >= 1) go(); else el.addEventListener('loadedmetadata', go, { once: true });
    players.add(el);
  };
  Q.audioFor = (src) => { const a = new Audio(Q.url(src)); a.preload = 'auto'; players.add(a); watch(a); return a; };
  Q.stopMedia = (root) => {
    (root || document).querySelectorAll('.rv').forEach((o) => { clearTimeout(o._t); o._seq = (o._seq || 0) + 1; o.classList.remove('on'); if (o.parentNode) o.parentNode.classList.remove('rv-playing'); });
    players.forEach((m) => { if (!root || !m.isConnected || root.contains(m)) { try { m.pause(); } catch (e) {} } });
    players.forEach((m) => { if (!m.isConnected) players.delete(m); });
    if (root) root.querySelectorAll('video').forEach((v) => { try { v.pause(); } catch (e) {} });
  };

  /* ---------- 公布答案時放大播放另一支影片（2026-12-02 老大選：公布後自動放大播） ----------
     問答題：answer = {"video", "start", "end", "text"} 且影片和題目不同（或題目沒有影片）
     選擇題／是非題／問答題：題目欄位 "reveal": {"video", "start", "end", "text"}（問答題有 reveal 時優先用 reveal，例：看片猜作品的答案頁片頭）
     公布時先顯示答案，約 1 秒後影片放大播放，播完自動收起回到答案畫面；L 鍵／手機 🎵 卡重播、■ 停止 */
  Q.revealVid = (q) => {
    if (q.reveal) { const r = Q.blk(q.reveal); return r.video ? r : null; }
    if (q.type !== 'open') return null;
    const a = Q.blk(q.answer), b = Q.blk(q.question);
    return a.video && a.video !== b.video ? a : null;
  };
  const rvEl = (el, r) => {
    let o = el.querySelector(':scope > .rv');
    if (!o) {
      el.classList.add('has-rv');
      el.insertAdjacentHTML('beforeend', `<div class="rv" aria-hidden="true"><div class="rv-box"><video src="${esc(Q.url(r.video))}" playsinline preload="auto"></video></div></div>`);
      o = el.querySelector(':scope > .rv');
      const v = o.querySelector('video'), seek = () => { try { v.currentTime = +r.start || 0; } catch (e) {} };
      if (v.readyState >= 1) seek(); else v.addEventListener('loadedmetadata', seek, { once: true });
    }
    return o;
  };
  // 畫面建立時先放好（影片先載入、停在開頭），公布時才放大
  Q.rvMount = (el, q) => { const r = Q.revealVid(q); if (r && el) rvEl(el, r); };
  // delay 毫秒後放大播放；播完收起
  Q.rvPlay = (el, q, delay) => {
    const r = Q.revealVid(q); if (!r || !el) return false;
    const o = rvEl(el, r), v = o.querySelector('video');
    clearTimeout(o._t);
    el.querySelectorAll('video').forEach((x) => { if (x !== v && !x.loop) { try { x.pause(); } catch (e) {} } });
    if (el._audio) { try { el._audio.pause(); } catch (e) {} }   // 聽音題（G）：題目聲音先停，換揭曉影片
    el.classList.remove('playing');
    const go = () => {
      o.classList.add('on'); el.classList.add('rv-playing');
      Q.playSeg(v, r.start, r.end, () => { if (o._seq === seq) { o.classList.remove('on'); el.classList.remove('rv-playing'); } });
    };
    const seq = o._seq = (o._seq || 0) + 1;
    if (delay) o._t = setTimeout(go, delay); else go();
    return true;
  };
  Q.rvStop = (el) => {
    const o = el && el.querySelector(':scope > .rv'); if (!o) return;
    clearTimeout(o._t); o._seq = (o._seq || 0) + 1; o.classList.remove('on'); el.classList.remove('rv-playing');
    const v = o.querySelector('video'); try { v.pause(); } catch (e) {}
  };
  Q.rvOn = (el) => !!(el && el.querySelector(':scope > .rv.on'));

  // 依題號產生固定的亂數種子（投影與主持人畫面一致）
  Q.hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
})();
