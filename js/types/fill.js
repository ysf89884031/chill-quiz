/* 題型：fill 填空題（版型 F 歌詞／台詞填空）
   三種寫法：
   1. 題庫直接寫：題目用 {大括號} 標出空格，可以有好幾個；換行用 \n。
   2. mode "pick"（台詞填空）：每次出題隨機挑一段當空格，最多 10 個字。
   3. mode "all"（猜台詞）：整句都是空格，顯示字數；hints 大於 0 時是「全文背誦」，
      主持人每按一次就多顯示每一句的前幾個字。
   4. 素材卡 quote.blanks（指定空格）：core.js 把［ ］換成 {大括號} 放進 question，照寫法 1 顯示，
      不隨機挖空、不額外露字；quote 是整句。
   before／after 是前後文。
   有圖片（素材卡的猜台詞，四種寫法都一樣）：圖片放到最大，步驟＝只有圖片 →（下一步）毛玻璃字框疊在圖上
   （regions 的「文字區」／answerTextBox，沒有就放下方置中，最多約圖片高度 45%，字太多自動縮小）
   →（全文背誦的提示）→ 公布（空格填入）。每個空格下方標字數，公布後隱藏。
   regions 的字幕、作品名會被蓋住，公布時露出。 */
(function () {
  const Q = window.QUIZ;
  const esc = Q.esc;
  const MAX = 10;
  const braces = (q) => [...String(Q.blk(q.question).text || '').matchAll(/\{([^}]*)\}/g)].map((m) => m[1]);
  const candidates = (q) => { const c = q.segments.map((s, i) => (s.t.length >= 2 ? i : -1)).filter((i) => i >= 0); return c.length ? c : q.segments.map((_, i) => i); };
  const pickOf = (q, ctx) => {
    const o = ctx.opts;
    if (o && q.segments[o.blank]) return o;
    const i = candidates(q).slice(-1)[0], len = q.segments[i].t.length;
    return { blank: i, start: Math.max(0, len - MAX), len: Math.min(len, MAX) };
  };
  const chars = (text, cls, base) => [...text].map((c, i) => `<span class="ch" data-i="${i}" style="--d:${base + i * 60}ms">${esc(c)}</span>`).join('');
  // 有圖片的猜台詞：空格下方標字數（「2 字」，公布後隱藏）
  let withCount = false;
  const blank = (text, k) => `<span class="blank" data-b="${k}" style="--n:${[...text].length}">${chars(text, '', k * 250)}${withCount ? `<i class="bn">${Q.quoteLen ? Q.quoteLen(text) : [...text].length} 字</i>` : ''}</span>`;
  // 有圖片：第 0 步只有圖片，第 1 步才出現字框，之後的步驟往後挪一步
  const lead = (q) => (q.image ? 1 : 0);

  function lineHTML(q, ctx) {
    if (q.mode === 'pick') {
      const p = pickOf(q, ctx);
      return q.segments.map((s, i) => {
        if (i !== p.blank) return esc(s.t) + esc(s.p);
        const a = [...s.t];
        return esc(a.slice(0, p.start).join('')) + blank(a.slice(p.start, p.start + p.len).join(''), 0) + esc(a.slice(p.start + p.len).join('')) + esc(s.p);
      }).join('');
    }
    if (q.mode === 'all') return q.segments.map((s, i) => blank(s.t, i) + esc(s.p)).join('');
    let k = 0;
    return String(Q.blk(q.question).text || '').split(/(\{[^}]*\})/).map((part) => {
      const m = /^\{([^}]*)\}$/.exec(part);
      return m ? blank(m[1], k++) : esc(part).replace(/\n/g, '<br>');
    }).join('');
  }
  const answerText = (q, ctx) => {
    if (q.mode === 'pick') { const p = pickOf(q, ctx); return [...q.segments[p.blank].t].slice(p.start, p.start + p.len).join(''); }
    if (q.mode === 'all') return q.quote;
    return braces(q).join('／');
  };

  const fxOf = (q, ctx) => (ctx && ctx.opts && ctx.opts.effect) || 'mask';
  // 素材卡 fxBoxes（猜台詞）：mosaic 只打這個範圍、pan 在這個範圍移動
  const fxBox = (q, f) => (q.fxBox && Q.isBox(q.fxBox[f]) ? q.fxBox[f] : null);
  function imgFx(el, q, revealed) {
    const fig = el.querySelector('.fig'); if (!fig || !fig._g) return;
    if (el._fx === 'mosaic') Q.figMosaic(fig, revealed ? null : 1);
    const pb = fxBox(q, 'pan') || q.focusBox;
    if (el._fx === 'pan' && pb) { if (revealed) { Q.figStop(fig); Q.figSet(fig, { tx: 0, ty: 0, s: 1 }, true); } else Q.figPan(fig, pb); }
  }
  // 字框依台詞長度縮字：高度不超過圖片的 45%（有文字區時不超過文字區），寬度不溢出
  function fitCard(el, tb) {
    const fr = el.querySelector('.f-frame'), card = el.querySelector('.f-card'); if (!fr || !card) return;
    const maxH = fr.clientHeight * (tb ? Math.min(tb[3], 100) / 100 : 0.45), maxW = card.clientWidth;
    let k = 1;
    card.style.setProperty('--fk', k);
    while (k > 0.4 && (card.scrollHeight > maxH || card.scrollWidth > maxW + 1)) { k = Math.round((k - 0.05) * 100) / 100; card.style.setProperty('--fk', k); }
  }
  Q.types.fill = {
    label: '填空題',
    templates: ['F'],
    template() { return 'F'; },
    build(q, count, rng) {
      // 圖片的展示方式（mask 只蓋字幕／mosaic 畫面馬賽克／pan 畫面滑動），從 effects 隨機挑
      const fx = Array.isArray(q.effects) && q.effects.length ? { effect: q.effects[Math.floor(rng() * q.effects.length)] } : {};
      if (q.mode !== 'pick') return Object.keys(fx).length ? fx : null;
      const c = candidates(q), i = c[Math.floor(rng() * c.length)], len = q.segments[i].t.length;
      const l = Math.min(len, MAX);
      return Object.assign({ blank: i, start: Math.floor(rng() * (len - l + 1)), len: l }, fx);
    },
    plan(q) { const h = q.mode === 'all' ? q.hints || 0 : 0; return { ready: 0, reveal: lead(q) + h + 1 }; },
    mount(el, q, ctx) {
      const ans = answerText(q, ctx);
      const n = Q.quoteLen ? Q.quoteLen(ans) : [...ans].length;
      const kicker = q.ask || q.title;
      // 指定空格（素材卡 quote.blanks）：字的大小依整句長度決定
      const long = (!q.mode && q.quote ? Q.quoteLen(q.quote) : n) > 24;
      el.dataset.tpl = 'F';
      el.classList.toggle('has-img', !!q.image);
      el.classList.toggle('long', long);
      withCount = !!q.image;
      const text = `
        ${kicker ? `<p class="kicker-chip"><span>${q.segments ? '❝' : '♪'}</span>${esc(kicker)}${q.mode === 'pick' && q.title ? `<small>｜${esc(q.title)}</small>` : ''}</p>` : ''}
        ${q.before ? `<p class="ctx">${esc(q.before)}</p>` : ''}
        <p class="lyric">${lineHTML(q, ctx)}${q.mode && !q.image ? `<span class="count">（${n} 字）</span>` : ''}</p>
        ${q.after ? `<p class="ctx">${esc(q.after)}</p>` : ''}
        ${q.note ? `<p class="q-note center">${esc(q.note)}</p>` : ''}`;
      withCount = false;
      el._fx = fxOf(q, ctx);
      // 猜台詞：整句台詞的前 2 個字一開始就顯示（台詞 6 個字以上才給）
      const pre = (root) => { if (q.mode !== 'all' || n < 6) return; [...root.querySelectorAll('.blank .ch')].slice(0, 2).forEach((c) => c.classList.add('pre')); };
      if (!q.image) { el.innerHTML = text; pre(el); Q.watchFit(el, () => Q.fitBodyNote(el, el.querySelector(':scope > .q-note'))); return; }
      // 有圖片：圖片在題目標頭與進度列之間放到最大（維持比例），毛玻璃字框疊在圖上
      const tb = ((q.regions || []).find((r) => r.kind === '文字區') || {}).box || q.answerTextBox;
      el._tb = tb; el._fitRev = false;
      const pos = tb ? `left:${tb[0]}%;top:${tb[1]}%;width:${tb[2]}%;max-height:${tb[3]}%` : '';
      el.innerHTML = `<div class="f-stage"><div class="f-frame">${Q.figHTML(q.image, q.regions, { mosaic: el._fx === 'mosaic', mosBox: el._fx === 'mosaic' ? fxBox(q, 'mosaic') : null })}<div class="f-card glass${tb ? ' in-box' : ''}"${pos ? ` style="${pos}"` : ''}>${text}</div></div></div>`;
      pre(el);
      const im = new Image();
      im.onload = () => {
        const st = el.querySelector('.f-stage'), fr = el.querySelector('.f-frame'); if (!st || !fr) return;
        const r = im.naturalWidth / im.naturalHeight, W = st.clientWidth, H = st.clientHeight;
        let w = W, hh = W / r; if (hh > H) { hh = H; w = H * r; }
        fr.style.width = Math.round(w) + 'px'; fr.style.height = Math.round(hh) + 'px';
        fitCard(el, tb);
        Q.figMount(el.querySelector('.fig'), () => imgFx(el, q, el.classList.contains('revealed')));
      };
      im.src = Q.url(q.image);
    },
    step(el, q, ctx, n, prev) {
      const p = this.plan(q), revealed = n >= p.reveal, o = lead(q);
      el.classList.toggle('revealed', revealed);
      el.classList.toggle('card-on', revealed || n >= o);   // 有圖片：第 1 步起顯示字框
      Q.figReveal(el.querySelector('.fig'), revealed);
      if (q.image && revealed !== !!el._fitRev) { el._fitRev = revealed; fitCard(el, el._tb); }   // 公布後多了補充說明，重新縮字
      imgFx(el, q, revealed);
      // 全文背誦：顯示每一句的前 n 個字
      el.querySelectorAll('.blank .ch').forEach((c) => c.classList.toggle('hint', !revealed && +c.dataset.i < n - o));
      if (n === prev) return null;
      if (revealed && (prev == null || prev < p.reveal)) return 'reveal';
      if (!revealed && prev != null && n > prev) return 'option';
      return null;
    },
    // 台詞填空、指定空格：附上整句（手機主持人的答案卡用小字顯示「整句」）
    answer(q, ctx) { const a = answerText(q, ctx); return q.quote && a !== q.quote && (q.mode === 'pick' || q.image) ? `${a}（完整：${q.quote}）` : a; },
    options() { return []; },
    describe(q, ctx, n) {
      const p = this.plan(q);
      if (n >= p.reveal) return '已公布答案';
      const o = lead(q);
      if (n < o) return '只顯示圖片，下一步顯示台詞';
      n -= o;
      if (p.reveal - o > 1) return n === 0 ? '只顯示字數，下一步提示每句第 1 個字' : n < p.reveal - o - 1 ? `已提示每句前 ${n} 個字，下一步再多 1 個字` : `已提示每句前 ${n} 個字，下一步公布答案`;
      return '下一步補上空格';
    }
  };
})();
