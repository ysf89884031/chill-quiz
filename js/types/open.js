/* 題型：open 問答題（沒有選項，公布答案）
   版型：D 問答揭曉｜E 看圖揭曉｜G 聽音猜題｜H 影片題
   自動判斷：題目有聲音 → G；有影片 → H；有圖片 → E；其他 → D（可用 "template" 指定）
   E 的揭曉效果 "effect"：zoom 局部放大→拉遠｜mosaic 馬賽克→清晰｜silhouette 剪影→顯現｜swap 換成答案圖（預設）
     "focus": [x, y] 放大的中心（百分比），"hints": 揭曉前的提示段數（zoom／mosaic，預設 2） */
(function () {
  const Q = window.QUIZ;
  const esc = Q.esc;
  const hintsOf = (q) => (q.hints != null ? Math.max(0, Math.min(4, +q.hints)) : 2);
  const effectOf = (q) => q.effect || 'swap';
  const ansCard = (q, cls) => {
    const a = Q.blk(q.answer);
    const media = a.image || a.anim ? Q.blkHTML(Object.assign({}, a, { text: '' }), { noCap: true, cls: 'ans-media' }) : '';
    return `<div class="ans-card ${cls || ''}">${media}<div class="ans-body"><small>答案</small><b>${esc(a.text || Q.blkText(a))}</b>${q.note ? `<span>${esc(q.note)}</span>` : ''}</div></div>`;
  };

  /* ---------- E：看圖揭曉 ---------- */
  const MOSAIC = [44, 22, 11, 6];
  function drawMosaic(el, level) {
    const cv = el.querySelector('.e-canvas'), img = el.querySelector('.e-img');
    if (!cv || !img || !img.naturalWidth) return;
    const W = cv.width, H = cv.height, g = cv.getContext('2d');
    const r = Math.min(W / img.naturalWidth, H / img.naturalHeight);
    const cover = el.querySelector('.e-frame').classList.contains('cover');
    const s = cover ? Math.max(W / img.naturalWidth, H / img.naturalHeight) : r;
    const dw = img.naturalWidth * s, dh = img.naturalHeight * s, dx = (W - dw) / 2, dy = (H - dh) / 2;
    g.clearRect(0, 0, W, H);
    if (level == null) { g.imageSmoothingEnabled = true; g.drawImage(img, dx, dy, dw, dh); return; }
    const px = MOSAIC[Math.min(level, MOSAIC.length - 1)];
    const tw = Math.max(1, Math.round(dw / px)), th = Math.max(1, Math.round(dh / px));
    const off = document.createElement('canvas'); off.width = tw; off.height = th;
    off.getContext('2d').drawImage(img, 0, 0, tw, th);
    g.imageSmoothingEnabled = false; g.drawImage(off, 0, 0, tw, th, dx, dy, dw, dh);
  }

  /* ---------- G：聽音 ---------- */
  function playAudio(el, q) {
    const b = Q.blk(q.question);
    if (!b.audio) return;
    if (!el._audio) el._audio = Q.audioFor(b.audio);
    el.classList.add('playing'); el.classList.remove('ended');
    const st = el.querySelector('.g-status'); if (st) st.textContent = '播放中…';
    Q.playSeg(el._audio, b.start, b.end, () => {
      el.classList.remove('playing'); el.classList.add('ended');
      const s = el.querySelector('.g-status'); if (s) s.textContent = '播放結束｜按 L 重播';
    });
  }

  /* ---------- H：影片 ---------- */
  function playVideo(el, seg) {
    const v = el.querySelector('.h-frame video'); if (!v) return;
    el.classList.add('playing'); el.classList.remove('paused-q');
    Q.playSeg(v, seg.start, seg.end, () => { el.classList.remove('playing'); if (!el.classList.contains('revealed')) el.classList.add('paused-q'); });
  }
  const answerSeg = (q) => { const a = Q.blk(q.answer), b = Q.blk(q.question); return a.video && a.video === b.video ? { start: a.start, end: a.end } : null; };

  Q.types.open = {
    label: '問答題',
    templates: ['D', 'E', 'G', 'H'],
    template(q) {
      if (q.template) return q.template;
      const b = Q.blk(q.question);
      if (b.audio) return 'G';
      if (b.video) return 'H';
      if (b.image) return 'E';
      return 'D';
    },
    plan(q) {
      const t = this.template(q);
      if (t === 'G' || t === 'H') return { ready: 1, reveal: 2 };
      if (t === 'E' && ['zoom', 'mosaic'].includes(effectOf(q))) return { ready: 0, reveal: hintsOf(q) + 1 };
      return { ready: 0, reveal: 1 };
    },
    mount(el, q) {
      const t = this.template(q), b = Q.blk(q.question), a = Q.blk(q.answer);
      el.dataset.tpl = t;
      if (t === 'E') {
        const eff = effectOf(q), f = q.focus || [50, 50];
        el.innerHTML = `
          <h2 class="q-text sm center">${esc(b.text || '')}</h2>
          <div class="e-stage">
            <div class="e-frame fx-${eff}">
              <img class="e-img" src="${esc(Q.url(b.image))}" alt="" draggable="false" style="transform-origin:${f[0]}% ${f[1]}%">
              ${eff === 'mosaic' ? '<canvas class="e-canvas" width="1140" height="641"></canvas>' : ''}
              ${a.image ? `<img class="e-ans" src="${esc(Q.url(a.image))}" alt="" draggable="false">` : ''}
              <div class="e-banner${(a.text || '').length > 16 ? ' long' : ''}"><small>答案</small><b>${esc(a.text || '')}</b>${q.note ? `<span>${esc(q.note)}</span>` : ''}</div>
            </div>
          </div>`;
        const img = el.querySelector('.e-img'), frame = el.querySelector('.e-frame');
        const fit = () => { const r = img.naturalWidth / img.naturalHeight; frame.classList.toggle('cover', Math.abs(r - 16 / 9) < 0.15); if (eff === 'mosaic') drawMosaic(el, el._lvl); };
        if (img.complete) fit(); else img.addEventListener('load', fit, { once: true });
        const ai = el.querySelector('.e-ans');
        if (ai) { const af = () => ai.classList.toggle('cover', Math.abs(ai.naturalWidth / ai.naturalHeight - 16 / 9) < 0.15); if (ai.complete) af(); else ai.addEventListener('load', af, { once: true }); }
        return;
      }
      if (t === 'G') {
        el.innerHTML = `
          <div class="g-stage">
            <div class="g-disc"><span>♪</span></div>
            <div class="g-eq" aria-hidden="true">${Array.from({ length: 28 }, (_, i) => `<i style="--i:${i}"></i>`).join('')}</div>
            <p class="g-status">按下一步開始播放</p>
          </div>
          <h2 class="q-text sm center">${esc(b.text || '')}</h2>
          ${ansCard(q, 'g-ans')}`;
        return;
      }
      if (t === 'H') {
        el.innerHTML = `
          <div class="h-frame">${Q.blkHTML(Object.assign({}, b, { text: '' }), { noCap: true })}
            <div class="h-q"><b>${esc(b.text || '')}</b></div>
            <div class="h-play">▶ 按下一步播放</div>
            <div class="e-banner${(a.text || '').length > 16 ? ' long' : ''}"><small>答案</small><b>${esc(a.text || '')}</b>${q.note ? `<span>${esc(q.note)}</span>` : ''}</div>
          </div>`;
        const v = el.querySelector('video');
        const seek = () => { try { v.currentTime = +b.start || 0; } catch (e) {} };
        if (v.readyState >= 1) seek(); else v.addEventListener('loadedmetadata', seek, { once: true });
        return;
      }
      // D
      const media = b.image || b.anim ? `<div class="d-media">${Q.blkHTML(Object.assign({}, b, { text: '' }), { noCap: true })}</div>` : '';
      el.innerHTML = `
        ${q.title ? `<p class="kicker-chip">${esc(q.title)}</p>` : ''}
        ${media}
        <h2 class="q-text center">${esc(b.text || '')}</h2>
        <div class="flip"><div class="flip-in">
          <div class="flip-front"><small>答案</small><b>?</b></div>
          <div class="flip-back">${ansCard(q, 'flat')}</div>
        </div></div>`;
    },
    step(el, q, ctx, n, prev) {
      const t = this.template(q), p = this.plan(q), revealed = n >= p.reveal;
      const first = prev == null;
      el.classList.toggle('revealed', revealed);
      if (t === 'E') {
        const eff = effectOf(q), img = el.querySelector('.e-img'), hints = hintsOf(q);
        if (eff === 'zoom') {
          const z = revealed ? 1 : 3.2 - (2.2 * n) / (hints + 1);
          img.style.transform = `scale(${z})`;
        }
        if (eff === 'mosaic') { el._lvl = revealed ? null : n; drawMosaic(el, el._lvl); }
        el.querySelector('.e-frame').classList.toggle('show-ans', revealed);
        if (n === prev) return null;
        if (revealed && (first || prev < p.reveal)) return 'reveal';
        if (!first && n > prev) return 'option';
        return null;
      }
      if (t === 'G') {
        if (!first && n === 1 && prev === 0) playAudio(el, q);
        if (revealed && !first && prev < p.reveal) {
          const a = Q.blk(q.answer);
          if (a.audio) { Q.stopMedia(el); el._audio = null; const au = Q.audioFor(a.audio); Q.playSeg(au, a.start, a.end); }
          return 'reveal';
        }
        return revealed && first ? null : null;
      }
      if (t === 'H') {
        const b = Q.blk(q.question);
        if (!first && n === 1 && prev === 0) playVideo(el, b);
        if (revealed) {
          el.classList.remove('paused-q');
          if (!first && prev < p.reveal) { const seg = answerSeg(q); if (seg) playVideo(el, seg); return 'reveal'; }
        }
        return null;
      }
      // D
      el.querySelector('.flip').classList.toggle('flipped', revealed);
      return revealed && n !== prev && (first || prev < 1) ? 'reveal' : null;
    },
    answer(q) { return Q.blkText(q.answer); },
    options() { return []; },
    describe(q, ctx, n) {
      const t = this.template(q), p = this.plan(q);
      if (n >= p.reveal) return '已公布答案';
      if (t === 'G') return n === 0 ? '下一步開始播放聲音（播放中按 L 可重播）' : '聲音播放中，下一步公布答案';
      if (t === 'H') return n === 0 ? '下一步開始播放影片' : '影片播放中／已暫停，下一步公布答案';
      if (t === 'E' && p.reveal > 1) return `提示 ${n + 1}／${p.reveal}，下一步${n + 1 < p.reveal ? '給更多提示' : '公布答案'}`;
      return '題目已顯示，下一步公布答案';
    },
    leave(el) { Q.stopMedia(el); if (el._audio) { try { el._audio.pause(); } catch (e) {} } },
    replay(el, q) {
      const t = this.template(q);
      if (t === 'G') playAudio(el, q);
      if (t === 'H') { const seg = el.classList.contains('revealed') && answerSeg(q) ? answerSeg(q) : Q.blk(q.question); playVideo(el, seg); }
    }
  };
})();
