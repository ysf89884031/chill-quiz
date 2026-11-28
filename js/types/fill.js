/* 題型：fill 填空題（版型 F 歌詞填空）
   題目用 {大括號} 標出要填的地方，可以有好幾個空格；換行用 \n。
   "title" 顯示在上方（例如歌名），可省略。 */
(function () {
  const Q = window.QUIZ;
  const esc = Q.esc;
  const blanks = (q) => [...String(Q.blk(q.question).text || '').matchAll(/\{([^}]*)\}/g)].map((m) => m[1]);

  Q.types.fill = {
    label: '填空題',
    templates: ['F'],
    template() { return 'F'; },
    plan() { return { ready: 0, reveal: 1 }; },
    mount(el, q) {
      const src = String(Q.blk(q.question).text || '');
      let k = 0;
      const html = src.split(/(\{[^}]*\})/).map((part) => {
        const m = /^\{([^}]*)\}$/.exec(part);
        if (!m) return esc(part).replace(/\n/g, '<br>');
        const chars = [...m[1]];
        const idx = k++;
        return `<span class="blank" data-b="${idx}" style="--n:${chars.length}">${chars.map((c, i) => `<span class="ch" style="--d:${idx * 300 + i * 70}ms">${esc(c)}</span>`).join('')}</span>`;
      }).join('');
      el.dataset.tpl = 'F';
      el.innerHTML = `
        ${q.title ? `<p class="kicker-chip"><span>♪</span>${esc(q.title)}</p>` : ''}
        <p class="lyric">${html}</p>
        ${q.note ? `<p class="q-note center">${esc(q.note)}</p>` : ''}`;
    },
    step(el, q, ctx, n, prev) {
      const revealed = n >= 1;
      el.classList.toggle('revealed', revealed);
      return revealed && n !== prev && (prev == null || prev < 1) ? 'reveal' : null;
    },
    answer(q) { return blanks(q).join('／'); },
    options() { return []; },
    describe(q, ctx, n) { return n >= 1 ? '已公布答案' : '下一步補上空格'; }
  };
})();
