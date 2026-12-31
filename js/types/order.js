/* 題型：order 排順序（老大 2026-12-25：「画面会像选择题一样，有四个选项…各自按四个选项决定顺序」）
   版型 A：跟文字選擇題一樣的 2×2（「排順序」寫在題號旁的膠囊，老大 2026-12-26）。
   欄位："order": ["最早","第二","第三","最晚"]（依正確順序寫 4 個字串）、"orderLabel": ["1963", …]（選填，公布時顯示在選項右側）、
   "hint": "最早的先按"（選填，作答說明）、note、tip。
   畫面上 4 個選項打亂顯示 A～D：build() 回傳「第 k 格放 order 的第幾個」，存在 G.set.opts，同一場固定。
   各組順序、結果一律用「order 的第幾個」記（跟打亂方式無關）。下方作答區（說明＋已作答列／各組結果卡）高度固定，公布時版面不跳動。 */
(function () {
  const Q = window.QUIZ;
  const L = 'ABCD';
  const esc = Q.esc;
  const IDENT = '0,1,2,3';

  // 打亂顯示順序；剛好就是正確順序時往前轉一格（畫面上不能直接看到答案）
  const scramble = (rng) => { const s = Q.shuffle([0, 1, 2, 3], rng); return s.join() === IDENT ? s.slice(1).concat(s[0]) : s; };
  const optsOf = (q, ctx) => (ctx && Array.isArray(ctx.opts) && ctx.opts.length === 4 ? ctx.opts : scramble(Q.rng(Q.hash(q.id || q.question))));
  const text = (q, i) => String((q.order || [])[i] == null ? '' : q.order[i]);
  // 正確順序用畫面上的字母寫：「B → D → A → C」
  const answerKeys = (q, ctx) => { const o = optsOf(q, ctx); return [0, 1, 2, 3].map((p) => L[o.indexOf(p)]); };

  /* 計分（老大 2026-12-26：「对四个加两分，对两个加一分。只对一个跟没有对就是零分。」）
     固定分數，不分難度、不看關卡的 scoring。items＝這組依序選的 order 編號（沒按滿傳 null）。4 個位置全對 2 分；剛好對 2 個 1 分；對 1 個、0 個、沒送出 0 分 */
  const FULL = 2, PART = 1;
  function score(items) {
    const hit = items && items.length === 4 ? items.map((v, p) => v === p) : null;
    const n = hit ? hit.filter(Boolean).length : -1;
    return { n, hit, gain: n === 4 ? FULL : n === 2 ? PART : 0 };
  }
  const label = (n) => (n < 0 ? '沒送出' : n === 4 ? '全對' : `對 ${n} 個`);

  function fit(el) {
    const qt = el.querySelector(':scope > .q-text'), note = el.querySelector(':scope > .q-note');
    if (!qt || !el.isConnected || !el.clientHeight) return;
    qt.style.fontSize = ''; el.style.gap = ''; el.style.removeProperty('--od-k');
    if (note) { note.style.fontSize = ''; note.style.webkitLineClamp = ''; note.classList.remove('note-clamp'); }
    const fs = (e) => parseFloat(getComputedStyle(e).fontSize);
    // 右側標籤比欄寬長：先縮字（最小 30px），還放不下就換行；短標籤不動
    const labels = () => el.querySelectorAll('.od-label').forEach((l) => {
      l.classList.remove('wrap'); l.style.fontSize = '';
      const over = () => l.scrollWidth > l.clientWidth;
      let s = fs(l); while (over() && s > 30) l.style.fontSize = (--s) + 'px';
      if (over()) l.classList.add('wrap');
    });
    const oneLine = () => { labels(); Q.fitLines(el.querySelectorAll('.od-opts .opt-txt'), Q.OPT_MIN); };
    oneLine();
    const room = Q.bodyRoom(el), fits = () => Q.bodyNeed(el) <= room;
    const base = fs(qt), lhr = (parseFloat(getComputedStyle(qt).lineHeight) || base * 1.32) / base;
    let n = 0;
    while (qt.offsetHeight / (fs(qt) * lhr) > 2.3 && fs(qt) > base * 0.72 && n++ < 60) qt.style.fontSize = (fs(qt) - 2) + 'px';
    if (!fits()) el.style.gap = '30px';
    if (note) Q.fitNote(note, fits, { min: 26, keep: true, noClamp: true });
    // 選項、作答區一起縮（最小 72%），再不行才縮題目與說明
    let k = 1; while (!fits() && k > 0.72) { k = Math.round((k - 0.04) * 100) / 100; el.style.setProperty('--od-k', k); oneLine(); }
    n = 0; while (!fits() && fs(qt) > base * 0.55 && n++ < 60) qt.style.fontSize = (fs(qt) - 2) + 'px';
    if (note) Q.fitNote(note, fits, { min: 22, keep: true });
  }

  /* 下方作答區（js/app.js orderFoot 呼叫）：
     info＝{ chase（追分關：不顯示單題分數）, phones, revealed, teams: [{ name, color, sent }]（作答中的組）, rows: [{ name, color, items, gain, counted }]（公布結果） } */
  function foot(el, q, ctx, info) {
    const box = el.querySelector(':scope > .od-foot'); if (!box) return;
    const hint = q.hint ? `（${esc(q.hint)}）` : '';
    let html = '';
    if (!info.revealed) {
      if (!info.phones) html = `<p class="od-ask solo">排出正確順序${hint}</p>`;
      else {
        const many = info.teams.length > 4;   // 5、6 組：「已作答」改打勾，全部排在一行
        html = `<p class="od-ask">各組在手機依先後按 4 個選項${hint}</p><div class="od-chips${many ? ' many' : ''}">${info.teams.map((t) => `<span class="${t.sent ? 'ok' : ''}" style="--c:${t.color}"><em>${esc(t.name)}</em>${t.sent ? (many ? ' ✓' : ' 已作答') : ''}</span>`).join('')}</div>`;
      }
    } else if (info.rows && info.rows.length) {
      const o = optsOf(q, ctx);
      html = `<div class="od-cards" style="--n:${info.rows.length}">${info.rows.map((r) => {
        const s = score(r.items);
        const chips = [0, 1, 2, 3].map((p) => (r.items ? `<i class="${s.hit[p] ? 'hit' : ''}">${L[o.indexOf(r.items[p])]}</i>` : '<i>–</i>')).join('');
        return `<div class="od-card${s.n === 4 ? ' full' : ''}" style="--c:${r.color}"><b class="${[...String(r.name)].length > 6 ? 'long' : ''}">${esc(r.name)}</b><div class="od-chip4">${chips}</div><p><span>${label(s.n)}</span><span>${r.counted ? '已計分' : r.chase ? (s.n === 4 ? '記 1 題' : '') : '+' + r.gain}</span></p></div>`;
      }).join('')}</div>`;
    }
    if (box._h !== html) { box._h = html; box.innerHTML = html; }
  }

  Q.types.order = {
    label: '排順序',
    templates: ['A'],
    template() { return 'A'; },
    build(q, count, rng) { return scramble(rng); },
    plan(q, ctx) { return ctx && ctx.flow === 'direct' ? { ready: 0, reveal: 1 } : { ready: 1, reveal: 2 }; },
    mount(el, q, ctx) {
      const o = optsOf(q, ctx), lab = Array.isArray(q.orderLabel) && q.orderLabel.length ? q.orderLabel : null;
      el.dataset.tpl = 'A';
      el.innerHTML = `
        <h2 class="q-text sm">${esc(Q.blkText(q.question))}</h2>
        <div class="opts c2 od-opts">${o.map((i, k) => `
          <div class="opt od-opt" data-oi="${i}" style="--d:${k * 70}ms;--o:${i}">
            <span class="od-no" aria-hidden="true"><i>${i + 1}</i></span>
            <span class="opt-key">${L[k]}</span>
            <span class="opt-txt">${esc(text(q, i))}</span>
            ${lab ? `<span class="od-label">${esc(lab[i])}</span>` : ''}
          </div>`).join('')}</div>
        ${q.note ? `<p class="q-note">${esc(Q.noteShow(q))}</p>` : ''}
        <div class="od-foot"></div>`;
      el._fitKey = '';
      Q.watchFit(el, () => fit(el));
    },
    step(el, q, ctx, n, prev) {
      const p = this.plan(q, ctx), revealed = n >= p.reveal, shown = revealed || n >= p.ready;   // 第 2 下才出現 4 個選項（老大 2026-12-26）
      el.querySelectorAll('.opt').forEach((x) => x.classList.toggle('in', shown));
      el.classList.toggle('opts-off', !shown);
      el.classList.toggle('revealed', revealed);
      if (n === prev) return null;
      if (revealed && (prev == null || prev < p.reveal)) return 'reveal';
      return shown && prev != null && prev < p.ready ? ['option', 0] : null;
    },
    foot,
    full: FULL,
    part: PART,
    score,
    label,
    keys: answerKeys,
    answer(q, ctx) { return answerKeys(q, ctx).join(' → '); },
    options(q, ctx) { return optsOf(q, ctx).map((i, k) => ({ key: L[k], text: text(q, i), right: false })); },
    optsOf,
    readTexts(q) { return (q.order || []).map(String); },
    describe(q, ctx, n) { const p = this.plan(q, ctx); return n >= p.reveal ? '已公布答案' : n < p.ready ? '只顯示題目，下一步出現 4 個選項' : '題目與選項已顯示，下一步公布答案'; },
    leave(el) { if (el._fitRO) { el._fitRO.disconnect(); el._fitRO = null; } }
  };
})();
