/* 題型：fill 填空題（版型 F 歌詞／台詞填空）
   兩種寫法：
   1. 題庫直接寫：題目用 {大括號} 標出要填的地方，可以有好幾個空格；換行用 \n。
   2. 素材卡「台詞填空」自動產生：segments 是切好的句子片段，每次出題隨機挑一段當空格。
   "title" 顯示在上方（例如歌名、作品名），"image" 可以在上方放一張圖。 */
(function () {
  const Q = window.QUIZ;
  const esc = Q.esc;
  const braces = (q) => [...String(Q.blk(q.question).text || '').matchAll(/\{([^}]*)\}/g)].map((m) => m[1]);
  const candidates = (q) => { const c = q.segments.map((s, i) => (s.t.length >= 2 ? i : -1)).filter((i) => i >= 0); return c.length ? c : q.segments.map((_, i) => i); };
  const blankOf = (q, ctx) => {
    const c = candidates(q);
    const b = ctx.opts && ctx.opts.blank;
    return c.includes(b) ? b : c[c.length - 1];
  };
  const blankHTML = (text, idx) => {
    const chars = [...text];
    return `<span class="blank" data-b="${idx}" style="--n:${chars.length}">${chars.map((c, i) => `<span class="ch" style="--d:${idx * 300 + i * 70}ms">${esc(c)}</span>`).join('')}</span>`;
  };

  Q.types.fill = {
    label: '填空題',
    templates: ['F'],
    template() { return 'F'; },
    build(q, count, rng) {
      if (!q.segments) return null;
      const c = candidates(q);
      return { blank: c[Math.floor(rng() * c.length)] };
    },
    plan() { return { ready: 0, reveal: 1 }; },
    mount(el, q, ctx) {
      let html;
      if (q.segments) {
        const b = blankOf(q, ctx);
        html = q.segments.map((s, i) => (i === b ? blankHTML(s.t, 0) : esc(s.t)) + esc(s.p)).join('');
      } else {
        const src = String(Q.blk(q.question).text || '');
        let k = 0;
        html = src.split(/(\{[^}]*\})/).map((part) => {
          const m = /^\{([^}]*)\}$/.exec(part);
          return m ? blankHTML(m[1], k++) : esc(part).replace(/\n/g, '<br>');
        }).join('');
      }
      el.dataset.tpl = 'F';
      el.classList.toggle('has-img', !!q.image);
      el.innerHTML = `
        ${q.image ? `<div class="f-media">${Q.blkHTML({ image: q.image }, { noCap: true })}</div>` : ''}
        ${q.title ? `<p class="kicker-chip"><span>${q.segments ? '❝' : '♪'}</span>${esc(q.title)}</p>` : ''}
        <p class="lyric">${html}</p>
        ${q.note ? `<p class="q-note center">${esc(q.note)}</p>` : ''}`;
    },
    step(el, q, ctx, n, prev) {
      const revealed = n >= 1;
      el.classList.toggle('revealed', revealed);
      return revealed && n !== prev && (prev == null || prev < 1) ? 'reveal' : null;
    },
    answer(q, ctx) { return q.segments ? q.segments[blankOf(q, ctx)].t + `（完整：${q.quote}）` : braces(q).join('／'); },
    options() { return []; },
    describe(q, ctx, n) { return n >= 1 ? '已公布答案' : '下一步補上空格'; }
  };
})();
