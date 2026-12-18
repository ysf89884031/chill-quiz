/* 題庫編輯頁：放大起點的「每一步實際看到的範圍」與預設框比例（2026-12-18 老大）
   - 投影端算法（只讀、不改）：js/figure.js Q.figView（scale＝min(畫框寬/框寬, 畫框高/框高)，限制 1～6 倍，以框中心置中、不超出圖邊）
     與 js/types/open.js viewE（第 n 步＝Q.figLerp(figView(box), 全圖, n / reveal)；reveal＝plan(q).reveal＝hints + 1，hints 預設 2，所以放大拉遠是
     第 0 步開場、第 1 次縮小、第 2 次縮小，第 3 步＝全圖＋答案）。
   - 投影畫框（.e-frame）依圖片比例縮放，畫框比例＝圖片比例，所以以「寬 1000、高 1000/比例」的畫框換算；結果用圖片百分比座標。
   - 這裡全是純函式，不碰 DOM（drawSteps 除外）；ED.zoom 給 editor-image.js、editor-image2.js 共用。 */
(function () {
  'use strict';
  if (!window.ED) return;
  const clampN = (v, a, b) => Math.min(b, Math.max(a, v));
  const HINT_DEFAULT = 2; // 同 js/types/open.js hintsOf
  const revealOf = (raw) => (raw && raw.hints != null ? clampN(+raw.hints || 0, 0, 4) : HINT_DEFAULT) + 1;
  // 同 Q.figView：box 為 [x,y,w,h]（%），r＝圖片寬/高；回傳 {tx,ty,s}（畫框 1000 × 1000/r）
  function view(box, r) {
    const FW = 1000, FH = 1000 / r, w = FW, h = FH, ox = 0, oy = 0;
    const [bx, by, bw, bh] = box, px = (bx / 100) * w, py = (by / 100) * h, pw = Math.max(1, (bw / 100) * w), ph = Math.max(1, (bh / 100) * h);
    const s = Math.max(1, Math.min(6, Math.min(FW / pw, FH / ph)));
    const cx = px + pw / 2, cy = py + ph / 2;
    const axis = (F, o, len, c) => { const span = s * len, t = F / 2 - o - s * c; return span >= F ? Math.min(-o, Math.max(F - o - span, t)) : (F - span) / 2 - o; };
    return { tx: axis(FW, ox, w, cx), ty: axis(FH, oy, h, cy), s, w, h };
  }
  // 第 0 ～ reveal-1 步各自看到的範圍：[{n, x, y, w, h}]（圖片百分比）
  function steps(box, r, reveal) {
    if (!Array.isArray(box) || box.length !== 4 || !(r > 0)) return [];
    const a = view(box, r), out = [];
    for (let n = 0; n < reveal; n++) {
      const t = n / reveal, tx = a.tx * (1 - t), ty = a.ty * (1 - t), s = a.s + (1 - a.s) * t;
      out.push({ n, x: (-tx / s) / a.w * 100, y: (-ty / s) / a.h * 100, w: 100 / s, h: 100 / s });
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
  const LABEL = ['開場', '縮小 1', '縮小 2', '縮小 3', '縮小 4'];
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
  }
  // 圖片比例（寬/高）：載入過就同步回傳，沒載入過先載入、完成後呼叫 cb
  const RC = {};
  function ratio(src, cb) {
    if (RC[src]) return RC[src];
    const im = new Image(); im.onload = () => { RC[src] = im.naturalWidth / im.naturalHeight; if (cb) cb(RC[src]); }; im.src = src;
    return 0;
  }
  const seed = (src, r) => { if (r > 0) RC[src] = r; };
  ED.zoom = { seed, revealOf, view, steps, ratioBox, drawSteps, ratio, LABEL };
})();
