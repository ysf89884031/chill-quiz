/* 題庫編輯頁：最上層分頁「整關試播｜素材編輯」＋「整關試播」分頁（2026-12-21 改版，老大定案；樣本見 inbox/產出/2026-12-21_編輯頁狂人_整關試播改版樣本v2/）
   - 素材編輯：原本所有的編輯功能（圖片／聲音／影片）照舊
   - 整關試播左欄：搜尋框＋切換「題組｜關卡｜未審查題目」，最多兩層、可收合，每行右側小字數量
       題組頁：rounds.json 的 groups → 關卡（不含 demo）；最後一組「未組成題組」＝已組好但不在任何題組的關卡
       關卡頁：系列關卡／知識題（冷知識、硬知識合併，12-30）／品牌／動畫／影視／歌曲／未組成關卡（只放散題＝題庫中沒排進任何關卡的題目）
       未審查題目頁：命題員送來、還沒進題庫的題目（讀 bank/pending.json；沒有這個檔就讀 inbox/產出/2026-12-21_中二命題員_冷知識與學校知識/ 三個檔），照批次（冷知識、硬知識、2027）分組
   - 中欄：按鈕（上一步、下一步、重來、全螢幕、全螢幕整關試播）在投影預覽上方；預覽是 iframe：index.html?preview=round:<關卡 key>
   - 右欄：題組＝動作（確認／回未審）＋題組名稱＋說明；關卡＝動作（核准關卡／回未審）＋關卡名稱＋頁面清單（每行一頁，素材寫在第二行，點一行中欄跳到那一頁）；
           未審查題目＝動作（送審查／不採用，按了自動跳下一題）＋可直接改字的欄位＋素材下拉選單
   - 草稿與匯出（js/editor.js resultText 的 'act:' 前綴，值 {line: {…}}，整行原樣匯出）：
       關卡 act:round:<key>  → {"round": key, "name"?, "action": "核准"｜"回未審", "ids"?: [按核准時 rounds.json 這關的題號]}（只有「核准」帶 ids）
       題組 act:group:<key>  → {"group": key, "name"?, "desc"?, "rounds"?: [改過的關卡順序，含 demo], "action"?: "確認"｜"回未審"}（rounds：老大 2026-12-30 右欄新增／刪除／排序，命題員寫進 rounds.json groups）
       題目 act:q:<題號>     → {"id", type?, question?, answer?, wrong?, note?, qMat?, aMat?, optMat?, "action": "送審查"｜"不採用"}（qMat／aMat＝素材編號、optMat＝選項文字→素材編號）
         type＝老大改了作答方式（truefalse 是非／choice 選擇／order 排順序／open 問答），命題員照新作答方式調整內容（老大 2026-12-28）
       未審查題目快捷鍵（老大 2026-12-28）：A 送審查、S 略過（不做任何變更，跳下一題）、D 不採用、Q 上一題；打字中與素材選單開著時不作用
   - 關卡核准（2026-12-26 老大定案）：bank/review.json 的 approvedRounds：{"<關卡 key>": {"date", "ids"}}（沒有欄位或讀不到＝空的）。
       已核准＝有這個 key 且 ids 跟 rounds.json 這關現在的 ids 完全一樣（含順序）；有 key 但不一樣＝改過，自動退回未核准。
       右欄狀態先看草稿動作再看檔案；左欄關卡名稱旁：未核准／需重新核准 膠囊，已核准不顯示。locked 欄位這裡不再讀。
   - 目前播到哪一頁：同源讀 iframe 的畫面（#stage 的 data-screen／is-revealed、.q-progress 的 .cur）；這一場實際出的題號與題目用 iframe 的 QUIZ.roundSet 掛上取得。app.js 完全沒動。 */
(function () {
  'use strict';
  if (!window.ED) return;
  const { $, esc } = ED;
  const KEYR = 'chill-editor-live-round', KEYM = 'chill-editor-live-mode';
  const L = { mode: 'group', sel: null, key: '', pv: '', ids: [], pages: [], pgi: -1, cur: -1, screen: '', revealed: false, timer: 0, hookT: 0, open: {}, view: 'edit', last: null, loadN: 0, q: '', setObj: null, goTok: 0, jump: -1, uq: '', ddOpen: null, pend: null, pendP: null, approved: null, apprP: null };
  const MODES = [['group', '題組'], ['round', '關卡'], ['unrev', '未審查題目']];
  const SCREEN = { intro: '標題頁', q: '題目', gap: '說明頁', material: '素材頁', setend: '小結頁', result: '結算', title: '開始中', menu: '選單' };
  const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { /* 無痕模式 */ } return null; };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  // 整關試播用的關卡＝rounds＋獨立關卡 freeRounds（老大 2026-12-30「品牌還是只有1關」：free-logo2 等也要能試播、核准）
  const allRounds = () => ED.rounds.concat(ED.freeRounds || []);
  const roundByKey = (k) => allRounds().find((r) => r.key === k) || null;
  const disp = (n) => String(n || '').replace(/^我是誰/, '猜人物'); // 只改編輯頁顯示，不改資料

  /* ---------- 分頁切換 ---------- */
  function markTabs() {
    const v = L.view === 'edit' && ED.tab === 'series' ? 'live' : L.view;
    document.querySelectorAll('#mtabs [data-view]').forEach((b) => b.classList.toggle('on', b.dataset.view === v));
  }
  ED.markTabs = markTabs;
  function leaveEdit() {
    L.last = ED.cur ? { uid: ED.cur.uid } : null;
    document.querySelectorAll('#edit-body audio, #edit-body video').forEach((m) => { try { m.pause(); } catch (e) { /* 略過 */ } });
    ED.close();
    ['#bar', '#ctl', '#stage', '#side'].forEach((s) => { $(s).innerHTML = ''; });
    $('#vpills') && ($('#vpills').innerHTML = '');
  }
  function backEdit() {
    const last = L.last; L.last = null;
    if (last && last.uid && ED.items.some((x) => x.uid === last.uid)) { ED.open(last.uid); return; }
    const b = document.querySelector('#tabs [data-tab].on') || document.querySelector('#tabs [data-tab]');
    if (b) b.click();
  }
  ED.setView = (v, opt) => {
    opt = opt || {};
    if (v === L.view && !opt.force) return;
    const was = L.view; L.view = v;
    ED.toastClear && ED.toastClear();
    if (v === 'live') {
      if (was === 'edit') leaveEdit();
      document.body.classList.add('live-mode');
      $('#edit-body').hidden = true; $('#live-body').hidden = false;
      markTabs();
      const m = store(KEYM);
      L.mode = MODES.some((x) => x[0] === m) ? m : 'group';
      if (opt.round) { L.mode = 'round'; L.key = opt.round; }
      else if (opt.mode && MODES.some((x) => x[0] === opt.mode)) L.mode = opt.mode;
      enterMode(opt.round);
    } else {
      stopLive();
      document.body.classList.remove('live-mode');
      $('#live-body').hidden = true; $('#edit-body').hidden = false;
      markTabs();
      if (!opt.skipOpen) backEdit();
      window.dispatchEvent(new Event('resize'));
    }
  };
  // 「素材編輯」連結：切到素材編輯分頁並打開這一題（等同網址 ?open=<題號>）
  ED.goEdit = (qid, roundKey) => {
    const r = roundKey && roundByKey(roundKey), it = ED.itemOfQid(qid);
    L.view !== 'edit' && ED.setView('edit', { skipOpen: true });
    L.last = null;
    const n = r && r.series ? r.ids.indexOf(qid) + 1 : 0;
    if (r && r.series && n > 0 && ED.seriesPane) { ED.tab = 'series'; ED.renderTabs(); ED.renderList(); ED.seriesPane.open(r.key, n); return; }
    if (it) { ED.open(it.uid); return; }
    ED.toast(`題庫裡找不到 ${qid}`);
    backEdit();
  };
  $('#mtabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-view]'); if (!b) return;
    if (b.dataset.view === 'edit' && L.view === 'edit' && ED.tab === 'series') { const t = document.querySelector('#tabs [data-tab]'); if (t) t.click(); return; }
    ED.setView(b.dataset.view);
  });

  /* ---------- 草稿：關卡、題組、未審查題目的動作與修改（匯出見 js/editor.js 的 'act:'） ---------- */
  const AK = 'act:';
  const lineOf = (key) => (ED.draft[AK + key] && ED.draft[AK + key].line) || null;
  function setLine(key, fn, base) {
    const o = Object.assign({}, lineOf(key) || base);
    fn(o);
    const keys = Object.keys(o).filter((k) => o[k] !== undefined && o[k] !== '' && !(Array.isArray(o[k]) && !o[k].length) && !(o[k] && typeof o[k] === 'object' && !Array.isArray(o[k]) && !Object.keys(o[k]).length));
    const clean = {}, ORD = [Object.keys(base || {})[0], 'name', 'desc', 'type', 'question', 'answer', 'wrong', 'note', 'qMat', 'aMat', 'optMat', 'action'];
    ORD.concat(keys).forEach((k) => { if (k && keys.includes(k) && !(k in clean)) clean[k] = o[k]; });
    // 只剩識別欄位（round／group／id）＝沒有修改
    const idk = base && Object.keys(base)[0];
    if (keys.filter((k) => k !== idk).length) ED.draft[AK + key] = { line: clean }; else delete ED.draft[AK + key];
    ED.saveDraft();
  }
  const roundAct = (k) => (lineOf('round:' + k) || {}).action || '';
  const sameIds = (a, b) => Array.isArray(a) && a.length === b.length && a.every((x, i) => x === b[i]);
  // 檔案裡的核准狀態：'ok' 已核准、'stale' 核准後關卡改過、'' 沒核准過
  const fileAppr = (r) => { const x = L.approved && L.approved[r.key]; return !x ? '' : sameIds(x.ids, r.ids) ? 'ok' : 'stale'; };
  // 畫面上的狀態：草稿動作優先（草稿核准的 ids 跟現在不同＝按完之後關卡又改了）
  function apprState(r) {
    const a = roundAct(r.key);
    if (a === '核准') return sameIds(lineOf('round:' + r.key).ids, r.ids) ? 'draft' : 'stale';
    if (a === '回未審') return '';
    return fileAppr(r);
  }
  const stateText = (r) => {
    const st = apprState(r);
    if (st === 'draft') return '已按核准，尚未送出';
    if (st === 'ok') { const d = L.approved[r.key].date; return d ? `已核准（${d}）` : '已核准'; }
    return st === 'stale' ? '未核准（核准後關卡改過，請重新試播核准）' : '未核准';
  };
  const apprCap = (r) => { if (r.demo) return '';   // 示範關不用核准，一律出現（老大 2026-12-31 卡片「示範關不用核准」）
    const st = apprState(r); return st === 'stale' ? '<b class="cap-re">需重新核准</b>' : st ? '' : '<b class="cap-un">未核准</b>'; };
  const roundName = (r) => (lineOf('round:' + r.key) || {}).name || disp(r.name || r.key);
  const groupName = (g) => (lineOf('group:' + g.key) || {}).name || g.name || g.key;
  // 題組的關卡清單：草稿改過就用草稿（老大 2026-12-30：右欄可以新增／刪除／排序關卡；匯出 {"group", "rounds": [...]}，由命題員寫進 rounds.json）
  const gRounds = (g) => ((lineOf('group:' + g.key) || {}).rounds || g.rounds).slice();
  async function loadApproved() {
    if (L.apprP) return L.apprP;
    L.apprP = (async () => {
      let j = null;
      try { j = await (await fetch('bank/review.json?v=' + Date.now(), { cache: 'no-store' })).json(); } catch (e) { /* 離線或沒有檔案 */ }
      const ap = j && j.approvedRounds;
      L.approved = ap && typeof ap === 'object' ? ap : {};
    })();
    return L.apprP;
  }

  /* ---------- 分類 ---------- */
  const ANIME = new Set(['動漫', '動畫片頭', '鋼之鍊金術師', '進擊的巨人', '關於我轉生變成史萊姆這檔事', '猜人物', '美食獵人']);
  const SONG = new Set(['猜歌手', '猜歌名', '歌詞填空', '空耳', '經典老歌', '西洋流行', '主題曲', '周杰倫', '動漫主題曲']);
  const BANK_CAT = { cold: '知識題', anime: '動畫', pic: '動畫', who: '動畫', brand: '品牌', ksong: '歌曲', hard: '知識題', film: '影視' };
  L.unmatched = [];
  function catOf(r) {
    if (r.series) return '系列關卡';
    const t = r.topic;
    if (['冷知識', '硬知識', '知識', '學校知識', '生活安全', '2027新年'].includes(t)) return '知識題';   // 冷知識、硬知識合併成知識題（老大 2026-12-30）
    if (['品牌', '影視'].includes(t)) return t;
    if (['猜台詞', '周星馳'].includes(t) || /^影視・/.test(r.name || '')) return '影視';   // 獨立關卡的影視類（12-30）
    if (ANIME.has(t)) return '動畫';
    if (SONG.has(t)) return '歌曲';
    // 對不到的（含示範關）：照題目內容，題目最多的來源歸哪類就歸哪類
    const c = {};
    r.ids.forEach((id) => { const k = BANK_CAT[String(id).split('-')[0]]; if (k) c[k] = (c[k] || 0) + 1; });
    const best = Object.keys(c).sort((a, b) => c[b] - c[a])[0] || '動畫';
    if (!r.demo && !L.unmatched.includes(r.key)) L.unmatched.push(r.key);
    return best;
  }
  const CATS = ['系列關卡', '知識題', '品牌', '動畫', '影視', '歌曲'];
  const nQ = (r) => (r.pick > 0 ? Math.min(r.pick, r.ids.length) : r.ids.length);
  // 散題：題庫中 status 不是 off、沒有出現在任何關卡（rounds）裡的題目
  function looseQs() {
    const used = new Set(); allRounds().forEach((r) => r.ids.forEach((id) => used.add(id)));
    const usedEl = (id) => allRounds().some((r) => r.ids.some((x) => x.startsWith(id + '-')));
    const matOk = (mid) => { const m = ED.items.find((x) => x.mat && x.id === mid); if (!m) return false; const s = ED.stateOf(m); return s.state === '已核准' && !!s.solo; };
    const out = [];
    ED.items.forEach((it) => {
      if (it.src !== 'bank' || it.mat || it.music || it.vid || it.done || !it.raw) return;
      if (it.element) {
        if ((it.raw.status || 'on') === 'off' || usedEl(it.id)) return;
        if (it.raw.mid && !matOk(it.raw.mid)) return;
        if (Array.isArray(it.raw.asks) && !it.raw.asks.length) return;
        out.push({ id: it.id, text: it.label || it.id, el: true });
        return;
      }
      if (!it.raw.type || (it.raw.status || 'on') === 'off' || used.has(it.id)) return;
      out.push({ id: it.id, text: txOf(it.raw.question) });
    });
    return out;
  }
  const tx = (b) => (b == null ? '' : typeof b === 'boolean' ? (b ? '對' : '錯') : typeof b === 'object' ? b.text || '' : String(b));
  const txOf = tx;
  const oneLine = (s) => String(s || '').replace(/\s+/g, ' ').trim();

  /* ---------- 左欄 ---------- */
  function renderBar() {
    $('#live-lbar').innerHTML = `<input id="lv-search" type="search" placeholder="搜尋…" value="${esc(L.q)}" autocomplete="off"><div class="lvmode lv3" id="lv-mode" role="tablist" aria-label="檢視方式">${MODES.map(([k, n]) => `<button type="button" role="tab" data-lmode="${k}" class="${k === L.mode ? 'on' : ''}">${n}</button>`).join('')}</div>`;
  }
  const sec = (id, name, cnt, open, body, on) => `<button type="button" class="sec-h lvs${on ? ' on' : ''}" data-sec="${esc(id)}"><span class="ar">${open ? '▾' : '▸'}</span><span class="nm">${esc(name)}</span><span class="cnt">${cnt}</span></button>${open ? body : ''}`;
  const roundRow = (r, cnt, g, no) => `<button type="button" class="item lvr${L.sel && L.sel.t === 'round' && L.sel.k === r.key && (!g || L.sel.g === g) ? ' on' : ''}" data-lr="${esc(r.key)}"${g ? ` data-lg="${esc(g)}"` : ''}><span class="lb">${no ? `<small class="lv-no">第 ${no} 關</small>` : ''}${esc(roundName(r))}</span>${apprCap(r)}${cnt ? `<span class="cnt">${cnt}</span>` : ''}</button>`;
  // 分組標題的關卡數：前面加「已核准 N 關」（只算 review.json 已核准且關卡沒改過的；老大 2026-12-31）
  const apprCnt = (rs) => `<span class="cnt-ok">已核准 ${rs.filter((r) => fileAppr(r) === 'ok').length} 關</span>｜${rs.length} 關`;
  // 題數不到 10 題，在題數左邊加提醒圖示（老大 2026-12-31）
  const qCnt = (r) => (nQ(r) < 10 && !r.demo ? `<b class="cnt-warn" title="不到 10 題">⚠</b>` : '') + `${nQ(r)} 題`;
  const looseRow = (q) => `<button type="button" class="item lvr${L.sel && L.sel.t === 'loose' && L.sel.k === q.id ? ' on' : ''}" data-lq="${esc(q.id)}"><span class="lb">${esc(oneLine(q.text).slice(0, 20))}<small>${esc(q.id)}</small></span></button>`;
  function listGroups(kw) {
    const has = (s) => !kw || String(s).toLowerCase().includes(kw);
    const used = new Set(), out = [];
    ED.groups.forEach((g) => {
      const rs = gRounds(g).filter((k) => k !== 'demo').map(roundByKey).filter(Boolean);
      rs.forEach((r) => used.add(r.key));
      const gm = has(groupName(g)), show = rs.filter((r) => gm || has(roundName(r)));
      if (kw && !gm && !show.length) return;
      const open = kw ? true : (g.key in L.open ? L.open[g.key] : true);   // 題組預設展開，方便逐關審查（老大 2026-12-31「放到編輯頁…根據它裡面的內容去做審查」）
      out.push(sec('g:' + g.key, groupName(g), apprCnt(rs), open, show.map((r) => roundRow(r, qCnt(r), g.key, gRounds(g).indexOf(r.key) + 1)).join(''), L.sel && L.sel.t === 'group' && L.sel.k === g.key));
    });
    const rest = allRounds().filter((r) => !r.demo && !used.has(r.key));
    const show = rest.filter((r) => has('未組成題組') || has(roundName(r)));
    if (!kw || show.length) {
      const open = kw ? true : ('rest' in L.open ? L.open.rest : !!(L.sel && L.sel.t === 'round' && L.sel.g === 'rest'));
      out.push(sec('rest', '未組成題組', apprCnt(rest), open, show.map((r) => roundRow(r, '', 'rest')).join(''), false));
    }
    return out.join('') || '<p class="empty" style="padding:12px 16px">沒有符合的題組。</p>';
  }
  function listRounds(kw) {
    const has = (s) => !kw || String(s).toLowerCase().includes(kw);
    const by = {}; CATS.forEach((c) => { by[c] = []; });
    L.unmatched = [];
    allRounds().forEach((r) => { by[catOf(r)].push(r); });
    const out = [];
    CATS.forEach((c) => {
      const rs = by[c].slice().sort((a, b) => roundName(a).localeCompare(roundName(b), 'zh-Hant', { numeric: true }));
      const cm = has(c), show = rs.filter((r) => cm || has(roundName(r)));
      if (kw && !cm && !show.length) return;
      const open = kw ? true : (c in L.open ? L.open[c] : !!(L.sel && L.sel.t === 'round' && L.sel.c === c));
      out.push(sec('c:' + c, c, apprCnt(rs), open, show.map((r) => roundRow(r, qCnt(r))).join(''), false));
    });
    const loose = L.loose || (L.loose = looseQs());
    const show = loose.filter((q) => has('未組成關卡') || has(oneLine(q.text)) || has(q.id));
    if (!kw || show.length) {
      const open = kw ? true : ('loose' in L.open ? L.open.loose : !!(L.sel && L.sel.t === 'loose'));
      out.push(sec('loose', '未組成關卡', `${loose.length} 題`, open, show.map(looseRow).join(''), false));
    }
    return out.join('');
  }
  function listUnrev(kw) {
    if (!L.pend) return '<p class="empty" style="padding:12px 16px">讀取未審查題目中…</p>';
    const has = (s) => !kw || String(s).toLowerCase().includes(kw);
    const out = [];
    L.pend.forEach((b) => {
      const bm = has(b.name), show = b.items.filter((q) => bm || has(oneLine(tx(q.question))) || has(q.id));
      if (kw && !bm && !show.length) return;
      const open = kw ? true : (('u:' + b.name) in L.open ? L.open['u:' + b.name] : !!(L.uq && b.items.some((q) => q.id === L.uq)));
      out.push(sec('u:' + b.name, b.name, `${b.items.length} 題`, open, show.map((q) => {
        const a = (lineOf('q:' + q.id) || {}).action;
        return `<button type="button" class="item lvr${L.uq === q.id ? ' on' : ''}${a ? ' done' : ''}" data-uq="${esc(q.id)}"><span class="lb">${esc(oneLine(qLine(q)).slice(0, 24))}</span>${a ? `<b class="cap-${a === '送審查' ? 'ok' : 'no'}">${a === '送審查' ? '已送審' : '不採用'}</b>` : ''}</button>`;
      }).join(''), false));
    });
    return out.join('') || '<p class="empty" style="padding:12px 16px">沒有未審查的題目。</p>';
  }
  const qLine = (q) => ((lineOf('q:' + q.id) || {}).question != null ? lineOf('q:' + q.id).question : tx(q.question));
  function renderList() {
    const kw = L.q.trim().toLowerCase(), box = $('#live-list'), sc = box.scrollTop;
    box.innerHTML = L.mode === 'group' ? listGroups(kw) : L.mode === 'round' ? listRounds(kw) : listUnrev(kw);
    box.scrollTop = sc;
  }
  $('#live-lbar').addEventListener('click', (e) => {
    const b = e.target.closest('[data-lmode]'); if (b) setMode(b.dataset.lmode);
  });
  $('#live-lbar').addEventListener('input', (e) => {
    if (e.target.id !== 'lv-search') return;
    L.q = e.target.value; renderList();
  });
  $('#live-list').addEventListener('click', (e) => {
    const h = e.target.closest('.sec-h');
    if (h) {
      const id = h.dataset.sec, open = h.querySelector('.ar').textContent === '▾', key = id.replace(/^[gcu]:/, '');
      L.open[id.startsWith('g:') || id.startsWith('c:') ? key : id] = !open;
      if (id.startsWith('g:') && !open) { selectGroup(key); return; }
      if (id.startsWith('g:') && !(L.sel && L.sel.t === 'group' && L.sel.k === key)) { L.open[key] = true; selectGroup(key); return; }
      renderList(); return;
    }
    const r = e.target.closest('[data-lr]'); if (r) { selectRound(r.dataset.lr, r.dataset.lg); return; }
    const q = e.target.closest('[data-lq]'); if (q) { selectLoose(q.dataset.lq); return; }
    const u = e.target.closest('[data-uq]'); if (u) selectUq(u.dataset.uq);
  });
  function setMode(m) {
    if (m === L.mode || !MODES.some((x) => x[0] === m)) return;
    ED.toastClear && ED.toastClear();
    stopLive(); L.mode = m; store(KEYM, m); L.q = '';
    enterMode();
  }
  function enterMode(wantRound) {
    L.loose = null;
    renderBar(); renderList();
    if (L.mode === 'unrev') { enterUnrev(); return; }
    document.body.classList.remove('lv-unrev');
    loadApproved().then(() => { renderList(); if (L.view === 'live' && L.mode !== 'unrev' && L.sel && L.sel.t === 'round') renderSide(); });
    const key = wantRound || (L.sel && L.sel.t === 'round' && roundByKey(L.sel.k) ? L.sel.k : '') || '';
    if (L.mode === 'group') {
      const g = ED.groups[0];
      if (key && roundByKey(key)) { const gg = ED.groups.find((x) => x.rounds.includes(key)); selectRound(key, gg ? gg.key : 'rest'); }
      else if (g) selectGroup(g.key); else empty();
    } else if (key && roundByKey(key)) selectRound(key);
    else { const r = ED.rounds.find((x) => !x.demo && !x.series) || ED.rounds[0]; if (r) selectRound(r.key); else empty(); }
  }
  function empty() { $('#live-bar').innerHTML = ''; $('#live-stage').innerHTML = '<p class="tip">rounds.json 裡沒有關卡。</p>'; $('#live-side').innerHTML = ''; }

  /* ---------- 選取：題組、關卡、散題 ---------- */
  function selectGroup(key) {
    const g = ED.groups.find((x) => x.key === key); if (!g) return;
    L.sel = { t: 'group', k: key }; L.open[key] = true;
    const first = gRounds(g).filter((k) => k !== 'demo').map(roundByKey).find(Boolean);
    renderList(); renderSide();
    showPreview(first ? first.key : '');
  }
  function selectRound(key, grp) {
    const r = roundByKey(key); if (!r) return;
    const keepG = grp || (L.sel && L.sel.t === 'round' && L.sel.k === key ? L.sel.g : null);
    const g = L.mode === 'group' ? (keepG || (ED.groups.find((x) => x.rounds.includes(key)) || {}).key || 'rest') : null;
    L.sel = { t: 'round', k: key, g, c: L.mode === 'round' ? catOf(r) : null };
    if (L.mode === 'group') L.open[g] = true; else L.open[L.sel.c] = true;
    store(KEYR, key);
    renderList();
    showPreview(key); renderSide();
  }
  function selectLoose(id) {
    L.sel = { t: 'loose', k: id }; renderList();
    stopLive(); L.pv = ''; L.key = '';
    $('#live-bar').innerHTML = '';
    $('#live-stage').innerHTML = `<div class="lv-frame" id="lv-frame"><iframe id="lv-if" title="單題預覽" allow="autoplay; fullscreen" src="index.html?preview=${encodeURIComponent(id)}"></iframe></div><p class="tip">單題預覽：這題還沒排進任何關卡。</p>`;
    const it = ED.itemOfQid(id), q = it && it.raw || {};
    $('#live-side').innerHTML = `<div class="lv-h">這題還沒排進任何關卡</div><div class="i3row"><span class="i3l">題號</span><div class="i3b">${esc(id)}</div></div><div class="i3row"><span class="i3l">題目</span><div class="i3b">${esc(oneLine(tx(q.question)) || (it && it.label) || '')}</div></div><div class="i3row"><span class="i3l">答案</span><div class="i3b">${esc(oneLine(q.type === 'order' ? ED.orderText(q.order) : ED.ansText ? ED.ansText(q.answer) : tx(q.answer)))}</div></div><button type="button" class="small" data-edit="${esc(id)}">素材編輯 →</button>`;
  }

  /* ---------- 中欄：整關試播 ---------- */
  function stopLive() {
    clearInterval(L.timer); clearInterval(L.hookT); L.timer = L.hookT = 0; L.goTok++; L.jump = -1;
    const f = $('#lv-if');
    if (f) { try { f.contentWindow.QUIZ.stopMedia(); } catch (e) { /* 略過 */ } f.src = 'about:blank'; }
  }
  function showPreview(key) {
    L.pv = key; L.key = key;
    const r = roundByKey(key);
    $('#live-bar').innerHTML = '';
    if (!r) { stopLive(); $('#live-stage').innerHTML = '<p class="tip">這個題組沒有可以播的關卡。</p>'; return; }
    L.ids = r.ids.slice(); L.cur = -1; L.pgi = -1; L.screen = ''; L.revealed = false; L.setObj = null; L.pages = [];
    $('#live-stage').innerHTML = `<div class="ctlt lv-ctl"><button type="button" data-lv="prev">◀ 上一步</button><button type="button" data-lv="next">下一步 ▶</button><button type="button" data-lv="reload" title="從頭重新開始">↺ 重來</button><button type="button" data-lv="fs" title="畫面放到全螢幕（Esc 離開）">⛶ 全螢幕</button><button type="button" class="pri" data-lv="fsplay" title="從第 1 頁開始全螢幕播放，用鍵盤一頁頁播完整關">▶ 全螢幕整關試播</button></div>
      <div class="lv-frame" id="lv-frame"><iframe id="lv-if" title="整關試播" allow="autoplay; fullscreen"></iframe></div>
      <p class="tip"><span class="lv-st" id="lv-st"></span>　點一下畫面讓鍵盤生效，操作跟正式活動一樣（→ 下一步、← 上一步）。</p>`;
    loadFrame();
  }
  function loadFrame() {
    const r = roundByKey(L.pv), f = $('#lv-if'); if (!r || !f) return;
    clearInterval(L.timer); clearInterval(L.hookT);
    L.goTok++; L.jump = -1; const fr0 = $('#lv-frame'); if (fr0) fr0.classList.remove('jumping');   // 重來：停掉進行中的跳頁
    const n = ++L.loadN; L.cur = -1; L.pgi = -1; L.screen = ''; L.revealed = false; L.setObj = null; showStatus();
    f.src = `index.html?preview=${encodeURIComponent('round:' + r.key)}&t=${Date.now()}`;
    L.hookT = setInterval(() => {
      if (n !== L.loadN) { clearInterval(L.hookT); return; }
      try {
        const w = f.contentWindow;
        if (!w || !/preview=/.test(w.location.search) || !w.QUIZ || !w.QUIZ.roundSet) return;
        if (!w.QUIZ.__edHook) {
          const o = w.QUIZ.roundSet;
          w.QUIZ.roundSet = function (rr, ids) { const set = o.apply(this, arguments); if (set && rr && rr.key === L.pv && n === L.loadN) { w.__edIds = set.ids.slice(); w.__edSet = set; } return set; };
          w.QUIZ.__edHook = true;
        }
      } catch (e) { /* 還沒載入 */ }
    }, 3);
    setTimeout(() => clearInterval(L.hookT), 8000);
    f.onload = () => { try { f.focus(); } catch (e) { /* 略過 */ } };
    L.timer = setInterval(poll, 250);
  }
  function showStatus() {
    const s = $('#lv-st'); if (!s) return;
    const sc = L.screen;
    s.textContent = !sc ? '載入中…' : sc === 'q' ? `第 ${L.cur + 1} 題・${L.revealed ? '公布答案' : '題目'}` : (SCREEN[sc] || sc);
  }
  // 讀 iframe 現在播到哪：畫面種類、是否已公布、第幾題 → 對到右欄頁面清單的哪一行
  function poll() {
    const f = $('#lv-if'); if (!f || L.view !== 'live' || !L.pv) return;
    let w, doc;
    try { w = f.contentWindow; doc = f.contentDocument; } catch (e) { return; }
    if (!doc || !w.location || !/preview=/.test(w.location.search)) return;
    const st = doc.getElementById('stage'); if (!st) return;
    if (w.__edSet && w.__edSet !== L.setObj) {
      L.setObj = w.__edSet; L.ids = w.__edSet.ids.slice(); L.pages = buildPages(); renderPages();
    }
    const screen = st.dataset.screen || '', revealed = st.classList.contains('is-revealed');
    let cur = L.cur;
    if (screen === 'q') {
      const dots = [...doc.querySelectorAll('.q-progress i')], i = dots.findIndex((d) => d.classList.contains('cur'));
      if (i >= 0) cur = i;
    } else if (screen === 'intro') cur = -1;
    if (screen !== L.screen || revealed !== L.revealed || cur !== L.cur) {
      L.screen = screen; L.revealed = revealed; L.cur = cur; showStatus();
    }
    const pg = pageIndexOf(screen, cur, revealed);
    if (pg !== L.pgi) { L.pgi = pg; markPage(); }
  }
  function pageIndexOf(screen, cur, revealed) {
    const P = L.pages; if (!P.length) return -1;
    if (screen === 'intro') return 0;
    if (screen === 'q') { const i = P.findIndex((p) => p.n === cur + 1 && p.ty === (revealed ? 'a' : 'q')); return i; }
    if (screen === 'result') return P.length - 1;
    if (['gap', 'material', 'setend'].includes(screen)) {
      const c = P.map((p, i) => (p.ty === screen ? i : -1)).filter((i) => i >= 0); if (!c.length) return L.pgi;
      const from = L.pgi < 0 ? 0 : L.pgi;
      return c.sort((a, b) => Math.abs(a - from) - Math.abs(b - from) || b - a)[0];
    }
    return -1;
  }
  const send = (a) => { const f = $('#lv-if'); if (f && f.contentWindow) { f.contentWindow.postMessage({ chillPreview: a }, location.origin); try { f.focus(); } catch (er) { /* 略過 */ } } };
  // 換頁前先停掉 iframe 裡正在播的聲音、影片（系列 carry 要接著播的影片由 stopMedia 自己保留；老大 12-25：切換題目或關卡，素材全部停掉）
  const stopFrameMedia = () => { try { const w = $('#lv-if').contentWindow; w.QUIZ.stopMedia(); } catch (e) { /* 略過 */ } };
  // 跳頁途中禁止 iframe 播放：途經的頁不出聲，到目標頁的最後一步才放行（老大 12-25：點第 5 題時 5 首片頭曲同時播）
  function blockPlay(on) {
    let w; try { w = $('#lv-if').contentWindow; if (!w || !w.HTMLMediaElement) return; } catch (e) { return; }
    const P = w.HTMLMediaElement.prototype;
    if (!P.__edPlay) { P.__edPlay = P.play; P.play = function () { return w.__edBlock ? Promise.resolve() : P.__edPlay.apply(this, arguments); }; }
    w.__edBlock = !!on;
  }
  // 跳到右欄點的那一頁：途經的頁靜音快轉（一步一步送下一步／上一步），最後一步才正常播；倒數鎖住公布答案等情況做不到時，停在該題
  async function goPage(target) {
    const tok = ++L.goTok; let freed = false;
    const cover = (on) => { const fr = $('#lv-frame'); if (fr) fr.classList.toggle('jumping', on); };
    L.jump = target; markPage(); cover(true);
    try {
      // 投影端支援直接跳頁（window.__chillGoto，浮誇舞台師加）：一次跳到那一頁，不經過中間頁（老大 12-28：點了要直接跳過去，不要等、音效不要閃）
      let w = null; try { w = $('#lv-if').contentWindow; } catch (e) { /* 略過 */ }
      const pg = L.pages[target];
      if (w && w.__chillGoto && pg) {
        stopFrameMedia(); blockPlay(false);
        w.postMessage({ chillPreview: { goto: { ty: pg.ty, n: pg.n || 0 } } }, location.origin);
        for (let n = 0; n < 15 && tok === L.goTok; n++) { await sleep(120); poll(); if (L.pgi === target) return; }
        if (tok !== L.goTok) return;
      }
      for (let n = 0; n < 90 && tok === L.goTok; n++) {
        poll();
        if (L.pgi === target) return;
        if (L.pgi < 0) { await sleep(200); continue; }
        if (target === 0) { stopFrameMedia(); blockPlay(false); send('reset'); await sleep(350); continue; }
        // 從哪一頁開始正常播：目標的前一頁；目標是「公布答案」時，從同一題的題目頁開始（題目的歌、影片照原本接到公布）
        if (!freed) {
          const fwd = L.pgi < target, P = L.pages, tq = P[target - 1];
          const free = !fwd ? target + 1 : P[target] && P[target].ty === 'a' && tq && tq.ty === 'q' && tq.n === P[target].n ? target - 2 : target - 1;
          if (fwd ? L.pgi < free : L.pgi > free) { stopFrameMedia(); blockPlay(true); }
          else { blockPlay(true); await sleep(250); stopFrameMedia(); blockPlay(false); freed = true; }   // 快轉結束：等途經頁排好的播放落空、停掉殘留的聲音，之後正常播
          if (tok !== L.goTok) return;
        }
        send(L.pgi < target ? 'next' : 'prev');
        await sleep(330);
      }
    } finally { if (tok === L.goTok) { blockPlay(false); L.jump = -1; cover(false); markPage(); } }
  }
  $('#live-stage').addEventListener('click', (e) => {
    const b = e.target.closest('[data-lv]'); if (!b) return;
    const a = b.dataset.lv, f = $('#lv-if');
    if (a === 'reload') { loadFrame(); return; }
    const fr = $('#lv-frame');
    if (a === 'fs') { if (fr && fr.requestFullscreen) fr.requestFullscreen().catch(() => {}); try { f.focus(); } catch (er) { /* 略過 */ } return; }
    if (a === 'fsplay') { if (fr && fr.requestFullscreen) fr.requestFullscreen().catch(() => {}); loadFrame(); return; }
    if (a === 'next' || a === 'prev' || a === 'reset') { L.goTok++; blockPlay(false); L.jump = -1; if (fr) fr.classList.remove('jumping'); markPage(); }   // 手動一步一步播照投影端原本的做法（公布答案時歌可能要接著播）
    send(a);
  });
  document.addEventListener('fullscreenchange', () => { const f = $('#lv-if'); if (f) { try { f.focus(); } catch (e) { /* 略過 */ } } });

  /* ---------- 右欄：頁面清單 ---------- */
  const base = (p) => String(p || '').split('/').pop().replace(/\.[^.]+$/, '');
  const stOf = (it) => ED.stateOf(it);
  const matSubject = (it) => { const s = stOf(it), nm = String(s.name || '').split('｜'); return s.subject || it.raw.subject || (nm.length >= 3 ? nm[2] : '') || ''; };
  function imgName(ref, byPath) {
    const it = byPath ? ED.items.find((x) => x.mat && x.raw.image === ref) : ED.items.find((x) => x.mat && x.id === ref);
    if (it) return matSubject(it) || it.raw.work || (byPath ? base(ref) : ref);
    return byPath ? base(ref) : ref;
  }
  function musName(path) {
    const b = base(path);
    const it = ED.items.find((x) => x.music && (x.id === b || x.raw.audio === path || base(x.raw.audio) === b || (x.raw.segments || []).some((g) => g.sid === b)));
    return it ? stOf(it).title || it.raw.title || b : b;
  }
  function vidName(path, blk) {
    const b = base(path), it = ED.items.find((x) => x.vid && (x.raw.video === path || base(x.raw.video) === b));
    if (!it) return b;
    const segs = stOf(it).segments || it.raw.segments || [], hit = segs.find((g) => blk && Math.abs((+g.start || 0) - (+blk.start || 0)) < 0.6 && g.subject) || segs.find((g) => g.subject);
    return (hit && hit.subject) || it.raw.subject || b;
  }
  function mediaOf(b) {
    if (!b || typeof b !== 'object') return [];
    const out = [];
    if (b.mid) out.push(['圖片', imgName(b.mid, false)]); else if (b.image) out.push(['圖片', imgName(b.image, true)]);
    if (b.audio) out.push(['音樂', musName(b.audio)]);
    if (b.video) out.push(['影片', vidName(b.video, b)]);
    return out;
  }
  function getQ(id) {
    try { const f = $('#lv-if'), w = f && f.contentWindow; if (w && w.__edSet && w.QUIZ && w.QUIZ.setQ) { const q = w.QUIZ.setQ(w.__edSet, id); if (q) return q; } } catch (e) { /* 略過 */ }
    const it = ED.itemOfQid(id); return it && !it.element && it.raw ? it.raw : null;
  }
  const MODE_NAME = { choice: '選擇題', open: '問答題', fill: '填空題', truefalse: '是非題', order: '排順序' };
  const setKey = (q) => (q && q.set ? String(q.set) : '');
  // 照 js/app.js 的播放步驟：標題頁 →（說明頁）→（素材頁）→ 每題 題目、答案 →（小結頁）
  function buildPages() {
    const r = roundByKey(L.pv); if (!r) return [];
    const ids = L.ids, qs = ids.map(getQ), P = [{ ty: 'intro', t: '標題頁', m: [] }];
    const song = r.series && r.song && r.song.caption ? String(r.song.caption).replace(/[〈〉]/g, '').trim() : '';
    qs.forEach((q, i) => {
      const k = setKey(q), pk = i ? setKey(qs[i - 1]) : '', nk = i < qs.length - 1 ? setKey(qs[i + 1]) : '';
      const ser = k.startsWith('series:');
      if (!r.demo && !r.spec2 && i > 0 && (k || pk) && k !== pk) {   // 跟投影端 needsGap 一樣：第 1 題前沒有說明頁（12-23 起），只在素材題組或系列前後換組時有
        let n = 0; while (i + n < qs.length && setKey(qs[i + n]) === k && k) n++;
        let t;
        if (ser) t = `系列關卡（接下來 ${n} 題是同一個系列）`;
        else if (k) t = `素材題組（${n} 題都跟同一個素材有關）`;
        else { const names = []; for (let j = i; j < qs.length && !setKey(qs[j]); j++) { const qq = qs[j], nm = qq ? (['歌詞填空', '猜歌名', '猜歌手', '空耳猜歌', '猜主題曲', '倒放猜歌', '看片猜作品', '聽片頭曲猜作品'].includes(qq.play) ? qq.play : MODE_NAME[qq.type] || '') : ''; if (nm && !names.includes(nm)) names.push(nm); } t = names.join('、') || '作答說明'; }
        P.push({ ty: 'gap', n: i + 1, t: `說明頁：${t}`, m: [] });
      }
      if (k && !ser && k !== pk) P.push({ ty: 'material', n: i + 1, t: '素材頁：' + (q && q.set ? String(q.set) : ''), m: [] });
      let qm = q ? mediaOf(q.question) : [];
      if (q && q.image && !qm.length) qm = [['圖片', imgName(q.image, true)]];
      if (!qm.length && song && q && q.play === '猜主題曲') qm = [['音樂', song]];
      const at = q ? (q.type === 'order' ? ED.orderText(q.order) : tx(q.answer) || tx(q.quote)) : '';
      let am = q ? mediaOf(q.answer) : []; if (q && q.reveal) am = am.concat(mediaOf(q.reveal));
      P.push({ ty: 'q', n: i + 1, t: `第 ${i + 1} 題　題目：${q ? oneLine(tx(q.question) || q.ask || '') || '—' : '（載入中）'}`, m: qm });
      // 答案頁後面加作答方式（老大 2026-12-28；名詞定義：fill 算問答）
      const am2 = q ? ({ choice: '選擇', truefalse: '是非', order: '排順序', open: '問答', fill: '問答' })[q.type] || '' : '';
      P.push({ ty: 'a', n: i + 1, t: `第 ${i + 1} 題　答案：${q ? oneLine(at) || '—' : '（載入中）'}${am2 ? `（${am2}）` : ''}`, m: am });
      if (k && k !== nk) P.push({ ty: 'setend', n: i + 1, t: ser ? '小結頁：本關完成' : '小結頁', m: [] });   // 系列關卡打完也有小結頁（跟投影端 matLast 一樣）
    });
    return P;
  }
  const pageHTML = (p, i) => `<button type="button" class="pgrow${i === L.pgi ? ' on' : ''}" data-pg="${i}"><span class="pt">${esc(p.t)}</span>${p.m.map(([k, n]) => `<span class="pm">${esc(k)}：${esc(n)}</span>`).join('')}</button>`;
  function renderPages() {
    const box = $('#lv-pages'), h = $('#lv-pgh'); if (!box) return;
    box.innerHTML = L.pages.map(pageHTML).join('') || '<p class="tip" style="padding:8px 10px">載入頁面清單中…</p>';
    if (h) h.textContent = L.pages.length ? `頁面清單（共 ${L.pages.length} 頁）` : '頁面清單';
  }
  function markPage() {
    const box = $('#lv-pages'); if (!box) return;
    box.querySelectorAll('.pgrow').forEach((b) => b.classList.toggle('on', +b.dataset.pg === (L.jump >= 0 ? L.jump : L.pgi)));   // 快轉中反白直接停在點的那一行
    const on = box.querySelector('.pgrow.on'); if (on && !box.matches(':hover')) { const r = on.getBoundingClientRect(), s = $('#live-side').getBoundingClientRect(); if (r.top < s.top || r.bottom > s.bottom) on.scrollIntoView({ block: 'nearest' }); }
  }
  const actBtns = (cur, yes, label, a) => `<div class="i3row lvact"><span class="i3l">動作</span><div class="i3b"><div class="choice i3st"><button type="button" class="act-submit${a === yes ? ' on' : ''}" data-act="${yes}">${label}</button><button type="button" class="act-back${a === '回未審' ? ' on' : ''}" data-act="回未審">回未審</button></div><small class="tip" id="lv-cur">目前：${esc(cur)}</small></div></div>`;
  // 題組右欄的關卡清單：示範關固定第 1 關不能動；其他每關 ↑ ↓ ✕；最下面選關卡加入
  function gListHTML(g) {
    const ks = gRounds(g), changed = !sameIds(ks, g.rounds), body = ks.filter((k) => k !== 'demo');
    const rows = (ks.includes('demo') ? `<div class="gl-row fixed"><b>1</b><span>示範關</span><small>固定第 1 關</small></div>` : '')
      + body.map((k, i) => { const r = roundByKey(k), n = (ks.includes('demo') ? 2 : 1) + i; return `<div class="gl-row" data-gk="${esc(k)}"><b>${n}</b><span>${esc(r ? roundName(r) : k + '（找不到這關）')}</span><button type="button" title="往上" data-gmv="-1"${i ? '' : ' disabled'}>↑</button><button type="button" title="往下" data-gmv="1"${i < body.length - 1 ? '' : ' disabled'}>↓</button><button type="button" class="del" title="移出題組" data-gdel="1">✕</button></div>`; }).join('');
    const pool = allRounds().filter((r) => !r.demo && !ks.includes(r.key));
    const opts = CATS.map((c) => { const xs = pool.filter((r) => catOf(r) === c).sort((a, b) => roundName(a).localeCompare(roundName(b), 'zh-Hant', { numeric: true })); return xs.length ? `<optgroup label="${esc(c)}">${xs.map((r) => `<option value="${esc(r.key)}">${esc(roundName(r))}</option>`).join('')}</optgroup>` : ''; }).join('');
    return `<div class="lv-pgh">關卡清單（${ks.includes('demo') ? '示範關＋' : ''}${body.length} 關${body.length !== 10 ? '，題組固定示範關＋10 關' : ''}）${changed ? '<small class="gl-chg">已修改，尚未送出</small>' : ''}</div>
      <div class="gl" id="lv-glist">${rows}</div>
      <div class="gl-add"><select id="lv-gadd"><option value="">＋ 選關卡加入…</option>${opts}</select>${changed ? '<button type="button" class="linkbtn" data-greset="1">還原成原本的</button>' : ''}</div>`;
  }
  function setGRounds(g, ks) { setLine('group:' + g.key, (o) => { o.rounds = sameIds(ks, g.rounds) ? undefined : ks; }, { group: g.key }); renderSide(); renderList(); }
  function renderSide() {
    const box = $('#live-side'), s = L.sel; if (!s) { box.innerHTML = ''; return; }
    if (s.t === 'group') {
      const g = ED.groups.find((x) => x.key === s.k), ln = lineOf('group:' + g.key) || {}, a = ln.action || '';
      box.innerHTML = `${actBtns(a === '確認' ? '已確認' : a === '回未審' ? '未確認（已回未審）' : '未確認', '確認', '確認', a)}
        <div class="i3row"><span class="i3l">題組名稱</span><div class="i3b"><input id="lv-gname" value="${esc(groupName(g))}"></div></div>
        <div class="i3row"><span class="i3l">說明</span><div class="i3b"><textarea id="lv-gdesc" rows="5">${esc(ln.desc != null ? ln.desc : g.desc || '')}</textarea></div></div>
        ${gListHTML(g)}`;
      return;
    }
    if (s.t === 'round') {
      const r = roundByKey(s.k), a = roundAct(r.key);
      box.innerHTML = `${actBtns(stateText(r), '核准', '核准關卡', apprState(r) === 'stale' && a === '核准' ? '' : a)}
        <div class="i3row"><span class="i3l">關卡名稱</span><div class="i3b"><input id="lv-rname" value="${esc(roundName(r))}"></div></div>
        <div class="lv-pgh" id="lv-pgh">頁面清單</div><div class="pgs" id="lv-pages"></div>`;
      renderPages(); markPage();
    }
  }
  $('#live-side').addEventListener('click', (e) => {
    const s = L.sel;
    const ed = e.target.closest('[data-edit]'); if (ed) { ED.goEdit(ed.dataset.edit, L.key); return; }
    if (!s) return;
    const pg = e.target.closest('[data-pg]'); if (pg && s.t === 'round') { goPage(+pg.dataset.pg); return; }
    if (s.t === 'group') {
      const g = ED.groups.find((x) => x.key === s.k), row = e.target.closest('.gl-row[data-gk]');
      if (e.target.closest('[data-greset]')) { setGRounds(g, g.rounds.slice()); return; }
      if (row && g) {
        const ks = gRounds(g), i = ks.indexOf(row.dataset.gk);
        const mv = e.target.closest('[data-gmv]');
        if (mv) { const j = i + +mv.dataset.gmv; if (j >= 0 && j < ks.length && ks[j] !== 'demo') { [ks[i], ks[j]] = [ks[j], ks[i]]; setGRounds(g, ks); } return; }
        if (e.target.closest('[data-gdel]')) { ks.splice(i, 1); setGRounds(g, ks); return; }
      }
    }
    const b = e.target.closest('.lvact [data-act]');
    if (b && (s.t === 'round' || s.t === 'group')) {
      const key = s.t === 'round' ? 'round:' + s.k : 'group:' + s.k, idk = s.t === 'round' ? 'round' : 'group', act = b.dataset.act;
      const ids = act === '核准' ? roundByKey(s.k).ids.slice() : undefined;
      // 再按一次同一顆＝取消；草稿核准後關卡又改了，再按核准＝換成現在的題號
      setLine(key, (o) => { const off = o.action === act && (!ids || sameIds(o.ids, ids)); o.action = off ? undefined : act; o.ids = off ? undefined : ids; }, { [idk]: s.k });
      if (s.t === 'round') { renderSide(); renderList(); } else renderSide();
    }
  });
  $('#live-side').addEventListener('input', (e) => {
    const s = L.sel, t = e.target; if (!s) return;
    if (t.id === 'lv-rname' && s.t === 'round') { const r = roundByKey(s.k), v = t.value.trim(); setLine('round:' + s.k, (o) => { o.name = v && v !== disp(r.name || r.key) ? v : undefined; }, { round: s.k }); }
    if (t.id === 'lv-gname' && s.t === 'group') { const g = ED.groups.find((x) => x.key === s.k), v = t.value.trim(); setLine('group:' + s.k, (o) => { o.name = v && v !== (g.name || g.key) ? v : undefined; }, { group: s.k }); }
    if (t.id === 'lv-gdesc' && s.t === 'group') { const g = ED.groups.find((x) => x.key === s.k); setLine('group:' + s.k, (o) => { o.desc = t.value !== (g.desc || '') ? t.value : undefined; }, { group: s.k }); }
  });
  $('#live-side').addEventListener('change', (e) => {
    if (e.target.id === 'lv-gadd' && e.target.value && L.sel && L.sel.t === 'group') { const g = ED.groups.find((x) => x.key === L.sel.k); if (g) setGRounds(g, gRounds(g).concat([e.target.value])); return; }
    if (e.target.id === 'lv-rname' || e.target.id === 'lv-gname') renderList();
  });

  /* ================= 未審查題目 ================= */
  const PEND_DIR = 'inbox/產出/2026-12-21_中二命題員_冷知識與學校知識/';
  const PEND_FALLBACK = [['冷知識', PEND_DIR + '冷知識.json'], ['硬知識', PEND_DIR + '學校知識.json'], ['2027', PEND_DIR + '2027新年.json']];
  const getJ = async (u) => { try { const r = await fetch(u + '?v=' + Date.now(), { cache: 'no-store' }); return r.ok ? await r.json() : null; } catch (e) { return null; } };
  // 批次順序：冷知識、硬知識、2027，其他批次接在後面
  async function loadPending() {
    if (L.pendP) return L.pendP;
    L.pendP = (async () => {
      const by = {};
      const add = (batch, q) => { if (!q || !q.id || ED.itemOfQid(q.id)) return; (by[batch] = by[batch] || []).push(q); };
      const pj = await getJ('bank/pending.json');
      const items = Array.isArray(pj) ? pj : pj && Array.isArray(pj.items) ? pj.items : null;
      if (items) items.forEach((q) => add(q.batch || '其他', q));
      else if (pj && pj.batches && typeof pj.batches === 'object') Object.keys(pj.batches).forEach((b) => (pj.batches[b] || []).forEach((q) => add(b, q)));
      else for (const [b, u] of PEND_FALLBACK) { const j = await getJ(u); (Array.isArray(j) ? j : []).forEach((q) => add(b, q)); }
      const order = ['冷知識', '硬知識', '2027'];
      L.pend = Object.keys(by).sort((a, b) => (order.indexOf(a) < 0 ? 99 : order.indexOf(a)) - (order.indexOf(b) < 0 ? 99 : order.indexOf(b))).map((n) => ({ name: n, items: by[n] }));
    })();
    return L.pendP;
  }
  const allPend = () => (L.pend || []).flatMap((b) => b.items);
  async function enterUnrev() {
    stopLive(); L.pv = ''; L.key = '';
    document.body.classList.add('lv-unrev');
    $('#live-stage').innerHTML = '<p class="tip">讀取未審查題目中…</p>'; $('#live-side').innerHTML = '';
    await loadPending();
    if (L.mode !== 'unrev') return;
    renderList();
    const first = allPend().find((q) => !(lineOf('q:' + q.id) || {}).action) || allPend()[0];
    if (first) selectUq(first.id);
    else { $('#live-stage').innerHTML = '<p class="tip">沒有未審查的題目。</p>'; }
  }
  const pendQ = (id) => allPend().find((q) => q.id === id) || null;
  function val(q, f) { const l = lineOf('q:' + q.id) || {}; return f in l ? l[f] : f === 'wrong' ? (q.wrong || []).slice() : tx(q[f]); }
  function selectUq(id, keepScroll, back) {
    const q = pendQ(id); if (!q) return;
    // 上一題用的歷史：照老大實際看過的順序退回
    if (!back && L.uq && L.uq !== id && pendQ(L.uq)) { L.uqHist = (L.uqHist || []).concat([L.uq]).slice(-200); }
    L.uq = id; L.ddOpen = null; L.sel = { t: 'uq', k: id };
    const b = (L.pend || []).find((x) => x.items.includes(q)); if (b) L.open['u:' + b.name] = true;
    renderList(); renderUqStage(q); renderUqSide(q, keepScroll);
    const on = $('#live-list .item.on'); if (on) on.scrollIntoView({ block: 'nearest' });
  }
  /* 素材選項：只列已核准（圖片 materials.json state 已核准、音樂 music.json 已核准、影片片段 state 已核准）；名稱顯示主體，小字作品或歌手，不顯示編號 */
  function matOptions() {
    const out = [];
    ED.items.forEach((it) => {
      if (it.mat) { const s = stOf(it); if (s.state === '已核准') out.push({ k: '圖片', v: it.id, n: matSubject(it) || it.raw.work || base(it.raw.image), s: s.work || it.raw.work || '', img: it.raw.image }); }
      else if (it.music) { const s = stOf(it); if (s.state === '已核准') out.push({ k: '音樂', v: it.id, n: s.title || it.raw.title || base(it.raw.audio), s: s.singer || it.raw.singer || s.work || it.raw.work || '' }); }
      else if (it.vid) { (stOf(it).segments || []).forEach((g) => { if (g.state === '已核准') out.push({ k: '影片', v: g.sid, n: g.subject || it.raw.subject || base(it.raw.video), s: it.raw.work || '' }); }); }
    });
    return out;
  }
  const optOf = (v) => (v ? matOptions().find((o) => o.v === v) || { k: '', v, n: v, s: '' } : null);
  const ddCur = (o) => (o ? `${esc(o.n)}${o.s ? `<small>${esc(o.s)}</small>` : ''}` : '不使用素材');
  const ddHTML = (id, v, small) => `<div class="mdd${small ? ' sm' : ''}" data-mdd="${esc(id)}"><button type="button" class="mdd-cur${v ? ' has' : ''}" data-mddo="${esc(id)}" title="${small ? '這個選項用素材' : ''}">▾ ${small && !v ? '素材' : ddCur(optOf(v))}</button></div>`;
  const matVal = (q, id) => { const l = lineOf('q:' + q.id) || {}; return id === 'q' ? l.qMat || '' : id === 'a' ? l.aMat || '' : ((l.optMat || {})[id.slice(2)] || ''); };
  function renderUqStage(q) {
    const ans = val(q, 'answer'), wr = (val(q, 'wrong') || []).filter(Boolean), l = lineOf('q:' + q.id) || {};
    const opts = [ans].concat(wr.slice(0, 3)), qm = optOf(l.qMat);
    const optMat = l.optMat || {};
    const a = l.action || '';
    // 審查按鈕放在中欄預覽上方（老大 2026-12-28）：上一題最左，再來送審查、略過、不採用
    $('#live-stage').innerHTML = `<div class="uq-bar"><button type="button" class="act-prev" data-uprev="1"${(L.uqHist || []).length ? '' : ' disabled'}>← 上一題<kbd>Q</kbd></button><button type="button" class="act-submit${a === '送審查' ? ' on' : ''}" data-uact="送審查">送審查<kbd>A</kbd></button><button type="button" class="act-skip" data-uskip="1">略過<kbd>S</kbd></button><button type="button" class="act-reject${a === '不採用' ? ' on' : ''}" data-uact="不採用">不採用<kbd>D</kbd></button><span class="uq-st">目前：${a === '送審查' ? '已送審' : a === '不採用' ? '不採用' : '未審查'}</span></div>
      <div class="lv-frame uq-pv"><div class="uq-in"><div class="uq-q">${esc(val(q, 'question'))}</div>${qm ? `<div class="uq-mat">${qm.k === '圖片' && qm.img ? `<img src="${esc(qm.img)}" alt="">` : ''}<span>${esc(qm.k)}：${esc(qm.n)}</span></div>` : ''}
      <div class="uq-ops">${opts.map((o, i) => { const om = optOf(optMat[o]); return `<div class="uq-op${i === 0 ? ' ok' : ''}"><b>${'ABCD'[i]}</b>${om && om.k === '圖片' && om.img ? `<img src="${esc(om.img)}" alt="">` : ''}${esc(o)}${om ? `<small>${esc(om.k)}：${esc(om.n)}</small>` : ''}</div>`; }).join('')}</div>
      <div class="uq-hint">（簡易示意：投影預覽的題目＋選項，這題還沒進題庫，所以不是真的投影畫面）</div></div></div>`;
  }
  function renderUqSide(q, keep) {
    const box = $('#live-side'), top = keep ? box.scrollTop : 0, l = lineOf('q:' + q.id) || {}, a = l.action || '';
    const wr = val(q, 'wrong');
    const t0 = typeKey(q.type), tc = typeKey(val(q, 'type'));
    box.innerHTML = `<div class="i3row uq-type"><span class="i3l">作答方式</span><div class="i3b"><div class="choice uq-tsel">${TYPES.map(([k, n]) => `<button type="button" class="${k === tc ? 'on' : ''}" data-utype="${k}">${n}</button>`).join('')}</div>${tc !== t0 ? `<small class="tip warn">已從「${TYPE_N[t0] || t0}」改成「${TYPE_N[tc]}」，按送審查後由命題員照新作答方式調整內容</small>` : ''}</div></div>
      ${q.memo ? `<div class="i3row uq-memo"><span class="i3l">審題備註</span><div class="i3b"><div class="uq-memo-t">${esc(q.memo)}</div><small class="tip">命題員寫給老大看的，不投影、不進題庫</small></div></div>` : ''}
      <div class="i3row"><span class="i3l">題目</span><div class="i3b"><textarea data-uf="question" rows="3">${esc(val(q, 'question'))}</textarea></div></div>
      <div class="i3row"><span class="i3l">答案</span><div class="i3b"><div class="optrow"><input data-uf="answer" value="${esc(val(q, 'answer'))}">${ddHTML('o:' + val(q, 'answer'), matVal(q, 'o:' + val(q, 'answer')), true)}</div></div></div>
      ${tc === 'choice' || (wr && wr.length) ? `<div class="i3row"><span class="i3l">錯誤選項</span><div class="i3b">${wr.map((w, i) => `<div class="optrow"><input data-uw="${i}" value="${esc(w)}">${ddHTML('o:' + w, matVal(q, 'o:' + w), true)}</div>`).join('')}<button type="button" class="linkbtn" data-uadd="1">＋ 新增錯誤選項</button></div></div>` : ''}
      <div class="i3row"><span class="i3l">補充說明</span><div class="i3b"><textarea data-uf="note" rows="3">${esc(val(q, 'note'))}</textarea></div></div>
      <div class="i3row"><span class="i3l">題目用素材</span><div class="i3b">${ddHTML('q', matVal(q, 'q'))}</div></div>
      <div class="i3row"><span class="i3l">答案用素材</span><div class="i3b">${ddHTML('a', matVal(q, 'a'))}<small class="tip">公布答案時秀的</small></div></div>`;
    box.scrollTop = top;
  }
  const edits = (q, fn) => setLine('q:' + q.id, fn, { id: q.id });
  // 作答方式 4 種（名詞定義.md）；fill 算問答
  const TYPES = [['truefalse', '是非'], ['choice', '選擇'], ['order', '排順序'], ['open', '問答']];
  const TYPE_N = Object.fromEntries(TYPES);
  const typeKey = (t) => (t === 'fill' ? 'open' : t || 'open');
  function setType(q, k) { edits(q, (o) => { o.type = k === typeKey(q.type) ? undefined : k; }); renderUqSide(q, true); }
  function skipUq(q) { const all = allPend(), i = all.findIndex((x) => x.id === q.id); const nx = all.slice(i + 1).find((x) => !(lineOf('q:' + x.id) || {}).action) || all[i + 1]; if (nx) selectUq(nx.id); }
  function prevUq() { const h = L.uqHist || []; while (h.length) { const id = h.pop(); if (pendQ(id)) { selectUq(id, false, true); return; } } }
  function actUq(q, act) {
    const was = (lineOf('q:' + q.id) || {}).action;
    edits(q, (o) => { o.action = was === act ? undefined : act; });
    if (was === act) { renderList(); renderUqStage(q); renderUqSide(q, true); return; }
    const nx = nextUq(q.id);
    if (nx) selectUq(nx.id); else { renderList(); renderUqStage(q); renderUqSide(q, true); }
  }
  function nextUq(from) {
    const all = allPend(), i = all.findIndex((q) => q.id === from);
    const order = all.slice(i + 1).concat(all.slice(0, i + 1));
    return order.find((q) => !(lineOf('q:' + q.id) || {}).action) || null;
  }
  // 中欄上方審查按鈕（未審查題目）
  $('#live-stage').addEventListener('click', (e) => {
    if (!L.sel || L.sel.t !== 'uq') return;
    const q = pendQ(L.uq); if (!q) return;
    const ua = e.target.closest('.uq-bar [data-uact]');
    if (ua) { actUq(q, ua.dataset.uact); return; }
    if (e.target.closest('.uq-bar [data-uskip]')) { skipUq(q); return; }
    if (e.target.closest('.uq-bar [data-uprev]')) { prevUq(); return; }
  });
  $('#live-side').addEventListener('click', (e) => {
    if (!L.sel || L.sel.t !== 'uq') return;
    const q = pendQ(L.uq); if (!q) return;
    const ut = e.target.closest('[data-utype]'); if (ut) { setType(q, ut.dataset.utype); return; }
    if (e.target.closest('[data-uadd]')) {
      const w = val(q, 'wrong').concat(['']); edits(q, (o) => { o.wrong = w; });
      renderUqSide(q, true); const ins = $('#live-side').querySelectorAll('[data-uw]'); if (ins.length) ins[ins.length - 1].focus(); return;
    }
    const op = e.target.closest('[data-mddo]'); if (op) { openDD(op.closest('.mdd')); return; }
    const pick = e.target.closest('[data-mddv]'); if (pick) { setMat(q, pick.closest('.mdd').dataset.mdd, pick.dataset.mddv); return; }
  });
  $('#live-side').addEventListener('input', (e) => {
    if (!L.sel || L.sel.t !== 'uq') return;
    const q = pendQ(L.uq), t = e.target; if (!q) return;
    if (t.classList.contains('mdd-q')) { renderDDList(t.closest('.mdd'), t.value); return; }
    if (t.dataset.uf) {
      const f = t.dataset.uf, orig = tx(q[f]), old = val(q, 'answer');
      edits(q, (o) => {
        o[f] = t.value !== orig ? t.value : undefined;
        if (f === 'answer' && o.optMat && old in o.optMat) { const m = Object.assign({}, o.optMat); if (t.value) m[t.value] = m[old]; delete m[old]; o.optMat = m; }
      });
    } else if (t.dataset.uw != null) {
      const i = +t.dataset.uw, w = val(q, 'wrong'), old = w[i]; w[i] = t.value;
      edits(q, (o) => {
        o.wrong = JSON.stringify(w) !== JSON.stringify(q.wrong || []) ? w : undefined;
        if (o.optMat && old in o.optMat) { const m = Object.assign({}, o.optMat); if (t.value) m[t.value] = m[old]; delete m[old]; o.optMat = m; }
      });
      // 選項旁素材選單的對象跟著新文字
      const dd = t.closest('.optrow').querySelector('.mdd'); if (dd) dd.dataset.mdd = 'o:' + t.value;
    }
    renderUqStage(q);
  });
  $('#live-side').addEventListener('change', (e) => { if (L.sel && L.sel.t === 'uq' && (e.target.dataset.uf === 'question')) renderList(); });
  /* 素材下拉：點開有搜尋框，清單分圖片／音樂／影片三類，最上面可選「不使用素材」 */
  function openDD(el) {
    closeDD();
    L.ddOpen = el.dataset.mdd;
    el.classList.add('open');
    el.innerHTML = `<div class="mdd-box"><div class="mdd-s">🔍 <input class="mdd-q" placeholder="打字搜尋素材…" autocomplete="off"></div><div class="mdd-l"></div></div>`;
    renderDDList(el, '');
    el.querySelector('.mdd-q').focus();
  }
  function renderDDList(el, kw) {
    const q = pendQ(L.uq), cur = matVal(q, el.dataset.mdd), k = String(kw || '').trim().toLowerCase();
    const os = matOptions().filter((o) => !k || `${o.n} ${o.s}`.toLowerCase().includes(k));
    let h = `<div class="mdd-o clear${cur ? '' : ' sel'}" data-mddv="">不使用素材</div>`;
    ['圖片', '音樂', '影片'].forEach((g) => {
      const xs = os.filter((o) => o.k === g); if (!xs.length) return;
      h += `<div class="mdd-g">${g}</div>` + xs.map((o) => `<div class="mdd-o${o.v === cur ? ' sel' : ''}" data-mddv="${esc(o.v)}">${esc(o.n)}${o.s ? `<small>${esc(o.s)}</small>` : ''}</div>`).join('');
    });
    if (!os.length) h += '<div class="mdd-e">沒有符合的已核准素材</div>';
    el.querySelector('.mdd-l').innerHTML = h;
  }
  function closeDD() {
    const q = pendQ(L.uq); L.ddOpen = null;
    document.querySelectorAll('#live-side .mdd.open').forEach((el) => { el.classList.remove('open'); const id = el.dataset.mdd; if (q) el.outerHTML = ddHTML(id, matVal(q, id), el.classList.contains('sm')); });
  }
  function setMat(q, id, v) {
    edits(q, (o) => {
      if (id === 'q') o.qMat = v || undefined;
      else if (id === 'a') o.aMat = v || undefined;
      else { const m = Object.assign({}, o.optMat || {}), key = id.slice(2); if (v) m[key] = v; else delete m[key]; o.optMat = m; }
    });
    const el = document.querySelector(`#live-side .mdd[data-mdd="${CSS.escape(id)}"]`);
    L.ddOpen = null;
    if (el) { const sm = el.classList.contains('sm'); el.classList.remove('open'); el.outerHTML = ddHTML(id, v, sm); }
    renderUqStage(q);
  }
  document.addEventListener('mousedown', (e) => { if (L.ddOpen && !e.target.closest('.mdd')) closeDD(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && L.ddOpen) closeDD(); });
  // 未審查題目快捷鍵：A 送審查、S 略過、D 不採用、Q 上一題（打字中、素材選單開著、按著 Ctrl／Alt／⌘ 時不作用）
  document.addEventListener('keydown', (e) => {
    if (L.view !== 'live' || L.mode !== 'unrev' || !L.sel || L.sel.t !== 'uq' || L.ddOpen) return;
    if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
    const t = e.target; if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    const k = (e.code || '').replace(/^Key/, '') || String(e.key).toUpperCase();
    const q = pendQ(L.uq); if (!q) return;
    if (k === 'A') actUq(q, '送審查'); else if (k === 'D') actUq(q, '不採用'); else if (k === 'S') skipUq(q); else if (k === 'Q') prevUq(); else return;
    e.preventDefault();
  });

  // 匯出前整理（js/editor.js resultText 用）：拿掉空白的錯誤選項；選項素材只留還在的選項
  ED.actLine = (line) => {
    const o = Object.assign({}, line);
    if (Array.isArray(o.wrong)) { o.wrong = o.wrong.map((w) => String(w).trim()).filter(Boolean); if (!o.wrong.length) delete o.wrong; }
    if (o.optMat) {
      const q = o.id && pendQ(o.id), live = q ? [val(q, 'answer')].concat(val(q, 'wrong')).filter(Boolean) : null, m = {};
      Object.keys(o.optMat).forEach((k) => { if (!live || live.includes(k)) m[k] = o.optMat[k]; });
      if (Object.keys(m).length) o.optMat = m; else delete o.optMat;
    }
    return o;
  };

  // 載入完成後：網址 ?view=live（&round=關卡 key、&mode=group|round|unrev）直接開整關試播
  const start0 = ED.start;
  ED.start = async () => {
    await start0();
    const p = new URLSearchParams(location.search);
    if (p.get('view') === 'live') ED.setView('live', { round: p.get('round') || '', mode: p.get('mode') || '' });
  };
})();
