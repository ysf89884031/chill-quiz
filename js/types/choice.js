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
   - leave(el) / replay(el, q)    停止或重播影音（可省略）
   揭曉影片 "reveal": {"video", "start", "end"}：公布時先亮正確選項，約 1 秒後影片放大播放（js/media.js Q.rvPlay）
   系列 carry（ctx.carry，js/app.js carryInfo）：接續上一題的影片，左影片、右直排選項；題目時播到 stop 停住，公布時接著播到 revealStop 停住。
     上一題的影片元素由 app.js 交給 Q.carryVid（不重載、不跳秒）；沒有交接（跳題、← 回來、重新整理）時另建影片，從 from 播到 stop。
   聽歌選擇題（question 是 {"audio", "start", "end", "text"}）：上方音樂圖示與播放狀態（同問答題 G），第 2 下才開始播（不論哪種流程）；
     answer 是 {"audio", …, "text"}：公布時停題目聲音、播答案片段；L 鍵重播（公布後有答案片段就播答案片段）。 */
(function () {
  const Q = window.QUIZ;
  const L = 'ABCDEF';
  const esc = Q.esc;

  // 選項代號：'a' = 正解，數字 = 第幾個錯誤選項
  const block = (q, ref) => (ref === 'a' ? q.answer : q.wrong[ref]);
  const MAX_OPTS = 4;   // 畫面最多 4 個選項：1 對 3 錯（老大 2026-12-26）
  // 之前存下來的 5、6 個選項（進行中的比賽）也裁成 4 個：保留正解與前 3 個錯誤選項，順序不變
  const cap = (list) => { if (list.length <= MAX_OPTS) return list; let w = 0; return list.filter((r) => r === 'a' || ++w < MAX_OPTS); };
  const optsOf = (q, ctx) => cap(ctx.opts || ['a'].concat(q.wrong.slice(0, 3).map((_, i) => i)));
  // 刪去法的順序：依題號固定，最後留下正解和一個錯誤選項
  const elimOrder = (q, ctx) => Q.shuffle(optsOf(q, ctx).filter((r) => r !== 'a'), Q.rng(Q.hash(q.id)));

  const qAudio = (q) => !!Q.blk(q.question).audio;
  const ansAudio = (q) => !!Q.blk(q.answer).audio;

  function qMediaHTML(q) {
    const b = Q.blk(q.question);
    if (b.image) return Q.figHTML(b.image, q.regions);
    return Q.blkHTML(Object.assign({}, b, { text: '' }), { cls: 'tb-media-blk', noCap: true });
  }

  // 題目太長時自動縮字：題目超過 2 行就縮小字級（最多縮到 72%）；整體放不下時依序：縮小區塊間距 →
  // 說明（q-note）縮到 26px → 再縮題目 → 說明最小 22px → 仍放不下就限制說明行數（Q.fitNote，所有題型共用）。
  // 說明在公布前是透明的但已佔好位置，所以公布時版面不會跳動。版面高度改變（例如按 C 叫出計分板）時會重新計算（Q.watchFit）。
  function fitChoice(el) {
    const qt = el.querySelector(':scope > .q-text'), note = el.querySelector(':scope > .q-note');
    if (!qt || !el.isConnected || !el.clientHeight) return;
    qt.style.fontSize = ''; el.style.gap = ''; el.style.removeProperty('--pt-k');
    if (note) { note.style.fontSize = ''; note.style.webkitLineClamp = ''; note.classList.remove('note-clamp'); }
    const fs = (e) => parseFloat(getComputedStyle(e).fontSize);
    const oneLine = () => { Q.fitLines(el.querySelectorAll('.opts:not(.imgs) .opt-txt'), Q.OPT_MIN); Q.fitLines(el.querySelectorAll('.opt-cap'), 22); };
    oneLine();
    const room = Q.bodyRoom(el), need = () => Q.bodyNeed(el), fits = () => need() <= room;
    const base = fs(qt), lhr = (parseFloat(getComputedStyle(qt).lineHeight) || base * 1.32) / base;
    const lines = () => qt.offsetHeight / (fs(qt) * lhr);
    let n = 0;
    while (lines() > 2.3 && fs(qt) > base * 0.72 && n++ < 60) qt.style.fontSize = (fs(qt) - 2) + 'px';
    if (!fits() && parseFloat(getComputedStyle(el).rowGap) > 32) el.style.gap = '32px';
    if (note) Q.fitNote(note, fits, { min: 26, keep: true, noClamp: true });
    // 圖片在左、5、6 個選項在右：放不下時先縮圖片（高度是圖片撐出來的，縮選項沒有用）
    const media = el.classList.contains('many') && el.querySelector('.tb-media');
    if (media) { media.style.maxWidth = ''; let w = media.offsetWidth; while (!fits() && media.offsetHeight > 380) { w -= 24; media.style.maxWidth = w + 'px'; } }
    // 直式照片版型（乙排法）：左側欄比較窄，選項依序縮小（字、鍵、間距一起縮，最小 70%）
    if (el.classList.contains('pt') || el.classList.contains('many')) { let k = 1; while (!fits() && k > 0.65) { k = Math.round((k - 0.05) * 100) / 100; el.style.setProperty('--pt-k', k); oneLine(); } }
    n = 0; while (!fits() && fs(qt) > base * 0.6 && n++ < 60) qt.style.fontSize = (fs(qt) - 2) + 'px';
    if (note) Q.fitNote(note, fits, { min: 22, keep: true });
  }

  // 系列 carry：放進上一題交過來的影片元素（Q.carryVid），沒有就另建一支
  function mountCarry(el, cv) {
    const box = el.querySelector('.carry-media'); if (!box) return;
    const hv = Q.carryVid; Q.carryVid = null;
    if (hv && hv.getAttribute('src') === Q.url(cv.video)) {
      const fig = document.createElement('figure'); fig.className = 'blk blk-video';
      fig.appendChild(hv); box.appendChild(fig);   // 同一個工作中搬過來：影片不會停、不會重載
      hv._handed = true;
    } else {
      box.innerHTML = Q.blkHTML({ video: cv.video, muted: cv.muted, start: cv.from }, { noCap: true });
      const v = box.querySelector('video'); v._handed = false;
      const seek = () => { try { v.currentTime = cv.from; } catch (e) {} };
      if (v.readyState >= 1) seek(); else v.addEventListener('loadedmetadata', seek, { once: true });
    }
  }
  // was：上一步是否已公布（null＝剛建立畫面）
  function stepCarry(el, cv, revealed, was) {
    const v = el.querySelector('.carry-media video'); if (!v) return;
    if (was == null) {
      // 交接過來、正在播的影片：接著目前位置播（已過停點就停住）；沒在播又還沒到 from（例：← 回第 1 題再前進）就從 from 播
      if (!revealed) Q.playTo(v, cv.stop, null, v._handed && !(v.paused && v.currentTime < cv.from) ? null : cv.from);
      else if (!v._handed) { const seek = () => { try { v.currentTime = cv.revealStop; } catch (e) {} }; if (v.readyState >= 1) seek(); else v.addEventListener('loadedmetadata', seek, { once: true }); }   // ← 回到已公布：停在公布停點的畫面
      v._handed = false;
      return;
    }
    if (revealed && !was) Q.playTo(v, cv.revealStop);   // 公布：從目前位置（停點）接著播到公布停點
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
      const n = Math.max(2, Math.min(count || 4, 1 + q.wrong.length, MAX_OPTS));
      const wrong = Q.shuffle(q.wrong.map((_, i) => i), rng).slice(0, n - 1);
      return Q.shuffle(['a'].concat(wrong), rng);
    },
    plan(q, ctx) {
      const n = optsOf(q, ctx).length;
      // 聽歌選擇題：第 2 下才播聲音（和問答題聽歌題一樣），所以三種流程的起點都是第 1 步
      if (qAudio(q) && !ctx.carry) return { ready: 1, reveal: ctx.flow === 'eliminate' ? Math.max(2, n) : 2 };
      if (ctx.carry && ctx.flow !== 'eliminate') return { ready: 0, reveal: 1 };   // 系列 carry：影片滑到左邊後選項直接出現（2026-12-04 老大）
      if (ctx.flow === 'stagger') return { ready: 1, reveal: 2 };   // 先出題目 → 下一步全部選項一起出現 → 公布（2026-12-03 老大）
      if (ctx.flow === 'eliminate') return { ready: 0, reveal: Math.max(1, n - 1) };
      return { ready: 0, reveal: 1 };
    },
    mount(el, q, ctx) {
      const cv = ctx && ctx.carry;
      const t = cv ? 'B' : this.template(q), opts = optsOf(q, ctx);
      const qb = Q.blk(q.question);
      const cols = opts.length <= 2 ? 'c2' : opts.length === 3 ? 'c3' : opts.length > 4 ? 'c3 many' : 'c2';
      const optHTML = (cls) => opts.map((r, k) => `
        <div class="opt ${cls}" data-oi="${r}" style="--d:${k * 70}ms">
          <span class="opt-key">${L[k]}</span>
          <span class="opt-txt">${t === 'C' ? Q.blkHTML(block(q, r), { cls: 'opt-media', noCap: true }) : esc(Q.blkText(block(q, r)))}</span>
          ${t === 'C' && Q.blk(block(q, r)).text ? `<span class="opt-cap">${esc(Q.blk(block(q, r)).text)}</span>` : ''}
          <span class="opt-mark" aria-hidden="true"></span>
        </div>`).join('');
      el.dataset.tpl = t;
      if (t === 'B' && !cv && opts.length > 4) el.classList.add('many');   // 右側直排 5、6 個：fitChoice 依高度縮小
      if (t === 'B' && ctx && ctx.pt && !cv) {
        // 直式照片（乙排法）：照片靠右從上排到下（絕對定位，css 的 .pt-fig），左側是題目、直排選項、公布說明
        el.classList.add('pt');
        el.innerHTML = `
          <h2 class="q-text sm">${esc(qb.text || '')}</h2>
          <div class="opts stack">${optHTML('')}</div>
          ${q.note ? `<p class="q-note">${esc(Q.noteShow(q))}</p>` : ''}
          <div class="pt-fig">${qMediaHTML(q)}</div>`;
        Q.ptMount(el.querySelector('.pt-fig'));
      } else if (t === 'B') {
        el.innerHTML = `
          <h2 class="q-text sm">${esc(qb.text || '')}</h2>
          <div class="tb-split${cv ? ' carry' : ''}"><div class="tb-media${cv ? ' carry-media' : ''}">${cv ? '' : qMediaHTML(q)}</div><div class="opts stack">${optHTML('')}</div></div>
          ${q.note ? `<p class="q-note">${esc(Q.noteShow(q))}</p>` : ''}`;
        if (cv) mountCarry(el, cv);
        else {
          Q.figMount(el.querySelector('.tb-media .fig'));
          const v = el.querySelector('.tb-media video:not([loop])');
          if (v) Q.playSeg(v, v.dataset.start, v.dataset.end);
        }
      } else if (t === 'C') {
        el.innerHTML = `
          <h2 class="q-text sm">${esc(qb.text || '')}</h2>
          <div class="opts imgs ${opts.length > 4 ? 'c' + opts.length : opts.length === 3 ? 'c3' : 'c4'}">${optHTML('img-opt')}</div>
          ${q.note ? `<p class="q-note">${esc(Q.noteShow(q))}</p>` : ''}`;
      } else {
        el.innerHTML = `
          <h2 class="q-text">${esc(qb.text || '')}</h2>
          <div class="opts ${cols}">${optHTML('')}</div>
          ${q.note ? `<p class="q-note">${esc(Q.noteShow(q))}</p>` : ''}`;
      }
      // 聽歌選擇題：題目上方放音樂圖示與播放狀態
      if (qAudio(q) && !cv) { el.classList.add('has-audio'); el.insertAdjacentHTML('afterbegin', Q.gStageHTML('choice-g')); }
      Q.rvMount(el, q);   // 揭曉影片（reveal）：公布後放大播放
      Q.watchFit(el, () => fitChoice(el));
    },
    step(el, q, ctx, n, prev) {
      const p = this.plan(q, ctx), opts = optsOf(q, ctx);
      const revealed = n >= p.reveal;
      let shown = ctx.flow === 'stagger' && !ctx.carry ? (n >= 1 ? opts.length : 0) : opts.length;   // carry：選項直接出現
      if (revealed) shown = opts.length;
      const skip = qAudio(q) && !ctx.carry ? 1 : 0;   // 聽歌題第 1 步是播聲音，刪去法從第 2 步起刪
      // 聽歌選擇題：聲音真的開始播之後 1 秒才出現選項（老大 2026-12-30「音樂選擇題:素材開始播放後1秒再顯示選項」）；刪去法照舊
      const lateOpts = skip && ctx.flow !== 'eliminate';
      if (lateOpts && !revealed) {
        if (n < 1) el._optsOn = false;
        else if (prev == null) el._optsOn = true;   // 回到這題、重新整理、跳題直接到這一步：選項直接顯示
        shown = el._optsOn ? opts.length : 0;
      }
      const elim = ctx.flow === 'eliminate' ? elimOrder(q, ctx).slice(0, revealed ? 99 : Math.max(0, n - skip)).map(String) : [];
      [...el.querySelectorAll('.opt')].forEach((o, k) => {
        const r = o.dataset.oi;
        o.classList.toggle('in', k < shown);
        o.classList.toggle('out', elim.includes(r) && !revealed);
        o.classList.toggle('right', revealed && r === 'a');
        o.classList.toggle('dim', revealed && r !== 'a');
      });
      el.classList.toggle('revealed', revealed);
      // 圖片選項：公布時每張圖下方才出現名稱（題目時只看圖），版面變高 → 重新縮字，不壓到進度條
      if (el.dataset.tpl === 'C' && revealed !== !!el._capOn) { el._capOn = revealed; requestAnimationFrame(() => fitChoice(el)); }
      Q.figReveal(el.querySelector('.fig'), revealed);
      if (ctx.carry) stepCarry(el, ctx.carry, revealed, prev == null ? null : prev >= p.reveal);
      else if (!revealed) Q.rvStop(el);
      else if (prev != null && prev < p.reveal) Q.rvPlay(el, q, 1000);   // 先亮正確選項，約 1 秒後放大播放揭曉影片
      if (skip && prev === 0 && n >= 1 && !revealed) {   // 第 2 下開始播題目聲音
        Q.playQAudio(el, q);
        if (lateOpts && !el._optsOn) {
          const gen = (el._optGen = (el._optGen || 0) + 1), a = el._audio;
          const show = () => {
            if (el._optGen !== gen || !el.isConnected || el.classList.contains('revealed')) return;
            el._optsOn = true;
            el.querySelectorAll('.opt').forEach((o, k) => o.classList.toggle('in', k < opts.length));
            if (Q.sound) Q.sound.play('option', 0);
          };
          const later = () => setTimeout(show, 1000);
          if (!a) later();
          else if (!a.paused && a.currentTime > 0) later();
          else { let done = false; const go = () => { if (done) return; done = true; later(); }; a.addEventListener('playing', go, { once: true }); setTimeout(go, 4000); }   // 聲音一直沒開始（載入失敗）：最多 4 秒後照樣出選項
        }
      }
      if (ansAudio(q) && revealed && prev != null && prev < p.reveal) Q.playQAudio(el, q, true);   // 公布：停題目聲音、播答案片段
      if (n === prev) return null;
      if (revealed && (prev == null || prev < p.reveal)) return 'reveal';
      if (ctx.flow === 'stagger' && !ctx.carry && n === 1 && (prev || 0) < 1 && !lateOpts) return ['option', 0];
      if (ctx.flow === 'eliminate' && n > (prev || 0) && n > skip) return 'eliminate';
      return null;
    },
    answer(q, ctx) { const pos = optsOf(q, ctx).indexOf('a'); return `${L[pos]}｜${Q.blkText(q.answer)}`; },
    options(q, ctx) { return optsOf(q, ctx).map((r, k) => ({ key: L[k], text: Q.blkText(block(q, r)), right: r === 'a' })); },
    describe(q, ctx, n) {
      const p = this.plan(q, ctx), len = optsOf(q, ctx).length;
      if (n >= p.reveal) return '已公布答案';
      if (qAudio(q) && !ctx.carry && n === 0) return ctx.flow === 'eliminate' ? '題目與選項已顯示，下一步開始播放聲音' : `只顯示題目，下一步播放聲音，開始播 1 秒後出現 ${len} 個選項`;
      if (qAudio(q) && !ctx.carry && ctx.flow !== 'eliminate') return '聲音已開始播放（按 L 重播），下一步公布答案';
      if (ctx.flow === 'stagger' && !ctx.carry) return n === 0 ? `只顯示題目，下一步出現全部 ${len} 個選項` : '選項已全部出現，下一步公布答案';
      if (ctx.flow === 'eliminate') { const left = len - Math.max(0, n - (qAudio(q) && !ctx.carry ? 1 : 0)); return left > 2 ? `剩 ${left} 個選項，下一步刪去一個錯誤選項` : '剩 2 個選項，下一步公布答案'; }
      return '題目與選項已顯示，下一步公布答案';
    },
    leave(el) { Q.stopMedia(el); [el._audio, el._ansAudio].forEach((a) => { if (a) { try { a.pause(); } catch (e) {} } }); if (el._fitRO) { el._fitRO.disconnect(); el._fitRO = null; } },
    replay(el, q, ctx) {
      const cv = ctx && ctx.carry, cvid = el.querySelector('.carry-media video');
      if (cv && cvid) {   // 公布前：從 from 播到 stop；公布後：從 stop 播到 revealStop
        if (el.classList.contains('revealed')) Q.playTo(cvid, cv.revealStop, null, cv.stop); else Q.playTo(cvid, cv.stop, null, cv.from);
        return;
      }
      if (el.classList.contains('revealed') && Q.rvPlay(el, q, 0)) return;
      // 聽歌題：公布後有答案片段就播答案片段，否則播題目聲音
      if (el.classList.contains('revealed') && ansAudio(q)) return Q.playQAudio(el, q, true);
      if (qAudio(q)) return Q.playQAudio(el, q);
      const v = el.querySelector('.tb-media video:not([loop])'); if (v) Q.playSeg(v, v.dataset.start, v.dataset.end);
    }
  };
})();
