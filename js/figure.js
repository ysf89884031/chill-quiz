/* CHILL 益智問答：圖片元件
   - 圖片完整顯示，不切割
   - regions（區域）：{ name, kind, box: [左, 上, 寬, 高]（畫面百分比）, hide: 'mask'|'mosaic' }
     kind 為 字幕／作品名／浮水印／台標／標誌 時，出題時蓋住（預設遮罩），公布答案時露出；hide: 'blur' 一直模糊，公布時也不揭開
   - 鏡頭：從主題範圍的邊緣開始，逐步拉遠到整張圖；平移只在主題範圍內移動 */
(function () {
  const Q = window.QUIZ;
  const esc = Q.esc;
  const HIDE = ['字幕', '作品名', '浮水印', '台標', '標誌'];
  Q.HIDE_KINDS = HIDE;

  Q.figHTML = (src, regions, opts) => {
    opts = opts || {};
    const masks = (regions || []).filter((r) => HIDE.includes(r.kind)).map((r) => {
      const [x, y, w, h] = r.box; const mode = r.hide || 'mask';
      return `<div class="fig-mask m-${mode}" data-box="${r.box.join(',')}" style="left:${x}%;top:${y}%;width:${w}%;height:${h}%">${mode === 'mask' ? `<span>${esc(r.kind)}</span>` : '<canvas></canvas>'}</div>`;
    }).join('');
    // 局部特效（素材卡 fxBoxes）：mosBox 只在這範圍打馬賽克；silBox 只把這範圍變剪影（同一張圖疊一層、裁成範圍大小）
    const at = (b) => `left:${b[0]}%;top:${b[1]}%;width:${b[2]}%;height:${b[3]}%`;
    const mos = opts.mosaic ? `<canvas class="fig-mos${opts.mosBox ? ' part' : ''}"${opts.mosBox ? ` data-box="${opts.mosBox.join(',')}" style="${at(opts.mosBox)}"` : ''}></canvas>` : '';
    const sb = opts.silBox, sil = sb ? `<img class="fig-sil" src="${esc(Q.url(src))}" alt="" draggable="false" style="clip-path:inset(${sb[1]}% ${Math.max(0, 100 - sb[0] - sb[2])}% ${Math.max(0, 100 - sb[1] - sb[3])}% ${sb[0]}%)">` : '';
    return `<div class="fig ${opts.cls || ''}"><div class="fig-vp"><div class="fig-cam">
      <img class="fig-img" src="${esc(Q.url(src))}" alt="" draggable="false">${sil}${mos}${masks}
    </div></div></div>`;
  };

  // 圖片載入後：計算完整顯示的位置，畫好馬賽克遮蓋
  Q.figMount = (fig, done) => {
    if (!fig) return;
    const img = fig.querySelector('.fig-img');
    const go = () => { layout(fig); drawMasks(fig); if (done) done(); };
    if (img.complete && img.naturalWidth) go(); else img.addEventListener('load', go, { once: true });
  };
  function layout(fig) {
    const img = fig.querySelector('.fig-img');
    const FW = fig.clientWidth, FH = fig.clientHeight, r = img.naturalWidth / img.naturalHeight;
    let w, h;
    if (FW / FH > r) { h = FH; w = FH * r; } else { w = FW; h = FW / r; }
    const vp = fig.querySelector('.fig-vp');
    Object.assign(vp.style, { width: w + 'px', height: h + 'px', left: (FW - w) / 2 + 'px', top: (FH - h) / 2 + 'px' });
    fig._g = { FW, FH, w, h, ox: (FW - w) / 2, oy: (FH - h) / 2 };
  }
  function pixelate(img, cv, sx, sy, sw, sh, block) {
    const W = cv.width, H = cv.height, g = cv.getContext('2d');
    const tw = Math.max(1, Math.round(W / block)), th = Math.max(1, Math.round(H / block));
    const off = document.createElement('canvas'); off.width = tw; off.height = th;
    off.getContext('2d').drawImage(img, sx, sy, sw, sh, 0, 0, tw, th);
    g.imageSmoothingEnabled = false; g.clearRect(0, 0, W, H); g.drawImage(off, 0, 0, tw, th, 0, 0, W, H);
  }
  function drawMasks(fig) {
    const img = fig.querySelector('.fig-img'), nw = img.naturalWidth, nh = img.naturalHeight;
    fig.querySelectorAll('.m-mosaic').forEach((m) => {
      const [x, y, w, h] = m.dataset.box.split(',').map(Number);
      const cv = m.querySelector('canvas'); cv.width = Math.max(4, m.offsetWidth); cv.height = Math.max(4, m.offsetHeight);
      pixelate(img, cv, (x / 100) * nw, (y / 100) * nh, (w / 100) * nw, (h / 100) * nh, Math.max(10, cv.height / 3));
    });
    // 一直模糊（浮水印、台標）：取稍大一圈的畫面縮小再放大，邊緣柔化，公布答案時也不揭開
    fig.querySelectorAll('.m-blur').forEach((m) => {
      const [x, y, w, h] = m.dataset.box.split(',').map(Number);
      const cv = m.querySelector('canvas'); cv.width = Math.max(4, m.offsetWidth); cv.height = Math.max(4, m.offsetHeight);
      const g = cv.getContext('2d'), tw = Math.max(2, Math.round(cv.width / 24)), th = Math.max(2, Math.round(cv.height / 24));
      const off = document.createElement('canvas'); off.width = tw; off.height = th;
      off.getContext('2d').drawImage(img, (x / 100) * nw, (y / 100) * nh, (w / 100) * nw, (h / 100) * nh, 0, 0, tw, th);
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
      g.filter = 'blur(10px)'; g.drawImage(off, -12, -12, cv.width + 24, cv.height + 24);
    });
  }
  // 整張圖馬賽克：level 越小越清楚；null 表示清楚
  const MOS = [44, 22, 11, 6];
  Q.figMosaic = (fig, level) => {
    const cv = fig.querySelector('.fig-mos'); if (!cv || !fig._g) return;
    const img = fig.querySelector('.fig-img');
    const bx = cv.dataset.box ? cv.dataset.box.split(',').map(Number) : [0, 0, 100, 100]; // 局部馬賽克：只畫範圍內
    cv.width = Math.max(2, Math.round(fig._g.w * bx[2] / 100)); cv.height = Math.max(2, Math.round(fig._g.h * bx[3] / 100));
    cv.hidden = level == null;
    // 整張馬賽克時把底下的原圖藏起來：透明底的圖（例：去背 LOGO）色塊會半透明，不藏會透出清楚的原圖（2026-12-19）
    fig.classList.toggle('mos-all', level != null && bx[0] <= 0 && bx[1] <= 0 && bx[2] >= 100 && bx[3] >= 100);
    const nw = img.naturalWidth, nh = img.naturalHeight;
    // 範圍小的時候色塊跟著變小，至少切成約 4 格
    if (level != null) pixelate(img, cv, (bx[0] / 100) * nw, (bx[1] / 100) * nh, (bx[2] / 100) * nw, (bx[3] / 100) * nh, Math.min(MOS[Math.min(level, MOS.length - 1)], Math.max(4, Math.min(cv.width, cv.height) / 4)));
  };

  // 鏡頭位置：讓 box（百分比）剛好填滿畫面；靠近邊緣時不拉出空白
  Q.figView = (fig, box, opt) => {
    const g = fig._g; opt = opt || {};
    if (!g || !box) return { tx: 0, ty: 0, s: 1 };
    const [bx, by, bw, bh] = box;
    const px = (bx / 100) * g.w, py = (by / 100) * g.h, pw = Math.max(1, (bw / 100) * g.w), ph = Math.max(1, (bh / 100) * g.h);
    const s = opt.s != null ? opt.s : Math.max(1, Math.min(6, Math.min(g.FW / pw, g.FH / ph) * (opt.extra || 1)));
    const cx = opt.cx != null ? opt.cx : px + pw / 2, cy = opt.cy != null ? opt.cy : py + ph / 2;
    const axis = (F, o, len, c) => {
      const span = s * len; const t = F / 2 - o - s * c;
      return span >= F ? Math.min(-o, Math.max(F - o - span, t)) : (F - span) / 2 - o;
    };
    return { tx: axis(g.FW, g.ox, g.w, cx), ty: axis(g.FH, g.oy, g.h, cy), s };
  };
  // 放大拉遠：以起點框中心為中心、倍率 s（1～6）看原圖；水平垂直都置中，碰到圖片邊緣才往內推（不出圖）
  // 第 n 步（共 reveal 段）：s ＝ s0 ＋ (1 − s0) × n / reveal，s0 ＝ Q.figView(fig, box).s
  Q.figZoomAt = (fig, box, s) => Q.figView(fig, box, { s: Math.max(1, Math.min(6, s)) });
  Q.figLerp = (a, b, t) => ({ tx: a.tx + (b.tx - a.tx) * t, ty: a.ty + (b.ty - a.ty) * t, s: a.s + (b.s - a.s) * t });
  const tf = (v) => `translate(${v.tx}px, ${v.ty}px) scale(${v.s})`;
  Q.figSet = (fig, v, animate) => {
    const cam = fig.querySelector('.fig-cam');
    Q.figStop(fig);
    cam.style.transition = animate ? 'transform 1.1s cubic-bezier(.3,.9,.3,1)' : 'none';
    cam.style.transform = tf(v);
  };
  // 平移：放大後只在 box 範圍內來回移動
  Q.figPan = (fig, box) => {
    const g = fig._g; if (!g || !box) return;
    const [bx, by, bw, bh] = box;
    const px = (bx / 100) * g.w, py = (by / 100) * g.h, pw = (bw / 100) * g.w, ph = (bh / 100) * g.h;
    const s = Math.max(1.4, Math.min(6, Math.min(g.FW / pw, g.FH / ph) * 1.8));
    const ww = g.FW / s, wh = g.FH / s;
    const rng = (p, len, win) => (win >= len ? [p + len / 2, p + len / 2] : [p + win / 2, p + len - win / 2]);
    const [x1, x2] = rng(px, pw, ww), [y1, y2] = rng(py, ph, wh);
    const a = Q.figView(fig, box, { extra: s / Math.min(g.FW / pw, g.FH / ph), cx: x1, cy: y1 });
    const b = Q.figView(fig, box, { extra: s / Math.min(g.FW / pw, g.FH / ph), cx: x2, cy: y2 });
    const cam = fig.querySelector('.fig-cam');
    Q.figStop(fig);
    cam.style.transition = 'none'; cam.style.transform = tf(a);
    if (cam.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      fig._anim = cam.animate([{ transform: tf(a) }, { transform: tf(b) }], { duration: 7000, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' });
    }
  };
  Q.figStop = (fig) => { if (fig && fig._anim) { const cam = fig.querySelector('.fig-cam'); const cur = getComputedStyle(cam).transform; fig._anim.cancel(); fig._anim = null; cam.style.transition = 'none'; cam.style.transform = cur; void cam.offsetWidth; } };
  Q.figReveal = (fig, on) => { if (fig) fig.classList.toggle('revealed', !!on); };

  // 區域工具：主體範圍（「主體」區域，否則所有人物的聯集）
  Q.unionBox = (boxes) => {
    if (!boxes.length) return null;
    const x1 = Math.min(...boxes.map((b) => b[0])), y1 = Math.min(...boxes.map((b) => b[1]));
    const x2 = Math.max(...boxes.map((b) => b[0] + b[2])), y2 = Math.max(...boxes.map((b) => b[1] + b[3]));
    return [x1, y1, x2 - x1, y2 - y1];
  };
  Q.subjectBox = (regions) => {
    regions = regions || [];
    const main = regions.find((r) => r.kind === '主體');
    return main ? main.box : Q.unionBox(regions.filter((r) => r.kind === '人物').map((r) => r.box));
  };
})();
