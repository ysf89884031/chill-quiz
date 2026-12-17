/* 題庫編輯頁：依素材分組審查（F-13，2026-12-10）
   - 素材組：圖片（含 LOGO、人物圖）／聲音（歌曲題）／影片／純文字；同一題有多種素材時歸入第一個素材（沿用 editor-labels.js 的「類型」），不新增題庫欄位
   - 連續試播整組：同組題目依序自動播（index.html?preview=<題號>，單題預覽；app.js 沒動），可暫停、上一題、下一題、跳題；角落標「題號・版型」
   - 已確認：bank/review.json 的 approved；關卡綁定：locked。草稿暫存在瀏覽器（和編輯頁其他修改分開存，【編輯結果】輸出時一起附上）
   - 解鎖後重新綁定：草稿記下「這關這次有解鎖過」（d.u），重新綁定時保留，輸出依序 unlock、lock 兩行；送出、放棄修改、清除時一併清掉
   - 【編輯結果】新增四種行：{"approve":{"id","group"}}、{"unapprove":{"id"}}、{"lock":{"round","ids"}}、{"unlock":{"round"}}（只輸出還沒送出的）
   - F-14（2026-12-13）素材核准：圖片素材卡（有 mid）改以素材為單位，review.json 的 materials：{"M-0001":{"date","solo","illus"}}；素材已核准時，它展開的每一題 isApproved 都回 true；
     另有兩種行 {"approveMat":{"mid","solo","illus"}}、{"unapproveMat":{"mid"}}（2026-12-17 起兩個勾選框 solo、illus，拿掉 multi）；沒有 mid 的卡仍用題號核准
   - 這支檔案提供 ED.mr（資料、輸出、鎖定流程）與 ED.mr.mat（整關試播分頁的「素材」檢視）；整關試播分頁本身在 js/editor-live.js */
(function () {
  'use strict';
  if (!window.ED) return;
  const { $, esc } = ED;
  const KD = 'chill-editor-review-draft', KS = 'chill-editor-review-sent', KF = 'chill-editor-review-file';
  const lget = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const lset = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  const J = (v) => JSON.stringify(v == null ? null : v);
  const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Taipei' });

  /* ---------- 提示泡泡：同時只有一個（多則合併在同一顆裡、最多 3 則），固定在畫面下方中央，自動消失；切換檢視時清掉 ---------- */
  let tMsgs = [], tEl = null, tT1 = 0, tT2 = 0, tAt = 0, tPos = 0;
  // 有「⚠ 檢查提示」（#vpills，固定在畫面下方中央）時，泡泡往上移一個高度，兩者不重疊
  const place = () => { if (!tEl) return; const v = document.getElementById('vpills'), h = v ? v.offsetHeight : 0; tEl.style.bottom = (h ? 18 + h + 12 : 28) + 'px'; };
  ED.toastClear = () => { clearTimeout(tT1); clearTimeout(tT2); clearInterval(tPos); tMsgs = []; if (tEl) { tEl.remove(); tEl = null; } };
  ED.toast = (msg) => {
    msg = String(msg == null ? '' : msg); if (!msg) return;
    const now = Date.now();
    if (now - tAt > 1500) tMsgs = []; // 舊提示已顯示超過 1.5 秒：直接換成新的；1.5 秒內連續觸發才合併
    tAt = now;
    tMsgs = tMsgs.filter((x) => x !== msg).concat(msg).slice(-3);
    if (!tEl) { tEl = document.createElement('div'); tEl.className = 'ed-toast'; tEl.setAttribute('role', 'status'); document.body.appendChild(tEl); }
    tEl.classList.remove('out'); tEl.innerHTML = tMsgs.map((x) => `<div>${esc(x)}</div>`).join('');
    place(); clearInterval(tPos); tPos = setInterval(place, 250);
    clearTimeout(tT1); clearTimeout(tT2);
    tT1 = setTimeout(() => { if (tEl) tEl.classList.add('out'); }, 3600);
    tT2 = setTimeout(() => { ED.toastClear(); }, 4200);
  };

  /* ---------- 資料：檔案（bank/review.json）＋草稿 ---------- */
  // d.a[題號]＝素材組名稱（已確認）或 null（取消確認）；d.l[關卡 key]＝題號陣列（綁定）或 null（解鎖）；
  // d.w[關卡 key]＝解鎖後編輯中的題號清單；d.o[關卡 key]＝解鎖前的題號（放棄修改時還原）；d.u[關卡 key]＝這關這次有解鎖過（要輸出 unlock 行）
  // d.m[mid]＝{solo,illus}（素材的兩個核准勾選框；兩個都 false＝取消核准）；草稿值和檔案（或已送出的值）相同就不留
const R = { file: { approved: {}, locked: {}, materials: {} }, d: { a: {}, l: {}, w: {}, o: {}, u: {}, m: {} }, sent: {}, note: {} };
  const norm = (f) => ({ approved: f && typeof f.approved === 'object' && f.approved ? f.approved : {}, locked: f && typeof f.locked === 'object' && f.locked ? f.locked : {}, materials: f && typeof f.materials === 'object' && f.materials ? f.materials : {} });
  const fileA = (id) => (R.file.approved[id] ? R.file.approved[id].group || '' : null);
  // 素材核准（2026-12-17 起兩個勾選框）：materials[mid]＝{date,solo,illus}；solo 或 illus 任一為 true 就算已核准。
  // 舊格式只有 date（沒有 solo／illus 欄位）＝兩項都勾；沒有 date 的項目（舊 multi 殘留）＝未核准。傳回 {solo,illus}
const fileM = (mid) => {
  const e = R.file.materials[mid];
  if (!e || typeof e !== 'object') return { solo: false, illus: false };
  if ('solo' in e || 'illus' in e) return { solo: !!e.solo, illus: !!e.illus };
  return 'date' in e ? { solo: true, illus: true } : { solo: false, illus: false };
};
const fileL = (k) => (R.file.locked[k] && Array.isArray(R.file.locked[k].ids) ? R.file.locked[k].ids : null);
  const saveD = () => { lset(KD, R.d); lset(KS, R.sent); };
  async function loadFile() {
    let f = null;
    try {
      const r = await fetch('bank/review.json?v=' + Date.now(), { cache: 'no-store' });
      if (r.ok) { f = await r.json(); lset(KF, f); } else if (r.status === 404) { f = {}; lset(KF, f); } // 檔案不存在＝空的
    } catch (e) { f = lget(KF, null); } // 離線讀不到：用上次讀到的
    R.file = norm(f || lget(KF, null));
    const d = lget(KD, null) || {};
    R.d = { a: d.a || {}, l: d.l || {}, w: d.w || {}, o: d.o || {}, u: d.u || {}, m: d.m || {} }; R.sent = lget(KS, {}) || {};
    // 舊版草稿（2026-12-17 前）d.m[mid]、sent['m:'+mid] 是布林：true → 兩項都勾，false → 兩項都沒勾；刪掉已沒有的 multi 草稿
    const cv = (v) => (typeof v === 'boolean' ? { solo: v, illus: v } : v);
    Object.keys(R.d.m).forEach((mid) => { R.d.m[mid] = cv(R.d.m[mid]); });
    Object.keys(R.sent).forEach((k) => { if (k.startsWith('m:')) R.sent[k] = cv(R.sent[k]); else if (k.startsWith('x:')) delete R.sent[k]; });
    // 檔案已經跟上（內容一樣）的草稿與送出記錄就清掉；解鎖編輯到一半的保留
    Object.keys(R.d.a).forEach((id) => { if (J(R.d.a[id]) === J(fileA(id))) { delete R.d.a[id]; delete R.sent['a:' + id]; } });
    Object.keys(R.d.m).forEach((mid) => { if (J(R.d.m[mid]) === J(fileM(mid))) { delete R.d.m[mid]; delete R.sent['m:' + mid]; } });
    Object.keys(R.d.l).forEach((k) => { if (J(R.d.l[k]) === J(fileL(k)) && !R.d.w[k]) { delete R.d.l[k]; delete R.sent['l:' + k]; delete R.d.o[k]; delete R.d.u[k]; delete R.sent['u:' + k]; } });
    saveD();
  }

  /* ---------- 查詢 ---------- */
  // 圖片素材卡（有 mid）：題號 → 素材編號（題號去掉尾端「-xxx」逐段找卡 id，不受提問方式草稿影響）
  let MID = null, MIDN = -1;
  const midOfId = (id) => {
    if (!MID || MIDN !== ED.items.length) { MID = {}; MIDN = ED.items.length; ED.items.forEach((x) => { if (x.src === 'bank' && x.element && x.raw && x.raw.mid) MID[x.id] = x.raw.mid; }); }
    let s = String(id);
    for (;;) { if (MID[s]) return MID[s]; const i = s.lastIndexOf('-'); if (i < 0) return null; s = s.slice(0, i); }
  };
  const matState = (mid) => (mid in R.d.m ? R.d.m[mid] : fileM(mid)); // {solo,illus}
  const matApproved = (mid) => { const v = matState(mid); return !!(v.solo || v.illus); };
  const isApproved = (id) => { const m = midOfId(id); return (!!m && matApproved(m)) || (id in R.d.a ? R.d.a[id] !== null : !!R.file.approved[id]); };
  const lockIds = (k) => (k in R.d.l ? R.d.l[k] : fileL(k));
  const isLocked = (k) => !!lockIds(k);
  const workIds = (k) => R.d.w[k] || null;
  const shownIds = (k) => workIds(k) || lockIds(k) || null;
  const lockedKeys = () => [...new Set(Object.keys(R.file.locked).concat(Object.keys(R.d.l), Object.keys(R.d.w)))].filter((k) => isLocked(k) || workIds(k));
  // 這題在哪個「已綁定、沒在解鎖編輯中」的關卡裡（取消確認要先解鎖該關卡）；沒有＝null
  const lockedRoundOf = (id) => lockedKeys().find((k) => !workIds(k) && (lockIds(k) || []).includes(id)) || null;
  const lockedWhy = (k) => `這題在已綁定的關卡 ${k} 內，要取消確認請先解鎖該關卡`;
  // 這個素材被哪個「已綁定」關卡用到（取消核准要先解鎖）；沒有＝null
  const matLock = (mid) => lockedKeys().find((k) => !workIds(k) && (lockIds(k) || []).some((id) => midOfId(id) === mid)) || null;
  // 這題為什麼不能在題號層級取消確認：關卡鎖定，或它屬於已核准的素材
  const blockWhy = (id) => {
    const lk = lockedRoundOf(id); if (lk) return lockedWhy(lk);
    const m = midOfId(id); return m && matApproved(m) ? `這題屬於已核准的素材 ${m}，要取消請到「圖片」分頁取消核准這張素材` : '';
  };
  const approvedCount = () => unitsAll().filter((u) => isApproved(u.id)).length;

  /* ---------- 待送出的行 ---------- */
  function pendingEntries() {
    const out = [];
    Object.keys(R.d.a).forEach((id) => {
      const k = 'a:' + id, v = R.d.a[id], base = k in R.sent ? R.sent[k] : fileA(id);
      if (J(v) !== J(base)) out.push({ k, v, line: JSON.stringify(v === null ? { unapprove: { id } } : { approve: { id, group: v } }) });
    });
    Object.keys(R.d.m).forEach((mid) => {
      const k = 'm:' + mid, v = R.d.m[mid], base = k in R.sent ? R.sent[k] : fileM(mid);
      if (J(v) !== J(base)) out.push({ k, v, line: JSON.stringify(v.solo || v.illus ? { approveMat: { mid, solo: !!v.solo, illus: !!v.illus } } : { unapproveMat: { mid } }) });
    });
    Object.keys(R.d.l).forEach((key) => {
      const v = R.d.l[key], uk = 'u:' + key, lk = 'l:' + key;
      // 解鎖行：這關這次有解鎖過（或目前是解鎖中）而且還沒送出；一定排在同一關的 lock 行前面
      const remote = lk in R.sent ? !!R.sent[lk] : !!fileL(key); // 檔案或先前送出過 lock，才需要 unlock；只存在草稿的新綁定不用
      if ((R.d.u[key] || v === null) && !(uk in R.sent) && remote) out.push({ k: uk, v: true, line: JSON.stringify({ unlock: { round: key } }) });
      if (v === null) return;
      const base = lk in R.sent ? R.sent[lk] : uk in R.sent ? null : fileL(key); // 解鎖已送出：檔案那邊視為已解鎖
      if (J(v) !== J(base)) out.push({ k: lk, v, line: JSON.stringify({ lock: { round: key, ids: v } }) });
    });
    return out;
  }
  const pendingLines = () => pendingEntries().map((e) => e.line);
  const markSent = (entries) => {
    entries.forEach((e) => {
      R.sent[e.k] = e.v;
      const key = e.k.slice(2);
      if (e.k[0] === 'u') delete R.sent['l:' + key]; // 解鎖送出後，之後的 lock 要和「已解鎖」比
      if (e.k[0] === 'l') { delete R.sent['u:' + key]; delete R.d.u[key]; } // lock 送出：這一輪解鎖結束
    });
    saveD(); fire();
  };

  /* ---------- 變更 ---------- */
  const fire = () => {
    try { ED.saveDraft(true); } catch (e) { /* 更新「儲存（N 項）」 */ }
    document.dispatchEvent(new Event('mr-change'));
  };
  function setApproved(id, on, group) {
    const g = group || (unitOf(id) || {}).g || '';
    if (!on && isApproved(id)) { const why = blockWhy(id); if (why) { ED.toast(why); fire(); return false; } } // 已綁定關卡內、或屬於已核准素材的題目不能取消確認
    if (on) { if (isApproved(id) && R.d.a[id] === undefined) return; R.d.a[id] = g; } else R.d.a[id] = null;
    if (J(R.d.a[id]) === J(fileA(id)) && !('a:' + id in R.sent)) delete R.d.a[id];
    saveD(); fire();
    return true;
  }
  // 素材核准（兩個勾選框 solo、illus）：只在真的有變時寫草稿；回到檔案（或已送出）的值就不留草稿
  function setMat(mid, solo, illus) {
    const v = { solo: !!solo, illus: !!illus }, cur = matState(mid);
    if (J(v) === J(cur)) return true;
    if (!(v.solo || v.illus) && matApproved(mid)) { const lk = matLock(mid); if (lk) { ED.toast(`這張素材在已綁定的關卡 ${lk} 內，要取消核准請先解鎖該關卡`); fire(); return false; } }
    R.d.m[mid] = v;
    const base = 'm:' + mid in R.sent ? R.sent['m:' + mid] : fileM(mid);
    if (J(v) === J(base)) delete R.d.m[mid];
    saveD(); fire();
    return true;
  }
  const unapproved = (ids) => ids.filter((id) => !isApproved(id));
  const blockMsg = (bad) => `有 ${bad.length} 題還沒確認，不能組成關卡：${bad.slice(0, 6).join('、')}${bad.length > 6 ? '…' : ''}。請先到「素材」檢視審完並按「✔ 已確認」。`;
  // 綁定：每一題都要是已確認；回傳 {ok, msg}
  function bind(key, ids) {
    key = String(key || '').trim();
    if (!/^[\w-]+$/.test(key)) return { ok: false, msg: '關卡 key 只能用英文、數字、-、_，例如 g01-r03。' };
    if (!ids.length) return { ok: false, msg: '還沒選任何題目。' };
    const bad = unapproved(ids);
    if (bad.length) return { ok: false, msg: blockMsg(bad) };
    if (isLocked(key) && !workIds(key)) return { ok: false, msg: `${key} 已經綁定了，請到「關卡」檢視按「解鎖（需老大核准）」才能改。` };
    R.d.l[key] = ids.slice(); delete R.d.w[key]; delete R.d.o[key]; delete R.note[key]; // d.u（有解鎖過）保留，輸出 unlock＋lock
    if (J(R.d.l[key]) === J(fileL(key)) && !('l:' + key in R.sent) && !('u:' + key in R.sent)) { delete R.d.l[key]; delete R.d.u[key]; }
    saveD(); fire();
    return { ok: true, msg: `已綁定 ${key}（${ids.length} 題）。` };
  }
  function unlock(key) {
    const ids = lockIds(key); if (!ids) return;
    R.d.o[key] = ids.slice(); R.d.w[key] = ids.slice(); R.d.l[key] = null; R.d.u[key] = true; delete R.note[key];
    saveD(); fire();
  }
  function cancelEdit(key) {
    const o = R.d.o[key]; delete R.d.w[key]; delete R.d.o[key]; delete R.d.u[key]; delete R.note[key];
    if (o) R.d.l[key] = o.slice(); else delete R.d.l[key];
    if (J(R.d.l[key]) === J(fileL(key)) && !('l:' + key in R.sent) && !('u:' + key in R.sent)) delete R.d.l[key];
    saveD(); fire();
  }
  function editWork(key, fn) { const w = workIds(key); if (!w) return; fn(w); saveD(); document.dispatchEvent(new Event('mr-change')); }

  /* ---------- 確認視窗 ---------- */
  let mdl = null;
  function confirmBox(title, html, yes, no) {
    if (!mdl) {
      mdl = document.createElement('div'); mdl.className = 'modal'; mdl.id = 'mr-modal'; mdl.hidden = true;
      mdl.innerHTML = '<div><h3 id="mr-mt"></h3><div class="tip" id="mr-mp"></div><div class="row"><button type="button" id="mr-mno"></button><button type="button" class="primary" id="mr-myes"></button></div></div>';
      document.body.appendChild(mdl);
    }
    $('#mr-mt').textContent = title; $('#mr-mp').innerHTML = html; $('#mr-myes').textContent = yes; $('#mr-mno').textContent = no || '取消'; mdl.hidden = false;
    return new Promise((res) => {
      const done = (v) => { mdl.hidden = true; $('#mr-myes').onclick = $('#mr-mno').onclick = null; res(v); };
      $('#mr-myes').onclick = () => done(true); $('#mr-mno').onclick = () => done(false);
    });
  }

  /* ---------- 整關試播「關卡」檢視的右欄：鎖定列與每題小工具 ---------- */
  const optList = () => unitsAll().filter((u) => isApproved(u.id)).map((u) => `<option value="${esc(u.id)}">`).join('');
  function bannerHTML(r) {
    if (!r) return '';
    const k = r.key, lk = lockIds(k), w = workIds(k), note = R.note[k] ? `<p class="mr-warn">${esc(R.note[k])}</p>` : '';
    const diff = lk && !r.pseudo && J(lk) !== J(r.ids) ? '<p class="tip">試播畫面仍是 rounds.json 目前的內容（綁定的題目不一樣，等命題員更新 rounds.json）。</p>' : '';
    if (w) {
      return `<div class="mr-lock edit"><b>🔓 解鎖編輯中（${w.length} 題）</b><p class="tip">可以調整順序、移除、加入題目；加入的題目必須是已確認的。改完按「重新綁定」才會鎖回去。</p>
        <div class="mr-add"><input id="mr-addin" list="mr-addl" placeholder="輸入已確認的題號，例如 pic-004"><datalist id="mr-addl">${optList()}</datalist><button type="button" class="small" data-mrb="add">加入</button></div>
        <div class="mr-btns"><button type="button" class="primary" data-mrb="rebind">重新綁定</button><button type="button" data-mrb="cancel">放棄修改（鎖回原本）</button></div>${note}</div>`;
    }
    if (lk) return `<div class="mr-lock on"><b>🔒 已綁定（${lk.length} 題${R.file.locked[k] && R.file.locked[k].date && !(k in R.d.l) ? '・' + esc(R.file.locked[k].date) : '・還沒送出'}）</b><p class="tip">題目與順序已鎖定，不能改。要改題請老大核准。</p><div class="mr-btns"><button type="button" data-mrb="unlock">解鎖（需老大核准）</button></div>${diff}${note}</div>`;
    return `<div class="mr-lock"><b>未綁定</b><p class="tip">這關的題目全部「已確認」後，可以綁定（綁定後不動）。</p><div class="mr-btns"><button type="button" data-mrb="bind">綁定這關（${r.ids.length} 題）</button></div>${note}</div>`;
  }
  function cardHTML(id, key, i, n) {
    const ok = isApproved(id), w = workIds(key), lk = ok ? blockWhy(id) : '';
    return `<label class="mr-ok${ok ? ' on' : ''}${lk ? ' dis' : ''}" title="${esc(lk || '審過這題的畫面與效果沒問題')}"><input type="checkbox" data-mrok="${esc(id)}" ${ok ? 'checked' : ''} ${lk ? 'disabled' : ''}> ✔ 已確認</label>` +
      (w ? `<span class="mr-mv"><button type="button" class="small" data-mrmv="${i}" data-d="-1" ${i === 0 ? 'disabled' : ''}>↑</button><button type="button" class="small" data-mrmv="${i}" data-d="1" ${i === n - 1 ? 'disabled' : ''}>↓</button><button type="button" class="small" data-mrrm="${i}">移除</button></span>` : '');
  }
  // 右欄（關卡檢視）事件：鎖定列按鈕、每題已確認、編輯中的排序與移除
  let curRound = () => null;
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-mrb]'); if (!b || !b.closest('#live-side')) return;
    const r = curRound(); if (!r) return; const k = r.key, a = b.dataset.mrb;
    if (a === 'bind') { const x = bind(k, r.ids.slice()); if (!x.ok) R.note[k] = x.msg; ED.toast(x.msg); fire(); return; }
    if (a === 'unlock') {
      const yes = await confirmBox('解鎖「' + k + '」？', '這關已經綁定，題目與順序預設不能改。<br><b>需要老大核准才能解鎖</b>：確定老大已經同意了嗎？<br>解鎖後可以換題、調順序，改完要按「重新綁定」才會再鎖起來。', '老大同意，解鎖');
      if (yes) unlock(k); return;
    }
    if (a === 'cancel') { cancelEdit(k); return; }
    if (a === 'rebind') { const x = bind(k, (workIds(k) || []).slice()); if (!x.ok) { R.note[k] = x.msg; fire(); } ED.toast(x.msg); return; }
    if (a === 'add') {
      const inp = $('#mr-addin'), id = (inp.value || '').trim(); if (!id) return;
      if (!unitOf(id)) { R.note[k] = `題庫裡找不到 ${id}。`; fire(); return; }
      if (!isApproved(id)) { R.note[k] = blockMsg([id]); ED.toast(`${id} 還沒確認，不能加入關卡`); fire(); return; }
      if (workIds(k).includes(id)) { R.note[k] = `${id} 已經在這關裡了。`; fire(); return; }
      delete R.note[k]; editWork(k, (w) => w.push(id));
    }
  });
  document.addEventListener('click', (e) => {
    const m = e.target.closest('[data-mrmv]'), x = e.target.closest('[data-mrrm]'); if (!(m || x) || !(m || x).closest('#live-side')) return;
    const r = curRound(); if (!r) return;
    if (m) { const i = +m.dataset.mrmv, d = +m.dataset.d; editWork(r.key, (w) => { const j = i + d; if (j >= 0 && j < w.length) { const t = w[i]; w[i] = w[j]; w[j] = t; } }); } else editWork(r.key, (w) => w.splice(+x.dataset.mrrm, 1));
  });
  document.addEventListener('change', (e) => {
    const c = e.target.closest && e.target.closest('[data-mrok]'); if (!c) return;
    const id = c.dataset.mrok, lk = !c.checked && isApproved(id) ? blockWhy(id) : '';
    if (lk) { c.checked = true; ED.toast(lk); return; } // 防護：已綁定關卡內的題目不能取消確認
    setApproved(id, c.checked);
  });

  /* ---------- 素材組 ---------- */
  const GROUPS = [{ k: '圖片', sub: '含 LOGO、人物圖' }, { k: '聲音', sub: '歌曲題' }, { k: '影片', sub: '' }, { k: '純文字', sub: '冷知識、無素材' }];
  const TYPEMAP = { 圖片: '圖片', 影片: '影片', 音檔: '聲音' };
  let U = null, UM = null;
  function unitsAll(force) {
    if (U && !force) return U;
    U = []; UM = {};
    ED.items.filter((it) => it.src === 'bank' && !it.done).forEach((it) => {
      let ids = [it.id];
      if (it.element) { try { ids = window.ED_Q.expandElement(Object.assign({}, it.raw, { shows: Object.assign({}, ED.stateOf(it).shows || it.raw.shows) })).map((q) => q.id); } catch (e) { ids = []; } }
      ids.forEach((id) => {
        const ls = ED.matLines(it, { qid: id }) || [], l = ls[0], types = [...new Set(ls.map((x) => TYPEMAP[x.type] || '純文字'))], th = (ED.themes[it.key] || {}).name || it.key || '';
        const u = { id, it, g: l ? TYPEMAP[l.type] || '純文字' : '純文字', use: l ? l.cells[1] : th, off: (ED.stateOf(it).status || (it.raw || {}).status) === 'off', line: l, mixed: types.length > 1 ? types : null };
        U.push(u); UM[id] = u;
      });
    });
    return U;
  }
  const unitOf = (id) => { unitsAll(); return UM[id] || null; };
  function labelOf(u) {
    const it = u.it; if (!it) return '';
    if (it.element) return ED.qLabel(u.id, it);
    const t = ED.textOf((it.raw || {}).question).replace(/\s+/g, ' ').trim();
    return t ? (t.length > 24 ? t.slice(0, 24) + '…' : t) : it.label;
  }

  /* ---------- 「素材」檢視 ---------- */
  const M = { active: false, g: '圖片', use: null, list: [], i: -1, open: {}, sel: [], playing: false, phase: '', t0: 0, el: 0, tm: 0, tries: 0, qSec: 4, aSec: 3, tpl: '', msg: '', ready: false, n: 0 };
  const KMU = 'chill-editor-mat-sel';
  const listOf = (g, use) => {
    const all = unitsAll().filter((u) => u.g === g), uses = [...new Set(all.map((u) => u.use))];
    return uses.flatMap((x) => (use == null || use === x ? all.filter((u) => u.use === x) : []));
  };
  const groupMeta = (g) => GROUPS.find((x) => x.k === g) || { k: g, sub: '' };
  function selLabel() { return `${M.g}${M.use != null ? '／' + M.use : ''}`; }
  function renderList() {
    const all = unitsAll();
    $('#live-list').innerHTML = GROUPS.map((G) => {
      const us = all.filter((u) => u.g === G.k), uses = [...new Set(us.map((u) => u.use))], ok = us.filter((u) => isApproved(u.id)).length;
      const open = !!M.open[G.k], on = M.g === G.k && M.use == null;
      return `<button type="button" class="mr-h${on ? ' on' : ''}" data-mrg="${esc(G.k)}"><span class="ar">${open ? '▾' : '▸'}</span><span class="nm">${esc(G.k)}<small>${esc(G.sub)}</small></span><span class="cnt" title="已確認／全部">${ok}/${us.length}</span></button>` +
        (open ? uses.map((x) => {
          const xs = us.filter((u) => u.use === x), xo = xs.filter((u) => isApproved(u.id)).length, uo = !!M.open[G.k + '|' + x], uon = M.g === G.k && M.use === x;
          return `<button type="button" class="mr-h use${uon ? ' on' : ''}" data-mrg="${esc(G.k)}" data-mru="${esc(x)}"><span class="ar">${uo ? '▾' : '▸'}</span><span class="nm">${esc(x)}</span><span class="cnt">${xo}/${xs.length}</span></button>` +
            (uo ? xs.map((u) => `<div class="item mrq${u.id === curId() ? ' on' : ''}${u.off ? ' off' : ''}" data-mrq="${esc(u.id)}" data-g="${esc(G.k)}" data-u="${esc(x)}" role="button" tabindex="0"><input type="checkbox" data-mrsel="${esc(u.id)}" ${M.sel.includes(u.id) ? 'checked' : ''} title="勾選要組成關卡的題目（只能選已確認的）"><small>${esc(u.id)}</small><span class="lb">${esc(labelOf(u))}</span>${u.off ? '<em class="mr-off">停用</em>' : ''}${u.mixed ? `<em class="mr-mix" title="${esc('混合素材：' + u.mixed.join('、') + '（歸在第一個素材「' + u.g + '」）')}">混合</em>` : ''}<span class="mr-mk${isApproved(u.id) ? ' on' : ''}">${isApproved(u.id) ? '✔' : '○'}</span></div>`).join('') : '');
        }).join('') : '');
    }).join('');
  }
  const curId = () => (M.i >= 0 && M.list[M.i] ? M.list[M.i].id : null);
  function renderLbar() { /* 上方切換列由 editor-live.js 畫 */ }
  function renderStage() {
    const G = groupMeta(M.g);
    $('#live-bar').innerHTML = `<h2 id="mr-title"></h2><small class="tip" id="mr-sub"></small>`;
    $('#live-stage').innerHTML = `<div class="lv-ctl mr-ctl">
        <button type="button" class="primary" id="mr-play" data-mr="play">▶ 連續試播整組</button>
        <button type="button" data-mr="prev">◀ 上一題</button><button type="button" data-mr="next">下一題 ▶</button>
        <select id="mr-jump" title="跳到某一題" aria-label="跳題"></select>
        <button type="button" data-mr="reveal" title="公布這題的答案">公布答案</button>
        <button type="button" data-mr="fs">⛶ 全螢幕</button>
      </div>
      <div class="lv-ctl mr-ctl2">
        <label>題目停留 <select id="mr-qs">${[2, 4, 6, 10].map((s) => `<option value="${s}"${s === M.qSec ? ' selected' : ''}>${s} 秒</option>`).join('')}</select></label>
        <label>公布停留 <select id="mr-as">${[1, 3, 5].map((s) => `<option value="${s}"${s === M.aSec ? ' selected' : ''}>${s} 秒</option>`).join('')}</select></label>
        <button type="button" id="mr-okcur" data-mr="okcur">✔ 這題已確認</button>
        <button type="button" data-mr="okall" id="mr-okall">這組全部確認</button>
        <span class="lv-st" id="mr-st"></span>
      </div>
      <div class="lv-frame" id="mr-frame"><iframe id="mr-if" title="素材組連續試播" allow="autoplay; fullscreen"></iframe><div class="mr-tag" id="mr-tag" hidden></div></div>
      <p class="tip">先選左邊的素材組（或展開後選用途、單一題目），按「▶ 連續試播整組」：每題先顯示題目，停留後自動公布答案，再換下一題。畫面角落會標示「題號・版型」，方便對照效果是否一致。</p>`;
    fillJump(); updateCtl(); setTitle();
    void G;
  }
  function setTitle() {
    const G = groupMeta(M.g), ok = M.list.filter((u) => isApproved(u.id)).length;
    $('#mr-title') && ($('#mr-title').textContent = `素材組：${selLabel()}`);
    $('#mr-sub') && ($('#mr-sub').textContent = `${G.sub ? G.sub + '・' : ''}${M.list.length} 題・已確認 ${ok} 題`);
  }
  function fillJump() {
    const s = $('#mr-jump'); if (!s) return;
    s.innerHTML = '<option value="-1">跳到第…題</option>' + M.list.map((u, i) => `<option value="${i}">${i + 1}. ${esc(u.id)} ${esc(labelOf(u))}</option>`).join('');
    s.value = String(M.i);
  }
  function updateCtl() {
    const p = $('#mr-play'); if (!p) return;
    p.textContent = M.playing ? '⏸ 暫停' : M.phase === 'done' ? '▶ 重新連續試播' : M.i >= 0 && M.phase ? '▶ 繼續' : '▶ 連續試播整組';
    const id = curId(), ok = id && isApproved(id), b = $('#mr-okcur');
    b.textContent = ok ? '✔ 這題已確認（再按取消）' : '✔ 這題已確認'; b.classList.toggle('okon', !!ok); const lkr = ok ? blockWhy(id) : ''; b.disabled = !id || !!lkr; b.title = lkr;
    const s = $('#mr-jump'); if (s && s.value !== String(M.i)) s.value = String(M.i);
    $('#mr-okall').disabled = !M.list.length;
    const st = $('#mr-st');
    if (st) st.textContent = !M.list.length ? '這組沒有題目' : M.i < 0 ? `共 ${M.list.length} 題，還沒開始` : `第 ${M.i + 1}／${M.list.length} 題・${M.msg || (M.phase === 'load' ? '載入中…' : M.phase === 'a' ? '公布答案' : '題目')}${M.playing ? '' : '（已暫停）'}`;
  }
  function renderSide() {
    const id = curId(), u = id && unitOf(id), box = $('#live-side'); if (!box) return;
    const sel = M.sel;
    box.innerHTML = `<h3>目前這題</h3>` + (u ? `<div class="lvq mrcard${isApproved(id) ? ' has' : ''}" data-q="${esc(id)}">
        <div class="lvq-h"><b class="sn">${M.i + 1}</b><small>${esc(id)}</small><span class="lb" title="${esc(labelOf(u))}">${esc(labelOf(u))}</span></div>
        ${u.line ? ED.matLineOf(u.line) : '<em class="mt">純文字／無素材</em>'}
        <div class="lvq-f">${(() => { const lk = isApproved(id) ? blockWhy(id) : ''; return `<label class="mr-ok${isApproved(id) ? ' on' : ''}${lk ? ' dis' : ''}" title="${esc(lk || '審過這題的畫面與效果沒問題')}"><input type="checkbox" data-mrok="${esc(id)}" ${isApproved(id) ? 'checked' : ''} ${lk ? 'disabled' : ''}> ✔ 已確認</label>`; })()}<button type="button" class="small" data-mredit="${esc(id)}" title="切到素材編輯並打開這一題">素材編輯 →</button><small class="${pendingEntries().some((e) => e.k === 'a:' + id) ? 'pend' : ''}">${pendingEntries().some((e) => e.k === 'a:' + id) ? '未送出' : isApproved(id) ? '已確認' : ''}</small></div></div>` : '<p class="tip">按「▶ 連續試播整組」或點左邊的題目。</p>') +
      `<h3 style="margin-top:14px">綁定成關卡</h3>
      <p class="tip">在左邊題目前面打勾（只能勾已確認的），再填關卡 key 按「綁定成關卡」。綁定後這關就鎖住，要改題需要老大核准解鎖。</p>
      <div class="mr-sel" id="mr-sel">${sel.length ? sel.map((x, i) => `<span class="mr-chip"><b>${i + 1}</b>${esc(x)}<button type="button" data-mrunsel="${esc(x)}" aria-label="移除">×</button></span>`).join('') : '<small class="tip">還沒勾選題目</small>'}</div>
      <div class="mr-add"><input id="mr-key" list="mr-keys" placeholder="關卡 key，例如 g01-r03"><datalist id="mr-keys">${ED.rounds.concat(ED.freeRounds).map((r) => `<option value="${esc(r.key)}">`).join('')}</datalist><button type="button" class="primary" data-mrbindsel="1">綁定成關卡</button></div>
      <p class="mr-warn" id="mr-bmsg" ${M.bmsg ? '' : 'hidden'}>${esc(M.bmsg || '')}</p>`;
  }
  function refresh(opts) {
    if (!M.active) return;
    opts = opts || {};
    const sc = $('#live-list').scrollTop;
    renderList(); $('#live-list').scrollTop = sc;
    setTitle(); updateCtl();
    if (!opts.keepSide || !$('#mr-key')) { const k = $('#mr-key') ? $('#mr-key').value : ''; renderSide(); if (k && $('#mr-key')) $('#mr-key').value = k; }
  }

  /* ---------- 連續試播 ---------- */
  function frame() { return $('#mr-if'); }
  function stopTimer() { clearInterval(M.tm); M.tm = 0; }
  function stop() {
    stopTimer(); M.playing = false; M.active = false;
    const f = frame(); if (f) { try { f.contentWindow.QUIZ.stopMedia(); } catch (e) { /* 略過 */ } f.src = 'about:blank'; }
  }
  function load(i) {
    if (i < 0 || i >= M.list.length) return;
    M.i = i; M.phase = 'load'; M.t0 = Date.now(); M.el = 0; M.tries = 0; M.msg = ''; M.tpl = ''; M.ready = false;
    const f = frame(); if (!f) return;
    f.src = `index.html?preview=${encodeURIComponent(M.list[i].id)}&t=${Date.now()}`;
    $('#mr-tag').hidden = false; $('#mr-tag').textContent = `${M.list[i].id}・載入中`;
    stopTimer(); M.tm = setInterval(tick, 200);
    refresh({ keepSide: false }); const s = $('#mr-jump'); if (s) s.value = String(i);
    const row = document.querySelector(`#live-list [data-mrq="${CSS.escape(M.list[i].id)}"]`); if (row) row.scrollIntoView({ block: 'nearest' });
  }
  function stageOf() {
    const f = frame(); if (!f) return null;
    try { const w = f.contentWindow, d = f.contentDocument; if (!d || !w.location || !/preview=/.test(w.location.search)) return null; const st = d.getElementById('stage'); return st ? { d, st } : null; } catch (e) { return null; }
  }
  function post(a) { const f = frame(); if (f && f.contentWindow) f.contentWindow.postMessage({ chillPreview: a }, location.origin); }
  function tick() {
    if (!M.active) return stopTimer();
    const now = Date.now(), s = stageOf();
    if (M.phase === 'load') {
      const q = s && s.st.dataset.screen === 'q' && s.d.querySelector('[data-tpl]');
      if (q) {
        M.tpl = q.dataset.tpl; M.ready = true; M.phase = 'q'; M.t0 = now; M.el = 0; M.msg = '';
        $('#mr-tag').textContent = `${M.list[M.i].id}・版型 ${M.tpl}`; updateCtl();
      } else if (now - M.t0 > 12000) { M.msg = '這題畫面載入失敗，跳過'; updateCtl(); if (M.playing) return step(1); M.phase = 'q'; M.t0 = now; }
      return;
    }
    if (s) { const q = s.d.querySelector('[data-tpl]'); if (q && q.dataset.tpl !== M.tpl) { M.tpl = q.dataset.tpl; $('#mr-tag').textContent = `${M.list[M.i].id}・版型 ${M.tpl}`; } }
    const rev = s && s.st.classList.contains('is-revealed');
    if (M.phase === 'q' && rev) { M.phase = 'a'; M.t0 = now; M.el = 0; updateCtl(); }
    if (!M.playing) return;
    const spent = now - M.t0;
    if (M.phase === 'q' && spent >= M.qSec * 1000) { post('next'); M.phase = 'a'; M.t0 = now; M.tries = 1; updateCtl(); }
    else if (M.phase === 'a') {
      if (!rev && M.tries < 3 && spent > 1200) { post('next'); M.tries++; M.t0 = now; return; }
      if (spent >= M.aSec * 1000) step(1);
    }
  }
  function step(d) {
    const j = M.i + d;
    if (j < 0) { M.msg = '已經是第一題'; updateCtl(); return; }
    if (j >= M.list.length) { M.playing = false; stopTimer(); M.msg = '整組播完了'; M.phase = 'done'; updateCtl(); return; }
    load(j);
  }
  function play() {
    if (!M.list.length) return;
    if (M.playing) { M.playing = false; M.el = Date.now() - M.t0; updateCtl(); return; }
    M.playing = true;
    if (M.i < 0 || M.phase === 'done') load(M.i < 0 || M.phase === 'done' ? 0 : M.i); else { M.t0 = Date.now() - (M.el || 0); updateCtl(); }
  }
  function select(g, use, qid) {
    const was = selLabel(); M.g = g; M.use = use == null ? null : use;
    if (selLabel() !== was || !M.list.length) {
      M.list = listOf(M.g, M.use); M.i = -1; M.phase = ''; M.playing = false; M.msg = ''; stopTimer();
      const f = frame(); if (f) f.src = 'about:blank'; const t = $('#mr-tag'); if (t) t.hidden = true;
      fillJump();
    }
    if (qid) { const i = M.list.findIndex((u) => u.id === qid); if (i >= 0) { M.playing = false; load(i); } }
    refresh();
  }
  function open() {
    M.active = true; unitsAll(true);
    if (!M.open[M.g]) M.open[M.g] = true;
    M.list = listOf(M.g, M.use); M.i = -1; M.phase = ''; M.playing = false; M.msg = '';
    renderStage(); renderList(); renderSide();
  }

  /* ---------- 事件（只在「素材」檢視生效） ---------- */
  $('#live-list').addEventListener('click', (e) => {
    if (!M.active) return;
    const cb = e.target.closest('[data-mrsel]');
    if (cb) {
      const id = cb.dataset.mrsel;
      if (cb.checked) {
        if (!isApproved(id)) { cb.checked = false; M.bmsg = blockMsg([id]); ED.toast(`${id} 還沒確認，不能選進關卡`); renderSide(); return; }
        if (!M.sel.includes(id)) M.sel.push(id); M.bmsg = '';
      } else M.sel = M.sel.filter((x) => x !== id);
      renderSide(); return;
    }
    const h = e.target.closest('.mr-h');
    if (h) {
      const g = h.dataset.mrg, use = h.dataset.mru, k = use != null ? g + '|' + use : g;
      M.open[k] = !M.open[k]; select(g, use != null ? use : null); return;
    }
    const q = e.target.closest('[data-mrq]');
    if (q) { select(q.dataset.g, q.dataset.u, q.dataset.mrq); }
  });
  $('#live-stage').addEventListener('click', (e) => {
    if (!M.active) return;
    const b = e.target.closest('[data-mr]'); if (!b) return; const a = b.dataset.mr;
    if (a === 'play') play();
    else if (a === 'prev') { if (M.i < 0) load(0); else step(-1); }
    else if (a === 'next') { if (M.i < 0) load(0); else step(1); }
    else if (a === 'reveal') { post('next'); }
    else if (a === 'fs') { const fr = $('#mr-frame'); if (fr && fr.requestFullscreen) fr.requestFullscreen(); }
    else if (a === 'okcur') { const id = curId(); if (id) setApproved(id, !isApproved(id)); }
    else if (a === 'okall') {
      const todo = M.list.filter((u) => !u.off && !isApproved(u.id));
      todo.forEach((u) => { R.d.a[u.id] = u.g; if (J(R.d.a[u.id]) === J(fileA(u.id)) && !('a:' + u.id in R.sent)) delete R.d.a[u.id]; });
      saveD(); fire(); ED.toast(todo.length ? `「${selLabel()}」已確認 ${todo.length} 題（停用的題目不算）` : '這組沒有需要確認的題目了');
    }
  });
  $('#live-stage').addEventListener('change', (e) => {
    if (!M.active) return;
    if (e.target.id === 'mr-jump') { const i = +e.target.value; if (i >= 0) load(i); }
    else if (e.target.id === 'mr-qs') M.qSec = +e.target.value;
    else if (e.target.id === 'mr-as') M.aSec = +e.target.value;
  });
  $('#live-side').addEventListener('click', (e) => {
    if (!M.active) return;
    const ed = e.target.closest('[data-mredit]'); if (ed) { ED.goEdit(ed.dataset.mredit); return; }
    const un = e.target.closest('[data-mrunsel]'); if (un) { M.sel = M.sel.filter((x) => x !== un.dataset.mrunsel); renderSide(); refresh({ keepSide: true }); return; }
    if (e.target.closest('[data-mrbindsel]')) {
      const key = ($('#mr-key').value || '').trim(), x = bind(key, M.sel.slice());
      M.bmsg = x.ok ? '' : x.msg; ED.toast(x.msg);
      if (x.ok) { M.sel = []; }
      renderSide(); if (!x.ok) $('#mr-key').value = key; refresh({ keepSide: true });
    }
  });
  document.addEventListener('mr-change', () => { if (M.active) { refresh(); } });

  /* ---------- 輸出到【編輯結果】、儲存數量 ---------- */
  let armed = null;
  const cp = $('#copy');
  cp.addEventListener('click', () => {
    const ents = pendingEntries(); if (!ents.length) { armed = null; return; }
    const out = $('#out'), lines = ents.map((x) => x.line);
    const m = /^【編輯結果】共 (\d+) 項\n/.exec(out.value);
    if (m) out.value = `【編輯結果】共 ${+m[1] + lines.length} 項\n${out.value.slice(m[0].length)}\n${lines.join('\n')}`;
    else {
      out.value = `【編輯結果】共 ${lines.length} 項\n${lines.join('\n')}`;
      $('#out-title').textContent = '儲存：修改結果'; $('#msg').textContent = '請選擇：只複製，或複製後前往 Claude 的對話。'; $('#m-copy').hidden = $('#m-go').hidden = false;
    }
    armed = { entries: ents, text: out.value };
  });
  ['#m-copy', '#m-go'].forEach((s) => $(s).addEventListener('click', () => setTimeout(() => {
    if (!armed || $('#out').value !== armed.text || !/^✓/.test($('#msg').textContent)) return;
    markSent(armed.entries); armed = null;
  }, 400)));
  // 「清除所有修改」：連同已確認／綁定的草稿一起清（要按兩次才會真的清）
  let wasArmed = false;
  $('#clearall').addEventListener('click', () => { wasArmed = !!$('#clearall').dataset.armed; }, true);
  $('#clearall').addEventListener('click', () => { if (wasArmed && !$('#clearall').dataset.armed) { R.d = { a: {}, l: {}, w: {}, o: {}, u: {}, m: {} }; R.sent = {}; R.note = {}; saveD(); fire(); } wasArmed = false; });
  /* ---------- 對外 ---------- */
  ED.extraPending = () => pendingEntries().length; // editor.js 的 updateStatus／beforeunload 用：待送出的確認／綁定
  ED.mr = {
    isApproved, setApproved, matApproved, matState, setMat, matLock, midOfId, lockIds, isLocked, workIds, shownIds, lockedKeys, pendingLines, pendingEntries, bind, unlock, cancelEdit, bannerHTML, cardHTML, unitOf, unitsAll, approvedCount,
    pseudo: (k) => { const ids = shownIds(k); return ids ? { key: k, name: `${k}（新綁定）`, ids: ids.slice(), pseudo: true } : null; },
    setCurRound: (fn) => { curRound = fn; },
    mat: { open, stop, renderList, active: () => M.active, refresh, state: M }
  };

  // 開編輯頁時一起讀 bank/review.json（網址加 ?v=時間；不存在＝空的）
  const start0 = ED.start;
  ED.start = async () => { const p = loadFile(); await start0(); await p; unitsAll(true); ED.saveDraft(true); document.dispatchEvent(new Event('mr-change')); };
})();
