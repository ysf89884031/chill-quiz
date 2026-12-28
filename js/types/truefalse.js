/* 題型：truefalse 是非題（版型 I）
   "answer": true 代表「對」，false 代表「錯」。
   "reveal": {"video", "start", "end"} 揭曉影片：公布後約 1 秒放大播放（js/media.js Q.rvPlay）。 */
(function () {
  const Q = window.QUIZ;
  const esc = Q.esc;
  Q.types.truefalse = {
    label: '是非題',
    templates: ['I'],
    template() { return 'I'; },
    plan(q, ctx) { return ctx && ctx.flow === 'direct' ? { ready: 0, reveal: 1 } : { ready: 1, reveal: 2 }; },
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
        ${q.note ? `<p class="q-note center">${esc(Q.noteShow(q))}</p>` : ''}`;
      // 說明太長：依剩餘高度縮字，仍放不下就限制行數（計分板叫出時重算）
      Q.rvMount(el, q);   // 揭曉影片（reveal）：公布後放大播放
      Q.watchFit(el, () => Q.fitBodyNote(el, el.querySelector(':scope > .q-note')));
    },
    step(el, q, ctx, n, prev) {
      const p = this.plan(q, ctx), revealed = n >= p.reveal;
      el.classList.toggle('opts-off', !revealed && n < p.ready);   // 第 2 下才顯示 ○／✕（老大 2026-12-26）
      el.querySelectorAll('.tf-disc').forEach((d) => {
        const right = String(q.answer === true) === d.dataset.v;
        d.classList.toggle('right', revealed && right);
        d.classList.toggle('dim', revealed && !right);
      });
      el.classList.toggle('revealed', revealed);
      if (!revealed) Q.rvStop(el);
      else if (prev != null && prev < p.reveal) Q.rvPlay(el, q, 1000);
      if (n === prev) return null;
      if (revealed && (prev == null || prev < p.reveal)) return 'reveal';
      return !revealed && prev != null && prev < p.ready && n >= p.ready ? 'option' : null;
    },
    answer(q) { return q.answer ? '○ 對' : '✕ 錯'; },
    options(q) { return [{ key: '○', text: '對', right: q.answer === true }, { key: '✕', text: '錯', right: q.answer === false }]; },
    describe(q, ctx, n) { const p = this.plan(q, ctx); return n >= p.reveal ? '已公布答案' : n < p.ready ? '只顯示題目，下一步出現 ○／✕' : '○／✕ 已出現，下一步公布答案'; },
    leave(el) { Q.stopMedia(el); },
    replay(el, q) { if (el.classList.contains('revealed')) Q.rvPlay(el, q, 0); }
  };
})();
