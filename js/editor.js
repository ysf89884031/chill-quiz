/* CHILL 益智問答：範圍調整頁（editor.html）
   讀取題庫裡有圖片的素材卡與題目，在圖上拖拉調整 regions 與 focusBox，
   改完複製「修改結果」貼給 Claude 更新題庫。這一頁不會直接改到題庫檔案。 */
(function () {
  'use strict';
  const HIDE = ['字幕', '作品名', '浮水印', '台標', '標誌'];
  const KINDS = ['人物', '主體', ...HIDE];
  const FOCUS = '放大起點';
  const DRAFT = 'chill-editor-draft';
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const clone = (o) => JSON.parse(JSON.stringify(o));

  // 讀題庫用的替身：只收集原始資料
  const themes = {}, items = [];
  window.QUIZ = {
    registerTheme(t) { themes[t.key] = t; },
    addElements(key, list) {
      list.forEach((el) => el.image && items.push({ key, id: el.id, el: true, image: el.image, label: el.work || '',
        people: (el.people || []).map((p) => p.name), regions: el.regions || [], focusBox: null }));
    },
    addQuestions(key, list) {
      list.forEach((q) => {
        const b = q.question && typeof q.question === 'object' ? q.question : {};
        if (!b.image) return;
        const a = typeof q.answer === 'string' ? q.answer : (q.answer && q.answer.text) || '';
        items.push({ key, id: q.id, el: false, image: b.image, label: a, people: [], regions: q.regions || [], focusBox: q.focusBox || null });
      });
    },
  };

  const load = (src) => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.body.appendChild(s); });
  const getDraft = () => { try { return JSON.parse(localStorage.getItem(DRAFT) || '{}'); } catch (e) { return {}; } };
  const putDraft = () => { try { localStorage.setItem(DRAFT, JSON.stringify(draft)); } catch (e) { /* 無法暫存也能用 */ } };

  // 一題的框：regions 加上（題目才有的）放大起點
  const origBoxes = (it) => {
    const list = clone(it.regions).map((r) => ({ name: r.name || '', kind: r.kind, box: r.box.slice(), hide: r.hide || '' }));
    if (it.focusBox) list.push({ kind: FOCUS, box: it.focusBox.slice() });
    return list;
  };
  const toData = (boxes) => {
    const regions = boxes.filter((b) => b.kind !== FOCUS).map((b) => {
      const r = {};
      if (b.name && b.kind === '人物') r.name = b.name;
      r.kind = b.kind; r.box = b.box.map((v) => Math.round(v));
      if (HIDE.includes(b.kind) && b.hide === 'mosaic') r.hide = 'mosaic';
      return r;
    });
    const f = boxes.find((b) => b.kind === FOCUS);
    return { regions, focusBox: f ? f.box.map((v) => Math.round(v)) : null };
  };
  const sameAsOrig = (it, boxes) => {
    const a = toData(boxes), b = toData(origBoxes(it));
    return JSON.stringify(a) === JSON.stringify(b);
  };

  let draft = {}, cur = null, boxes = [], sel = -1, preview = false;

  function renderList() {
    const groups = {};
    items.forEach((it) => (groups[it.key] = groups[it.key] || []).push(it));
    const order = Object.keys(groups).sort((a, b) => ((themes[a] || {}).order || 99) - ((themes[b] || {}).order || 99));
    $('#list').innerHTML = `<h1>範圍調整</h1><p>點一題開始調整。黃點表示有修改。改完按上方「複製修改結果」，貼給 Claude。</p>` +
      order.map((k) => `<div class="grp">${esc((themes[k] || {}).name || k)}</div>` + groups[k].map((it) =>
        `<button type="button" class="item${cur === it ? ' on' : ''}${draft[it.id] ? ' changed' : ''}" data-id="${esc(it.id)}"><i></i><small>${esc(it.id)}</small><span>${esc(it.label)}</span></button>`).join('')).join('');
    const n = Object.keys(draft).length;
    $('#copy').textContent = `複製修改結果（${n} 題）`;
  }

  function open(id) {
    cur = items.find((x) => x.id === id); if (!cur) return;
    boxes = draft[id] ? clone(draft[id]) : origBoxes(cur);
    sel = -1;
    $('#title').textContent = `${cur.id}　${cur.label}`;
    ['#add', '#pv', '#revert'].forEach((s) => ($(s).disabled = false));
    $('#stage').innerHTML = `<div class="canvas${preview ? ' pv' : ''}" id="cv"><img src="${esc(cur.image)}" alt="" draggable="false"></div>`;
    const img = $('#cv img');
    const go = () => { fit(); drawBoxes(); };
    if (img.complete && img.naturalWidth) go(); else img.addEventListener('load', go, { once: true });
    renderList(); renderInsp();
  }

  // 圖片放大到可用空間（小圖也放大，方便拖拉）
  function fit() {
    const img = $('#cv img'), st = $('#stage'); if (!img || !img.naturalWidth) return;
    const aw = st.clientWidth - 40, ah = st.clientHeight - 40;
    const k = Math.min(aw / img.naturalWidth, ah / img.naturalHeight);
    img.style.width = Math.round(img.naturalWidth * k) + 'px'; img.style.height = Math.round(img.naturalHeight * k) + 'px';
  }
  const colorOf = (k) => (k === '人物' ? 'var(--c-person)' : k === '主體' ? 'var(--c-subject)' : k === FOCUS ? 'var(--c-focus)' : 'var(--c-hide)');
  function boxLabel(b) {
    if (b.kind === '人物') return b.name ? `人物：${b.name}` : '人物';
    if (HIDE.includes(b.kind)) return `${b.kind}（${b.hide === 'mosaic' ? '馬賽克' : '遮罩'}）`;
    return b.kind;
  }
  function drawBoxes() {
    const cv = $('#cv'); if (!cv) return;
    cv.querySelectorAll('.box').forEach((n) => n.remove());
    boxes.forEach((b, i) => {
      const [x, y, w, h] = b.box;
      const d = document.createElement('div');
      const hide = HIDE.includes(b.kind);
      d.className = `box${i === sel ? ' sel' : ''}${y < 8 ? ' low' : ''}${b.kind === FOCUS ? ' focus' : ''}${hide ? ` hide ${b.hide === 'mosaic' ? 'mosaic' : 'mask'}` : ''}`;
      d.dataset.i = i; d.dataset.kind = b.kind;
      d.style.cssText = `--c:${colorOf(b.kind)};left:${x}%;top:${y}%;width:${w}%;height:${h}%`;
      d.innerHTML = `<b>${esc(boxLabel(b))}</b>${hide && b.hide === 'mosaic' ? '<canvas></canvas>' : ''}` +
        ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].map((p) => `<span class="h ${p}" data-h="${p}"></span>`).join('');
      cv.appendChild(d);
    });
    if (preview) drawMosaic();
  }
  function drawMosaic() {
    const img = $('#cv img'), nw = img.naturalWidth, nh = img.naturalHeight;
    $('#cv').querySelectorAll('.box.mosaic').forEach((d) => {
      const b = boxes[+d.dataset.i], [x, y, w, h] = b.box, c = d.querySelector('canvas');
      c.width = Math.max(4, d.clientWidth); c.height = Math.max(4, d.clientHeight);
      const block = Math.max(10, c.height / 3), tw = Math.max(1, Math.round(c.width / block)), th = Math.max(1, Math.round(c.height / block));
      const off = document.createElement('canvas'); off.width = tw; off.height = th;
      off.getContext('2d').drawImage(img, (x / 100) * nw, (y / 100) * nh, (w / 100) * nw, (h / 100) * nh, 0, 0, tw, th);
      const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(off, 0, 0, tw, th, 0, 0, c.width, c.height);
    });
  }

  function renderInsp() {
    const el = $('#insp');
    if (!cur) { el.innerHTML = ''; return; }
    if (sel < 0 || !boxes[sel]) {
      el.innerHTML = `<h3>這題的範圍（${boxes.length} 個）</h3><p class="tip">點圖上的框框來調整，或按「＋ 新增範圍」。${cur.el ? '' : '品牌題可以新增「放大起點」。'}</p>`;
      return;
    }
    const b = boxes[sel], hide = HIDE.includes(b.kind);
    const kinds = KINDS.concat(!cur.el && (b.kind === FOCUS || !boxes.some((x) => x.kind === FOCUS)) ? [FOCUS] : []);
    el.innerHTML = `<h3>選取的範圍</h3>
      <label>種類 <select id="f-kind">${kinds.map((k) => `<option ${k === b.kind ? 'selected' : ''}>${k}</option>`).join('')}</select></label>
      ${b.kind === '人物' ? `<label>人物名稱 <input id="f-name" list="dl-people" value="${esc(b.name)}"></label><datalist id="dl-people">${cur.people.map((p) => `<option value="${esc(p)}">`).join('')}</datalist>` : ''}
      ${hide ? `<label>蓋法 <select id="f-hide"><option value="" ${b.hide !== 'mosaic' ? 'selected' : ''}>遮罩</option><option value="mosaic" ${b.hide === 'mosaic' ? 'selected' : ''}>馬賽克</option></select></label>` : ''}
      <div class="nums">${['左', '上', '寬', '高'].map((t, j) => `<label>${t} <input type="number" min="0" max="100" data-n="${j}" value="${Math.round(b.box[j])}"></label>`).join('')}</div>
      <button type="button" id="f-del">刪除這個範圍</button>`;
    $('#f-kind').onchange = (e) => { b.kind = e.target.value; if (!HIDE.includes(b.kind)) b.hide = ''; changed(); renderInsp(); };
    if ($('#f-name')) $('#f-name').oninput = (e) => { b.name = e.target.value.trim(); changed(false); };
    if ($('#f-hide')) $('#f-hide').onchange = (e) => { b.hide = e.target.value; changed(); };
    el.querySelectorAll('[data-n]').forEach((inp) => (inp.oninput = () => { const v = parseFloat(inp.value); if (isNaN(v)) return; b.box[+inp.dataset.n] = v; clampBox(b.box); changed(false); }));
    $('#f-del').onclick = del;
  }
  function syncNums() {
    if (sel < 0) return;
    document.querySelectorAll('#insp [data-n]').forEach((inp) => { if (document.activeElement !== inp) inp.value = Math.round(boxes[sel].box[+inp.dataset.n]); });
  }

  function clampBox(bx) {
    bx[2] = Math.min(100, Math.max(2, bx[2])); bx[3] = Math.min(100, Math.max(2, bx[3]));
    bx[0] = Math.min(100 - bx[2], Math.max(0, bx[0])); bx[1] = Math.min(100 - bx[3], Math.max(0, bx[1]));
  }
  function changed(redraw = true) {
    if (sameAsOrig(cur, boxes)) delete draft[cur.id]; else draft[cur.id] = clone(boxes);
    putDraft();
    if (redraw) drawBoxes(); else { drawBoxes(); syncNums(); }
    renderList();
  }
  function del() { if (sel < 0) return; boxes.splice(sel, 1); sel = -1; changed(); renderInsp(); }

  // 拖曳：移動或調整大小
  let drag = null;
  document.addEventListener('pointerdown', (e) => {
    const cv = $('#cv'); if (!cv || preview) return;
    const d = e.target.closest('.box');
    if (!d) { if (e.target.closest('#cv')) { sel = -1; drawBoxes(); renderInsp(); } return; }
    const i = +d.dataset.i; sel = i;
    const r = cv.getBoundingClientRect();
    drag = { i, h: e.target.dataset.h || '', x: e.clientX, y: e.clientY, w: r.width, hgt: r.height, box: boxes[i].box.slice() };
    e.preventDefault(); drawBoxes(); renderInsp();
  });
  document.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = ((e.clientX - drag.x) / drag.w) * 100, dy = ((e.clientY - drag.y) / drag.hgt) * 100;
    let [x, y, w, h] = drag.box;
    const H = drag.h;
    if (!H) { x += dx; y += dy; }
    else {
      if (H.includes('w')) { const nx = Math.min(x + w - 2, Math.max(0, x + dx)); w += x - nx; x = nx; }
      if (H.includes('e')) w = Math.min(100 - x, Math.max(2, w + dx));
      if (H.includes('n')) { const ny = Math.min(y + h - 2, Math.max(0, y + dy)); h += y - ny; y = ny; }
      if (H.includes('s')) h = Math.min(100 - y, Math.max(2, h + dy));
    }
    const bx = [x, y, w, h]; clampBox(bx);
    boxes[drag.i].box = bx;
    const d = $(`#cv .box[data-i="${drag.i}"]`);
    if (d) Object.assign(d.style, { left: bx[0] + '%', top: bx[1] + '%', width: bx[2] + '%', height: bx[3] + '%' });
    syncNums();
  });
  document.addEventListener('pointerup', () => {
    if (!drag) return;
    boxes[drag.i].box = boxes[drag.i].box.map((v) => Math.round(v));
    drag = null; changed();
  });
  document.addEventListener('keydown', (e) => {
    if (!cur || sel < 0 || e.target.matches('input, select, textarea')) return;
    const b = boxes[sel].box, k = e.key;
    const mv = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[k];
    if (mv) { e.preventDefault(); if (e.shiftKey) { b[2] += mv[0]; b[3] += mv[1]; } else { b[0] += mv[0]; b[1] += mv[1]; } clampBox(b); changed(false); }
    else if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); del(); }
    else if (k === 'Escape') { sel = -1; drawBoxes(); renderInsp(); }
  });

  $('#add').onclick = () => {
    if (!cur) return;
    boxes.push({ name: '', kind: cur.el ? '人物' : '標誌', box: [35, 35, 30, 30], hide: cur.el ? '' : 'mosaic' });
    sel = boxes.length - 1; changed(); renderInsp();
  };
  $('#pv').onclick = () => {
    preview = !preview; sel = -1;
    $('#pv').textContent = preview ? '回到調整模式' : '預覽出題畫面';
    const cv = $('#cv'); if (cv) cv.classList.toggle('pv', preview);
    drawBoxes(); renderInsp();
  };
  $('#revert').onclick = () => { if (!cur) return; delete draft[cur.id]; putDraft(); open(cur.id); };
  $('#list').addEventListener('click', (e) => { const b = e.target.closest('.item'); if (b) open(b.dataset.id); });

  function resultText() {
    const ids = Object.keys(draft);
    if (!ids.length) return '';
    return `【範圍調整】共 ${ids.length} 題\n` + ids.map((id) => {
      const it = items.find((x) => x.id === id), d = toData(draft[id]), o = { id, regions: d.regions };
      if (!it.el) o.focusBox = d.focusBox;
      return JSON.stringify(o);
    }).join('\n');
  }
  $('#copy').onclick = async () => {
    const t = resultText();
    $('#out').value = t || '還沒有修改任何題目。';
    $('#msg').textContent = '';
    $('#modal').hidden = false;
    if (!t) return;
    try { await navigator.clipboard.writeText(t); $('#msg').textContent = '✓ 已複製'; }
    catch (e) { $('#out').select(); try { document.execCommand('copy'); $('#msg').textContent = '✓ 已複製'; } catch (e2) { $('#msg').textContent = '請按「全選」後 Ctrl＋C'; } }
  };
  $('#selall').onclick = () => $('#out').select();
  $('#close').onclick = () => ($('#modal').hidden = true);
  $('#clearall').onclick = (e) => {
    const b = e.target;
    if (!b.dataset.armed) { b.dataset.armed = 1; b.textContent = '再按一次確認清除'; return; }
    delete b.dataset.armed; b.textContent = '清除所有修改';
    draft = {}; putDraft(); $('#modal').hidden = true;
    if (cur) open(cur.id); else renderList();
  };
  window.addEventListener('resize', () => { fit(); if (preview) drawMosaic(); });

  // 從 index.html 找出題庫與主題檔，依序載入
  fetch('index.html').then((r) => r.text()).then(async (html) => {
    const block = (html.match(/CONTENT:START[\s\S]*?CONTENT:END/) || [''])[0];
    const srcs = [...block.matchAll(/src="((?:themes|bank)\/[^"]+)"/g)].map((m) => m[1]);
    for (const s of srcs) await load(s);
    const saved = getDraft();
    items.forEach((it) => { if (saved[it.id] && !sameAsOrig(it, saved[it.id])) draft[it.id] = saved[it.id]; });
    renderList();
    if (items[0]) open(items[0].id);
  }).catch(() => { $('#stage').innerHTML = '<p class="empty">題庫讀取失敗，請確認網路後重新整理。</p>'; });
})();
