/* CHILL 益智問答：題庫編輯頁（editor.html）核心
   - 分頁：文字｜圖片｜聲音｜影片；每頁列出「本次更新」（網址 ?open=題號,題號）、「新上傳」（inbox/index.json）與題庫中的題目
   - 共用：按鈕選項、標籤編輯、草稿自動暫存、AI 建議提示、複製並前往 Claude
   - 各分頁的編輯畫面：文字在這個檔案；圖片 js/editor-image.js；聲音、影片 js/editor-media.js
   這一頁只讀取題庫、不會改到檔案。改完複製「修改結果」貼給 Claude 才會更新題庫。 */
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const clone = (o) => (o === undefined ? undefined : JSON.parse(JSON.stringify(o)));
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
  };
  const K = { draft: 'chill-editor-draft-v2', sent: 'chill-editor-sent', sentMeta: 'chill-editor-sent-meta', url: 'chill-claude-url', saved: 'chill-editor-saved-at', rem: 'chill-editor-remind', remSent: 'chill-editor-remind-sent', groups: 'chill-editor-groups', sec: 'chill-editor-sections', by: 'chill-editor-classby', wf: 'chill-editor-warnfilter', rc: 'chill-editor-recheck' };
  // 題組說明（左欄「題組」分類時顯示）
  const THEME_NOTE = { pic: '看圖回答問題' };

  const DOMAINS = ['生活', '科學自然', '人文歷史', '語文', '社會財經', '品牌', '影視動漫', '音樂', '運動']; // 領域 9 類（docs/名詞定義.md）
  const TABS = [['image', '圖片'], ['audio', '聲音'], ['video', '影片']]; // 素材編輯不放文字分頁（老大 12-21）
  // 標籤欄位：[欄位名稱, 對應 tags.json 的分組]；不屬於任何欄位的標籤放在最後一欄「其他」
  const FIELDS = {
    text: [['知識主題', ['知識主題']], ['活動', ['活動']], ['類型', ['類型']]],
    image: [['作品', ['作品']], ['人物', ['人物']], ['品牌', ['品牌']], ['場景', ['場景']], ['招式', ['招式']], ['年代', ['年代']], ['語言／地區', ['語言／地區']], ['類型', ['類型', '知識主題', '活動']]],
    audio: [['歌手', ['人物']], ['作品', ['作品']], ['年代', ['年代']], ['語言', ['語言／地區']], ['類型', ['類型', '活動']]],
  };
  FIELDS.video = FIELDS.audio;
  // 素材卡的答案資料（作品、人物、台詞、品牌…）
  const EL_KEYS = ['work', 'workNote', 'people', 'quote', 'brand', 'brandAsk', 'brandNote', 'move', 'item', 'place', 'name']; // name＝素材卡名稱「分組｜種類｜主體」（圖片分頁新版 ?img=2，js/editor-image2.js 寫入）
  const EDIT_KEYS = EL_KEYS.concat(['pending', 'pop', 'tip', 'tips', 'answerTextBox', 'remind', 'review', 'imgType', 'shows', 'asksCustom', 'levels', 'fxBoxes', 'effects', 'question', 'answer', 'wrong', 'note', 'tags', 'newTags', 'level', 'status', 'regions', 'focusBox', 'segments', 'cover', 'wholeMat', 'nameType', 'nameTitle', 'domain', 'kind', 'subject', 'solo', 'illus', 'state', 'effect', 'zoom', 'submit', 'singer', 'title', 'play', 'year', 'order', 'orderLabel', 'hint']); // order／orderLabel／hint＝排順序題（type: order）；singer／title／play／year＝音樂素材卡（bank/music.json，js/editor-music.js）
  const LEVELS = [[1, '簡單'], [2, '中等'], [3, '困難']];
  // 圖片類型（素材卡的 imgType）：所有類型都可以複選提問方式（2026-12-02 老大）
  const IMG_TYPES = ['標誌', '真人', '動畫人物', '動畫場景'];
  const KIND_TYPE = { 標誌: '標誌', 人物: '真人', 劇照: '動畫場景' }; // inbox 檔名類型 → 圖片類型

  const ED = (window.ED = { $, esc, clone, store, panes: {}, items: [], themes: {}, tags: { groups: {}, aliases: {} }, tab: 'image', cur: null, state: null, draft: {}, recent: [], confirms: [], loadFails: [] });
  // 待確認：總監列的問題（bank/confirm.json）的選擇，暫存在草稿的 'confirm:<id>' 這一項
  const CF = 'confirm:';
  const OPN = 'opinion:'; // 整關試播分頁的意見：草稿 key opinion:<關卡 key>:<題號>，值 {opinion: {id, round, text}}（js/editor-live.js）
  const ACT = 'act:'; // 整關試播分頁：act:round:<關卡 key>、act:group:<題組 key>、act:q:<題號>，值 {line: {…匯出的那一行…}}（js/editor-live.js）
  const RD = 'round:'; // 系列關卡分頁的草稿 key：round:<關卡 key>，值 {override: {…整組…}}（js/editor-series.js）

  /* ---------- 讀取題庫 ---------- */
  const blockOf = (b) => (b && typeof b === 'object' ? b : { text: b == null ? '' : String(b) });
  const textOf = (b) => blockOf(b).text || '';
  // 錯棚現場：play 是「錯棚現場」，或題目文字有［錯詞|正確詞|出處］（和 js/types/open.js 的判斷相同）
  ED.isMix = (q, st) => ((st && st.play) || q.play) === '錯棚現場' || /［[^［］]*\|[^［］]*\|[^［］]*］/.test(st && st.question != null ? String(st.question) : textOf(q.question));
  const mediaTab = (b) => (b.audio ? 'audio' : b.video ? 'video' : b.image ? 'image' : 'text');
  // 原始資料的 hide: "mask" 是預設值，一律省略，方便比較
  // 排順序題的答案摘要：「甲 → 乙 → 丙 → 丁」
  const orderText = (o) => (Array.isArray(o) ? o.map((x) => String(x).trim()).filter(Boolean).join(' → ') : '');
  ED.orderText = orderText;
  ED.tidyRegions = (rs) => (rs || []).map((r) => { const o = Object.assign({}, r); if (o.hide === 'mask') delete o.hide; return o; });
  window.QUIZ = {
    registerTheme(t) { ED.themes[t.key] = t; },
    addElements(key, list) {
      list.forEach((el) => {
        if (!el.image) return;
        ED.items.push({ uid: el.id, src: 'bank', tab: 'image', key, id: el.id, element: true, raw: el, file: el.image,
          label: el.work || el.brand || el.item || el.place || '', people: (el.people || []).map((p) => p.name),
          orig: Object.assign({ pending: el.pending || null, imgType: el.imgType || null, tags: el.tags || [], status: el.status || 'on', regions: ED.tidyRegions(el.regions), shows: el.shows || null, asksCustom: el.asksCustom || null, levels: el.levels || null, fxBoxes: el.fxBoxes || null, answerTextBox: el.answerTextBox || null, tips: el.tips || null },
            ...EL_KEYS.filter((k) => k in el).map((k) => ({ [k]: JSON.parse(JSON.stringify(el[k])) }))) });
      });
    },
    // 素材卡（bank/materials.json，2026-12-19）：一張卡一個項目；不是出題卡展開的 element，舊的 element 判斷一律不碰它
    addMaterials(list) {
      (list || []).forEach((m) => {
        if (!m || !m.mid || !m.image) return;
        const fx = m.fx && typeof m.fx === 'object' ? m.fx : {}, zoom = Array.isArray(m.zoom) ? m.zoom : Array.isArray(fx.zoom) ? fx.zoom : null; // 新格式 effect＋zoom；舊格式 fx.zoom 有框就當放大縮小
        const effect = ['無特效', '馬賽克', '放大縮小'].includes(m.effect) ? m.effect : zoom ? '放大縮小' : '無特效';
        const orig = { state: m.state || '未審查', solo: !!m.solo, illus: !!m.illus, effect, zoom: effect === '放大縮小' ? zoom : null, sent: !!m.sent };
        ['domain', 'imgType', 'kind', 'work', 'subject', 'note'].forEach((k) => { if (m[k]) orig[k] = m[k]; });
        ED.items.push({ uid: 'mat:' + m.mid, src: 'bank', tab: 'image', key: 'mat', id: m.mid, mat: true, raw: m, file: m.image, label: [m.work, m.kind, m.subject].filter(Boolean).join('｜') || m.mid, people: [], orig });
      });
    },
    // 音樂素材卡（bank/music.json，2026-12-20）：一首歌一個項目（tab＝audio、music＝true）；片段 segments 直接用 music.json 的欄位名稱
    addMusic(list) {
      (list || []).forEach((m) => {
        if (!m || !m.mid || !m.audio) return;
        const orig = { state: m.state || '未審查', sent: !!m.sent, segments: JSON.parse(JSON.stringify(Array.isArray(m.segments) ? m.segments : [])) };
        ['singer', 'title', 'work', 'year', 'play', 'note'].forEach((k) => { if (m[k]) orig[k] = m[k]; });
        ED.items.push({ uid: 'mus:' + m.mid, src: 'bank', tab: 'audio', key: 'mus', id: m.mid, music: true, raw: m, file: m.audio, label: m.title || m.mid, people: [], orig });
      });
    },
    // 影片素材卡（bank/videos.json，2026-12-21）：一部影片一個項目（tab＝video、vid＝true）；每段 segments 自己有 state、subject（js/editor-video.js）
    addVideos(list) {
      (list || []).forEach((m) => {
        if (!m || !m.mid || !m.video) return;
        const segs = (Array.isArray(m.segments) ? m.segments : []).map((g) => { const o = JSON.parse(JSON.stringify(g)); o.role = '素材'; o.state = ['已核准', '不採用'].includes(g.state) ? g.state : '未審查'; if (!o.subject) delete o.subject; return o; });
        const orig = { segments: segs };
        ['work', 'note'].forEach((k) => { if (m[k]) orig[k] = m[k]; });
        ED.items.push({ uid: 'vid:' + m.mid, src: 'bank', tab: 'video', key: 'vid', id: m.mid, vid: true, raw: m, file: m.video, label: m.work || m.mid, people: [], orig });
      });
    },
    addQuestions(key, list) {
      list.forEach((q) => {
        // 錯棚現場（題目有作品圖）也放在文字分頁：主要編輯的是句子裡的［錯詞|正確詞|出處］
        const b = blockOf(q.question), tab = ED.isMix(q) || (q.type === 'fill' && !b.image) ? 'text' : mediaTab(b);
        const a = typeof q.answer === 'boolean' ? (q.answer ? '對' : '錯') : textOf(q.answer);
        const it = { uid: q.id, src: 'bank', tab, key, id: q.id, raw: q, label: a || (q.type === 'order' ? orderText(q.order) : '') || textOf(q.question).slice(0, 18), people: [],
          file: b.image || b.audio || b.video || '', orig: { pending: q.pending || null, tags: q.tags || [], level: q.level || 1, status: q.status || 'on', tip: q.tip || '' } };
        if (tab === 'text') {
          if (typeof q.question === 'string') it.orig.question = q.question;
          else if (ED.isMix(q)) it.orig.question = b.text || ''; // 只編輯句子（question.text），作品圖不動
          if (typeof q.answer === 'string' || typeof q.answer === 'boolean') it.orig.answer = q.answer;
          if (Array.isArray(q.wrong) && q.wrong.every((w) => typeof w === 'string')) it.orig.wrong = q.wrong.slice();
          it.orig.note = q.note || '';
          // 排順序題：正確順序、每格標籤、作答說明（沒有 answer／wrong）
          if (q.type === 'order') {
            it.orig.order = (q.order || []).slice(); it.orig.hint = q.hint || '';
            if (Array.isArray(q.orderLabel)) it.orig.orderLabel = q.orderLabel.slice();
            if (typeof q.question !== 'string') it.orig.question = b.text || '';
          }
        }
        if (tab === 'image') Object.assign(it.orig, { regions: ED.tidyRegions(q.regions), focusBox: q.focusBox || null, effects: q.effects || null, answerTextBox: q.answerTextBox || null }, 'name' in q ? { name: q.name } : {}); // name：名稱「分組｜種類｜主體」（舊格式題也可以填，js/editor-image.js）
        if (tab === 'audio' || tab === 'video') it.orig.segments = [{ start: +b.start || 0, end: b.end != null ? +b.end : null, play: q.play || '' }];
        ED.items.push(it);
      });
    },
  };
  const T = window.ED_T || Date.now(), withV = (u, v) => u + (u.includes('?') ? '&' : '?') + 'v=' + v, fresh = (u) => withV(u, T);
  /* ---------- 載入失敗：自動重試一次（換新的 ?v=），還是失敗就在中欄上方列出檔名＋「重新載入」，其他讀得到的照常顯示 ---------- */
  const FAIL_NAME = { 'index.html': '題庫清單', 'bank/tags.json': '標籤字典', 'bank/songs.json': '歌曲資料', 'bank/confirm.json': '待確認清單', 'bank/rounds.json': '關卡清單', 'inbox/index.json': '新上傳清單',
    'bank/reminders.json': '提醒清單', 'bank/suggest.json': 'AI 建議', 'js/editor.js': '編輯頁程式', 'js/editor-image.js': '圖片分頁程式', 'js/editor-media.js': '聲音影片分頁程式' };
  const failName = (f) => {
    const m = /^(bank|themes)\/([\w-]+)\.js$/.exec(f);
    if (m) return `${(ED.themes[m[2]] || {}).name || m[2]}${m[1] === 'bank' ? '題庫' : '主題外觀'}（${f}）`;
    return `${FAIL_NAME[f] || f}（${f}）`;
  };
  ED.showFails = () => {
    const box = $('#loaderr'); if (!box) return;
    const fs = [...new Set(ED.loadFails)];
    box.hidden = !fs.length;
    box.innerHTML = fs.length ? `<div><b>⚠ 載入失敗：${fs.map((f) => esc(failName(f))).join('、')}</b><small>網站可能剛好在更新，等 1 分鐘再按「重新載入」。其他讀得到的內容照常顯示。</small></div><button type="button" id="reload">重新載入</button>` : '';
    const b = $('#reload', box); if (b) b.onclick = () => location.reload();
  };
  const fail = (f) => { ED.loadFails.push(f); ED.showFails(); };
  const loadOnce = (u) => new Promise((ok, no) => { const s = document.createElement('script'); s.src = u; s.onload = ok; s.onerror = () => { s.remove(); no(); }; document.body.appendChild(s); });
  const load = async (src) => { try { await loadOnce(fresh(src)); } catch (e) { try { await loadOnce(withV(src, Date.now())); } catch (e2) { fail(src); } } };
  // optional：檔案不存在（404）就當作沒有，不算失敗
  const getJSON = async (u, optional) => {
    for (let k = 0; k < 2; k++) {
      try {
        const r = await fetch(k ? withV(u, Date.now()) : fresh(u), { cache: 'no-store' });
        if (r.status === 404 && optional) return null;
        if (r.ok) return await r.json();
      } catch (e) { /* 重試 */ }
    }
    fail(u); return null;
  };
  const getText = async (u) => {
    for (let k = 0; k < 2; k++) {
      try { const r = await fetch(k ? withV(u, Date.now()) : fresh(u), { cache: 'no-store' }); if (r.ok) return await r.text(); } catch (e) { /* 重試 */ }
    }
    fail(u); return '';
  };

  // 檢查編輯頁讀到的是不是最新版（sw.js 一定連網讀；version.js 可能來自舊快取）
  async function checkFresh() {
    try {
      const sw = await (await fetch(fresh('sw.js'), { cache: 'no-store' })).text(), vj = await (await fetch(fresh('js/version.js'), { cache: 'no-store' })).text();
      const a = (/VERSION = '([^']+)'/.exec(sw) || [])[1], b = (/"version": "([^"]+)"/.exec(vj) || [])[1];
      if (a && b && a !== b) {
        const n = document.createElement('div'); n.className = 'stale-bar';
        n.innerHTML = '⚠ 編輯頁讀到的是舊版內容。請按 <b>Ctrl＋Shift＋R</b>（Mac：⌘＋Shift＋R）重新整理；或先打開問答首頁一次，再回來重新整理。';
        document.body.prepend(n);
      }
    } catch (e) { /* 離線時略過 */ }
  }
  // 目前網站版本（js/version.js 的 version 與 built，built 是台灣時間「YYYY-MM-DD HH:MM」）
  async function siteVersion() {
    try {
      const vj = await (await fetch(fresh('js/version.js'), { cache: 'no-store' })).text();
      const v = (/"version": "([^"]+)"/.exec(vj) || [])[1], b = (/"built": "([^"]+)"/.exec(vj) || [])[1];
      return v ? { version: v, built: b || '' } : null;
    } catch (e) { return null; }
  }
  const nowTW = () => new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Taipei', hour12: false }).slice(0, 16);
  // 已送出的暫存：網站在送出之後更新過（總監處理並推送了），就清掉「送出時的內容、之後沒再改」的欄位；送出後又改的欄位保留
  // 送出時記下的 {ver, tw}：網站版本不同、且建置時間不早於送出時間＝總監已處理並推送
  const handledBy = (m, ver) => !m || (m.ver !== ver.version && (!m.tw || !ver.built || ver.built >= m.tw));
  function clearSent(saved, ver) {
    if (!ver) return 0; // 離線、讀不到版本時不動
    const sent = store.get(K.sent, {}) || {}, meta = store.get(K.sentMeta, {}) || {};
    let n = clearRemSent(ver);
    Object.keys(sent).forEach((k) => {
      // 舊版沒有記錄送出版本的，視為送出時是比現在舊的版本
      if (!handledBy(meta[k], ver)) return;
      const d = saved[k], s = sent[k] || {};
      if (d) {
        let cut = false;
        Object.keys(s).forEach((f) => { if (f in d && JSON.stringify(d[f]) === JSON.stringify(s[f])) { delete d[f]; cut = true; } });
        if (d.newTags && !d.tags) delete d.newTags;
        if (!Object.keys(d).length) delete saved[k];
        if (cut) n++;
      }
      delete sent[k]; delete meta[k];
    });
    store.set(K.sent, sent); store.set(K.sentMeta, meta);
    return n;
  }
  // 「📝 提醒」視窗：送出過的整體提醒（add）與完成勾選（done），網站更新後一樣清掉；送出後又新增或又勾選的沒有記錄，會保留
  function clearRemSent(ver) {
    const rs = store.get(K.remSent, {}) || {}, r = Object.assign({ add: [], done: [] }, store.get(K.rem, {}));
    let n = 0;
    ['add', 'done'].forEach((f) => {
      const m = rs[f] || {};
      Object.keys(m).forEach((t) => {
        if (!handledBy(m[t], ver)) return;
        const i = r[f].indexOf(t); if (i >= 0) { r[f].splice(i, 1); n++; }
        delete m[t];
      });
      rs[f] = m;
    });
    if (n) store.set(K.rem, r);
    store.set(K.remSent, rs);
    return n;
  }
  // 送出時記下提醒的送出版本（已記錄、內容沒變的保留原本時間；已經不在清單的移除）
  function markRemSent(v, tw) {
    const rs = store.get(K.remSent, {}) || {}, r = remState();
    ['add', 'done'].forEach((f) => {
      const old = rs[f] || {}, m = {};
      r[f].forEach((t) => { m[t] = old[t] || { ver: v.version || '', tw }; });
      rs[f] = m;
    });
    store.set(K.remSent, rs);
  }
  // 送出後又新增、又勾選（或取消再勾）的提醒：拿掉送出記錄，網站更新時不會被清掉
  function unmarkRem(f, t) {
    const rs = store.get(K.remSent, {}) || {};
    if (rs[f] && t in rs[f]) { delete rs[f][t]; store.set(K.remSent, rs); }
  }
  ED.toast = (msg) => {
    const t = document.createElement('div'); t.className = 'ed-toast'; t.textContent = msg; document.body.appendChild(t);
    setTimeout(() => t.classList.add('out'), 3600); setTimeout(() => t.remove(), 4200);
  };
  // 載入畫面（editor.html 的 #boot）：顯示目前步驟與進度，讀完淡出
  const boot = (msg, frac) => { if (window.ED_BOOT) window.ED_BOOT(msg, frac); };
  const bootDone = () => {
    clearTimeout(window.ED_BOOT_T); boot('完成', 1);
    const b = $('#boot'); if (!b) return;
    b.classList.add('out'); setTimeout(() => { b.hidden = true; }, 400);
  };
  const bootErr = (e) => {
    clearTimeout(window.ED_BOOT_T);
    const b = $('#boot'); if (!b) return;
    b.classList.add('err'); $('#boot-t').textContent = '⚠ 開啟時發生問題';
    $('#boot-s').textContent = '網站可能剛好在更新，等 1 分鐘再按「重新載入」。' + (e && e.message ? `（${e.message}）` : '');
    $('#boot-slow').hidden = true; $('#boot-re').hidden = false;
  };
  ED.start = async () => {
    try { await start(); bootDone(); } catch (e) { console.error(e); bootErr(e); }
  };
  const start = async () => {
    checkFresh();
    (window.ED_FAILS || []).forEach((f) => ED.loadFails.push(f)); ED.showFails();
    const verP = siteVersion();
    boot('讀取題庫清單', 0.14);
    const html = await getText('index.html');
    const block = (html.match(/CONTENT:START[\s\S]*?CONTENT:END/) || [''])[0];
    const srcs = [...block.matchAll(/src="((?:themes|bank)\/[^"]+)"/g)].map((m) => m[1]);
    // 資料檔先同時開始下載（讀題庫時一起進行），之後依序取用
    const JS = ['bank/tags.json', 'inbox/index.json', 'bank/songs.json', 'bank/reminders.json', 'bank/confirm.json', 'bank/suggest.json', 'bank/rounds.json', 'bank/materials.json', 'bank/music.json', 'bank/videos.json'];
    let jsonDone = 0;
    const jp = {}; JS.forEach((u) => { jp[u] = getJSON(u, u === 'bank/confirm.json' || u === 'bank/rounds.json' || u === 'bank/materials.json' || u === 'bank/music.json' || u === 'bank/videos.json').then((v) => { jsonDone++; return v; }); });
    const BN = { themes: '主題外觀', bank: '題庫' };
    for (let i = 0; i < srcs.length; i++) {
      const m = /^(themes|bank)\/([\w-]+)/.exec(srcs[i]) || [], nm = (m[1] === 'bank' && (ED.themes[m[2]] || {}).name) || m[2] || '';
      boot(`讀取${BN[m[1]] || '資料'}（${i + 1}／${srcs.length}）${nm && m[1] === 'bank' ? '：' + nm : ''}`, 0.15 + 0.6 * (i / srcs.length));
      await load(srcs[i]);
    }
    boot('讀取標籤、新上傳、待確認…', 0.78);
    const tick = setInterval(() => boot(`讀取標籤、新上傳、待確認…（${jsonDone}／${JS.length}）`, 0.78 + 0.14 * (jsonDone / JS.length)), 150);
    await Promise.all(Object.values(jp)); clearInterval(tick);
    ED.showFails(); // 主題讀到之後，失敗的題庫改用主題名稱顯示
    ED.tags = (await jp['bank/tags.json']) || ED.tags;
    const inbox = (await jp['inbox/index.json']) || [];
    // 已經做成題目的歌曲（bank/songs.json）：預先填好答案、標籤、片段，標成「已出題」
    const songs = ((await jp['bank/songs.json']) || {}).items || {};
    // 2026-12-18：songs.json 的每首歌都建一個「整首歌」項目（就算 inbox/index.json 沒列）；它的題目收在歌底下（done），聲音分頁左欄一首歌一行
    const inboxFiles = inbox.concat(Object.keys(songs).filter((k) => !inbox.some((f) => f.file === k)).map((k) => ({ file: k, type: 'audio' })));
    inboxFiles.forEach((f) => {
      const name = f.file.split('/').pop(), done = songs[f.file];
      const orig = Object.assign({ answer: '', note: '', tags: [] }, f.type === 'image' ? { regions: [], focusBox: null } : { segments: [] }, f.type === 'video' ? { cover: null } : {});
      // 新上傳的圖片：依檔名類型預設圖片類型（標誌→標誌、人物→真人、劇照→動畫場景），可以在右欄改
      if (f.type === 'image' && KIND_TYPE[f.kind]) orig.imgType = KIND_TYPE[f.kind];
      if (done) Object.assign(orig, { answer: done.answer || '', tags: (done.tags || []).slice(), segments: JSON.parse(JSON.stringify(done.segments || [])), pop: done.pop || '熱門' });
      // 聲音名稱與整首是素材（偏執素材控寫在 songs.json 該首歌或 inbox/index.json 該檔）：讀回來，老大選過的歌名、出題類型重開後才會保留（2026-12-18）
      if (f.type === 'audio') {
        ['name', 'nameTitle', 'nameType'].forEach((k) => { const v = (done && done[k]) || f[k]; if (typeof v === 'string' && v) orig[k] = v; });
        if ((done && done.wholeMat) || f.wholeMat) orig.wholeMat = true;
      }
      ED.items.unshift({ uid: 'inbox:' + f.file, src: 'inbox', tab: f.type, key: '', id: '', file: f.file, info: f, done: done ? done.questions || [] : null, doneAt: done && done.updated ? Date.parse(done.updated) : 0, label: name.replace(/\.[^.]+$/, ''), people: [], orig });
    });
    window.QUIZ.addMaterials(await jp['bank/materials.json']);
    window.QUIZ.addMusic(await jp['bank/music.json']);
    window.QUIZ.addVideos(await jp['bank/videos.json']);
    // AI 補齊的建議（bank/suggest.json），等使用者審核
    ED.reminders = (((await jp['bank/reminders.json']) || {}).items) || [];
    // 待確認（bank/confirm.json）：不存在時當作空清單
    ED.confirms = (((await jp['bank/confirm.json']) || {}).items || []).filter((c) => c && c.id && Array.isArray(c.options));
    // 關卡（bank/rounds.json）：「出現在關卡」資訊列與左欄「🔒 系列關卡」用；不存在時當作沒有關卡
    { const rj = (await jp['bank/rounds.json']) || {}; ED.rounds = [].concat(rj.demo && Array.isArray(rj.demo.ids) ? [rj.demo] : [], (rj.rounds || []).filter((r) => r && Array.isArray(r.ids)));
      ED.freeRounds = (Array.isArray(rj.freeRounds) ? rj.freeRounds : []).filter((r) => r && r.key && Array.isArray(r.ids)).map((r) => Object.assign({}, r, { free: true })); // 獨立關卡（各類型關卡用）
      ED.groups = (Array.isArray(rj.groups) ? rj.groups : []).filter((g) => g && g.key && Array.isArray(g.rounds)); }
    boot('整理暫存的修改', 0.94);
    const sg = ((await jp['bank/suggest.json']) || {}).items || {};
    // AI 建議：auto＝已直接採用（只顯示，不用審核）；其他（例如查不到的待查證）仍要審核
    ED.items.forEach((it) => {
      const x = it.src === 'inbox' ? sg[it.file] : sg[it.id]; if (!x) return;
      it.auto = x.filter((i) => i.auto); const rest = x.filter((i) => !i.auto); if (rest.length) it.suggest = rest;
    });
    // 草稿：已經套用到題庫的修改、已經不存在的建議自動清掉
    const saved = store.get(K.draft, {}), dtime = store.get(DRAFT_T, {});
    ED.siteVer = await verP;
    const cleared = clearSent(saved, ED.siteVer);
    for (const k in saved) {
      // 待確認的選擇：總監處理完會從 confirm.json 移除，清單裡沒有的就不留
      if (k.startsWith(CF)) { const c = ED.confirms.find((x) => x.id === k.slice(CF.length)); if (c && saved[k] && saved[k].confirm) ED.draft[k] = saved[k]; continue; }
      // 整關試播的意見（opinion:<關卡>:<題號>）：有字才保留
      if (k.startsWith(OPN)) { const o = saved[k] && saved[k].opinion; if (o && o.id && o.round && String(o.text || '').trim()) ED.draft[k] = saved[k]; continue; }
      // 整關試播的關卡／題組／未審查題目動作（act:…）：有內容就保留
      if (k.startsWith(ACT)) { if (saved[k] && saved[k].line && typeof saved[k].line === 'object') ED.draft[k] = saved[k]; continue; }
      // 系列關卡的改寫（round:<key>）：關卡還在、內容和題庫不同才保留
      if (k.startsWith(RD)) { if (ED.seriesPane && ED.seriesPane.keepDraft(k.slice(RD.length), saved[k])) ED.draft[k] = saved[k]; continue; }
      const it = ED.items.find((x) => x.uid === k); if (!it) continue;
      // 已出題的歌：Claude 更新題庫之後，比它舊的暫存就清掉（避免舊內容一直被重複貼回）
      if (it.doneAt && !((dtime[k] || 0) > it.doneAt)) continue;
      const d = saved[k];
      if (sameAsBank(it, d)) continue; // 和題庫內容一樣（例如歌詞填空的歌詞、暫停點）就不算修改
      if (d.review) { const keep = new Set(ED.reviewPaths(it)); Object.keys(d.review).forEach((p) => { if (!keep.has(p)) delete d.review[p]; }); }
      if (Object.keys(diffOf(it, Object.assign(clone(it.orig), d))).length) ED.draft[k] = d;
    }
    saveDraft(true);
    if (cleared) ED.toast(`已清除 ${cleared} 項已處理的暫存`);
    // 本次更新：網址 ?open=題號,題號
    const want = (new URLSearchParams(location.search).get('open') || '').split(',').map((s) => s.trim()).filter(Boolean);
    ED.recent = want.map((id) => ED.items.find((x) => x.id === id || x.uid === id || x.file === id)).filter(Boolean);
    const firstRecent = ED.recent[0];
    const firstTab = firstRecent ? [firstRecent.tab] : TABS.find(([t]) => ED.items.some((x) => x.tab === t && x.src === 'inbox')) || ['image'];
    ED.tab = firstTab[0];
    // ?open=round:<關卡 key>：直接打開系列關卡分頁的這一組
    const wantRound = !firstRecent && ED.seriesPane && want.map((x) => (x.startsWith(RD) ? x.slice(RD.length) : '')).find((k) => k && ED.series().some((r) => r.key === k));
    if (wantRound) { ED.tab = 'series'; renderTabs(); renderList(); updateStatus(); ED.seriesPane.open(wantRound); return; }
    renderTabs(); renderList(); updateStatus();
    const first = firstRecent || firstOf(ED.tab); if (first) ED.open(first.uid);
  };

  /* ---------- 分頁與清單 ---------- */
  const firstOf = (t) => (t === 'image' ? ED.items.find((x) => x.mat) : t === 'audio' ? ED.items.find((x) => x.music) : t === 'video' ? ED.items.find((x) => x.vid) : null) || ED.items.find((x) => x.tab === t);
  function renderTabs() {
    $('#tabs').innerHTML = TABS.map(([t, n]) => {
      const so = ED.songOf(), all = ED.items.filter((x) => x.tab === t && !(x.src === 'bank' && so[x.id]) && !(t === 'image' && (x.src === 'inbox' || !x.element))), cnt = t === 'audio' ? new Set(all.map((x) => x.file || x.uid)).size : all.length, nw = all.filter((x) => x.src === 'inbox' && !x.done).length, rc = ED.recent.filter((x) => x.tab === t).length;
      const rv = all.filter((x) => ED.undecided(x) > 0).length, cf = t === 'image' && ED.imgPendCount ? ED.imgPendCount() : cfEntries(t).filter((e) => !e.chosen).length;
      if (t === 'audio' && ED.musTabText) return `<button type="button" data-tab="${t}" class="${ED.tab === t ? 'on' : ''}">${n}<em>${ED.musTabText()}</em></button>`;
      if (t === 'video' && ED.vidTabText) return `<button type="button" data-tab="${t}" class="${ED.tab === t ? 'on' : ''}">${n}<em>${ED.vidTabText()}</em></button>`;
      if (t === 'image' && ED.imgTabText) return `<button type="button" data-tab="${t}" class="${ED.tab === t ? 'on' : ''}">${n}<em>${ED.imgTabText()}</em></button>`;
      return `<button type="button" data-tab="${t}" class="${ED.tab === t ? 'on' : ''}">${n}<em>${cnt}${rc ? `・更新 ${rc}` : ''}${nw ? `・新 ${nw}` : ''}${rv ? `・待決定 ${rv}` : ''}${cf ? `・<b class="tcf">待確認 ${cf}</b>` : ''}</em></button>`;
    }).join(''); // 系列關卡入口已移到「整關試播」（js/editor-live.js）
    ED.markTabs && ED.markTabs();
  }
  $('#tabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-tab]'); if (!b) return;
    ED.tab = b.dataset.tab; renderTabs(); renderList();
    if (ED.tab === 'series') { ED.seriesPane.open(); return; }
    const first = ED.recent.find((x) => x.tab === ED.tab) || firstOf(ED.tab);
    if (first) ED.open(first.uid); else { ED.close(); $('#bar').innerHTML = ''; $('#side').innerHTML = ''; $('#stage').innerHTML = '<p class="tip">這個分頁目前沒有內容。上傳檔案到 inbox 後，跟 Claude 說「上傳好了」就會出現在這裡。</p>'; }
  });
  // 題號 → 所屬的已出題歌曲
  ED.songOf = () => { const m = {}; ED.items.forEach((it) => (it.done || []).forEach((id) => { m[id] = it; })); return m; };
  const ROUTE = { 猜人物: 'who' }; // 和 js/core.js 的 Q.ROUTE 相同
  const classBy = () => { const v = (store.get(K.by, {}) || {})[ED.tab]; return v && (v === '題組' || v === '作答方式' || v === '領域' || (v === '圖片類型' && ED.tab === 'image') || (FIELDS[ED.tab] || []).some((f) => f[0] === v)) ? v : '題組'; };
  // 左欄上方：分類方式（題組／標籤類別）與標籤搜尋
  function renderLbar() {
    const by = classBy(), opts = ['題組', '領域', '作答方式'].concat(ED.tab === 'image' ? ['圖片類型'] : [], (FIELDS[ED.tab] || []).map((f) => f[0]));
    const bar = $('#lbar'), cfN = cfEntries(ED.tab).filter((e) => !e.chosen).length, had = bar.dataset.tab === ED.tab && bar.dataset.by === by && bar.dataset.cf === (ED.cfOnly ? '1' : '0') + cfN;
    if (had) return;
    bar.dataset.tab = ED.tab; bar.dataset.by = by; bar.dataset.cf = (ED.cfOnly ? '1' : '0') + cfN;
    bar.innerHTML = `${ED.tab === 'audio' && ED.audioList ? '<p class="tip" style="margin:0 0 6px">分成【出題】【未出題】：剪出至少一段，或勾了「整首是素材」就算出題。一首歌一行，依歌手、歌名排序。</p>' : `<div class="choice" data-choice="classby">${opts.map((o) => `<button type="button" class="${o === by ? 'on' : ''}" data-v="${esc(o)}">${esc(o === '題組' ? '題庫檔' : o)}</button>`).join('')}</div>`}
      ${ED.tab === 'audio' && ED.audioList ? rcBtnHTML('audio') : ''}
      <div class="cfbar"><button type="button" id="cf-only" class="${ED.cfOnly ? 'on' : ''}">${ED.cfOnly ? '✓ ' : ''}只看待確認（${cfN}）</button></div>
      ${ED.cfOnly || (ED.tab === 'audio' && ED.audioList) || by === '題組' || by === '作答方式' || by === '領域' || by === '圖片類型' ? '' : `<input id="tagq" placeholder="搜尋標籤，例如 #周" value="${esc(ED.tagQ || '')}">`}`;
    $('#cf-only', bar).onclick = () => { ED.cfOnly = !ED.cfOnly; renderList(); };
    if (!(ED.tab === 'audio' && ED.audioList)) ED.bindChoice(bar, 'classby', (v) => { const m = store.get(K.by, {}) || {}; m[ED.tab] = v; store.set(K.by, m); ED.tagQ = ''; ED._opening = true; renderList(); ED._opening = false; const cb = $('#list .item.on'); if (cb) cb.scrollIntoView({ block: 'center' }); });
    const qi = $('#tagq', bar); if (qi) qi.addEventListener('input', () => { ED.tagQ = qi.value; renderList(); });
  }
  $('#lbar').addEventListener('click', (e) => {
    const b = e.target.closest('[data-rcall]'); if (!b) return;
    if (ED.rcMarkAll(b.dataset.rcall)) { renderList(); renderTabs(); ED.toast && ED.toast('已把這個分頁全部標成待確認（只存這台電腦）'); }
  });
  function renderList() {
    if (ED.tab === 'series' && ED.seriesPane) { // 系列關卡分頁：左欄每組一列（js/editor-series.js）
      const bar = $('#lbar'); bar.dataset.tab = 'series'; bar.innerHTML = '<p class="tip" style="margin:0">每組 10 題，順序與組合鎖定；改問法、作答方式、難度只寫進這組的改寫（不動原題）。</p>';
      $('#list').innerHTML = ED.seriesPane.listHTML(); return;
    }
    if (ED.tab === 'video' && ED.vidList) { ED.vidList(); return; } // 影片分頁新版左欄（js/editor-video.js）
    if (ED.tab === 'audio' && ED.musList) { ED.musList(); return; } // 聲音分頁新版左欄（js/editor-music.js）
    if (ED.tab === 'image' && ED.imgList) { ED.imgList(); return; } // 圖片分頁新版左欄（?img=2，js/editor-image2.js 提供 ED.imgList）
    const list = ED.items.filter((x) => x.tab === ED.tab);
    // 已出題的歌：每首只列一筆，它的題目收在歌底下（選到這首歌或它的題目時才展開）
    const songOf = ED.songOf(), songs = list.filter((x) => x.done);
    const rc = ED.recent.filter((x) => x.tab === ED.tab), nw = list.filter((x) => x.src === 'inbox' && !x.done), groups = {};
    list.filter((x) => x.src === 'bank' && !songOf[x.id]).forEach((x) => (groups[x.key] = groups[x.key] || []).push(x));
    const row = (it, sub, extra) => {
      const st = ED.stateOf(it), on = st.status !== 'off';
      const sw = it.src === 'bank' ? `<span class="sw${on ? ' on' : ''}" data-sw role="switch" aria-checked="${on}" title="${on ? '使用中，點一下停用' : '已停用，點一下重新啟用'}"></span>` : '';
      return `<button type="button" class="item${sub ? ' sub' : ''}${ED.cur === it ? ' on' : ''}${ED.draft[it.uid] ? ' changed' : ''}${on ? '' : ' paused'}" data-uid="${esc(it.uid)}">${sw}<i></i>${it.done ? '<span class="nb done">已出題</span>' : it.src === 'inbox' ? '<span class="nb">新</span>' : `<small>${esc(it.id)}</small>`}${ED.undecided(it) ? `<span class="ab">AI ${ED.undecided(it)}</span>` : ''}${ED.hasRemind(it) ? '<span class="rm">📝</span>' : ''}${repOf(it) ? '<span class="rptag">需要修圖</span>' : ''}${cfMarked(it) ? `<span class="pdtag" title="${esc(pendOf(it) || '有待確認的問題')}">待確認</span>` : ''}${on ? '' : '<span class="offtag">停用</span>'}<span class="lb">${esc((ED.draft[it.uid] && typeof ED.draft[it.uid].answer === 'string' && ED.draft[it.uid].answer) || (ED.draft[it.uid] && orderText(ED.draft[it.uid].order)) || it.label)}</span>${extra || ''}${ED.matLine ? ED.matLine(it) : ''}</button>`;
    };
    // 同主題（同作品、同品牌）的題目收在一起
    const bySubject = (arr) => {
      const out = [], seen = {};
      arr.forEach((it) => { const k = ED.subjectOf(it); if (!k) { out.push(it); return; } if (!seen[k]) { seen[k] = { subject: k, list: [] }; out.push(seen[k]); } seen[k].list.push(it); });
      return out.map((x) => (x.list && x.list.length === 1 ? x.list[0] : x));
    };
    const openG = new Set(store.get(K.groups, []));
    const grp = (k, g) => {
      const gid = k + '|' + g.subject, open = openG.has(gid) || g.list.includes(ED.cur);
      return `<button type="button" class="item gh${open ? ' open' : ''}" data-g="${esc(gid)}"><b>${open ? '▾' : '▸'}</b><span>${esc(g.subject)}</span><small>${g.list.length} 題</small></button>` + (open ? g.list.map((it) => row(it, true)).join('') : '');
    };
    const order = Object.keys(groups).sort((a, b) => ((ED.themes[a] || {}).order || 99) - ((ED.themes[b] || {}).order || 99));
    renderLbar();
    const by = classBy();
    // 分區：標題可收合，旁邊顯示數量；目前打開的題目所在的分區自動展開
    const secs = store.get(K.sec, {});
    const sec = (id, name, n, body, cls, def, has, sub) => {
      const open = has && ED._opening ? (secs[id] = true) : id in secs ? secs[id] : def;
      return `<button type="button" class="sec-h ${cls || ''}" data-sec="${esc(id)}"><span class="ar">${open ? '▾' : '▸'}</span><span class="nm">${esc(name)}</span><span class="cnt">${n}${sub ? ' ' + esc(sub) : ''}</span></button>` + (open ? body() : '');
    };
    const curIn = (arr) => arr.includes(ED.cur);
    // ⚠ 待確認：不論分類方式都置頂；還沒選的在前，已選的排到最後
    const cfSec = () => {
      const es = cfEntries(ED.tab), n = es.length, done = es.filter((e) => e.chosen).length;
      if (!n) {
        if (!ED.cfOnly) return '';
        const other = TABS.filter(([t]) => t !== ED.tab).map(([t, nm]) => [nm, cfEntries(t).filter((e) => !e.chosen).length]).filter((x) => x[1]);
        return `<p class="empty" style="padding-top:12px">這個分頁沒有待確認的項目。${other.length ? `其他分頁：${other.map((x) => `${x[0]} ${x[1]} 項`).join('、')}` : ''}</p>`;
      }
      const tabName = (t) => (TABS.find((x) => x[0] === t) || [, ''])[1];
      const body = () => es.map((e) => {
        if (!e.c) return row(e.it, false, e.it.tab !== ED.tab ? `<small class="cftab">${esc(tabName(e.it.tab))}</small>` : '');
        const t = e.it, on = t ? ED.cur === t : ED.cfLone === e.c.id;
        return `<button type="button" class="item cf${on ? ' on' : ''}${e.chosen ? ' cfdone' : ''}" data-cf="${esc(e.c.id)}"><span class="pdtag">${e.chosen ? '✓' : '待確認'}</span><small>${esc(e.c.target || e.c.id)}${t && t.tab !== ED.tab ? `・${esc(tabName(t.tab))}` : ''}</small><span class="lb">${e.chosen ? `✓ 已選：${esc(e.chosen)}` : esc(e.c.ask || '')}</span></button>`;
      }).join('');
      return sec('confirm', '⚠ 待確認', n, body, 'cf', true, es.some((e) => (e.it && e.it === ED.cur) || (e.c && ED.cfLone === e.c.id)), done ? `・已選 ${done}` : '');
    };
    const repSec = () => {
      const rs = repEntries(ED.tab); if (!rs.length) return '';
      const body = () => rs.map((e) => `<button type="button" class="item cf rp${(e.it ? ED.cur === e.it : ED.cfLone === e.c.id) ? ' on' : ''}" data-cf="${esc(e.c.id)}"><span class="rptag">需要修圖</span><small>${esc(e.c.target || e.c.id)}</small><span class="lb">${esc((e.c.ask || '').replace(/^新照片：/, '').replace(/，?資料與範圍框正確嗎？$/, ''))}</span></button>`).join('');
      return sec('repair', '🛠 需要修圖', rs.length, body, 'rp', false, rs.some((e) => e.it && e.it === ED.cur), '張');
    };
    if (ED.cfOnly) { secs.confirm = true; $('#list').innerHTML = cfSec(); store.set(K.sec, secs); return; }
    // 聲音分頁（2026-12-18）：依名稱第 1 段「歌手或作品」分組收合，同一個音檔的多題合成一行（名稱規則見 js/editor-media.js 的 ED.audioInfo）
    if (ED.tab === 'audio' && ED.audioList) {
      const fm = {}, fo = [], so = ED.songOf(), alist = list.filter((x) => !(x.src === 'bank' && so[x.id])); // 屬於某首歌的題目不單獨列出
      alist.forEach((x) => { const k = x.file || x.uid; if (!fm[k]) { fm[k] = []; fo.push(k); } fm[k].push(x); });
      const rowsA = fo.map((k) => { const g = fm[k], inf = ED.audioInfo(g); return { g, inf, out: inf.segN >= 1 || g.some((x) => !!ED.stateOf(x).wholeMat) }; });
      const cmp = (x, y) => (x.inf.parts[0] || '').localeCompare(y.inf.parts[0] || '', 'zh-Hant') || (x.inf.parts[1] || '').localeCompare(y.inf.parts[1] || '', 'zh-Hant');
      const arow = ({ g, inf }) => {
        const p = g[0], on = g.includes(ED.cur) || (!!p.done && !!ED.cur && p.done.includes(ED.cur.id)), ch = g.some((x) => ED.draft[x.uid]);
        return `<button type="button" class="item aud${on ? ' on' : ''}${ch ? ' changed' : ''}" data-uid="${esc(p.uid)}"><i></i>${p.src === 'inbox' && !p.done ? '<span class="nb">新</span>' : ''}${ED.undecided(p) ? `<span class="ab">AI ${ED.undecided(p)}</span>` : ''}${cfMarked(p) ? '<span class="pdtag">待確認</span>' : ''}<span class="lb">${esc(inf.parts[0] ? inf.parts[0] + '／' + (inf.parts[1] || p.label) : inf.parts[1] || p.label)}</span><em class="segn" title="${p.done ? `這首歌共 ${p.done.length} 題` : g.length > 1 ? `同一個音檔共 ${g.length} 題使用` : ''}">${inf.segN} 段${p.done ? `・${p.done.length} 題` : g.length > 1 ? `・${g.length} 題` : ''}</em></button>`;
      };
      const outA = rowsA.filter((r) => r.out).sort(cmp), unA = rowsA.filter((r) => !r.out).sort(cmp);
      $('#list').innerHTML = cfSec() + repSec() + (rc.length ? sec(ED.tab + ':recent', '本次更新', rc.length, () => [...new Set(rc.map((x) => ED.audioPrimary(x)))].map((it) => row(it)).join(''), 'upd', true, false) : '') +
        `<p class="tip lsum">${fo.length} 首・出題 ${outA.length}・未出題 ${unA.length}</p>` +
        [['出題', outA], ['未出題', unA]].map(([n, arr]) => sec(ED.tab + ':aud2:' + n, n, arr.length, () => arr.map(arow).join('') || '<p class="empty">沒有</p>', '', true, arr.some((x) => x.g.includes(ED.cur) || (!!x.g[0].done && !!ED.cur && x.g[0].done.includes(ED.cur.id))), '首')).join('') +
        (alist.length ? '' : '<p class="empty">目前沒有內容</p>');
      store.set(K.sec, secs); return;
    }
    // 作答方式（名詞定義 2026-12-02）：只有兩種——選擇＝所有人一起答；問答＝搶答（填空也算問答）。圖卡依開啟的提問方式，歌曲依它的題目
    if (by === '作答方式' || by === '領域') {
      const pool = list.filter((x) => (x.src === 'bank' ? !songOf[x.id] : x.done)), grp = {};
      const qOf = (it) => (it.done ? it.done.map((id) => (ED.items.find((x) => x.id === id) || {}).raw || {}) : [it.raw || {}]);
      const keysOf = (it) => {
        if (by === '領域') return [...new Set(qOf(it).map((q) => q.domain || ''))];
        const t = (x) => (x === 'choice' ? 'choice' : x === 'open' || x === 'fill' ? 'open' : x || '');
        if (it.element && !it.done) { const st = ED.stateOf(it); return ED.openAsks(it, st).length ? ['open'] : []; }
        if (it.done) return [...new Set(qOf(it).map((q) => t(q.type)))];
        return [t(ED.stateOf(it).type || (it.raw || {}).type)];
      };
      pool.forEach((it) => keysOf(it).forEach((k) => (grp[k] = grp[k] || []).push(it)));
      const ORDER = by === '領域' ? DOMAINS.map((d) => [d, d]) : [['choice', '選擇（所有人一起答）'], ['open', '問答（搶答）'], ['order', '排順序']];
      const known = ORDER.map((x) => x[0]), others = Object.keys(grp).filter((k) => !known.includes(k));
      const otherName = (k) => (!k ? `⚠ 沒有${by}` : by === '作答方式' ? (k === 'truefalse' ? '是非（已停用）' : `其他（${k}）`) : `${k}（不在 9 類）`);
      $('#list').innerHTML = cfSec() + repSec() + `<p class="tip lsum">${by}：${pool.length} 項${by === '作答方式' ? '（填空算問答）' : ''}</p>` +
        ORDER.filter(([k]) => grp[k]).map(([k, nm]) => sec(ED.tab + ':' + by + ':' + k, nm, grp[k].length, () => grp[k].map((it) => row(it)).join(''), '', false, curIn(grp[k]))).join('') +
        others.map((k) => sec(ED.tab + ':' + by + ':' + k, otherName(k), grp[k].length, () => grp[k].map((it) => row(it)).join(''), 'new', false, curIn(grp[k]))).join('') +
        (pool.length ? '' : '<p class="empty">這個分頁沒有題目</p>');
      store.set(K.sec, secs); return;
    }
    if (by === '圖片類型') { // 圖片類型：4 類分區，每列列出開啟的提問方式（缺答案資料的標虛線）
      const pool = list.filter((x) => x.element || x.src === 'inbox');
      const other = list.length - pool.length;
      const asksTag = (it) => {
        if (it.src === 'inbox') return '';
        const st = ED.stateOf(it), as = ED.openAsks(it, st);
        return `<em class="asks">${as.map((a) => (ED.askHasData(it, st, a) ? `<u>${esc(a)}</u>` : `<u class="none" title="還沒有答案資料">${esc(a)}・缺資料</u>`)).join('') || '<u class="none">不出題</u>'}</em>`;
      };
      const part = (name, arr, cls) => {
        const id = ED.tab + ':img:' + name;
        return sec(id, name, arr.length, () => arr.map((it) => row(it, false, asksTag(it))).join('') || '<p class="empty">沒有圖片</p>', cls, true, curIn(arr), '張');
      };
      const none = pool.filter((it) => !IMG_TYPES.includes(ED.stateOf(it).imgType));
      $('#list').innerHTML = cfSec() + repSec() + `<p class="tip lsum">圖片類型：${pool.length} 張${other ? `（另有 ${other} 題舊格式圖片題不在這裡，請用「題庫檔」查看）` : ''}</p>` +
        IMG_TYPES.map((t) => part(t, pool.filter((it) => ED.stateOf(it).imgType === t), '')).join('') +
        (none.length ? part('⚠ 沒有圖片類型', none, 'new') : '');
      store.set(K.sec, secs); return;
    }
    if (by !== '題組') { // 標籤分類：依選的類別把題目分到每個標籤底下，最後列出沒有這類標籤的題目
      const fld = (FIELDS[ED.tab] || []).find((f) => f[0] === by), gs = fld ? fld[1] : [], last = fld === (FIELDS[ED.tab] || []).slice(-1)[0];
      const inCat = (t) => gs.some((g) => (ED.tags.groups[g] || []).includes(t)) || (last && !ED.tagGroupOf(t));
      const pool = list.filter((x) => x.src === 'bank' ? !songOf[x.id] : x.done), byTag = {}, none = [];
      const q = (ED.tagQ || '').replace(/^#/, '').trim();
      pool.forEach((it) => { const ts = (ED.stateOf(it).tags || []).filter(inCat); if (!ts.length) none.push(it); ts.forEach((t) => (byTag[t] = byTag[t] || []).push(it)); });
      const tags = Object.keys(byTag).filter((t) => !q || t.includes(q)).sort((a, b) => byTag[b].length - byTag[a].length || a.localeCompare(b, 'zh-Hant'));
      $('#list').innerHTML = cfSec() + repSec() + `<p class="tip lsum">${esc(by)}：${tags.length} 個標籤・${pool.length} 項${q ? `（搜尋「${esc(q)}」）` : ''}</p>` +
        tags.map((t) => sec(ED.tab + ':tag:' + t, t + (ED.tagGroupOf(t) ? '' : '（新）'), byTag[t].length, () => byTag[t].map((it) => row(it)).join(''), '', false, curIn(byTag[t]))).join('') +
        (q ? '' : sec(ED.tab + ':none:' + by, `⚠ 沒有「${by}」標籤`, none.length, () => none.map((it) => row(it)).join('') || '<p class="empty">全部都有標</p>', 'new', true, curIn(none))) +
        (tags.length || none.length ? '' : '<p class="empty">沒有符合的標籤</p>');
      store.set(K.sec, secs); return;
    }
    // 題組：被歸到別的題組的素材卡（例如看圖說故事的猜人物→猜人物題組）在題組名稱旁註明
    const routed = (k) => ED.items.filter((x) => x.element && x.key !== k && x.tab === ED.tab && Object.keys(ROUTE).some((p) => ROUTE[p] === k) && (x.raw.people || []).length).length;
    const themeName = (k) => ((ED.themes[k] || {}).name || k) + (THEME_NOTE[k] ? `｜${THEME_NOTE[k]}` : '') + (routed(k) ? `（＋其他題組 ${routed(k)} 張）` : '');
    $('#list').innerHTML = cfSec() + repSec() + (rc.length ? sec(ED.tab + ':recent', '本次更新', rc.length, () => rc.map((it) => row(it)).join(''), 'upd', true, false) : '') +
      (nw.length ? sec(ED.tab + ':new', '新上傳', nw.length, () => nw.map((it) => row(it)).join(''), 'new', true, curIn(nw)) : '') +
      (songs.length ? sec(ED.tab + ':songs', '歌曲（已出題）', songs.length, () => songs.map((it) => {
        const qs = it.done.map((id) => ED.items.find((x) => x.id === id)).filter(Boolean);
        const open = ED.cur === it || qs.includes(ED.cur);
        return row(it) + (open ? qs.map((q) => row(q, true)).join('') : '');
      }).join(''), '', false, curIn(songs) || songs.some((x) => (x.done || []).includes(ED.cur && ED.cur.id)), '首') : '') +
      order.map((k) => sec(ED.tab + ':' + k, themeName(k), groups[k].length, () => bySubject(groups[k]).map((x) => (x.list ? grp(k, x) : row(x))).join(''), '', false, curIn(groups[k]), '題')).join('') +
      (list.length ? '' : '<p class="empty">目前沒有內容</p>');
    store.set(K.sec, secs);
  }
  $('#list').addEventListener('click', (e) => {
    const wb = e.target.closest('[data-wv]');
    if (wb) { const m = store.get(K.wf, {}) || {}; m[wb.parentNode.dataset.wf] = wb.dataset.wv === '1'; store.set(K.wf, m); renderList(); return; }
    const h = e.target.closest('.sec-h');
    if (h) { const secs = store.get(K.sec, {}), open = h.querySelector('.ar').textContent === '▾'; secs[h.dataset.sec] = !open; store.set(K.sec, secs); renderList(); return; }
    const b = e.target.closest('.item'); if (!b) return;
    if (b.dataset.round) { ED.seriesPane.open(b.dataset.round); return; }
    if (b.dataset.cf) { // 待確認：打開對應的題目（必要時換分頁），中欄上方顯示問題卡
      const c = ED.confirms.find((x) => x.id === b.dataset.cf), t = c && cfTarget(c);
      if (t) ED.open(t.uid); else if (c) ED.openCf(c);
      return;
    }
    if (b.dataset.g) { // 展開／收合同主題，並在中間顯示這個主題的所有圖片
      const set = new Set(store.get(K.groups, [])), g = b.dataset.g;
      if (set.has(g)) set.delete(g); else { set.add(g); ED.showGroup(g); }
      store.set(K.groups, [...set]); renderList(); return;
    }
    const it = ED.items.find((x) => x.uid === b.dataset.uid);
    if (e.target.closest('[data-sw]') && it) { ED.toggleStatus(it); return; }
    ED.open(b.dataset.uid);
  });
  /* ---------- 關卡（rounds.json）：系列關卡（series: true）與「出現在關卡」 ---------- */
  // 給系列關卡分頁（js/editor-series.js）用的共用函式
  ED.ansText = (a) => ansText(a); ED.textOf = (b) => textOf(b); ED.blockOf = (b) => blockOf(b);
  ED.renderList = () => renderList(); ED.renderTabs = () => renderTabs(); ED.saveDraft = (q) => saveDraft(q);
  // 這一項的「送審查」已經送出（貼給 Claude）了嗎：送出後就不再顯示本機的「已送審」膠囊，留在未審查的素材照常列出（老大 12-21）
  ED.wasSent = (uid) => !!((store.get(K.sent, {}) || {})[uid] || {}).submit;
  ED.RD = RD; ED.OPN = OPN;
  ED.IMG_MID_FIELD = 'imageMid'; // 題目用素材當插圖時記在 question.<欄位>（改欄位名只改這裡）
  ED.rounds = []; ED.freeRounds = []; ED.groups = [];
  ED.series = () => ED.rounds.filter((r) => r.series);
  // 關卡裡的題號 → 編輯頁的項目（圖卡展開的題號如 pic-040-person1 對到圖卡 pic-040）
  ED.itemOfQid = (id) => ED.items.find((x) => x.src === 'bank' && x.id === id) || ED.items.find((x) => x.element && id.startsWith(x.id + '-')) || null;
  const ansText = (a) => (typeof a === 'boolean' ? (a ? '對' : '錯') : a && typeof a === 'object' ? a.text || '' : a == null ? '' : String(a));
  // 題庫目前的答案（不含草稿）；圖卡展開的題目沒有單一答案欄，回傳 null
  ED.bankAnswer = (id) => { const it = ED.itemOfQid(id); return it && it.id === id && it.raw && 'answer' in it.raw ? ansText(it.raw.answer) : null; };
  ED.qLabel = (id, it) => (it.id === id ? it.label : `${it.label}・${id.slice(it.id.length + 1)}`);
  // 原題答案和寫 override 時記下的 base.answer 不同 → ⚠ 原題已更新
  ED.overrideStale = (id, ov) => { const b = ov && ov.base && 'answer' in ov.base ? ansText(ov.base.answer) : null, now = ED.bankAnswer(id); return b != null && now != null && b.trim() !== now.trim(); };
  // 這個項目出現在哪些關卡：[{r, n（第幾題）, id}]
  ED.roundsOf = (it) => {
    const out = [], all = ED.rounds.concat(ED.freeRounds || []); // 含獨立關卡 freeRounds（2026-12-28 修：原本只算 rounds）
    all.forEach((r) => r.ids.forEach((id, i) => { if (id === it.id || (it.element && id.startsWith(it.id + '-'))) out.push({ r, n: i + 1, id }); }));
    // 題目用這張素材當插圖（question.<IMG_MID_FIELD>）也算出現在該關卡，標「插圖」
    const mid = it.element && it.raw && it.raw.mid;
    if (mid) all.forEach((r) => r.ids.forEach((id, i) => { const q = ED.items.find((x) => x.src === 'bank' && !x.element && x.id === id); if (q && q.raw && q.raw.question && q.raw.question[ED.IMG_MID_FIELD] === mid) out.push({ r, n: i + 1, id, ill: true }); }));
    return out;
  };
  // 中欄上方的「出現在關卡」資訊列（改答案草稿時即時更新）
  function roundInfoHTML(it) {
    if (!it || it.src !== 'bank') return '';
    const hits = ED.roundsOf(it), ser = hits.filter((h) => h.r.series);
    const chip = (h) => `<span class="rchip${h.r.series ? ' ser' : ''}" title="${esc(h.r.key)}${h.id !== it.id ? '・' + esc(h.id) : ''}">${h.r.series ? '🔒 ' : ''}${esc(h.r.name || h.r.key)}・第 ${h.n} 題${h.ill ? `<small>（插圖・${esc(h.id)}）</small>` : h.id !== it.id ? `<small>（${esc(h.id.slice(it.id.length + 1))}）</small>` : ''}</span>`;
    let h = `<div class="rline"><b>出現在關卡</b>${hits.length ? hits.map(chip).join('') : '<span class="rnone">目前不在任何關卡</span>'}</div>`;
    if (!ser.length) return h;
    const st = ED.cur === it && ED.state ? ED.state : ED.stateOf(it);
    const draftAns = 'answer' in it.orig && ansText(st.answer) !== ansText(it.orig.answer);
    h += draftAns
      ? `<div class="rwarn hot">⚠ 你改了答案（${esc(ansText(it.orig.answer))} → ${esc(ansText(st.answer))}）：這題在系列關卡中使用，送出後請告訴命題員檢查系列的問法與錯誤選項</div>`
      : `<div class="rwarn">🔒 這題在系列關卡中使用，改答案會影響系列（欄位照常可改，題目也可能單獨出題）</div>`;
    ser.forEach((x) => {
      const ov = (ED.seriesPane ? ED.seriesPane.ovOf(x.r) : x.r.override || {})[x.id]; if (!ov) return;
      const stale = ED.overrideStale(x.id, ov), wr = Array.isArray(ov.wrong) ? ov.wrong : [];
      h += `<div class="ovcard${stale ? ' stale' : ''}"><b>🔒 系列 ${esc(x.r.key)} 第 ${x.n} 題的問法（唯讀）</b>
        <p>${esc(ov.question || '（沿用原題題目）')}</p>${ov.type || ov.level ? `<p class="ovw">${ov.type ? `系列作答方式：${ov.type === 'choice' ? '選擇' : '問答'}` : ''}${ov.type && ov.level ? '・' : ''}${ov.level ? `系列難度：${['', '簡單', '中等', '困難'][ov.level] || ov.level}` : ''}</p>` : ''}${wr.length ? `<p class="ovw">錯誤選項：${wr.map(esc).join('、')}</p>` : ''}${ov.note ? `<p class="ovn">說明：${esc(ov.note)}</p>` : ''}
        ${stale ? `<p class="ovst">⚠ 原題答案已改（寫系列問法時：${esc(ansText(ov.base.answer))}；現在：${esc(ED.bankAnswer(x.id))}），請檢查系列問法（告訴命題員）</p>` : ''}</div>`;
    });
    return h;
  }
  const refreshRoundInfo = () => { const b = $('#rinfo'); if (b && ED.cur) b.innerHTML = roundInfoHTML(ED.cur); };
  /* ---------- 待確認：總監的問題（confirm.json）＋老大自己標記的題目（pending） ---------- */
  const cfTarget = (c) => { const t = c.target || c.id; return ED.items.find((x) => x.id === t || x.uid === t || (x.src === 'inbox' && x.file === t)); };
  const cfChosen = (c) => (ED.draft[CF + c.id] || {}).confirm || '';
  const pendOf = (it) => { const d = it === ED.cur && ED.state ? ED.state : ED.draft[it.uid]; return d && 'pending' in d ? d.pending || '' : it.orig.pending || ''; };
  // 打開整首歌時，也顯示指到這首歌任何一題的問題卡
  const cfOf = (it) => ED.confirms.filter((c) => { const t = cfTarget(c); return t === it || (!!t && !!it.done && it.done.includes(t.id)); });
  // 問題卡指到的歌（題目所屬的歌，或歌本身）：原曲＋每段片段，讓老大能聽完整首再回答
  const cfSong = (c) => { const t = cfTarget(c); return !t ? null : t.done ? t : ED.songOf()[t.id] || null; };
  const cfSongHTML = (c) => {
    const song = cfSong(c); if (!song) return '';
    const clips = [];
    song.done.forEach((id) => {
      const q = ED.items.find((x) => x.id === id), a = q && q.raw && q.raw.question && q.raw.question.audio;
      if (!a || clips.some((x) => x.src === a)) return;
      const m = /前奏|副歌|中間/.exec(q.raw.note || '');
      clips.push({ src: a, name: m ? (m[0] === '中間' ? '中間片段' : m[0]) : `片段 ${clips.length + 1}` });
    });
    const btn = (src, name) => `<button type="button" class="small" data-cfplay="${esc(src)}">▶ ${esc(name)}</button>`;
    const here = ED.cur === song;
    return `<div class="cfsong"><b>聽這首歌</b>${btn(song.file, '原曲（整首）')}${clips.map((x) => btn(x.src, x.name)).join('')}${here ? '' : `<button type="button" class="small" data-cfsong="${esc(song.uid)}">打開這首歌 →</button>`}
      <audio controls preload="none" hidden></audio></div>`;
  };
  /* ---------- 全面重審清單（老大審查用，只存這台電腦、不匯出、不算尚未送出） ---------- */
  // 單位：圖片分頁＝每張素材卡；聲音分頁＝左欄每一行（整首歌或單一音檔，存該行代表項目的 uid）
  const rcData = () => { const d = store.get(K.rc, null); return d && typeof d === 'object' && Array.isArray(d.ids) ? d : { ids: [], done: {} }; };
  const rcSave = (d) => store.set(K.rc, d);
  ED.rcUnits = (tab) => {
    if (tab === 'image') return ED.items.filter((x) => x.tab === 'image' && x.src !== 'inbox' && x.element);
    if (tab !== 'audio') return [];
    const so = ED.songOf(), seen = {}, out = [];
    ED.items.filter((x) => x.tab === 'audio' && !(x.src === 'bank' && so[x.id])).forEach((x) => { const k = x.file || x.uid; if (!seen[k]) { seen[k] = 1; out.push(ED.audioPrimary ? ED.audioPrimary(x) : x); } });
    return out;
  };
  ED.rcHas = (it) => { if (!it) return false; const u = it.tab === 'audio' && ED.audioPrimary ? ED.audioPrimary(it) : it; return rcData().ids.indexOf(u.uid) >= 0; };
  ED.rcMarkAll = (tab) => {
    const d = rcData(), us = ED.rcUnits(tab); if (!us.length) return false;
    if (d.done[tab] && !confirm('這個分頁已經「全部標記待確認」過了。\n再按一次會把已經取消的項目又全部標回來，確定嗎？')) return false;
    us.forEach((u) => { if (d.ids.indexOf(u.uid) < 0) d.ids.push(u.uid); });
    d.done[tab] = new Date().toISOString().slice(0, 10); rcSave(d); return true;
  };
  ED.rcClear = (it) => { const u = it.tab === 'audio' && ED.audioPrimary ? ED.audioPrimary(it) : it, d = rcData(); d.ids = d.ids.filter((x) => x !== u.uid); rcSave(d); };
  ED.rcCount = (tab) => ED.rcUnits(tab).filter(ED.rcHas).length;
  const rcBtnHTML = (tab) => `<div class="rcbar"><button type="button" class="small" data-rcall="${tab}" title="審查用：把這個分頁左欄全部項目標成待確認">全部標記待確認</button><small>審查用，只存這台電腦、不會送出</small></div>`;
  ED.rcBtnHTML = rcBtnHTML;
  const cfMarked = (it) => !!pendOf(it) || ED.rcHas(it) || cfOf(it).some((c) => !c.repair && !cfChosen(c));
  // 左欄「⚠ 待確認」的項目：還沒選的問題 → 標記的題目 → 已選的問題
  // tab：只列這個分頁的（題目所在分頁；還沒匯入的項目依附的素材判斷，沒有素材算文字）；不給＝全部
  const cfTab = (c, it) => { if (it) return it.tab; const m = c.media || {}; return m.audio ? 'audio' : m.video ? 'video' : m.image ? 'image' : 'text'; };
  // 🛠 需要修圖（confirm.json 有 repair 欄位）：等修圖狂，不用老大選，不算待確認
  const repEntries = (tab) => ED.confirms.filter((c) => c.repair).map((c) => { const it = cfTarget(c); return { c, it, tab: cfTab(c, it) }; }).filter((e) => !tab || e.tab === tab);
  const repOf = (it) => ED.confirms.some((c) => c.repair && cfTarget(c) === it);
  function cfEntries(tab) {
    const qs = ED.confirms.filter((c) => !c.repair).map((c) => { const it = cfTarget(c); return { c, it, chosen: cfChosen(c), tab: cfTab(c, it) }; });
    const marks = ED.items.filter((it) => pendOf(it)).map((it) => ({ it, chosen: '', tab: it.tab }));
    const hid = (e) => e.it && e.it.tab === 'image' && e.it.src === 'bank' && !e.it.element; // 舊格式題不列在圖片分頁（和左欄同條件），待確認數也不算
    const have = new Set(qs.filter((e) => !e.chosen && e.it).map((e) => e.it).concat(marks.map((e) => e.it)));
    const rcs = (!tab || tab === 'audio' ? ED.rcUnits('audio') : []).filter((it) => ED.rcHas(it) && !have.has(it)).map((it) => ({ it, chosen: '', tab: it.tab, rc: true }));
    const all = qs.filter((e) => !e.chosen).concat(marks, rcs, qs.filter((e) => e.chosen)).filter((e) => !hid(e));
    return tab ? all.filter((e) => e.tab === tab) : all;
  }
  // 中欄上方的問題卡：問題、補充、媒體、選項大按鈕（點一下選定，再點一次取消）
  const cfCardHTML = (c) => {
    if (c.repair) return `<div class="cfcard rp"><div class="cfq"><b>🛠 需要修圖</b><span>${esc(c.repair)}</span></div><p class="cfnote">這張圖交給修圖狂處理中，不用選。修好重新入庫後會變回待確認卡，再請您確認一次。</p></div>`;
    const ch = cfChosen(c), m = c.media || {};
    const media = m.audio ? `<audio controls preload="metadata" src="${esc(m.audio)}"></audio>` : m.video ? `<video controls preload="metadata" src="${esc(m.video)}"></video>` : m.image ? `<img src="${esc(m.image)}" alt="">` : '';
    return `<div class="cfcard${ch ? ' done' : ''}" data-cfid="${esc(c.id)}"><div class="cfq"><b>⚠ 待確認</b><span>${esc(c.ask || '')}</span></div>
      ${c.note ? `<p class="cfnote">${esc(c.note)}</p>` : ''}${media ? `<div class="cfmedia">${media}</div>` : ''}${cfSongHTML(c)}
      <div class="cfopts">${c.options.map((o) => `<button type="button" class="${o === ch ? 'on' : ''}" data-cfv="${esc(o)}">${o === ch ? '✓ ' : ''}${esc(o)}</button>`).join('')}</div>
      <p class="tip">${ch ? `已選「${esc(ch)}」，按右上角「儲存」送給總監；要改直接點別的選項。` : '點一個選項選定，可以改選。'}</p></div>`;
  };
  // 還沒匯入題庫的項目（例如系列專題）：中欄只顯示問題卡與素材，照樣可以選
  ED.openCf = (c) => {
    ED.close(); ED.cfLone = c.id;
    $('#bar').innerHTML = `<h2>⚠ 待確認：${esc(c.target || c.id)}</h2>`;
    $('#ctl').innerHTML = `<div class="cfcards">${cfCardHTML(c)}</div>`;
    $('#stage').className = 'stage';
    $('#stage').innerHTML = '<p class="tip">這一項還沒匯入題庫，所以沒有題目可以編輯。聽完或看完上面的素材，點一個選項，再按右上角「儲存」送出。</p>';
    $('#side').innerHTML = '<p class="tip">這一項還不是題庫的題目，右欄沒有欄位可以改。</p>';
    bindCfCards($('#ctl')); renderList();
    const cb = $('#list .item.cf.on'); if (cb) cb.scrollIntoView({ block: 'nearest' });
  };
  function bindCfCards(root) {
    root.querySelectorAll('.cfsong').forEach((box) => {
      if (box.dataset.bound) return; box.dataset.bound = '1';
      const au = box.querySelector('audio');
      box.querySelectorAll('[data-cfplay]').forEach((b) => (b.onclick = () => {
        root.querySelectorAll('.cfcard audio, .cfcard video').forEach((m) => { if (m !== au) m.pause(); });
        box.querySelectorAll('[data-cfplay]').forEach((x) => x.classList.toggle('primary', x === b));
        if (au.getAttribute('src') !== b.dataset.cfplay) au.src = b.dataset.cfplay;
        au.hidden = false; au.play().catch(() => ED.toast('這個音檔播放不了，可能還沒上傳到網站'));
      }));
      const op = box.querySelector('[data-cfsong]'); if (op) op.onclick = () => ED.open(op.dataset.cfsong);
    });
    root.querySelectorAll('.cfcard').forEach((card) => card.querySelectorAll('[data-cfv]').forEach((b) => (b.onclick = () => {
      const c = ED.confirms.find((x) => x.id === card.dataset.cfid); if (!c) return;
      const k = CF + c.id, v = b.dataset.cfv;
      if (cfChosen(c) === v) delete ED.draft[k]; else ED.draft[k] = { confirm: v };
      saveDraft(); renderList(); renderTabs();
      const tmp = document.createElement('div'); tmp.innerHTML = cfCardHTML(c); const nu = tmp.firstElementChild;
      ['.cfmedia', '.cfsong'].forEach((s) => { const au = card.querySelector(s); if (au && nu.querySelector(s)) nu.querySelector(s).replaceWith(au); }); // 播放中的聲音不中斷
      card.replaceWith(nu); bindCfCards(nu.parentNode);
    })));
  }
  // 右欄最上方：⚠ 標記待確認（輸入一句原因）／已標記＝紅色橫幅＋修改原因、取消標記
  ED.pendHTML = (it, st) => {
    const why = st.pending || '', rc = ED.rcHas(it) ? '<div class="pdrc"><div><b>⚠ 待確認</b><span>全面重審（只存這台電腦）</span></div><div class="pdbtn"><button type="button" class="small" data-rcoff>取消標記</button></div></div>' : '';
    return (why
      ? `<div class="pdbar on"><div><b>⚠ 待確認</b><span>${esc(why)}</span></div><div class="pdbtn"><button type="button" class="small" data-pd="edit">修改原因</button><button type="button" class="small" data-pd="off">取消標記</button></div>
        <div class="pdin" hidden><input data-pdin value="${esc(why)}" placeholder="原因"><button type="button" class="small primary" data-pd="ok">確定</button></div></div>`
      : `<div class="pdbar"><button type="button" data-pd="mark">⚠ 標記待確認</button><div class="pdin" hidden><input data-pdin placeholder="一句原因，例如：答案好像有爭議"><button type="button" class="small primary" data-pd="ok">確定</button><button type="button" class="small" data-pd="cancel">取消</button></div></div>`) + rc;
  };
  const bindPend = (root) => {
    const ro = root && root.querySelector('[data-rcoff]');
    if (ro) ro.onclick = () => { if (!ED.cur) return; ED.rcClear(ED.cur); const w = ro.closest('.pdrc'); if (w) w.remove(); renderList(); renderTabs(); };
    const bar = root && root.querySelector('.pdbar'); if (!bar) return;
    const inBox = bar.querySelector('.pdin'), inp = bar.querySelector('[data-pdin]');
    const set = (v) => { const it = ED.cur; if (!it) return; ED.state.pending = v; commit(it, ED.state); ED.open(it.uid); };
    bar.querySelectorAll('[data-pd]').forEach((b) => (b.onclick = () => {
      const a = b.dataset.pd;
      if (a === 'mark' || a === 'edit') { inBox.hidden = false; inp.focus(); inp.select(); }
      else if (a === 'cancel') inBox.hidden = true;
      else if (a === 'off') set(null);
      else if (a === 'ok') set(inp.value.trim() || '待確認');
    }));
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); set(inp.value.trim() || '待確認'); } else if (e.key === 'Escape') inBox.hidden = true; });
  };
  // 同主題：素材卡用作品名，品牌題用品牌標籤；文字題不分
  ED.subjectOf = (it) => {
    if (it.src !== 'bank' || it.tab === 'text') return '';
    if (it.element && it.raw.work) return it.raw.work.replace(/疾風傳$/, '');
    const brand = (it.raw.tags || []).find((t) => (ED.tags.groups['品牌'] || []).includes(t));
    return brand ? brand.slice(1) : '';
  };
  ED.showGroup = (gid) => {
    const [k, subject] = gid.split('|'), list = ED.items.filter((x) => x.key === k && x.src === 'bank' && ED.subjectOf(x) === subject);
    ED.close(); $('#bar').innerHTML = `<h2>${esc(subject)}：${list.length} 題</h2>`; $('#side').innerHTML = '<p class="tip">點一張圖打開那一題。</p>';
    $('#stage').className = 'stage';
    $('#stage').innerHTML = `<div class="ggrid">${list.map((it) => { const st = ED.stateOf(it); return `<button type="button" class="gcard${st.status === 'off' ? ' paused' : ''}" data-open="${esc(it.uid)}">${it.file && it.tab === 'image' ? `<img src="${esc(it.file)}" alt="">` : ''}<b>${esc(it.id)}　${esc(it.label)}</b><small>${st.status === 'off' ? '⛔ 已停用' : '使用中'}</small></button>`; }).join('')}</div>`;
    $('#stage').querySelectorAll('[data-open]').forEach((b) => (b.onclick = () => ED.open(b.dataset.open)));
  };

  /* ---------- 開啟、修改、草稿 ---------- */
  ED.close = () => { document.body.classList.remove('ser-mode'); ED.serKey = null; ED.cfLone = null; if (ED.cur && ED.panes[ED.cur.tab] && ED.panes[ED.cur.tab].leave) ED.panes[ED.cur.tab].leave(); ED.cur = null; ED.state = null; $('#ctl').innerHTML = ''; $('#main').classList.remove('pin', 'is-off'); $('#side').classList.remove('is-off'); };
  ED.open = (uid) => {
    let it = ED.items.find((x) => x.uid === uid); if (!it) return;
    // 聲音分頁（2026-12-18）：同一個音檔的多題合成一筆，打開哪一題都落在這個音檔的第一題；ED._raw＝true（聲音分頁「同音檔其他題」按鈕）才打開指定的那一題
    if (it.tab === 'audio' && !ED._raw && ED.audioPrimary) { it = ED.audioPrimary(it); uid = it.uid; }
    ED.close();
    if (it.tab !== ED.tab) { ED.tab = it.tab; renderTabs(); } // 從「⚠ 待確認」打開別的分頁的題目
    ED.cur = it;
    ED.state = Object.assign(clone(it.orig), clone(ED.draft[uid] || {}));
    ED._opening = true; renderList(); ED._opening = false;
    const cb = $('#list .item.on'); if (cb) cb.scrollIntoView({ block: 'nearest' });
    const title = it.done ? `已出題：${it.file.replace(/^inbox\//, '')}（${it.done.length} 題）` : it.src === 'inbox' ? `新上傳：${it.file.replace(/^inbox\//, '')}` : `${it.id}　${it.label}`;
    const pv = ED.view === 'preview';
    const off = it.src === 'bank' && ED.state.status === 'off';
    $('#bar').innerHTML = `<h2>${esc(title)}</h2>` + (off && it.tab !== 'image' ? `<div class="offbar"><b>⛔ ${it.element ? '這張圖' : '這題'}已停用（不會出題）</b><button type="button" class="big-on" data-status="on">重新啟用</button></div>` : '');
    $('#main').classList.toggle('is-off', off); $('#side').classList.toggle('is-off', off);
    ED.bindStatus($('#bar'));
    // 中欄上方：功能按鈕分區；下方是預覽
    const cfs = cfOf(it);
    const ri = roundInfoHTML(it);
    $('#ctl').innerHTML = (cfs.length ? `<div class="cfcards">${cfs.map(cfCardHTML).join('')}</div>` : '') + (ri ? `<div id="rinfo" class="rinfo">${ri}</div>` : '') + `<div class="cg"><b>檢視</b><button type="button" id="viewbtn" class="${pv ? 'primary' : ''}">${pv ? '✎ 回到編輯' : '▶ 實際畫面'}</button></div>
      <div class="cg"><b>工具</b><span id="tools" style="display:contents"></span></div>
      <div class="cg"><b>修改</b><button type="button" id="revert" title="清掉這一項還沒送出的修改，回到題庫目前的版本">還原</button></div>
      <div id="ctl-note"></div>`;
    $('#main').classList.toggle('pin', it.tab === 'image' && !pv);
    bindCfCards($('#ctl'));
    $('#revert').onclick = () => { delete ED.draft[uid]; saveDraft(); ED.open(uid); };
    $('#viewbtn').onclick = () => { ED.view = pv ? 'edit' : 'preview'; ED.open(uid); };
    setTimeout(ED.checkNow, 0);
    $('#stage').className = 'stage';
    (ED.panes[it.tab] || ED.panes.text).open(it, ED.state);
    if (pv) { const t = $('#tools'); if (t) t.innerHTML = ''; ED.renderPreview(); }
  };
  const norm = (it, st) => {
    const o = {};
    EDIT_KEYS.forEach((k) => {
      if (!(k in st)) return;
      const v = st[k];
      if (v == null || v === '' || (Array.isArray(v) && !v.length && !(k in it.orig)) || (k === 'wholeMat' && !v)) return; // wholeMat：沒勾＝不寫（原本有勾又取消才輸出 null）
      if (k === 'segments' && it.vid) { o[k] = ED.vidCleanSegs(v); return; } // 影片片段：欄位順序固定、空的不寫（js/editor-video.js）
      if (k === 'segments' && it.music) { o[k] = ED.musCleanSegs(v); return; } // 音樂片段：欄位順序固定、空的不寫、一般片段不寫 mode（js/editor-music.js）
      if (k === 'people' && Array.isArray(v)) { o[k] = v.map((p) => { const r = Object.assign({}, p, { name: String(p.name || '').trim() }); ['pos', 'note'].forEach((f) => { if (r[f] != null) r[f] = String(r[f]).trim(); if (!r[f]) delete r[f]; }); return r; }).filter((p) => p.name); return; }
      if (k === 'quote' && v && typeof v === 'object') { const r = {}; Object.keys(v).forEach((f) => { const x = typeof v[f] === 'string' ? v[f].trim() : v[f]; if (x != null && x !== '') r[f] = x; }); if (r.text) o[k] = r; return; }
      if (k === 'effects' && Array.isArray(v)) { o[k] = v.slice(); return; }
      if (k === 'shows') { o[k] = JSON.parse(JSON.stringify(v)); return; }
      // 自訂提問：name 必填，其他欄位去頭尾空白、空的不寫
      if (k === 'asksCustom') {
        const a = (Array.isArray(v) ? v : []).map((c) => { const r = {}; Object.keys(c || {}).forEach((f) => { const x = typeof c[f] === 'string' ? c[f].trim() : c[f]; if (x != null && x !== '') r[f] = x; }); return r; }).filter((c) => c.name);
        if (a.length) o[k] = a; return;
      }
      if (k === 'levels') { const r = {}; Object.keys(v).sort().forEach((a) => { if (v[a]) r[a] = v[a]; }); if (Object.keys(r).length) o[k] = r; return; }
      // 特效範圍：{特效: {對象: [左, 上, 寬, 高]}}，空的特效不寫，全空＝不輸出（原本有就變成 null＝刪除）
      if (k === 'fxBoxes') {
        const r = {};
        Object.keys(v).sort().filter((f) => Object.values(SHOWS).includes(f)).forEach((f) => { const t = {}; Object.keys(v[f] || {}).sort().forEach((n) => { const b = v[f][n]; if (Array.isArray(b) && b.length === 4) t[n] = b.map((x) => Math.round(+x)); }); if (Object.keys(t).length) r[f] = t; });
        if (Object.keys(r).length) o[k] = r; return;
      }
      if (k === 'tips') { const t = {}; Object.keys(v).forEach((a) => { if (v[a]) t[a] = v[a]; }); if (Object.keys(t).length) o[k] = t; return; }
      if (k === 'newTags') { const n = {}; Object.keys(v).sort().forEach((f) => { const t = v[f].filter((x) => (st.tags || []).includes(x)); if (t.length) n[f] = t; }); if (Object.keys(n).length) o[k] = n; return; }
      if (k === 'review') { const r = {}; Object.keys(v).forEach((p) => { if (v[p] && v[p].ok != null) r[p] = v[p]; }); if (Object.keys(r).length) o[k] = r; return; }
      if (k === 'wrong') { const w = v.map((x) => String(x).trim()).filter(Boolean); if (w.length || (it.orig.wrong || []).length) o[k] = w; return; }
      o[k] = v;
    });
    return o;
  };
  const DRAFT_T = 'chill-editor-draft-time';
  // 聲音題的暫存：片段的時間、玩法、段落、難度、歌詞、暫停點都和題庫一樣時，視為沒有修改
  function sameAsBank(it, d) {
    if (it.music || it.src !== 'bank' || it.tab !== 'audio' || !d || !Array.isArray(d.segments) || d.segments.length !== 1) return false;
    if (Object.keys(d).some((k) => !['segments', 'review'].includes(k))) return false;
    const q = it.raw, b = blockOf(q.question), a = blockOf(q.answer), g = d.segments[0];
    const src = b.audio ? b : a, br = (t) => String(t || '').replace(/\[/g, '［').replace(/\]/g, '］');
    const part = q.part || ((q.note || '').match(/前奏|副歌|中間/) || [''])[0];
    const same = (x, y) => Math.abs((+x || 0) - (+y || 0)) < 0.05;
    return same(g.start, src.start) && same(g.end, src.end) && (!g.play || g.play === q.play || (g.play === '空耳（答案播放）' && q.play === '空耳猜歌'))
      && (g.lyrics == null || br(g.lyrics) === br(q.lyrics)) && (g.pause == null || same(g.pause, q.pause))
      && (g.part == null || g.part === part) && (g.level == null || g.level === q.level) && !g.nature;
  }
  function diffOf(it, st) {
    const a = norm(it, st), b = norm(it, it.orig), d = {};
    Object.keys(a).forEach((k) => { if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) d[k] = a[k]; });
    const NULLABLE = ['tips', 'shows', 'asksCustom', 'levels', 'fxBoxes', 'answerTextBox', 'effects', 'focusBox', 'workEffect', 'personEffect', 'orderLabel'];
    Object.keys(b).forEach((k) => { if (!(k in a) && k !== 'newTags') d[k] = Array.isArray(b[k]) && !NULLABLE.includes(k) ? [] : null; });
    if (d.quote && b.quote && b.quote.blanks && !d.quote.blanks) d.quote = Object.assign({}, d.quote, { blanks: null }); // 清空指定空格＝刪除
    return d;
  }
  // 有改動時呼叫：比較原始值，更新草稿、清單與暫存提示
  ED.stateOf = (it) => (it === ED.cur && ED.state ? ED.state : Object.assign(clone(it.orig), clone(ED.draft[it.uid] || {})));
  // 已核准的素材只要有任何改動，就自動退回未審查（老大 12-21）並自動標成已送審（老大 12-24：改成自動送審查）；回傳 true＝這次有退回，要刷新右欄動作列
  ED.autoBack = (it, st) => {
    if (it.vid) return ED.vidAutoBack ? ED.vidAutoBack(it, st) : false;
    if (!(it.mat || it.music) || st.state !== '已核准') return false;
    const d = diffOf(it, st); delete d.state; delete d.submit;
    if (!Object.keys(d).length) return false;
    st.state = '未審查'; st.submit = true; return true;
  };
  const commit = (it, st) => {
    const back = ED.autoBack(it, st);
    const d = diffOf(it, st);
    if (Object.keys(d).length) ED.draft[it.uid] = d; else delete ED.draft[it.uid];
    const dt = store.get(DRAFT_T, {}); dt[it.uid] = Date.now(); store.set(DRAFT_T, dt);
    saveDraft(); renderList(); renderTabs(); refreshRoundInfo();
    if (back && it === ED.cur) { const pn = ED.panes[it.tab]; if (pn && pn.refreshAct) pn.refreshAct(); }
  };
  // 改另一項的內容（例如在題目裡改整首歌的歌名、歌手）
  ED.patchItem = (item, fn) => { const st = item === ED.cur ? ED.state : ED.stateOf(item); fn(st); commit(item, st); };
  // 右欄最上方：啟用狀態（停用＝醒目橫幅＋「重新啟用」；使用中＝「停用這題」）
  ED.statusHTML = (it, st) => {
    if (!it) return '';
    if (it.src !== 'bank') return ED.pendHTML(it, st);
    // 圖片分頁沒有使用中／停用按鈕：啟用狀態跟著「核准這張素材」兩個勾選走（js/editor-image2.js，老大 12-18 決定）
    return ED.pendHTML(it, st) + (ED.matBlock ? ED.matBlock(it) : '') + (it.tab === 'image' ? '' : ED.statusBar(it, st));
  };
  // 啟用／停用列（所有分頁共用；圖片分頁右欄最上方也用這個，2026-12-18 老大決定啟用停用由老大決定）
  ED.statusBar = (it, st) => {
    const what = it.element ? '這張圖' : '這題';
    return st.status === 'off'
      ? `<div class="offbar side-off"><b>⛔ ${what}已停用（不會出題）</b><button type="button" class="big-on" data-status="on">重新啟用</button></div>`
      : `<div class="onbar"><span>✅ ${what}使用中${it.element ? '（展開的題目都會出）' : '（會出題）'}</span><button type="button" class="big-off" data-status="off">停用${what}</button></div>`;
  };
  // 停用已綁定關卡內的素材：不擋，只跳提示（老大 12-15 決定）
  ED.lockHint = (it, st) => {
    if (it.src !== 'bank' || st.status !== 'off' || !ED.mr) return;
    const mid = it.element && it.raw && it.raw.mid;
    let lk = mid ? ED.mr.matLock(mid) : null;
    if (!lk) { let ids = [it.id]; if (it.element) { try { ids = window.ED_Q.expandElement(Object.assign({}, it.raw, { shows: st.shows || it.raw.shows })).map((q) => q.id); } catch (e) { ids = []; } } lk = ids.map((id) => ED.mr.lockedKeys().find((k) => !ED.mr.workIds(k) && (ED.mr.lockIds(k) || []).includes(id))).find(Boolean) || null; }
    if (lk) ED.toast(`注意：這${it.element ? '張素材' : '題'}在已綁定的關卡 ${lk} 內，停用後該關卡會少一題，請確認是否要解鎖該關卡`);
  };
  ED.bindStatus = (root) => {
    (root || document).querySelectorAll('[data-status]').forEach((b) => (b.onclick = () => {
      const it = ED.cur; if (!it) return;
      ED.state.status = b.dataset.status; commit(it, ED.state); ED.lockHint(it, ED.state); ED.open(it.uid);
    }));
    if (root && root !== document) bindPend(root);
  };
  // 老大動過核准勾選時，依勾選結果改 status（和題庫原值相同就不輸出）
  ED.setStatus = (it, v) => { const st = it === ED.cur ? ED.state : ED.stateOf(it); if ((st.status || 'on') === v) return; st.status = v; commit(it, st); };
  ED.toggleStatus = (it) => {
    if (it.tab === 'image') return; // 圖片分頁的啟用狀態由核准勾選決定
    const st = ED.stateOf(it); st.status = st.status === 'off' ? 'on' : 'off'; commit(it, st); ED.lockHint(it, st);
    if (it === ED.cur) ED.open(it.uid);
  };
  /* ---------- 格式檢查：輸入不對時跳出提醒膠囊 ---------- */
  const BAD_TAG = /[\s，、。,.!?！？：:；;（）()《》〈〉「」『』【】\[\]]/;
  ED.problems = (it, st) => {
    const out = [];
    (st.tags || []).forEach((t) => { if (!/^#/.test(t) || BAD_TAG.test(t.slice(1).replace(/^F\.I\.R\./, ''))) out.push(`標籤「${t}」有空白、括號或標點，請拿掉（例如 #玩命關頭3東京甩尾）`); });
    if (it.music) return ED.musProblems ? ED.musProblems(it, st).concat(out) : out;
    if (Array.isArray(st.order) && it.raw && it.raw.type === 'order') {
      const od = [0, 1, 2, 3].map((i) => String(st.order[i] || '').trim());
      if (od.some((x) => !x)) out.push('排順序的「正確順序」4 格都要填');
      else if (new Set(od).size !== 4) out.push('排順序的「正確順序」4 格不能重複');
    }
    if (it.tab !== 'audio') return out;
    const ans = (st.answer || '').trim();
    if (it.src === 'inbox' && ans && !/〈.+〉/.test(ans)) out.push('答案格式請寫成「歌手〈歌名〉」，作品寫在後面「（《作品》）」');
    if (it.src === 'inbox' && !ans && (st.segments || []).length) out.push('還沒填答案（歌手〈歌名〉）');
    const duet = /、|&|＆|／| x | X |feat/.test(ans.split('〈')[0] || '');
    ED.segOverlaps(st.segments).forEach((m) => out.push(`${m}，片段不可重疊（改好才會匯出這筆）`));
    (st.segments || []).forEach((g, i) => {
      const ps = Array.isArray(g.plays) ? g.plays : g.play ? [g.play] : [], n = `第 ${i + 1} 段`;
      if (it.src === 'inbox' && !g.part) out.push(`${n}還沒選段落（前奏／副歌／中間）`);
      if (ps.includes('歌詞填空')) {
        if (!/\[[^\]]+\]|［[^］]+］/.test(g.lyrics || '')) out.push(`${n}勾了歌詞填空，歌詞要用 [ ] 框出空格`);
        if (g.pause == null) out.push(`${n}勾了歌詞填空，還沒設暫停點`);
        else if (g.pause <= g.start || (g.end != null && g.pause >= g.end)) out.push(`${n}的暫停點要在片段的開始和結束之間`);
      }
      if (ps.includes('空耳（答案播放）') && !(g.mondegreen || '').trim()) out.push(`${n}勾了空耳，還沒填「題目：空耳歌詞」`);
      if (duet && ps.includes('猜歌手')) out.push(`${n}：合唱（多位歌手）不出猜歌手題，請取消勾選`);
    });
    return out;
  };
  ED.checkNow = () => {
    let box = $('#vpills'); if (!box) { box = document.createElement('div'); box.id = 'vpills'; document.body.appendChild(box); }
    const it = ED.cur, list = it && ED.state ? ED.problems(it, ED.state) : [];
    box.innerHTML = list.slice(0, 5).map((m) => `<div class="vpill">⚠ ${esc(m)}</div>`).join('') + (list.length > 5 ? `<div class="vpill">還有 ${list.length - 5} 項…</div>` : '');
  };
  ED.changed = () => {
    const it = ED.cur; if (!it) return;
    commit(it, ED.state);
    ED.checkNow();
    if (ED.view === 'preview') { clearTimeout(ED._pvT); ED._pvT = setTimeout(() => ED.renderPreview(), 600); }
  };
  function saveDraft(quiet) {
    const ok = store.set(K.draft, ED.draft);
    if (!quiet && ok) store.set(K.saved, Date.now());
    if (!ok) ED.saveFailed = true;
    updateStatus();
  }
  const pending = () => { const sent = store.get(K.sent, {}); return Object.keys(ED.draft).filter((k) => JSON.stringify(sent[k]) !== JSON.stringify(ED.draft[k])); };
  ED.pendingKeys = pending;
  // 聲音題的片段不可重疊（同一首歌的片段時間有交集；剛好接在一起不算）：回傳說明文字清單，沒有重疊＝空陣列
  ED.segOverlaps = (segs) => {
    const out = [], list = Array.isArray(segs) ? segs : [], fm = (t) => ED.fmt(t), end = (g) => (g.end == null ? Infinity : +g.end);
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j];
      if ((+a.start || 0) < end(b) && (+b.start || 0) < end(a)) out.push(`第 ${i + 1} 段（${fm(a.start)}–${a.end == null ? '結尾' : fm(a.end)}）和第 ${j + 1} 段（${fm(b.start)}–${b.end == null ? '結尾' : fm(b.end)}）時間重疊`);
    }
    return out;
  };
  // 擋住匯出的修改：聲音題片段重疊（說明原因，改到不重疊才會匯出）；回傳 {uid: {it, why: [原因…]}}
  const blockedMap = () => {
    const m = {};
    pending().forEach((k) => {
      const it = ED.items.find((x) => x.uid === k), d = ED.draft[k];
      if (!it || !d || it.music || it.tab !== 'audio' || !Array.isArray(d.segments)) return;
      const why = ED.segOverlaps(d.segments); if (why.length) m[k] = { it, why };
    });
    return m;
  };
  ED.blocked = blockedMap;
  const exportable = () => { const b = blockedMap(); return pending().filter((k) => !(k in b)); };
  ED.exportableKeys = exportable;
  function updateStatus() {
    const n = Object.keys(ED.draft).length, ex = ED.extraPending ? ED.extraPending() : 0, p = exportable().length + ex, nb = Object.keys(blockedMap()).length, at = store.get(K.saved, 0);
    const r = remState(), rsent = store.get(K.remSent, {}) || {}, rn = ['add', 'done'].reduce((c, f) => c + r[f].filter((x) => !(rsent[f] && x in rsent[f])).length, 0);
    $('#copy').textContent = `儲存（${p + rn} 項）`; // 只算還沒送出的（T-09）
    $('#rem-open').textContent = `📝 提醒（${(ED.reminders || []).length - r.done.length + r.add.length}）`;
    const t = at ? new Date(at).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', hour12: false }) : '';
    $('#saved').innerHTML = ED.saveFailed ? '<b class="warn">這個瀏覽器無法暫存，關閉前請先送出</b>'
      : n || ex ? `已自動暫存${t ? ' ' + t : ''}・${p ? `<b class="warn">尚未送出 ${p} 項</b>，貼給 Claude 才會生效` : '已複製給 Claude，貼上後才會生效'}${nb ? `・<b class="warn" style="color:#C93049">⚠ ${nb} 筆片段重疊，改好才會匯出</b>` : ''}` : '沒有未送出的修改';
  }
  window.addEventListener('beforeunload', (e) => { if (pending().length || (ED.extraPending && ED.extraPending())) { e.preventDefault(); e.returnValue = ''; } });

  /* ---------- 共用：按鈕選項 ---------- */
  // options: [值, 顯示文字] 或文字；add：顯示「＋ 新增」，提示文字
  ED.choiceHTML = (id, options, value, add) => `<div class="choice" data-choice="${esc(id)}">${options.map((o) => {
    const [v, l] = Array.isArray(o) ? o : [o, o];
    return `<button type="button" class="${String(v) === String(value) ? 'on' : ''}" data-v="${esc(v)}">${esc(l)}</button>`;
  }).join('')}${add ? `<button type="button" class="addopt" data-addopt>＋ 新增</button><input class="addin" hidden placeholder="${esc(add)}，按 Enter">` : ''}</div>`;
  ED.bindChoice = (root, id, fn) => {
    const c = $(`[data-choice="${id}"]`, root); if (!c) return;
    c.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      e.stopPropagation();
      if (b.hasAttribute('data-addopt')) { const i = c.querySelector('.addin'); i.hidden = false; i.focus(); return; }
      fn(b.dataset.v, false);
    });
    const i = c.querySelector('.addin');
    if (i) i.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); const v = i.value.trim(); if (v) fn(v, true); }
      else if (e.key === 'Escape') i.hidden = true;
    });
  };

  /* ---------- 共用：答案、難度、標籤 ---------- */
  ED.tagGroupOf = (tag) => { for (const g in ED.tags.groups) if (ED.tags.groups[g].includes(tag)) return g; return ''; };
  ED.allTags = () => new Set(Object.values(ED.tags.groups).flat());
  ED.basicsHTML = (it, st) => {
    if (it.src === 'inbox') {
      const ph = { image: '例如：神隱少女／荻野千尋', audio: '例如：周杰倫〈稻香〉', video: '例如：少林足球' }[it.tab] || '';
      const info = it.info || {};
      const meta = [info.width ? `${info.width}×${info.height}` : '', info.duration ? ED.fmt(info.duration) : '', info.size ? `${(info.size / 1048576).toFixed(1)} MB` : ''].filter(Boolean).join('・');
      const [sTitle, sSinger] = ED.splitSong(st.answer);
      const ansHTML = it.tab === 'audio'
        ? `<h3>歌曲資料（答案）</h3><div class="ef"><div class="two"><label class="col"><span>歌名</span><input id="f-title" value="${esc(sTitle)}" placeholder="例如：稻香"></label><label class="col"><span>歌手（合唱用「、」分隔）</span><input id="f-singer" value="${esc(sSinger)}" placeholder="例如：周杰倫"></label></div></div>`
        : `<h3>這是什麼（答案）</h3><input id="f-ans" placeholder="${esc(ph)}" value="${esc(st.answer)}">`;
      return `${ansHTML}
        <label class="col"><span class="tip">補充說明（選填）</span><textarea id="f-note" rows="2">${esc(st.note)}</textarea></label>
        ${meta ? `<p class="tip">檔案：${esc(meta)}</p>` : ''}
        ${it.done ? `<div class="fld"><b>熱門程度</b>${ED.choiceHTML('pop', [['熱門', '熱門'], ['普通', '普通'], ['冷門', '冷門']], st.pop || '熱門')}</div><p class="tip">難度會依熱門程度、段落和填空字數自動調整（冷門較難）。</p>` : ''}`;
    }
    // 自訂提示：按「💡 提示」時先顯示這句（素材卡依提問方式各寫一句）
    const tipHTML = it.element
      ? `<div class="fld col"><b>自訂提示（選填）</b>${Object.keys(ASKS).filter((a) => ASKS[a].has(it.raw)).map((a) => `<label class="col"><span class="tip">${esc(a)}</span><input data-tipask="${esc(a)}" value="${esc((st.tips || {})[a] || '')}" placeholder="例如：日本動畫，主角是咒術師"></label>`).join('')}</div>`
      : `<label class="col"><span class="tip">自訂提示（選填，按「💡 提示」時先顯示）</span><input id="f-tip" value="${esc(st.tip || '')}" placeholder="例如：2000 年的偶像劇主題曲"></label>`;
    return `<div class="fld"><b>難度</b>${ED.choiceHTML('level', LEVELS, st.level)}</div>${tipHTML}`;
  };
  ED.bindBasics = (root, st) => {
    const on = (id, ev, fn) => { const n = $(id, root); if (n) n.addEventListener(ev, fn); };
    on('#f-ans', 'input', (e) => { st.answer = e.target.value.trim(); ED.changed(); });
    const song = () => { st.answer = ED.joinSong(($('#f-title', root) || {}).value.trim(), ($('#f-singer', root) || {}).value.trim()); ED.changed(); };
    on('#f-title', 'input', song); on('#f-singer', 'input', song);
    on('#f-note', 'input', (e) => { st.note = e.target.value.trim(); ED.changed(); });
    on('#f-tip', 'input', (e) => { st.tip = e.target.value.trim(); ED.changed(); });
    root.querySelectorAll('[data-tipask]').forEach((n) => n.addEventListener('input', () => { st.tips = Object.assign({}, st.tips || {}, { [n.dataset.tipask]: n.value.trim() }); ED.changed(); }));
    const pick = (id, key, conv) => ED.bindChoice(root, id, (v) => { st[key] = conv(v); ED.changed(); $(`[data-choice="${id}"]`, root).querySelectorAll('button[data-v]').forEach((b) => b.classList.toggle('on', b.dataset.v === v)); });
    pick('level', 'level', Number); pick('pop', 'pop', String);
    ED.bindStatus(root);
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
      }).join('') + (tab === 'audio' ? '<p class="tip">空耳、倒放這類玩法，請在片段的「玩法」選擇。</p>' : '');
    };
    const addNew = (field, input) => {
      let v = input.value.trim().replace(/\s+/g, ''); if (!v) return;
      if (!v.startsWith('#')) v = '#' + v;
      v = alias(v);
      if (!st.tags.includes(v)) st.tags.push(v);
      if (!ED.allTags().has(v)) st.newTags[field] = (st.newTags[field] || []).filter((x) => x !== v).concat(v);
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
  // 側欄最下方：AI 建議
  ED.hasRemind = (it) => (ED.reminders || []).some((r) => r.id && (r.id === it.id || r.id === it.file)) || !!(ED.draft[it.uid] && ED.draft[it.uid].remind);
  ED.aiHTML = () => {
    const it = ED.cur, old = it ? (ED.reminders || []).filter((r) => r.id && (r.id === it.id || r.id === it.file)) : [];
    return `<hr><h3>📝 這題的提醒</h3>${old.map((r) => `<p class="tip remold">・${esc(r.text)}（${esc(r.date || '')}）</p>`).join('')}
      <textarea id="f-remind" rows="2" placeholder="例如：之後要補台詞前後文">${esc((ED.state && ED.state.remind) || '')}</textarea>
      <hr><button type="button" id="ai-open">✦ 產生 AI 建議提示</button><p class="tip">勾選想要的建議，產生一段文字貼給 Claude。</p>`;
  };
  ED.bindAI = (root) => {
    const b = $('#ai-open', root); if (b) b.onclick = openAI;
    const r = $('#f-remind', root); if (r) r.addEventListener('input', () => { ED.state.remind = r.value.trim(); ED.changed(); });
  };
  ED.fmt = (t) => { t = Math.max(0, +t || 0); const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s < 10 ? '0' : ''}${s.toFixed(1)}`; };

  /* ---------- AI 補齊審核：橘色＝Claude 填寫，紅色＝待查證 ---------- */
  const RV_LABEL = (p) => p === 'answer' ? '答案（歌名／歌手）' : p === 'segments' ? '建議片段（請試聽確認）' : p === 'note' ? '補充說明' : p === 'workNote' ? '作品原文／別名' : p === 'quote.before' ? '台詞前一句' : p === 'quote.after' ? '台詞後一句'
    : p === 'quote.original' ? '台詞原文' : p === 'quote.text' ? '台詞（畫面字幕）' : p === 'pop' ? '熱門程度（熱門／普通／冷門，影響難度）' : p.startsWith('people.') ? `人物說明：${p.slice(7, -5)}` : p;
  ED.reviewPaths = (it) => (it.suggest || []).flatMap((x) => (x.path === 'tags' ? x.add.map((t) => 'tags:' + t) : [x.path]));
  ED.undecided = (it) => {
    if (!it.suggest) return 0;
    const r = (ED.cur === it && ED.state ? ED.state.review : (ED.draft[it.uid] || {}).review) || {};
    return ED.reviewPaths(it).filter((p) => !r[p] || r[p].ok == null).length;
  };
  ED.review = (root, it, st, onTags) => {
    if (!root) return;
    const autoHTML = it.auto && it.auto.length ? `<div class="rv-auto"><b>AI 已採用</b>（有錯直接修改，沒改就是採用）：${it.auto.map((x) => esc(x.path === 'tags' ? '標籤' : RV_LABEL(x.path))).join('、')}</div>` : '';
    if (!it.suggest || !it.suggest.length) { root.innerHTML = autoHTML; return; }
    st.review = st.review || {};
    const raw = it.raw || {};
    const ctx = (p) => p.startsWith('quote.') && raw.quote ? `<p class="tip">台詞：「${esc(raw.quote.text)}」</p>` : '';
    const setTag = (t, ok) => {
      st.tags = (st.tags || []).filter((x) => x !== t); st.newTags = st.newTags || {};
      for (const f in st.newTags) st.newTags[f] = st.newTags[f].filter((x) => x !== t);
      if (ok) { st.tags.push(t); if (!ED.allTags().has(t)) { const f = /年代$/.test(t) ? '年代' : '類型'; st.newTags[f] = (st.newTags[f] || []).concat(t); } }
    };
    const decide = (p, ok) => {
      const sg = it.suggest.find((x) => x.path === p) || {};
      st.review[p] = Object.assign({ v: sg.v }, st.review[p], { ok });
      if (p.startsWith('tags:')) setTag(p.slice(5), ok);
      // 新上傳的檔案：採用就直接填進答案、片段
      if (p === 'answer' && ok) st.answer = st.review[p].v;
      if (p === 'pop') st.pop = ok ? st.review[p].v : '熱門';
      if (p === 'segments') st.segments = ok ? clone(sg.v) : (st.segments || []).filter((x) => !(sg.v || []).some((y) => y.start === x.start && y.part === x.part));
    };
    const draw = () => {
      const n = ED.undecided(it);
      root.innerHTML = autoHTML + `<div class="rvbox"><div class="rv-top"><h3>AI 補齊（待審核 ${n} 項）</h3><button type="button" class="small" id="rv-all">全部採用</button></div>
        <p class="tip"><span class="badge ai">AI</span> 是 Claude 填的，<span class="badge ck">待查證</span> 是 Claude 沒把握的。可以直接修改文字，再按「採用」或「不採用」。</p>` +
        it.suggest.map((x) => {
          const cls = x.s === 'check' ? 's-check' : 's-ai', badge = x.s === 'check' ? '<span class="badge ck">待查證</span>' : '<span class="badge ai">AI</span>';
          if (x.path === 'tags') {
            return `<div class="rv ${cls}"><div class="rv-h"><b>標籤</b>${badge}</div><div class="chips">${x.add.map((t) => {
              const r = st.review['tags:' + t] || {}; return `<button type="button" class="chip rvtag ${r.ok === true ? 'yes' : r.ok === false ? 'no' : ''}" data-tag="${esc(t)}">${r.ok === true ? '✓ ' : r.ok === false ? '✗ ' : ''}${esc(t)}</button>`;
            }).join('')}</div><p class="tip">點一下採用，再點一下不採用</p></div>`;
          }
          const r = st.review[x.path] || {}, v = r.v != null ? r.v : x.v;
          const body = Array.isArray(v) ? `<p class="tip">${v.map((g) => `${esc(g.part || '')} ${ED.fmt(g.start)}～${ED.fmt(g.end)}`).join('　')}<br>採用後會出現在下方片段，可以試聽、拖曳修改</p>` : `<textarea rows="2" data-rv>${esc(v)}</textarea>`;
          return `<div class="rv ${cls} ${r.ok === true ? 'yes' : r.ok === false ? 'no' : ''}" data-p="${esc(x.path)}"><div class="rv-h"><b>${esc(RV_LABEL(x.path))}</b>${badge}</div>${ctx(x.path)}
            ${body}
            <div class="choice"><button type="button" class="${r.ok === true ? 'on' : ''}" data-ok="1">採用</button><button type="button" class="${r.ok === false ? 'on' : ''}" data-ok="0">不採用</button></div></div>`;
        }).join('') + '</div><hr>';
      root.querySelectorAll('.rv[data-p]').forEach((row) => {
        const p = row.dataset.p;
        const ta = row.querySelector('[data-rv]');
        if (ta) ta.addEventListener('input', (e) => { st.review[p] = Object.assign({}, st.review[p], { v: e.target.value.trim(), ok: true }); if (p === 'answer') st.answer = st.review[p].v; ED.changed(); row.className = row.className.replace(/ (yes|no)\b/g, '') + ' yes'; });
        row.querySelectorAll('[data-ok]').forEach((b) => (b.onclick = () => { decide(p, b.dataset.ok === '1'); ED.changed(); if (p === 'answer' || p === 'segments') ED.open(it.uid); else draw(); }));
      });
      root.querySelectorAll('[data-tag]').forEach((b) => (b.onclick = () => { const p = 'tags:' + b.dataset.tag, cur = (st.review[p] || {}).ok; decide(p, cur !== true); ED.changed(); draw(); if (onTags) onTags(); }));
      $('#rv-all', root).onclick = () => { ED.reviewPaths(it).forEach((p) => { if (!st.review[p] || st.review[p].ok == null) decide(p, true); }); ED.changed(); if (it.src === 'inbox') ED.open(it.uid); else { draw(); if (onTags) onTags(); } };
    };
    draw();
  };
  // 素材卡的資料（作品、人物、台詞、招式），只顯示
  /* ---------- 答案資料：素材卡（作品、人物、台詞、品牌…）直接編輯 ---------- */
  ED.splitBrand = (v) => { const m = /^(.+?)\s+([A-Za-z0-9].*)$/.exec(v || ''); return m ? [m[1], m[2]] : [v || '', '']; };
  const POS = ['左邊', '中間', '右邊'];
  ED.elementFormHTML = (it, st) => {
    if (!it.element) return '';
    const o = it.orig, q = it.raw, isBrand = 'brand' in o, open = ED.openAsks(it, st);
    // 有資料的欄位照舊顯示；答案資料沒有、但開啟了對應提問方式的，也顯示讓老大填
    const want = (k, a) => k in o || (st[k] != null && st[k] !== '') || open.includes(a);
    const chg = (k) => (JSON.stringify(norm(it, { [k]: st[k] })[k]) !== JSON.stringify(norm(it, { [k]: o[k] })[k]) ? ' chg' : '');
    const inp = (k, label, ph, area) => `<label class="col"><span>${label}</span>${area
      ? `<textarea data-ef="${k}" rows="2" class="${chg(k)}" placeholder="${esc(ph || '')}">${esc(st[k] || '')}</textarea>`
      : `<input data-ef="${k}" class="${chg(k)}" value="${esc(st[k] || '')}" placeholder="${esc(ph || '')}">`}</label>`;
    const L = [];
    if (isBrand || want('brand', '猜品牌')) {
      const [zh, en] = ED.splitBrand(st.brand), c = chg('brand');
      L.push(`<div class="two"><label class="col"><span>品牌（中文）</span><input data-ef="brandZh" class="${c}" value="${esc(zh)}" placeholder="例如：馬自達"></label><label class="col"><span>品牌（英文）</span><input data-ef="brandEn" class="${c}" value="${esc(en)}" placeholder="例如：Mazda"></label></div>`);
      L.push(inp('brandNote', '品牌說明（公布答案時顯示）', '例如：日本汽車品牌', true));
      L.push(inp('brandAsk', '題目問法', '這是哪個品牌的標誌？'));
    }
    {
      if (want('work', '猜作品')) { L.push(inp('work', '作品名稱', '例如：神隱少女')); L.push(inp('workNote', '作品說明（公布答案時顯示）', '例如：宮崎駿導演，2001 年上映', true)); }
      const ps = st.people || [];
      if (!isBrand || want('people', '猜人物')) L.push(`<div class="col"><span class="tip">人物（${ps.length} 位）</span>${ps.map((p, i) => `<div class="pcard${JSON.stringify(p) !== JSON.stringify((o.people || [])[i]) ? ' chg' : ''}">
        <div class="ph2"><input data-pn="${i}" value="${esc(p.name || '')}" placeholder="人物名稱"><button type="button" class="small" data-pdel="${i}">刪除</button></div>
        ${ED.choiceHTML('ppos' + i, [['', '不寫位置']].concat(POS.map((x) => [x, x])), p.pos || '')}
        <textarea data-pnote="${i}" rows="2" placeholder="人物說明，例如：誤闖神靈世界的 10 歲女孩">${esc(p.note || '')}</textarea></div>`).join('')}
        <button type="button" id="p-add">＋ 新增人物</button>
        <p class="hint">畫面有兩個以上人物時，寫位置才知道問的是誰。改名字時，圖上的人物範圍會跟著改名。</p></div>`);
      if ((!isBrand && 'work' in o) || want('quote', '猜台詞')) {
        const qt = st.quote || {}, c = chg('quote');
        L.push(`<label class="col"><span>台詞（猜台詞的答案）</span><textarea data-qt="text" rows="2" class="${c}" placeholder="照畫面字幕寫">${esc(qt.text || '')}</textarea></label>
          <div class="two"><label class="col"><span>前一句</span><textarea data-qt="before" rows="2" class="${c}">${esc(qt.before || '')}</textarea></label><label class="col"><span>後一句</span><textarea data-qt="after" rows="2" class="${c}">${esc(qt.after || '')}</textarea></label></div>
          <label class="col"><span>指定空格 <button type="button" class="small" id="qt-fill">從台詞帶入</button></span><textarea data-qt="blanks" rows="2" class="${c}" placeholder="用［ ］框出要挖空的字，留空＝照舊整句／隨機">${esc(qt.blanks || '')}</textarea></label>
          <p class="hint" id="qt-bl"></p>`);
      }
      if (want('move', '猜招式')) L.push(inp('move', '招式名稱', ''));
      if (want('item', '猜物品')) L.push(inp('item', '物品名稱', ''));
      if (want('place', '猜地點')) L.push(inp('place', '地點名稱', ''));
    }
    // 自訂提問（asksCustom）：題目文字、答案、補充說明、難度（levels[名稱]，預設 2）
    (st.asksCustom || []).forEach((c, i) => {
      const lv = (st.levels || {})[c.name] || 2, o0 = (o.asksCustom || []).find((x) => x.name === c.name);
      L.push(`<div class="pcard cq${JSON.stringify(c) !== JSON.stringify(o0) ? ' chg' : ''}"><div class="ph2"><b>自訂提問：${esc(c.name)}</b></div><p class="hint">不需要時，在上方「提問方式」把它關掉就好（不能刪除，題號才不會跑掉）。</p>
        <label class="col"><span>題目文字</span><input data-cn="${esc(c.name)}" data-cf="ask" value="${esc(c.ask || '')}" placeholder="這是什麼？"></label>
        <label class="col"><span>答案</span><input data-cn="${esc(c.name)}" data-cf="answer" value="${esc(c.answer || '')}" placeholder="必填，沒填不會出題"></label>
        <label class="col"><span>補充說明（公布答案時顯示）</span><textarea data-cn="${esc(c.name)}" data-cf="note" rows="2">${esc(c.note || '')}</textarea></label>
        <div class="fld"><b>難度</b>${ED.choiceHTML('clv' + i, LEVELS, lv)}</div></div>`);
    });
    return `<h3>答案資料</h3><div class="ef" id="ef">${L.join('')}<p class="hint">改過的欄位會標成黃色框，按「儲存」時一起送出。</p></div><hr>`;
  };
  // onRename：人物改名後要重畫圖上的範圍（圖片分頁傳入）
  ED.bindElement = (root, it, st, redraw) => {
    const ef = $('#ef', root); if (!ef) return;
    const mark = (n, on) => n.classList.toggle('chg', on);
    ef.querySelectorAll('[data-ef]').forEach((n) => n.addEventListener('input', () => {
      const k = n.dataset.ef;
      if (k === 'brandZh' || k === 'brandEn') { st.brand = [$('[data-ef="brandZh"]', ef).value.trim(), $('[data-ef="brandEn"]', ef).value.trim()].filter(Boolean).join(' '); }
      else st[k] = n.value;
      ED.changed(); mark(n, true);
    }));
    // 指定空格：半形 [ ] 自動換成全形［ ］；下方提示空格數，框外文字和台詞不同時提醒
    const blInfo = () => {
      const h = $('#qt-bl', ef), q = st.quote || {}, v = q.blanks || ''; if (!h) return;
      const n = (v.match(/［[^］]+］/g) || []).length, plain = v.replace(/［|］/g, '');
      h.textContent = !v.trim() ? '沒有指定空格：照舊（整句作答或隨機挖空）。' : !n ? '⚠ 還沒有框字，用［ ］框出要挖空的字。'
        : `共 ${n} 個空格。` + (q.text && plain.trim() !== String(q.text).trim() ? '⚠ 去掉［ ］後和上面的台詞不一樣，畫面會照這裡的文字顯示。' : '');
    };
    ef.querySelectorAll('[data-qt]').forEach((n) => n.addEventListener('input', () => {
      if (n.dataset.qt === 'blanks' && /[\[\]]/.test(n.value)) { const p = n.selectionStart; n.value = n.value.replace(/\[/g, '［').replace(/\]/g, '］'); n.setSelectionRange(p, p); }
      st.quote = Object.assign({}, st.quote || {}, { [n.dataset.qt]: n.value }); ED.changed(); mark(n, true); blInfo();
    }));
    const qf = $('#qt-fill', ef);
    if (qf) qf.onclick = (e) => {
      e.preventDefault();
      const ta = $('[data-qt="blanks"]', ef), t = (st.quote || {}).text || ''; if (!ta || !t) return ED.toast('上面還沒有台詞');
      if (ta.value.trim() && !confirm('要用上面的台詞取代現在的指定空格嗎？')) return;
      ta.value = t; ta.dispatchEvent(new Event('input')); ta.focus();
    };
    blInfo();
    const ps = () => (st.people = st.people || []);
    ef.querySelectorAll('[data-pn]').forEach((n) => {
      n.addEventListener('input', () => { ps()[+n.dataset.pn].name = n.value; ED.changed(); });
      n.addEventListener('focus', () => { n.dataset.old = n.value.trim(); });
      n.addEventListener('change', () => {
        // 改名：圖上同名的人物範圍一起改
        const old = n.dataset.old || '', nu = n.value.trim();
        (st.regions || []).forEach((r) => { if (r.kind === '人物' && old && r.name === old) r.name = nu; });
        it.people = ps().map((p) => p.name).filter(Boolean);
        ED.changed(); if (redraw) redraw();
      });
    });
    ef.querySelectorAll('[data-pnote]').forEach((n) => n.addEventListener('input', () => { ps()[+n.dataset.pnote].note = n.value; ED.changed(); }));
    ps().forEach((p, i) => ED.bindChoice(ef, 'ppos' + i, (v) => { p.pos = v; ED.changed(); if (redraw) redraw(); }));
    ef.querySelectorAll('[data-pdel]').forEach((n) => (n.onclick = () => { ps().splice(+n.dataset.pdel, 1); it.people = ps().map((p) => p.name); ED.changed(); if (redraw) redraw(); }));
    (st.asksCustom || []).forEach((c, i) => ED.bindChoice(ef, 'clv' + i, (v) => {
      const lv = Object.assign({}, st.levels || {}); if (+v === 2) delete lv[c.name]; else lv[c.name] = +v;
      st.levels = Object.keys(lv).length ? lv : null; ED.changed(); if (redraw) redraw();
    }));
    ef.querySelectorAll('[data-cn]').forEach((n) => n.addEventListener('input', () => {
      const c = (st.asksCustom || []).find((x) => x.name === n.dataset.cn); if (!c) return;
      c[n.dataset.cf] = n.value; ED.changed(); n.closest('.pcard').classList.add('chg');
    }));
    ef.querySelectorAll('[data-cdel]').forEach((n) => (n.onclick = () => {
      const c = (st.asksCustom || [])[+n.dataset.cdel]; if (!c || !confirm(`要刪除自訂提問「${c.name}」嗎？`)) return;
      ED.delCustomAsk(st, c.name); ED.changed(); if (redraw) redraw();
    }));
    const add = $('#p-add', ef); if (add) add.onclick = () => { ps().push({ name: '', pos: '', note: '' }); ED.changed(); if (redraw) redraw(); const ins = root.querySelectorAll('[data-pn]'); if (ins.length) ins[ins.length - 1].focus(); };
  };
  ED.elementInfoHTML = ED.elementFormHTML;

  /* ---------- 歌曲資料：歌名、歌手、熱門程度（改了會套用到這首歌的所有題目） ---------- */
  ED.splitSong = (a) => { const m = /^(.*?)〈(.*)〉$/.exec(a || ''); return m ? [m[2], m[1]] : [a || '', '']; };
  ED.joinSong = (title, singer) => (singer ? `${singer}〈${title}〉` : title);
  ED.songInfoHTML = (it) => {
    const song = ED.songOf()[it.id]; if (!song) return '';
    const s = ED.stateOf(song), [title, singer] = ED.splitSong(s.answer);
    return `<h3>歌曲資料</h3><div class="ef" id="songf"><div class="two"><label class="col"><span>歌名</span><input data-song="title" value="${esc(title)}"></label><label class="col"><span>歌手（合唱用「、」分隔）</span><input data-song="singer" value="${esc(singer)}"></label></div>
      <div class="fld"><b>熱門程度</b>${ED.choiceHTML('spop', [['熱門', '熱門'], ['普通', '普通'], ['冷門', '冷門']], s.pop || '熱門')}</div>
      <p class="hint">改了會套用到這首歌的所有題目（${song.done.length} 題）。</p></div><hr>`;
  };
  ED.bindSongInfo = (root, it) => {
    const song = ED.songOf()[it.id], f = $('#songf', root); if (!song || !f) return;
    const upd = () => ED.patchItem(song, (s) => { s.answer = ED.joinSong($('[data-song="title"]', f).value.trim(), $('[data-song="singer"]', f).value.trim()); });
    f.querySelectorAll('[data-song]').forEach((n) => n.addEventListener('input', upd));
    ED.bindChoice(f, 'spop', (v) => { ED.patchItem(song, (s) => { s.pop = v; }); f.querySelectorAll('[data-choice="spop"] button[data-v]').forEach((b) => b.classList.toggle('on', b.dataset.v === v)); });
  };

  /* ---------- 排順序題（type: order）：右欄的正確順序、每格標籤、作答說明 ---------- */
  function orderFormHTML(st) {
    const rows = (k) => [0, 1, 2, 3].map((i) => `<label class="col"><span>第 ${i + 1} 名</span><input data-od="${k}" data-i="${i}" value="${esc((st[k] || [])[i] || '')}"></label>`).join('');
    return `<div class="ef" id="odf"><h3>正確順序</h3><p class="hint">照正確順序寫，畫面上會打亂成 A～D。</p>${rows('order')}
      <h3>每格標籤（選填）</h3><p class="hint">例如年份，公布答案時顯示在選項旁。</p>${rows('orderLabel')}
      <h3>作答說明（選填）</h3><label class="col"><input id="od-hint" aria-label="作答說明" placeholder="例如：最早的先按" value="${esc(st.hint || '')}"></label></div><hr>`;
  }
  function bindOrderForm(root, st) {
    root.querySelectorAll('[data-od]').forEach((n) => n.addEventListener('input', () => {
      const k = n.dataset.od, a = [...root.querySelectorAll(`[data-od="${k}"]`)].map((x) => x.value.trim());
      st[k] = k === 'orderLabel' && a.every((x) => !x) ? null : a; // 標籤 4 格全空＝沒有標籤
      ED.changed();
    }));
    const h = $('#od-hint', root); if (h) h.addEventListener('input', () => { st.hint = h.value.trim(); ED.changed(); });
  }

  /* ---------- 文字分頁：題目、答案、錯誤選項、補充說明 ---------- */
  ED.panes.text = {
    open(it, st) {
      const q = it.raw;
      const draw = () => {
        const canQ = 'question' in it.orig, canA = 'answer' in it.orig, canW = 'wrong' in it.orig;
        const mix = canQ && ED.isMix(q, st);
        $('#stage').innerHTML = `<div class="tq">
          <div class="meta">${esc((ED.themes[it.key] || {}).name || '')}・${esc(st.play || q.play || '')}・${esc(q.domain || '')}${q.title ? `・${esc(q.title)}` : ''}</div>
          ${mix ? '<div id="mx" class="mx"></div>' : ''}
          <label class="col"><b>題目${mix ? '（錯詞寫成［錯詞|正確詞|出處］）' : ''}</b>${canQ ? `<textarea id="t-q" rows="3">${esc(st.question)}</textarea>` : `<div class="q">${esc(textOf(q.question))}</div>`}</label>
          ${q.type === 'fill' ? '<p class="tip">填空用 {大括號} 標出空格。</p>' : ''}
          ${canA ? (typeof it.orig.answer === 'boolean'
            ? `<div class="fld"><b>答案</b>${ED.choiceHTML('t-tf', [['true', '對'], ['false', '錯']], String(st.answer))}</div>`
            : `<label class="col"><b>答案</b><input id="t-a" value="${esc(st.answer)}"></label>`) : ''}
          ${canW ? `<div class="col"><b>錯誤選項</b><p class="tip">可以多寫幾個，出題時會隨機抽。</p><div class="wl">${(st.wrong || []).map((w, i) => `<div class="wrow"><input data-w="${i}" value="${esc(w)}"><button type="button" class="small" data-wdel="${i}">刪除</button></div>`).join('')}</div>
            <button type="button" id="t-wadd">＋ 新增錯誤選項</button></div>` : ''}
          <label class="col"><b>補充說明（公布答案後顯示）</b><textarea id="t-n" rows="2">${esc(st.note)}</textarea></label></div>`;
        const on = (s, fn) => { const n = $(s); if (n) n.addEventListener('input', fn); };
        on('#t-q', (e) => { st.question = e.target.value.trim(); ED.changed(); if (mix) ED.mixPane(it, st, false); });
        if (mix) ED.mixPane(it, st, true);
        on('#t-a', (e) => { st.answer = e.target.value.trim(); ED.changed(); });
        on('#t-n', (e) => { st.note = e.target.value.trim(); ED.changed(); });
        ED.bindChoice($('#stage'), 't-tf', (v) => { st.answer = v === 'true'; ED.changed(); draw(); });
        $('#stage').querySelectorAll('[data-w]').forEach((n) => n.addEventListener('input', () => { st.wrong[+n.dataset.w] = n.value; ED.changed(); }));
        $('#stage').querySelectorAll('[data-wdel]').forEach((n) => (n.onclick = () => { st.wrong.splice(+n.dataset.wdel, 1); ED.changed(); draw(); }));
        if ($('#t-wadd')) $('#t-wadd').onclick = () => { st.wrong = (st.wrong || []).concat(''); draw(); const ins = $('#stage').querySelectorAll('[data-w]'); ins[ins.length - 1].focus(); };
      };
      draw();
      $('#side').innerHTML = `${ED.statusHTML(it, st)}${q.type === 'order' ? orderFormHTML(st) : ''}<div id="review"></div>${ED.basicsHTML(it, st)}<hr><div id="tags"></div>${ED.aiHTML()}`;
      if (q.type === 'order') bindOrderForm($('#side'), st);
      ED.bindBasics($('#side'), st);
      ED.review($('#review'), it, st, () => ED.tagEditor($('#tags'), 'text', st));
      ED.tagEditor($('#tags'), 'text', st);
      ED.bindAI($('#side'));
      // 右欄改難度後，錯棚現場的難度建議跟著更新
      $('#side').addEventListener('click', (e) => { if (e.target.closest('[data-choice="level"]') && $('#mx')) setTimeout(() => ED.mixPane(it, st, false), 0); });
    },
  };

  /* ---------- 錯棚現場：錯棚預覽＋錯詞表格（句子裡的錯詞寫成［錯詞|正確詞|錯詞出處作品］） ---------- */
  // 拆句子：一般文字 {s}、錯詞組 {g: [錯詞, 正確詞, 出處], raw}；errs＝格式錯誤；broken＝［ ］沒配對（表格不能用）
  ED.parseMix = (text) => {
    const parts = [], errs = []; let i = 0, buf = '', k = 0, broken = false;
    const flush = () => { if (buf) parts.push({ s: buf }); buf = ''; };
    while (i < text.length) {
      const ch = text[i];
      if (ch === '［') {
        const close = text.indexOf('］', i + 1), open2 = text.indexOf('［', i + 1);
        if (close < 0 || (open2 >= 0 && open2 < close)) { errs.push(`第 ${k + 1} 個「［」沒有對應的「］」：「${text.slice(i, i + 12)}…」`); broken = true; buf += ch; i++; continue; }
        flush(); k++;
        const raw = text.slice(i + 1, close), g = raw.split('|');
        if (g.length !== 3) errs.push(`第 ${k} 組「［${raw}］」要剛好 3 段（錯詞|正確詞|出處），現在是 ${g.length} 段`);
        else if (g.some((x) => !x.trim())) errs.push(`第 ${k} 組「［${raw}］」${['錯詞', '正確詞', '出處'].filter((_, j) => !g[j].trim()).join('、')}還沒填`);
        else if (g[0].trim() === g[1].trim()) errs.push(`第 ${k} 組「［${raw}］」錯詞和正確詞一樣，請把錯詞換成別部作品的詞`);
        parts.push({ g: [g[0] || '', g[1] || '', g.slice(2).join('|')], raw, n: g.length });
        i = close + 1; continue;
      }
      if (ch === '］') { errs.push(`有多出來的「］」：「…${text.slice(Math.max(0, i - 8), i + 1)}」`); broken = true; }
      buf += ch; i++;
    }
    flush();
    return { parts, errs, broken, groups: parts.filter((p) => p.g) };
  };
  ED.joinMix = (parts) => parts.map((p) => (p.g ? `［${p.g.join('|')}］` : p.s)).join('');
  ED.mixLevel = (n) => (n <= 2 ? 1 : n <= 4 ? 2 : 3);
  // full＝重畫表格；打字時（false）表格裡有焦點就不重畫，只更新預覽與提示
  ED.mixPane = (it, st, full) => {
    const box = $('#mx'); if (!box) return;
    const text = String(st.question || ''), P = ED.parseMix(text), n = P.groups.length;
    const plain = P.parts.map((p) => (p.g ? p.g[0] : p.s)).join(''), len = plain.replace(/\s/g, '').length;
    const want = ED.mixLevel(n), LV = { 1: '簡單', 2: '中等', 3: '困難' };
    const img = blockOf(it.raw.question).image;
    const pv = P.parts.map((p) => (p.g ? `<mark class="mx-w" tabindex="0" data-tip="正確：${esc(p.g[1] || '（未填）')}｜來自：${esc(p.g[2] || '（未填）')}">${esc(p.g[0] || '（空白）')}</mark>` : esc(p.s))).join('');
    const info = `<div class="mx-info">
        <span>錯詞 <b>${n}</b> 個</span>
        <span class="${len > 50 ? 'mx-bad' : ''}">句子 <b>${len}</b> 字${len > 50 ? '　⚠ 超過 50 字，投影會太擠' : '（50 字內）'}</span>
        ${n ? (st.level === want ? `<span>難度 ${LV[want]}，符合錯詞數</span>` : `<span class="mx-bad">⚠ ${n} 個錯詞建議「${LV[want]}」（目前 ${LV[st.level] || '未設'}）</span><button type="button" class="small primary" id="mx-lv">套用難度 ${LV[want]}</button>`) : ''}
      </div>
      <p class="tip">難度建議：1～2 個錯詞＝簡單、3～4 個＝中等、5 個以上＝困難。</p>
      ${P.errs.length ? `<div class="mx-err">${P.errs.map((m) => `<div>⚠ ${esc(m)}</div>`).join('')}</div>` : ''}`;
    if (full || !box.querySelector('.mx-tbl')) {
      box.innerHTML = `<b class="mx-h">錯棚預覽</b>
        <div class="mx-top">${img ? `<img class="mx-img" src="${esc(img)}" alt="">` : ''}<div class="mx-pv"></div></div>
        <div class="mx-infobox"></div>
        <div class="mx-tbl"></div>`;
    }
    box.querySelector('.mx-pv').innerHTML = pv || '<span class="tip">（題目還沒有文字）</span>';
    box.querySelector('.mx-infobox').innerHTML = info;
    const lvb = $('#mx-lv', box);
    if (lvb) lvb.onclick = () => {
      st.level = want; ED.changed();
      $('#side').querySelectorAll('[data-choice="level"] button[data-v]').forEach((b) => b.classList.toggle('on', b.dataset.v === String(want)));
      ED.mixPane(it, st, false);
    };
    const tbl = box.querySelector('.mx-tbl');
    if (!full && tbl.contains(document.activeElement)) return; // 正在表格裡打字：不重畫
    const sig = JSON.stringify([P.broken, P.groups.map((p) => p.g)]);
    if (!full && tbl.dataset.sig === sig) return;
    tbl.dataset.sig = sig;
    if (P.broken) { tbl.innerHTML = '<p class="tip">［ ］沒有配對，請先在下面的題目文字修正，才能用錯詞表格。</p>'; return; }
    tbl.innerHTML = `<div class="mx-row mx-head"><span>#</span><span>錯詞（畫面上顯示）</span><span>正確詞</span><span>錯詞出處作品</span><span></span></div>
      ${P.groups.map((p, k) => `<div class="mx-row"><span>${k + 1}</span>${p.g.map((v, j) => `<input data-mx="${k}" data-f="${j}" value="${esc(v)}" placeholder="${['錯詞', '正確詞', '例如：死神'][j]}">`).join('')}<button type="button" class="small" data-mxdel="${k}" title="把這個錯詞還原成正確詞">刪除</button></div>`).join('')}
      <div class="mx-add"><button type="button" id="mx-add">＋ 新增錯詞</button><span class="tip">先在下面的題目文字選取一個詞，再按這個按鈕。</span></div>`;
    const ta = $('#t-q');
    const write = (parts, keepTable) => {
      st.question = ED.joinMix(parts).trim(); if (ta) ta.value = st.question; ED.changed(); ED.mixPane(it, st, !keepTable);
    };
    const cur = () => ED.parseMix(String(st.question || ''));
    tbl.querySelectorAll('[data-mx]').forEach((n) => n.addEventListener('input', () => {
      const p = cur(), g = p.groups[+n.dataset.mx]; if (!g || p.broken) return;
      g.g[+n.dataset.f] = n.value.replace(/[［］|]/g, '');
      write(p.parts, true);
    }));
    tbl.querySelectorAll('[data-mxdel]').forEach((b) => (b.onclick = () => {
      const p = cur(), g = p.groups[+b.dataset.mxdel]; if (!g) return;
      delete g.g; g.s = g.raw.split('|')[1] || g.raw.split('|')[0] || ''; // 還原成正確詞
      write(p.parts, false);
    }));
    const add = $('#mx-add', tbl);
    add.addEventListener('mousedown', (e) => e.preventDefault()); // 按按鈕時不要讓題目文字失去選取
    add.onclick = () => {
      if (!ta) return;
      const a = ta.selectionStart, z = ta.selectionEnd, v = ta.value, sel = v.slice(a, z);
      if (a === z || !sel.trim()) { ED.toast('請先在題目文字裡選取一個詞，再按「＋ 新增錯詞」'); ta.focus(); return; }
      const before = v.slice(0, a);
      if (/[［］|\n]/.test(sel) || (before.split('［').length - before.split('］').length) > 0) { ED.toast('選取的範圍不能包含或位在已經標好的［錯詞］裡，請重新選取'); return; }
      const s0 = sel.match(/^\s*/)[0], s1 = sel.match(/\s*$/)[0], w = sel.trim();
      ta.value = before + s0 + `［${w}|${w}|］` + s1 + v.slice(z);
      st.question = ta.value.trim(); ED.changed(); ED.mixPane(it, st, true);
      const k = before.split('［').length - 1; // 新錯詞前面有幾組＝它的序號
      const inp = $(`#mx [data-mx="${k}"][data-f="0"]`); // 表格已重畫，要重新找
      if (inp) { inp.focus(); inp.select(); }
      ED.toast('已加入錯詞：請把「錯詞」改成別部作品的詞，並填出處');
    };
  };

  /* ---------- 實際畫面：這個素材產生的每一題，用投影畫面預覽 ---------- */
  const FX = { mosaic: '馬賽克', rotate: '轉向', 'mosaic-rotate': '馬賽克＋轉向', silhouette: '剪影', zoom: '拉遠', pan: '平移', swap: '不動' };
  ED.view = 'edit';
  // 圖片題規格（和 js/core.js 的 Q.ASKS、Q.SHOWS 相同）
  const SHOWS = { 馬賽克: 'mosaic', 滑動: 'pan', 遮罩: 'tiles', 放大拉遠: 'zoom', 轉向: 'rotate' }; // 剪影已取消（2026-12-02 老大）
  const ASKS = {
    猜人物: { suffix: 'person1', def: ['放大拉遠', '馬賽克', '遮罩'], has: (q) => (q.people || []).length },
    猜作品: { suffix: 'work', def: ['滑動', '馬賽克'], has: (q) => q.work && !q.hideWork },
    猜台詞: { suffix: 'quote', def: ['遮罩'], only: ['遮罩', '馬賽克', '滑動'], has: (q) => q.quote && q.quote.text },
    猜招式: { suffix: 'move', def: ['放大拉遠', '馬賽克'], has: (q) => q.move },
    猜品牌: { suffix: 'brand', def: ['馬賽克', '轉向'], has: (q) => q.brand },
    猜物品: { suffix: 'item', def: ['放大拉遠'], has: (q) => q.item },
    猜地點: { suffix: 'place', def: ['滑動', '馬賽克'], has: (q) => q.place },
  };
  const SHOW_TIP = { 馬賽克: '格子模糊→清楚', 滑動: '鏡頭在範圍內移動', 遮罩: '色塊逐步掀開', 放大拉遠: '從範圍放大→拉遠', 轉向: '顛倒→轉正' };
  // 自訂提問方式（素材卡的 asksCustom）：展示方式沒寫時預設馬賽克＋遮罩、難度預設 2（levels[name]）；題號「素材卡-c1」起（和 js/core.js、tools/build.py 相同）
  const CUSTOM_DEF = ['馬賽克', '遮罩'];
  const customOf = (st) => (Array.isArray(st.asksCustom) ? st.asksCustom : []);
  const isCustom = (st, a) => !ASKS[a] && customOf(st).some((c) => c.name === a);
  const askDef = (st, a) => ASKS[a] || { def: CUSTOM_DEF, suffix: 'c' + (customOf(st).findIndex((c) => c.name === a) + 1) };
  const hasData = (it, st, a) => (ASKS[a] ? !!ASKS[a].has(Object.assign({}, it.raw, st)) : customOf(st).some((c) => c.name === a && String(c.answer || '').trim() && String(c.ask || '').trim()));
  // 展示方式：shows 有寫照寫；內建提問沒資料又沒寫＝關閉；其他用預設
  const showsOf = (st, ask, it) => {
    if (st.shows && Array.isArray(st.shows[ask])) return st.shows[ask].filter((x) => x in SHOWS); // 舊草稿的剪影等已取消的展示方式不算
    if (ASKS[ask] && it && !hasData(it, st, ask)) return [];
    return askDef(st, ask).def;
  };
  ED.view = 'edit';
  let pvSel = null;

  /* ---------- 提問方式：所有圖片類型都可以複選（2026-12-02 老大），每種提問各自設定展示方式 ---------- */
  const allAsks = (it, st) => (it.element ? Object.keys(ASKS).concat(customOf(st).map((c) => c.name).filter((n) => n && !ASKS[n])) : []);
  const onShows = (it, st, a) => { const only = askDef(st, a).only; return showsOf(st, a, it).filter((x) => SHOWS[x] && (!only || only.includes(x))); };
  // 開啟的提問方式（可能還缺答案資料）；實際會出題＝開啟且有答案資料
  ED.openAsks = (it, st) => allAsks(it, st).filter((a) => onShows(it, st, a).length);
  ED.activeAsks = (it, st) => ED.openAsks(it, st).filter((a) => hasData(it, st, a));
  ED.askHasData = hasData;
  ED.onShows = onShows;
  ED.SHOWS = SHOWS;
  ED.isCustomAsk = isCustom;
  ED.imgWarn = () => false; // 照片類也能複選提問方式，不再警告
  // shows 整理：和預設相同的不寫；內建提問沒資料時「關閉」就是預設；全部預設就是 null
  const tidyShows = (it, st, sh) => {
    Object.keys(sh).forEach((a) => {
      const d = hasData(it, st, a) || !ASKS[a] ? askDef(st, a).def : [];
      if (JSON.stringify(sh[a]) === JSON.stringify(d)) delete sh[a];
    });
    return Object.keys(sh).length ? sh : null;
  };
  // 刪除自訂提問：一起清掉它的展示方式、難度與特效範圍
  ED.delCustomAsk = (st, name) => {
    st.asksCustom = customOf(st).filter((c) => c.name !== name);
    if (st.shows && name in st.shows) { st.shows = Object.assign({}, st.shows); delete st.shows[name]; if (!Object.keys(st.shows).length) st.shows = null; }
    if (st.levels && name in st.levels) { st.levels = Object.assign({}, st.levels); delete st.levels[name]; if (!Object.keys(st.levels).length) st.levels = null; }
    if (st.fxBoxes) Object.keys(st.fxBoxes).forEach((f) => { if (st.fxBoxes[f] && name in st.fxBoxes[f]) delete st.fxBoxes[f][name]; });
  };
  ED.imgTypeHTML = (it, st) => {
    if (it.tab !== 'image' || !(it.element || it.src === 'inbox')) return '';
    const t = st.imgType;
    let body = '';
    if (it.src === 'inbox') body = '<p class="hint">依檔名類型預設，可以改；加入題庫後再設定提問方式。</p>';
    else {
      const all = allAsks(it, st), open = ED.openAsks(it, st), cols = Object.keys(SHOWS);
      body = `<div class="fld"><b>提問方式（可複選）</b><div class="choice" id="it-asks">${all.map((a) => {
          const d = hasData(it, st, a);
          return `<button type="button" class="${open.includes(a) ? 'on' : ''}${d ? '' : ' nodata'}" data-ask="${esc(a)}" title="${d ? '點一下開啟／關閉' : '還沒有答案資料：開啟後在下方「答案資料」填寫'}">${esc(a)}${isCustom(st, a) ? '（自訂）' : ''}${d ? '' : '・缺資料'}</button>`;
        }).join('')}<button type="button" class="addopt" id="it-addask">＋ 新增</button><input class="addin" id="it-newask" hidden placeholder="新提問方式名稱，例如 猜年代，按 Enter"></div>
        ${open.length ? '' : '<p class="hint">目前都關閉，不會出題。</p>'}</div>` +
        open.map((a) => {
          const only = askDef(st, a).only;
          return `<div class="fld"><b>展示方式（${esc(a)}）${hasData(it, st, a) ? '' : '<span class="warn">　⚠ 還沒有答案資料，不會出題</span>'}</b><div class="choice">${cols.filter((c) => !only || only.includes(c)).map((c) => `<button type="button" class="${onShows(it, st, a).includes(c) ? 'on' : ''}" data-sa="${esc(a)}" data-show="${esc(c)}" title="${esc(SHOW_TIP[c])}">${esc(c)}</button>`).join('')}</div></div>`;
        }).join('') +
        (open.length ? '<p class="hint">出題時從開啟的提問方式挑一種，再從它開啟的展示方式隨機挑一種；每種提問至少留一種展示方式。</p>' : '') +
        (ED.view === 'preview' ? '' : '<button type="button" id="it-mx">▶ 開啟提問 × 展示開關表</button>');
    }
    return `<h3>圖片類型與提問方式</h3><div class="ef" id="itf">${ED.choiceHTML('imgtype', IMG_TYPES, t || '')}${body}</div><hr>`;
  };
  // redraw：改完要重畫右欄（圖片分頁傳入）
  ED.bindImgType = (root, it, st, redraw) => {
    const f = $('#itf', root); if (!f) return;
    const done = () => { ED.changed(); if (redraw) redraw(); if (ED.view === 'preview') ED.renderPreview(); };
    ED.bindChoice(f, 'imgtype', (v) => { if (st.imgType === v) return; st.imgType = v; done(); });
    f.querySelectorAll('[data-ask]').forEach((b) => (b.onclick = () => {
      const a = b.dataset.ask, on = onShows(it, st, a).length;
      st.shows = tidyShows(it, st, Object.assign({}, st.shows || {}, { [a]: on ? [] : askDef(st, a).def.slice() }));
      pvSel = null; done();
    }));
    f.querySelectorAll('[data-show]').forEach((b) => (b.onclick = () => {
      const a = b.dataset.sa, c = b.dataset.show, cur = new Set(onShows(it, st, a));
      if (cur.has(c)) { if (cur.size === 1) return ED.toast('至少留一種展示方式；不出這種提問請點上面的提問方式關閉'); cur.delete(c); } else cur.add(c);
      st.shows = tidyShows(it, st, Object.assign({}, st.shows || {}, { [a]: Object.keys(SHOWS).filter((x) => cur.has(x)) }));
      pvSel = [a, c]; done();
    }));
    const ad = $('#it-addask', f), ni = $('#it-newask', f);
    if (ad) ad.onclick = () => { ni.hidden = false; ni.focus(); };
    if (ni) ni.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { ni.hidden = true; return; }
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const n = ni.value.trim().replace(/\s+/g, '');
      if (!n) return;
      if (ASKS[n]) return ED.toast(`「${n}」是內建的提問方式，直接點上面的按鈕開啟`);
      if (customOf(st).some((c) => c.name === n)) return ED.toast(`已經有自訂提問「${n}」`);
      st.asksCustom = customOf(st).concat([{ name: n, ask: '這是什麼？', answer: '', note: '' }]);
      done();
      const inp = document.querySelector(`[data-cn="${CSS.escape(n)}"][data-cf="answer"]`);
      if (inp) { inp.scrollIntoView({ block: 'center' }); inp.focus(); }
    });
    const mx = $('#it-mx', f); if (mx) mx.onclick = () => { ED.view = 'preview'; ED.open(it.uid); };
  };
  // 素材卡：提問方式 × 展示方式的開關表；點一格預覽那個組合
  function renderMatrix(it, st, stage) {
    const q = it.raw, cols = Object.keys(SHOWS), asks = allAsks(it, st);
    if (!pvSel || !asks.includes(pvSel[0])) { const a = ED.openAsks(it, st)[0] || asks[0]; pvSel = [a, onShows(it, st, a)[0] || (askDef(st, a).only || cols)[0]]; }
    const [pa, ps] = pvSel;
    const fxv = pa === '猜台詞' ? (ps === '遮罩' ? 'mask' : SHOWS[ps]) : SHOWS[ps];
    const src = `index.html?preview=${encodeURIComponent(`${q.id}-${askDef(st, pa).suffix}`)}&effect=${fxv}&t=${Date.now()}`;
    const on = onShows(it, st, pa).includes(ps) && hasData(it, st, pa);
    stage.innerHTML = `<p class="tip">每張圖片出題時只出一題：從「開」的格子裡隨機挑一種提問＋展示。點格子可以預覽，點「開／關」決定要不要出。標「缺資料」的提問要先在右欄「答案資料」填好才會出題。</p>
      <table class="mx"><thead><tr><th>提問 ＼ 展示</th>${cols.map((c) => `<th title="${esc(SHOW_TIP[c])}">${esc(c)}<small>${esc(SHOW_TIP[c])}</small></th>`).join('')}</tr></thead><tbody>
      ${asks.map((a) => { const n = onShows(it, st, a).length, only = askDef(st, a).only; return `<tr><th>${esc(a)}${isCustom(st, a) ? '（自訂）' : ''}<small>${hasData(it, st, a) ? '' : '缺資料・'}${n ? `開 ${n} 種` : '不出這種提問'}</small></th>${cols.map((c) => {
        const ok = !(only && !only.includes(c)), v = ok && onShows(it, st, a).includes(c), cur = a === pa && c === ps;
        return ok ? `<td class="${v ? 'on' : ''}${cur ? ' cur' : ''}"><button type="button" class="cell" data-a="${esc(a)}" data-c="${esc(c)}">${v ? '開' : '關'}</button><button type="button" class="eye" data-pa="${esc(a)}" data-pc="${esc(c)}" title="預覽">▶</button></td>` : '<td class="na">—</td>';
      }).join('')}</tr>`; }).join('')}</tbody></table>
      <div class="pv-card big${on ? '' : ' off'}"><div class="pv-h"><b>預覽：${esc(pa)} ＋ ${esc(ps)}${on ? '' : hasData(it, st, pa) ? '（目前關閉，不會出題）' : '（缺答案資料，不會出題）'}</b></div>
        <div class="pv-frame"><iframe src="${src}" title="預覽"></iframe></div>
        <div class="pv-ctl"><button type="button" class="small" data-pv="prev">◀ 上一步</button><button type="button" class="small" data-pv="next">下一步 ▶</button><button type="button" class="small" data-pv="reset">↺ 重來</button>
        ${pa === '猜人物' && (q.people || []).length > 1 ? `<span class="tip">預覽第 1 位人物；其他人物用同樣的展示方式</span>` : ''}</div></div>`;
    stage.querySelectorAll('.cell').forEach((b) => (b.onclick = () => {
      const a = b.dataset.a, c = b.dataset.c, cur = new Set(onShows(it, st, a));
      if (cur.has(c)) cur.delete(c); else cur.add(c);
      st.shows = tidyShows(it, st, Object.assign({}, st.shows || {}, { [a]: cols.filter((x) => cur.has(x)) }));
      pvSel = [a, c]; ED.changed(); ED.renderPreview();
    }));
    stage.querySelectorAll('.eye').forEach((b) => (b.onclick = () => { pvSel = [b.dataset.pa, b.dataset.pc]; ED.renderPreview(); }));
  }
  ED.renderPreview = () => {
    const it = ED.cur, st = ED.state; if (!it || ED.view !== 'preview') return;
    const stage = $('#stage'); stage.className = 'stage';
    if (it.done && it.done.length) {
      // 已出題的歌：列出這首歌的所有題目，點一下在下方預覽
      const qs = it.done.map((id) => ED.items.find((x) => x.id === id)).filter(Boolean);
      if (!qs.some((x) => x.id === ED.pvSong)) ED.pvSong = qs[0] && qs[0].id;
      const cur = qs.find((x) => x.id === ED.pvSong);
      const desc = (x) => `${((x.raw.note || '').match(/前奏|副歌|中間片段/) || [''])[0]}・${esc(x.raw.play || '')}`;
      stage.innerHTML = `<div class="pv-card big"><div class="pv-h"><b>這首歌的題目（${qs.length} 題，點一下預覽）</b></div>
        <div class="choice" id="pv-song">${qs.map((x) => `<button type="button" class="${x.id === ED.pvSong ? 'on' : ''}" data-q="${esc(x.id)}">${esc(x.id)}　${desc(x)}</button>`).join('')}</div>
        ${cur ? `<div class="pv-frame"><iframe src="index.html?preview=${encodeURIComponent(cur.id)}&t=${Date.now()}" title="預覽"></iframe></div>
        <div class="pv-ctl"><button type="button" class="small" data-pv="prev">◀ 上一步</button><button type="button" class="small" data-pv="next">下一步 ▶</button><button type="button" class="small" data-pv="reset">↺ 重來</button></div>` : ''}</div>`;
      stage.querySelectorAll('#pv-song [data-q]').forEach((b) => (b.onclick = () => { ED.pvSong = b.dataset.q; ED.renderPreview(); }));
    }
    else if (it.src === 'inbox') { stage.innerHTML = '<p class="tip">新上傳的檔案要先加入題庫，才能看實際畫面。</p>'; }
    else if (it.element) renderMatrix(it, st, stage);
    else {
      const src = `index.html?preview=${encodeURIComponent(it.id)}&t=${Date.now()}`, on = st.status !== 'off';
      stage.innerHTML = `<div class="pv-card big${on ? '' : ' off'}"><div class="pv-h"><b>${esc(it.raw.play || '')}　${esc(it.label)}</b>${ED.choiceHTML('on0', [['1', '開'], ['0', '關']], on ? '1' : '0')}</div>
        <div class="pv-frame"><iframe src="${src}" title="預覽"></iframe></div>
        <div class="pv-ctl"><button type="button" class="small" data-pv="prev">◀ 上一步</button><button type="button" class="small" data-pv="next">下一步 ▶</button><button type="button" class="small" data-pv="reset">↺ 重來</button></div></div>`;
      ED.bindChoice(stage, 'on0', (v) => { st.status = v === '1' ? 'on' : 'off'; ED.changed(); ED.open(it.uid); });
    }
    stage.querySelectorAll('[data-pv]').forEach((b) => (b.onclick = () => {
      const f = stage.querySelector('iframe'); if (f && f.contentWindow) f.contentWindow.postMessage({ chillPreview: b.dataset.pv }, location.origin);
    }));
  };

  /* ---------- AI 建議提示 ---------- */
  const AI_PICKS = {
    text: ['錯誤選項', '標籤', '補充說明', '難度', '題目改寫'],
    image: ['作品與人物確認', '標籤', '台詞前後文', '適合的玩法', '難度'],
    audio: ['適合出題的片段', '標籤', '題目寫法', '難度'],
    video: ['適合出題的片段', '標籤', '題目寫法', '難度'],
  };
  function describe(it, st) {
    const L = [];
    if (it.src === 'inbox') { L.push(`檔案：${it.file}（新上傳，${{ image: '圖片', audio: '聲音', video: '影片' }[it.tab]}）`); if (st.answer) L.push(`答案：${st.answer}`); }
    else {
      const q = it.raw, th = (ED.themes[it.key] || {}).name || it.key;
      L.push(`題號：${it.id}（${th}${q.play ? '・' + q.play : ''}${st.level ? '・難度 ' + st.level : ''}${st.status === 'off' ? '・暫停使用' : ''}）`);
      if (it.element) {
        if (q.work) L.push(`作品：${q.work}`);
        if ((q.people || []).length) L.push(`人物：${q.people.map((p) => p.name).join('、')}`);
        if (q.quote) L.push(`台詞：${q.quote.text}${q.quote.before ? `（前文：${q.quote.before}）` : ''}${q.quote.after ? `（後文：${q.quote.after}）` : ''}`);
        if (q.move) L.push(`招式：${q.move}`);
        (st.asksCustom || []).forEach((c) => L.push(`自訂提問「${c.name}」：${c.ask || ''}　答案：${c.answer || '（未填）'}`));
      } else {
        L.push(`題目：${st.question != null ? st.question : textOf(q.question)}`);
        if (q.type === 'order') {
          L.push(`正確順序：${orderText(st.order)}`);
          if (st.orderLabel) L.push(`每格標籤：${st.orderLabel.join('、')}`);
          if (st.hint) L.push(`作答說明：${st.hint}`);
        } else L.push(`答案：${st.answer != null ? (typeof st.answer === 'boolean' ? (st.answer ? '對' : '錯') : st.answer) : it.label}`);
        if ((st.wrong || []).length) L.push(`錯誤選項：${st.wrong.filter(Boolean).join('、')}`);
      }
      if (it.file) L.push(`圖片／檔案：${it.file}`);
    }
    if (st.note) L.push(`補充說明：${st.note}`);
    L.push(`標籤：${(st.tags || []).join(' ') || '（無）'}`);
    (st.segments || []).forEach((s, i) => L.push(`片段 ${i + 1}：${ED.fmt(s.start)}～${ED.fmt(s.end)}（${s.play || '未選玩法'}）`));
    return L.join('\n');
  }
  function openAI() {
    const it = ED.cur, st = ED.state; if (!it) return;
    let picks = (AI_PICKS[it.tab] || AI_PICKS.text).slice();
    if (it.tab === 'text' && !('wrong' in it.orig)) picks = picks.filter((p) => p !== '錯誤選項');
    if (it.tab === 'image' && !(it.raw && it.raw.quote)) picks = picks.filter((p) => p !== '台詞前後文');
    $('#ai-picks').innerHTML = picks.map((p, i) => `<label><input type="checkbox" value="${esc(p)}" ${i < 2 ? 'checked' : ''}> ${esc(p)}</label>`).join('') +
      '<label class="col"><span class="tip">其他想問的（選填）</span><input id="ai-extra" placeholder="例如：想要比較有梗的錯誤選項"></label>';
    $('#ai').hidden = false;
    $('#ai-go').onclick = () => {
      const want = [...$('#ai-picks').querySelectorAll('input[type=checkbox]:checked')].map((x) => x.value);
      const extra = $('#ai-extra').value.trim();
      if (!want.length && !extra) return;
      const text = `【AI 建議】請針對下面這一項，給我「${want.join('、')}」的建議${extra ? `；另外：${extra}` : ''}。\n每一項請列出 2～4 個選擇，用選項卡片讓我挑；我挑完後再依工作流程列出修改內容並確認。\n\n${describe(it, st)}`;
      $('#ai').hidden = true;
      send(text, `AI 建議提示：${it.id || it.label}`);
    };
  }
  $('#ai-close').onclick = () => ($('#ai').hidden = true);

  /* ---------- 複製並前往 Claude ---------- */
  const remState = () => Object.assign({ add: [], done: [] }, store.get(K.rem, {}));
  function resultText() {
    // T-09：只匯出還沒送出過的修改（已送出、內容沒再改的不重複貼回；網站更新後由 clearSent 清掉）
    const keys = exportable(), rs = remState(), rsent = store.get(K.remSent, {}) || {};
    const fresh = (f) => rs[f].filter((t) => !(rsent[f] && t in rsent[f]));
    const ra = fresh('add'), rd = fresh('done');
    const extra = ra.map((t) => JSON.stringify({ remind: t })).concat(rd.length ? [JSON.stringify({ remindDone: rd })] : []);
    if (!keys.length && !extra.length) return '';
    const body = extra.concat(keys.map((uid) => {
      const it = ED.items.find((x) => x.uid === uid), d = ED.draft[uid];
      if (uid.startsWith(OPN)) return JSON.stringify({ opinion: { id: d.opinion.id, round: d.opinion.round, text: d.opinion.text } }); // 整關試播的意見
      if (uid.startsWith(RD)) return JSON.stringify({ round: uid.slice(RD.length), override: d.override }); // 系列關卡：整組 override 取代
      if (uid.startsWith(CF)) return JSON.stringify({ id: uid.slice(CF.length), confirm: d.confirm });
      if (uid.startsWith(ACT)) return JSON.stringify(ED.actLine ? ED.actLine(d.line) : d.line); // 整關試播分頁：關卡／題組／未審查題目的動作與修改（整行原樣匯出）
      if (it.src === 'inbox') {
        const o = Object.assign({ file: it.file, type: it.tab }, norm(it, Object.assign(clone(it.orig), d)));
        if (o.review) { const rj = Object.keys(o.review).filter((p) => !o.review[p].ok); delete o.review; if (rj.length) o.reject = rj; }
        // 聲音名稱與整首是素材：資料裡原本有值、現在清掉了，要匯出 null 才能刪掉（2026-12-18）
        if (it.tab === 'audio') ['name', 'nameTitle', 'nameType', 'wholeMat'].forEach((k) => { if (it.orig[k] && !o[k]) o[k] = null; });
        return JSON.stringify(o);
      }
      if (it.vid) return ED.vidExport(it, d).map((o) => JSON.stringify(o)).join('\n'); // 影片素材卡：一段一行（js/editor-video.js）
      if (it.music) { // 音樂素材卡：mid＋改過的欄位＋（有改片段時）整個片段陣列＋動作，偏執素材控照寫進 bank/music.json
        const o = { mid: it.id }; Object.keys(d).forEach((k) => { if (k === 'submit') return; o[k] = k === 'segments' ? ED.musCleanSegs(d[k]) : d[k]; });
        if (d.submit) o.action = '送審查'; else if (d.state === '不採用') o.action = '不採用'; else if (d.state === '未審查') o.action = '回未審';
        return JSON.stringify(o);
      }
      if (it.mat) { // 素材卡：mid＋老大改過的欄位＋動作（送審查／不採用／回未審），偏執素材控照寫進 bank/materials.json
        const o = { mid: it.id }; Object.keys(d).forEach((k) => { if (k !== 'submit') o[k] = Array.isArray(d[k]) && !d[k].length ? null : d[k]; });
        if (d.submit) o.action = '送審查'; else if (d.state === '不採用') o.action = '不採用'; else if (d.state === '未審查') o.action = '回未審';
        if (o.effect && o.effect !== '放大縮小' && !('zoom' in o) && it.orig.zoom) o.zoom = null;
        return JSON.stringify(o);
      }
      const o = Object.assign({ id: it.id }, d);
      // 題目是 {image, text}（例如錯棚現場）時，編輯頁只改 text：貼回完整物件，作品圖才不會掉
      const q0 = it.raw && it.raw.question;
      if (typeof o.question === 'string' && q0 && typeof q0 === 'object') o.question = Object.assign({}, q0, { text: o.question });
      if (o.quote && typeof o.quote === 'object' && it.orig.quote) { // 台詞只貼回改過的欄位（其他欄位保留），刪掉的寫 null
        const q0 = it.orig.quote, q = {};
        Object.keys(Object.assign({}, q0, o.quote)).forEach((f) => { const v = f in o.quote ? o.quote[f] : null; if (JSON.stringify(v) !== JSON.stringify(q0[f] == null ? null : q0[f])) q[f] = v; });
        if (Object.keys(q).length) o.quote = q; else delete o.quote;
      }
      if (d.review) { // 審核結果：採用的欄位放 fill，不採用的放 reject（標籤已經算在 tags 裡）
        const fill = {}, reject = [];
        Object.keys(d.review).forEach((p) => { const r = d.review[p]; if (r.ok && !p.startsWith('tags:')) fill[p] = r.v; else if (!r.ok) reject.push(p); });
        delete o.review; if (Object.keys(fill).length) o.fill = fill; if (reject.length) o.reject = reject;
      }
      return JSON.stringify(o);
    })).filter(Boolean).join('\n');
    return `【編輯結果】共 ${body.split('\n').length} 項\n` + body;
  }
  async function copyText(t) {
    try { await navigator.clipboard.writeText(t); return true; }
    catch (e) { const ta = $('#out'); ta.value = t; ta.select(); try { return document.execCommand('copy'); } catch (e2) { return false; } }
  }
  function goClaude() {
    const url = store.get(K.url, '');
    if (!url) { askUrl(true); return; }
    window.open(url, 'chill-claude');
  }
  // 跳出對話框，讓使用者選「只複製」或「複製並前往 Claude」
  let onSent = null;
  function send(text, title, after) {
    ED.msgExtra = ''; $('#out-title').textContent = title; $('#out').value = text; $('#msg').textContent = '請選擇：只複製，或複製後前往 Claude 的對話。'; $('#modal').hidden = false;
    $('#m-copy').hidden = $('#m-go').hidden = false; onSent = after || null;
  }
  const finish = async (go) => {
    const ok = await copyText($('#out').value);
    $('#msg').textContent = (ok ? '✓ 已複製，在 Claude 的對話框按 Ctrl＋V 貼上才會生效' : '自動複製失敗，請按「全選」後 Ctrl＋C') + (ED.msgExtra || '');
    if (ok && onSent) { onSent(); onSent = null; }
    if (ok && go) goClaude();
  };
  $('#m-copy').onclick = () => finish(false);
  $('#m-go').onclick = () => finish(true);
  $('#copy').onclick = () => {
    const t = resultText(), bl = Object.values(blockedMap()), blTxt = bl.map((b) => `・${b.it.label || b.it.file}：${b.why.join('；')}`).join('\n');
    if (!t) { const n = Object.keys(ED.draft).length; $('#out-title').textContent = '修改結果'; $('#out').value = (bl.length ? `⚠ 有 ${bl.length} 筆修改沒有匯出（聲音片段時間重疊，不能出題）：\n${blTxt}\n請先到聲音分頁把片段調到不重疊，再按一次儲存。` : n ? `沒有新的修改。\n先前送出的 ${n} 項還在等 Claude 處理，處理並更新網站後會自動清掉，不用再貼一次。` : '還沒有修改任何項目。'); $('#msg').textContent = ''; $('#m-copy').hidden = $('#m-go').hidden = true; $('#modal').hidden = false; return; }
    send(t, '儲存：修改結果', () => {
      // 記下送出的內容與當時的網站版本；之後網站更新（總監處理並推送）就自動清掉這些暫存
      const old = store.get(K.sent, {}) || {}, meta = store.get(K.sentMeta, {}) || {}, v = ED.siteVer || {}, tw = nowTW();
      const blk = blockedMap(), sentNow = {}; // 被擋住（片段重疊）的沒有匯出，不能記成已送出
      Object.keys(ED.draft).forEach((k) => { if (!(k in blk)) sentNow[k] = ED.draft[k]; else if (old[k] !== undefined) sentNow[k] = old[k]; });
      Object.keys(sentNow).forEach((k) => { if (!meta[k] || JSON.stringify(old[k]) !== JSON.stringify(sentNow[k])) meta[k] = { ver: v.version || '', tw }; });
      Object.keys(meta).forEach((k) => { if (!(k in sentNow)) delete meta[k]; });
      store.set(K.sent, sentNow); store.set(K.sentMeta, meta); markRemSent(v, tw); updateStatus();
    });
    if (bl.length) { ED.msgExtra = `　⚠ 另有 ${bl.length} 筆沒有匯出（聲音片段時間重疊）：${bl.map((b) => b.it.label || b.it.file).join('、')}。改到不重疊才會匯出。`; $('#msg').textContent = ED.msgExtra; }
  };
  $('#selall').onclick = () => $('#out').select();
  $('#close').onclick = () => ($('#modal').hidden = true);
  $('#clearall').onclick = (e) => {
    const b = e.target;
    if (!b.dataset.armed) { b.dataset.armed = 1; b.textContent = '再按一次確認清除'; return; }
    delete b.dataset.armed; b.textContent = '清除所有修改';
    ED.draft = {}; store.set(K.sent, {}); store.set(K.sentMeta, {}); store.set(K.rem, {}); store.set(K.remSent, {}); saveDraft(); $('#modal').hidden = true;
    if (ED.cur) ED.open(ED.cur.uid); else if (ED.serKey && ED.seriesPane) ED.seriesPane.open(ED.serKey); else renderList();
    renderTabs();
  };
  /* ---------- 提醒：之後要補的內容，跟著修改結果一起送給 Claude ---------- */
  function renderRem() {
    const r = remState(), list = ED.reminders || [];
    $('#rem-list').innerHTML = (list.length ? list.map((x) => { const done = r.done.includes(x.text); return `<label class="remrow${done ? ' done' : ''}"><input type="checkbox" data-done="${esc(x.text)}" ${done ? 'checked' : ''}> <span>${x.id ? `<b>${esc(x.id)}</b> ` : ''}${esc(x.text)}<small>${esc(x.date || '')}</small></span></label>`; }).join('') : '<p class="tip">目前沒有提醒。</p>') +
      r.add.map((t, i) => `<div class="remrow new"><span>（新）${esc(t)}</span><button type="button" class="small" data-del="${i}">刪除</button></div>`).join('');
    $('#rem-list').querySelectorAll('[data-done]').forEach((c) => (c.onchange = () => { const s2 = remState(); unmarkRem('done', c.dataset.done); s2.done = c.checked ? [...new Set(s2.done.concat(c.dataset.done))] : s2.done.filter((x) => x !== c.dataset.done); store.set(K.rem, s2); renderRem(); updateStatus(); }));
    $('#rem-list').querySelectorAll('[data-del]').forEach((b) => (b.onclick = () => { const s2 = remState(); const t = s2.add.splice(+b.dataset.del, 1)[0]; if (!s2.add.includes(t)) unmarkRem('add', t); store.set(K.rem, s2); renderRem(); updateStatus(); }));
  }
  $('#rem-open').onclick = () => { renderRem(); $('#rem').hidden = false; $('#rem-in').focus(); };
  $('#rem-close').onclick = () => ($('#rem').hidden = true);
  $('#rem-add').onclick = () => { const v = $('#rem-in').value.trim(); if (!v) return; const s2 = remState(); unmarkRem('add', v); s2.add.push(v); store.set(K.rem, s2); $('#rem-in').value = ''; renderRem(); updateStatus(); };

  // Claude 對話網址：只存在這台電腦的瀏覽器
  function askUrl(thenGo) {
    $('#url-in').value = store.get(K.url, ''); $('#url-msg').textContent = ''; $('#url').hidden = false; $('#url-in').focus();
    $('#url-save').onclick = () => {
      const v = $('#url-in').value.trim();
      if (!/^https:\/\/claude\.ai\//.test(v)) { $('#url-msg').textContent = '請貼上 https://claude.ai/ 開頭的網址'; return; }
      store.set(K.url, v); $('#url').hidden = true;
      if (thenGo) window.open(v, 'chill-claude');
    };
  }
  $('#url-set').onclick = () => askUrl(false);
  $('#url-close').onclick = () => ($('#url').hidden = true);
})();
