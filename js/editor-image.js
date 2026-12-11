/* 題庫編輯頁：圖片分頁
   素材卡（2026-12-02 老大）：以「展示特效」分頁設定範圍——放大拉遠／滑動／馬賽克／遮罩／轉向各自有每個提問對象的範圍（fxBoxes），
   「一直蓋住」分頁編輯 regions（遮蓋＋預設範圍：人物框、預設鏡頭範圍、文字區）。
   舊的一般圖片題、新上傳圖片、答案圖文字區：照舊在圖上拖拉 regions／focusBox／answerTextBox。 */
(function () {
  'use strict';
  const { $, esc } = ED;
  const HIDE = ['字幕', '作品名', '浮水印', '台標', '標誌'];
  const hideName = (k) => (k === '標誌' ? '商標' : k); // 一直蓋住分頁的顯示名稱（資料仍存「標誌」）
  const TEXT = '文字區';
  const KINDS = ['人物', '主體', ...HIDE, TEXT];
  const FOCUS = '放大起點';
  // 特效分頁（key＝Q.SHOWS 的值）
  const TABS = [['zoom', '放大拉遠'], ['pan', '滑動'], ['mosaic', '馬賽克'], ['tiles', '遮罩'], ['rotate', '轉向'], ['cover', '一直蓋住']];
  const TAB_NAME = Object.fromEntries(TABS);
  const FXL = { zoom: '放大起點', pan: '移動範圍', mosaic: '馬賽克範圍', tiles: '遮罩範圍' };
  const FXD = {
    zoom: '放大拉遠從這個範圍開始，慢慢拉遠到整張圖。不要框太小（寬、高至少約整張圖的 1/6），最多只放大 6 倍，框太小畫面會模糊。', pan: '滑動時鏡頭在這個範圍裡移動。', mosaic: '只在這個範圍打馬賽克，範圍外一直清楚。',
    tiles: '色塊只蓋住這個範圍，逐步掀開。',
  };
  const WHOLE = ['mosaic', 'tiles']; // 沒設定時用整張圖
  const TAB_K = 'chill-editor-fxtab';
  let tab = (() => { try { return localStorage.getItem(TAB_K) || ''; } catch (e) { return ''; } })();
  let it = null, st = null, boxes = [], sel = -1, preview = false, drag = null, ansMode = false, lastUid = '';
  const fxMode = () => !!(it && it.element && !ansMode);
  // 答案圖（公布時換上的圖）：只編輯它的文字區 answerTextBox
  const ansImage = () => { const q = it && it.raw; if (!q) return ''; if (st && st.answerImage) return st.answerImage; if (st && !st.answerImage && it.orig && it.orig.answerImage) return ''; /* 草稿清掉了答案圖 */ if (q.answerImage) return q.answerImage; const a = q.answer; return a && typeof a === 'object' && a.image && q.question && a.image !== q.question.image ? a.image : ''; };

  /* ---------- 特效：哪些提問有開、對象與預設範圍 ---------- */
  const fxAsks = (fx) => ED.openAsks(it, st).filter((a) => ED.onShows(it, st, a).some((c) => ED.SHOWS[c] === fx));
  const tabOn = (k) => k === 'cover' || fxAsks(k).length > 0;
  const ensureTab = () => {
    if (TAB_NAME[tab] && tabOn(tab)) return;
    const k = TABS.find(([x]) => x !== 'cover' && x !== 'rotate' && tabOn(x));
    tab = k ? k[0] : 'cover';
  };
  // 對象：猜人物每位人物一個（key「人物:名字」），其他提問一個（key＝提問名稱，含自訂提問）
  const targets = (fx) => fxAsks(fx).filter((a) => !(fx === 'tiles' && a === '猜台詞')).flatMap( // 猜台詞的遮罩只蓋字幕，不用範圍
    (a) => (a === '猜人物'
    ? [...new Set((st.people || []).map((p) => String(p.name || '').trim()).filter(Boolean))].map((n) => ({ key: '人物:' + n, name: n, ask: a, person: n }))
    : [{ key: a, name: a, ask: a }]));
  const union = (bs) => { const x1 = Math.min(...bs.map((b) => b[0])), y1 = Math.min(...bs.map((b) => b[1])); return [x1, y1, Math.max(...bs.map((b) => b[0] + b[2])) - x1, Math.max(...bs.map((b) => b[1] + b[3])) - y1]; };
  // 和 Q.subjectBox 相同：主體框，沒有就所有人物框的聯集
  const subject = () => {
    const rs = st.regions || [], m = rs.find((r) => r.kind === '主體');
    if (m) return m.box;
    const ps = rs.filter((r) => r.kind === '人物').map((r) => r.box);
    return ps.length ? union(ps) : null;
  };
  const defBox = (fx, t) => {
    if (WHOLE.includes(fx)) return [[0, 0, 100, 100], '整張圖'];
    if (t.person) { const r = (st.regions || []).find((x) => x.kind === '人物' && x.name === t.person); if (r) return [r.box.slice(), '人物框']; }
    const s = subject(); return s ? [s.slice(), '主體框'] : [[0, 0, 100, 100], '整張圖'];
  };
  const fxSet = (fx) => ((st.fxBoxes || {})[fx]) || {};
  const textOK = () => (st.regions || []).some((r) => r.kind === TEXT) || ED.openAsks(it, st).includes('猜台詞');

  /* ---------- 資料 ⇄ 圖上的框 ---------- */
  const fromRegions = () => (st.regions || []).map((r) => ({ name: r.name || '', kind: r.kind, box: r.box.slice(), hide: r.hide || '' }));
  const toRegions = (list) => list.filter((b) => b.kind !== FOCUS && b.kind !== 'fx').map((b) => {
    const r = {};
    if (b.name && b.kind === '人物') r.name = b.name;
    r.kind = b.kind; r.box = b.box.map((v) => Math.round(v));
    if (HIDE.includes(b.kind) && (b.hide === 'mosaic' || b.hide === 'blur')) r.hide = b.hide;
    return r;
  });
  const fromState = () => {
    if (ansMode) return st.answerTextBox ? [{ kind: TEXT, box: st.answerTextBox.slice() }] : [];
    if (fxMode()) {
      if (tab === 'cover') return fromRegions();
      if (tab === 'rotate') return [];
      const set = fxSet(tab);
      return targets(tab).map((t) => { const b = set[t.key], [d, dn] = defBox(tab, t); return { kind: 'fx', t, box: (b || d).slice(), def: !b, dn }; });
    }
    const list = fromRegions();
    if (st.focusBox) list.push({ kind: FOCUS, box: st.focusBox.slice() });
    return list;
  };
  const toState = () => {
    if (ansMode) { const t = boxes.find((b) => b.kind === TEXT); st.answerTextBox = t ? t.box.map((v) => Math.round(v)) : null; return; }
    if (fxMode()) {
      if (tab === 'cover') { st.regions = toRegions(boxes); return; }
      if (tab === 'rotate') return;
      const fb = JSON.parse(JSON.stringify(st.fxBoxes || {})), cur = Object.assign({}, fb[tab] || {});
      boxes.forEach((b) => { if (b.def) delete cur[b.t.key]; else cur[b.t.key] = b.box.map((v) => Math.round(v)); });
      if (Object.keys(cur).length) fb[tab] = cur; else delete fb[tab];
      st.fxBoxes = Object.keys(fb).length ? fb : null;
      return;
    }
    st.regions = toRegions(boxes);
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
      if (fxMode()) ensureTab();
      boxes = fromState(); sel = -1;
      const ai = ansImage();
      $('#tools').innerHTML = `<button type="button" id="add">＋ 新增範圍</button><button type="button" id="pv">${preview ? '回到調整模式' : '預覽出題畫面'}</button>` +
        (ai ? `<button type="button" id="ansmode" class="${ansMode ? 'primary' : ''}">${ansMode ? '← 回到題目圖' : '答案圖的文字區'}</button>` : '');
      $('#add').onclick = add; $('#pv').onclick = togglePv;
      if (ai) $('#ansmode').onclick = () => { ansMode = !ansMode; ED.panes.image.open(it, st); };
      const st2 = $('#stage'); st2.className = 'stage';
      st2.innerHTML = `<div class="imgwrap">${ansMode ? '<p class="tip above" style="text-align:center">答案圖：公布答案時換上這張圖，答案會寫在「文字區」裡</p>' : ''}` +
        `${fxMode() ? '<div class="fxtabs above" id="fxtabs"></div>' : ''}<div class="canvas${preview ? ' pv' : ''}" id="cv"><img src="${esc(ansMode ? ai : it.file)}" alt="" draggable="false"></div></div>`;
      tabsUI(); toolsUI();
      side(); // 先畫好右欄和上方說明，預覽圖才算得出剩下的空間
      const img = $('#cv img');
      const go = () => { fit(); draw(); requestAnimationFrame(refit); };
      if (img.complete && img.naturalWidth) go(); else img.addEventListener('load', go, { once: true });
      img.addEventListener('error', () => { st2.innerHTML = '<p class="tip">圖片讀取失敗</p>'; }, { once: true });
    },
    leave() { it = null; drag = null; },
  };
  // 提問方式、人物改了：分頁可用與否、對象清單都要重算
  function refresh() {
    if (!it) return;
    if (fxMode()) ensureTab();
    const keep = sel; boxes = fromState(); sel = keep < boxes.length ? keep : -1;
    tabsUI(); toolsUI(); draw(); side(); refit();
  }
  function tabsUI() {
    const t = $('#fxtabs'); if (!t) return;
    const u = ED.showInfo(it, st), only = u.show ? ED.SHOWS[u.show] : ''; // 已指定唯一展示方式：只留這個特效和「一直蓋住」
    t.innerHTML = TABS.filter(([k]) => !only || k === 'cover' || k === only).map(([k, n]) => {
      const on = tabOn(k), cnt = k === 'cover' ? (st.regions || []).filter((r) => HIDE.includes(r.kind)).length : Object.keys(fxSet(k)).length;
      return `<button type="button" data-tab="${k}" class="${k === tab ? 'on' : ''}${on ? '' : ' off'}"${on ? '' : ' aria-disabled="true" title="這張圖沒開這個特效"'}>${esc(n)}${cnt ? `<small>${cnt}</small>` : ''}</button>`;
    }).join('');
    t.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => {
      const k = b.dataset.tab;
      if (!tabOn(k)) return ED.toast(`這張圖沒開「${TAB_NAME[k]}」這個特效（在右欄「提問方式」的展示方式開啟）`);
      tab = k; try { localStorage.setItem(TAB_K, k); } catch (e) { /* 不能存就算了 */ }
      boxes = fromState(); sel = -1; tabsUI(); toolsUI(); draw(); side(); refit();
    }));
  }
  function toolsUI() {
    const a = $('#add'); if (!a) return;
    a.hidden = fxMode() && tab !== 'cover';
    a.textContent = fxMode() ? '＋ 新增遮蓋' : '＋ 新增範圍';
  }

  // 預覽固定在中欄下方：寬度用滿，高度扣掉上方標題與按鈕區後放到最大
  function fit() {
    const img = $('#cv img'), s = $('#stage'), main = $('#main'); if (!img || !img.naturalWidth) return;
    const ctl = $('#ctl'), bar = $('#bar');
    // 用畫面座標量：停用時 .ctl 有 filter（淡化），子元素的 offsetTop 會改成相對 .ctl，量出來是負的，按鈕區會被圖片蓋住
    const top = ctl ? ctl.getBoundingClientRect().top : 0;
    const ctlH = ctl ? [...ctl.children].reduce((m, c) => Math.max(m, c.getBoundingClientRect().bottom - top), 0) + 12 : 0;
    const le = $('#loaderr'), leH = le && !le.hidden ? le.offsetHeight : 0; // 載入失敗的提示
    const above = [...s.querySelectorAll('.above')].reduce((h, n) => h + n.offsetHeight + 8, 0); // 圖片上方的說明、特效分頁
    const H = main.clientHeight - leH - bar.offsetHeight - Math.max(ctlH, 70) - 32 - above;
    const k = Math.min((s.clientWidth - 40) / img.naturalWidth, Math.max(160, H) / img.naturalHeight);
    img.style.width = Math.round(img.naturalWidth * k) + 'px'; img.style.height = Math.round(img.naturalHeight * k) + 'px';
  }
  const colorOf = (b) => (b.kind === 'fx' ? (b.t.person ? 'var(--c-person)' : 'var(--c-subject)') : b.kind === '人物' ? 'var(--c-person)' : b.kind === '主體' ? 'var(--c-subject)' : b.kind === FOCUS ? 'var(--c-focus)' : b.kind === TEXT ? 'var(--c-text)' : 'var(--c-hide)');
  const hideHow = (h) => (h === 'mosaic' ? '馬賽克' : h === 'blur' ? '一直模糊' : '遮罩');
  const label = (b) => {
    if (b.kind === 'fx') return `${FXL[tab]}：${b.t.name}${b.def ? '（預設）' : ''}`;
    if (b.kind === '人物') return b.name ? `人物：${b.name}` : '人物';
    if (HIDE.includes(b.kind)) return `${fxMode() ? hideName(b.kind) : b.kind}（${hideHow(b.hide)}）`;
    if (b.kind === '主體' && fxMode()) return '預設鏡頭範圍';
    return b.kind;
  };

  function draw() {
    const cv = $('#cv'); if (!cv) return;
    cv.querySelectorAll('.box').forEach((n) => n.remove());
    // 特效分頁：一直蓋住的範圍淡淡畫出來當參考（不能拖）
    if (fxMode() && tab !== 'cover') (st.regions || []).filter((r) => HIDE.includes(r.kind)).forEach((r) => {
      const [x, y, w, h] = r.box, d = document.createElement('div'), mz = r.hide === 'mosaic' || r.hide === 'blur';
      d.className = `box ghost hide ${mz ? 'mosaic' : 'mask'}`; d.dataset.kind = hideName(r.kind); d.dataset.b = JSON.stringify(r.box);
      d.style.cssText = `--c:var(--c-hide);left:${x}%;top:${y}%;width:${w}%;height:${h}%`;
      d.innerHTML = mz ? '<canvas></canvas>' : '';
      cv.appendChild(d);
    });
    // 預覽放大拉遠／滑動：一次只看一個對象（選取的那個，沒選就第一個），不然暗色會疊在一起
    const only = preview && (tab === 'zoom' || tab === 'pan') && fxMode() ? Math.max(0, sel) : -1;
    boxes.forEach((b, i) => {
      if (only >= 0 && i !== only) return;
      const [x, y, w, h] = b.box, hide = HIDE.includes(b.kind), d = document.createElement('div');
      let cls = `box${i === sel ? ' sel' : ''}${y < 8 ? ' low' : ''}${b.kind === FOCUS ? ' focus' : ''}${hide ? ` hide ${b.hide === 'mosaic' || b.hide === 'blur' ? 'mosaic' : 'mask'}` : ''}`;
      let kind = fxMode() && hide ? hideName(b.kind) : b.kind, cvs = hide && (b.hide === 'mosaic' || b.hide === 'blur');
      if (b.kind === 'fx') { // 預覽時照特效的樣子畫
        cls += ` fx${b.def ? ' def' : ''}` + ({ zoom: ' focus', pan: ' focus', mosaic: ' hide mosaic', tiles: ' hide mask', silhouette: ' hide sil' }[tab] || '');
        kind = tab === 'tiles' ? '遮罩' : ''; cvs = tab === 'mosaic' || tab === 'silhouette';
      }
      d.className = cls; d.dataset.i = i; d.dataset.kind = kind; d.dataset.b = JSON.stringify(b.box);
      d.style.cssText = `--c:${colorOf(b)};left:${x}%;top:${y}%;width:${w}%;height:${h}%`;
      d.innerHTML = `<b>${esc(label(b))}</b>${cvs ? '<canvas></canvas>' : ''}` +
        ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].map((p) => `<span class="h ${p}" data-h="${p}"></span>`).join('');
      cv.appendChild(d);
    });
    if (preview) mosaic();
  }
  // 預覽：馬賽克（一直模糊也用馬賽克表示）、剪影（範圍內變黑）
  function mosaic() {
    const img = $('#cv img'), nw = img.naturalWidth, nh = img.naturalHeight;
    $('#cv').querySelectorAll('.box.mosaic, .box.sil').forEach((d) => {
      const [x, y, w, h] = JSON.parse(d.dataset.b), c = d.querySelector('canvas'); if (!c) return;
      c.width = Math.max(4, d.clientWidth); c.height = Math.max(4, d.clientHeight);
      const g = c.getContext('2d');
      if (d.classList.contains('sil')) { g.filter = 'brightness(0)'; g.drawImage(img, (x / 100) * nw, (y / 100) * nh, (w / 100) * nw, (h / 100) * nh, 0, 0, c.width, c.height); return; }
      const block = Math.max(10, c.height / 3), tw = Math.max(1, Math.round(c.width / block)), th = Math.max(1, Math.round(c.height / block));
      const off = document.createElement('canvas'); off.width = tw; off.height = th;
      off.getContext('2d').drawImage(img, (x / 100) * nw, (y / 100) * nh, (w / 100) * nw, (h / 100) * nh, 0, 0, tw, th);
      g.imageSmoothingEnabled = false; g.drawImage(off, 0, 0, tw, th, 0, 0, c.width, c.height);
    });
  }

  /* ---------- 右欄：範圍清單／選取的範圍、答案、標籤 ---------- */
  const numsHTML = (b) => `<div class="nums">${['左', '上', '寬', '高'].map((t, j) => `<label>${t} <input type="number" min="0" max="100" data-n="${j}" value="${Math.round(b.box[j])}"></label>`).join('')}</div>`;
  // 一直蓋住分頁：選取的框的詳細設定（接在清單那一列下面）
  function coverDetail(b) {
    const hide = HIDE.includes(b.kind);
    return `<div class="fxdet">${hide ? `<div class="fld"><b>種類</b>${ED.choiceHTML('b-kind', HIDE.map((k) => [k, hideName(k)]), b.kind)}</div>
      <div class="fld"><b>蓋法</b>${ED.choiceHTML('b-hide', [['', '遮罩'], ['mosaic', '馬賽克'], ['blur', '一直模糊']], b.hide === 'mosaic' || b.hide === 'blur' ? b.hide : '')}</div>` : ''}
      ${b.kind === '人物' ? `<div class="fld"><b>人物名稱</b>${ED.choiceHTML('b-name', names(b), b.name, '人物名稱')}</div>` : ''}
      ${numsHTML(b)}<button type="button" id="b-del">刪除這個範圍</button></div>`;
  }
  const row = (i, name, status, ok, btn) => `<div class="fxrow${i === sel ? ' sel' : ''}"${i >= 0 ? ` data-pick="${i}"` : ''}><b>${name}</b><span class="st${ok ? ' ok' : ''}">${status}</span>${btn}</div>`;
  function coverHTML() {
    const idx = (f) => boxes.map((b, i) => [b, i]).filter(([b]) => f(b));
    const line = ([b, i], status) => row(i, esc(label(b)), status, true, '') + (i === sel ? coverDetail(b) : '');
    const hides = idx((b) => HIDE.includes(b.kind));
    const ppl = [...new Set((st.people || []).map((p) => String(p.name || '').trim()).filter(Boolean))];
    const pBoxes = idx((b) => b.kind === '人物'), subj = idx((b) => b.kind === '主體'), texts = idx((b) => b.kind === TEXT);
    const pRows = ppl.map((n) => { const f = pBoxes.find(([b]) => b.name === n); return f ? line(f, '✓ 已框') : row(-1, `人物：${esc(n)}`, '還沒框', false, `<button type="button" class="small" data-mkp="${esc(n)}">＋ 框出</button>`); })
      .concat(pBoxes.filter(([b]) => !ppl.includes(b.name)).map((f) => line(f, f[0].name ? '答案資料沒有這位' : '還沒選名字')));
    const sRows = subj.length ? subj.map((f) => line(f, '✓ 已框')) : [row(-1, '預設鏡頭範圍', pBoxes.length ? '沒框（用人物框的聯集）' : '沒框（用整張圖）', false, '<button type="button" class="small" data-mks="1">＋ 框出</button>')];
    const tRows = texts.map((f) => line(f, '✓ 已框')).concat(!texts.length && textOK() ? [row(-1, '文字區', '沒框', false, '<button type="button" class="small" data-mkt="1">＋ 框出</button>')] : []);
    return `<h3>一直蓋住</h3><p class="hint">每個特效出題時都一直蓋住（一直模糊的公布答案時也不揭開）。</p>
      <div class="fxl">${hides.map((f) => line(f, '')).join('') || '<p class="tip">沒有要蓋住的地方。</p>'}</div>
      <button type="button" id="cv-add">＋ 新增遮蓋</button>
      <h3 class="sub">預設範圍</h3><p class="hint">特效分頁沒另外框時用這裡：猜人物從人物框開始，其他提問用預設鏡頭範圍（沒框就用所有人物框的聯集）。${textOK() ? '文字區是圖上留白處，題目和答案寫在這裡。' : ''}</p>
      <div class="fxl">${pRows.concat(sRows, tRows).join('')}</div><hr>`;
  }
  function fxHTML() {
    if (tab === 'rotate') return '<h3>轉向</h3><p class="hint">轉向用整張圖，不用框。</p><hr>';
    const set = fxSet(tab), keys = boxes.map((b) => b.t.key), stale = Object.keys(set).filter((k) => !keys.includes(k));
    const nm = (b) => (b.t.person ? `猜人物：${esc(b.t.name)}` : esc(b.t.name) + (ED.isCustomAsk(st, b.t.name) ? '（自訂）' : ''));
    const small = (b) => tab === 'zoom' && !b.def && (b.box[2] < 16.7 || b.box[3] < 16.7);
    return `<h3>${esc(TAB_NAME[tab])}的範圍</h3><p class="hint">${FXD[tab]}沒另外框的用預設（虛線框）。</p>
      <div class="fxl">${boxes.map((b, i) => row(i, nm(b), b.def ? `預設（${b.dn}）` : small(b) ? '⚠ 太小，會模糊' : '✓ 已設定', !b.def && !small(b),
        b.def ? `<button type="button" class="small" data-mk="${i}">＋ 框出</button>` : `<button type="button" class="small" data-rs="${i}">恢復預設</button>`) + (i === sel ? `<div class="fxdet">${numsHTML(b)}</div>` : '')).join('') || '<p class="tip">沒有開這個特效的提問。</p>'}
      ${stale.map((k) => row(-1, esc(k.replace(/^人物:/, '猜人物：')), '目前沒出這題（已設定）', false, `<button type="button" class="small" data-rm="${esc(k)}">刪除</button>`)).join('')}</div><hr>`;
  }
  function legend() {
    const L = [], hasHide = (st.regions || []).some((r) => HIDE.includes(r.kind));
    if (!fxMode()) return `<span style="--c:var(--c-person)">人物：猜人物從這裡開始拉遠</span><span style="--c:var(--c-subject)">主體：猜作品、猜招式的鏡頭範圍</span>
        <span style="--c:var(--c-hide)">遮罩：字幕、作品名、標誌等，出題時蓋住</span><span style="--c:var(--c-focus)">放大起點：放大時一開始看的地方</span><span style="--c:var(--c-text)">文字區：圖上留白處，題目和答案會寫在這裡</span>`;
    if (tab === 'cover') {
      L.push('<span style="--c:var(--c-hide)">一直蓋住：字幕、作品名、浮水印、台標、商標</span>');
      if ((st.people || []).length || boxes.some((b) => b.kind === '人物')) L.push('<span style="--c:var(--c-person)">人物框：猜人物的預設範圍</span>');
      L.push('<span style="--c:var(--c-subject)">預設鏡頭範圍：其他提問的預設範圍</span>');
      if (textOK()) L.push('<span style="--c:var(--c-text)">文字區：題目和答案寫在這裡</span>');
    } else {
      if (tab !== 'rotate') {
        if (boxes.some((b) => b.t.person)) L.push(`<span style="--c:var(--c-person)">猜人物的${FXL[tab]}（每位人物一個）</span>`);
        if (boxes.some((b) => !b.t.person)) L.push(`<span style="--c:var(--c-subject)">其他提問的${FXL[tab]}</span>`);
        L.push('<span class="dash" style="--c:var(--muted)">虛線＝預設（沒另外框）</span>');
      }
      if (hasHide) L.push('<span class="ghost" style="--c:var(--c-hide)">淡紅＝一直蓋住（在「一直蓋住」分頁改）</span>');
    }
    return L.join('');
  }
  function side() {
    const b = boxes[sel];
    let box = '';
    if (fxMode()) box = tab === 'cover' ? coverHTML() : fxHTML();
    else if (b) {
      const hide = HIDE.includes(b.kind);
      const kinds = ansMode ? [TEXT] : KINDS.concat(!it.element && (b.kind === FOCUS || !boxes.some((x) => x.kind === FOCUS)) ? [FOCUS] : []);
      box = `<h3>選取的範圍</h3>
        <div class="fld"><b>種類</b>${ED.choiceHTML('b-kind', kinds, b.kind)}</div>
        ${b.kind === '人物' ? `<div class="fld"><b>人物名稱</b>${ED.choiceHTML('b-name', names(b), b.name, '人物名稱')}</div>` : ''}
        ${hide ? `<div class="fld"><b>蓋法</b>${ED.choiceHTML('b-hide', [['', '遮罩'], ['mosaic', '馬賽克'], ['blur', '一直模糊']], b.hide === 'mosaic' || b.hide === 'blur' ? b.hide : '')}</div>` : ''}
        ${numsHTML(b)}
        <button type="button" id="b-del">刪除這個範圍</button><hr>`;
    } else box = `<p class="tip">範圍 ${boxes.length} 個。點圖上的框框可以調整種類、名稱和位置。</p><hr>`;
    const note = $('#ctl-note');
    if (note) note.innerHTML = `<p class="tip">${fxMode() && tab === 'rotate' ? '轉向用整張圖，不用框。' : `拖曳框框移動，拉白色小方塊改大小。選取後方向鍵微調、Shift＋方向鍵改大小、Delete ${fxMode() && tab !== 'cover' ? '恢復預設' : '刪除'}。`}</p><div class="legend">${legend()}</div>`;
    const keep = $('#side').scrollTop;
    $('#side').innerHTML = rolePanel() + showPanel() + extrasPanel() + ED.statusHTML(it, st) + ED.imgTypeHTML(it, st) + box + '<div id="review"></div>' + ED.elementFormHTML(it, st) + ED.basicsHTML(it, st) + '<hr><div id="tags"></div>' + ED.aiHTML();
    $('#side').scrollTop = keep;
    const S = $('#side');
    bindPhoto(S);
    ED.bindBasics(S, st);
    ED.bindImgType(S, it, st, refresh);
    ED.bindElement(S, it, st, refresh);
    ED.review($('#review'), it, st, () => ED.tagEditor($('#tags'), 'image', st));
    ED.bindAI(S);
    ED.tagEditor($('#tags'), 'image', st);
    // 清單：點一列＝選取圖上的框
    S.querySelectorAll('[data-pick]').forEach((n) => n.addEventListener('click', (e) => { if (e.target.closest('button, input, .fxdet')) return; pick(+n.dataset.pick); }));
    S.querySelectorAll('[data-mk]').forEach((n) => (n.onclick = () => { const x = boxes[+n.dataset.mk]; x.def = false; if (x.box.join() === '0,0,100,100') x.box = [15, 15, 70, 70]; sel = +n.dataset.mk; commit(); side(); }));
    S.querySelectorAll('[data-rs]').forEach((n) => (n.onclick = () => resetBox(+n.dataset.rs)));
    S.querySelectorAll('[data-rm]').forEach((n) => (n.onclick = () => { const k = n.dataset.rm, fb = JSON.parse(JSON.stringify(st.fxBoxes || {})); if (fb[tab]) { delete fb[tab][k]; if (!Object.keys(fb[tab]).length) delete fb[tab]; } st.fxBoxes = Object.keys(fb).length ? fb : null; ED.changed(); refresh(); }));
    S.querySelectorAll('[data-mkp]').forEach((n) => (n.onclick = () => newBox({ name: n.dataset.mkp, kind: '人物', box: [35, 25, 30, 50], hide: '' })));
    S.querySelectorAll('[data-mks]').forEach((n) => (n.onclick = () => newBox({ name: '', kind: '主體', box: (subject() || [20, 20, 60, 60]).slice(), hide: '' })));
    S.querySelectorAll('[data-mkt]').forEach((n) => (n.onclick = () => newBox({ name: '', kind: TEXT, box: [5, 70, 90, 25], hide: '' })));
    const ca = $('#cv-add', S); if (ca) ca.onclick = add;
    if (!b) return;
    ED.bindChoice(S, 'b-kind', (v) => { b.kind = v; if (!HIDE.includes(b.kind)) b.hide = ''; commit(); side(); });
    ED.bindChoice(S, 'b-name', (v) => { b.name = v.trim(); commit(); side(); });
    ED.bindChoice(S, 'b-hide', (v) => { b.hide = v; commit(); side(); });
    S.querySelectorAll('[data-n]').forEach((inp) => (inp.oninput = () => { const v = parseFloat(inp.value); if (isNaN(v)) return; b.box[+inp.dataset.n] = v; clamp(b.box); const wasDef = b.def; b.def = false; commit(); if (wasDef) side(); }));
    const del0 = $('#b-del', S); if (del0) del0.onclick = del;
  }

  /* ---------- 照片性質、唯一展示方式、補充圖（2026-12-11 老大；資料欄位 imgRole／extras／shows／fxBoxes，見 docs/角色/流程/編輯頁與貼回格式.md） ---------- */
  const ROLES = [['pair', '① 題答一組'], ['same', '② 題答同一張'], ['extra', '③ 補充／插圖']];
  const ROLE_TIP = { pair: '題目一張、答案一張，一對一（例如 LOGO 題）。', same: '題目頁和答案頁用同一張圖（大部分圖片題）。', extra: '補充／插圖：只在答案頁出現，在題目的編輯頁指定；這張圖自己不出題。' };
  const SHOW_LIST = ['馬賽克', '滑動', '遮罩', '放大拉遠', '轉向'];
  const isEl = () => !!(it && it.element && it.src === 'bank');
  // 沒選過性質時自動帶入（有答案圖＝題答一組，其他＝題答同一張），但仍算「未確認」，老大按一下按鈕才寫入
  const roleOf = () => st.imgRole || (ansImage() ? 'pair' : 'same');
  const base = (f) => String(f || '').split('/').pop();
  const slot = (title, f, btns, miss) => `<div class="slot${miss ? ' miss' : ''}"><b>${title}</b>${f ? `<img src="${esc(f)}" alt="" draggable="false"><span class="fn">${esc(base(f))}</span>` : `<span class="shownote warn">還沒有${title}，請補上</span>`}<div class="btns">${btns}</div></div>`;
  function rolePanel() {
    if (!isEl()) return '';
    const role = roleOf(), ok = !!st.imgRole, ai = ansImage();
    let body = '';
    if (role === 'pair') {
      const own = st.answerImage || (it.raw && it.raw.answerImage) ? true : false; // 答案圖寫在 answerImage 欄位才能換、清除
      body = `<div class="slots">${slot('題目圖', it.file, '', false)}${slot('答案圖', ai, `<button type="button" class="small" data-ansp="1">${ai ? '換圖' : '＋ 選擇答案圖'}</button>${ai && own ? '<button type="button" class="small" data-ansx="1">清除</button>' : ''}`, !ai)}</div><p class="hint">預覽與整關試播暫時看不到這項變化</p>`;
    } else if (role === 'same' && ai) body = '<p class="shownote warn">⚠ 這張圖有答案圖，但性質是「題答同一張」；如果題目圖和答案圖不同，請改選 ①。</p>';
    else if (role === 'extra') body = '<p class="shownote warn">這張是補充圖，請到要用它的題目編輯頁指定。</p>';
    return `<div class="imgsec" id="rolebox"><h3>照片性質<span class="rolest ${ok ? 'ok' : 'no'}">${ok ? '已確認' : '未確認'}</span></h3>
      <div class="choice big" data-choice="imgrole">${ROLES.map(([v, l]) => `<button type="button" class="${v === role ? 'on' : ''}${!ok && v === role ? ' auto' : ''}" data-v="${v}">${l}</button>`).join('')}</div>
      <p class="hint">${ok ? '' : '依資料先預選（虛線框），按一下按鈕才算確認。'}${esc(ROLE_TIP[role])}</p>${body}</div><hr>`;
  }
  function showPanel() {
    if (!isEl()) return '';
    if (roleOf() === 'extra') return '<div class="imgsec"><h3>題目頁展示方式</h3><p class="hint">補充圖不在題目頁出現，不用指定展示方式。</p></div><hr>';
    const u = ED.showInfo(it, st);
    const chip = u.kind === 'one' ? '<span class="rolest ok">已指定</span>' : u.kind === 'multi' ? '<span class="rolest no">⚠ 多種</span>' : u.kind === 'closed' ? '<span class="rolest bad">提問全關</span>' : '<span class="rolest bad">未指定展示方式</span>';
    const note = u.kind === 'none' ? (ED.openAsks(it, st).length ? '<p class="shownote bad">未指定展示方式（目前出題會用預設，請選一種）</p>' : '<p class="shownote bad">未指定展示方式，而且目前沒有開啟的提問（這張圖不會出題）</p>')
      : u.kind === 'closed' ? `<p class="shownote bad" id="closednote">提問方式全部關閉：這張圖不會出題。${u.show ? `在「提問方式」重新開啟，會沿用「${esc(u.show)}」。` : '在「提問方式」重新開啟後，再選一種展示方式。'}</p>` : u.kind === 'multi' ? `<p class="shownote warn">⚠ 這張圖有多種展示方式（${esc(u.all.join('、'))}），請改選一種</p>` : '';
    const shut = ED.shutNow(it, st), noQ = shut.length && !ED.openAsks(it, st).length;
    const shutNote = shut.length ? `<p class="shownote bad" id="shutnote">因不支援而關閉的提問：${esc(shut.join('、'))}${u.kind === 'one' ? `（不能用「${esc(u.show)}」；改選支援的展示方式就會恢復）` : '（改選支援的展示方式就會恢復）'}${noQ ? '<br>這張圖會因此不出題' : ''}</p>` : '';
    return `<div class="imgsec" id="showbox"><h3>題目頁展示方式（只能選一種）${chip}</h3>${note}
      ${shutNote}<div class="choice big" data-choice="uniq">${SHOW_LIST.map((c) => `<button type="button" class="${u.kind === 'one' && u.show === c ? 'on' : ''}" data-v="${c}">${c}</button>`).join('')}</div>
      <p class="hint">選了之後，這張圖所有提問方式都用這一種${u.kind === 'one' ? `；現在只會出現「${esc(u.show)}」${u.show === '轉向' ? '（轉向沒有範圍框）' : '的範圍框'}` : '，也只會出現它的範圍框（轉向沒有範圍框）'}。</p></div><hr>`;
  }
  const extraCands = () => ED.items.filter((x) => x !== it && x.element && x.src === 'bank' && ED.stateOf(x).imgRole === 'extra');
  function extrasPanel() {
    if (!isEl() || roleOf() === 'extra') return '';
    const sel = st.extras || [], cands = extraCands(), paths = cands.map((x) => x.file);
    const th = (f, on, x) => `<div class="xth${on ? ' on' : ''}" data-xf="${esc(f)}" title="${esc(f)}"><img src="${esc(f)}" alt="" draggable="false" loading="lazy"><span>${esc(base(f))}</span>${x ? '<button type="button" class="small" data-xrm="' + esc(f) + '">移除</button>' : ''}</div>`;
    return `<div class="imgsec" id="extrabox"><h3>補充圖（只在答案頁出現）<span class="rolest ${sel.length ? 'ok' : 'no'}">已選 ${sel.length} 張</span></h3>
      <p class="hint">預覽與整關試播暫時看不到這項變化</p>
      ${sel.length ? `<div class="xthumbs">${sel.map((f) => th(f, true, true)).join('')}</div>` : ''}
      ${cands.length ? `<p class="hint">圖庫裡標為「③ 補充／插圖」的圖，點一下加入或取消：</p><div class="xthumbs">${cands.map((x) => th(x.file, sel.includes(x.file), false)).join('')}</div>` : '<p class="shownote warn">圖庫還沒有補充圖</p><p class="hint">先到補充圖自己的頁面，把照片性質選成「③ 補充／插圖」。</p>'}
      ${sel.filter((f) => !paths.includes(f)).length ? '<p class="shownote warn">有已選的圖不在補充圖清單裡（可能性質被改掉），可以移除。</p>' : ''}</div><hr>`;
  }
  function bindPhoto(S) {
    ED.bindChoice(S, 'imgrole', (v) => {
      if (st.imgRole === v) return;
      st.imgRole = v; ED.changed(); ED.panes.image.open(it, st);
    });
    ED.bindChoice(S, 'uniq', (v) => {
      const u0 = ED.showInfo(it, st);
      if (!ED.wantAsks(it, st).length && u0.kind !== 'closed') return ED.toast('目前沒有開啟任何提問方式，請先在「提問方式」開啟，才能指定展示方式');
      st.closedShows = null; // 老大明確選了展示方式：舊的「關掉前樣子」記憶作廢
      const shut = ED.setUniqueShow(it, st, v);
      tab = ED.SHOWS[v]; try { localStorage.setItem(TAB_K, tab); } catch (e) { /* 不能存就算了 */ }
      if (shut.length) ED.toast(`「${shut.join('、')}」不能用「${v}」，已關閉不出題`);
      else if (u0.kind === 'closed' && !ED.openAsks(it, st).length) ED.toast(`已記住「${v}」；提問目前全關，開啟提問後就會用它`);
      ED.changed(); refresh();
    });
    const ap = $('[data-ansp]', S); if (ap) ap.onclick = pickAnswer;
    const ax = $('[data-ansx]', S); if (ax) ax.onclick = () => { st.answerImage = null; ED.changed(); ED.panes.image.open(it, st); };
    const xb = $('#extrabox', S);
    if (xb) {
      xb.querySelectorAll('[data-xrm]').forEach((b) => (b.onclick = (e) => { e.stopPropagation(); st.extras = (st.extras || []).filter((f) => f !== b.dataset.xrm); ED.changed(); side(); }));
      xb.querySelectorAll('.xth[data-xf]').forEach((n) => (n.onclick = (e) => {
        if (e.target.closest('button')) return;
        const f = n.dataset.xf, cur = st.extras || [];
        st.extras = cur.includes(f) ? cur.filter((x) => x !== f) : cur.concat([f]); ED.changed(); side();
      }));
    }
  }
  // 換答案圖：從圖庫挑一張
  function pickAnswer() {
    const files = [...new Set(ED.items.filter((x) => x.tab === 'image' && x.src === 'bank' && x.file).flatMap((x) => [x.file, x.raw && x.raw.answerImage]).filter(Boolean))].filter((f) => f !== it.file);
    const ov = document.createElement('div'); ov.className = 'pickov';
    ov.innerHTML = `<div><div style="display:flex;gap:8px;align-items:center"><b style="flex:1">從圖庫選擇答案圖</b><button type="button" class="small" data-x="1">取消</button></div><input placeholder="搜尋檔名，例如 pepsi" data-q="1"><div class="xthumbs"></div></div>`;
    const grid = $('.xthumbs', ov), draw2 = () => {
      const q = $('[data-q]', ov).value.trim().toLowerCase();
      grid.innerHTML = files.filter((f) => !q || f.toLowerCase().includes(q)).map((f) => `<div class="xth${f === st.answerImage ? ' on' : ''}" data-f="${esc(f)}"><img src="${esc(f)}" alt="" loading="lazy" draggable="false"><span>${esc(base(f))}</span></div>`).join('') || '<p class="tip">沒有符合的圖</p>';
    };
    draw2(); document.body.appendChild(ov);
    $('[data-q]', ov).oninput = draw2; $('[data-x]', ov).onclick = () => ov.remove();
    ov.addEventListener('click', (e) => {
      if (e.target === ov) return ov.remove();
      const n = e.target.closest('[data-f]'); if (!n) return;
      st.answerImage = n.dataset.f; ov.remove(); ED.changed(); ED.panes.image.open(it, st);
    });
  }
  function pick(i) { sel = i; draw(); side(); }
  function newBox(b) { boxes.push(b); sel = boxes.length - 1; commit(); side(); tabsUI(); }
  function resetBox(i) { const b = boxes[i]; if (!b || b.kind !== 'fx') return; b.def = true; b.box = defBox(tab, b.t)[0]; commit(); side(); }
  // 人物名稱的選項：素材卡的人物＋這張圖其他框已經用過的名字
  function names(b) {
    const set = new Set(it.people.concat(boxes.filter((x) => x.kind === '人物' && x.name).map((x) => x.name)));
    if (b.name) set.add(b.name);
    return [...set];
  }
  function syncNums() {
    if (sel < 0 || !boxes[sel]) return;
    $('#side').querySelectorAll('[data-n]').forEach((inp) => { if (document.activeElement !== inp) inp.value = Math.round(boxes[sel].box[+inp.dataset.n]); });
  }
  function clamp(bx) {
    bx[2] = Math.min(100, Math.max(2, bx[2])); bx[3] = Math.min(100, Math.max(2, bx[3]));
    bx[0] = Math.min(100 - bx[2], Math.max(0, bx[0])); bx[1] = Math.min(100 - bx[3], Math.max(0, bx[1]));
  }
  function commit() { toState(); ED.changed(); draw(); syncNums(); }
  function del() {
    if (sel < 0) return;
    if (boxes[sel].kind === 'fx') return resetBox(sel); // 特效範圍不能刪，只能恢復預設
    boxes.splice(sel, 1); sel = -1; commit(); side(); tabsUI();
  }
  function add() {
    if (ansMode) { if (boxes.length) return; boxes.push({ name: '', kind: TEXT, box: [5, 20, 40, 60], hide: '' }); sel = 0; commit(); side(); return; }
    if (fxMode()) { if (tab === 'cover') newBox({ name: '', kind: '字幕', box: [20, 78, 60, 14], hide: '' }); return; }
    boxes.push({ name: '', kind: it.element ? '人物' : '標誌', box: [35, 35, 30, 30], hide: it.element ? '' : 'mosaic' });
    sel = boxes.length - 1; commit(); side();
  }
  function togglePv() {
    preview = !preview; if (!(fxMode() && preview)) sel = -1;
    $('#pv').textContent = preview ? '回到調整模式' : '預覽出題畫面';
    $('#cv').classList.toggle('pv', preview); draw(); side();
  }

  document.addEventListener('pointerdown', (e) => {
    const cv = $('#cv'); if (!it || !cv || preview || !cv.contains(e.target)) return;
    const d = e.target.closest('.box[data-i]');
    if (!d) { if (sel >= 0) { sel = -1; draw(); side(); } return; }
    const i = +d.dataset.i, r = cv.getBoundingClientRect(), was = sel;
    sel = i;
    drag = { i, h: e.target.dataset.h || '', x: e.clientX, y: e.clientY, w: r.width, hg: r.height, box: boxes[i].box.slice(), moved: false, wasDef: !!boxes[i].def };
    e.preventDefault(); draw(); if (was !== i) side();
  });
  document.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = ((e.clientX - drag.x) / drag.w) * 100, dy = ((e.clientY - drag.y) / drag.hg) * 100;
    if (!drag.moved && Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) < 3) return; // 只是點一下，不算改
    drag.moved = true;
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
    const g = drag; drag = null;
    if (!g.moved) return;
    const b = boxes[g.i]; b.box = b.box.map((v) => Math.round(v));
    if (b.kind === 'fx') b.def = false; // 拖動預設框＝建立這個對象的設定
    commit(); if (g.wasDef) side();
  });
  document.addEventListener('keydown', (e) => {
    if (!it || sel < 0 || !boxes[sel] || e.target.matches('input, select, textarea')) return;
    const bb = boxes[sel], b = bb.box;
    const mv = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (mv) { e.preventDefault(); if (e.shiftKey) { b[2] += mv[0]; b[3] += mv[1]; } else { b[0] += mv[0]; b[1] += mv[1]; } clamp(b); const wasDef = bb.def; bb.def = false; commit(); if (wasDef) side(); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); del(); }
    else if (e.key === 'Escape') { sel = -1; draw(); side(); }
  });
  // 版面變動時重算預覽大小：視窗縮放、上方標題列變高（停用橫幅、字型載入後換行）
  const refit = () => { if (it && $('#cv img')) { fit(); if (preview) mosaic(); } };
  window.addEventListener('resize', refit);
  if (window.ResizeObserver) new ResizeObserver(refit).observe($('#bar'));
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(refit);
})();
