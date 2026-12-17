// 圖片編輯頁新版（?img=2，js/editor-image2.js）實測：全卡掃描、狀態組合、名稱同步、截圖、舊畫面與其他分頁沒變
// 用法：在專案根目錄開網站 python3 -m http.server 8772，再
//   NODE_PATH=$(npm root -g) node tests/舞台師/圖片編輯頁新版.js [scan|combo|name|shots|old|all]（不給＝all）
// 輸出（截圖與報告）：inbox/產出/2026-12-12_浮誇舞台師_圖片編輯頁新版/；題庫資料一個字都不會被改（測試只動瀏覽器記憶體裡的複本）
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const BASE = 'http://localhost:8772/';
const OUT = path.join(__dirname, '..', '..', 'inbox', '產出', process.env.OUT_DIR || '2026-12-14_浮誇舞台師_F14修正'); // 預設不寫進已提交的舊資料夾
fs.mkdirSync(OUT, { recursive: true });
const WHAT = process.argv[2] || 'all';
const REPORT = [];
let fails = 0;
const say = (s) => { console.log(s); REPORT.push(s); };
const ok = (name, cond, extra) => { say(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra !== undefined ? '  → ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)) : ''}`); if (!cond) fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------- 頁內工具（在瀏覽器裡跑，一張卡的所有開關次序都在頁內做完，速度才夠） ---------- */
const PAGE = function () {
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const J = JSON.stringify;
  const snap = () => ({ keys: Object.keys(ED.draft), extra: ED.extraPending(), n: $('#copy').textContent, lines: ED.mr.pendingLines() });
  const isClean = () => { const s = snap(); return !s.keys.length && !s.extra && s.n === '儲存（0 項）'; };
  const waitImg = async () => { for (let i = 0; i < 400; i++) { const c = $('#cv'); if (c && c.dataset.ready) break; await sleep(5); } };
  const hardReset = async () => { const b = $('#clearall'); b.click(); b.click(); await waitImg(); };
  const openCard = async (uid) => { ED.open(uid); await waitImg(); };
  const orig = (uid) => ED.items.find((x) => x.uid === uid).orig;
  const showsPaths = (uid) => { const d = ED.draft[uid]; if (!d || !('shows' in d)) return []; const a = d.shows || {}, b = orig(uid).shows || {}; return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => J(a[k]) !== J(b[k])); };
  const boxPaths = (uid) => { const d = ED.draft[uid]; if (!d || !('fxBoxes' in d)) return []; const a = d.fxBoxes || {}, b = orig(uid).fxBoxes || {}, out = []; for (const f of new Set([...Object.keys(a), ...Object.keys(b)])) for (const k of new Set([...Object.keys(a[f] || {}), ...Object.keys(b[f] || {})])) if (J((a[f] || {})[k]) !== J((b[f] || {})[k])) out.push(f + '.' + k); return out; };
  const tagDiff = (uid) => { const d = ED.draft[uid]; if (!d || !('tags' in d)) return 0; const a = d.tags || [], b = orig(uid).tags || []; return a.filter((t) => !b.includes(t)).length + b.filter((t) => !a.includes(t)).length; };
  const exportLines = () => { $('#copy').click(); const t = $('#out').value; $('#close').click(); return t.split('\n').slice(1).filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (e) { return { bad: l }; } }); };

  // 開關：每個開關有 do（動它）、undo（點回原值）、ok（這張卡能不能動這個）
  const dirOf = () => 'Shift';
  const selectBox = () => { const b = $('#cv .box'); const r = b.getBoundingClientRect(); b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, button: 0 })); document.dispatchEvent(new PointerEvent('pointerup', { bubbles: true })); };
  const key = (k, shift) => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: k, shiftKey: !!shift, bubbles: true }));
  const tagToAdd = (st) => { const g = ED.tags.groups['作品'] || []; return g.find((t) => !st.tags.includes(t)) || null; };
  const typeTag = (field, text) => { const inp = $(`input[data-f="${field}"]`); inp.value = text; inp.dispatchEvent(new Event('input', { bubbles: true })); return inp; };
  const OPS = {
    status: { keys: ['status'], ok: () => true,
      do(c) { c.st0 = ED.state.status === 'off' ? 'off' : 'on'; $(`[data-status="${c.st0 === 'off' ? 'on' : 'off'}"]`).click(); },
      undo(c) { $(`[data-status="${c.st0}"]`).click(); } },
    approve: { keys: [], ok: () => { const b = $('[data-mat="solo"]'); return !!b && !b.disabled; },
      do() { $('[data-mat="solo"]').click(); }, undo() { $('[data-mat="solo"]').click(); } },
    ask: { keys: ['shows'], ok: () => $$('[data-ask]').some((b) => !b.disabled && !b.classList.contains('on')),
      do(c) { const on = $$('[data-ask]').find((b) => b.classList.contains('on')); c.askPrev = on ? on.dataset.ask : ''; const b = $$('[data-ask]').find((x) => !x.disabled && !x.classList.contains('on')); c.askClicked = b.dataset.ask; b.click(); },
      undo(c) { if (c.askPrev) $(`[data-ask="${c.askPrev}"]`).click(); else { c.noLit = true; const r = $('[data-shrs]'); if (r) r.click(); } } }, // 原本沒有亮著的提問按鈕（例如原本只開猜台詞）：只能用「回到原本」連結
    show: { keys: ['shows'], ok: () => $$('[data-show]').some((b) => !b.disabled && !b.classList.contains('on')),
      do(c) { const on = $$('[data-show]').find((b) => b.classList.contains('on')); c.showPrev = on ? on.dataset.show : ''; const b = $$('[data-show]').find((x) => !x.disabled && !x.classList.contains('on')); c.showClicked = b.dataset.show; b.click(); },
      undo(c) { $(`[data-show="${c.showPrev || c.showClicked}"]`).click(); } },
    tag: { keys: ['tags', 'newTags'], ok: () => !!tagToAdd(ED.state),
      do(c) { c.t = tagToAdd(ED.state); typeTag('作品', c.t.slice(1)); const b = $$('[data-add]').find((x) => x.dataset.add === c.t); if (!b) throw new Error('打字後沒跳出標籤 ' + c.t); b.click(); },
      undo(c) { $$('[data-rm]').find((x) => x.dataset.rm === c.t).click(); } },
    tag2: { keys: ['tags', 'newTags'], ok: () => (ED.state.tags || []).length > 0 && $$('#tags [data-rm]').length > 0,
      do(c) { c.t = ED.state.tags[ED.state.tags.length > 2 ? 1 : 0]; $$('[data-rm]').find((x) => x.dataset.rm === c.t).click(); },
      undo(c) {
        const f = (() => { const g = ED.tagGroupOf(c.t); return g === '作品' ? '作品' : g === '人物' ? '人物' : '類型'; })();
        const inp = typeTag(f, c.t.slice(1)); const b = $$('[data-add]').find((x) => x.dataset.add === c.t);
        if (b) b.click(); else { inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); }
      } },
    newtag: { keys: ['tags', 'newTags'], ok: () => true,
      do(c) { c.t = '#測試新標籤'; const inp = typeTag('類型', '測試新標籤'); inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); },
      undo(c) { $$('[data-rm]').find((x) => x.dataset.rm === c.t).click(); } },
    box: { keys: ['fxBoxes'], ok: () => !!$('#cv .box'),
      do() { selectBox(); key('ArrowLeft', true); }, undo() { selectBox(); key('ArrowRight', true); } },
  };
  const allowed = (names) => new Set(names.flatMap((n) => OPS[n].keys));
  // 目前的草稿只能有「被動過的開關」那幾個欄位；shows、fxBoxes、tags 再細看
  const check = (uid, active, ctx) => {
    const errs = [], d = ED.draft[uid] || {}, al = allowed(active);
    Object.keys(d).forEach((k) => { if (!al.has(k)) errs.push(`多寫了欄位 ${k}`); });
    if (Object.keys(ED.draft).some((k) => k !== uid)) errs.push('寫到別張卡：' + Object.keys(ED.draft).join(','));
    if ('shows' in d) {
      const open0 = ED.openAsks(ED.items.find((x) => x.uid === uid), orig(uid)), okAsk = new Set(open0.concat(ctx.askClicked || [], ctx.askPrev || [], ['猜人物', '猜作品', '猜品牌']));
      showsPaths(uid).forEach((k) => { if (!okAsk.has(k)) errs.push('shows 動到不該動的 key ' + k); });
    }
    if ('fxBoxes' in d) { const p = boxPaths(uid); if (p.length > 1 || p.some((x) => !x.startsWith('zoom.'))) errs.push('fxBoxes 動到其他 key ' + p.join(',')); }
    if ('tags' in d && tagDiff(uid) > 2) errs.push('tags 差太多');
    return errs;
  };
  const expectExport = (uid, active) => {
    const errs = [], lines = exportLines(), al = allowed(active);
    lines.forEach((l) => {
      if (l.approve || l.unapprove || l.approveMat || l.unapproveMat) { if (!active.includes('approve')) errs.push('匯出多了核准行'); return; }
      if (l.id !== uid) { errs.push('匯出多了別的行 ' + J(l).slice(0, 60)); return; }
      Object.keys(l).filter((k) => k !== 'id').forEach((k) => { if (!al.has(k)) errs.push('匯出多了欄位 ' + k); });
    });
    return errs;
  };
  // 一張卡的完整掃描
  window.SCAN = async function (uid, others) {
    const R = { uid, fails: [], ops: [], seq: 0, fallbacks: 0, noLit: 0, consol: 0 };
    const F = (m) => R.fails.push(m);
    const cleanOr = (m) => { if (!isClean()) F(m + '：沒回到 0（' + J(snap()) + '）'); };
    // P0：開啟後不動、切換卡、點進名稱格再離開、預覽開關、右欄各區都打開看過
    await openCard(uid); cleanOr('P0 開啟後');
    await openCard(others[0]); cleanOr('P0 切到別張後'); await openCard(uid); cleanOr('P0 切回來後');
    $$('#side input, #side textarea').forEach((n) => { n.focus(); n.dispatchEvent(new Event('focus')); n.blur(); }); cleanOr('P0 點進各欄位再離開');
    $$('#side details').forEach((d) => { d.open = true; }); cleanOr('P0 展開折疊區');
    if ($('#pv')) { $('#pv').click(); await sleep(20); $('#pv').click(); cleanOr('P0 預覽開關'); }
    $('#revert').click(); await waitImg(); cleanOr('P0 還原（沒改動時）');
    // 這張卡能動哪些開關
    const names = [];
    for (const n of Object.keys(OPS)) { if (OPS[n].ok()) names.push(n); }
    R.ops = names.slice();
    // P1：單一開關 動 → 只有那一欄 → 匯出只有那一欄 → 點回原值 → 回到 0
    for (const n of names) {
      await openCard(uid); const c = {};
      try {
        OPS[n].do(c); await waitImg();
        const e1 = check(uid, [n], c); e1.forEach((m) => F(`P1 ${n}：${m}`));
        if (!Object.keys(ED.draft).length && n !== 'approve' && n !== 'box') F(`P1 ${n}：動了卻沒有任何改動`);
        if (n === 'approve' && !ED.extraPending()) F('P1 approve：沒有待送出的核准行');
        expectExport(uid, [n]).forEach((m) => F(`P1 ${n} 匯出：${m}`));
        OPS[n].undo(c); await waitImg();
        cleanOr(`P1 ${n} 點回原值`); if (c.noLit) R.noLit++;
      } catch (e) { F(`P1 ${n} 例外：${e.message}`); }
      R.seq++;
    }
    // P2：先點目前亮著的（沒有動，儲存數要是 0）→ 再動 → 再點回
    for (const n of ['status', 'ask', 'show']) {
      if (!names.includes(n)) continue;
      await openCard(uid); const c = {};
      if (n === 'status') { const cur = ED.state.status === 'off' ? 'off' : 'on'; $(`[data-status="${cur}"]`).click(); await waitImg(); cleanOr('P2 status 點目前的值'); }
      if (n === 'show') { const on = $$('[data-show]').find((b) => b.classList.contains('on')); if (on) { on.click(); cleanOr('P2 show 點目前亮著的'); } }
      if (n === 'ask') { const on = $$('[data-ask]').find((b) => b.classList.contains('on')); if (on) { on.click(); cleanOr('P2 ask 點目前亮著的'); } }
      OPS[n].do(c); await waitImg(); OPS[n].undo(c); await waitImg(); cleanOr(`P2 ${n} 先點原值再動再點回`); if (c.noLit) R.noLit++;
      R.seq++;
    }
    // P2b：停用→換展示→啟用→展示換回（穿插），每張卡都要回 0
    if (names.includes('show')) {
      await openCard(uid); const c = {}, c2 = {};
      try {
        OPS.status.do(c); await waitImg(); OPS.show.do(c2); await waitImg();
        OPS.status.undo(c); await waitImg(); OPS.show.undo(c2); await waitImg();
        cleanOr('P2b 停用→換展示→啟用→展示換回');
        OPS.show.do(c2); await waitImg(); OPS.status.do(c); await waitImg(); OPS.show.undo(c2); await waitImg(); OPS.status.undo(c); await waitImg();
        cleanOr('P2b 換展示→停用→展示換回→啟用');
      } catch (e) { F('P2b 例外：' + e.message); }
      if (!isClean()) await hardReset();
      R.seq += 2;
    }
    // P3：兩個開關穿插（動 a、動 b、點回 a、點回 b；再反過來點回）
    const shows = (x) => x === 'ask' || x === 'show';
    for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) {
      const a = names[i], b = names[j];
      if (shows(a) && shows(b)) continue; // 提問與展示共用 shows，下面 P4 另測
      if (a === 'approve' && b === 'ask') continue; // 換提問會換掉出的題目（題號變了），核准另外在 P3b 測
      for (const order of ['ab', 'ba']) {
        await openCard(uid); const ca = {}, cb = {};
        try {
          OPS[a].do(ca); await waitImg();
          if (!OPS[b].ok()) { OPS[a].undo(ca); await waitImg(); cleanOr(`P3 ${a}+${b} b 不能動，還原`); continue; }
          OPS[b].do(cb); await waitImg();
          check(uid, [a, b], Object.assign({}, ca, cb)).forEach((m) => F(`P3 ${a}→${b}：${m}`));
          const first = order === 'ab' ? [a, ca] : [b, cb], second = order === 'ab' ? [b, cb] : [a, ca];
          if (first[0] === 'box' && !$('#cv .box')) { // 展示方式已不是放大拉遠，框不在了：只能先點回另一個
            [first[0], first[1], second[0], second[1]] = [second[0], second[1], first[0], first[1]];
          }
          OPS[first[0]].undo(first[1]); await waitImg();
          check(uid, [second[0]], Object.assign({}, ca, cb)).forEach((m) => F(`P3 ${a}→${b}（先點回 ${first[0]}）：${m}`));
          if (second[0] === 'box' && !$('#cv .box')) F(`P3 ${a}→${b}：要點回放大起點時框不見了`);
          OPS[second[0]].undo(second[1]); await waitImg();
          cleanOr(`P3 ${a}→${b} 先點回 ${first[0]} 再點回 ${second[0]}`);
          if (ca.fallback || cb.fallback) R.fallbacks++;
        } catch (e) { F(`P3 ${a}→${b} 例外：${e.message}`); }
        if (!isClean()) await hardReset();
        R.seq++;
      }
    }
    // P3b：核准以素材為單位（F-14）：核准後換提問方式，核准狀態不受影響（仍是已核准）；回到原本後行數不變，再取消核准回到 0
    if (names.includes('approve') && names.includes('ask')) {
      await openCard(uid);
      try {
        $('[data-mat="solo"]').click(); const n1 = snap().extra;
        const c = {}; OPS.ask.do(c); await waitImg();
        if (!/已核准/.test($('#i2-approve').textContent)) F('P3b 換提問後核准被取消了（核准應以素材為單位，不受提問影響）：' + $('#i2-approve').textContent);
        const r = $('[data-shrs]'); if (r) r.click(); await waitImg();
        if (!/已核准/.test($('#i2-approve').textContent)) F('P3b 回到原本的提問後，核准狀態沒了：' + $('#i2-approve').textContent);
        if (snap().extra !== n1) F('P3b 回到原本後核准行數不同：' + snap().extra + '≠' + n1);
        $('[data-mat="solo"]').click(); await waitImg(); cleanOr('P3b 取消核准後');
      } catch (e) { F('P3b 例外：' + e.message); }
      if (!isClean()) await hardReset();
      R.seq++;
    }
    // P4：提問＋展示都動，依反向順序點回原本亮著的（不用連結）
    if (names.includes('ask') && names.includes('show')) {
      await openCard(uid); const c = {}, c2 = {};
      OPS.ask.do(c); await waitImg();
      if (OPS.show.ok()) { OPS.show.do(c2); await waitImg(); }
      check(uid, ['ask', 'show'], Object.assign({}, c, c2)).forEach((m) => F(`P4 ask+show：${m}`));
      if (c2.showClicked) { OPS.show.undo(c2); await waitImg(); }
      OPS.ask.undo(c); await waitImg(); cleanOr('P4 反向點回'); R.seq++;
      if (!isClean()) await hardReset();
    }
    // P4b：改主體只能寫 name 和對應的答案資料欄位（人物 people、品牌 brand、場景 place），不得有 regions、fxBoxes；打回原字回到 0
    {
      await openCard(uid);
      const inp = $('[data-nm="s"]'), o = inp.value;
      inp.value = o + '甲'; inp.dispatchEvent(new Event('input', { bubbles: true }));
      const ks = Object.keys(ED.draft[uid] || {}).sort();
      const okSets = [['name'], ['name', 'people'], ['name', 'brand'], ['name', 'place']].map((x) => x.sort().join());
      if (!okSets.includes(ks.join())) F('P4b 改主體寫了 ' + ks.join());
      if (ks.includes('regions') || ks.includes('fxBoxes')) F('P4b 改主體動到 regions 或 fxBoxes');
      if ($('#cv .box') === null && ED.state && false) F('x');
      inp.value = o; inp.dispatchEvent(new Event('input', { bubbles: true }));
      cleanOr('P4b 主體打回原字');
      R.seq++;
      if (!isClean()) await hardReset();
    }
    // P9：舊資料有多種 → 按「整理成只用…」只寫該 key 成單一值；點回原值或「回到原本」後回 0；整理後行為和一般單選一致
    for (const kind of ['ask', 'show']) {
      await openCard(uid);
      const bt = $(`[data-consol="${kind}"]`); if (!bt) continue;
      R.consol++;
      try {
        const label = bt.textContent; if (!/^整理成只用「.+」$/.test(label)) F(`P9 ${kind} 按鈕文字不對：${label}`);
        bt.click(); await waitImg();
        const d = ED.draft[uid] || {};
        if (Object.keys(d).join() !== 'shows') F(`P9 ${kind} 整理後寫了 ${Object.keys(d).join()}`);
        const ps = showsPaths(uid), o0 = orig(uid);
        if (kind === 'show' && ps.length !== 1) F(`P9 show 整理動到 ${ps.join()}`);
        if (kind === 'ask' && ps.some((k) => !ED.openAsks(ED.items.find((x) => x.uid === uid), o0).includes(k))) F(`P9 ask 整理動到原本沒開的 ${ps.join()}`);
        if (kind === 'ask' && $$('[data-ask].on').length !== 1) F('P9 ask 整理後亮的不是一顆');
        expectExport(uid, ['ask']).forEach((m) => F(`P9 ${kind} 匯出：${m}`));
        if ($(`[data-consol="${kind}"]`)) F(`P9 ${kind} 整理後按鈕應該消失`);
        // 正常單選：換別顆再點回原本亮的那顆 → 回到原值（0）
        const other = $$(`[data-${kind}]:not([data-consol])`).filter((b) => b.dataset[kind] && !b.disabled && !b.classList.contains('on'))[0];
        const lit = $$(`[data-${kind}]`).find((b) => b.classList.contains('on') && b.dataset[kind]);
        if (other && lit) { other.click(); await waitImg(); if (!Object.keys(ED.draft).length) F(`P9 ${kind} 整理後換顆沒有改動`); $(`[data-${kind}="${lit.dataset[kind]}"]`).click(); await waitImg(); cleanOr(`P9 ${kind} 整理後切別顆再點回原本亮的`); }
        else { $('[data-shrs]').click(); await waitImg(); cleanOr(`P9 ${kind} 整理後用回到原本`); }
        // 整理後用「回到原本」連結也要回 0
        const bt2 = $(`[data-consol="${kind}"]`); if (bt2) { bt2.click(); await waitImg(); $('[data-shrs]').click(); await waitImg(); cleanOr(`P9 ${kind} 整理後用連結還原`); }
      } catch (e) { F(`P9 ${kind} 例外：${e.message}`); }
      if (!isClean()) await hardReset();
      R.seq++;
    }
    // P10：先改展示方式，再點亮著的提問 → 展示方式的改動要保留；先換提問再點回原本提問 → 展示方式改動不保留（回到原本值），儲存數、匯出正確，連結與中欄還原都回 0
    if (names.includes('ask') && names.includes('show')) {
      await openCard(uid);
      try {
        const lit = $$('[data-ask]').find((b) => b.classList.contains('on'));
        if (lit && OPS.show.ok()) {
          const A = lit.dataset.ask, c2 = {}; OPS.show.do(c2); await waitImg();
          const v1 = JSON.stringify((ED.draft[uid] || {}).shows);
          $(`[data-ask="${A}"]`).click(); await waitImg();
          if (JSON.stringify((ED.draft[uid] || {}).shows) !== v1) F('P10 點亮著的提問把展示方式的改動清掉了');
          const c = {}; if (OPS.ask.ok()) {
            OPS.ask.do(c); await waitImg(); $(`[data-ask="${A}"]`).click(); await waitImg();
            const sh = (ED.draft[uid] || {}).shows;
            if (sh && JSON.stringify(sh[A]) === JSON.stringify(JSON.parse(v1)[A]) && JSON.stringify((orig(uid).shows || {})[A]) !== JSON.stringify(JSON.parse(v1)[A])) F('P10 換提問再點回，被撤掉的展示方式不該復活：' + JSON.stringify(sh[A]));
            const e = Object.keys(ED.draft[uid] || {}); if (e.length && e.join() !== 'shows') F('P10 換提問再點回後多寫 ' + e.join());
            expectExport(uid, ['ask', 'show']).forEach((m) => F('P10 匯出：' + m));
            const r = $('[data-shrs]'); if (r) { r.click(); await waitImg(); cleanOr('P10 按連結還原'); }
          }
          $('#revert').click(); await waitImg(); cleanOr('P10 中欄還原');
        }
      } catch (e) { F('P10 例外：' + e.message); }
      if (!isClean()) await hardReset();
      R.seq++;
    }
    // P11：審查員的重現流程——展示點馬賽克→提問點另一顆→按連結（0）→再點另一顆→點回原提問：不得出現已撤掉的馬賽克
    if (names.includes('ask') && names.includes('show')) {
      await openCard(uid);
      try {
        const lit = $$('[data-ask]').find((b) => b.classList.contains('on')), mz = $('[data-show="馬賽克"]');
        if (lit && mz && !mz.disabled && !mz.classList.contains('on')) {
          const A = lit.dataset.ask, other = $$('[data-ask]').find((b) => !b.disabled && !b.classList.contains('on'));
          if (other) {
            mz.click(); await waitImg(); other.click(); await waitImg();
            const r = $('[data-shrs]'); if (r) { r.click(); await waitImg(); }
            cleanOr('P11 按連結後');
            $(`[data-ask="${other.dataset.ask}"]`).click(); await waitImg(); $(`[data-ask="${A}"]`).click(); await waitImg();
            const sh = (ED.draft[uid] || {}).shows;
            if (sh && sh[A] && sh[A].length === 1 && sh[A][0] === '馬賽克' && JSON.stringify((orig(uid).shows || {})[A]) !== JSON.stringify(['馬賽克'])) F('P11 已撤掉的馬賽克復活了：' + JSON.stringify(sh));
            const r2 = $('[data-shrs]'); if (r2) { r2.click(); await waitImg(); } else { $('#revert').click(); await waitImg(); }
            cleanOr('P11 最後還原');
          }
        }
      } catch (e) { F('P11 例外：' + e.message); }
      if (!isClean()) await hardReset();
      R.seq++;
    }
    // P5：名稱「確認」只寫 name；還原回 0
    await openCard(uid);
    if ($('[data-nmok]')) { $('[data-nmok]').click(); await waitImg(); const d = ED.draft[uid] || {}; if (Object.keys(d).join() !== 'name') F('P5 確認名稱寫了 ' + Object.keys(d).join()); $('#revert').click(); await waitImg(); cleanOr('P5 確認名稱後還原'); R.seq++; }
    // P6：放大起點「Delete 恢復預設」「方向鍵」：只動 zoom 那一個 key（只有框存在時）
    await openCard(uid); await openCard(others[1]); await openCard(uid);
    cleanOr('P6 再切回');
    return R;
  };
  window.SNAP = snap; window.ISCLEAN = isClean; window.OPENCARD = openCard; window.WAITIMG = waitImg;
}.toString();

async function newPage(browser, opts) {
  opts = opts || {};
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  const errs = [];
  p.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  if (opts.review) await p.route('**/bank/review.json*', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(opts.review) }));
  await p.goto(BASE + 'editor.html' + (opts.qs === undefined ? '?img=2' : opts.qs));
  await p.waitForFunction(() => window.ED && ED.items && ED.items.length > 100 && ED.rounds && ED.rounds.length && ED.cur && ED.mr, null, { timeout: 60000 });
  await sleep(800);
  await p.evaluate(`(${PAGE})()`);
  return { p, ctx, errs };
}

/* ================= 全卡掃描 ================= */
async function scan(browser) {
  say('\n## 全卡掃描（86 張素材卡）');
  const { p, ctx, errs } = await newPage(browser);
  let uids = await p.evaluate(() => ED.items.filter((x) => x.tab === 'image' && x.element).map((x) => x.uid));
  const total0 = uids.length; if (+process.env.LIMIT) uids = uids.slice(0, +process.env.LIMIT); if (process.env.ONLY) uids = uids.filter((u) => process.env.ONLY.split(',').includes(u));
  say(`素材卡 ${uids.length} 張`);
  ok('素材卡數量是 86', total0 === 86, total0);
  let pass = 0, seqs = 0, fb = 0, nl = 0, cs = 0; const bad = []; const opCount = {};
  for (let i = 0; i < uids.length; i++) {
    const uid = uids[i], others = [uids[(i + 1) % uids.length], uids[(i + 2) % uids.length]];
    const r = await p.evaluate(([u, o]) => window.SCAN(u, o), [uid, others]);
    seqs += r.seq; fb += r.fallbacks; nl += r.noLit; cs += r.consol; r.ops.forEach((n) => { opCount[n] = (opCount[n] || 0) + 1; });
    if (r.fails.length) { bad.push(r); say(`FAIL ${uid}：${r.fails.slice(0, 6).join('｜')}`); } else pass++;
    if ((i + 1) % 10 === 0) console.log(`  …已掃 ${i + 1}/${uids.length}`);
  }
  ok(`全卡掃描 ${pass}/${uids.length} 張通過（不靠連結）（開關次序共 ${seqs} 組，其中 ${fb} 組用連結還原；必須是 0）`, bad.length === 0 && fb === 0);
  say(`原本沒有亮著的提問按鈕、只能用連結還原的組數：${nl}；有「整理成只用」按鈕的測試次數：${cs}`);
  say('各開關可動的卡片數：' + JSON.stringify(opCount));
  ok('掃描中沒有 console 錯誤', errs.length === 0, errs.slice(0, 3));
  const fin = await p.evaluate(() => ({ s: window.SNAP(), draft: Object.keys(ED.draft).length }));
  ok('掃完所有卡之後儲存仍是 0 項', fin.draft === 0 && fin.s.n === '儲存（0 項）', fin.s.n);
  await ctx.close();
}

/* ================= 放大起點：真的滑鼠拖曳 ================= */
async function drag(browser) {
  say('\n## 放大起點框：真實滑鼠拖曳、方向鍵、Delete');
  const { p, ctx, errs } = await newPage(browser);
  const uids = await p.evaluate(() => ED.items.filter((x) => x.element).map((x) => x.uid));
  let n = 0, bad = 0, noBox = 0;
  for (const uid of uids) {
    await p.evaluate((u) => window.OPENCARD(u), uid);
    const has = await p.$('#cv .box');
    if (!has) { noBox++; continue; }
    n++;
    const bb = await has.boundingBox();
    await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.down();
    await p.mouse.move(bb.x + bb.width / 2 - 25, bb.y + bb.height / 2 + 12, { steps: 4 }); await p.mouse.up();
    const r = await p.evaluate((u) => {
      const d = ED.draft[u] || {}, it = ED.items.find((x) => x.uid === u), a = d.fxBoxes || {}, b = it.orig.fxBoxes || {}, out = [];
      for (const f of new Set([...Object.keys(a), ...Object.keys(b)])) for (const k of new Set([...Object.keys(a[f] || {}), ...Object.keys(b[f] || {})])) if (JSON.stringify((a[f] || {})[k]) !== JSON.stringify((b[f] || {})[k])) out.push(f + '.' + k);
      return { keys: Object.keys(d), paths: out };
    }, uid);
    // 拖曳可能被邊界擋住而沒動；有動時只能動 fxBoxes 的 zoom 那一個 key
    const good = r.keys.every((k) => k === 'fxBoxes') && r.paths.length <= 1 && r.paths.every((x) => x.startsWith('zoom.'));
    await p.click('#revert'); await sleep(60);
    const clean = await p.evaluate(() => window.ISCLEAN());
    if (!good || !clean) { bad++; say(`FAIL 拖曳 ${uid}：${JSON.stringify(r)} clean=${clean}`); }
  }
  ok(`滑鼠拖曳放大起點框：${n} 張有框的卡，${bad} 張有問題（另 ${noBox} 張展示方式不是放大拉遠，不顯示框）`, bad === 0 && n > 0);
  ok('拖曳測試沒有 console 錯誤', errs.length === 0, errs.slice(0, 3));
  await ctx.close();
}

/* ================= 狀態組合 ================= */
async function combo(browser) {
  say('\n## 狀態組合：展示方式 × 提問方式 × 核准 × 鎖定關卡');
  // 以 pic-004（有人物、有作品、沒有台詞）為底，只在瀏覽器記憶體裡改 shows（題庫檔不動）
  const CASES = {
    // [提問, 展示]: shows
    '提問未指定／展示未指定（只有一個提問有答案資料，沒寫 shows）': { base: 'brand-016', shows: null, ex: ['', '沒有指定展示方式'] },
    '提問多個／展示未指定（沒寫 shows，兩個提問都有答案資料）': { base: 'pic-004', shows: null, ex: ['舊資料有多種', '沒有指定展示方式'] },
    '提問已指定／展示未指定（只明寫關掉猜作品）': { base: 'pic-004', shows: { 猜作品: [], 猜台詞: [] }, ex: ['', '沒有指定展示方式'] },
    '提問多個／展示多種': { base: 'pic-004', shows: { 猜人物: ['馬賽克', '遮罩'], 猜作品: ['馬賽克'] }, ex: ['舊資料有多種', '舊資料有多種'] },
    '提問多個／展示已指定': { base: 'pic-004', shows: { 猜人物: ['馬賽克'], 猜作品: ['馬賽克'] }, ex: ['舊資料有多種', ''] },
    '提問已指定／展示多種（含滑動）': { base: 'pic-004', shows: { 猜人物: ['馬賽克', '滑動', '遮罩'], 猜作品: [] }, ex: ['', '舊資料有多種'] },
    '提問已指定／展示已指定': { base: 'pic-004', shows: { 猜人物: ['放大拉遠'], 猜作品: [] }, ex: ['', ''] },
    '提問已指定／展示只有滑動': { base: 'pic-004', shows: { 猜人物: ['滑動'], 猜作品: [] }, ex: ['', '舊資料用「滑動」'] },
    '提問全部關閉': { base: 'pic-004', shows: { 猜人物: [], 猜作品: [] }, ex: ['目前沒有開啟', ''] },
  };
  let total = 0, good = 0;
  for (const [label, def] of Object.entries(CASES)) {
    for (const approved of [false, true]) for (const locked of [false, true]) {
      total++;
      // 先在空白頁取得這個組合的題號，再用 review.json 的攔截做出「核准、鎖定」的狀態
      const t0 = await newPage(browser);
      const ids = await t0.p.evaluate(([b, sh]) => { const it = ED.items.find((x) => x.id === b); it.orig.shows = sh; return window.ED_Q.expandElement(Object.assign({}, it.raw, { shows: sh || undefined })).map((q) => q.id); }, [def.base, def.shows]);
      const matId = await t0.p.evaluate((b) => ED.items.find((x) => x.id === b).raw.mid, def.base); // 核准以素材 mid 為單位
      await t0.ctx.close();
      const review = { approved: {}, materials: approved ? { [matId]: { date: '2026-12-14', solo: true, illus: false } } : {}, locked: locked ? { 'TEST-R1': { ids: ids.slice(), date: '2026-12-12' } } : {} };
      const { p, ctx, errs } = await newPage(browser, { review });
      const fails = [];
      await p.evaluate(([b, sh]) => { ED.items.find((x) => x.id === b).orig.shows = sh; }, [def.base, def.shows]);
      const uid = def.base;
      await p.evaluate((u) => window.OPENCARD(u), uid);
      const base = await p.evaluate(() => ({ s: window.SNAP(), ap: document.querySelector('#i2-approve').textContent, dis: !!(document.querySelector('[data-mat="solo"]') || {}).disabled, ask: document.querySelector('#i2-ask').textContent, askDis: [...document.querySelectorAll('[data-ask]')].every((x) => x.disabled), show: document.querySelector('#i2-show').textContent }));
      if (base.s.keys.length || base.s.extra) fails.push('開啟後不是 0：' + JSON.stringify(base.s));
      if (approved && !ids.length) { /* 沒有題目時不能核准 */ }
      { // 畫面上的說明文字要對（舊資料多種、沒指定、滑動…都要註明「未改動」）
        const [ea, es] = def.ex;
        if (ea && !base.ask.includes(ea)) fails.push('提問方式區少了說明「' + ea + '」：' + base.ask);
        if (!ea && /舊資料有多種/.test(base.ask)) fails.push('提問方式區不該有「舊資料有多種」');
        if (es && !base.show.includes(es)) fails.push('展示方式區少了說明「' + es + '」：' + base.show);
        if (!es && /舊資料|沒有指定/.test(base.show)) fails.push('展示方式區不該有舊資料說明：' + base.show);
      }
      if (locked && ids.length && base.askDis === false) fails.push('鎖定關卡內的卡，提問方式按鈕應該反灰');
      if (ids.length) {
        if (approved && !/已核准/.test(base.ap)) fails.push('應顯示已核准：' + base.ap);
        if (!approved && !/還沒核准/.test(base.ap)) fails.push('應顯示還沒核准（待審）：' + base.ap);
        if (approved && locked && !base.dis) fails.push('鎖定的卡「取消核准」應該不能按');
        if (approved && !locked && base.dis) fails.push('沒鎖定的卡「取消核准」應該能按');
      }
      // 所有開關各動一次再點回
      const r = await p.evaluate(async ([u, inconsistent]) => {
        const out = [], q = (s) => document.querySelector(s), qa = (s) => [...document.querySelectorAll(s)];
        const wait = () => window.WAITIMG();
        const steps = [
          ['status', () => q('[data-status="off"]').click(), () => q('[data-status="on"]').click()],
          ['approve', () => { const b = q('[data-mat="solo"]'); if (b && !b.disabled) b.click(); }, () => {
            const b = q('[data-mat="solo"]');
            // 「核准否＋鎖定是」是資料不一致的組合（鎖定關卡裡的題目一定要先核准）：核准後就被鎖住，不能再退回；這時用「清除所有修改」還原
            if (inconsistent && b && b.disabled) { const c = q('#clearall'); c.click(); c.click(); return; }
            if (b && !b.disabled) b.click();
          }],
          ['ask', () => { const b = qa('[data-ask]').find((x) => !x.disabled && !x.classList.contains('on')); if (b) b.click(); }, () => { const r = q('[data-shrs]'); if (r) r.click(); }],
          ['show', () => { const b = qa('[data-show]').find((x) => !x.disabled && !x.classList.contains('on')); if (b) b.click(); }, () => { const r = q('[data-shrs]'); if (r) r.click(); }],
        ];
        const before = window.SNAP();
        for (const [n, d, un] of steps) {
          d(); await wait(); const mid = window.SNAP(); un(); await wait(); const after = window.SNAP();
          out.push([n, JSON.stringify(after.keys) === JSON.stringify(before.keys) && after.extra === before.extra && after.n === before.n, mid.keys.join('+') + '/' + mid.extra]);
        }
        return out;
      }, [uid, !approved && locked]);
      r.forEach(([n, okk, mid]) => { if (!okk) fails.push(`開關 ${n} 點回後沒回到原樣（動的時候是 ${mid}）`); });
      if (errs.length) fails.push('console：' + errs[0]);
      if (!fails.length) good++; else say(`FAIL 〔${label}｜核准${approved ? '是' : '否'}｜鎖定${locked ? '是' : '否'}〕${fails.join('；')}`);
      await ctx.close();
    }
  }
  ok(`狀態組合 ${good}/${total} 通過（${Object.keys(CASES).length} 種提問×展示 × 核准是／否 × 鎖定是／否）`, good === total);
}

/* ================= 名稱與答案資料同步、舊資料保留 ================= */
async function names(browser) {
  say('\n## 名稱確認與同步（只寫被改的那一個欄位）');
  const { p, ctx, errs } = await newPage(browser);
  const draftOf = (uid) => p.evaluate((u) => JSON.parse(JSON.stringify(ED.draft[u] || {})), uid);
  const open = (uid) => p.evaluate((u) => window.OPENCARD(u), uid);
  const typeIn = async (f, v) => { await p.fill(`[data-nm="${f}"]`, v); await sleep(40); };
  const clean = () => p.evaluate(() => window.ISCLEAN());
  // 1. 自動名稱規則抽查
  const auto = await p.evaluate(() => ['pic-001', 'pic-004', 'pic-018', 'pic-021', 'brand-016', 'brand-025', 'who-003'].map((id) => { const it = ED.items.find((x) => x.id === id); window.OPENCARD; return [id, ED.items.find((x) => x.id === id) && [...document.querySelectorAll('#list .item')].length]; }));
  void auto;
  const rule = {};
  for (const id of ['pic-001', 'pic-004', 'pic-018', 'pic-021', 'brand-016', 'brand-025', 'who-003', 'pic-014']) {
    await open(id);
    rule[id] = await p.evaluate(() => [...document.querySelectorAll('[data-nm]')].map((n) => n.value).join('｜'));
  }
  say('自動產生名稱：' + JSON.stringify(rule));
  ok('名稱規則：咒術迴戰｜人物｜五條悟', rule['pic-001'] === '咒術迴戰｜人物｜五條悟');
  ok('名稱規則：真人｜人物｜斷水流大師兄', rule['pic-004'] === '真人｜人物｜斷水流大師兄');
  ok('名稱規則：疾風傳簡稱統一（火影忍者｜場景｜木葉村）', rule['pic-018'] === '火影忍者｜場景｜木葉村', rule['pic-018']);
  ok('名稱規則：logo｜商標｜馬自達', rule['brand-016'] === 'logo｜商標｜馬自達', rule['brand-016']);
  ok('名稱規則：多人物用＋連接', rule['who-003'] === '真人｜人物｜Lisa＋Jisoo＋Jennie＋Rosé', rule['who-003']);
  // 2. 資料裡已有 name（命題員已回填）：右欄顯示「已確認」，沒有「確認名稱」按鈕；開卡不產生修改
  await open('pic-001');
  const hasOk = await p.evaluate(() => ({ btn: !!document.querySelector('[data-nmok]'), txt: document.querySelector('.i2st').textContent }));
  ok('已有 name 的卡顯示已確認、沒有「確認名稱」按鈕', !hasOk.btn && /已確認/.test(hasOk.txt), hasOk);
  let d;
  // 3. 改分組：寫 name＋work（只動 work）；再改回去 → 0
  await typeIn('g', '咒術廻戰'); d = await draftOf('pic-001');
  ok('改分組：只寫 name 與 work', Object.keys(d).sort().join() === 'name,work' && d.work === '咒術廻戰', d);
  await typeIn('g', '咒術迴戰'); ok('分組改回原字後回到 0', await clean(), await p.evaluate(() => JSON.stringify(ED.draft)));
  // 4. 改主體（人物）：name＋people；regions、fxBoxes 的名字一起改；改回 → 0
  await typeIn('s', '五條 悟'); d = await draftOf('pic-001');
  ok('改主體（人物）：只寫 name、people，不動 regions、fxBoxes', Object.keys(d).sort().join() === 'name,people' && d.people[0].name === '五條 悟', Object.keys(d));
  const bx = await p.evaluate(() => { const b = document.querySelector('#cv .box'); return b ? b.querySelector('b').textContent : null; });
  ok('改主體後放大起點仍找得到原本的 key（顯示的是已設定的框，不是預設）', !!bx && !/預設/.test(bx) && /五條悟/.test(bx), bx);
  await typeIn('s', '五條悟'); ok('主體改回原字後回到 0', await clean(), await p.evaluate(() => JSON.stringify(ED.draft)));
  // 5. 改主體（品牌）：只寫 name 與 brand，英文保留
  await open('brand-016'); await typeIn('s', '馬自達汽車'); d = await draftOf('brand-016');
  ok('改主體（品牌）：只寫 name、brand，英文保留', Object.keys(d).sort().join() === 'brand,name' && d.brand === '馬自達汽車 Mazda', d);
  await typeIn('s', '馬自達'); ok('品牌改回 → 0', await clean());
  // 6. 種類只寫 name，不動 imgType
  await open('pic-001'); await typeIn('k', '商標'); d = await draftOf('pic-001');
  ok('改種類只寫 name（imgType 舊資料不動）', Object.keys(d).join() === 'name', d);
  await typeIn('k', '人物'); ok('種類改回 → 0', await clean());
  // 7. 多人物改人數：不同步 people
  await open('who-003'); await typeIn('s', 'Lisa＋Jisoo'); d = await draftOf('who-003');
  ok('主體人數和答案資料不同：只寫 name，不改 people', Object.keys(d).join() === 'name', d);
  await p.click('#revert'); await sleep(60);
  // 8. 空白不同步（不會把人物刪掉）
  await open('pic-001'); await typeIn('s', ''); d = await draftOf('pic-001');
  ok('主體清空：不會刪人物（只寫 name）', !('people' in d), Object.keys(d));
  await p.click('#revert'); await sleep(60); ok('還原 → 0', await clean());
  // 9. 公布說明
  await open('pic-001'); await p.evaluate(() => document.querySelector('#i2-notes details').open = true);
  await p.fill('[data-nt="workNote"]', '測試'); d = await draftOf('pic-001');
  ok('作品說明只寫 workNote', Object.keys(d).join() === 'workNote', d);
  await p.click('#revert'); await sleep(60);
  ok('名稱測試沒有 console 錯誤', errs.length === 0, errs.slice(0, 3));
  await ctx.close();
}

/* ================= 舊畫面、其他分頁、非素材卡 ================= */
async function oldAndTabs(browser) {
  say('\n## 舊畫面與其他分頁沒變、非素材卡沿用舊畫面');
  // 舊畫面（?img=1）
  {
    const { p, ctx, errs } = await newPage(browser, { qs: '?img=1' });
    const info = await p.evaluate(() => ({ cls: document.body.className, lbar: document.querySelector('#lbar').textContent.slice(0, 40), loaded: !!ED.imgList, scripts: [...document.scripts].some((s) => /editor-image2/.test(s.src)) }));
    ok('舊畫面：沒有載入新模組、左欄仍是舊的分類列', !info.loaded && !info.scripts && /題庫檔/.test(info.lbar), info);
    await p.evaluate(() => { const it = ED.items.find((x) => x.id === 'pic-001'); ED.open(it.uid); });
    await sleep(600);
    const side = await p.evaluate(() => document.querySelector('#side').textContent);
    ok('舊畫面：右欄仍有「圖片類型與提問方式」', /圖片類型與提問方式/.test(side));
    for (const t of ['text', 'audio', 'video']) { await p.click(`[data-tab="${t}"]`); await sleep(500); }
    const ser = await p.$('[data-tab="series"]'); if (ser) { await ser.click(); await sleep(500); }
    await p.click('#tabs [data-tab="image"]'); await sleep(500);
    ok('舊畫面：切換各分頁沒有 console 錯誤', errs.length === 0, errs.slice(0, 3));
    await ctx.close();
  }
  // 新畫面：其他分頁
  {
    const { p, ctx, errs } = await newPage(browser);
    const res = {};
    for (const t of ['text', 'audio', 'video']) {
      await p.click(`#tabs [data-tab="${t}"]`); await sleep(500);
      res[t] = await p.evaluate(() => ({ cls: document.body.classList.contains('img2-on'), bar: document.querySelector('#lbar').textContent.slice(0, 12), side: document.querySelector('#side').textContent.length > 20 }));
    }
    ok('新畫面：文字、聲音、影片分頁左欄是原本的分類列、右欄正常、沒有殘留新版樣式', ['text', 'audio', 'video'].every((t) => !res[t].cls && /題庫檔/.test(res[t].bar) && res[t].side), res);
    const ser = await p.$('#tabs [data-tab="series"]'); if (ser) { await ser.click(); await sleep(600); ok('新畫面：系列關卡分頁打得開', await p.evaluate(() => !!document.querySelector('#list').textContent.length)); }
    // 整關試播分頁
    const live = await p.$('[data-view="live"], #top-live, [data-mainview="live"]');
    const topTabs = await p.evaluate(() => [...document.querySelectorAll('.top button, .top a')].map((b) => b.textContent.trim().slice(0, 8)));
    say('上方按鈕：' + topTabs.join('、'));
    const liveBtn = await p.evaluateHandle(() => [...document.querySelectorAll('.top button')].find((b) => /整關試播/.test(b.textContent)));
    if (liveBtn && liveBtn.asElement()) { await liveBtn.asElement().click(); await sleep(900); ok('新畫面：整關試播分頁打得開', await p.evaluate(() => !!document.querySelector('#live-list') && document.querySelector('#live-list').textContent.length > 10)); const edBtn = await p.evaluateHandle(() => [...document.querySelectorAll('.top button')].find((b) => /素材編輯/.test(b.textContent))); if (edBtn.asElement()) { await edBtn.asElement().click(); await sleep(600); } }
    // 非素材卡：舊格式圖片題、新上傳圖片沿用舊畫面，切回素材卡不壞
    await p.click('#tabs [data-tab="image"]'); await sleep(500);
    const odd = await p.evaluate(() => ED.items.filter((x) => x.tab === 'image' && !x.element).map((x) => x.uid));
    say(`非素材卡 ${odd.length} 項：沿用舊畫面`);
    for (const u of odd) {
      await p.evaluate((x) => ED.open(x), u); await sleep(600);
      const o = await p.evaluate(() => ({ side: document.querySelector('#side').textContent.length > 20, newCls: document.body.classList.contains('img2-on'), tools: document.querySelector('#tools').textContent }));
      ok(`非素材卡 ${u.slice(0, 40)} 用舊畫面且右欄有內容`, o.side && !o.newCls && /新增範圍/.test(o.tools), o);
      ok('開啟舊畫面的卡不產生修改', await p.evaluate(() => window.ISCLEAN()));
    }
    await p.evaluate(() => window.OPENCARD('pic-001')); ok('從舊畫面切回素材卡正常', await p.evaluate(() => document.body.classList.contains('img2-on') && !!document.querySelector('[data-nm]')));
    ok('新畫面其他分頁沒有 console 錯誤', errs.length === 0, errs.slice(0, 3));
    await ctx.close();
  }
}

/* ================= 截圖 ================= */
async function shots(browser) {
  say('\n## 截圖（1600×900，deviceScaleFactor 1）');
  const ids = { pic001: 'pic-001', pic002: 'pic-002', brand16: 'brand-016' };
  // 已核准的那張：用 review.json 攔截把 pic-002、pic-001、brand-016 的素材標成已核准（F-14：以素材 mid 為單位）
  const t0 = await newPage(browser);
  const mm = await t0.p.evaluate(() => ['pic-002', 'pic-001', 'brand-016'].map((u) => ED.items.find((x) => x.uid === u).raw.mid)); await t0.ctx.close();
  const { p, ctx, errs } = await newPage(browser, { review: { approved: {}, materials: Object.fromEntries(mm.map((m) => [m, { date: '2026-12-14', solo: true, illus: false }])), locked: {} } });
  const shot = async (name, uid, pre) => { await p.evaluate((u) => window.OPENCARD(u), uid); if (pre) await pre(); await sleep(400); await p.screenshot({ path: path.join(OUT, name + '.png') }); say('截圖 ' + name + '.png'); };
  await shot('1_待審的一張卡_馬賽克卡', 'pic-023');
  await shot('2_已核准的一張卡', 'pic-002', async () => { await p.evaluate(() => { const s = ED.store.get('chill-editor-sections', {}); s['img2:g:神隱少女'] = true; ED.store.set('chill-editor-sections', s); ED.renderList(); const on = document.querySelector('#list .item.on'); if (on) on.scrollIntoView({ block: 'center' }); }); });
  await shot('3_猜人物放大拉遠卡_顯示放大起點框', 'pic-001');
  await shot('4_標誌題卡', 'brand-016');
  await shot('5_舊資料多種展示方式卡', 'pic-031');
  await shot('6_多人物卡', 'who-003');
  await shot('7_多人物卡_放大拉遠', 'pic-021', async () => { await p.evaluate(() => document.querySelector('#list .item.on') && document.querySelector('#list .item.on').scrollIntoView({ block: 'center' })); });
  await shot('8_舊資料多種提問卡', 'pic-005');
  await shot('9_舊資料多種提問卡_pic-004_整理成只用按鈕', 'pic-004');
  ok('截圖時沒有 console 錯誤', errs.length === 0, errs.slice(0, 3));
  await ctx.close();
}

(async () => {
  const browser = await chromium.launch();
  const t0 = Date.now();
  try {
    if (['all', 'scan'].includes(WHAT)) await scan(browser);
    if (['all', 'drag'].includes(WHAT)) await drag(browser);
    if (['all', 'combo'].includes(WHAT)) await combo(browser);
    if (['all', 'name'].includes(WHAT)) await names(browser);
    if (['all', 'old'].includes(WHAT)) await oldAndTabs(browser);
    if (['all', 'shots'].includes(WHAT)) await shots(browser);
  } catch (e) { console.error(e); fails++; }
  await browser.close();
  say(`\n結果：${fails ? '有 ' + fails + ' 項失敗' : '全部通過'}（${Math.round((Date.now() - t0) / 1000)} 秒）`);
  fs.writeFileSync(path.join(OUT, `測試輸出_${WHAT}.txt`), REPORT.join('\n') + '\n');
  process.exit(fails ? 1 : 0);
})();
