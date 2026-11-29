/* 題型：fill 填空題（版型 F 歌詞／台詞填空）
   三種寫法：
   1. 題庫直接寫：題目用 {大括號} 標出空格，可以有好幾個；換行用 \n。
   2. mode "pick"（台詞填空）：每次出題隨機挑一段當空格，最多 10 個字。
   3. mode "all"（猜台詞）：整句都是空格，顯示字數；hints 大於 0 時是「全文背誦」，
      主持人每按一次就多顯示每一句的前幾個字。
   before／after 是前後文；image 可以在上方放圖（regions 的字幕、作品名會被蓋住，公布時露出）。 */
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
  const blank = (text, k) => `<span class="blank" data-b="${k}" style="--n:${[...text].length}">${chars(text, '', k * 250)}</span>`;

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
  function imgFx(el, q, revealed) {
    const fig = el.querySelector('.fig'); if (!fig || !fig._g) return;
    if (el._fx === 'mosaic') Q.figMosaic(fig, revealed ? null : 1);
    if (el._fx === 'pan' && q.focusBox) { if (revealed) { Q.figStop(fig); Q.figSet(fig, { tx: 0, ty: 0, s: 1 }, true); } else Q.figPan(fig, q.focusBox); }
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
    plan(q) { const h = q.mode === 'all' ? q.hints || 0 : 0; return { ready: 0, reveal: h + 1 }; },
    mount(el, q, ctx) {
      const ans = answerText(q, ctx);
      const n = Q.quoteLen ? Q.quoteLen(ans) : [...ans].length;
      const kicker = q.ask || q.title;
      const long = n > 24;
      el.dataset.tpl = 'F';
      el.classList.toggle('has-img', !!q.image);
      el.classList.toggle('long', long);
      const text = `
        ${kicker ? `<p class="kicker-chip"><span>${q.segments ? '❝' : '♪'}</span>${esc(kicker)}${q.mode === 'pick' && q.title ? `<small>｜${esc(q.title)}</small>` : ''}</p>` : ''}
        ${q.before ? `<p class="ctx">${esc(q.before)}</p>` : ''}
        <p class="lyric">${lineHTML(q, ctx)}${q.mode ? `<span class="count">（${n} 字）</span>` : ''}</p>
        ${q.after ? `<p class="ctx">${esc(q.after)}</p>` : ''}
        ${q.note ? `<p class="q-note center">${esc(q.note)}</p>` : ''}`;
      el._fx = fxOf(q, ctx);
      if (!q.image) { el.innerHTML = text; return; }
      // 有圖片：圖片放到最大，空格字卡疊在圖上（有「字幕」範圍時蓋在字幕的位置，沒有就放在圖片下方）
      el.innerHTML = `<div class="f-stage"><div class="f-frame">${Q.figHTML(q.image, q.regions, { mosaic: el._fx === 'mosaic' })}<div class="f-card">${text}</div></div></div>`;
      const sub = (q.regions || []).find((r) => r.kind === '字幕');
      const card = el.querySelector('.f-card');
      if (sub) {
        const [x, y, w, h] = sub.box, cw = Math.min(96, Math.max(w + 6, 70));
        const left = Math.min(98 - cw, Math.max(2, x + w / 2 - cw / 2));
        Object.assign(card.style, { left: left + '%', width: cw + '%', bottom: Math.max(2, 100 - (y + h) - 1) + '%' });
      }
      const im = new Image();
      im.onload = () => {
        const st = el.querySelector('.f-stage'), fr = el.querySelector('.f-frame'); if (!st || !fr) return;
        const r = im.naturalWidth / im.naturalHeight, W = st.clientWidth, H = st.clientHeight;
        let w = W, hh = W / r; if (hh > H) { hh = H; w = H * r; }
        fr.style.width = Math.round(w) + 'px'; fr.style.height = Math.round(hh) + 'px';
        Q.figMount(el.querySelector('.fig'), () => imgFx(el, q, el.classList.contains('revealed')));
      };
      im.src = Q.url(q.image);
    },
    step(el, q, ctx, n, prev) {
      const p = this.plan(q), revealed = n >= p.reveal;
      el.classList.toggle('revealed', revealed);
      Q.figReveal(el.querySelector('.fig'), revealed);
      imgFx(el, q, revealed);
      // 全文背誦：顯示每一句的前 n 個字
      el.querySelectorAll('.blank .ch').forEach((c) => c.classList.toggle('hint', !revealed && +c.dataset.i < n));
      if (n === prev) return null;
      if (revealed && (prev == null || prev < p.reveal)) return 'reveal';
      if (!revealed && prev != null && n > prev) return 'option';
      return null;
    },
    answer(q, ctx) { const a = answerText(q, ctx); return q.mode === 'pick' ? `${a}（完整：${q.quote}）` : a; },
    options() { return []; },
    describe(q, ctx, n) {
      const p = this.plan(q);
      if (n >= p.reveal) return '已公布答案';
      if (p.reveal > 1) return n === 0 ? '只顯示字數，下一步提示每句第 1 個字' : n < p.reveal - 1 ? `已提示每句前 ${n} 個字，下一步再多 1 個字` : `已提示每句前 ${n} 個字，下一步公布答案`;
      return '下一步補上空格';
    }
  };
})();
