/* CHILL 益智問答：題庫編輯頁（editor.html）核心
   - 分頁：文字｜圖片｜聲音｜影片；每頁列出「新上傳」（inbox/index.json）與題庫中的題目
   - 共用：標籤編輯、草稿暫存、複製修改結果
   - 各分頁的編輯畫面：文字在這個檔案；圖片 js/editor-image.js；聲音、影片 js/editor-media.js
   這一頁只讀取題庫、不會改到檔案。改完複製「修改結果」貼給 Claude 更新題庫。 */
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const clone = (o) => (o === undefined ? undefined : JSON.parse(JSON.stringify(o)));
  const DRAFT = 'chill-editor-draft-v2';

  const TABS = [['text', '文字'], ['image', '圖片'], ['audio', '聲音'], ['video', '影片']];
  // 標籤欄位：[欄位名稱, 對應 tags.json 的分組]；不屬於任何欄位的標籤放在最後一欄「其他」
  const FIELDS = {
    text: [['知識主題', ['知識主題']], ['對象', ['對象']], ['場合', ['場合']], ['其他', ['類型', '其他']]],
    image: [['作品', ['作品']], ['人物', ['人物／角色']], ['品牌', ['品牌']], ['年代', ['年代']], ['語言／地區', ['語言／地區']], ['其他', ['類型', '知識主題', '其他']]],
    audio: [['年代', ['年代']], ['語言', ['語言／地區']], ['歌手', ['人物／角色']], ['作品', ['作品']], ['專輯', ['專輯']], ['其他', ['類型', '其他']]],
  };
  FIELDS.video = FIELDS.audio;
  const EDIT_KEYS = ['answer', 'note', 'tags', 'newTags', 'level', 'status', 'regions', 'focusBox', 'segments', 'cover'];

  const ED = (window.ED = { $, esc, clone, panes: {}, items: [], themes: {}, tags: { groups: {}, aliases: {} }, tab: 'image', cur: null, state: null, draft: {} });

  /* ---------- 讀取題庫 ---------- */
  const blockOf = (b) => (b && typeof b === 'object' ? b : { text: b == null ? '' : String(b) });
  const textOf = (b) => { b = blockOf(b); return b.text || ''; };
  const mediaTab = (b) => (b.audio ? 'audio' : b.video ? 'video' : b.image ? 'image' : 'text');
  window.QUIZ = {
    registerTheme(t) { ED.themes[t.key] = t; },
    addElements(key, list) {
      list.forEach((el) => {
        if (!el.image) return;
        ED.items.push({ uid: el.id, src: 'bank', tab: 'image', key, id: el.id, element: true, raw: el, file: el.image,
          label: el.work || '', people: (el.people || []).map((p) => p.name),
          orig: { tags: el.tags || [], status: el.status || 'on', regions: el.regions || [] } });
      });
    },
    addQuestions(key, list) {
      list.forEach((q) => {
        const b = blockOf(q.question), tab = q.type === 'fill' && !b.image ? 'text' : mediaTab(b);
        const a = typeof q.answer === 'boolean' ? (q.answer ? '對' : '錯') : textOf(q.answer);
        const it = { uid: q.id, src: 'bank', tab, key, id: q.id, raw: q, label: a || textOf(q.question).slice(0, 18), people: [],
          file: b.image || b.audio || b.video || '', orig: { tags: q.tags || [], level: q.level || 1, status: q.status || 'on' } };
        if (tab === 'image') Object.assign(it.orig, { regions: q.regions || [], focusBox: q.focusBox || null });
        if (tab === 'audio' || tab === 'video') it.orig.segments = [{ start: +b.start || 0, end: b.end != null ? +b.end : null, play: q.play || '' }];
        ED.items.push(it);
      });
    },
  };
  const load = (src) => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.body.appendChild(s); });
  const getJSON = (u) => fetch(u, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);

  ED.start = async () => {
    try {
      const html = await (await fetch('index.html', { cache: 'no-store' })).text();
      const block = (html.match(/CONTENT:START[\s\S]*?CONTENT:END/) || [''])[0];
      for (const m of block.matchAll(/src="((?:themes|bank)\/[^"]+)"/g)) await load(m[1]);
    } catch (e) { $('#stage').innerHTML = '<p class="tip">題庫讀取失敗，請確認網路後重新整理。</p>'; return; }
    ED.tags = (await getJSON('bank/tags.json')) || ED.tags;
    const inbox = (await getJSON('inbox/index.json')) || [];
    inbox.forEach((f) => {
      const name = f.file.split('/').pop();
      ED.items.unshift({ uid: 'inbox:' + f.file, src: 'inbox', tab: f.type, key: '', id: '', file: f.file, info: f, label: name.replace(/\.[^.]+$/, ''), people: [],
        orig: Object.assign({ answer: '', note: '', tags: [] }, f.type === 'image' ? { regions: [], focusBox: null } : { segments: [] }, f.type === 'video' ? { cover: null } : {}) });
    });
    try { const saved = JSON.parse(localStorage.getItem(DRAFT) || '{}'); for (const k in saved) if (ED.items.some((x) => x.uid === k)) ED.draft[k] = saved[k]; } catch (e) { /* 沒有暫存 */ }
    const firstTab = TABS.find(([t]) => ED.items.some((x) => x.tab === t && x.src === 'inbox')) || ['image'];
    ED.tab = firstTab[0];
    renderTabs(); renderList(); updateCopy();
    const first = ED.items.find((x) => x.tab === ED.tab); if (first) ED.open(first.uid);
  };

  /* ---------- 分頁與清單 ---------- */
  function renderTabs() {
    $('#tabs').innerHTML = TABS.map(([t, n]) => {
      const all = ED.items.filter((x) => x.tab === t), nw = all.filter((x) => x.src === 'inbox').length;
      return `<button type="button" data-tab="${t}" class="${ED.tab === t ? 'on' : ''}">${n}<em>${all.length}${nw ? `・新 ${nw}` : ''}</em></button>`;
    }).join('');
  }
  $('#tabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-tab]'); if (!b) return;
    ED.tab = b.dataset.tab; renderTabs(); renderList();
    const first = ED.items.find((x) => x.tab === ED.tab);
    if (first) ED.open(first.uid); else { ED.close(); $('#stage').innerHTML = '<p class="tip">這個分頁目前沒有內容。上傳檔案到 inbox 後，跟 Claude 說「上傳好了」就會出現在這裡。</p>'; }
  });
  function renderList() {
    const list = ED.items.filter((x) => x.tab === ED.tab);
    const nw = list.filter((x) => x.src === 'inbox'), groups = {};
    list.filter((x) => x.src === 'bank').forEach((x) => (groups[x.key] = groups[x.key] || []).push(x));
    const row = (it) => `<button type="button" class="item${ED.cur === it ? ' on' : ''}${ED.draft[it.uid] ? ' changed' : ''}" data-uid="${esc(it.uid)}"><i></i>${it.src === 'inbox' ? '<span class="nb">新</span>' : `<small>${esc(it.id)}</small>`}<span>${esc((ED.draft[it.uid] && ED.draft[it.uid].answer) || it.label)}</span></button>`;
    const order = Object.keys(groups).sort((a, b) => ((ED.themes[a] || {}).order || 99) - ((ED.themes[b] || {}).order || 99));
    $('#list').innerHTML = (nw.length ? `<div class="grp new">新上傳（${nw.length}）</div>` + nw.map(row).join('') : '') +
      order.map((k) => `<div class="grp">${esc((ED.themes[k] || {}).name || k)}</div>` + groups[k].map(row).join('')).join('') +
      (list.length ? '' : '<p class="empty">目前沒有內容</p>');
  }
  $('#list').addEventListener('click', (e) => { const b = e.target.closest('.item'); if (b) ED.open(b.dataset.uid); });

  /* ---------- 開啟、修改、草稿 ---------- */
  ED.close = () => { if (ED.cur && ED.panes[ED.cur.tab] && ED.panes[ED.cur.tab].leave) ED.panes[ED.cur.tab].leave(); ED.cur = null; ED.state = null; };
  ED.open = (uid) => {
    const it = ED.items.find((x) => x.uid === uid); if (!it) return;
    ED.close();
    ED.cur = it;
    ED.state = Object.assign(clone(it.orig), clone(ED.draft[uid] || {}));
    renderList();
    const title = it.src === 'inbox' ? `新上傳：${it.file.replace(/^inbox\//, '')}` : `${it.id}　${it.label}`;
    $('#bar').innerHTML = `<h2>${esc(title)}</h2><span id="tools" style="display:contents"></span><button type="button" id="revert">還原這項</button>`;
    $('#revert').onclick = () => { delete ED.draft[uid]; saveDraft(); ED.open(uid); };
    $('#stage').className = 'stage';
    (ED.panes[it.tab] || ED.panes.text).open(it, ED.state);
  };
  const norm = (it, st) => {
    const o = {};
    EDIT_KEYS.forEach((k) => {
      if (!(k in st)) return;
      const v = st[k];
      if (v == null || v === '' || (Array.isArray(v) && !v.length && !(k in it.orig))) return;
      if (k === 'newTags') { const n = {}; Object.keys(v).sort().forEach((f) => { const t = v[f].filter((x) => (st.tags || []).includes(x)); if (t.length) n[f] = t; }); if (Object.keys(n).length) o[k] = n; return; }
      o[k] = v;
    });
    return o;
  };
  // 有改動時呼叫：比較原始值，更新草稿與清單
  ED.changed = () => {
    const it = ED.cur; if (!it) return;
    const a = norm(it, ED.state), b = norm(it, it.orig);
    const diff = {};
    Object.keys(a).forEach((k) => { if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) diff[k] = a[k]; });
    Object.keys(b).forEach((k) => { if (!(k in a) && k !== 'newTags') diff[k] = Array.isArray(b[k]) ? [] : null; });
    if (Object.keys(diff).length) ED.draft[it.uid] = diff; else delete ED.draft[it.uid];
    saveDraft(); renderList(); updateCopy();
  };
  function saveDraft() { try { localStorage.setItem(DRAFT, JSON.stringify(ED.draft)); } catch (e) { /* 無法暫存也能用 */ } }
  function updateCopy() { $('#copy').textContent = `複製修改結果（${Object.keys(ED.draft).length} 項）`; }

  /* ---------- 共用：答案與標籤 ---------- */
  ED.tagGroupOf = (tag) => { for (const g in ED.tags.groups) if (ED.tags.groups[g].includes(tag)) return g; return ''; };
  ED.allTags = () => new Set(Object.values(ED.tags.groups).flat());
  // 側欄的基本資料：新上傳要填答案；題庫中的題目可改難度與停用
  ED.basicsHTML = (it, st) => {
    if (it.src === 'inbox') {
      const ph = { image: '例如：神隱少女／荻野千尋', audio: '例如：周杰倫〈稻香〉', video: '例如：少林足球' }[it.tab] || '';
      const info = it.info || {};
      const meta = [info.width ? `${info.width}×${info.height}` : '', info.duration ? ED.fmt(info.duration) : '', info.size ? `${(info.size / 1048576).toFixed(1)} MB` : ''].filter(Boolean).join('・');
      return `<h3>這是什麼（答案）</h3><input id="f-ans" placeholder="${esc(ph)}" value="${esc(st.answer)}">
        <label class="col"><span class="tip">補充說明（選填）</span><textarea id="f-note" rows="2">${esc(st.note)}</textarea></label>
        ${meta ? `<p class="tip">檔案：${esc(meta)}</p>` : ''}`;
    }
    return `<label class="row">難度 <select id="f-level">${[1, 2, 3].map((l) => `<option value="${l}" ${+st.level === l ? 'selected' : ''}>${['', '簡單', '中等', '困難'][l]}</option>`).join('')}</select></label>
      <label class="row">使用 <select id="f-status"><option value="on" ${st.status !== 'off' ? 'selected' : ''}>使用中</option><option value="off" ${st.status === 'off' ? 'selected' : ''}>暫停使用</option></select></label>`;
  };
  ED.bindBasics = (root, st) => {
    const on = (id, ev, fn) => { const n = $(id, root); if (n) n.addEventListener(ev, fn); };
    on('#f-ans', 'input', (e) => { st.answer = e.target.value.trim(); ED.changed(); });
    on('#f-note', 'input', (e) => { st.note = e.target.value.trim(); ED.changed(); });
    on('#f-level', 'change', (e) => { st.level = +e.target.value; ED.changed(); });
    on('#f-status', 'change', (e) => { st.status = e.target.value; ED.changed(); });
  };
  // 標籤編輯：依欄位列出已選與建議，可以輸入新標籤
  ED.tagEditor = (root, tab, st) => {
    const fields = FIELDS[tab] || FIELDS.text;
    st.tags = st.tags || []; st.newTags = st.newTags || {};
    const alias = (t) => ED.tags.aliases[t] || t;
    const fieldOf = (t) => {
      for (const f in st.newTags) if (st.newTags[f].includes(t)) return f;
      const g = ED.tagGroupOf(t);
      const f = fields.find(([, gs]) => gs.includes(g));
      return f ? f[0] : fields[fields.length - 1][0];
    };
    const draw = () => {
      const all = ED.allTags();
      root.innerHTML = `<h3>標籤</h3>` + fields.map(([name, gs]) => {
        const sel = st.tags.filter((t) => fieldOf(t) === name);
        const sugg = gs.flatMap((g) => ED.tags.groups[g] || []).filter((t) => !st.tags.includes(t));
        return `<div class="tf"><b>${esc(name)}</b>
          <div class="chips">${sel.map((t) => `<button type="button" class="chip on${all.has(t) ? '' : ' newtag'}" data-rm="${esc(t)}">${esc(t)}</button>`).join('') || '<span class="tip">（未選）</span>'}</div>
          ${sugg.length ? `<div class="chips sugg">${sugg.map((t) => `<button type="button" class="chip" data-add="${esc(t)}">${esc(t)}</button>`).join('')}</div>` : ''}
          <div class="addtag"><input data-f="${esc(name)}" placeholder="新增${esc(name)}，按 Enter"><button type="button" class="small" data-new="${esc(name)}">加入</button></div></div>`;
      }).join('') + (tab === 'audio' ? '<p class="tip">空耳、倒放這類玩法，請在分割片段的「玩法」選擇。</p>' : '');
    };
    const addNew = (field, input) => {
      let v = input.value.trim().replace(/\s+/g, ''); if (!v) return;
      if (!v.startsWith('#')) v = '#' + v;
      v = alias(v);
      if (!st.tags.includes(v)) st.tags.push(v);
      if (!ED.allTags().has(v)) { st.newTags[field] = (st.newTags[field] || []).filter((x) => x !== v).concat(v); }
      ED.changed(); draw();
    };
    root.onclick = (e) => {
      const a = e.target.closest('[data-add]'), r = e.target.closest('[data-rm]'), n = e.target.closest('[data-new]');
      if (a) { st.tags.push(a.dataset.add); ED.changed(); draw(); }
      else if (r) { st.tags = st.tags.filter((t) => t !== r.dataset.rm); for (const f in st.newTags) st.newTags[f] = st.newTags[f].filter((t) => t !== r.dataset.rm); ED.changed(); draw(); }
      else if (n) addNew(n.dataset.new, $(`input[data-f="${n.dataset.new}"]`, root));
    };
    root.onkeydown = (e) => { if (e.key === 'Enter' && e.target.dataset.f) { e.preventDefault(); addNew(e.target.dataset.f, e.target); } };
    draw();
  };
  ED.fmt = (t) => { t = Math.max(0, +t || 0); const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s < 10 ? '0' : ''}${s.toFixed(1)}`; };

  /* ---------- 文字分頁 ---------- */
  ED.panes.text = {
    open(it, st) {
      const q = it.raw, wrong = (q.wrong || []).map(textOf).filter(Boolean);
      $('#stage').innerHTML = `<div class="tq">
        <div class="meta">${esc((ED.themes[it.key] || {}).name || '')}・${esc(q.play || '')}・${esc(q.domain || '')}</div>
        ${q.title ? `<div class="meta">${esc(q.title)}</div>` : ''}
        <div class="q">${esc(textOf(q.question))}</div>
        <div class="a">答案：${esc(it.label)}</div>
        ${wrong.length ? `<div class="w">錯誤選項：${wrong.map(esc).join('、')}</div>` : ''}
        ${q.note ? `<div class="w">補充：${esc(q.note)}</div>` : ''}</div>`;
      $('#side').innerHTML = `${ED.basicsHTML(it, st)}<hr><div id="tags"></div>`;
      ED.bindBasics($('#side'), st);
      ED.tagEditor($('#tags'), 'text', st);
    },
  };

  /* ---------- 複製修改結果 ---------- */
  function resultText() {
    const keys = Object.keys(ED.draft); if (!keys.length) return '';
    return `【編輯結果】共 ${keys.length} 項\n` + keys.map((uid) => {
      const it = ED.items.find((x) => x.uid === uid), d = ED.draft[uid];
      const head = it.src === 'inbox' ? { file: it.file, type: it.tab } : { id: it.id };
      if (it.src === 'inbox') { const full = norm(it, Object.assign(clone(it.orig), d)); return JSON.stringify(Object.assign(head, full)); }
      return JSON.stringify(Object.assign(head, d));
    }).join('\n');
  }
  $('#copy').onclick = async () => {
    const t = resultText();
    $('#out').value = t || '還沒有修改任何項目。'; $('#msg').textContent = ''; $('#modal').hidden = false;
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
    ED.draft = {}; saveDraft(); updateCopy(); $('#modal').hidden = true;
    if (ED.cur) ED.open(ED.cur.uid); else renderList();
  };
})();
