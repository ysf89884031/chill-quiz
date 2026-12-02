/* 題型：truefalse 是非題（版型 I）
   "answer": true 代表「對」，false 代表「錯」。 */
(function () {
  const Q = window.QUIZ;
  const esc = Q.esc;
  Q.types.truefalse = {
    label: '是非題',
    templates: ['I'],
    template() { return 'I'; },
    plan() { return { ready: 0, reveal: 1 }; },
    mount(el, q) {
      const qb = Q.blk(q.question);
      el.dataset.tpl = 'I';
      el.innerHTML = `
        ${qb.image ? `<div class="tf-media">${Q.blkHTML(Object.assign({}, qb, { text: '' }), { noCap: true })}</div>` : ''}
        <h2 class="q-text center">${esc(qb.text || '')}</h2>
        <div class="tf">
          <div class="tf-disc o" data-v="true"><span>○</span><b>對</b></div>
          <div class="tf-disc x" data-v="false"><span>✕</span><b>錯</b></div>
        </div>
        ${q.note ? `<p class="q-note center">${esc(q.note)}</p>` : ''}`;
      // 說明太長：依剩餘高度縮字，仍放不下就限制行數（計分板叫出時重算）
      Q.watchFit(el, () => Q.fitBodyNote(el, el.querySelector(':scope > .q-note')));
    },
    step(el, q, ctx, n, prev) {
      const revealed = n >= 1;
      el.querySelectorAll('.tf-disc').forEach((d) => {
        const right = String(q.answer === true) === d.dataset.v;
        d.classList.toggle('right', revealed && right);
        d.classList.toggle('dim', revealed && !right);
      });
      el.classList.toggle('revealed', revealed);
      return revealed && (prev == null || prev < 1) && n !== prev ? 'reveal' : null;
    },
    answer(q) { return q.answer ? '○ 對' : '✕ 錯'; },
    options(q) { return [{ key: '○', text: '對', right: q.answer === true }, { key: '✕', text: '錯', right: q.answer === false }]; },
    describe(q, ctx, n) { return n >= 1 ? '已公布答案' : '題目已顯示，下一步公布答案'; }
  };
})();
