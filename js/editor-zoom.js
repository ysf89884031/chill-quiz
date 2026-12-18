/* 題庫編輯頁：放大起點的「每一步實際看到的範圍」與預設框比例（2026-12-18 老大）
   - 投影端算法（只讀、不改）：js/figure.js Q.figView／Q.figZoomAt（s0＝min(畫框寬/框寬, 畫框高/框高)，限制 1～6 倍；
     第 n 步 s＝s0＋(1−s0)×n/reveal，以起點框中心置中，碰到圖邊才往內推）與 js/types/open.js hintsOf／viewE
     （zoom 預設 hints＝1、reveal＝2：揭曉前只有「縮小 1」一步；題目自己寫 hints 就照它的段數）。第 0 步（開場）不畫，揭曉＝全圖。
   - 投影畫框（.e-frame）依圖片比例縮放，畫框比例＝圖片比例，所以以「寬 1000、高 1000/比例」的畫框換算；結果用圖片百分比座標。
   - 這裡全是純函式，不碰 DOM（drawSteps 除外）；ED.zoom 給 editor-image.js、editor-image2.js 共用。 */
(function () {
  'use strict';
  if (!window.ED) return;
  const clampN = (v, a, b) => Math.min(b, Math.max(a, v));
  const HINT_DEFAULT = 1; // 同 js/types/open.js hintsOf（放大拉遠預設 1，其他特效 2；這裡只處理放大拉遠）
  const revealOf = (raw) => (raw && raw.hints != null ? clampN(+raw.hints || 0, 0, 4) : HINT_DEFAULT) + 1;
  // 同 Q.figView：box 為 [x,y,w,h]（%），r＝圖片寬/高；回傳 {tx,ty,s}（畫框 1000 × 1000/r）
  function view(box, r, sOpt) {
    const FW = 1000, FH = 1000 / r, w = FW, h = FH, ox = 0, oy = 0;
    const [bx, by, bw, bh] = box, px = (bx / 100) * w, py = (by / 100) * h, pw = Math.max(1, (bw / 100) * w), ph = Math.max(1, (bh / 100) * h);
    const s = sOpt != null ? Math.max(1, Math.min(6, sOpt)) : Math.max(1, Math.min(6, Math.min(FW / pw, FH / ph)));
    const cx = px + pw / 2, cy = py + ph / 2;
    const axis = (F, o, len, c) => { const span = s * len, t = F / 2 - o - s * c; return span >= F ? Math.min(-o, Math.max(F - o - span, t)) : (F - span) / 2 - o; };
    return { tx: axis(FW, ox, w, cx), ty: axis(FH, oy, h, cy), s, w, h };
  }
  // 第 1 ～ reveal-1 步各自看到的範圍：[{n, x, y, w, h}]（圖片百分比）；第 0 步（開場）不產生
  function steps(box, r, reveal) {
    if (!Array.isArray(box) || box.length !== 4 || !(r > 0)) return [];
    const s0 = view(box, r).s, out = [];
    for (let n = 1; n < reveal; n++) {
      const v = view(box, r, s0 + (1 - s0) * n / reveal);
      out.push({ n, x: (-v.tx / v.s) / v.w * 100, y: (-v.ty / v.s) / v.h * 100, w: 100 / v.s, h: 100 / v.s });
    }
    return out;
  }
  // 預設框：和原圖同長寬比例（百分比座標下＝寬%＝高%），面積沿用原本預設框，中心不變、不超出圖邊
  function ratioBox(base, r) {
    if (!Array.isArray(base) || base.length !== 4 || !(r > 0)) return base;
    const [x, y, w, h] = base, side = clampN(Math.sqrt(Math.max(1, w) * Math.max(1, h)), 2, 100);
    const cx = x + w / 2, cy = y + h / 2;
    return [clampN(cx - side / 2, 0, 100 - side), clampN(cy - side / 2, 0, 100 - side), side, side].map((v) => Math.round(v * 10) / 10);
  }
  // 等比改大小（原圖比例：圖片百分比座標下寬%＝高%）。h＝拖拉的把手（nw、n、ne、e、se、s、sw、w），dx／dy＝百分比位移；
  // 對角（或對邊）固定不動、邊把手時另一軸置中；回傳新框，不出圖邊、邊長至少 2
  function resizeLocked(box, h, dx, dy) {
    const [x, y, w, hh] = box, base = Math.sqrt(Math.max(1, w) * Math.max(1, hh));
    const kx = h.includes('e') ? (w + dx) / w : h.includes('w') ? (w - dx) / w : null;
    const ky = h.includes('s') ? (hh + dy) / hh : h.includes('n') ? (hh - dy) / hh : null;
    const k = kx != null && ky != null ? (Math.abs(kx - 1) >= Math.abs(ky - 1) ? kx : ky) : kx != null ? kx : ky != null ? ky : 1;
    const ax = h.includes('w') ? x + w : h.includes('e') ? x : x + w / 2, ay = h.includes('n') ? y + hh : h.includes('s') ? y : y + hh / 2;
    const room = (a, mode) => (mode === 'lo' ? a : mode === 'hi' ? 100 - a : 2 * Math.min(a, 100 - a));
    const mx = h.includes('w') ? 'lo' : h.includes('e') ? 'hi' : 'c', my = h.includes('n') ? 'lo' : h.includes('s') ? 'hi' : 'c';
    const side = clampN(base * k, 2, Math.max(2, Math.min(room(ax, mx), room(ay, my))));
    const nx = mx === 'lo' ? ax - side : mx === 'hi' ? ax : ax - side / 2, ny = my === 'lo' ? ay - side : my === 'hi' ? ay : ay - side / 2;
    return [clampN(nx, 0, 100 - side), clampN(ny, 0, 100 - side), side, side];
  }
  // 鍵盤 Shift＋方向鍵等比改大小（左上角固定）：右／下放大、左／上縮小
  function growLocked(box, d) {
    const [x, y, w, hh] = box, base = Math.sqrt(Math.max(1, w) * Math.max(1, hh));
    const side = clampN(base + d, 2, Math.max(2, Math.min(100 - x, 100 - y)));
    return [x, y, side, side];
  }
  const LABEL = ['', '縮小 1', '縮小 2', '縮小 3', '縮小 4'];
  // 在 canvas（.canvas）上畫每一步的外框（淡→深）；先清掉舊的
  function drawSteps(cv, box, r, reveal) {
    if (!cv) return;
    cv.querySelectorAll('.zstep').forEach((n) => n.remove());
    steps(box, r, reveal).forEach((s) => {
      const d = document.createElement('div');
      d.className = `zstep z${Math.min(s.n, 4)}`; d.dataset.n = s.n; d.dataset.src = JSON.stringify(box.map((v) => Math.round(v * 100) / 100)); /* 算外框用的放大起點框（測試對照用） */ d.dataset.b = JSON.stringify([s.x, s.y, s.w, s.h].map((v) => Math.round(v * 100) / 100));
      d.style.cssText = `left:${s.x}%;top:${s.y}%;width:${s.w}%;height:${s.h}%`;
      d.innerHTML = `<i>${LABEL[s.n] || '縮小 ' + s.n}</i>`;
      cv.appendChild(d);
    });
    placeLabels(cv);
  }
  // 外框標籤預設在外框右下角（框內）；若壓到黃框「放大起點」標籤、其他外框標籤，或被圖邊切掉，依序換到左下、右上、左上
  const hit = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  function placeLabels(cv) {
    const im = cv.querySelector('img'); if (!im) return;
    const cr = cv.getBoundingClientRect();
    const fit = (q) => q.left >= cr.left - 0.5 && q.right <= cr.right + 0.5 && q.top >= cr.top - 0.5 && q.bottom <= cr.bottom + 0.5;
    cv.querySelectorAll('.box.zoomb').forEach((d) => { // 黃框「放大起點」標籤：框上方 → 框下方 → 框內左上 → 框內右上，選第一個不被圖邊切掉的
      const y = d.querySelector('b'); if (!y) return; let pick = 'a';
      for (const c of ['a', 'b', 'i', 'r']) { d.dataset.lp = c; if (fit(y.getBoundingClientRect())) { pick = c; break; } }
      d.dataset.lp = pick;
    });
    const avoid = [...cv.querySelectorAll('.box b')].map((n) => n.getBoundingClientRect());
    cv.querySelectorAll('.zstep').forEach((d) => {
      const i = d.querySelector('i'); if (!i) return;
      let best = null;
      for (const c of ['br', 'bl', 'tr', 'tl']) {
        d.dataset.corner = c; const q = i.getBoundingClientRect();
        if (fit(q) && !avoid.some((a) => hit(q, a))) { best = c; break; }
      }
      d.dataset.corner = best || 'br'; avoid.push(i.getBoundingClientRect());
    });
  }
  // 圖片比例（寬/高）：載入過就同步回傳，沒載入過先載入、完成後呼叫 cb
  const RC = {};
  function ratio(src, cb) {
    if (RC[src]) return RC[src];
    const im = new Image(); im.onload = () => { RC[src] = im.naturalWidth / im.naturalHeight; if (cb) cb(RC[src]); }; im.src = src;
    return 0;
  }
  const seed = (src, r) => { if (r > 0) RC[src] = r; };
  ED.zoom = { resizeLocked, growLocked, placeLabels, seed, revealOf, view, steps, ratioBox, drawSteps, ratio, LABEL };
})();
