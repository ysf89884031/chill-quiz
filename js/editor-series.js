/* CHILL 益智問答：題庫編輯頁「系列關卡」分頁（editor.html）
   - 資料：bank/rounds.json 裡 "series": true 的關卡（ED.series()），每組 10 題，順序與組合鎖定
   - 中欄＝影片剪輯介面：上方大預覽（整關試播／這一題）＋播放控制；下方時間軸（畫面軌 11 個片段、主題曲音軌、題目音效、接力箭頭）；
     點片段才展開編輯面板：作答方式、難度、系列問法、錯誤選項、提示、說明、接哪一題、主題曲（override.music）；改動一律寫進這組的 override（原題不動）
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
  // 主題曲在每一題的狀態（override.music = {q: 題目畫面, a: 答案畫面}，值 play｜low｜mute；和預設相同就不寫）
  const MUSIC = [['play', '播放'], ['low', '小聲'], ['mute', '靜音']];
  // 預設值（舞台師要改預設就改這裡）：題目本身有聲音／影片時題目畫面小聲，其他播放
  // 和投影端預設一致（docs/題庫格式.md 系列關卡）：第 1 題題目與公布都大聲（題目自己有聲音／影片則整題不播），第 2 題起小聲；第 2～10 題一律小聲（題目自己的聲音播放時投影會自動讓位）
  const musicDef = (av, n) => (n === 1 ? { q: av ? 'mute' : 'play', a: av ? 'mute' : 'play' } : { q: 'low', a: 'low' });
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
    const qObj = ED.blockOf(qv), av = !!(qObj.audio || qObj.video), mv = ov.music && typeof ov.music === 'object' ? ov.music : {};
    const music = musicDef(av, i + 1); ['q', 'a'].forEach((k) => { if (MUSIC.some((m) => m[0] === mv[k])) music[k] = mv[k]; });
    return {
      n: i + 1, id, it, q, ov, has,
      qObj, av, music,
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
    const eq = f === 'music' ? !v || !Object.keys(v).length : f === 'wrong' ? same(v, base) : String(v) === String(base);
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


  /* ---------- 中欄：影片剪輯介面（上：大預覽＋播放控制；中：自動檢查；下：時間軸；點片段才展開編輯面板） ---------- */
  // 目前這組的畫面狀態：sel＝選取的片段（0＝關卡介紹、1～10＝第幾題）、panel＝編輯面板展開、mode＝預覽整關（round）或這一題（one）
  const S = { key: null, sel: 0, panel: false, mode: 'round', per: {} };
  const CHK_KEY = 'chill-editor-serchk-open';
  const chkOpen = { get: () => { try { return localStorage.getItem(CHK_KEY) === '1'; } catch (e) { return false; } }, set: (v) => { try { localStorage.setItem(CHK_KEY, v ? '1' : '0'); } catch (e) { /* 無痕模式存不了就算了 */ } } };
  const STAGE_CLS = (n) => (n === 1 ? 'st-op' : n <= 4 ? 'st-1' : n <= 7 ? 'st-2' : 'st-3');
  const MUSIC_NAME = Object.fromEntries(MUSIC);
  const snip = (t, n) => { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n) + '…' : t; };
  const curRound = () => roundOf(S.key);
  const rowsOf = (r) => r.ids.map((id, i) => rowOf(r, id, i));

  const thumb = (r, x) => {
    const b = x.qObj, out = [];
    if (x.n === 1) { const s = songOf(r); if (s) out.push(`<button type="button" class="small sersong" data-song title="播放主題曲">🎵 ${esc(s.caption || '主題曲')}</button>`); }
    if (b.image) out.push(`<img src="${esc(b.image)}" alt="" title="${esc(b.image)}" loading="lazy">`);
    if (b.audio) out.push(`<button type="button" class="small" data-play="${esc(b.audio)}" title="${esc(b.audio)}">🔊 聽</button>`);
    if (b.video) out.push(`<span class="sermi" title="${esc(b.video)}">🎬 影片</span>`);
    return out.join('') || '<span class="sermi">（沒有素材）</span>';
  };

  function open(key) {
    const ss = ED.series(); if (!ss.length) return;
    const r = (key && roundOf(key)) || roundOf(ED.serKey) || ss[0];
    ED.close(); ED.serKey = r.key; document.body.classList.add('ser-mode');
    if (ED.tab !== 'series') { ED.tab = 'series'; ED.renderTabs(); }
    ED.renderList();
    if (S.key !== r.key) Object.assign(S, { key: r.key, sel: 0, panel: false, mode: 'round' });
    S.sel = Math.min(S.sel, r.ids.length);
    const song = songOf(r);
    $('#bar').innerHTML = `<h2>🔒 ${esc(r.key)}　${esc(r.name || '')}</h2><span class="serlockt" title="要調整題目或順序請告訴命題員；這裡的修改只寫進這組的改寫，原題不動">順序與組合鎖定・修改只寫進這組的改寫</span><span class="sp" style="flex:1"></span><button type="button" id="ser-revert" title="清掉這一組還沒送出的修改">還原</button>`;
    $('#ctl').innerHTML = '';
    const st = $('#stage'); st.className = 'stage serstage';
    st.innerHTML = `<div class="tltop">
        <div class="tlpv" id="ser-pvbox"><iframe id="ser-if" title="預覽"></iframe></div>
        <div class="tlside">
          <b class="tlsh">預覽</b>
          <div class="tlseg" id="ser-mode"><button type="button" data-mode="round">整關試播</button><button type="button" data-mode="one">這一題</button></div>
          <small class="sermi" id="ser-pvt"></small>
          <div class="tlbtns">
            <button type="button" data-pv="prev" title="投影畫面退一步">◀ 上一步</button><button type="button" data-pv="next" title="投影畫面前進一步">下一步 ▶</button>
            <button type="button" data-pv="reload" title="重新載入預覽（會套用剛剛的修改）">↺ 重來</button><button type="button" data-pv="fs" title="預覽放到全螢幕（Esc 離開）">⛶ 全螢幕</button>
          </div>
          <div class="tlside-song">${song ? `<b class="tlsh">🎵 主題曲</b><small class="sermi">${esc(song.caption || song.audio)}</small><audio id="ser-audio" controls preload="none" src="${esc(song.audio)}"></audio>` : '<b class="tlsh">🎵 主題曲</b><small class="sermi">這組還沒有主題曲</small>'}</div>
          <small class="sermi tlkeys">← → 切換片段・點時間軸上的片段，題目細節會顯示在下面</small>
          <div id="ser-panel"></div>
        </div>
      </div>
      <div id="ser-chk" class="serchk"></div>
      <div class="sertl" id="ser-tl"></div>`;
    bind(r);
    requestAnimationFrame(fitSide);
    updateChecks();
    renderPanel();
    loadPreview();
  }

  /* ---------- 大預覽 ---------- */
  let pvT = 0;
  function loadPreview(delay) {
    clearTimeout(pvT);
    const go = () => {
      const r = curRound(), f = $('#ser-if'); if (!r || !f) return;
      if (S.mode === 'one' && !(S.sel > 0)) S.mode = 'round';
      const id = S.mode === 'one' ? r.ids[S.sel - 1] : '';
      f.src = `index.html?preview=${encodeURIComponent(id || 'round:' + r.key)}&t=${Date.now()}`;
      const t = $('#ser-pvt'); if (t) t.textContent = id ? `第 ${S.sel} 題 ${id}（單題預覽是原題，未套用系列改寫；看改寫請用整關試播）` : `整關試播：${r.name || r.key}（套用目前的修改）`;
      document.querySelectorAll('#ser-mode button').forEach((b) => { b.classList.toggle('on', b.dataset.mode === S.mode); if (b.dataset.mode === 'one') b.disabled = !(S.sel > 0); });
    };
    if (delay) pvT = setTimeout(go, delay); else go();
  }
  const pvSend = (a) => { const f = $('#ser-if'); if (f && f.contentWindow) f.contentWindow.postMessage({ chillPreview: a }, location.origin); };

  /* ---------- 時間軸 ---------- */
  function renderTL() {
    const r = curRound(), box = $('#ser-tl'); if (!r || !box) return;
    const rows = rowsOf(r), song = songOf(r), n = rows.length + 1;
    const clip = (x) => {
      if (!x.it) return `<button type="button" class="tlclip miss ${STAGE_CLS(x.n)}${S.sel === x.n ? ' on' : ''}" data-sel="${x.n}" title="${esc(x.id)}：題庫裡找不到"><i class="tlbar"></i><span class="tlno">第 ${x.n} 題</span><span class="tlq">⚠ 找不到 ${esc(x.id)}</span></button>`;
      const w = S.per[x.n] || 0, q = x.q ? x.question : ED.qLabel(x.id, x.it);
      const dots = [1, 2, 3].map((k) => `<i class="${k <= x.level ? 'on' : ''}"></i>`).join('');
      return `<button type="button" class="tlclip ${STAGE_CLS(x.n)}${S.sel === x.n ? ' on' : ''}${w ? ' warn' : ''}" data-sel="${x.n}" title="第 ${x.n} 題・${STAGE(x.n)}・${esc(x.id)}\n${esc(q)}">
        <i class="tlbar"></i><span class="tlno">第 ${x.n} 題${w ? `<em class="tlw">⚠ ${w}</em>` : ''}</span>
        <span class="tlmeta"><u class="tlty${isOpen(x.type) ? ' open' : ''}">${esc(typeName(x.type))}</u><span class="tldots" title="難度 ${x.level || '未設定'}">${dots}</span></span>
        <span class="tlq">${esc(snip(q, 16))}</span></button>`;
    };
    const mus = (x) => {
      if (!song) return `<div class="tlmu none" data-sel="${x.n}"><span>—</span><span>—</span></div>`;
      const h = (part) => `<span class="m-${x.music[part]}" data-part="${part}" title="第 ${x.n} 題${part === 'q' ? '題目' : '答案'}畫面：主題曲${MUSIC_NAME[x.music[part]]}">${part === 'q' ? '題' : '答'}・${MUSIC_NAME[x.music[part]]}</span>`;
      return `<div class="tlmu${S.sel === x.n ? ' on' : ''}" data-sel="${x.n}" data-q="${x.music.q}" data-a="${x.music.a}">${h('q')}${h('a')}</div>`;
    };
    const fx = (x) => {
      const b = x.qObj || {}, k = b.video ? '🎬 影片' : b.audio ? '🔊 聲音' : '';
      return `<div class="tlfx" data-sel="${x.n}">${k ? `<span title="題目本身的${k.slice(3)}：${esc(b.video || b.audio)}">${k}</span>` : ''}</div>`;
    };
    box.innerHTML = `<div class="tlgrid" style="--n:${n}">
      <div class="tlhd tlhd-l">接力</div><svg class="tllinks" id="ser-links" aria-hidden="true"></svg>
      <div class="tlhd">畫面</div>
      <button type="button" class="tlclip intro${S.sel === 0 ? ' on' : ''}" data-sel="0" title="關卡介紹與過場卡（唯讀）"><i class="tlbar"></i><span class="tlno">關卡介紹</span><span class="tlmeta"><u class="tlty">唯讀</u></span><span class="tlq">🔒 ${esc(r.key)}・${r.ids.length} 題</span></button>
      ${rows.map(clip).join('')}
      <div class="tlhd">主題曲</div>
      <div class="tlmu none intro" data-sel="0" title="關卡介紹時主題曲還沒開始"><span>—</span></div>
      ${rows.map(mus).join('')}
      <div class="tlhd">題目音效</div><div class="tlfx" data-sel="0"></div>${rows.map(fx).join('')}
    </div>
    <div class="tllegend"><span><i class="m-play"></i>播放</span><span><i class="m-low"></i>小聲</span><span><i class="m-mute"></i>靜音</span><span class="sermi">階段：</span><span><i class="lg st-op"></i>開場</span><span><i class="lg st-1"></i>第一層</span><span><i class="lg st-2"></i>第二層</span><span><i class="lg st-3"></i>終極</span></div>`;
    drawLinks(rows);
  }
  // 接力箭頭：從「接的那一題」畫弧線到這一題
  function drawLinks(rows) {
    const svg = $('#ser-links'), box = $('#ser-tl'); if (!svg || !box) return;
    rows = rows || rowsOf(curRound());
    const sr = svg.getBoundingClientRect(); if (!sr.width) return;
    const cx = (n) => { const c = box.querySelector(`.tlclip[data-sel="${n}"]`); if (!c) return 0; const b = c.getBoundingClientRect(); return b.left + b.width / 2 - sr.left; };
    const H = sr.height, y = H - 2;
    const ls = rows.filter((x) => x.link && x.link < x.n);
    svg.setAttribute('viewBox', `0 0 ${sr.width} ${H}`);
    svg.innerHTML = `<defs><marker id="ser-ah" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="currentColor"/></marker></defs>` +
      (ls.length ? ls.map((x) => {
        const x1 = cx(x.link) + 6, x2 = cx(x.n) - 6, h = Math.min(H - 6, 8 + (x.n - x.link) * 5), on = S.sel === x.n || S.sel === x.link;
        return `<path class="${on ? 'on' : ''}" d="M${x1} ${y} C${x1} ${y - h} ${x2} ${y - h} ${x2} ${y}" marker-end="url(#ser-ah)"><title>第 ${x.n} 題接第 ${x.link} 題</title></path>`;
      }).join('') : `<text x="6" y="${H / 2 + 4}">還沒設定接力（在編輯面板的「接哪一題」設定）</text>`);
  }

  /* ---------- 編輯面板（點片段才展開） ---------- */
  function renderPanel() { renderPanel0(); fitSide(); }
  function renderPanel0() {
    const r = curRound(), box = $('#ser-panel'); if (!r || !box) return;
    if (!S.panel) { box.innerHTML = ''; return; }
    if (S.sel === 0) {
      const song = songOf(r);
      box.innerHTML = `<div class="tlpanel"><div class="tlph"><b>關卡介紹（唯讀）</b><span class="sermi">關卡介紹與過場卡由關卡設定產生，這裡不能改</span><span class="sp"></span><button type="button" class="small" data-close>收起 ▴</button></div>
        <p class="tip">名稱：${esc(r.name || r.key)}・${r.ids.length} 題・主題曲：${song ? esc(song.caption || song.audio) : '（沒有）'}${r.desc ? `<br>說明：${esc(r.desc)}` : ''}</p></div>`;
      return;
    }
    const rows = rowsOf(r), x = rows[S.sel - 1]; if (!x) { box.innerHTML = ''; return; }
    const head = (extra) => `<div class="tlph"><b class="sn">${x.n}</b><b>第 ${x.n} 題・${STAGE(x.n)}</b>${x.it ? `<button type="button" class="qid" data-openq="${esc(x.it.uid)}" title="打開原題">${esc(x.id)}</button><button type="button" class="small" data-pvq title="大預覽切到這一題">▶ 預覽這一題</button>` : `<span class="sermi">${esc(x.id)}</span>`}${extra || ''}<span class="sp"></span><button type="button" class="small" data-prevclip title="上一個片段（←）">◀</button><button type="button" class="small" data-nextclip title="下一個片段（→）">▶</button><button type="button" class="small" data-close>收起 ▴</button></div>`;
    if (!x.it) { box.innerHTML = `<div class="tlpanel" data-row="${x.n}">${head()}<p class="sermiss">⚠ 題庫裡找不到這題（${esc(x.id)}），可能還沒匯入或題號打錯</p></div>`; return; }
    const el = !x.q; // 圖卡展開的題目：沒有單一題目物件，只能看（主題曲設定照樣可改）
    const ws = checks(r).filter((c) => c.row === x.n && c.lv !== 'ok');
    const btns = (f, opts, v) => `<div class="serch" data-f="${f}">${opts.map(([k, l]) => `<button type="button" class="${String(k) === String(v) ? 'on' : ''}" data-v="${k}">${l}</button>`).join('')}</div>`;
    const inh = (f) => (x.has(f) ? '' : ' inherit');
    const links = ['<option value="">—</option>'].concat(rows.slice(0, x.n - 1).map((p) => `<option value="${p.n}"${x.link === p.n ? ' selected' : ''}>第 ${p.n} 題・${esc(snip(p.question || p.id, 10))}</option>`)).join('');
    const def = musicDef(x.av, x.n);
    const mnote = (part) => (x.music[part] === def[part] ? '預設' : '已改');
    box.innerHTML = `<div class="tlpanel" data-row="${x.n}">${head(ws.length ? `<span class="pdtag">⚠ ${ws.filter((c) => c.lv === 'warn').length || 'ℹ'}</span>` : '')}
      ${ws.length ? `<ul class="tlpw">${ws.map((c) => `<li class="${c.lv}">${c.lv === 'warn' ? '⚠' : 'ℹ'} ${esc(c.text)}</li>`).join('')}</ul>` : ''}
      <div class="tlpg">
        <div class="tlpc">
          <div class="fld"><b>作答方式</b>${el ? `<span>${esc(typeName(x.type))}</span>` : btns('type', TYPES, x.type)}</div>
          <div class="fld"><b>難度</b>${el ? `<span>${x.level || '—'}</span>` : btns('level', LEVELS, x.level)}</div>
          <div class="fld"><b>接哪一題</b>${x.n === 1 ? '<span class="sermi">第 1 題不用接</span>' : `<select data-f="link">${links}</select>`}</div>
          <div class="fld"><b>主題曲・題目畫面 <small>${mnote('q')}</small></b>${btns('music-q', MUSIC, x.music.q)}</div>
          <div class="fld"><b>主題曲・答案畫面 <small>${mnote('a')}</small></b>${btns('music-a', MUSIC, x.music.a)}</div>
          <small class="sermi">預設：題目畫面${MUSIC_NAME[def.q]}${x.av ? (x.n === 1 ? '（這題有自己的聲音／影片）' : '（這題自己的聲音播放時主題曲會自動暫停）') : ''}、答案畫面${MUSIC_NAME[def.a]}</small>
        </div>
        <div class="tlpc">
          <div class="fld"><b>題目（系列問法）</b>${el ? `<span class="sermi">${esc(ED.qLabel(x.id, x.it))}（圖卡題目，請打開原題修改）</span>` : `<textarea data-f="question" rows="3" class="${inh('question')}">${esc(x.question)}</textarea><small class="serinfo"><span data-len>${plainLen(x.question)} 字</span><span data-inh>${x.has('question') ? '系列問法' : '沿用原題'}</span></small>`}</div>
          <div class="fld"><b>答案（唯讀）</b><span class="tlans">${esc(x.answer) || '<span class="sermi">—</span>'}</span></div>
          <div class="fld"><b>素材</b><div class="cm">${thumb(r, x)}</div></div>
        </div>
        <div class="tlpc">
          ${el ? '' : x.type === 'choice' ? `<div class="fld"><b>錯誤選項</b><textarea data-f="wrong" rows="3" class="${inh('wrong')}" placeholder="一列一個，或用逗號分開">${esc(x.wrong.join('\n'))}</textarea><small class="serinfo"><span data-wn>${x.wrong.length} 個</span></small></div>` : ''}
          ${el ? '' : `<div class="fld"><b>提示</b><textarea data-f="tip" rows="2" class="${inh('tip')}">${esc(x.tip)}</textarea></div>
          <div class="fld"><b>說明</b><textarea data-f="note" rows="3" class="${inh('note')}">${esc(x.note)}</textarea></div>`}
        </div>
      </div></div>`;
  }

  // 選取片段；panel：true＝展開、false＝收起、undefined＝維持
  function select(n, panel) {
    const r = curRound(); if (!r) return;
    S.sel = Math.max(0, Math.min(r.ids.length, n));
    if (panel !== undefined) S.panel = panel;
    renderTL(); renderPanel();
    if (S.mode === 'one') loadPreview(S.sel > 0 ? 350 : 0);
    document.querySelectorAll('#ser-mode button[data-mode="one"]').forEach((b) => (b.disabled = !(S.sel > 0)));
  }
  const showPanel = () => { fitSide(); const p = $('#ser-panel'); if (p) p.scrollTop = 0; };
  // 右側欄高度跟預覽一樣高，題目細節在欄內捲動，時間軸留在預覽正下方
  const fitSide = () => { const pv = $('#ser-pvbox'), sd = document.querySelector('.tlside'); if (pv && sd) { sd.style.height = pv.offsetHeight + 'px'; const pn = $('#ser-panel'); sd.classList.toggle('haspn', !!(pn && pn.firstElementChild)); } };
  window.addEventListener('resize', () => { if (ED.tab === 'series') fitSide(); });

  // 主題曲設定：和預設相同的部分不寫；兩個都預設就刪掉 music
  function setMusic(r, x, part, v) {
    const def = musicDef(x.av, x.n), cur = Object.assign({}, x.music, { [part]: v }), out = {};
    ['q', 'a'].forEach((k) => { if (cur[k] !== def[k]) out[k] = cur[k]; });
    setField(r, x.id, 'music', out);
  }

  function bind(r) {
    const st = $('#stage');
    $('#ser-revert').onclick = () => { delete ED.draft[keyOf(r)]; ED.saveDraft(); open(r.key); ED.renderTabs(); };
    $('#ser-mode').onclick = (e) => { const b = e.target.closest('[data-mode]'); if (!b || b.disabled) return; S.mode = b.dataset.mode; loadPreview(); };
    st.querySelector('.tlbtns').onclick = (e) => {
      const b = e.target.closest('[data-pv]'); if (!b) return;
      const a = b.dataset.pv;
      if (a === 'reload') loadPreview();
      else if (a === 'fs') { const box = $('#ser-pvbox'); if (document.fullscreenElement) document.exitFullscreen(); else if (box && box.requestFullscreen) box.requestFullscreen().catch(() => ED.toast('這個瀏覽器不能全螢幕')); }
      else pvSend(a);
    };
    $('#ser-tl').addEventListener('click', (e) => {
      const c = e.target.closest('[data-sel]'); if (!c) return;
      const n = +c.dataset.sel;
      if (S.sel === n && S.panel) select(n, false); else { select(n, true); showPanel(); }
    });
    const pn = $('#ser-panel');
    pn.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if ('close' in b.dataset) { select(S.sel, false); return; }
      if ('prevclip' in b.dataset) { select(S.sel - 1); return; }
      if ('nextclip' in b.dataset) { select(S.sel + 1); return; }
      if (b.dataset.openq) { ED.open(b.dataset.openq); return; }
      if ('pvq' in b.dataset) { S.mode = 'one'; loadPreview(); $('#ser-pvbox').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); return; }
      if ('song' in b.dataset) { const au = $('#ser-audio'); if (au) { if (au.paused) au.play().catch(() => ED.toast('主題曲播放不了，可能還沒上傳到網站')); else au.pause(); } return; }
      if (b.dataset.play) { let au = $('#ser-clip'); if (!au) { au = document.createElement('audio'); au.id = 'ser-clip'; au.hidden = true; st.appendChild(au); } if (au.getAttribute('src') === b.dataset.play && !au.paused) au.pause(); else { au.src = b.dataset.play; au.play().catch(() => ED.toast('這個音檔播放不了')); } return; }
      const grp = b.closest('.serch'); if (!grp || !(S.sel > 0)) return;
      const x = rowOf(r, r.ids[S.sel - 1], S.sel - 1), f = grp.dataset.f;
      if (f === 'music-q' || f === 'music-a') setMusic(r, x, f.slice(-1), b.dataset.v);
      else setField(r, x.id, f, b.dataset.v);
      renderPanel(); updateChecks();
    });
    pn.addEventListener('input', (e) => {
      const t = e.target, f = t.dataset.f; if (!f || f === 'link' || !(S.sel > 0)) return;
      const id = r.ids[S.sel - 1], tr = t.closest('.tlpanel');
      setField(r, id, f, f === 'wrong' ? t.value.split(/[\n,，]/) : t.value);
      const x = rowOf(r, id, S.sel - 1);
      t.classList.toggle('inherit', !x.has(f));
      if (f === 'question') { $('[data-len]', tr).textContent = `${plainLen(x.question)} 字`; $('[data-inh]', tr).textContent = x.has('question') ? '系列問法' : '沿用原題'; }
      if (f === 'wrong') $('[data-wn]', tr).textContent = `${x.wrong.length} 個`;
      updateChecks();
    });
    pn.addEventListener('change', (e) => {
      const t = e.target; if (t.dataset.f !== 'link' || !(S.sel > 0)) return;
      setField(r, r.ids[S.sel - 1], 'link', t.value); updateChecks();
    });
    $('#ser-chk').addEventListener('click', (e) => {
      const g = e.target.closest('[data-go]');
      if (g) { select(+g.dataset.go, true); showPanel(); return; }
      const h = e.target.closest('[data-chk]'); if (!h) return;
      chkOpen.set(!chkOpen.get()); updateChecks();
    });
  }

  /* ---------- 自動檢查（可收合卡片）＋時間軸 ⚠ 數 ---------- */
  function updateChecks() {
    const r = roundOf(ED.serKey), box = $('#ser-chk'); if (!r || !box) return;
    const cs = checks(r), w = cs.filter((c) => c.lv === 'warn').length, inf = cs.filter((c) => c.lv === 'info').length, on = chkOpen.get();
    const icon = { ok: '✅', warn: '⚠', info: 'ℹ' };
    box.classList.toggle('open', on);
    box.innerHTML = `<button type="button" class="serchk-h" data-chk aria-expanded="${on}"><span class="ar">${on ? '▾' : '▸'}</span><b>自動檢查</b><span>${w ? `<b class="warn">⚠ ${w} 項</b>` : '✅ 全部通過'}${inf ? `・ℹ ${inf} 項提醒` : ''}${ED.draft[keyOf(r)] ? '・<b class="warn">✎ 有未送出的修改（按右上角「儲存」）</b>' : ''}</span><small class="sermi">${on ? '點這裡收起' : '點這裡看細項'}</small></button>
      ${on ? `<ul>${cs.map((c) => `<li class="${c.lv}">${c.row && c.lv !== 'ok' ? `<button type="button" data-go="${c.row}" title="跳到第 ${c.row} 題">${icon[c.lv]} ${esc(c.text)}</button>` : `<span>${icon[c.lv]} ${esc(c.text)}</span>`}</li>`).join('')}</ul>` : ''}`;
    S.per = {}; cs.filter((c) => c.lv === 'warn' && c.row).forEach((c) => { S.per[c.row] = (S.per[c.row] || 0) + 1; });
    renderTL();
  }

  // ←→ 切換片段（焦點在輸入框、對話框開著時不動）
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    if (ED.tab !== 'series' || !document.body.classList.contains('ser-mode') || !S.key || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.target.matches && e.target.matches('input, select, textarea, [contenteditable]')) return;
    if (document.querySelector('.modal:not([hidden])')) return;
    e.preventDefault(); select(S.sel + (e.key === 'ArrowRight' ? 1 : -1));
  });
  window.addEventListener('resize', () => { if (document.body.classList.contains('ser-mode')) drawLinks(); });

  ED.seriesPane = {
    tabHTML, listHTML, ovOf, checks,
    // 打開這一組；n（1～10）＝直接選取第 n 題並展開編輯面板（實際畫面分頁的「素材編輯」連結用）
    open: (key, n) => { open(key); if (n > 0) { select(n, true); showPanel(); } },
    // 載入時：關卡還在、內容和題庫不同才保留草稿
    keepDraft: (key, d) => { const r = roundOf(key); return !!(r && d && d.override && !same(d.override, r.override || {})); },
  };
})();
