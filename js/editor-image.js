/* 題庫編輯頁：圖片分頁
   在圖上拖拉調整素材卡的 regions 與題目的 focusBox（放大起點），並可預覽出題時被蓋住的樣子。 */
(function () {
  'use strict';
  const { $, esc } = ED;
  const HIDE = ['字幕', '作品名', '浮水印', '台標', '標誌'];
  const TEXT = '文字區';
  const KINDS = ['人物', '主體', ...HIDE, TEXT];
  const FOCUS = '放大起點';
  let it = null, st = null, boxes = [], sel = -1, preview = false, drag = null, ansMode = false, lastUid = '';
  // 答案圖（公布時換上的圖）：只編輯它的文字區 answerTextBox
  const ansImage = () => { const q = it && it.raw; if (!q) return ''; if (q.answerImage) return q.answerImage; const a = q.answer; return a && typeof a === 'object' && a.image && q.question && a.image !== q.question.image ? a.image : ''; };

  const fromState = () => {
    if (ansMode) return st.answerTextBox ? [{ kind: TEXT, box: st.answerTextBox.slice() }] : [];
    const list = (st.regions || []).map((r) => ({ name: r.name || '', kind: r.kind, box: r.box.slice(), hide: r.hide || '' }));
    if (st.focusBox) list.push({ kind: FOCUS, box: st.focusBox.slice() });
    return list;
  };
  const toState = () => {
    if (ansMode) { const t = boxes.find((b) => b.kind === TEXT); st.answerTextBox = t ? t.box.map((v) => Math.round(v)) : null; return; }
    st.regions = boxes.filter((b) => b.kind !== FOCUS).map((b) => {
      const r = {};
      if (b.name && b.kind === '人物') r.name = b.name;
      r.kind = b.kind; r.box = b.box.map((v) => Math.round(v));
      if (HIDE.includes(b.kind) && (b.hide === 'mosaic' || b.hide === 'blur')) r.hide = b.hide;
      return r;
    });
    const f = boxes.find((b) => b.kind === FOCUS);
    st.focusBox = f ? f.box.map((v) => Math.round(v)) : null;
  };

  ED.panes.image = {
    open(item, state) {
      // 換到另一題時右欄回到最上面（同一題重畫才保留捲動位置）
      if (!lastUid || lastUid !== item.uid) $('#side').scrollTop = 0;
      lastUid = item.uid;
      it = item; st = state; st.regions = ED.tidyRegions(st.regions);
      if (!ansImage()) ansMode = false;
      boxes = fromState(); sel = -1;
      const ai = ansImage();
      $('#tools').innerHTML = `<button type="button" id="add">＋ 新增範圍</button><button type="button" id="pv">${preview ? '回到調整模式' : '預覽出題畫面'}</button>` +
        (ai ? `<button type="button" id="ansmode" class="${ansMode ? 'primary' : ''}">${ansMode ? '← 回到題目圖' : '答案圖的文字區'}</button>` : '');
      $('#add').onclick = add; $('#pv').onclick = togglePv;
      if (ai) $('#ansmode').onclick = () => { ansMode = !ansMode; ED.panes.image.open(it, st); };
      const st2 = $('#stage'); st2.className = 'stage';
      st2.innerHTML = `${ansMode ? '<p class="tip" style="text-align:center">答案圖：公布答案時換上這張圖，答案會寫在「文字區」裡</p>' : ''}<div class="canvas${preview ? ' pv' : ''}" id="cv"><img src="${esc(ansMode ? ai : it.file)}" alt="" draggable="false"></div>`;
      side(); // 先畫好右欄和上方說明，預覽圖才算得出剩下的空間
      const img = $('#cv img');
      const go = () => { fit(); draw(); requestAnimationFrame(refit); };
      if (img.complete && img.naturalWidth) go(); else img.addEventListener('load', go, { once: true });
      img.addEventListener('error', () => { st2.innerHTML = '<p class="tip">圖片讀取失敗</p>'; }, { once: true });
    },
    leave() { it = null; drag = null; },
  };

  // 預覽固定在中欄下方：寬度用滿，高度扣掉上方標題與按鈕區後放到最大
  function fit() {
    const img = $('#cv img'), s = $('#stage'), main = $('#main'); if (!img || !img.naturalWidth) return;
    const ctl = $('#ctl'), bar = $('#bar'), tip = s.querySelector('.tip');
    // 用畫面座標量：停用時 .ctl 有 filter（淡化），子元素的 offsetTop 會改成相對 .ctl，量出來是負的，按鈕區會被圖片蓋住
    const top = ctl ? ctl.getBoundingClientRect().top : 0;
    const ctlH = ctl ? [...ctl.children].reduce((m, c) => Math.max(m, c.getBoundingClientRect().bottom - top), 0) + 12 : 0;
    const le = $('#loaderr'), leH = le && !le.hidden ? le.offsetHeight : 0; // 載入失敗的提示
    const H = main.clientHeight - leH - bar.offsetHeight - Math.max(ctlH, 70) - 32 - (tip ? tip.offsetHeight + 8 : 0);
    const k = Math.min((s.clientWidth - 40) / img.naturalWidth, Math.max(160, H) / img.naturalHeight);
    img.style.width = Math.round(img.naturalWidth * k) + 'px'; img.style.height = Math.round(img.naturalHeight * k) + 'px';
  }
  const colorOf = (k) => (k === '人物' ? 'var(--c-person)' : k === '主體' ? 'var(--c-subject)' : k === FOCUS ? 'var(--c-focus)' : k === TEXT ? 'var(--c-text)' : 'var(--c-hide)');
  const label = (b) => (b.kind === '人物' ? (b.name ? `人物：${b.name}` : '人物') : HIDE.includes(b.kind) ? `${b.kind}（${b.hide === 'mosaic' ? '馬賽克' : b.hide === 'blur' ? '一直模糊' : '遮罩'}）` : b.kind);

  function draw() {
    const cv = $('#cv'); if (!cv) return;
    cv.querySelectorAll('.box').forEach((n) => n.remove());
    boxes.forEach((b, i) => {
      const [x, y, w, h] = b.box, hide = HIDE.includes(b.kind), d = document.createElement('div');
      d.className = `box${i === sel ? ' sel' : ''}${y < 8 ? ' low' : ''}${b.kind === FOCUS ? ' focus' : ''}${hide ? ` hide ${b.hide === 'mosaic' || b.hide === 'blur' ? 'mosaic' : 'mask'}` : ''}`;
      d.dataset.i = i; d.dataset.kind = b.kind;
      d.style.cssText = `--c:${colorOf(b.kind)};left:${x}%;top:${y}%;width:${w}%;height:${h}%`;
      d.innerHTML = `<b>${esc(label(b))}</b>${hide && (b.hide === 'mosaic' || b.hide === 'blur') ? '<canvas></canvas>' : ''}` +
        ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].map((p) => `<span class="h ${p}" data-h="${p}"></span>`).join('');
      cv.appendChild(d);
    });
    if (preview) mosaic();
  }
  function mosaic() {
    const img = $('#cv img'), nw = img.naturalWidth, nh = img.naturalHeight;
    $('#cv').querySelectorAll('.box.mosaic').forEach((d) => {
      const [x, y, w, h] = boxes[+d.dataset.i].box, c = d.querySelector('canvas');
      c.width = Math.max(4, d.clientWidth); c.height = Math.max(4, d.clientHeight);
      const block = Math.max(10, c.height / 3), tw = Math.max(1, Math.round(c.width / block)), th = Math.max(1, Math.round(c.height / block));
      const off = document.createElement('canvas'); off.width = tw; off.height = th;
      off.getContext('2d').drawImage(img, (x / 100) * nw, (y / 100) * nh, (w / 100) * nw, (h / 100) * nh, 0, 0, tw, th);
      const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(off, 0, 0, tw, th, 0, 0, c.width, c.height);
    });
  }

  // 側欄：選取的範圍、答案、標籤
  function side() {
    const b = boxes[sel];
    let box = '';
    if (b) {
      const hide = HIDE.includes(b.kind);
      const kinds = ansMode ? [TEXT] : KINDS.concat(!it.element && (b.kind === FOCUS || !boxes.some((x) => x.kind === FOCUS)) ? [FOCUS] : []);
      box = `<h3>選取的範圍</h3>
        <div class="fld"><b>種類</b>${ED.choiceHTML('b-kind', kinds, b.kind)}</div>
        ${b.kind === '人物' ? `<div class="fld"><b>人物名稱</b>${ED.choiceHTML('b-name', names(b), b.name, '人物名稱')}</div>` : ''}
        ${hide ? `<div class="fld"><b>蓋法</b>${ED.choiceHTML('b-hide', [['', '遮罩'], ['mosaic', '馬賽克'], ['blur', '一直模糊']], b.hide === 'mosaic' || b.hide === 'blur' ? b.hide : '')}</div>` : ''}
        <div class="nums">${['左', '上', '寬', '高'].map((t, j) => `<label>${t} <input type="number" min="0" max="100" data-n="${j}" value="${Math.round(b.box[j])}"></label>`).join('')}</div>
        <button type="button" id="b-del">刪除這個範圍</button><hr>`;
    } else box = `<p class="tip">範圍 ${boxes.length} 個。點圖上的框框可以調整種類、名稱和位置。</p><hr>`;
    const note = $('#ctl-note');
    if (note) note.innerHTML = `<p class="tip">拖曳框框移動，拉白色小方塊改大小。選取後方向鍵微調、Shift＋方向鍵改大小、Delete 刪除。</p>
        <div class="legend"><span style="--c:var(--c-person)">人物：猜人物從這裡開始拉遠</span><span style="--c:var(--c-subject)">主體：猜作品、猜招式的鏡頭範圍</span>
        <span style="--c:var(--c-hide)">遮罩：字幕、作品名、標誌等，出題時蓋住</span><span style="--c:var(--c-focus)">放大起點：放大時一開始看的地方</span><span style="--c:var(--c-text)">文字區：圖上留白處，題目和答案會寫在這裡</span></div>`;
    const keep = $('#side').scrollTop;
    $('#side').innerHTML = ED.statusHTML(it, st) + ED.imgTypeHTML(it, st) + box + '<div id="review"></div>' + ED.elementFormHTML(it, st) + ED.basicsHTML(it, st) + '<hr><div id="tags"></div>' + ED.aiHTML();
    $('#side').scrollTop = keep;
    ED.bindBasics($('#side'), st);
    ED.bindImgType($('#side'), it, st, side);
    ED.bindElement($('#side'), it, st, () => { boxes = fromState(); draw(); side(); });
    ED.review($('#review'), it, st, () => ED.tagEditor($('#tags'), 'image', st));
    ED.bindAI($('#side'));
    ED.tagEditor($('#tags'), 'image', st);
    if (!b) return;
    ED.bindChoice($('#side'), 'b-kind', (v) => { b.kind = v; if (!HIDE.includes(b.kind)) b.hide = ''; commit(); side(); });
    ED.bindChoice($('#side'), 'b-name', (v) => { b.name = v.trim(); commit(); side(); });
    ED.bindChoice($('#side'), 'b-hide', (v) => { b.hide = v; commit(); side(); });
    $('#side').querySelectorAll('[data-n]').forEach((inp) => (inp.oninput = () => { const v = parseFloat(inp.value); if (isNaN(v)) return; b.box[+inp.dataset.n] = v; clamp(b.box); commit(); }));
    $('#b-del').onclick = del;
  }
  // 人物名稱的選項：素材卡的人物＋這張圖其他框已經用過的名字
  function names(b) {
    const set = new Set(it.people.concat(boxes.filter((x) => x.kind === '人物' && x.name).map((x) => x.name)));
    if (b.name) set.add(b.name);
    return [...set];
  }
  function syncNums() {
    if (sel < 0) return;
    $('#side').querySelectorAll('[data-n]').forEach((inp) => { if (document.activeElement !== inp) inp.value = Math.round(boxes[sel].box[+inp.dataset.n]); });
  }
  function clamp(bx) {
    bx[2] = Math.min(100, Math.max(2, bx[2])); bx[3] = Math.min(100, Math.max(2, bx[3]));
    bx[0] = Math.min(100 - bx[2], Math.max(0, bx[0])); bx[1] = Math.min(100 - bx[3], Math.max(0, bx[1]));
  }
  function commit() { toState(); ED.changed(); draw(); syncNums(); }
  function del() { if (sel < 0) return; boxes.splice(sel, 1); sel = -1; commit(); side(); }
  function add() {
    if (ansMode) { if (boxes.length) return; boxes.push({ name: '', kind: TEXT, box: [5, 20, 40, 60], hide: '' }); sel = 0; commit(); side(); return; }
    boxes.push({ name: '', kind: it.element ? '人物' : '標誌', box: [35, 35, 30, 30], hide: it.element ? '' : 'mosaic' });
    sel = boxes.length - 1; commit(); side();
  }
  function togglePv() {
    preview = !preview; sel = -1;
    $('#pv').textContent = preview ? '回到調整模式' : '預覽出題畫面';
    $('#cv').classList.toggle('pv', preview); draw(); side();
  }

  document.addEventListener('pointerdown', (e) => {
    const cv = $('#cv'); if (!it || !cv || preview || !cv.contains(e.target)) return;
    const d = e.target.closest('.box');
    if (!d) { if (sel >= 0) { sel = -1; draw(); side(); } return; }
    const i = +d.dataset.i, r = cv.getBoundingClientRect(), was = sel;
    sel = i;
    drag = { i, h: e.target.dataset.h || '', x: e.clientX, y: e.clientY, w: r.width, hg: r.height, box: boxes[i].box.slice() };
    e.preventDefault(); draw(); if (was !== i) side();
  });
  document.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = ((e.clientX - drag.x) / drag.w) * 100, dy = ((e.clientY - drag.y) / drag.hg) * 100;
    let [x, y, w, h] = drag.box; const H = drag.h;
    if (!H) { x += dx; y += dy; } else {
      if (H.includes('w')) { const nx = Math.min(x + w - 2, Math.max(0, x + dx)); w += x - nx; x = nx; }
      if (H.includes('e')) w = Math.min(100 - x, Math.max(2, w + dx));
      if (H.includes('n')) { const ny = Math.min(y + h - 2, Math.max(0, y + dy)); h += y - ny; y = ny; }
      if (H.includes('s')) h = Math.min(100 - y, Math.max(2, h + dy));
    }
    const bx = [x, y, w, h]; clamp(bx); boxes[drag.i].box = bx;
    const d = $(`#cv .box[data-i="${drag.i}"]`);
    if (d) Object.assign(d.style, { left: bx[0] + '%', top: bx[1] + '%', width: bx[2] + '%', height: bx[3] + '%' });
    syncNums();
  });
  document.addEventListener('pointerup', () => {
    if (!drag) return;
    boxes[drag.i].box = boxes[drag.i].box.map((v) => Math.round(v)); drag = null; commit();
  });
  document.addEventListener('keydown', (e) => {
    if (!it || sel < 0 || e.target.matches('input, select, textarea')) return;
    const b = boxes[sel].box;
    const mv = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (mv) { e.preventDefault(); if (e.shiftKey) { b[2] += mv[0]; b[3] += mv[1]; } else { b[0] += mv[0]; b[1] += mv[1]; } clamp(b); commit(); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); del(); }
    else if (e.key === 'Escape') { sel = -1; draw(); side(); }
  });
  // 版面變動時重算預覽大小：視窗縮放、上方標題列變高（停用橫幅、字型載入後換行）
  const refit = () => { if (it && $('#cv img')) { fit(); if (preview) mosaic(); } };
  window.addEventListener('resize', refit);
  if (window.ResizeObserver) new ResizeObserver(refit).observe($('#bar'));
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(refit);
})();
