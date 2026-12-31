/* 題型：fill 填空題（版型 F 歌詞／台詞填空）
   三種寫法：
   1. 題庫直接寫：題目用 {大括號} 標出空格，可以有好幾個；換行用 \n。
   2. mode "pick"（台詞填空）：每次出題隨機挑一段當空格，最多 10 個字。
   3. mode "all"（猜台詞）：整句都是空格，顯示字數；hints 大於 0 時是「全文背誦」，
      主持人每按一次就多顯示每一句的前幾個字。
   4. 素材卡 quote.blanks（指定空格）：core.js 把［ ］換成 {大括號} 放進 question，照寫法 1 顯示，
      不隨機挖空、不額外露字；quote 是整句。
   before／after 是前後文。
   空格：一個字一個空心圓圈（老大 2026-12-26），不再畫橫線、不標字數。
   有圖片（素材卡的猜台詞，四種寫法都一樣）：圖片放到最大，步驟＝只有圖片 →（下一步）毛玻璃字框疊在圖上
   （regions 的「文字區」／answerTextBox，沒有就放下方置中，最多約圖片高度 45%，字太多自動縮小）
   →（全文背誦的提示）→ 公布（空格填入）。
   regions 的字幕、作品名會被蓋住，公布時露出。
   兩階段提示（老大 2026-12-24）：有圖片的猜台詞題帶 stageHint（台詞開頭幾個字）或 stageBefore（前一句）。
   沒寫 hint／hintBefore 的整句猜台詞也走這條（core.js 自動露開頭字）。
   所有有圖片的猜台詞題（整句、台詞填空、指定空格）流程相同（老大 2026-12-30「1.進關>答題方式>開圖片1秒>放題目 2.倒數>蓋章 3.揭曉>播原音」）：
   進題目：作答方式進場 → 圖片 → 1 秒後字框自動出現（不用按，app.js cardHold）→（第 1 下）3、2、1、蓋章「開始搶答！」
   →（第 2 下）公布＋播原音。倒數蓋章不佔 step：step 0 字框、1 公布。
   短提示不佔步驟，是「💡 提示」按鈕的效果（老大 2026-12-31；I 鍵、主持人手機）：第 1 次露開頭字（或顯示前一句），之後一字一字往下揭，最後一個字不揭。 */
(function () {
  const Q = window.QUIZ;
  const esc = Q.esc;
  const MAX = 10;
  const braces = (q) => [...String(Q.blk(q.question).text || '').matchAll(/\{([^}]*)\}/g)].map((m) => m[1]);
  const candidates = (q) => { const c = q.segments.map((s, i) => (Q.units(s.t).length >= 2 ? i : -1)).filter((i) => i >= 0); return c.length ? c : q.segments.map((_, i) => i); };
  const pickOf = (q, ctx) => {
    const o = ctx.opts;
    if (o && q.segments[o.blank]) return o;
    const i = candidates(q).slice(-1)[0], len = Q.units(q.segments[i].t).length;
    return { blank: i, start: Math.max(0, len - MAX), len: Math.min(len, MAX) };
  };
  // 空格＝一個字一個空心圓圈（老大 2026-12-26，取代橫線與「N 字」小字）；標點照樣顯示、不算圈
  const chars = (text, base) => Q.units(text).map((c, i) => `<span class="ch${Q.quoteLen(c) ? '' : ' pu'}" data-i="${i}" style="--d:${base + i * 60}ms">${esc(c)}</span>`).join('');
  const blank = (text, k) => `<span class="blank" data-b="${k}">${chars(text, k * 250)}</span>`;
  // 兩階段提示的猜台詞
  const staged = (q) => !!q && q.type === 'fill' && !!q.image && q.mode === 'all' && !!(q.stageHint || q.stageBefore);
  Q.isStaged = staged;
  // 有圖片的台詞填空、指定空格（沒有走兩階段的）：一樣三下（老大 2026-12-30「一律三下」），作答方式不變（文字搶答，不是圖片搶答）
  const three = (q) => !!q && q.type === 'fill' && !!q.image && q.mode !== 'all' && !staged(q);
  Q.isThree = three;
  // 一字一格；標點、空白照原樣顯示、不算格
  const boxes = (text, base) => `<span class="sb">${Q.units(text).map((c, i) => (Q.quoteLen(c) ? `<i style="--d:${base + i * 60}ms"><b>${esc(c)}</b></i>` : esc(c))).join('')}</span>`;
  // 有圖片：第 0 步只有圖片，第 1 步才出現字框，之後的步驟往後挪一步
  const lead = (q) => (q.image ? 1 : 0);

  // 斷行規則（2026-12-02）：標點不放行首（黏在前一個字或空格後面）、開括號黏後面；
  // 標點之間的一小段字（6 字以內，例如「痛苦吧」）不從中間斷；較長的一段用 Intl.Segmenter 依詞語斷。
  // 每個不可斷的單位包成 <span class="lu">（white-space: nowrap），單位之間才可以換行。
  const CLOSE = /[，。、！？；：…」』）》〉】,.!?;:)\]—～~·・’”]/, OPEN = /[「『（《〈【(\[‘“]/;
  const seg = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('zh-Hant', { granularity: 'word' }) : null;
  function lineUnits(toks) {
    // toks：{ b: 空格 HTML } ／{ t: 文字 } ／{ br: true }，拆成「原子」：空格、一般字、標點、換行
    const at = [];
    toks.forEach((o) => {
      if (o.b != null || o.br) { at.push(o); return; }
      const s = String(o.t || ''); let run = '';
      const flush = () => {
        if (!run) return;
        const words = [...run].length <= 6 || !seg ? [run] : [...seg.segment(run)].map((x) => x.segment);
        words.forEach((w, k) => at.push({ w, sep: k > 0 }));
        run = '';
      };
      for (const c of s) { if (CLOSE.test(c) || OPEN.test(c) || /\s/.test(c)) { flush(); at.push({ p: c, open: OPEN.test(c), sp: /\s/.test(c) }); } else run += c; }
      flush();
    });
    // 組成單位：開括號＋（空格｜一段字）＋後面緊接的標點
    const units = []; let cur = null, pend = '';
    const close = () => { if (cur != null) units.push(`<span class="lu">${cur}</span>`); cur = null; };
    at.forEach((a) => {
      if (a.br) { close(); if (pend) { units.push(pend); pend = ''; } units.push('<br>'); return; }
      if (a.p != null) {
        if (a.sp) { close(); units.push(esc(a.p)); return; }
        if (a.open) { close(); pend += esc(a.p); return; }
        if (cur == null) cur = pend; pend = '';
        cur += esc(a.p); return;
      }
      close();
      cur = pend + (a.b != null ? a.b : esc(a.w)); pend = '';
    });
    close(); if (pend) units.push(pend);
    return units.join('');
  }

  function lineHTML(q, ctx) {
    if (q.mode === 'pick') {
      const p = pickOf(q, ctx);
      return lineUnits(q.segments.flatMap((s, i) => {
        if (i !== p.blank) return [{ t: s.t + s.p }];
        const a = Q.units(s.t);
        return [{ t: a.slice(0, p.start).join('') }, { b: blank(a.slice(p.start, p.start + p.len).join(''), 0) }, { t: a.slice(p.start + p.len).join('') + s.p }];
      }));
    }
    if (staged(q)) return lineUnits(q.segments.flatMap((s, i) => [{ b: boxes(s.t, i * 250) }, { t: s.p }]));
    if (q.mode === 'all') return lineUnits(q.segments.flatMap((s, i) => [{ b: blank(s.t, i) }, { t: s.p }]));
    let k = 0;
    return lineUnits(String(Q.blk(q.question).text || '').split(/(\{[^}]*\})/).flatMap((part) => {
      const m = /^\{([^}]*)\}$/.exec(part);
      if (m) return [{ b: blank(m[1], k++) }];
      return part.split('\n').flatMap((x, j) => (j ? [{ br: true }, { t: x }] : [{ t: x }]));
    }));
  }
  const answerText = (q, ctx) => {
    if (q.mode === 'pick') { const p = pickOf(q, ctx); return Q.units(q.segments[p.blank].t).slice(p.start, p.start + p.len).join(''); }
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
      const c = candidates(q), i = c[Math.floor(rng() * c.length)], len = Q.units(q.segments[i].t).length;
      const l = Math.min(len, MAX);
      return Object.assign({ blank: i, start: Math.floor(rng() * (len - l + 1)), len: l }, fx);
    },
    // 有圖片的猜台詞：手機主持人顯示的目前階段、下一步按鈕文字。race＝整句猜（加分就直接公布）
    // st：open＝正在開放搶答，started＝已經倒數蓋章過
    stage(q, n, st) {
      if (!staged(q) && !three(q)) return null;
      const s = st || {};
      const now = n >= 1 ? '已公布答案' : s.open ? '搶答中' : '圖片＋題目';
      const next = n >= 1 || s.started ? null : '開始倒數';
      return staged(q) ? { race: true, now, next } : { now, next };
    },
    // 💡 提示的步驟（圖片台詞題）：第 1 個＝短提示，之後一字一字往下揭（最後一個字不揭）。quote＝露到第幾個字、before＝顯示前一句
    tips(q, el) {
      const cells = el ? [...el.querySelectorAll(three(q) ? '.blank .ch:not(.pu)' : '.sb i')].map((c) => c.textContent) : [], n = cells.length;
      const first = three(q) ? (n > 1 ? Math.min(4, Math.max(1, Math.floor(n / 3))) : 0) : Math.min(n, Q.quoteLen(q.stageHint || ''));   // 短提示露幾個字：字數÷3 取整（1～4），同 Q.autoHint；只有 1 個字不露
      const before = staged(q) && !q.stageHint ? q.stageBefore : '';
      const say = (k) => `${cells.slice(0, k).join('')}（已露 ${k} 個字）`;
      const steps = [];
      if (before) steps.push({ quote: 0, before: true, text: `前一句：${before}` });
      else if (first) steps.push({ quote: first, text: say(first) });
      for (let k = first + 1; k < n; k++) steps.push({ quote: k, text: say(k) });
      return steps;
    },
    // 投影字框套用提示：露開頭 k 個字、before＝格子上方顯示前一句（公布後全部照常顯示）
    showTip(el, q, k, before) {
      const revealed = el.classList.contains('revealed'), was = el._tipSig;
      if (staged(q)) el.classList.toggle('st2', revealed || before);
      [...el.querySelectorAll(three(q) ? '.blank .ch:not(.pu)' : '.sb i')].forEach((c, i) => c.classList.toggle('hint', !revealed && i < k));
      el._tipSig = `${k}|${before}`;
      if (was != null && was !== el._tipSig) fitCard(el, el._tb);   // 多了前一句：字框重新縮字
    },
    plan(q) { if (staged(q) || three(q)) return { ready: 0, reveal: 1 }; const h = q.mode === 'all' ? q.hints || 0 : 0; return { ready: 0, reveal: lead(q) + h + 1 }; },
    mount(el, q, ctx) {
      const ans = answerText(q, ctx);
      const n = Q.quoteLen ? Q.quoteLen(ans) : [...ans].length;
      const kicker = q.ask || q.title;
      // 指定空格（素材卡 quote.blanks）：字的大小依整句長度決定
      const long = (!q.mode && q.quote ? Q.quoteLen(q.quote) : n) > 24;
      el.dataset.tpl = 'F';
      el.classList.toggle('has-img', !!q.image);
      el.classList.toggle('long', long);
      el.classList.toggle('staged', staged(q));
      const text = `
        ${kicker ? `<p class="kicker-chip"><span>${q.segments ? '❝' : '♪'}</span>${esc(kicker)}${q.mode === 'pick' && q.title ? `<small>｜${esc(q.title)}</small>` : ''}</p>` : ''}
        ${q.before && !(staged(q) && q.stageBefore) ? `<p class="ctx">${esc(q.before)}</p>` : ''}
        ${staged(q) && q.stageBefore ? `<p class="ctx stage-before">前一句：${esc(q.stageBefore)}</p>` : ''}
        <p class="lyric">${lineHTML(q, ctx)}</p>
        ${q.after ? `<p class="ctx">${esc(q.after)}</p>` : ''}
        ${q.note ? `<p class="q-note center">${esc(Q.noteShow(q))}</p>` : ''}`;
      el._fx = fxOf(q, ctx);
      // 猜台詞：整句台詞的前 2 個字一開始就顯示（台詞 6 個字以上才給）
      const pre = (root) => { if (q.mode !== 'all' || n < 6 || staged(q)) return; [...root.querySelectorAll('.blank .ch')].slice(0, 2).forEach((c) => c.classList.add('pre')); };
      if (!q.image) { el.innerHTML = text; pre(el); Q.watchFit(el, () => Q.fitBodyNote(el, el.querySelector(':scope > .q-note'))); return; }
      // 有圖片：圖片在題目標頭與進度列之間放到最大（維持比例），毛玻璃字框疊在圖上
      const tb = ((q.regions || []).find((r) => r.kind === '文字區') || {}).box || q.answerTextBox;
      el._tb = tb; el._fitRev = false;
      const pos = tb ? `left:${tb[0]}%;top:${tb[1]}%;width:${tb[2]}%;max-height:${tb[3]}%` : '';
      el.innerHTML = `<div class="f-stage"><div class="f-frame">${Q.figHTML(q.image, q.regions, { mosaic: el._fx === 'mosaic', mosBox: el._fx === 'mosaic' ? fxBox(q, 'mosaic') : null })}<div class="f-card glass${tb ? ' in-box' : ''}"${pos ? ` style="${pos}"` : ''}>${text}</div></div></div>`;
      pre(el);
      // 台詞原音：題目出現時先抓進記憶體（單關直接開玩沒走預載、連線程式不支援跳秒）；小標記放在台詞框右上角，公布後才看得到
      if (q.revealAudio) { Q.preloadOne(q.revealAudio.audio); el.querySelector('.f-card').insertAdjacentHTML('beforeend', '<span class="q-voice" aria-hidden="true">♪ 原音</span>'); }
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
      const p = this.plan(q), revealed = n >= p.reveal, o = lead(q), two = staged(q);
      el.classList.toggle('revealed', revealed);
      el.classList.toggle('card-on', revealed || two || three(q) || n >= o);   // 有圖片：第 1 步起顯示字框（猜台詞第 0 步就有，晚 1 秒由 card-wait 控制）
      Q.figReveal(el.querySelector('.fig'), revealed);
      if (q.image && (two || revealed !== !!el._fitRev)) { el._fitRev = revealed; fitCard(el, el._tb); }   // 公布後多了補充說明（或提示 2 多一行），重新縮字
      imgFx(el, q, revealed);
      if (!two && !three(q)) {   // 圖片台詞題的露字由 💡 提示控制（showTip）
        // 全文背誦：顯示每一句的前 n 個字
        el.querySelectorAll('.blank .ch').forEach((c) => c.classList.toggle('hint', !revealed && +c.dataset.i < n - o));
      }
      // 台詞原音：剛公布（從沒公布變公布）播一次；回到已公布的題不自動播（按 L 重播）；退回未公布就停
      if (q.revealAudio) {
        if (!revealed) Q.quoteStop(el);
        else if (prev != null && prev < p.reveal) Q.quotePlay(el, q, 700);
      }
      if (n === prev) return null;
      if (revealed && (prev == null || prev < p.reveal)) return 'reveal';
      if (!revealed && prev != null && n > prev) return 'option';
      return null;
    },
    // 台詞填空、指定空格：附上整句（手機主持人的答案卡用小字顯示「整句」）
    answer(q, ctx) { const a = answerText(q, ctx); return q.quote && a !== q.quote && (q.mode === 'pick' || q.image) ? `${a}（完整：${q.quote}）` : a; },
    replay(el, q) { if (el.classList.contains('revealed')) Q.quotePlay(el, q); },
    options() { return []; },
    describe(q, ctx, n, st) {
      const p = this.plan(q);
      if (n >= p.reveal) return '已公布答案';
      const o = lead(q);
      if (staged(q) || three(q)) { const s = this.stage(q, n, st); return `目前：${s.now}，下一步${s.next || '公布答案'}`; }
      if (n < o) return '只顯示圖片，下一步顯示台詞';
      n -= o;
      if (p.reveal - o > 1) return n === 0 ? '只顯示字數，下一步提示每句第 1 個字' : n < p.reveal - o - 1 ? `已提示每句前 ${n} 個字，下一步再多 1 個字` : `已提示每句前 ${n} 個字，下一步公布答案`;
      return '下一步補上空格';
    }
  };
})();
