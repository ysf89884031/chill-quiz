/* 題庫編輯頁：圖片分頁（2026-12-19 新版，老大看過樣本說「改」）
   資料來源 bank/materials.json（js/editor.js 的 QUIZ.addMaterials 建成 ED.items，item.mat＝true）；一張素材卡一個項目。
   儲存、匯出【編輯結果】沿用 js/editor.js 的草稿機制（自動暫存、只存這台電腦）：
   匯出每筆＝{"mid", 老大改過的欄位, "action"}，action＝送審查／不採用／回未審；特效用 effect（無特效／馬賽克／放大縮小）＋zoom（[左,上,寬,高]）。
   左欄：未審查、已核准（先分圖片類型）、不採用，都依作品排序；右欄一格一行；中欄是圖片（放大縮小在這裡拉起點框）與「預覽出題畫面」。
   非素材卡（舊格式題）不再列在這個分頁，萬一被打開才沿用 js/editor-image.js。 */
(function () {
  'use strict';
  if (!window.ED || !ED.panes || !ED.panes.image) return;
  const { $, esc } = ED;
  const OLD = ED.panes.image;
  const DOMAINS = ['生活', '科學自然', '人文歷史', '語文', '社會財經', '品牌', '影視動漫', '音樂', '運動'];
  const TYPES = ['實拍', '影視', '動畫', 'logo'], KINDS = ['人物', '場景', '商標', '招式', '物品', '台詞'], EFFECTS = ['無特效', '馬賽克', '放大縮小'];
  const SK = 'chill-editor-sections';
  const mats = () => ED.items.filter((x) => x.mat);
  const stOf = (x) => (x === ED.cur && ED.state ? ED.state : ED.stateOf(x));
  const nameOf = (x, s) => [s.work, s.kind, s.subject].filter(Boolean).join('｜') || x.id;
  const sentOf = (x, s) => !!((s.submit && !ED.wasSent(x.uid)) || x.orig.sent); // 已送出的送審查不再顯示「已送審」（老大 12-21）
  const cmp = (a, b) => (a.s.work || '').localeCompare(b.s.work || '', 'zh-Hant') || (a.s.subject || '').localeCompare(b.s.subject || '', 'zh-Hant') || a.x.id.localeCompare(b.x.id);
  const rowsOf = () => mats().map((x) => { const s = stOf(x); return { x, s, name: nameOf(x, s), sent: sentOf(x, s) }; }).sort(cmp);
  ED.imgTabText = () => { const r = rowsOf(); return `${r.length}・未審查 ${r.filter((q) => q.s.state === '未審查').length}`; };

  /* ================= 左欄 ================= */
  let curSec = null;
  ED.imgList = () => {
    ED.view = 'edit';
    const bar = $('#lbar');
    // 左欄最上方搜尋框（老大 12-21）：比對名稱與素材編號；有字時符合的分組全部展開
    if (bar.dataset.tab !== 'img3' || !$('#lq')) { bar.dataset.tab = 'img3'; bar.dataset.by = ''; bar.dataset.cf = ''; bar.innerHTML = '<input type="search" id="lq" class="lq" placeholder="搜尋名稱或素材編號">'; const q = $('#lq'); ED.lq = ''; q.value = ''; q.oninput = () => { ED.lq = q.value; ED.renderList(); }; }
    const qq = (ED.lq || '').trim().toLowerCase();
    const rows = rowsOf().filter((r) => !qq || (r.name + ' ' + r.x.id).toLowerCase().includes(qq)), secs = ED.store.get(SK, {});
    const sec = (id, name, n, body, cls, def, has) => {
      const open = qq ? n > 0 : has && ED._opening ? (secs[id] = true) : id in secs ? secs[id] : def;
      return `<button type="button" class="sec-h ${cls || ''}" data-sec="${esc(id)}"><span class="ar">${open ? '▾' : '▸'}</span><span class="nm">${esc(name)}</span><span class="cnt">${n}</span></button>` + (open ? body() : '');
    };
    const row = (r, cls) => `<button type="button" class="item i2row${cls || ''}${ED.cur === r.x ? ' on' : ''}${ED.draft[r.x.uid] ? ' changed' : ''}" data-uid="${esc(r.x.uid)}"><i></i><span class="lb">${esc(r.name)}${r.s.state === '未審查' && r.sent ? '<em class="i2t sent">已送審</em>' : ''}</span></button>`;
    const has = (arr) => arr.some((r) => r.x === ED.cur);
    const by = (st) => rows.filter((r) => r.s.state === st);
    const un = by('未審查'), ap = by('已核准'), no = by('不採用');
    const apBody = () => TYPES.concat(['其他']).map((t) => {
      const sub = ap.filter((r) => (r.s.imgType || '其他') === t); if (!sub.length) return '';
      return sec('img3:已核准|' + t, t, sub.length, () => sub.map((r) => row(r, ' in2')).join(''), 'i2k', false, has(sub));
    }).join('');
    $('#list').innerHTML = sec('img3:未審查', '未審查', un.length, () => un.map((r) => row(r)).join('') || '<p class="empty">沒有項目</p>', '', true, has(un))
      + sec('img3:已核准', '已核准', ap.length, apBody, '', false, has(ap))
      + sec('img3:不採用', '不採用', no.length, () => no.map((r) => row(r)).join('') || '<p class="empty">沒有項目</p>', '', false, has(no));
    ED.store.set(SK, secs); curSec = null;
  };

  /* ================= 中欄＋右欄 ================= */
  let it = null, st = null, zbox = null, sel = false, drag = null, usingOld = false, lastUid = '';
  const W = (fn) => { ED.patchItem(it, fn); };
  const effectOf = () => st.effect || '無特效';
  const boxOf = () => (effectOf() === '放大縮小' && Array.isArray(st.zoom) ? st.zoom.slice() : null);
  const setZoom = (b) => { st.zoom = b ? b.map((v) => Math.round(v)) : null; };

  ED.panes.image = {
    open(item, state) {
      if (!item.mat) { usingOld = true; document.body.classList.remove('img2-on'); it = null; return OLD.open(item, state); }
      usingOld = false; document.body.classList.add('img2-on');
      if (lastUid !== item.uid) { const sd = $('#side'); if (sd) sd.scrollTop = 0; }
      lastUid = item.uid; it = item; st = state; sel = false; closePv();
      const h2 = $('#bar h2'); if (h2) { h2.textContent = nameOf(it, st); const m = document.createElement('small'); m.className = 'i3mid'; m.textContent = '　' + it.id; h2.appendChild(m); }
      $('#tools').innerHTML = '<button type="button" id="pv">▶ 預覽出題畫面</button><button type="button" id="zratio" hidden title="起點框改成和原圖一樣的長寬比例（中心與面積不變）">改成原圖比例</button>';
      $('#pv').onclick = openPv; $('#zratio').onclick = toRatio;
      const stg = $('#stage'); stg.className = 'stage';
      const img2 = it.raw && it.raw.image2; // 一組兩張（題目 LOGO＋答案產品圖）：同一頁並排顯示（老大 12-21）
      stg.innerHTML = img2
        ? `<div class="imgwrap pair"><div class="pfig"><span class="ptag q">題目</span><div class="canvas" id="cv"><img src="${esc(it.file)}" alt="" draggable="false"></div></div><div class="pfig"><span class="ptag a">答案</span><img class="ans2" id="ans2" src="${esc(img2)}" alt="" draggable="false"></div></div>`
        : `<div class="imgwrap"><div class="canvas" id="cv"><img src="${esc(it.file)}" alt="" draggable="false"></div></div>`;
      side(); note();
      const img = $('#cv img');
      const go = () => { ED.zoom.seed(it.file, img.naturalWidth / img.naturalHeight); fit(); draw(); requestAnimationFrame(refit); const c = $('#cv'); if (c) c.dataset.ready = '1'; };
      if (img.complete && img.naturalWidth) go(); else img.addEventListener('load', go, { once: true });
      img.addEventListener('error', () => { stg.innerHTML = '<p class="tip">圖片讀取失敗</p>'; }, { once: true });
    },
    leave() {
      if (usingOld) { usingOld = false; OLD.leave(); }
      it = null; zbox = null; drag = null; closePv(); document.body.classList.remove('img2-on');
    },
  };
  function note() {
    const n = $('#ctl-note'); if (!n) return;
    n.innerHTML = `<p class="tip">${boxOf() ? '拖曳黃色虛線框移動、拉白色方塊改大小（固定原圖比例）；選取後方向鍵微調、Shift＋方向鍵改大小。' : ''}</p>`;
  }
  function fit() {
    const img = $('#cv img'), s = $('#stage'), main = $('#main'); if (!img || !img.naturalWidth) return;
    const ctl = $('#ctl'), bar = $('#bar'), top = ctl ? ctl.getBoundingClientRect().top : 0;
    const ctlH = ctl ? [...ctl.children].reduce((m, c) => Math.max(m, c.getBoundingClientRect().bottom - top), 0) + 12 : 0;
    const le = $('#loaderr'), leH = le && !le.hidden ? le.offsetHeight : 0;
    const H = main.clientHeight - leH - bar.offsetHeight - Math.max(ctlH, 70) - 32;
    const a2 = $('#ans2'), W = a2 ? (s.clientWidth - 80) / 2 : s.clientWidth - 40, Hh = Math.max(160, H) - (a2 ? 34 : 0);
    const k = Math.min(Math.min(1000, W) / img.naturalWidth, Hh / img.naturalHeight);
    img.style.width = Math.round(img.naturalWidth * k) + 'px'; img.style.height = Math.round(img.naturalHeight * k) + 'px';
    if (a2 && a2.naturalWidth) { const k2 = Math.min(W / a2.naturalWidth, Hh / a2.naturalHeight); a2.style.width = Math.round(a2.naturalWidth * k2) + 'px'; a2.style.height = Math.round(a2.naturalHeight * k2) + 'px'; }
    else if (a2) a2.addEventListener('load', refit, { once: true });
  }
  const refit = () => { if (it && $('#cv img')) fit(); };
  window.addEventListener('resize', refit);
  if (window.ResizeObserver) new ResizeObserver(refit).observe($('#bar'));

  function draw() {
    const cv = $('#cv'); if (!cv) return;
    cv.querySelectorAll('.box, .zstep').forEach((n) => n.remove());
    const b = zbox || boxOf(), zr = $('#zratio'); if (zr) zr.hidden = !boxOf() || !!pvEl; // 預覽中不給按（按了畫面看不到改了什麼）
    if (!boxOf()) return;
    const img = $('#cv img');
    if (img && img.naturalWidth) ED.zoom.drawSteps(cv, b, img.naturalWidth / img.naturalHeight, 2);
    const [x, y, w, h] = b, d = document.createElement('div');
    d.className = `box focus zoomb${sel ? ' sel' : ''}${y < 8 ? ' low' : ''}`; d.dataset.i = '0';
    d.style.cssText = `--c:var(--c-focus);left:${x}%;top:${y}%;width:${w}%;height:${h}%`;
    d.innerHTML = '<b>放大起點</b>' + ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].map((p) => `<span class="h ${p}" data-h="${p}"></span>`).join('');
    cv.appendChild(d); ED.zoom.placeLabels(cv);
  }
  const clamp = (bx) => {
    bx[2] = Math.min(100, Math.max(2, bx[2])); bx[3] = Math.min(100, Math.max(2, bx[3]));
    bx[0] = Math.min(100 - bx[2], Math.max(0, bx[0])); bx[1] = Math.min(100 - bx[3], Math.max(0, bx[1]));
  };
  const commitBox = (b) => { zbox = null; W(() => setZoom(b)); draw(); };
  function toRatio() { const im = $('#cv img'), b = boxOf(); if (!b || !im || !im.naturalWidth) return; commitBox(ED.zoom.ratioBox(b, im.naturalWidth / im.naturalHeight)); }
  document.addEventListener('pointerdown', (e) => {
    const cv = $('#cv'); if (!it || usingOld || !cv || !cv.contains(e.target)) return;
    const d = e.target.closest('.box[data-i]'), b = boxOf();
    if (!d || !b) { if (sel) { sel = false; draw(); } return; }
    const r = cv.getBoundingClientRect();
    sel = true; drag = { h: e.target.dataset.h || '', x: e.clientX, y: e.clientY, w: r.width, hg: r.height, box: b.slice(), moved: false };
    e.preventDefault(); draw();
  });
  document.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = ((e.clientX - drag.x) / drag.w) * 100, dy = ((e.clientY - drag.y) / drag.hg) * 100;
    if (!drag.moved && Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) < 3) return;
    drag.moved = true;
    let [x, y, w, h] = drag.box;
    if (!drag.h) { x += dx; y += dy; } else [x, y, w, h] = ED.zoom.resizeLocked(drag.box, drag.h, dx, dy);
    const bx = [x, y, w, h]; clamp(bx); zbox = bx;
    const d = $('#cv .box'); if (d) Object.assign(d.style, { left: bx[0] + '%', top: bx[1] + '%', width: bx[2] + '%', height: bx[3] + '%' });
    const im = $('#cv img'); if (im && im.naturalWidth) ED.zoom.drawSteps($('#cv'), bx, im.naturalWidth / im.naturalHeight, 2);
  });
  document.addEventListener('pointerup', () => {
    if (!drag) return;
    const g = drag; drag = null;
    if (!g.moved || !zbox) { zbox = null; return; }
    commitBox(zbox);
  });
  document.addEventListener('keydown', (e) => {
    if (pvEl && e.key === 'Escape') { closePv(); return; }
    const b = it && st ? boxOf() : null; // 還沒開過圖片卡（st 是 null）時，在別的分頁打字不能出錯
    if (!it || usingOld || !b || !sel || e.target.matches('input, select, textarea')) return;
    const mv = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (mv) { e.preventDefault(); let n = b.slice(); if (e.shiftKey) n = ED.zoom.growLocked(n, mv[0] + mv[1]); else { n[0] += mv[0]; n[1] += mv[1]; } clamp(n); commitBox(n); }
    else if (e.key === 'Escape') { sel = false; draw(); }
  });

  /* ---------- 預覽出題畫面：跟投影一樣的大圖，按一下切下一張，三張循環 ---------- */
  let pvEl = null, pvStep = 0;
  function closePv() { if (pvEl) { pvEl.remove(); pvEl = null; } const zr = $('#zratio'); if (zr && it) zr.hidden = !boxOf(); }
  const STEP_NM = { zoom0: '放大起點', zoom1: '縮小一段', mos0: '最模糊', mos1: '清楚一點', full: '全圖' };
  function pvFrames() {
    const eff = effectOf(), b = boxOf();
    if (eff === '放大縮小' && b) return ['zoom0', 'zoom1', 'full'];
    if (eff === '馬賽克') return ['mos0', 'mos1', 'full'];
    return ['full'];
  }
  function openPv() {
    closePv(); pvStep = 0;
    const im = $('#cv img'); if (!im || !im.naturalWidth) return;
    // 在中欄原畫面上預覽，不另開全螢幕（老大 12-21）
    const stg = $('#stage'); if (!stg) return;
    pvEl = document.createElement('div'); pvEl.id = 'i3pv';
    pvEl.innerHTML = '<div class="bar"><b class="stp" id="i3s"></b><span class="hint" id="i3h"></span><button type="button" class="x" id="i3x">✕ 回到編輯</button></div><div class="frame" id="i3f"></div><span class="n" id="i3n"></span>';
    stg.appendChild(pvEl);
    const zr = $('#zratio'); if (zr) zr.hidden = true;
    $('#i3x').onclick = (e) => { e.stopPropagation(); closePv(); };
    pvEl.onclick = () => { pvStep = (pvStep + 1) % pvFrames().length; pvDraw(); };
    pvDraw();
  }
  function pvDraw() {
    const im = $('#cv img'); if (!pvEl || !im) return;
    const r = im.naturalWidth / im.naturalHeight, fr = pvFrames(), k = fr[pvStep], f = $('#i3f');
    const aw = pvEl.clientWidth - 24, ah = pvEl.clientHeight - 70, W0 = Math.floor(Math.max(100, Math.min(aw, ah * r))), H0 = Math.round(W0 / r);
    f.style.width = W0 + 'px'; f.style.height = H0 + 'px';
    const pic = (reg) => { const s = 100 / reg.w; return `<img src="${esc(it.file)}" alt="" draggable="false" style="position:absolute;width:${s * 100}%;left:${-reg.x * s}%;top:${-reg.y * s}%">`; };
    if (k === 'full') f.innerHTML = pic({ x: 0, y: 0, w: 100 });
    else if (k === 'zoom0') { const v = ED.zoom.view(boxOf(), r); f.innerHTML = pic({ x: (-v.tx / v.s) / v.w * 100, y: (-v.ty / v.s) / v.h * 100, w: 100 / v.s }); }
    else if (k === 'zoom1') { const s1 = ED.zoom.steps(boxOf(), r, 2)[0]; f.innerHTML = pic(s1 || { x: 0, y: 0, w: 100 }); }
    else { // 馬賽克：整張，第 1 張最模糊、第 2 張清楚一點（色塊 44、22 像素，同投影）
      const blk = Math.min(k === 'mos0' ? 44 : 22, Math.max(4, Math.min(W0, H0) / 4)), cols = Math.max(1, Math.round(W0 / blk)), rows = Math.max(1, Math.round(H0 / blk)), // 跟投影 js/figure.js Q.figMosaic 第 0、1 級同樣色塊大小
        c = document.createElement('canvas'), c2 = document.createElement('canvas');
      c.width = cols; c.height = rows; c.getContext('2d').drawImage(im, 0, 0, cols, rows);
      c2.width = W0; c2.height = H0; c2.style.cssText = 'width:100%;height:100%;display:block';
      const g = c2.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(c, 0, 0, W0, H0);
      f.innerHTML = ''; f.appendChild(c2);
    }
    pvEl.dataset.step = String(pvStep + 1); pvEl.dataset.kind = k;
    $('#i3n').textContent = `${pvStep + 1}/${fr.length}`;
    $('#i3s').textContent = `第 ${pvStep + 1} 步／共 ${fr.length} 步：${STEP_NM[k]}`;
    $('#i3h').textContent = `${effectOf()}・按畫面切下一步，循環`;
  }

  /* ---------- 右欄：一格一行 ---------- */
  const chips = (key, opts, cur) => {
    const list = cur && !opts.includes(cur) ? opts.concat(cur) : opts;
    return `<div class="choice" data-fld="${key}">${list.map((o) => `<button type="button" class="${o === cur ? 'on' : ''}" data-v="${esc(o)}">${esc(o)}</button>`).join('')}</div>`;
  };
  const line = (label, body, extra) => `<div class="i3row"><span class="i3l">${label}</span><div class="i3b">${body}${extra ? `<small class="tip">${extra}</small>` : ''}</div></div>`;
  const STATE_BTNS = { 未審查: [['submit', '送審查'], ['reject', '不採用']], 已核准: [['back', '回未審'], ['reject', '不採用']], 不採用: [['back', '回未審'], ['submit', '送審查']] };
  function actHTML() {
    const cur = st.state || '未審查', sent = sentOf(it, st);
    const sb = STATE_BTNS[cur].map(([a, n]) => `<button type="button" class="act-${a}${a === 'submit' && cur === '未審查' && sent ? ' on' : ''}" data-act="${a}">${n}</button>`).join('');
    return line('動作', `<div class="choice i3st">${sb}</div>`, `目前：${cur}${cur === '未審查' && sent ? '（已送審）' : ''}`);
  }
  // 已核准的素材一有改動就自動退回未審查（js/editor.js ED.autoBack）：只重畫動作那一列，不動正在輸入的欄位
  ED.panes.image.refreshAct = () => { if (!it || usingOld) return; const r = $('#side .i3row'); if (!r) return; r.outerHTML = actHTML(); $('#side').querySelectorAll('[data-act]').forEach((b) => (b.onclick = () => act(b.dataset.act))); };
  function side() {
    const S = $('#side'), keep = S.scrollTop;
    S.innerHTML = actHTML()
      + line('領域', chips('domain', DOMAINS, st.domain || ''))
      + line('圖片類型', chips('imgType', TYPES, st.imgType || ''))
      + line('種類', chips('kind', KINDS, st.kind || ''))
      + line('作品', `<input data-txt="work" value="${esc(st.work || '')}" autocomplete="off">`)
      + line('主體', `<input data-txt="subject" value="${esc(st.subject || '')}" autocomplete="off">`)
      + line('特效框', chips('effect', EFFECTS, effectOf()), effectOf() === '放大縮小' ? '在中間圖片上拉放大起點框' : effectOf() === '馬賽克' ? '整張馬賽克，不用拉框' : '')
      + line('單獨出題', `<div class="choice"><button type="button" class="${st.solo ? 'on' : ''}" data-tg="solo">${st.solo ? '● 允許' : '○ 不允許'}</button></div>`)
      + line('作為插圖', `<div class="choice"><button type="button" class="${st.illus ? 'on' : ''}" data-tg="illus">${st.illus ? '● 允許' : '○ 不允許'}</button></div>`)
      + line('補充說明', `<textarea data-txt="note" rows="3" placeholder="洩題提醒、待修原因…">${esc(st.note || '')}</textarea>`);
    S.querySelectorAll('[data-fld]').forEach((c) => c.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-v]'); if (!b || b.classList.contains('on')) return;
      const k = c.dataset.fld, v = b.dataset.v;
      W(() => {
        if (k === 'effect') {
          st.effect = v;
          if (v === '放大縮小') { const im = $('#cv img'), r = im && im.naturalWidth ? im.naturalWidth / im.naturalHeight : 0; st.zoom = Array.isArray(it.orig.zoom) ? it.orig.zoom.slice() : r ? ED.zoom.ratioBox([30, 30, 40, 40], r) : [30, 30, 40, 40]; } else st.zoom = null;
        } else st[k] = v;
      });
      zbox = null; side(); note(); draw();
    }));
    S.querySelectorAll('[data-tg]').forEach((b) => (b.onclick = () => { W(() => { st[b.dataset.tg] = !st[b.dataset.tg]; }); side(); }));
    S.querySelectorAll('[data-txt]').forEach((n) => n.addEventListener('input', () => {
      W(() => { st[n.dataset.txt] = n.value; });
      if (n.dataset.txt !== 'note') { const h2 = $('#bar h2'); if (h2) { h2.textContent = nameOf(it, st); const m = document.createElement('small'); m.className = 'i3mid'; m.textContent = '　' + it.id; h2.appendChild(m); } }
    }));
    S.querySelectorAll('[data-act]').forEach((b) => (b.onclick = () => act(b.dataset.act)));
    S.scrollTop = keep;
  }
  // 狀態按鈕：未審查時按「送審查」「不採用」＝這一筆看完，自動跳到下一筆「未審查且沒有已送審」的素材（照左欄順序）
  function act(a) {
    const was = st.state || '未審查', order = rowsOf().filter((r) => r.s.state === '未審查'), idx = order.findIndex((r) => r.x === it), me = it;
    W(() => {
      if (a === 'submit') { st.state = '未審查'; st.submit = true; }
      else if (a === 'reject') { st.state = '不採用'; delete st.submit; }
      else { st.state = '未審查'; delete st.submit; }
    });
    if (was !== '未審查' || a === 'back') { ED.open(me.uid); return; }
    const rest = idx < 0 ? order : order.slice(idx + 1).concat(order.slice(0, idx));
    const next = rest.map((r) => r.x).find((x) => x !== me && stOf(x).state === '未審查' && !sentOf(x, stOf(x)));
    if (next) ED.open(next.uid);
    else {
      ED.close(); $('#bar').innerHTML = '<h2>未審查已經全部看完</h2>'; $('#side').innerHTML = '';
      $('#stage').innerHTML = '<p class="tip i3done">未審查已經全部看完。已按「送審查」的素材留在未審查，等偏執素材控處理。</p>'; ED.renderList();
    }
  }
})();
