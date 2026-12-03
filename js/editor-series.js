/* CHILL 益智問答：題庫編輯頁「系列關卡」分頁（editor.html）
   - 資料：bank/rounds.json 裡 "series": true 的關卡（ED.series()），每組 10 題，順序與組合鎖定
   - 中欄總表：每題的作答方式、難度、系列問法、錯誤選項、提示、說明、接哪一題；改動一律寫進這組的 override（原題不動）
   - 草稿：ED.draft["round:<key>"] = {override: {…整組…}}；「儲存」輸出 {"round": key, "override": {…}}（整組取代）
   - 自動檢查照 docs/系列關卡模板.md：題數、作答方式、難度、主題曲、圖檔、錯誤選項、字數、答案重複、接力、原題已更新、填空空格 */
(function () {
  'use strict';
  if (!window.ED) return;
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const clone = (o) => (o === undefined ? undefined : JSON.parse(JSON.stringify(o)));
  // 物件的 key 排序後再比較（草稿和題庫是否相同）
  const stable = (v) => (Array.isArray(v) ? v.map(stable) : v && typeof v === 'object' ? Object.keys(v).sort().reduce((o, k) => { o[k] = stable(v[k]); return o; }, {}) : v);
  const same = (a, b) => JSON.stringify(stable(a)) === JSON.stringify(stable(b));

  const TYPES = [['choice', '選擇'], ['open', '問答'], ['fill', '填空']];
  const LEVELS = [['1', '簡單'], ['2', '中等'], ['3', '困難']];
  // 模板（docs/系列關卡模板.md）：第 1 題問答；2～4 選擇；5～10 問答（填空算問答）。難度 1-1-1-1-2-2-2-3-3-3
  const STAGE = (n) => (n === 1 ? '開場' : n <= 4 ? '第一層' : n <= 7 ? '第二層' : '終極');
  const WANT_TYPE = (n) => (n >= 2 && n <= 4 ? 'choice' : 'open');
  const WANT_LEVEL = (n) => (n <= 4 ? 1 : n <= 7 ? 2 : 3);
  const isOpen = (t) => t === 'open' || t === 'fill';
  const typeName = (t) => ({ choice: '選擇', open: '問答', fill: '填空', truefalse: '是非' }[t] || t || '（未設定）');
  const MAX_LEN = 25;
  const plainLen = (t) => String(t || '').replace(/\{|\}/g, '').replace(/[\s\p{P}\p{S}]/gu, '').length;
  const keyOf = (r) => ED.RD + r.key;
  const roundOf = (key) => ED.series().find((r) => r.key === key) || null;

  /* ---------- 資料：原題、目前的改寫（草稿優先） ---------- */
  // 這組目前的 override（有草稿就用草稿）
  const ovOf = (r) => { const d = ED.draft[keyOf(r)]; return d && d.override ? d.override : r.override || {}; };
  // 原題（題庫裡的題目物件）；圖卡展開的題號（如 pic-040-person1）沒有單一題目物件，回傳 null
  const rawOf = (id) => { const it = ED.itemOfQid(id); return it && it.id === id && !it.element ? it.raw : null; };
  // 原題答案：answer，或填空題的大括號
  const ansOf = (q) => {
    if (!q) return '';
    if ('answer' in q) return ED.ansText(q.answer);
    if (q.type === 'fill') return (ED.textOf(q.question).match(/\{([^}]*)\}/g) || []).map((x) => x.slice(1, -1)).join('／');
    return '';
  };
  // 每個欄位在原題的值（沒有 override 時顯示這個）
  const baseOf = (q, f) => {
    if (!q) return f === 'wrong' ? [] : '';
    if (f === 'question') return ED.textOf(q.question);
    if (f === 'wrong') return Array.isArray(q.wrong) ? q.wrong.map(String) : [];
    if (f === 'level') return q.level || '';
    return q[f] == null ? '' : q[f];
  };
  // 一題在系列裡的實際內容
  const rowOf = (r, id, i) => {
    const it = ED.itemOfQid(id), q = rawOf(id), ov = ovOf(r)[id] || {};
    const has = (f) => f in ov && ov[f] !== undefined;
    const qv = has('question') ? ov.question : q && q.question;
    const type = has('type') ? ov.type : q ? q.type : '';
    return {
      n: i + 1, id, it, q, ov, has,
      qObj: ED.blockOf(qv),
      question: has('question') ? ED.textOf(ov.question) : baseOf(q, 'question'),
      type, level: +(has('level') ? ov.level : baseOf(q, 'level')) || 0,
      wrong: has('wrong') && Array.isArray(ov.wrong) ? ov.wrong.map(String) : baseOf(q, 'wrong'),
      note: has('note') ? ov.note : baseOf(q, 'note'), tip: has('tip') ? ov.tip : baseOf(q, 'tip'),
      link: +ov.link || 0, answer: ansOf(q),
    };
  };
  const songOf = (r) => {
    if (r.song && r.song.audio) return { audio: r.song.audio, caption: r.song.caption || '' };
    const q = rawOf(r.ids[0]), m = q && q.material;
    return m && m.audio ? { audio: m.audio, caption: m.caption || '' } : null;
  };

  /* ---------- 圖檔、音檔存在檢查（結果存起來，檢查完重畫檢查清單） ---------- */
  const fileOk = {}; // 路徑 → true／false（undefined＝檢查中）
  const probe = (src, kind) => {
    if (!src || src in fileOk) return;
    fileOk[src] = undefined;
    const done = (ok) => { fileOk[src] = ok; refresh(); };
    if (kind === 'image') { const im = new Image(); im.onload = () => done(true); im.onerror = () => done(false); im.src = src; }
    else fetch(src, { method: 'HEAD', cache: 'no-store' }).then((x) => done(x.ok)).catch(() => done(false));
  };
  let refreshT = 0;
  const refresh = () => { clearTimeout(refreshT); refreshT = setTimeout(() => { if (ED.serKey) updateChecks(); ED.renderTabs(); if (ED.tab === 'series') ED.renderList(); }, 60); };

  /* ---------- 自動檢查 ---------- */
  // 回傳 [{lv: 'ok'|'warn'|'info', text, row（第幾題，可省略）}]
  function checks(r) {
    const out = [], ids = r.ids || [], rows = ids.map((id, i) => rowOf(r, id, i));
    const ok = (text) => out.push({ lv: 'ok', text }), warn = (text, row) => out.push({ lv: 'warn', text, row }), info = (text, row) => out.push({ lv: 'info', text, row });
    if (ids.length === 10) ok('題數剛好 10 題'); else warn(`題數 ${ids.length} 題（系列關卡要剛好 10 題）`);
    const miss = rows.filter((x) => !x.it);
    if (miss.length) miss.forEach((x) => warn(`第 ${x.n} 題 ${x.id}：題庫裡找不到`, x.n)); else ok('題號都找得到');
    const found = rows.filter((x) => x.q);
    let bad = 0;
    found.forEach((x) => { const w = WANT_TYPE(x.n); if (w === 'choice' ? x.type !== 'choice' : x.n === 1 ? x.type !== 'open' : !isOpen(x.type)) { bad++; warn(`第 ${x.n} 題作答方式應為${w === 'choice' ? '選擇' : '問答'}（目前${typeName(x.type)}）`, x.n); } });
    if (!bad) ok('作答方式照模板（1 問答（不可填空）、2～4 選擇、5～10 問答）');
    bad = 0;
    found.forEach((x) => { const w = WANT_LEVEL(x.n); if (x.level !== w) { bad++; warn(`第 ${x.n} 題難度應為${LEVELS[w - 1][1]}（目前${x.level ? LEVELS[x.level - 1][1] : '未設定'}）`, x.n); } });
    if (!bad) ok('難度照模板（1-1-1-1-2-2-2-3-3-3）');
    const song = songOf(r);
    if (!song) warn('第 1 題沒有主題曲（關卡的 song 或第 1 題 material.audio）', 1);
    else { probe(song.audio, 'audio'); if (fileOk[song.audio] === false) warn(`主題曲檔案讀不到：${song.audio}`, 1); else ok(`第 1 題有主題曲${song.caption ? `（${song.caption}）` : ''}${fileOk[song.audio] === undefined ? '・檢查檔案中…' : ''}`); }
    bad = 0;
    found.forEach((x) => {
      [x.qObj.image, x.q && ED.blockOf(x.q.question).image].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).forEach((src) => {
        probe(src, 'image'); if (fileOk[src] === false) { bad++; warn(`第 ${x.n} 題的圖讀不到：${src}`, x.n); }
      });
    });
    if (!bad) ok('需要的圖檔都在');
    bad = 0;
    found.filter((x) => x.type === 'choice').forEach((x) => { const n = x.wrong.filter((w) => String(w).trim()).length; if (n < 3) { bad++; warn(`第 ${x.n} 題是選擇，錯誤選項只有 ${n} 個（至少 3 個）`, x.n); } });
    if (!bad) ok('選擇題錯誤選項都有 3 個以上');
    bad = 0;
    found.forEach((x) => { const l = plainLen(x.question); if (l > MAX_LEN) { bad++; warn(`第 ${x.n} 題題目 ${l} 字（超過 ${MAX_LEN} 字）`, x.n); } });
    if (!bad) ok(`題目都在 ${MAX_LEN} 字內`);
    const seen = {}; bad = 0;
    found.forEach((x) => { const a = x.answer.replace(/[\s（(][^）)]*[）)]/g, '').replace(/\s/g, '').toLowerCase(); if (!a) return; if (seen[a]) { bad++; warn(`第 ${x.n} 題答案和第 ${seen[a]} 題相同（${x.answer}）`, x.n); } else seen[a] = x.n; });
    if (!bad) ok('答案沒有重複');
    bad = 0;
    found.filter((x) => x.type === 'fill').forEach((x) => { if (!/\{[^}]+\}/.test(x.question)) { bad++; warn(`第 ${x.n} 題是填空，題目要用 {大括號} 標出空格`, x.n); } });
    if (found.some((x) => x.type === 'fill') && !bad) ok('填空題都有 {大括號} 空格');
    bad = 0;
    rows.forEach((x) => { if (x.ov && x.ov.base && ED.overrideStale(x.id, x.ov)) { bad++; warn(`第 ${x.n} 題原題已更新（寫系列問法時答案：${ED.ansText(x.ov.base.answer)}；現在：${x.answer}）`, x.n); } });
    if (!bad) ok('原題答案沒有變動');
    const nolink = rows.filter((x) => x.n >= 2 && !x.link);
    if (nolink.length) info(`第 ${nolink.map((x) => x.n).join('、')} 題還沒設定「接哪一題」（提醒，不算問題）`, nolink[0].n);
    else if (rows.length > 1) ok('第 2～10 題都設定了接哪一題');
    return out;
  }
  const warnCount = (r) => checks(r).filter((c) => c.lv === 'warn').length;

  /* ---------- 草稿 ---------- */
  // 改一個欄位：和原題相同就不寫；第一次替這題寫 override 時補 base.answer
  function setField(r, id, f, v) {
    const all = clone(ovOf(r)), q = rawOf(id);
    const o = all[id] || {};
    let base = baseOf(q, f);
    if (f === 'level' || f === 'link') { v = +v || ''; base = f === 'link' ? '' : +base || ''; }
    if (f === 'wrong') v = v.map((x) => String(x).trim()).filter(Boolean);
    const eq = f === 'wrong' ? same(v, base) : String(v) === String(base);
    if (eq || (f === 'link' && !v)) delete o[f];
    else if (f === 'question') { const q0 = q && q.question, cur = o.question; o.question = cur && typeof cur === 'object' ? Object.assign({}, cur, { text: v }) : q0 && typeof q0 === 'object' ? Object.assign({}, q0, { text: v }) : v; }
    else o[f] = v;
    const keys = Object.keys(o).filter((k) => k !== 'base');
    if (!keys.length) delete all[id];
    else {
      if (!o.base && q && ('answer' in q || q.type === 'fill')) o.base = { answer: ansOf(q) };
      const bs = o.base; delete o.base; if (bs) o.base = bs; // base 放最後，方便閱讀
      all[id] = o;
    }
    const k = keyOf(r);
    if (same(all, r.override || {})) delete ED.draft[k]; else ED.draft[k] = { override: all };
    ED.saveDraft(); refresh();
  }

  /* ---------- 左欄、分頁按鈕 ---------- */
  function tabHTML() {
    const ss = ED.series(), w = ss.reduce((n, r) => n + warnCount(r), 0), ch = ss.filter((r) => ED.draft[keyOf(r)]).length;
    return `<button type="button" data-tab="series" title="系列關卡：⚠＝自動檢查的問題數，✎＝有未送出修改的組數" class="${ED.tab === 'series' ? 'on' : ''}">系列關卡<em>${ss.length} 組${w ? `・<b class="tcf">⚠ ${w}</b>` : ''}${ch ? `・✎ ${ch}` : ''}</em></button>`;
  }
  function listHTML() {
    const ss = ED.series();
    if (!ss.length) return '<p class="empty" style="padding-top:12px">rounds.json 目前沒有系列關卡。</p>';
    return `<p class="tip lsum">系列關卡：${ss.length} 組</p>` + ss.map((r) => {
      const w = warnCount(r), ch = !!ED.draft[keyOf(r)];
      return `<button type="button" class="item serrow${ED.serKey === r.key ? ' on' : ''}${ch ? ' changed' : ''}" data-round="${esc(r.key)}"><i></i><small>${esc(r.key)}</small><span class="lb">🔒 ${esc(String(r.name || '').replace(/^系列關卡：/, ''))}・${r.ids.length} 題</span>${w ? `<span class="pdtag">⚠ ${w}</span>` : '<span class="oktag">✅</span>'}${ch ? '<em class="ovtag">未送出</em>' : ''}</button>`;
    }).join('');
  }

  /* ---------- 中欄：總表 ---------- */
  const thumb = (r, x) => {
    const b = x.qObj, out = [];
    if (x.n === 1) { const s = songOf(r); if (s) out.push(`<button type="button" class="small sersong" data-song title="播放主題曲">🎵 ${esc(s.caption || '主題曲')}</button>`); }
    if (b.image) out.push(`<img src="${esc(b.image)}" alt="" title="${esc(b.image)}" loading="lazy">`);
    if (b.audio) out.push(`<button type="button" class="small" data-play="${esc(b.audio)}" title="${esc(b.audio)}">🔊 聽</button>`);
    if (b.video) out.push(`<span class="sermi" title="${esc(b.video)}">🎬 影片</span>`);
    return out.join('') || '<span class="sermi">—</span>';
  };
  function rowHTML(r, x, prev) {
    if (!x.it) return `<tr data-row="${x.n}" class="miss"><td class="c-n"><div class="cn"><b class="sn">${x.n}</b><small>${esc(x.id)}</small></div></td><td class="c-st">${STAGE(x.n)}</td><td colspan="10" class="sermiss">⚠ 題庫裡找不到這題（${esc(x.id)}），可能還沒匯入或題號打錯</td></tr>`;
    const el = !x.q; // 圖卡展開的題目：沒有單一題目物件，只能看
    const choiceBtns = (f, opts, v) => `<div class="serch" data-f="${f}">${opts.map(([k, l]) => `<button type="button" class="${String(k) === String(v) ? 'on' : ''}" data-v="${k}">${l}</button>`).join('')}</div>`;
    const inh = (f) => (x.has(f) ? '' : ' inherit');
    const links = ['<option value="">—</option>'].concat(prev.map((p) => `<option value="${p}"${x.link === p ? ' selected' : ''}>第 ${p} 題</option>`)).join('');
    return `<tr data-row="${x.n}">
      <td class="c-n"><div class="cn"><b class="sn">${x.n}</b><button type="button" class="qid" data-openq="${esc(x.it.uid)}" title="打開原題">${esc(x.id)}</button><button type="button" class="small" data-pvq="${esc(x.id)}" title="單題預覽">▶</button><span class="rw"></span></div></td>
      <td class="c-st">${STAGE(x.n)}</td>
      <td>${el ? esc(typeName(x.type)) : choiceBtns('type', TYPES, x.type)}</td>
      <td>${el ? '' : choiceBtns('level', LEVELS, x.level)}</td>
      <td>${el ? `<span class="sermi">${esc(ED.qLabel(x.id, x.it))}（圖卡題目，請打開原題修改）</span>` : `<textarea data-f="question" rows="3" class="${inh('question')}">${esc(x.question)}</textarea><small class="serinfo"><span data-len>${plainLen(x.question)} 字</span><span data-inh>${x.has('question') ? '系列問法' : '沿用原題'}</span></small>`}</td>
      <td class="c-ans">${esc(x.answer) || '<span class="sermi">—</span>'}</td>
      <td>${el ? '' : x.type === 'choice' ? `<textarea data-f="wrong" rows="4" class="${inh('wrong')}" placeholder="一列一個，或用逗號分開">${esc(x.wrong.join('\n'))}</textarea><small class="serinfo"><span data-wn>${x.wrong.length} 個</span></small>` : '<span class="sermi">—</span>'}</td>
      <td>${el ? '' : `<textarea data-f="tip" rows="3" class="${inh('tip')}">${esc(x.tip)}</textarea>`}</td>
      <td>${el ? '' : `<textarea data-f="note" rows="3" class="${inh('note')}">${esc(x.note)}</textarea>`}</td>
      <td class="c-m"><div class="cm">${thumb(r, x)}</div></td>
      <td>${x.n === 1 ? '<span class="sermi">—</span>' : `<select data-f="link">${links}</select>`}</td>
    </tr>`;
  }
  function open(key) {
    const ss = ED.series(); if (!ss.length) return;
    const r = (key && roundOf(key)) || roundOf(ED.serKey) || ss[0];
    ED.close(); ED.serKey = r.key; document.body.classList.add('ser-mode');
    if (ED.tab !== 'series') { ED.tab = 'series'; ED.renderTabs(); }
    ED.renderList();
    const song = songOf(r);
    $('#bar').innerHTML = `<h2>🔒 ${esc(r.key)}　${esc(r.name || '')}</h2><button type="button" id="ser-play">▶ 整關試播</button><small class="sermi">需要投影端支援</small><button type="button" id="ser-revert" title="清掉這一組還沒送出的修改">還原</button>`;
    $('#ctl').innerHTML = '';
    const st = $('#stage'); st.className = 'stage serstage';
    const rows = r.ids.map((id, i) => rowOf(r, id, i));
    st.innerHTML = `<div class="serhead"><b>🔒 順序與組合鎖定</b><span>（要調整題目或順序請告訴命題員；這裡的修改只寫進這組的改寫，原題不動）</span>
        ${song ? `<span class="sersongbar">🎵 主題曲 ${esc(song.caption)}<audio id="ser-audio" controls preload="none" src="${esc(song.audio)}"></audio></span>` : ''}</div>
      <div id="ser-chk" class="serchk"></div>
      <table class="sertbl"><colgroup><col class="w-n"><col class="w-st"><col class="w-t"><col class="w-l"><col class="w-q"><col class="w-a"><col class="w-w"><col class="w-tip"><col class="w-note"><col class="w-m"><col class="w-k"></colgroup>
        <thead><tr><th>#</th><th>階段</th><th>作答方式</th><th>難度</th><th>題目</th><th>答案</th><th>錯誤選項</th><th>提示</th><th>說明</th><th>素材</th><th>接哪一題</th></tr></thead>
        <tbody>${rows.map((x, i) => rowHTML(r, x, rows.slice(0, i).map((p) => p.n))).join('')}</tbody></table>
      <div id="ser-pv"></div>`;
    bind(r);
    updateChecks();
  }
  function preview(src, title) {
    const box = $('#ser-pv'); if (!box) return;
    box.innerHTML = `<div class="pv-card big"><div class="pv-h"><b>${esc(title)}</b><button type="button" class="small" data-pvclose>關閉預覽</button></div>
      <div class="pv-frame"><iframe src="${esc(src)}&t=${Date.now()}" title="預覽"></iframe></div>
      <div class="pv-ctl"><button type="button" class="small" data-pv="prev">◀ 上一步</button><button type="button" class="small" data-pv="next">下一步 ▶</button><button type="button" class="small" data-pv="reset">↺ 重來</button></div></div>`;
    box.querySelectorAll('[data-pv]').forEach((b) => (b.onclick = () => { const f = box.querySelector('iframe'); if (f && f.contentWindow) f.contentWindow.postMessage({ chillPreview: b.dataset.pv }, location.origin); }));
    box.querySelector('[data-pvclose]').onclick = () => { box.innerHTML = ''; };
    box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  function bind(r) {
    const st = $('#stage'), tb = $('tbody', st);
    $('#ser-play').onclick = () => preview(`index.html?preview=${encodeURIComponent('round:' + r.key)}`, `整關試播：${r.name || r.key}（需要投影端支援 preview=round:）`);
    $('#ser-revert').onclick = () => { delete ED.draft[keyOf(r)]; ED.saveDraft(); open(r.key); ED.renderTabs(); };
    tb.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      const tr = b.closest('tr'), x = tr && rowOf(r, r.ids[+tr.dataset.row - 1], +tr.dataset.row - 1);
      if (b.dataset.openq) { ED.open(b.dataset.openq); return; }
      if (b.dataset.pvq) { preview(`index.html?preview=${encodeURIComponent(b.dataset.pvq)}`, `單題預覽：第 ${tr.dataset.row} 題 ${b.dataset.pvq}（原題，未套用系列改寫）`); return; }
      if ('song' in b.dataset) { const au = $('#ser-audio'); if (au) { if (au.paused) au.play().catch(() => ED.toast('主題曲播放不了，可能還沒上傳到網站')); else au.pause(); } return; }
      if (b.dataset.play) { let au = $('#ser-clip'); if (!au) { au = document.createElement('audio'); au.id = 'ser-clip'; au.hidden = true; st.appendChild(au); } if (au.getAttribute('src') === b.dataset.play && !au.paused) au.pause(); else { au.src = b.dataset.play; au.play().catch(() => ED.toast('這個音檔播放不了')); } return; }
      const grp = b.closest('.serch'); if (!grp || !x) return;
      setField(r, x.id, grp.dataset.f, b.dataset.v);
      const keep = st.scrollTop; open(r.key); $('#stage').scrollTop = keep;
    });
    tb.addEventListener('input', (e) => {
      const t = e.target, f = t.dataset.f, tr = t.closest('tr'); if (!f || !tr || f === 'link') return;
      const id = r.ids[+tr.dataset.row - 1];
      const v = f === 'wrong' ? t.value.split(/[\n,，]/) : t.value;
      setField(r, id, f, v);
      const x = rowOf(r, id, +tr.dataset.row - 1);
      t.classList.toggle('inherit', !x.has(f));
      if (f === 'question') { $('[data-len]', tr).textContent = `${plainLen(x.question)} 字`; $('[data-inh]', tr).textContent = x.has('question') ? '系列問法' : '沿用原題'; }
      if (f === 'wrong') $('[data-wn]', tr).textContent = `${x.wrong.length} 個`;
      updateChecks();
    });
    tb.addEventListener('change', (e) => {
      const t = e.target, tr = t.closest('tr'); if (t.dataset.f !== 'link' || !tr) return;
      setField(r, r.ids[+tr.dataset.row - 1], 'link', t.value); updateChecks();
    });
    $('#ser-chk').addEventListener('click', (e) => {
      const b = e.target.closest('[data-go]'); if (!b) return;
      const tr = tb.querySelector(`tr[data-row="${b.dataset.go}"]`); if (!tr) return;
      tr.scrollIntoView({ block: 'center', behavior: 'smooth' });
      tb.querySelectorAll('tr.hl').forEach((x) => x.classList.remove('hl'));
      tr.classList.add('hl'); setTimeout(() => tr.classList.remove('hl'), 2600);
    });
  }
  function updateChecks() {
    const r = roundOf(ED.serKey), box = $('#ser-chk'); if (!r || !box) return;
    const cs = checks(r), w = cs.filter((c) => c.lv === 'warn').length, inf = cs.filter((c) => c.lv === 'info').length;
    const icon = { ok: '✅', warn: '⚠', info: 'ℹ' };
    box.innerHTML = `<div class="serchk-h"><b>自動檢查</b><span>${w ? `<b class="warn">⚠ ${w} 項</b>` : '✅ 全部通過'}${inf ? `・ℹ ${inf} 項提醒` : ''}${ED.draft[keyOf(r)] ? '・<b class="warn">✎ 有未送出的修改（按右上角「儲存」）</b>' : ''}</span></div>
      <ul>${cs.map((c) => `<li class="${c.lv}">${c.row && c.lv !== 'ok' ? `<button type="button" data-go="${c.row}">${icon[c.lv]} ${esc(c.text)}</button>` : `<span>${icon[c.lv]} ${esc(c.text)}</span>`}</li>`).join('')}</ul>`;
    // 每列的 ⚠ 標記
    const per = {}; cs.filter((c) => c.lv === 'warn' && c.row).forEach((c) => { per[c.row] = (per[c.row] || 0) + 1; });
    document.querySelectorAll('.sertbl tbody tr').forEach((tr) => { const n = per[tr.dataset.row] || 0; tr.classList.toggle('warn', !!n); const rw = $('.rw', tr); if (rw) rw.innerHTML = n ? `<span class="pdtag">⚠ ${n}</span>` : ''; });
  }

  ED.seriesPane = {
    tabHTML, listHTML, open, ovOf, checks,
    // 載入時：關卡還在、內容和題庫不同才保留草稿
    keepDraft: (key, d) => { const r = roundOf(key); return !!(r && d && d.override && !same(d.override, r.override || {})); },
  };
})();
