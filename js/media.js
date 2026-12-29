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
  const dims = {};   // 圖片原始尺寸（預載或探測時記下），直式照片版型靠它判斷

  // 一般題目的圖用素材編號 {"mid": "M-…"}（素材卡改版）：讀取時補上素材卡的圖（一律全圖）；素材卡還沒讀進來就先照原樣
  Q.blk = (b) => {
    if (b == null) return { text: '' };
    if (typeof b === 'string') return { text: b };
    if (b.mid && !b.image && Q.matOf) { const m = Q.matOf(b.mid); if (m && m.image) b.image = m.image; }
    return b;
  };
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
    const list = [].concat(Q.blkMedia(q.question), Q.blkMedia(q.answer), q.image ? [q.image] : [], q.material ? Q.blkMedia(q.material) : [], q.reveal ? Q.blkMedia(q.reveal) : [], q.revealAudio ? Q.blkMedia(q.revealAudio) : []);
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
      im.onload = () => { dims[src] = { w: im.naturalWidth, h: im.naturalHeight }; (im.decode ? im.decode().catch(() => {}) : Promise.resolve()).then(() => res(true)); };
      im.onerror = () => res(false);
      im.src = src;
    });
  };

  /* ---------- 直式照片版型（乙排法，2026-12-18 老大）----------
     題目圖片「高大於寬」就用乙排法：照片靠右、從上排到下（3:4，其他直式比例置中裁成 3:4），題目與選項／答案卡在左側。
     只支援：選擇題版型 B（一般，不含系列 carry）、問答題版型 E（不含品牌題）。出題時不用另外標，依圖片比例自動判斷。
     Q.ptSrc(q, ctx)       可以用乙排法的題目圖片路徑（不符合條件回傳 ''）
     Q.portraitOf(q, ctx)  true＝直式、false＝橫式／不適用、null＝還不知道圖片尺寸（沒預載過）
     Q.probeDims(src)      載入圖片取得尺寸（已知就直接回覆） */
  Q.ptSrc = (q, ctx) => {
    const b = Q.blk(q && q.question);
    if (!b.image || (ctx && ctx.carry)) return '';
    const ty = Q.types[q.type]; if (!ty || !ty.template) return '';
    const t = ty.template(q);
    if (q.type === 'choice' && t === 'B') return b.image;
    if (q.type === 'open' && t === 'E' && q.layout !== 'brand') return b.image;
    return '';
  };
  Q.portraitOf = (q, ctx) => {
    const s = Q.ptSrc(q, ctx); if (!s) return false;
    const d = dims[s]; return d ? d.h > d.w : null;
  };
  Q.probeDims = (src) => new Promise((res) => {
    if (dims[src]) return res(dims[src]);
    const im = new Image();
    im.onload = () => { dims[src] = { w: im.naturalWidth, h: im.naturalHeight }; res(dims[src]); };
    im.onerror = () => res(null);
    im.src = Q.url(src);
  });

  /* 照片放進 3:4 的框（frame，裡面有一個 Q.figHTML 的 .fig）：圖片比 3:4 寬或窄時置中裁切（cover）。
     做法：把 .fig 放大成「剛好蓋滿框」的尺寸、置中，框本身 overflow:hidden；之後照 figure.js 原本的流程排版，區域（regions）百分比仍對得上圖片。
     done：排版完成後呼叫。 */
  Q.ptMount = (frame, done) => {
    const fig = frame && frame.querySelector('.fig'), img = fig && fig.querySelector('.fig-img'); if (!img) return;
    const go = () => {
      const FW = frame.clientWidth, FH = frame.clientHeight, r = img.naturalWidth / img.naturalHeight;
      if (FW && FH && r) {
        let w = FW, h = FW / r; if (h < FH) { h = FH; w = FH * r; }
        Object.assign(fig.style, { inset: 'auto', left: (FW - w) / 2 + 'px', top: (FH - h) / 2 + 'px', width: w + 'px', height: h + 'px' });
      }
      Q.figMount(fig, done);
    };
    if (img.complete && img.naturalWidth) go(); else img.addEventListener('load', go, { once: true });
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
  // 已經叫它播、還在等載入的聲音（整關試播直接跳頁用：背景音樂不要先開後讓位）
  Q.mediaPending = () => { for (const m of players) { if (m._segOff && m.readyState < 1 && !m.muted && !m.error) return true; } return false; };

  // 播放一段（影片元素或聲音），結束時呼叫 onEnd
  // 同一個元素換播另一段：先拿掉上一段的停點（否則舊的停點會把新的一段提早停掉）
  Q.segOff = (el) => { if (el && el._segOff) { const f = el._segOff; el._segOff = null; f(); } };
  // 停掉就是停掉：除了 pause，也要拿掉「載好後開播」的等待（只 pause 的話，還在載入的那段載好後照樣播出來，換頁後就疊在下一題上）
  Q.halt = (el) => { if (!el) return; Q.segOff(el); try { el.pause(); } catch (e) {} };
  Q.playSeg = (el, start, end, onEnd) => {
    if (!el) return;
    Q.segOff(el);
    const s = +start || 0, e = end === '' || end == null ? null : +end;
    const off = () => { el.removeEventListener('timeupdate', tick); el.removeEventListener('ended', done); el.removeEventListener('loadedmetadata', go); if (el._segOff === off) el._segOff = null; };   // 聲音還沒載好就被停：載好後也不再開播
    const done = () => { el.pause(); off(); onEnd && onEnd(); };
    const tick = () => { if (e != null && el.currentTime >= e) done(); };
    el.addEventListener('timeupdate', tick);
    el.addEventListener('ended', done);
    el._segOff = off;
    el.volume = volume;
    if (el.dataset && el.dataset.muted) el.muted = true;   // 靜音片段：重播也保持靜音，不讓背景音樂讓位（Q.mediaBusy 不算靜音的）
    watch(el);
    const go = () => { try { el.currentTime = s; } catch (err) {} const p = el.play(); if (p && p.catch) p.catch(() => {}); };
    if (el.readyState >= 1) go(); else el.addEventListener('loadedmetadata', go, { once: true });
    players.add(el);
  };
  /* 接續播放（系列關卡 carry：第 2 題接著第 1 題的影片播）：從 from 秒（沒給＝目前位置，不跳秒）播到 to 秒停住，每一格畫面檢查，停點準確。
     已經超過停點就直接停在原地。 */
  Q.playTo = (el, to, onEnd, from) => {
    if (!el) return;
    Q.segOff(el);
    const e = +to;
    let raf = 0, live = true;
    const off = () => { live = false; cancelAnimationFrame(raf); el.removeEventListener('ended', done); el.removeEventListener('timeupdate', tu); if (el._segOff === off) el._segOff = null; };
    const done = () => { el.pause(); off(); onEnd && onEnd(); };
    const tu = () => { if (live && el.currentTime >= e - 0.02) done(); };   // 視窗在背景時 requestAnimationFrame 會停，改靠 timeupdate
    const loop = () => { if (!live) return; if (el.currentTime >= e - 0.02) return done(); if (el.paused) return off(); raf = requestAnimationFrame(loop); };   // 被停止（■、換畫面）：不再盯停點
    el._segOff = off;
    el.addEventListener('ended', done);
    el.addEventListener('timeupdate', tu);
    el.volume = volume;
    if (el.dataset && el.dataset.muted) el.muted = true;
    watch(el); players.add(el);
    const go = () => {
      if (!live) return;
      if (from != null) { try { el.currentTime = +from || 0; } catch (err) {} }
      if (from == null && el.currentTime >= e - 0.02) return done();
      const p = el.play(); if (p && p.catch) p.catch(() => {});
      raf = requestAnimationFrame(loop);
    };
    if (el.readyState >= 1) go(); else el.addEventListener('loadedmetadata', go, { once: true });
  };
  Q.audioFor = (src) => { const a = new Audio(Q.url(src)); a.preload = 'auto'; players.add(a); watch(a); return a; };
  Q.stopMedia = (root) => {
    if (rqOwner && (!root || !rqOwner.isConnected || root.contains(rqOwner))) clearTimeout(rqT);   // 還沒開播的台詞原音也取消
    (root || document).querySelectorAll('.rv').forEach((o) => { clearTimeout(o._t); o._seq = (o._seq || 0) + 1; o.classList.remove('on'); if (o.parentNode) o.parentNode.classList.remove('rv-playing'); });
    players.forEach((m) => { if (m._carryKeep) return; if (!root || !m.isConnected || root.contains(m)) Q.halt(m); });   // _carryKeep：換題時要接著播的影片（系列 carry）
    players.forEach((m) => { if (!m.isConnected) players.delete(m); });
    if (root) root.querySelectorAll('video').forEach((v) => { if (!v._carryKeep) Q.halt(v); });
  };

  /* ---------- 台詞原音（猜台詞題的 revealAudio，老大 2026-12-28） ----------
     公布答案時播一次；路徑可以是 mp3，也可以是影片 mp4（用 Audio 元素只播聲軌、不顯示畫面）。
     稍等公布音效的前段過去才開播；換題、上一步、■ 停止（Q.stopMedia）一律取消。 */
  let rqT = 0, rqOwner = null;
  Q.quoteStop = (el) => { clearTimeout(rqT); if (el && el._quote) Q.halt(el._quote); };
  Q.quotePlay = (el, q, delay) => {
    const b = q && q.revealAudio; if (!el || !b || !b.audio) return false;
    Q.quoteStop(el);
    if (!el._quote) {
      const a = el._quote = Q.audioFor(b.audio);
      const mark = (on) => { const m = el.querySelector('.q-voice'); if (m) m.classList.toggle('on', on); };
      a.addEventListener('playing', () => mark(!a.paused));
      ['pause', 'ended', 'emptied'].forEach((ev) => a.addEventListener(ev, () => mark(false)));
    }
    const go = () => Q.playSeg(el._quote, b.start, b.end);
    rqOwner = el;
    if (delay) rqT = setTimeout(go, delay); else go();
    return true;
  };

  /* ---------- 聽音畫面（問答題版型 G／J、選擇題的聽歌題共用） ---------- */
  Q.gStageHTML = (cls) => `
          <div class="g-stage${cls ? ' ' + cls : ''}">
            <div class="g-disc"><span>♪</span></div>
            <div class="g-eq" aria-hidden="true">${Array.from({ length: 28 }, (_, i) => `<i style="--i:${i}"></i>`).join('')}</div>
            <p class="g-status"></p>
          </div>`;
  // 播放題目聲音；ans＝true：播答案片段（題目／答案成對的聲音題，公布與公布後按 L；2026-12-18 偏執素材控轉老大指示）
  Q.playQAudio = (el, q, ans) => {
    const b = ans ? Q.blk(q.answer) : Q.blk(q.question);
    if (!b.audio) return;
    const key = ans ? '_ansAudio' : '_audio';
    if (ans) { Q.stopMedia(el); if (el._audio) { Q.segOff(el._audio); try { el._audio.pause(); } catch (e) {} } }
    if (!el[key]) el[key] = Q.audioFor(b.audio);
    el.classList.add('playing'); el.classList.remove('ended');
    const st = el.querySelector('.g-status'); if (st) st.textContent = ans ? '♪ 答案片段播放中…' : '播放中…';
    Q.playSeg(el[key], b.start, b.end, () => {
      el.classList.remove('playing'); el.classList.add('ended');
      const s = el.querySelector('.g-status'); if (s) s.textContent = '播放結束｜按 L 重播';
    });
  };

  /* ---------- 公布答案時放大播放另一支影片（2026-12-02 老大選：公布後自動放大播） ----------
     問答題：answer = {"video", "start", "end", "text"} 且影片和題目不同（或題目沒有影片）
     選擇題／是非題／問答題：題目欄位 "reveal": {"video", "start", "end", "text"}（問答題有 reveal 時優先用 reveal，例：看片猜作品的答案頁片頭）
     公布時先顯示答案，約 1 秒後影片放大播放，播完自動收起回到答案畫面；L 鍵／手機 🎵 卡重播、■ 停止 */
  Q.revealVid = (q) => {
    if (q.carry && typeof q.carry === 'object') return null;   // 系列 carry（接續上一題影片）：公布時接著播到 revealStop，不另外放大播揭曉影片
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
    el.querySelectorAll('video').forEach((x) => { if (x !== v && !x.loop) Q.halt(x); });
    Q.halt(el._audio);   // 聽音題（G）：題目聲音先停，換揭曉影片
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
    Q.halt(o.querySelector('video'));
  };
  Q.rvOn = (el) => !!(el && el.querySelector(':scope > .rv.on'));

  // 依題號產生固定的亂數種子（投影與主持人畫面一致）
  Q.hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
})();
