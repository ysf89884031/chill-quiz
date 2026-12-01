/* 題型：choice 選擇題（1 個正解 + 多個錯誤選項）
   版型：A 文字選擇｜B 圖片題目 + 文字選項｜C 圖片選項
   自動判斷：選項有圖片 → C；題目有圖片／影片／動畫 → B；其他 → A（可用 "template" 指定）

   每個題型模組提供：
   - templates                    這個題型可用的版型代號
   - template(q)                  這一題使用的版型
   - build(q, count, rng)         出題時決定要顯示哪些選項（選擇題才需要）
   - plan(q, ctx)                 { ready: 倒數開始的步驟, reveal: 公布答案的步驟 }
   - mount(el, q, ctx)            建立畫面
   - step(el, q, ctx, n, prev)    切換到第 n 步，回傳要播放的音效
   - answer(q, ctx)               主持人畫面的答案文字
   - options(q, ctx)              主持人畫面的選項清單
   - describe(q, ctx, n)          主持人畫面的步驟說明
   - leave(el) / replay(el, q)    停止或重播影音（可省略） */
(function () {
  const Q = window.QUIZ;
  const L = 'ABCDEF';
  const esc = Q.esc;

  // 選項代號：'a' = 正解，數字 = 第幾個錯誤選項
  const block = (q, ref) => (ref === 'a' ? q.answer : q.wrong[ref]);
  const optsOf = (q, ctx) => ctx.opts || ['a'].concat(q.wrong.slice(0, 3).map((_, i) => i));
  // 刪去法的順序：依題號固定，最後留下正解和一個錯誤選項
  const elimOrder = (q, ctx) => Q.shuffle(optsOf(q, ctx).filter((r) => r !== 'a'), Q.rng(Q.hash(q.id)));

  function qMediaHTML(q) {
    const b = Q.blk(q.question);
    if (b.image) return Q.figHTML(b.image, q.regions);
    return Q.blkHTML(Object.assign({}, b, { text: '' }), { cls: 'tb-media-blk', noCap: true });
  }

  // 題目太長時自動縮字：題目超過 2 行就縮小字級（最多縮到 72%）；整體放不下時依序：縮小區塊間距 →
  // 說明（q-note）縮到 26px → 再縮題目 → 說明最小 22px。說明在公布前是透明的但已佔好位置，所以公布時版面不會跳動。
  // 版面高度改變（例如按 C 叫出計分板）時會重新計算。
  function fitChoice(el) {
    const qt = el.querySelector(':scope > .q-text'), note = el.querySelector(':scope > .q-note');
    if (!qt || !el.isConnected || !el.clientHeight) return;
    qt.style.fontSize = ''; if (note) note.style.fontSize = ''; el.style.gap = '';
    const fs = (e) => parseFloat(getComputedStyle(e).fontSize);
    const cs = getComputedStyle(el);
    const room = el.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    const need = () => {
      const kids = [...el.children].filter((c) => c.offsetParent !== null);
      return kids.reduce((h, c) => h + c.offsetHeight, 0) + Math.max(0, kids.length - 1) * parseFloat(getComputedStyle(el).rowGap || 0);
    };
    const base = fs(qt), lhr = (parseFloat(getComputedStyle(qt).lineHeight) || base * 1.32) / base;
    const lines = () => qt.offsetHeight / (fs(qt) * lhr);
    let n = 0;
    while (lines() > 2.3 && fs(qt) > base * 0.72 && n++ < 60) qt.style.fontSize = (fs(qt) - 2) + 'px';
    const shrinkNote = (min) => { if (!note) return; let k = 0; while (need() > room && fs(note) > min && k++ < 40) note.style.fontSize = (fs(note) - 1) + 'px'; };
    if (need() > room && parseFloat(cs.rowGap) > 32) el.style.gap = '32px';
    shrinkNote(26);
    n = 0; while (need() > room && fs(qt) > base * 0.6 && n++ < 60) qt.style.fontSize = (fs(qt) - 2) + 'px';
    shrinkNote(22);
  }
  function watchFit(el) {
    let h = -1;
    const run = () => { if (el.clientHeight !== h) { h = el.clientHeight; fitChoice(el); } };
    run();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { h = -1; run(); });
    if (window.ResizeObserver) { if (el._fitRO) el._fitRO.disconnect(); el._fitRO = new ResizeObserver(run); el._fitRO.observe(el); }
  }

  Q.types.choice = {
    label: '選擇題',
    templates: ['A', 'B', 'C'],
    template(q) {
      if (q.template) return q.template;
      if ([q.answer].concat(q.wrong || []).some((o) => Q.hasKind(o, 'image') || Q.hasKind(o, 'anim'))) return 'C';
      const b = Q.blk(q.question);
      if (b.image || b.video || b.anim) return 'B';
      return 'A';
    },
    build(q, count, rng) {
      const n = Math.max(2, Math.min(count || 4, 1 + q.wrong.length, 6));
      const wrong = Q.shuffle(q.wrong.map((_, i) => i), rng).slice(0, n - 1);
      return Q.shuffle(['a'].concat(wrong), rng);
    },
    plan(q, ctx) {
      const n = optsOf(q, ctx).length;
      if (ctx.flow === 'stagger') return { ready: n, reveal: n + 1 };
      if (ctx.flow === 'eliminate') return { ready: 0, reveal: Math.max(1, n - 1) };
      return { ready: 0, reveal: 1 };
    },
    mount(el, q, ctx) {
      const t = this.template(q), opts = optsOf(q, ctx);
      const qb = Q.blk(q.question);
      const cols = opts.length <= 2 ? 'c2' : opts.length === 3 ? 'c3' : opts.length > 4 ? 'c3' : 'c2';
      const optHTML = (cls) => opts.map((r, k) => `
        <div class="opt ${cls}" data-oi="${r}" style="--d:${k * 70}ms">
          <span class="opt-key">${L[k]}</span>
          <span class="opt-txt">${t === 'C' ? Q.blkHTML(block(q, r), { cls: 'opt-media' }) : esc(Q.blkText(block(q, r)))}</span>
          <span class="opt-mark" aria-hidden="true"></span>
        </div>`).join('');
      el.dataset.tpl = t;
      if (t === 'B') {
        el.innerHTML = `
          <h2 class="q-text sm">${esc(qb.text || '')}</h2>
          <div class="tb-split"><div class="tb-media">${qMediaHTML(q)}</div><div class="opts stack">${optHTML('')}</div></div>
          ${q.note ? `<p class="q-note">${esc(q.note)}</p>` : ''}`;
        Q.figMount(el.querySelector('.tb-media .fig'));
        const v = el.querySelector('.tb-media video:not([loop])');
        if (v) Q.playSeg(v, v.dataset.start, v.dataset.end);
      } else if (t === 'C') {
        el.innerHTML = `
          <h2 class="q-text sm">${esc(qb.text || '')}</h2>
          <div class="opts imgs ${opts.length > 4 ? 'c3' : opts.length === 3 ? 'c3' : 'c4'}">${optHTML('img-opt')}</div>
          ${q.note ? `<p class="q-note">${esc(q.note)}</p>` : ''}`;
      } else {
        el.innerHTML = `
          <h2 class="q-text">${esc(qb.text || '')}</h2>
          <div class="opts ${cols}">${optHTML('')}</div>
          ${q.note ? `<p class="q-note">${esc(q.note)}</p>` : ''}`;
      }
      watchFit(el);
    },
    step(el, q, ctx, n, prev) {
      const p = this.plan(q, ctx), opts = optsOf(q, ctx);
      const revealed = n >= p.reveal;
      let shown = ctx.flow === 'stagger' ? Math.min(n, opts.length) : opts.length;
      if (revealed) shown = opts.length;
      const elim = ctx.flow === 'eliminate' ? elimOrder(q, ctx).slice(0, revealed ? 99 : n).map(String) : [];
      [...el.querySelectorAll('.opt')].forEach((o, k) => {
        const r = o.dataset.oi;
        o.classList.toggle('in', k < shown);
        o.classList.toggle('out', elim.includes(r) && !revealed);
        o.classList.toggle('right', revealed && r === 'a');
        o.classList.toggle('dim', revealed && r !== 'a');
      });
      el.classList.toggle('revealed', revealed);
      Q.figReveal(el.querySelector('.fig'), revealed);
      if (n === prev) return null;
      if (revealed && (prev == null || prev < p.reveal)) return 'reveal';
      if (ctx.flow === 'stagger' && n > (prev || 0) && n <= opts.length) return ['option', n - 1];
      if (ctx.flow === 'eliminate' && n > (prev || 0)) return 'eliminate';
      return null;
    },
    answer(q, ctx) { const pos = optsOf(q, ctx).indexOf('a'); return `${L[pos]}｜${Q.blkText(q.answer)}`; },
    options(q, ctx) { return optsOf(q, ctx).map((r, k) => ({ key: L[k], text: Q.blkText(block(q, r)), right: r === 'a' })); },
    describe(q, ctx, n) {
      const p = this.plan(q, ctx), len = optsOf(q, ctx).length;
      if (n >= p.reveal) return '已公布答案';
      if (ctx.flow === 'stagger') return n === 0 ? '只顯示題目，下一步出現選項 A' : n < len ? `已出現 ${n} 個選項，下一步出現選項 ${L[n]}` : '選項已全部出現，下一步公布答案';
      if (ctx.flow === 'eliminate') { const left = len - n; return left > 2 ? `剩 ${left} 個選項，下一步刪去一個錯誤選項` : '剩 2 個選項，下一步公布答案'; }
      return '題目與選項已顯示，下一步公布答案';
    },
    leave(el) { Q.stopMedia(el); if (el._fitRO) { el._fitRO.disconnect(); el._fitRO = null; } },
    replay(el) { const v = el.querySelector('.tb-media video:not([loop])'); if (v) Q.playSeg(v, v.dataset.start, v.dataset.end); }
  };
})();
