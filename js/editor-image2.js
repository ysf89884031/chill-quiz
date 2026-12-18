/* 題庫編輯頁：圖片分頁新版畫面（2026-12-12 老大決定的新設計；已是預設；網址加 ?img=1 可退回舊畫面 js/editor-image.js（非素材卡仍沿用舊畫面））
   只換「畫面層」：左欄清單（單一清單，依名稱分組、種類兩層摺疊）、中欄（只剩放大起點一個框）、右欄（名稱三格、單選提問方式與展示方式…）。
   F-14（2026-12-13）：核准改以素材（mid）為單位；使用狀態（唯讀、由 bank/rounds.json 自動算，不存檔）；多處使用警告與「允許用在多題」。
   本檔的模組層級狀態只有：filter／fAp／fUse（左欄篩選，畫面狀態）、viewing／prodNext（產品圖檢視）、USE（rounds.json 算出的使用處索引，唯讀快取）、
   it／st／zb／sel／preview／drag／lastUid／usingOld（中右欄目前這張卡）；都不寫入草稿，不會造成假改動。
   儲存、匯出【編輯結果】、review.json 核准、diff 比對等資料層一律沿用 js/editor.js、js/editor-review.js 的函式。
   最高原則：不可以有假改動。只有老大真的動了某一欄，才寫那一欄；開卡、切卡、點開關再點回來都不會多出改動。
   - shows（提問方式、展示方式）：只動被點的那幾個 key，點回原本的有效值就把 key 還原成原本的樣子（原本沒有就刪掉）
   - fxBoxes.zoom：只動「這張卡的那一個答案」對應的 key，框回到預設位置（原本沒設定時）就刪掉 key
   - name（新欄位）：自動產生的名稱只在畫面上顯示；老大按「確認名稱」或改字才寫入
   - tags：加入再移除、移除再加入，回到原本的集合就還原成原本的順序
   舊資料（多種提問、多種展示、滑動、人物框、蓋住框、猜台詞…）原樣保留，編輯頁不改也不匯出。 */
(function () {
  'use strict';
  if (!window.ED || !ED.panes || !ED.panes.image) return;
  const { $, esc, clone } = ED;
  const OLD = ED.panes.image; // 舊畫面：非素材卡的圖片題、新上傳的圖片照舊用它
  const J = (v) => JSON.stringify(v === undefined ? null : v);
  const same = (a, b) => J(a) === J(b);

  /* ---------- 規格（容易調整的地方集中在這裡） ---------- */
  const KIND_OF = { 動畫人物: '人物', 真人: '人物', 動畫場景: '場景', 標誌: '商標' }; // 圖片類型 → 名稱第 2 段（種類）
  const { KINDS, NMF, hasName, splitName, joinName, showName } = ED.nameHelp; // 名稱三格的共用做法在 js/editor-image.js（舊畫面也用）
  const KIND_ASK = { 人物: '猜人物', 場景: '猜作品', 商標: '猜品牌', 產品圖: '猜品牌' }; // 種類 → 預設提問方式
  const GROUP_OF = { 標誌: 'logo', 真人: '真人' }; // 圖片類型 → 名稱第 1 段（其他用作品名）
  const RESERVED_GROUP = ['logo', '真人'];
  const ASK_BTNS = ['猜人物', '猜作品', '猜品牌']; // 提問方式按鈕（猜台詞、猜地點併入主體；猜招式、猜物品已移除）
  const BUILTIN = ['猜人物', '猜作品', '猜台詞', '猜招式', '猜品牌', '猜物品', '猜地點'];
  const DEF = { 猜人物: ['放大拉遠', '馬賽克', '遮罩'], 猜作品: ['滑動', '馬賽克'], 猜台詞: ['遮罩'], 猜招式: ['放大拉遠', '馬賽克'], 猜品牌: ['馬賽克', '轉向'], 猜物品: ['放大拉遠'], 猜地點: ['滑動', '馬賽克'] };
  const ONLY = { 猜台詞: ['遮罩', '馬賽克', '滑動'] };
  const SEL_SHOWS = ['放大拉遠', '馬賽克', '遮罩', '轉向']; // 展示方式按鈕（不再有滑動）
  const SHOW_TIP = { 放大拉遠: '從範圍放大→拉遠', 馬賽克: '格子模糊→清楚', 遮罩: '色塊逐步掀開', 轉向: '顛倒→轉正' };
  const TAG_FIELDS = [['作品', ['作品']], ['人物', ['人物']], ['類型', ['類型', '知識主題', '活動', '品牌', '場景', '招式', '年代', '語言／地區']]];
  const FILTERS = [['all', '全部'], ['pend', '待確認'], ['fix', '需要修圖'], ['new', '新上傳']];
  const AP_F = [['wait', '待審'], ['ok', '已核准']]; // 核准篩選（可和使用篩選、上面那排組合）
  const USE_F = [['none', '未使用'], ['used', '已使用'], ['multi', '多處使用']]; // 使用篩選；多處使用＝使用處 ≥2（只警告、不能解除）
  const FK = 'chill-editor-img2-filter', SK = 'chill-editor-sections';

  /* ---------- 名稱：分組｜種類｜主體 ---------- */
  const short = (w) => String(w || '').replace(/疾風傳$/, ''); // 作品簡稱直接統一
  const pnames = (s) => (s.people || []).map((p) => String(p.name || '').trim()).filter(Boolean);
  const brandZh = (s) => ED.splitBrand(s.brand)[0];
  // 自動產生：分組＝作品（標誌題 logo、真人 真人）；種類由圖片類型推；主體＝人物名（多位用＋）、品牌名、場景名
  const autoParts = (s) => {
    const t = s.imgType || '';
    const g = GROUP_OF[t] || short(s.work), k = KIND_OF[t] || '';
    const ppl = pnames(s).join('＋');
    const sub = t === '標誌' ? brandZh(s) : t === '動畫場景' ? s.place || ppl : ppl || s.place || brandZh(s);
    return [g || '', k, sub || ''];
  };
  const partsOf = (s) => (hasName(s) ? splitName(s.name) : autoParts(s));

  /* ---------- 查詢：核准、鎖定、待確認、修圖 ---------- */
  const unitCache = new Map();
  const unitIds = (x) => {
    if (!x.element) return x.src === 'bank' ? [x.id] : [];
    const s = x === ED.cur && ED.state ? ED.state : ED.stateOf(x), k = x.uid + J(s.shows);
    if (!unitCache.has(k)) {
      let ids = [];
      try { ids = window.ED_Q.expandElement(Object.assign({}, x.raw, { shows: Object.assign({}, s.shows || x.raw.shows) })).map((q) => q.id); } catch (e) { ids = []; }
      unitCache.set(k, ids);
    }
    return unitCache.get(k);
  };
  const mr = () => ED.mr || null;
  const midOf = (x) => (x.element && x.raw && x.raw.mid) || '';
  // 有 mid 的素材卡：核准以素材為單位（換提問方式不影響）；沒有 mid 的卡維持舊的題號核准
  const isApproved = (x) => { const m = midOf(x); if (m) return !!mr() && mr().matApproved(m); const ids = unitIds(x); return !!mr() && ids.length > 0 && ids.every((id) => mr().isApproved(id)); };
  /* ---------- 使用狀態：由 bank/rounds.json 算（唯讀、不存檔） ----------
     使用處＝（題組，關卡）各 1 處；不屬於任何題組的關卡（獨立關卡）各 1 處；同一處裡一張卡展開的多題只算一次；示範關（rounds.json 的 demo）不算使用處 */
  const IMG_MID_FIELD = ED.IMG_MID_FIELD; // 題目用素材當插圖時記在 question.<欄位>（欄位名集中在 js/editor.js 的 ED.IMG_MID_FIELD）
  const illusMid = (raw) => (raw && raw.question && typeof raw.question === 'object' && raw.question[IMG_MID_FIELD]) || '';
  let USE = null, USEN = '';
  const useIndex = () => {
    const sig = [ED.items.length, ED.items.map((x) => illusMid(x.raw)).filter(Boolean).join('+'), ED.rounds.length, ED.freeRounds.length, ED.groups.length].join(':');
    if (USE && USEN === sig) return USE;
    USE = {}; USEN = sig;
    const cards = {}, cardOfMid = {}, qIll = {}; ED.items.forEach((x) => { if (x.src === 'bank' && midOf(x)) { cards[x.id] = true; cardOfMid[midOf(x)] = x.id; } else if (x.src === 'bank' && !x.element && illusMid(x.raw)) qIll[x.id] = illusMid(x.raw); });
    const cardOf = (id) => { let q = String(id); for (;;) { if (cards[q]) return q; const i = q.lastIndexOf('-'); if (i < 0) return null; q = q.slice(0, i); } };
    ED.rounds.concat(ED.freeRounds).forEach((r) => {
      if (r.demo || r.key === 'demo') return; // 示範關不算使用處
      const gs = ED.groups.filter((g) => g.rounds.includes(r.key)), places = gs.length ? gs.map((g) => ({ k: g.key, n: g.name || g.key })) : [{ k: '', n: '獨立關卡' }];
      r.ids.forEach((id) => {
        const c = cardOf(id), ic = qIll[id] ? cardOfMid[qIll[id]] : null; // ic：這題用素材當插圖，也算該素材一處使用
        if (c) places.forEach((pl) => { const a = (USE[c] = USE[c] || []); let e = a.find((y) => y.pl.k === pl.k && y.r === r); if (!e) a.push((e = { pl, r, ids: [] })); if (!e.ids.includes(id)) e.ids.push(id); });
        if (ic && ic !== c) places.forEach((pl) => { const a = (USE[ic] = USE[ic] || []); let e = a.find((y) => y.pl.k === pl.k && y.r === r); if (!e) a.push((e = { pl, r, ids: [], ill: true })); if (!e.ids.includes(id)) e.ids.push(id); });
      });
    });
    return USE;
  };
  const usageOf = (x) => (midOf(x) ? useIndex()[x.id] || [] : []);
  const lockedRound = (id) => mr() && mr().lockedKeys().find((k) => !mr().workIds(k) && (mr().lockIds(k) || []).includes(id));
  const lockOf = (x) => unitIds(x).map(lockedRound).find(Boolean) || null;
  const cfTarget = (c) => { const t = c.target || c.id; return ED.items.find((x) => x.id === t || x.uid === t || (x.src === 'inbox' && x.file === t)); };
  const marked = (x, s) => !!(s.pending) || ED.rcHas(x) || ED.confirms.some((c) => !c.repair && cfTarget(c) === x && !((ED.draft['confirm:' + c.id] || {}).confirm));
  const repairOf = (x) => ED.confirms.some((c) => c.repair && cfTarget(c) === x);
  const seriesOf = (x) => ED.roundsOf(x).some((h) => h.r.series);

  /* ================= 左欄 ================= */
  let filter = ED.store.get(FK, 'all');
  if (!FILTERS.some((f) => f[0] === filter)) filter = 'all';
  const infoOf = (x) => {
    const s = x === ED.cur && ED.state ? ED.state : ED.stateOf(x);
    const named = x.element || hasName(s); // 舊格式題、新上傳圖片：老大填過名稱才有分組；沒填維持「（未分組）」與原標題
    const p = named ? partsOf(s) : ['', '', ''];
    const mid = midOf(x), n = mid ? usageOf(x).length : 0, ms = mid && mr() ? mr().matState(mid) : { solo: false, illus: false };
    return { it: x, s, p, label: named ? showName(p, x.label) : x.label, named, auto: x.element && !hasName(s), approved: x.element || x.src === 'bank' ? isApproved(x) : false,
      pend: marked(x, s), fix: repairOf(x) || (!x.element && ED.hasCoverRegion(s)), ser: x.src === 'bank' && seriesOf(x), neu: !!x.element && !isApproved(x) && unitIds(x).length === 0, off: s.status === 'off', mid, n, solo: !!ms.solo, illus: !!ms.illus, warn: n >= 2 };
  };
  let curSec = null; // 目前開著的卡上次所在的第二層分區 id
  let fAp = '', fUse = ''; // 核准、使用篩選（畫面狀態，不存檔）
  const matchFilter = (r) => (filter === 'all' || (filter === 'pend' && r.pend) || (filter === 'fix' && r.fix) || (filter === 'new' && r.neu))
    && (!fAp || (fAp === 'wait' ? !r.approved : r.approved))
    && (!fUse || (!!r.mid && (fUse === 'none' ? r.n === 0 : fUse === 'used' ? r.n >= 1 : r.warn)));
  // 上方分頁標籤的圖片「待確認」數：和左欄「待確認」篩選同算法（按卡片數）
  ED.imgPendCount = () => ED.items.filter((x) => x.tab === 'image' && x.src !== 'inbox' && x.element).filter((x) => marked(x, x === ED.cur && ED.state ? ED.state : ED.stateOf(x))).length;
  ED.imgList = () => {
    ED.view = 'edit'; // 新版沒有「提問 × 展示開關表」，不進實際畫面檢視
    const rows = ED.items.filter((x) => x.tab === 'image' && x.src !== 'inbox' && x.element).map(infoOf); // 舊格式題（沒有素材編號）不再列；inbox 新上傳的圖不再列（一進來就是素材卡）；新上傳＝還沒核准、提問方式全關的素材卡
    const cnt = { all: rows.length, pend: rows.filter((r) => r.pend).length, fix: rows.filter((r) => r.fix).length, new: rows.filter((r) => r.neu).length };
    const cAp = { wait: rows.filter((r) => !r.approved).length, ok: rows.filter((r) => r.approved).length };
    const cUse = { none: rows.filter((r) => r.mid && r.n === 0).length, used: rows.filter((r) => r.mid && r.n >= 1).length, multi: rows.filter((r) => r.warn).length };
    const bar = $('#lbar'); bar.dataset.tab = 'img2'; bar.dataset.by = ''; bar.dataset.cf = '';
    const btn = (a, k, n, c, on, cls) => `<button type="button" data-${a}="${k}" class="${cls || ''}${on ? ' on' : ''}">${n}<small>${c}</small></button>`;
    bar.innerHTML = ED.rcBtnHTML('image') + `<div class="i2f" id="i2f">${FILTERS.map(([k, n]) => btn('i2f', k, n, cnt[k], k === filter && (k !== 'all' || (!fAp && !fUse)))).join('')}</div>`
      + `<div class="i2f i2f2" id="i2fa"><b>核准</b>${AP_F.map(([k, n]) => btn('i2a', k, n, cAp[k], k === fAp)).join('')}</div>`
      + `<div class="i2f i2f2" id="i2fu"><b>使用</b>${USE_F.map(([k, n]) => btn('i2u', k, n, cUse[k], k === fUse, k === 'multi' ? 'hot' + (cUse.multi ? ' has' : '') : '')).join('')}</div>`;
    // 同名時名稱後面加小字素材編號（沒有素材編號就加「同名 n」）
    // 列上名稱＝「作品｜名稱｜展示方式」（只改左欄顯示，不改存檔的 name）；沒有展示方式就只顯示前兩段
    const showOf = (r) => { try { const x = r.it, A = ED.openAsks(x, r.s).filter((a) => BUILTIN.includes(a))[0]; return A ? ED.onShows(x, r.s, A).find((v) => SEL_SHOWS.includes(v)) || '' : ''; } catch (e) { return ''; } };
    const dispName = (r) => (r.named ? [r.p[0] || '（未分組）', r.p[2] || r.label, showOf(r)].filter(Boolean).join('｜') : r.label);
    const seen = {}, total = {};
    rows.forEach((r) => { r.disp = dispName(r); total[r.disp] = (total[r.disp] || 0) + 1; });
    const dup = (r) => { if (total[r.disp] < 2) return ''; seen[r.disp] = (seen[r.disp] || 0) + 1; return `<small class="dup">${esc(r.it.raw && r.it.raw.mid ? r.it.raw.mid : '同名 ' + seen[r.disp])}</small>`; };
    const secs = ED.store.get(SK, {});
    const active = filter !== 'all' || !!fAp || !!fUse; // 有篩選時，摺疊區預設展開（老大自己收合的照記憶）
    const sec = (id, name, n, body, cls, def, has) => {
      const open = has && ED._opening ? (secs[id] = true) : id in secs ? secs[id] : def;
      return `<button type="button" class="sec-h ${cls || ''}" data-sec="${esc(id)}"><span class="ar">${open ? '▾' : '▸'}</span><span class="nm">${esc(name)}</span><span class="cnt">${n}</span></button>` + (open ? body() : '');
    };
    // 產品圖派生列：商標圖（有 answerImage 的素材卡）正下面多一列；不是獨立卡，狀態隨商標圖，不記錄任何東西
    const prodRow = (r, cls) => {
      const x = r.it; if (!x.element || !(x.raw && x.raw.answerImage)) return '';
      const nm = showName(['產品圖', r.p[2]], x.label);
      return `<button type="button" class="item i2row i2prod${cls}${viewing === x.uid && ED.cur === x ? ' on' : ''}${r.off ? ' paused' : ''}" data-prod="${esc(x.uid)}"><img class="i2th" src="${esc(x.raw.answerImage)}" alt=""><span class="lb" title="產品圖（公布答案時換上的去背圖），隨商標圖一起核准與停用">${esc(nm)}</span><em class="i2t">產品圖</em></button>`;
    };
    const row = (r, cls) => {
      const x = r.it, nm = r.disp;
      const useTag = !r.mid ? '' : r.warn ? `<em class="i2t multi" title="排進 ${r.n} 處，預設一素材一處；預設一素材只用一處（只警告，不能解除）">⚠多處使用 ${r.n}</em>` : r.n ? `<em class="i2t used" title="已使用 ${r.n} 處">已使用 ${r.n}</em>` : '<em class="i2t un" title="沒有排進任何關卡">未使用</em>';
      const apTag = r.approved ? (r.mid ? (r.solo ? '<em class="i2t ap" title="允許單獨出題">✔出題</em>' : '') + (r.illus ? '<em class="i2t ap" title="允許作為插圖被使用">✔插圖</em>' : '') : '<em class="i2t ap" title="已核准：允許命題員使用">✔核准</em>') : '<em class="i2t wait" title="未核准（待審）">待審</em>';
      const tags = apTag + useTag + (r.pend ? '<em class="i2t warn" title="待確認">⚠待確認</em>' : '') + (r.fix ? '<em class="i2t fix" title="需要修圖">🛠需修圖</em>' : '') + (r.ser ? '<em class="i2t" title="系列關卡使用中">🔒系列關卡</em>' : '')
        + (r.neu ? '<em class="i2t new" title="新上傳">新</em>' : '') + (r.off ? '<em class="offtag">停用</em>' : '') + (!x.element && x.src === 'bank' ? '<em class="i2t" title="舊格式圖片題（沿用舊畫面編輯）">舊格式</em>' : '');
      return `<button type="button" class="item i2row${cls}${ED.cur === x && viewing !== x.uid ? ' on' : ''}${ED.draft[x.uid] ? ' changed' : ''}${r.off ? ' paused' : ''}${r.auto ? ' auto' : ''}" data-uid="${esc(x.uid)}"><i></i><span class="lb" title="${r.auto ? '未確認：名稱是編輯頁自動產生的，右欄按「確認名稱」才會寫入' : ''}">${esc(nm)}${dup(r)}</span><span class="i2tgs">${tags}</span></button>` + prodRow(r, cls);
    };
    const shown = rows.filter(matchFilter).sort((a, b) => (!a.it.element - !b.it.element));
    const curIn = (arr) => arr.some((r) => r.it === ED.cur);
    let nextCur = null;
    const isOut = (r) => (r.mid ? r.approved && r.solo : r.approved); // 出題＝核准勾了「允許單獨出題」（和 ✔出題 標籤同判斷；沒有素材編號的卡看核准）
    const K3 = [['人物', '人物'], ['場景', '場景'], ['商標', 'LOGO 商標']];
    const kindName = (r) => (K3.find((k) => k[0] === r.p[1]) || [0, '其他'])[1];
    const byName = (a, b) => (a.p[0] || '').localeCompare(b.p[0] || '', 'zh-Hant') || (a.p[2] || a.label).localeCompare(b.p[2] || b.label, 'zh-Hant');
    const TOP = [['出題', shown.filter(isOut)], ['未出題', shown.filter((r) => !isOut(r))]];
    const nOut = rows.filter(isOut).length;
    const fl = [filter !== 'all' ? FILTERS.find((f) => f[0] === filter)[1] : '', fAp ? AP_F.find((f) => f[0] === fAp)[1] : '', fUse ? USE_F.find((f) => f[0] === fUse)[1] : ''].filter(Boolean);
    $('#list').innerHTML = `<p class="tip lsum">${rows.length} 張・出題 ${nOut}・未出題 ${rows.length - nOut}・${cAp.ok} 張已核准・${cUse.multi} 張多處使用${fl.length ? `・篩選「${fl.join('＋')}」${shown.length} 張` : ''}</p>`
      + TOP.map(([tn, arr]) => sec('img2:t:' + tn, tn, arr.length, () => ['人物', '場景', 'LOGO 商標', '其他'].map((kn) => {
        const sub = arr.filter((r) => kindName(r) === kn).sort(byName); if (!sub.length) return '';
        const sid = 'img2:s:' + tn + '|' + kn, hasCur = curIn(sub);
        if (hasCur) { if (curSec !== sid && curSec !== null) secs[sid] = true; nextCur = sid; } // 目前開著的卡換組（例如勾了允許單獨出題）時，它所在的第二層自動展開，不會從左欄消失
        return sec(sid, kn, sub.length, () => sub.map((r) => row(r, ' in2')).join(''), 'i2k', active, hasCur);
      }).join('') || '<p class="empty">沒有符合的圖片</p>', 'i2g', true, curIn(arr))).join('');
    curSec = nextCur; ED.store.set(SK, secs);
  };
  // 點產品圖列：只是畫面狀態（viewing），開的還是同一張卡，不建立任何草稿
  let viewing = null, prodNext = null;
  const open0 = ED.open;
  ED.open = (uid) => { viewing = prodNext === uid ? uid : null; prodNext = null; return open0(uid); }; // 開任何卡都先清掉；只有點產品圖列才會留下
  $('#list').addEventListener('click', (e) => {
    const b = e.target.closest('[data-prod]'); if (!b || ED.tab !== 'image') return;
    prodNext = b.dataset.prod; ED.open(b.dataset.prod);
  });
  $('#lbar').addEventListener('click', (e) => {
    const b = e.target.closest('[data-i2f]'); if (!b || ED.tab !== 'image' || !ED.imgList) return;
    filter = b.dataset.i2f; ED.store.set(FK, filter); if (filter === 'all') { fAp = ''; fUse = ''; } ED.renderList();
  });
  $('#lbar').addEventListener('click', (e) => {
    const a = e.target.closest('[data-i2a]'), u = e.target.closest('[data-i2u]'); if ((!a && !u) || ED.tab !== 'image' || !ED.imgList) return;
    if (a) fAp = fAp === a.dataset.i2a ? '' : a.dataset.i2a; else fUse = fUse === u.dataset.i2u ? '' : u.dataset.i2u;
    ED.renderList();
  });

  /* ================= 中欄＋右欄 ================= */
  let it = null, st = null, usingOld = false, zb = null, sel = false, preview = false, drag = null, lastUid = '';
  const W = (fn) => { ED.patchItem(it, fn); ED.checkNow(); }; // 寫入一項修改（走 editor.js 既有路徑：比對原始值、更新暫存與清單）

  /* ----- shows：提問方式與展示方式 ----- */
  const effOrig = (a) => ED.onShows(it, it.orig, a);
  // 把某個提問的有效展示方式設成 arr；和原本的有效值相同就還原成原本的寫法（原本有 key 就用原值，沒有就刪掉）
  function setShows(a, arr) {
    const o = it.orig.shows || null, cur = Object.assign({}, st.shows || {});
    if (same(arr, effOrig(a))) { if (o && a in o) cur[a] = clone(o[a]); else delete cur[a]; } else cur[a] = arr.slice();
    st.shows = Object.keys(cur).length ? cur : null;
  }
  // 把這些提問的 shows key 還原成原本的樣子（原本有就用原值，沒有就刪掉）；全部回到原本就是 null
  function restoreKeys(keys) {
    const o = it.orig.shows || null, cur = Object.assign({}, st.shows || {});
    keys.forEach((k) => { if (o && k in o) cur[k] = clone(o[k]); else delete cur[k]; });
    st.shows = Object.keys(cur).length ? cur : null;
  }
  const origAsk = () => ED.openAsks(it, it.orig).filter((x) => BUILTIN.includes(x))[0] || '';
  const origShow = (a) => ED.onShows(it, it.orig, a).find((x) => SEL_SHOWS.includes(x)) || '';
  const showsChanged = (keys) => keys.some((k) => !same((st.shows || {})[k], (it.orig.shows || {})[k]));
  const firstSel = (a) => (DEF[a] || []).find((x) => SEL_SHOWS.includes(x)) || SEL_SHOWS[0];
  const okShow = (a, s) => !ONLY[a] || ONLY[a].includes(s);
  function askInfo() {
    const open = ED.openAsks(it, st).filter((a) => BUILTIN.includes(a));
    const kind = partsOf(st)[1], def = KIND_ASK[kind] || KIND_ASK[KIND_OF[st.imgType]] || '猜人物';
    const pick = ASK_BTNS.filter((a) => ED.askHasData(it, st, a) || open.includes(a));
    const shown = open[0] || (ED.askHasData(it, st, def) ? def : pick[0] || def);
    return { open, def, shown, pick };
  }
  const selShow = (a) => ED.onShows(it, st, a).find((x) => SEL_SHOWS.includes(x)) || '';

  /* ----- 放大起點（fxBoxes.zoom 的那一個 key） ----- */
  const union = (bs) => { const x1 = Math.min(...bs.map((b) => b[0])), y1 = Math.min(...bs.map((b) => b[1])); return [x1, y1, Math.max(...bs.map((b) => b[0] + b[2])) - x1, Math.max(...bs.map((b) => b[1] + b[3])) - y1]; };
  const subjectBox = () => {
    const rs = st.regions || [], m = rs.find((r) => r.kind === '主體'); if (m) return m.box;
    const ps = rs.filter((r) => r.kind === '人物').map((r) => r.box); return ps.length ? union(ps) : null;
  };
  // 預設框：沒存過放大起點的卡，畫投影實際用的框（人物框／主體框，照投影 camBoxOf 的取法），和「開場」外框對齊（老大 12-18：投影不動，編輯頁配合）。
  // 同比例預設只用在「新增」放大起點的時候（舊畫面「＋ 新增範圍」，js/editor-image.js）
  const defBox = (t) => {
    if (t.person) { const r = (st.regions || []).find((x) => x.kind === '人物' && x.name === t.person); if (r) return [r.box.slice(), '人物框']; }
    const s = subjectBox(); return s ? [s.slice(), '主體框'] : [[0, 0, 100, 100], '整張圖'];
  };
  function zoomTarget() {
    const a = askInfo().shown;
    if (a === '猜人物') {
      const ps = [...new Set(pnames(it.orig))]; if (!ps.length) return null; // 用原本的人物名找 key（改主體後不會另建新 key）
      const z = ((st.fxBoxes || {}).zoom) || {}, nm = ps.find((n) => ('人物:' + n) in z) || ps[0];
      return { ask: a, key: '人物:' + nm, person: nm, many: ps.length };
    }
    return { ask: a, key: a, person: '' };
  }
  const isBox = (b) => Array.isArray(b) && b.length === 4 && b.every((v) => typeof v === 'number');
  function calcZb() {
    const a = askInfo().shown;
    if (selShow(a) !== '放大拉遠') return null;
    const t = zoomTarget(); if (!t) return null;
    const b = (((st.fxBoxes || {}).zoom) || {})[t.key], [d, dn] = defBox(t);
    // proj＝投影實際用的框＝畫面上的框（沒存時就是人物框／主體框）
    return { t, box: (isBox(b) ? b : d).slice(), def: !isBox(b), dn, proj: (isBox(b) ? b : d).slice() };
  }
  // 只寫 zoom 的這個 key，其他特效與其他 key 原樣
  function writeBox(box) {
    const t = zb.t, o = it.orig.fxBoxes || null, fb = clone(st.fxBoxes || {});
    fb.zoom = Object.assign({}, fb.zoom || {});
    const r = box.map((v) => Math.round(v)), origHas = !!(o && o.zoom && t.key in o.zoom);
    if (!origHas && same(r, defBox(t)[0].map((v) => Math.round(v)))) delete fb.zoom[t.key]; else fb.zoom[t.key] = r;
    if (!Object.keys(fb.zoom).length) delete fb.zoom;
    st.fxBoxes = Object.keys(fb).length ? fb : null;
  }
  function resetBox() { // Delete：恢復預設（刪掉這個 key）
    const t = zb && zb.t; if (!t) return;
    const fb = clone(st.fxBoxes || {}); if (fb.zoom) { delete fb.zoom[t.key]; if (!Object.keys(fb.zoom).length) delete fb.zoom; }
    st.fxBoxes = Object.keys(fb).length ? fb : null;
  }

  ED.panes.image = {
    open(item, state) {
      if (!item.element) { // 非素材卡（舊格式圖片題、新上傳）：照舊畫面
        usingOld = true; document.body.classList.remove('img2-on'); it = null; return OLD.open(item, state);
      }
      usingOld = false; document.body.classList.add('img2-on');
      if (!lastUid || lastUid !== item.uid) $('#side').scrollTop = 0;
      lastUid = item.uid; it = item; st = state; sel = false;
      document.body.classList.toggle('img2-prod', viewing === item.uid);
      if (viewing === item.uid) { zb = null; return openProduct(); }
      const h2 = $('#bar h2'); if (h2) { h2.textContent = showName(partsOf(st), it.label); h2.title = it.id; }
      $('#tools').innerHTML = `<button type="button" id="pv">${preview ? '回到調整模式' : '▶ 預覽出題畫面'}</button><button type="button" id="zratio" hidden title="放大起點框改成和原圖一樣的長寬比例（中心與面積不變），開場看到的範圍就和框一樣">改成原圖比例</button>`;
      $('#pv').onclick = togglePv;
      $('#zratio').onclick = toRatio;
      const stg = $('#stage'); stg.className = 'stage';
      stg.innerHTML = `<div class="imgwrap"><div class="canvas${preview ? ' pv' : ''}" id="cv"><img src="${esc(it.file)}" alt="" draggable="false"></div></div>`;
      zb = calcZb(); note();
      side();
      const img = $('#cv img');
      const go = () => { ED.zoom.seed(it.file, img.naturalWidth / img.naturalHeight); zb = calcZb(); fit(); draw(); requestAnimationFrame(refit); const c = $('#cv'); if (c) c.dataset.ready = '1'; };
      if (img.complete && img.naturalWidth) go(); else img.addEventListener('load', go, { once: true });
      img.addEventListener('error', () => { stg.innerHTML = '<p class="tip">圖片讀取失敗</p>'; }, { once: true });
    },
    leave() {
      if (usingOld) { usingOld = false; OLD.leave(); }
      it = null; zb = null; drag = null; document.body.classList.remove('img2-on', 'img2-prod');
    },
  };
  // 產品圖檢視：中欄只放 answerImage 大圖，右欄只讀；不寫入任何東西
  function openProduct() {
    const p = partsOf(st), pn = showName([p[0], '產品圖', p[2]], it.label), cn = showName(p, it.label);
    const h2 = $('#bar h2'); if (h2) { h2.textContent = pn; h2.title = it.id; }
    $('#tools').innerHTML = ''; const nt = $('#ctl-note'); if (nt) nt.innerHTML = '';
    // 停用橫幅只顯示、不能按（換掉「重新啟用」按鈕，bindStatus 綁的寫入也跟著沒了）；待確認問題卡的選項會寫入，產品圖檢視也不顯示
    const ob = $('#bar .offbar'); if (ob) ob.innerHTML = '<b>⛔ 這張圖已停用（隨商標圖；要重新啟用請先回到商標圖）</b>';
    [...document.querySelectorAll('#ctl .cfcards')].forEach((n) => n.parentNode.removeChild(n));
    const stg = $('#stage'); stg.className = 'stage';
    stg.innerHTML = `<div class="imgwrap"><div class="canvas" id="cv"><img src="${esc(it.raw.answerImage)}" alt="" draggable="false"></div></div>`;
    $('#side').innerHTML = `<div class="i2sec"><h3>名稱</h3><p class="i2pname">${esc(pn)}</p><p class="hint">產品圖隨「${esc(cn)}」一起核准與停用。</p><button type="button" id="i2-back">回到商標圖</button></div>`;
    $('#i2-back').onclick = () => ED.open(it.uid);
    const img = $('#cv img'), go = () => { fit(); const c = $('#cv'); if (c) { c.dataset.ready = '1'; requestAnimationFrame(refit); } };
    if (img.complete && img.naturalWidth) go(); else img.addEventListener('load', go, { once: true });
    img.addEventListener('error', () => { stg.innerHTML = '<p class="tip">圖片讀取失敗</p>'; }, { once: true });
  }
  function note() {
    const n = $('#ctl-note'); if (!n) return;
    n.innerHTML = `<p class="tip">${zb ? '拖曳黃色虛線框移動、拉白色方塊改大小（固定原圖比例）；選取後方向鍵微調、Shift＋方向鍵改大小、Delete 恢復預設。要蓋浮水印、字幕請標「需要修圖」。' : '這張圖不用範圍框（展示方式選「放大拉遠」才會出現放大起點）。要蓋浮水印、字幕請標「需要修圖」。'}</p>`;
  }
  // 放大起點框改成原圖比例（老大 12-18）：中心與面積不變（ED.zoom.ratioBox），寫進儲存
  function toRatio() {
    const im = $('#cv img'); if (!zb || preview || !im || !im.naturalWidth) return;
    zb.box = ED.zoom.ratioBox(zb.box, im.naturalWidth / im.naturalHeight); commitBox();
  }
  function togglePv() {
    preview = !preview; sel = false;
    $('#pv').textContent = preview ? '回到調整模式' : '▶ 預覽出題畫面';
    $('#cv').classList.toggle('pv', preview); draw();
  }
  // 圖片放到最大：寬度用滿中欄（最多約 1000 像素），高度扣掉上方標題與按鈕區
  function fit() {
    const img = $('#cv img'), s = $('#stage'), main = $('#main'); if (!img || !img.naturalWidth) return;
    const ctl = $('#ctl'), bar = $('#bar'), top = ctl ? ctl.getBoundingClientRect().top : 0;
    const ctlH = ctl ? [...ctl.children].reduce((m, c) => Math.max(m, c.getBoundingClientRect().bottom - top), 0) + 12 : 0;
    const le = $('#loaderr'), leH = le && !le.hidden ? le.offsetHeight : 0;
    const H = main.clientHeight - leH - bar.offsetHeight - Math.max(ctlH, 70) - 32;
    const k = Math.min((Math.min(1000, s.clientWidth - 40)) / img.naturalWidth, Math.max(160, H) / img.naturalHeight);
    img.style.width = Math.round(img.naturalWidth * k) + 'px'; img.style.height = Math.round(img.naturalHeight * k) + 'px';
  }
  const refit = () => { if (it && $('#cv img')) fit(); };
  window.addEventListener('resize', refit);
  if (window.ResizeObserver) new ResizeObserver(refit).observe($('#bar'));
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(refit);

  function draw() {
    const cv = $('#cv'); if (!cv) return;
    cv.querySelectorAll('.box, .zstep').forEach((n) => n.remove());
    const zr = $('#zratio'); if (zr) zr.hidden = !zb || preview;
    if (!zb) return;
    const img = $('#cv img'); // 每一步實際看到的範圍（淡→深），拖拉時跟著更新
    if (img && img.naturalWidth && !preview) ED.zoom.drawSteps(cv, drag && drag.moved ? zb.box : zb.proj, img.naturalWidth / img.naturalHeight, ED.zoom.revealOf(it.raw));
    const [x, y, w, h] = zb.box, d = document.createElement('div');
    d.className = `box focus zoomb${sel ? ' sel' : ''}${y < 8 ? ' low' : ''}${zb.def ? ' def' : ''}`; d.dataset.i = '0';
    d.style.cssText = `--c:var(--c-focus);left:${x}%;top:${y}%;width:${w}%;height:${h}%`;
    d.innerHTML = `<b>放大起點${zb.def ? `（預設：${esc(zb.dn)}）` : ''}${zb.t.person ? `：${esc(zb.t.person)}` : ''}</b>` + ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].map((p) => `<span class="h ${p}" data-h="${p}"></span>`).join('');
    cv.appendChild(d);
    ED.zoom.placeLabels(cv); // 外框標籤避開黃框「放大起點」標籤與圖邊
  }
  const clamp = (bx) => {
    bx[2] = Math.min(100, Math.max(2, bx[2])); bx[3] = Math.min(100, Math.max(2, bx[3]));
    bx[0] = Math.min(100 - bx[2], Math.max(0, bx[0])); bx[1] = Math.min(100 - bx[3], Math.max(0, bx[1]));
  };
  const commitBox = () => { W(() => writeBox(zb.box)); zb = calcZb(); draw(); };
  document.addEventListener('pointerdown', (e) => {
    const cv = $('#cv'); if (!it || usingOld || !cv || preview || !cv.contains(e.target)) return;
    const d = e.target.closest('.box[data-i]');
    if (!d || !zb) { if (sel) { sel = false; draw(); } return; }
    const r = cv.getBoundingClientRect();
    sel = true; drag = { h: e.target.dataset.h || '', x: e.clientX, y: e.clientY, w: r.width, hg: r.height, box: zb.box.slice(), moved: false };
    e.preventDefault(); draw();
  });
  document.addEventListener('pointermove', (e) => {
    if (!drag || !zb) return;
    const dx = ((e.clientX - drag.x) / drag.w) * 100, dy = ((e.clientY - drag.y) / drag.hg) * 100;
    if (!drag.moved && Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) < 3) return; // 只是點一下，不算改
    drag.moved = true;
    let [x, y, w, h] = drag.box; const H = drag.h;
    if (!H) { x += dx; y += dy; } else [x, y, w, h] = ED.zoom.resizeLocked(drag.box, H, dx, dy); // 改大小固定原圖比例（寬%＝高%），對角為錨點
    const bx = [x, y, w, h]; clamp(bx); zb.box = bx;
    const d = $('#cv .box'); if (d) Object.assign(d.style, { left: bx[0] + '%', top: bx[1] + '%', width: bx[2] + '%', height: bx[3] + '%' });
    const im = $('#cv img'); if (im && im.naturalWidth) ED.zoom.drawSteps($('#cv'), bx, im.naturalWidth / im.naturalHeight, ED.zoom.revealOf(it.raw)); // 拖拉時三個外框即時更新
  });
  document.addEventListener('pointerup', () => {
    if (!drag) return;
    const g = drag; drag = null;
    if (!g.moved || !zb) return;
    zb.box = zb.box.map((v) => Math.round(v)); commitBox();
  });
  document.addEventListener('keydown', (e) => {
    if (!it || usingOld || !zb || !sel || preview || e.target.matches('input, select, textarea')) return;
    const mv = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (mv) { e.preventDefault(); const b = zb.box.slice(); if (e.shiftKey) { const g = ED.zoom.growLocked(b, mv[0] + mv[1]); b.splice(0, 4, ...g); } else { b[0] += mv[0]; b[1] += mv[1]; } clamp(b); zb.box = b; commitBox(); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); W(resetBox); zb = calcZb(); draw(); }
    else if (e.key === 'Escape') { sel = false; draw(); }
  });

  /* ---------- 右欄 ---------- */
  const SECS = ['name', 'approve', 'usage', 'ask', 'show', 'notes']; // 右欄順序：（停用提示）→ 名稱 → 核准 → 使用狀態 → 提問方式 → 展示方式
  function side() {
    const S = $('#side'), keep = S.scrollTop;
    S.innerHTML = `<div class="i2pdw">${ED.pendHTML(it, st)}</div>${SECS.map((k) => `<div class="i2sec" id="i2-${k}"></div>`).join('')}<hr><div id="tags"></div><hr><div id="i2-more"></div>`;
    SECS.forEach(paint);
    tagEditor($('#tags'));
    more();
    ED.bindStatus(S); // ⚠ 標記待確認
    S.scrollTop = keep;
  }
  function paint(k) { const box = $('#i2-' + k); if (!box) return; box.innerHTML = HTML[k](); BIND[k](box); }
  const HTML = {}, BIND = {};


  // 2. 核准這張素材（bank/review.json 的 materials；沒有 mid 的卡維持舊的題號核准）
  HTML.approve = () => {
    const mid = midOf(it);
    if (mid) {
      const ok = isApproved(it), lk = ok && mr() ? mr().matLock(mid) : null, pendLine = !!mr() && mr().pendingEntries().some((e) => e.k === 'm:' + mid), v = mr() ? mr().matState(mid) : { solo: false, illus: false };
      const cb = (k, nm, ex) => `<label class="i2ck"><input type="checkbox" data-mat="${k}"${v[k] ? ' checked' : ''}${lk && v[k] && !(v.solo && v.illus) ? ' disabled' : ''}><span><b>${nm}</b><small>例如${ex}</small></span></label>`;
      return `<h3>核准這張素材</h3><p class="hint">兩個都沒勾＝停用（不會出題）。換提問方式不影響核准。</p><div class="i2ap${ok && st.status !== 'off' ? ' yes' : ''}"><span>${st.status === 'off' ? '⛔ 已停用' : ok ? '✔ 已核准・使用中' : '待審（還沒勾）'}${pendLine ? '（未送出）' : ''}</span></div>`
        + `<div class="i2cks">${cb('solo', '允許單獨出題', '猜人物')}${cb('illus', '允許作為插圖被使用', '選項中的圖片、答案頁插圖')}</div>`
        + (lk ? `<p class="hint">🔒 這張素材在已綁定的關卡 ${esc(lk)} 內，要取消核准請先到「整關試播」分頁解鎖該關卡。</p>` : '');
    }
    const ids = unitIds(it), ok = isApproved(it), lk = ok ? lockOf(it) : null;
    const pendLine = !!mr() && mr().pendingEntries().some((e) => ids.some((id) => e.k === 'a:' + id));
    if (!mr() || !ids.length) return '<h3>核准這張素材</h3><p class="hint">這張圖目前沒有會出的題（提問方式都關閉），沒辦法核准。</p>';
    return `<h3>核准這張素材</h3><p class="hint">核准＝允許命題員使用。</p><div class="i2ap${ok ? ' yes' : ''}"><span>${ok ? '✔ 已核准' : '還沒核准（待審）'}${pendLine ? '（未送出）' : ''}</span>`
      + (ok ? `<button type="button" data-ap="off"${lk ? ' disabled' : ''}>取消核准</button>` : '<button type="button" class="primary" data-ap="on">核准這張素材</button>') + '</div>'
      + (lk ? `<p class="hint">🔒 這張圖在已綁定的關卡 ${esc(lk)} 內，要取消核准請先到「整關試播」分頁解鎖該關卡。</p>` : '')
      + (!ok && ids.some((id) => mr().isApproved(id)) ? '<p class="hint">這張圖的題目只核准了一部分，按「核准這張素材」補齊。</p>' : '');
  };
  BIND.approve = (box) => {
    box.querySelectorAll('[data-mat]').forEach((c) => (c.onchange = () => { // 已綁定關卡內不能取消核准：setMat 會跳提示並重畫
      const mid = midOf(it), v = mr().matState(mid), n = { solo: v.solo, illus: v.illus }; n[c.dataset.mat] = c.checked;
      if (!mr().setMat(mid, n.solo, n.illus)) { c.checked = !c.checked; return; }
      ED.setStatus(it, n.solo || n.illus ? 'on' : 'off'); // 老大動過勾選才算：勾任一個＝使用中、都不勾＝停用
      paint('approve');
    }));
    box.querySelectorAll('[data-ap]').forEach((b) => (b.onclick = () => {
      const on = b.dataset.ap === 'on', mid = midOf(it);
      if (mid) return;
      const ids = unitIds(it);
      if (!on && lockOf(it)) { ED.toast('這張圖在已綁定的關卡內，要取消核准請先解鎖該關卡'); return; }
      ids.forEach((id) => { if (mr().isApproved(id) !== on) mr().setApproved(id, on, '圖片'); });
    }));
  };

  // 2b. 使用狀態（唯讀、自動算）
  HTML.usage = () => {
    const mid = midOf(it); if (!mid) return '';
    const us = usageOf(it), n = us.length, warn = n >= 2;
    const list = us.map((u) => `<li><b>${esc(u.pl.n)}・${esc(u.r.name || u.r.key)}${u.ill ? '（插圖）' : ''}</b><small>${esc(u.ids.join('、'))}</small></li>`).join('');
    return `<h3>使用狀態<small class="tip">　唯讀・依關卡自動計算</small></h3><p class="i2use ${n ? 'used' : 'un'}">${n ? `已使用：${n} 處` : '未使用'}</p>`
      + (n ? `<details class="i2fold i2uselist" open><summary>使用處與題號</summary><ul>${list}</ul></details>` : '')
      + (warn ? `<p class="i2warn">⚠ 多處使用：這張素材排進 ${n} 處，預設一素材只用一處，這裡只警告、不能解除；請中二命題員調整題組。</p>` : '');
  };
  BIND.usage = (box) => {
  };

  // 3. 名稱：分組｜種類｜主體（三格直接填）
  HTML.name = () => {
    const p = partsOf(st), auto = !hasName(st), mid = it.raw && it.raw.mid;
    return `<h3>名稱${mid ? `<small class="tip">　素材編號 ${esc(mid)}</small>` : ''}</h3>${ED.nameHelp.gridHTML(p, auto)}
      <div class="i2st">${auto ? '<b class="un">未確認（自動產生）</b><button type="button" class="small primary" data-nmok="1">確認名稱</button>' : '<b class="ok">✓ 已確認</b>'}${J(st.name) !== J(it.orig.name) && 'name' in it.orig ? '<button type="button" class="small" data-nmrs="1">↺ 回到原本</button>' : ''}</div><p class="hint" id="i2-nmh"></p>`;
  };
  BIND.name = (box) => {
    const origAuto = joinName(autoParts(it.orig));
    const read = () => { const o = {}; box.querySelectorAll('[data-nm]').forEach((n) => { o[n.dataset.nm] = n.value.replace(/[｜|]/g, '').trim(); }); return o; };
    box.querySelectorAll('[data-nm]').forEach((inp) => inp.addEventListener('input', () => {
      const v = read(), nm = joinName([v.g, v.k, v.s]), f = inp.dataset.nm;
      let msg = '';
      W(() => {
        if (!('name' in it.orig) && nm === origAuto) delete st.name; else st.name = nm;
        msg = sync(f, v[f]);
      });
      box.querySelector('.i2nm').classList.toggle('auto', !hasName(st));
      const h = $('#i2-nmh'); if (h) h.textContent = msg;
      const stt = box.querySelector('.i2st'); if (stt) stt.firstElementChild.outerHTML = !hasName(st) ? '<b class="un">未確認（自動產生）</b>' : '<b class="ok">✓ 已確認</b>';
      const h2 = $('#bar h2'); if (h2) h2.textContent = showName([v.g, v.k, v.s], it.label);
      const ab = $('#i2-notes p b'); if (ab) ab.textContent = v.s || '（還沒填主體）';
      if (f === 'k') { paint('ask'); paint('show'); zb = calcZb(); note(); draw(); }
    }));
    const ok = box.querySelector('[data-nmok]');
    if (ok) ok.onclick = () => { W(() => { st.name = joinName(partsOf(st)); }); paint('name'); };
    const rs = box.querySelector('[data-nmrs]');
    if (rs) rs.onclick = () => { W(() => { st.name = it.orig.name; }); paint('name'); };
  };
  // 老大改分組或主體時，才把被改的那一格寫回 work／people／brand／place（只寫被改的那一個，其他原樣）
  function sync(f, v) {
    v = String(v || '').trim(); if (!v || f === 'k') return '';
    const o = it.orig, t = o.imgType || '';
    if (f === 'g') {
      if (!o.work || GROUP_OF[t] || RESERVED_GROUP.includes(v) || short(o.work) !== autoParts(o)[0]) return '';
      if (v === short(o.work)) st.work = o.work; else if (v !== short(st.work)) st.work = v;
      return '';
    }
    // 主體：從原本的資料看這一格是誰給的
    if (t === '標誌' && 'brand' in o) {
      const en = ED.splitBrand(o.brand)[1];
      st.brand = v === brandZh(o) ? o.brand : [v, en].filter(Boolean).join(' ');
      return '';
    }
    const ppl = pnames(o);
    if (t !== '動畫場景' && ppl.length || t === '動畫場景' && !o.place && ppl.length) {
      const want = v.split('＋').map((x) => x.trim()).filter(Boolean);
      if (want.length !== (o.people || []).length) return '主體的人數和答案資料不同，答案資料（人物）沒有同步。';
      want.forEach((nm, i) => { const cur = String((st.people[i] || {}).name || '').trim(); if (nm !== cur) renamePerson(i, cur, nm); });
      return '';
    }
    if ('place' in o && o.place) { st.place = v === o.place ? o.place : v; return ''; }
    return '';
  }
  // 人物改名：只改答案資料 people 的 name（老大決定：不改人物框 regions 與 fxBoxes 的「人物:名字」key；
  // 改名後投影端對這張圖的放大起點會因 key 與人物名對不上而失效，這是老大知道並接受的結果；編輯頁仍用原本名字的 key 找框）
  function renamePerson(i, from, to) {
    const ps = clone(st.people); ps[i].name = to; st.people = ps;
  }

  // 4. 提問方式（單選）
  HTML.ask = () => {
    const a = askInfo(), open = a.open, mixed = open.length > 1, odd = open.length === 1 && !ASK_BTNS.includes(open[0]);
    const changed = !same(st.shows || null, it.orig.shows || null), lk = lockOf(it);
    const btn = ASK_BTNS.map((x) => `<button type="button" data-ask="${x}" class="${open.length ? (a.shown === x ? 'on' : '') : x === a.def ? 'dim' : ''}"${a.pick.includes(x) && !lk ? '' : ' disabled'} title="${lk ? '要先解鎖關卡' : a.pick.includes(x) ? '' : '這張圖沒有這種答案資料'}">${x}</button>`).join('');
    return `<h3>提問方式<small class="tip">　單選</small></h3><div class="choice" id="i2-asks">${btn}</div>`
      + (mixed ? `<p class="hint">舊資料有多種（${esc(open.join('、'))}），這裡顯示第一個，未改動。${lk ? '' : `<button type="button" class="small" data-consol="ask" title="其他提問會被關掉，寫進儲存">整理成只用「${esc(open[0])}」</button>`}</p>` : '')
      + (odd ? `<p class="hint">目前是「${esc(open[0])}」（舊資料），未改動。</p>` : '')
      + (!open.length ? `<p class="hint">目前沒有開啟的提問，預設「${esc(a.def)}」（虛線；點按鈕才會寫入）。</p>` : '')
      + (lk ? `<p class="hint">🔒 這張圖在已綁定的關卡 ${esc(lk)} 內，換提問方式會換掉關卡的題目，要先解鎖該關卡。</p>` : '')
      + (changed ? '<p class="hint"><button type="button" class="small" data-shrs="1">↺ 提問方式與展示方式回到原本</button></p>' : '');
  };
  // 被提問方式動過的 key：現在關著但原本開著，或現在開著但原本關著（只看提問，不看展示方式的改動）
  const effCur = (a) => ED.onShows(it, st, a);
  function restoreAskKeys() {
    const o = it.orig.shows || null, cur = Object.assign({}, st.shows || {});
    BUILTIN.forEach((k) => {
      const ce = effCur(k), oe = effOrig(k);
      if (!((!ce.length && oe.length) || (ce.length && !oe.length))) return;
      if (o && k in o) cur[k] = clone(o[k]); else delete cur[k];
    });
    st.shows = Object.keys(cur).length ? cur : null;
  }
  BIND.ask = (box) => {
    box.querySelectorAll('[data-ask]').forEach((b) => (b.onclick = () => {
      const a = b.dataset.ask;
      if (lockOf(it)) { ED.toast('這張圖在已綁定的關卡內，換提問方式要先解鎖該關卡'); return; }
      W(() => {
        const open = ED.openAsks(it, st).filter((x) => BUILTIN.includes(x));
        const lit = open[0] || '';
        if (a === lit) return; // 點現在亮著的提問＝永遠不動作（不動展示方式）
        // 點「原本亮的那顆、而且它現在不亮」：只還原被提問方式動過的 key
        if (a === origAsk() && showsChanged(BUILTIN)) {
          restoreAskKeys(); return;
        }
        open.filter((x) => x !== a).forEach((x) => setShows(x, []));
        if (!open.includes(a)) setShows(a, effOrig(a).length ? effOrig(a).slice() : [firstSel(a)]); // 被點的提問用它的原本值（原本沒有就用預設第一個）；先前改過的展示方式不保留
      });
      reflow();
    }));
    const rs = box.querySelector('[data-shrs]'); if (rs) rs.onclick = restoreShows;
    const cs = box.querySelector('[data-consol="ask"]');
    if (cs) cs.onclick = () => { // 把舊資料的多種提問整理成只用亮著的那一個（明確的改動）
      if (lockOf(it)) { ED.toast('這張圖在已綁定的關卡內，要先解鎖該關卡'); return; }
      W(() => { const open = ED.openAsks(it, st).filter((x) => BUILTIN.includes(x)); open.slice(1).forEach((x) => setShows(x, [])); });
      reflow();
    };
  };
  const restoreShows = () => { W(() => { st.shows = it.orig.shows ? clone(it.orig.shows) : null; }); reflow(); };
  function reflow() { zb = calcZb(); note(); draw(); paint('ask'); paint('show'); paint('approve'); paint('usage'); }

  // 5. 展示方式（單選）
  HTML.show = () => {
    const a = askInfo(), A = a.shown, S = ED.onShows(it, st, A), cur = selShow(A);
    const explicit = !!(st.shows && Array.isArray(st.shows[A]));
    let msg = '';
    if (!S.length) msg = a.open.length ? '' : '這個提問目前沒有開啟，點展示方式會一起開啟「' + A + '」。';
    else if (S.length > 1) msg = explicit ? `舊資料有多種（${S.join('、')}），這裡顯示第一個可選的，未改動。` : `沒有指定展示方式，出題時用預設（${S.join('、')}），這裡顯示第一個，未改動。`;
    else if (!cur) msg = `舊資料用「${S[0]}」，沒有對應的按鈕，未改動。`;
    return `<h3>展示方式<small class="tip">　單選（${esc(A)}）</small></h3><div class="choice" id="i2-shows">${SEL_SHOWS.map((s) => `<button type="button" data-show="${s}" class="${cur === s ? 'on' : ''}"${okShow(A, s) ? '' : ' disabled'} title="${esc(SHOW_TIP[s])}">${s}</button>`).join('')}</div>`
      + (msg ? `<p class="hint">${esc(msg)}${S.length > 1 && cur ? `<button type="button" class="small" data-consol="show" title="明確寫成單一值，寫進儲存">整理成只用「${esc(cur)}」</button>` : ''}</p>` : '') + (cur === '放大拉遠' && zb ? `<p class="hint">放大起點：在中間圖片拖曳黃色虛線框${zb.t.many > 1 ? `（這張圖有 ${zb.t.many} 位人物，這裡編輯「${esc(zb.t.person)}」，其他原樣）` : ''}。淡色外框＝活動時縮小 1 實際看到的範圍（開場不另畫）。</p>` : '');
  };
  BIND.show = (box) => {
    const cs = box.querySelector('[data-consol="show"]');
    if (cs) cs.onclick = () => { // 把舊資料的多種展示方式整理成只用亮著的那一個（明確的改動）
      const A = askInfo().shown, c = selShow(A); if (!c) return;
      W(() => setShows(A, [c])); reflow();
    };
    box.querySelectorAll('[data-show]').forEach((b) => (b.onclick = () => {
      const s = b.dataset.show, A = askInfo().shown;
      W(() => {
        // 點回畫面原本亮著的那顆，或點現在亮著的這顆（已改動時＝取消）：這個提問的 key 還原成原本的值
        const lit = selShow(A);
        if (showsChanged([A]) && (s === origShow(A) || s === lit)) { restoreKeys([A]); return; }
        if (s === lit && !showsChanged([A])) return; // 已經是這顆，不動
        setShows(A, [s]);
      });
      reflow();
    }));
  };

  // 6. 答案資料：答案只有一個，由「主體」決定；公布時的說明收在折疊區
  HTML.notes = () => {
    const ps = st.people || [], rows = [];
    if ('workNote' in it.orig || st.workNote) rows.push(`<label class="col"><span>作品說明（公布答案時顯示）</span><textarea data-nt="workNote" rows="2">${esc(st.workNote || '')}</textarea></label>`);
    if ('brandNote' in it.orig || st.brandNote) rows.push(`<label class="col"><span>品牌說明（公布答案時顯示）</span><textarea data-nt="brandNote" rows="2">${esc(st.brandNote || '')}</textarea></label>`);
    ps.forEach((p, i) => rows.push(`<label class="col"><span>人物說明：${esc(p.name || '')}</span><textarea data-ntp="${i}" rows="2">${esc(p.note || '')}</textarea></label>`));
    const sub = partsOf(st)[2];
    return `<h3>答案</h3><p class="tip">答案：<b>${esc(sub || '（還沒填主體）')}</b>（由上面的「主體」決定）</p>`
      + (rows.length ? `<details class="i2fold"><summary>公布答案時的說明</summary>${rows.join('')}</details>` : '');
  };
  BIND.notes = (box) => {
    box.querySelectorAll('[data-nt]').forEach((n) => n.addEventListener('input', () => W(() => { st[n.dataset.nt] = n.value; })));
    box.querySelectorAll('[data-ntp]').forEach((n) => n.addEventListener('input', () => W(() => { const ps = clone(st.people); ps[+n.dataset.ntp].note = n.value; st.people = ps; })));
  };

  // 7. 標籤：3 欄（作品、人物、類型），不列建議按鈕，輸入時才跳出符合的標籤；仍可新增不在字典的標籤
  function tagEditor(root) {
    st.tags = st.tags || []; st.newTags = st.newTags || {};
    const alias = (t) => ED.tags.aliases[t] || t;
    const fieldOf = (t) => {
      for (const f in st.newTags) if (st.newTags[f].includes(t)) return TAG_FIELDS.some((x) => x[0] === f) ? f : '類型';
      const g = ED.tagGroupOf(t), f = TAG_FIELDS.find(([, gs]) => gs.includes(g));
      return f ? f[0] : '類型';
    };
    const draw = () => {
      root.innerHTML = '<h3>標籤</h3><div class="i2tags">' + TAG_FIELDS.map(([name]) => {
        const chips = st.tags.filter((t) => fieldOf(t) === name), all = ED.allTags();
        return `<div class="tf"><b>${esc(name)}</b><div class="chips">${chips.map((t) => `<button type="button" class="chip on${all.has(t) ? '' : ' newtag'}" data-rm="${esc(t)}">${esc(t)}</button>`).join('') || '<span class="tip">（未選）</span>'}</div>
          <div class="addtag"><input data-f="${esc(name)}" placeholder="輸入${esc(name)}，符合的標籤會跳出來，Enter 加入" autocomplete="off"><button type="button" class="small" data-new="${esc(name)}">加入</button></div><div class="i2sg" data-sg="${esc(name)}"></div></div>`;
      }).join('') + '</div>';
    };
    // 加入：回到和原本一樣的集合就還原成原本的順序
    const settle = () => { const o = it.orig.tags || []; if (st.tags.length === o.length && o.every((t) => st.tags.includes(t))) st.tags = o.slice(); };
    const addTag = (v, field) => {
      W(() => {
        if (!st.tags.includes(v)) st.tags.push(v);
        if (!ED.allTags().has(v) && !(it.orig.tags || []).includes(v)) st.newTags[field] = (st.newTags[field] || []).filter((x) => x !== v).concat(v);
        settle();
      });
      draw();
    };
    const addNew = (field, input) => {
      let v = input.value.trim().replace(/\s+/g, ''); if (!v) return;
      if (!v.startsWith('#')) v = '#' + v;
      addTag(alias(v), field);
    };
    root.onclick = (e) => {
      const r = e.target.closest('[data-rm]'), n = e.target.closest('[data-new]'), g = e.target.closest('[data-add]');
      if (g) addTag(g.dataset.add, g.dataset.fld);
      else if (r) { W(() => { st.tags = st.tags.filter((t) => t !== r.dataset.rm); for (const f in st.newTags) st.newTags[f] = st.newTags[f].filter((t) => t !== r.dataset.rm); settle(); }); draw(); }
      else if (n) addNew(n.dataset.new, $(`input[data-f="${n.dataset.new}"]`, root));
    };
    root.onkeydown = (e) => { if (e.key === 'Enter' && e.target.dataset.f) { e.preventDefault(); addNew(e.target.dataset.f, e.target); } };
    root.oninput = (e) => {
      const f = e.target.dataset && e.target.dataset.f; if (!f) return;
      const box = root.querySelector(`[data-sg="${f}"]`), q = e.target.value.trim().replace(/^#/, '');
      if (!q) { box.innerHTML = ''; return; }
      const gs = TAG_FIELDS.find((x) => x[0] === f)[1], have = new Set(st.tags);
      const hits = [...new Set(gs.flatMap((g) => ED.tags.groups[g] || []))].filter((t) => !have.has(t) && t.replace(/^#/, '').includes(q)).slice(0, 8);
      box.innerHTML = hits.map((t) => `<button type="button" class="chip" data-add="${esc(t)}" data-fld="${esc(f)}">${esc(t)}</button>`).join('');
    };
    draw();
  }

  // 8. 收進折疊區：AI 補齊審核、提醒與 AI 建議、素材標籤
  function more() {
    const box = $('#i2-more'), n = ED.undecided(it), hasRv = (it.suggest && it.suggest.length) || (it.auto && it.auto.length);
    box.innerHTML = (hasRv ? `<details class="i2fold" id="i2-rvf"${n ? ' open' : ''}><summary>AI 補齊審核${n ? `（待審 ${n} 項）` : ''}</summary><div id="review"></div></details>` : '')
      + `<details class="i2fold" style="margin-top:10px"><summary>提醒、AI 建議、素材標籤</summary>${ED.aiHTML()}${ED.matBlock ? ED.matBlock(it) : ''}</details>`;
    if (hasRv) ED.review($('#review', box), it, st, () => tagEditor($('#tags')));
    ED.bindAI(box);
  }

  // 核准／鎖定有變：左欄與核准區重畫
  document.addEventListener('mr-change', () => {
    if (ED.tab !== 'image' || !ED.imgList) return;
    ED.renderList(); if (it && !usingOld) { paint('approve'); paint('usage'); }
  });
})();
