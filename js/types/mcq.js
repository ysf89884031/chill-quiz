/* 題型模組：mcq 四選一（選項 2～6 個）
   每個題型模組提供：
   - label         題型名稱
   - plan(q, ctx)  回傳 { ready: 選項全部出現的步驟（倒數從這裡開始）, reveal: 公布答案的步驟 }
   - mount(el, q, ctx)            建立題目畫面
   - step(el, q, ctx, n, prev)    切換到第 n 步，回傳要播放的音效名稱
   - answer(q, ctx)               主持人畫面顯示的答案文字
   - describe(q, ctx, n)          主持人畫面顯示的目前步驟說明
   ctx = { flow: 'direct'|'stagger'|'eliminate', perm: 選項顯示順序 } */
(function () {
  const Q = window.QUIZ;
  const L = 'ABCDEF';
  const hash = (s) => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };

  const order = (q, ctx) => ctx.perm || q.options.map((_, i) => i);   // 顯示位置 -> 原始選項索引
  // 刪去法：錯誤選項的刪除順序（依題號固定，投影與主持人畫面一致）；最後留下正解和一個錯誤選項
  const elimOrder = (q) => Q.shuffle(q.options.map((_, i) => i).filter((i) => i !== q.answer), Q.rng(hash(q.id)));

  Q.types.mcq = {
    label: '四選一',
    shufflable: true,
    plan(q, ctx) {
      const n = q.options.length;
      if (ctx.flow === 'stagger') return { ready: n, reveal: n + 1 };
      if (ctx.flow === 'eliminate') return { ready: 0, reveal: Math.max(1, n - 1) };
      return { ready: 0, reveal: 1 };
    },
    mount(el, q, ctx) {
      const ord = order(q, ctx);
      const cls = q.options.length > 4 ? ' six' : '';
      el.innerHTML = `
        <h2 class="q-text">${Q.esc(q.question)}</h2>
        <div class="opts${cls}">${ord.map((oi, k) => `
          <div class="opt" data-oi="${oi}" style="--d:${k * 70}ms">
            <span class="opt-key">${L[k]}</span><span class="opt-txt">${Q.esc(q.options[oi])}</span><span class="opt-mark" aria-hidden="true"></span>
          </div>`).join('')}
        </div>
        ${q.note ? `<p class="q-note">${Q.esc(q.note)}</p>` : ''}`;
    },
    step(el, q, ctx, n, prev) {
      const p = this.plan(q, ctx);
      const opts = [...el.querySelectorAll('.opt')];
      const revealed = n >= p.reveal;
      let shown = ctx.flow === 'stagger' ? Math.min(n, q.options.length) : q.options.length;
      if (revealed) shown = q.options.length;
      const elim = ctx.flow === 'eliminate' ? elimOrder(q).slice(0, revealed ? 99 : n) : [];
      opts.forEach((o, k) => {
        const oi = +o.dataset.oi;
        o.classList.toggle('in', k < shown);
        o.classList.toggle('out', elim.includes(oi) && !revealed);
        o.classList.toggle('right', revealed && oi === q.answer);
        o.classList.toggle('dim', revealed && oi !== q.answer);
      });
      el.classList.toggle('revealed', revealed);
      if (n === prev) return null;
      if (revealed && (prev == null || prev < p.reveal)) return 'reveal';
      if (ctx.flow === 'stagger' && n > (prev || 0) && n <= q.options.length) return ['option', n - 1];
      if (ctx.flow === 'eliminate' && n > (prev || 0)) return 'eliminate';
      return null;
    },
    answer(q, ctx) {
      const pos = order(q, ctx).indexOf(q.answer);
      return `${L[pos]}｜${q.options[q.answer]}`;
    },
    options(q, ctx) { return order(q, ctx).map((oi, k) => ({ key: L[k], text: q.options[oi], right: oi === q.answer })); },
    describe(q, ctx, n) {
      const p = this.plan(q, ctx);
      if (n >= p.reveal) return '已公布答案';
      if (ctx.flow === 'stagger') return n === 0 ? '只顯示題目，下一步出現選項 A' : n < q.options.length ? `已出現 ${n} 個選項，下一步出現選項 ${L[n]}` : '選項已全部出現，下一步公布答案';
      if (ctx.flow === 'eliminate') { const left = q.options.length - n; return left > 2 ? `剩 ${left} 個選項，下一步刪去一個錯誤選項` : '剩 2 個選項，下一步公布答案'; }
      return '題目與選項已顯示，下一步公布答案';
    }
  };
})();
