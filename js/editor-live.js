/* 題庫編輯頁：最上層分頁「整關試播｜素材編輯」＋「整關試播」分頁
   - 素材編輯：原本所有的編輯功能（文字／圖片／聲音／影片）照舊；系列關卡編輯改放在整關試播左欄上方的「系列關卡」入口（2026-12-18）
   - 整關試播：左邊選關卡，中間用 iframe 載入 index.html?preview=round:<關卡 key>（整關試播：有聲音、過場卡→題目→公布→結算，操作跟正式活動一樣）；
     右邊列出這一關的每一題，每題有「意見框」與「素材編輯」連結
   - 目前播到第幾題：同源讀 iframe 的畫面（#stage 的 data-screen／is-revealed、.q-progress 的 .cur）；這一場實際出的題號（有 pick 的關卡會抽題）
     在 iframe 載入時掛在它的 QUIZ.roundSet 上取得，沒取到就用 rounds.json 的順序。app.js 完全沒動。
   - 左欄上方切換「素材｜關卡｜題組」（預設素材）：素材＝依素材組審查（js/editor-review.js 的 ED.mr.mat）；關卡、題組＝原本的整關試播清單
   - 意見：草稿 ED.draft["opinion:<關卡>:<題號>"] = {opinion: {id, round, text}}，「儲存」輸出 {"opinion": {"id", "round", "text"}}（只輸出還沒送出的） */
(function () {
  'use strict';
  if (!window.ED) return;
  const { $, esc } = ED;
  const KEYR = 'chill-editor-live-round', KEYV = 'chill-editor-view';
  const L = { key: '', ids: [], cur: -1, screen: '', revealed: false, timer: 0, hookT: 0, open: {}, view: 'edit', last: null, loadN: 0, mode: 'mat' };
  const roundByKey = (k) => ED.rounds.find((r) => r.key === k) || ED.freeRounds.find((r) => r.key === k) || (ED.mr && ED.mr.pseudo(k)) || null;
  const MODES = [['mat', '素材'], ['round', '關卡'], ['group', '題組']];
  const opKey = (round, id) => ED.OPN + round + ':' + id;
  const opText = (round, id) => { const d = ED.draft[opKey(round, id)]; return d && d.opinion ? d.opinion.text : ''; };
  const opCount = (round) => Object.keys(ED.draft).filter((k) => k.startsWith(ED.OPN + round + ':')).length;
  const SCREEN = { intro: '過場卡', q: '題目', gap: '換題', material: '素材', setend: '小結', result: '結算', title: '開始中', menu: '選單' };

  /* ---------- 分頁切換 ---------- */
  function markTabs() {
    // 系列關卡編輯放在「整關試播」底下：編輯畫面開著系列關卡時，上方亮的是「整關試播」
    const v = L.view === 'edit' && ED.tab === 'series' ? 'live' : L.view;
    document.querySelectorAll('#mtabs [data-view]').forEach((b) => b.classList.toggle('on', b.dataset.view === v));
  }
  ED.markTabs = markTabs;
  // 整關試播左欄「系列關卡」入口：切到編輯畫面的系列關卡（草稿 round:<key>、匯出都沿用 js/editor-series.js）
  function openSeries(key) {
    if (!ED.seriesPane || !ED.series().length) return;
    if (L.view !== 'edit') ED.setView('edit', { skipOpen: true });
    L.last = null; ED.tab = 'series'; ED.renderTabs(); ED.renderList(); ED.seriesPane.open(key);
  }
  // 離開素材編輯：記下開著的題目／系列關卡，清掉中欄（停止影音、預覽），回來時再打開
  function leaveEdit() {
    L.last = ED.cur ? { uid: ED.cur.uid } : null; // 系列關卡屬於整關試播，離開後不記（回素材編輯就開文字分頁）
    document.querySelectorAll('#edit-body audio, #edit-body video').forEach((m) => { try { m.pause(); } catch (e) { /* 略過 */ } });
    ED.close();
    ['#bar', '#ctl', '#stage', '#side'].forEach((s) => { $(s).innerHTML = ''; });
    $('#vpills') && ($('#vpills').innerHTML = '');
  }
  function backEdit() {
    const last = L.last; L.last = null;
    if (last && last.uid && ED.items.some((x) => x.uid === last.uid)) { ED.open(last.uid); return; }
    if (last && last.ser && ED.seriesPane) { ED.tab = 'series'; ED.renderTabs(); ED.renderList(); ED.seriesPane.open(last.ser); return; }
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
      if (opt.round) { L.mode = 'group'; L.key = opt.round; }
      else if (opt.mode && MODES.some((m) => m[0] === opt.mode)) L.mode = opt.mode;
      enterMode();
    } else {
      stopLive(); ED.mr && ED.mr.mat.stop();
      document.body.classList.remove('live-mode');
      $('#live-body').hidden = true; $('#edit-body').hidden = false;
      markTabs();
      if (!opt.skipOpen) backEdit();
      window.dispatchEvent(new Event('resize'));
    }
  };
  const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { /* 無痕模式 */ } return null; };
  const defaultRound = () => (ED.series()[0] || ED.rounds[0] || ED.freeRounds[0] || {}).key || '';

  // 「素材編輯」連結：切到素材編輯分頁並打開這一題（等同網址 ?open=<題號>；系列關卡的題開系列關卡分頁對應題）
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
    if (b.dataset.view === 'edit' && L.view === 'edit' && ED.tab === 'series') { const t = document.querySelector('#tabs [data-tab]'); if (t) t.click(); return; } // 從系列關卡回素材編輯
    ED.setView(b.dataset.view);
  });

  /* ---------- 檢視切換：素材｜關卡｜題組 ---------- */
  function enterMode() {
    if (L.mode === 'mat' && ED.mr) { stopLive(); renderList(); ED.mr.mat.open(); return; }
    if (L.mode === 'mat') L.mode = 'group';
    ED.mr && ED.mr.mat.stop();
    renderList();
    selectRound((L.key && roundByKey(L.key) ? L.key : '') || store(KEYR) || defaultRound());
  }
  function setMode(m) {
    if (m === L.mode || !MODES.some((x) => x[0] === m)) return;
    ED.toastClear && ED.toastClear();
    stopLive(); ED.mr && ED.mr.mat.stop();
    L.mode = m;
    enterMode();
  }
  $('#live-lbar').addEventListener('click', (e) => {
    if (e.target.closest('[data-lseries]')) { openSeries(); return; }
    const b = e.target.closest('[data-lmode]'); if (b) setMode(b.dataset.lmode);
  });
  document.addEventListener('mr-change', () => {
    if (L.view !== 'live' || L.mode === 'mat') return;
    renderList(); renderQs();
  });

  /* ---------- 左欄：關卡清單 ---------- */
  // 「關卡」檢視：不分題組，依種類列出所有關卡（含老大新綁定、還沒寫進 rounds.json 的關卡）
  function flatSections() {
    const secs = [], ser = ED.series(), demo = ED.rounds.find((r) => r.demo);
    if (ser.length) secs.push({ id: 'ser', name: '系列關卡', list: ser });
    if (demo) secs.push({ id: 'demo', name: '示範關', list: [demo] });
    const gen = ED.rounds.filter((r) => !r.demo && !r.series);
    if (gen.length) secs.push({ id: 'gen', name: '一般關卡', list: gen });
    if (ED.freeRounds.length) secs.push({ id: 'free', name: '獨立關卡', list: ED.freeRounds });
    const known = new Set(ED.rounds.concat(ED.freeRounds).map((r) => r.key));
    const nw = ED.mr ? ED.mr.lockedKeys().filter((k) => !known.has(k)).map((k) => ED.mr.pseudo(k)).filter(Boolean) : [];
    if (nw.length) secs.push({ id: 'new', name: '新綁定的關卡', list: nw, sub: '老大在素材檢視綁定、還沒寫進 rounds.json' });
    return secs;
  }
  function sections() {
    if (L.mode === 'round') return flatSections();
    const used = new Set(), secs = [];
    const ser = ED.series(); if (ser.length) secs.push({ id: 'ser', name: '系列關卡', list: ser });
    const demo = ED.rounds.find((r) => r.demo); if (demo) secs.push({ id: 'demo', name: '示範關', list: [demo] });
    ED.groups.forEach((g) => {
      const list = g.rounds.map((k) => (k === 'demo' ? null : roundByKey(k))).filter(Boolean);
      list.forEach((r) => used.add(r.key));
      secs.push({ id: 'g:' + g.key, name: `題組：${g.name || g.key}`, list, sub: g.desc || '' });
    });
    const rest = ED.rounds.filter((r) => !r.demo && !r.series && !used.has(r.key));
    if (rest.length) secs.push({ id: 'rest', name: '未編入題組的關卡', list: rest });
    if (ED.freeRounds.length) secs.push({ id: 'free', name: '獨立關卡', list: ED.freeRounds });
    return secs;
  }
  function renderList() {
    $('#live-lbar').innerHTML = `<div class="lvmode" id="lv-mode" role="tablist" aria-label="檢視方式">${MODES.map(([k, n]) => `<button type="button" role="tab" data-lmode="${k}" class="${k === L.mode ? 'on' : ''}">${n}</button>`).join('')}${ED.seriesPane && ED.series().length ? `<button type="button" role="tab" data-lseries="1" title="系列關卡編輯（每組 10 題，順序鎖定）">系列關卡<small>${ED.series().length}</small></button>` : ''}</div>` +
      `<p class="tip" style="margin:0">${L.mode === 'mat' ? '依素材分組審查：同一種素材的題目放在一起，一次檢查畫面與效果是否一致。審過的按「✔ 已確認」，確認好的題目才能組成關卡。' : L.mode === 'round' ? '選一個關卡，從頭走一次正式流程（過場卡、題目、公布、結算）。🔒 是已綁定的關卡，題目不能改。' : '依題組列出關卡，選一個關卡從頭走一次正式流程。題組由老大通知後重組。'}</p>`;
    if (L.mode === 'mat' && ED.mr) { ED.mr.mat.renderList(); return; }
    const secs = sections();
    $('#live-list').innerHTML = secs.map((s) => {
      const has = s.list.some((r) => r.key === L.key), open = has || (s.id in L.open ? L.open[s.id] : s.id === 'ser');
      const nOp = s.list.reduce((n, r) => n + opCount(r.key), 0), nLk = ED.mr ? s.list.filter((r) => ED.mr.isLocked(r.key)).length : 0;
      return `<button type="button" class="sec-h" data-sec="${esc(s.id)}"><span class="ar">${open ? '▾' : '▸'}</span><span class="nm" title="${esc(s.sub || '')}">${esc(s.name)}</span><span class="cnt">${s.list.length}${nLk ? `・🔒${nLk}` : ''}${nOp ? `・💬${nOp}` : ''}</span></button>` +
        (open ? s.list.map((r) => `<button type="button" class="item lvr${r.key === L.key ? ' on' : ''}" data-lr="${esc(r.key)}"><small>${esc(r.key)}</small><span class="lb">${esc(r.series ? String(r.name || '').replace(/^系列關卡：/, '🔒 ') : r.name || r.key)}</span>${ED.mr && ED.mr.workIds(r.key) ? '<span class="op lkb">🔓 編輯中</span>' : ED.mr && ED.mr.isLocked(r.key) ? '<span class="op lkb" title="已綁定，題目不能改">🔒 已綁定</span>' : ''}${opCount(r.key) ? `<span class="op">💬 ${opCount(r.key)}</span>` : ''}</button>`).join('') : '');
    }).join('') || '<p class="empty" style="padding-top:12px">rounds.json 裡沒有關卡。</p>';
  }
  $('#live-list').addEventListener('click', (e) => {
    if (L.mode === 'mat') return;
    const h = e.target.closest('.sec-h');
    if (h) { const id = h.dataset.sec, open = h.querySelector('.ar').textContent === '▾'; L.open[id] = !open; renderList(); return; }
    const b = e.target.closest('[data-lr]'); if (b) selectRound(b.dataset.lr);
  });

  /* ---------- 中欄：整關試播 ---------- */
  function stopLive() {
    clearInterval(L.timer); clearInterval(L.hookT); L.timer = L.hookT = 0;
    const f = $('#lv-if');
    if (f) { try { f.contentWindow.QUIZ.stopMedia(); } catch (e) { /* 略過 */ } f.src = 'about:blank'; }
  }
  function selectRound(key) {
    const r = roundByKey(key);
    if (!r) { $('#live-bar').innerHTML = '<h2>找不到關卡</h2>'; $('#live-stage').innerHTML = ''; $('#live-side').innerHTML = ''; return; }
    L.key = r.key; store(KEYR, r.key);
    L.ids = r.ids.slice(); L.cur = -1; L.screen = ''; L.revealed = false; L.loadN++;
    if (ED.mr) ED.mr.setCurRound(() => roundByKey(L.key));
    renderList();
    if (r.pseudo) {
      stopLive();
      $('#live-bar').innerHTML = `<h2>${esc(r.name || r.key)}</h2><small class="tip">${esc(r.key)}・新綁定的關卡</small>`;
      $('#live-stage').innerHTML = '<p class="tip">這個關卡是老大剛綁定的，還沒寫進 bank/rounds.json，所以不能整關試播。要看畫面請到「素材」檢視，用連續試播逐題看。</p>';
      renderQs(); return;
    }
    $('#live-bar').innerHTML = `<h2>${esc(r.name || r.key)}</h2><small class="tip">${esc(r.key)}・整關試播（有聲音；套用目前的草稿，不存狀態）</small>`;
    $('#live-stage').innerHTML = `<div class="lv-ctl"><button type="button" data-lv="reload" title="從頭重新開始（會套用剛剛的修改）">↺ 重來</button><button type="button" data-lv="prev">◀ 上一步</button><button type="button" data-lv="next">下一步 ▶</button><button type="button" data-lv="fs" title="畫面放到全螢幕（Esc 離開）">⛶ 全螢幕</button><span class="lv-st" id="lv-st"></span></div>
      <div class="lv-frame" id="lv-frame"><iframe id="lv-if" title="整關試播" allow="autoplay; fullscreen"></iframe></div>
      <p class="tip">點一下畫面讓鍵盤生效，操作跟正式活動一樣（→ 下一步、← 上一步）。</p>`;
    renderQs();
    loadFrame();
  }
  function loadFrame() {
    const r = roundByKey(L.key), f = $('#lv-if'); if (!r || !f || r.pseudo) return;
    clearInterval(L.timer); clearInterval(L.hookT);
    const n = ++L.loadN; L.cur = -1; L.screen = ''; L.revealed = false; showStatus();
    f.src = `index.html?preview=${encodeURIComponent('round:' + r.key)}&t=${Date.now()}`;
    // 盡快掛上 QUIZ.roundSet，取得這一場實際出的題號（有 pick 的關卡每次抽題都不一樣）
    L.hookT = setInterval(() => {
      if (n !== L.loadN) { clearInterval(L.hookT); return; }
      try {
        const w = f.contentWindow;
        if (!w || !/preview=/.test(w.location.search) || !w.QUIZ || !w.QUIZ.roundSet) return;
        if (!w.QUIZ.__edHook) {
          const o = w.QUIZ.roundSet;
          w.QUIZ.roundSet = function (rr, ids) { const set = o.apply(this, arguments); if (set && rr && rr.key === L.key && n === L.loadN) { w.__edIds = set.ids.slice(); } return set; };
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
    s.textContent = !sc ? '載入中…' : sc === 'q' ? `第 ${L.cur + 1} 題・${L.revealed ? '公布答案' : '題目'}` : (SCREEN[sc] || sc) + (L.cur >= 0 && sc !== 'result' && sc !== 'intro' ? `（第 ${L.cur + 1} 題）` : '');
  }
  // 讀 iframe 現在播到哪：畫面種類、是否已公布、第幾題
  function poll() {
    const f = $('#lv-if'); if (!f || L.view !== 'live') return;
    let w, doc;
    try { w = f.contentWindow; doc = f.contentDocument; } catch (e) { return; }
    if (!doc || !w.location || !/preview=/.test(w.location.search)) return;
    const st = doc.getElementById('stage'); if (!st) return;
    if (w.__edIds && w.__edIds.join() !== L.ids.join()) { L.ids = w.__edIds.slice(); renderQs(); }
    const screen = st.dataset.screen || '', revealed = st.classList.contains('is-revealed');
    let cur = L.cur;
    if (screen === 'q') {
      const dots = [...doc.querySelectorAll('.q-progress i')], i = dots.findIndex((d) => d.classList.contains('cur'));
      if (i >= 0) cur = i;
    } else if (screen === 'intro') cur = -1;
    if (screen !== L.screen || revealed !== L.revealed || cur !== L.cur) {
      const moved = cur !== L.cur;
      L.screen = screen; L.revealed = revealed; L.cur = cur; showStatus();
      document.querySelectorAll('#live-side .lvq').forEach((c) => c.classList.toggle('cur', +c.dataset.n === L.cur));
      if (moved && L.cur >= 0) { const c = document.querySelector(`#live-side .lvq[data-n="${L.cur}"]`); if (c) c.scrollIntoView({ block: 'nearest' }); }
    }
  }
  $('#live-stage').addEventListener('click', (e) => {
    if (L.mode === 'mat') return;
    const b = e.target.closest('[data-lv]'); if (!b) return;
    const a = b.dataset.lv, f = $('#lv-if');
    if (a === 'reload') { loadFrame(); return; }
    if (a === 'fs') { const fr = $('#lv-frame'); if (fr && fr.requestFullscreen) fr.requestFullscreen(); return; }
    if (f && f.contentWindow) { f.contentWindow.postMessage({ chillPreview: a }, location.origin); try { f.focus(); } catch (er) { /* 略過 */ } }
  });

  /* ---------- 右欄：每一題的意見框 ---------- */
  function qLabel(id) {
    const it = ED.itemOfQid(id); if (!it) return '';
    if (it.element) return ED.qLabel(id, it);
    const q = it.raw || {}, t = ED.textOf(q.question).replace(/\s+/g, ' ').trim();
    return t ? (t.length > 22 ? t.slice(0, 22) + '…' : t) : it.label;
  }
  const shown = () => (ED.mr && ED.mr.shownIds(L.key)) || L.ids;
  function qCard(id, i) {
    const r = roundByKey(L.key), it = ED.itemOfQid(id), key = opKey(L.key, id), d = ED.draft[key];
    const sent = d && ED.pendingKeys().indexOf(key) < 0;
    const lines = it ? ED.matLines(it, { qid: id, round: r, n: r ? r.ids.indexOf(id) + 1 : 0 }) : [];
    return `<div class="lvq${i === L.cur ? ' cur' : ''}${d ? ' has' : ''}" data-n="${i}" data-q="${esc(id)}">
      <div class="lvq-h"><b class="sn">${i + 1}</b><small>${esc(id)}</small>${it ? `<span class="lb" title="${esc(qLabel(id))}">${esc(qLabel(id))}</span>` : '<span class="lb miss">⚠ 題庫裡找不到這題</span>'}</div>
      ${lines.length ? ED.matLineOf(lines[0]) : ''}
      <textarea data-op="${esc(id)}" rows="2" placeholder="這題的意見（舞台師與命題員搭配得怎麼樣？）">${esc(opText(L.key, id))}</textarea>
      <div class="lvq-f">${ED.mr ? ED.mr.cardHTML(id, L.key, i, shown().length) : ''}<button type="button" class="small" data-edit="${esc(id)}" title="切到素材編輯並打開這一題">素材編輯 →</button><small class="${d && !sent ? 'pend' : ''}">${d ? (sent ? '已送出' : '未送出') : ''}</small></div></div>`;
  }
  function renderQs() {
    const box = $('#live-side'), r = roundByKey(L.key); if (!r) return;
    const keep = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.op;
    const pos = keep ? [document.activeElement.selectionStart, document.activeElement.selectionEnd] : null;
    const ids = shown();
    const rr = ED.mr && Object.assign({}, r, { ids: r.pseudo ? ids : r.ids });
    box.innerHTML = `${ED.mr ? ED.mr.bannerHTML(rr) : ''}<h3>每題意見（${ids.length} 題）</h3><p class="tip">寫在這裡的意見會跟著右上角「儲存」一起送出。</p><div class="lvq-list">${ids.map(qCard).join('')}</div>`;
    if (keep) { const t = box.querySelector(`textarea[data-op="${CSS.escape(keep)}"]`); if (t) { t.focus(); if (pos) t.setSelectionRange(pos[0], pos[1]); } }
  }
  $('#live-side').addEventListener('input', (e) => {
    const t = e.target; if (!t.dataset || !t.dataset.op || L.mode === 'mat') return;
    const id = t.dataset.op, key = opKey(L.key, id), text = t.value.trim();
    if (text) ED.draft[key] = { opinion: { id, round: L.key, text } }; else delete ED.draft[key];
    ED.saveDraft();
    const card = t.closest('.lvq'); card.classList.toggle('has', !!text);
    const sm = card.querySelector('.lvq-f small'); sm.textContent = text ? '未送出' : ''; sm.className = text ? 'pend' : '';
    // 左欄的 💬 數量
    clearTimeout(L.opT); L.opT = setTimeout(renderList, 400);
  });
  $('#live-side').addEventListener('click', (e) => {
    if (L.mode === 'mat') return;
    const b = e.target.closest('[data-edit]'); if (b) ED.goEdit(b.dataset.edit, L.key);
  });

  // 按「儲存」複製之後，更新每題的「未送出／已送出」
  const refreshSent = () => {
    if (L.view !== 'live') return;
    const pend = ED.pendingKeys();
    document.querySelectorAll('#live-side .lvq').forEach((c) => {
      const key = opKey(L.key, c.dataset.q), d = ED.draft[key], sm = c.querySelector('.lvq-f small');
      sm.textContent = d ? (pend.indexOf(key) < 0 ? '已送出' : '未送出') : ''; sm.className = d && pend.indexOf(key) >= 0 ? 'pend' : '';
    });
  };
  ['#m-copy', '#m-go'].forEach((s) => $(s).addEventListener('click', () => setTimeout(refreshSent, 300)));

  // 載入完成後：網址 ?view=live（&round=關卡 key）直接開整關試播
  const start0 = ED.start;
  ED.start = async () => {
    await start0();
    const p = new URLSearchParams(location.search);
    if (p.get('view') === 'live') ED.setView('live', { round: p.get('round') || '', mode: p.get('mode') || '' });
  };
})();
