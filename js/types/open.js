/* 題型：open 問答題（沒有選項，公布答案）
   版型：D 問答揭曉｜E 看圖揭曉｜G 聽音猜題｜H 影片題｜J 歌詞填空｜K 錯棚現場
   自動判斷：play 是「錯棚現場」或題目文字有［錯詞|正確詞|出處］→ K；有聲音 → G；有影片 → H；有圖片 → E；其他 → D（可用 "template" 指定）
   K 錯棚現場：question = {"image": 作品圖, "text": 句子}，錯詞寫成［錯詞|正確詞|錯詞出處作品］；每一步由左到右揭開一個錯詞，
     揭完最後一個＝公布答案。answer 可省略（自動用正確詞以「、」連接）
   E 的揭曉效果 "effect"：zoom 從主題範圍拉遠｜pan 在主題範圍內平移｜mosaic 馬賽克→清晰｜silhouette 剪影→顯現
     ｜rotate 轉向（顛倒翻轉→逐步轉正）｜mosaic-rotate 馬賽克加轉向｜swap 換成答案圖（預設）
     "effects": ["mosaic", "rotate", …] 每次出題從清單隨機挑一個（build 時決定，同一個題組固定）
     "focusBox": [左, 上, 寬, 高] 主題範圍（百分比）；舊寫法 "focus": [x, y] 放大中心
     "regions"：字幕、作品名等區域，出題時蓋住、公布時露出（見 js/figure.js）
     "hints": 揭曉前的提示段數（mosaic、zoom 預設 1＝4 個畫面：起點 → 一段提示 → 原圖（完整清楚、還沒有答案） → 公布；其他效果預設 2）
   answer = {"video", "start", "end", "text"}：影片和題目相同 → H 公布時接著播後段；不同（或題目沒有影片）→ 公布後放大播放這支影片
   "reveal": {"video", "start", "end", "text"}：揭曉影片（看片猜作品／聽片頭曲猜作品的答案頁片頭），E／G／H／D 都可用，優先於 answer 的影片
   H：question.video 加 "muted": true＝靜音片段（重播也靜音、背景音樂不讓位、右上角標「🔇 靜音片段」）；
     "regions" 的字幕／作品名／台標…（百分比＝16:9 畫面）在影片上蓋遮罩，公布時露出 */
(function () {
  const Q = window.QUIZ;
  const esc = Q.esc;
  // 放大縮小、馬賽克預設 1 段：起點／最模糊 → 縮小一段／清楚一點 → 原圖（還沒有答案）→ 解答（原圖與解答分開按，老大 2026-12-22），其他效果預設 2
  const hintsOf = (q, eff) => (q.hints != null ? Math.max(0, Math.min(4, +q.hints)) : eff === 'zoom' || eff === 'mosaic' ? 1 : 2);
  const ORIG_STEP = ['zoom', 'mosaic'];   // 公布前多一步「原圖」的展示方式
  const effectOf = (q, ctx) => (ctx && ctx.opts && ctx.opts.effect) || q.effect || 'swap';
  const STEPPED = ['mosaic', 'rotate', 'mosaic-rotate', 'tiles'];
  // 答案文字只在空白處換行（每個詞不拆開）
  const words = (t) => String(t || '').split(/\s+/).filter(Boolean).map((w) => `<i class="w">${esc(w)}</i>`).join(' ');
  const ansCard = (q, cls) => {
    const a = Q.blk(q.answer);
    // 素材卡插圖（answer 有 mid）保留原比例、不裁切不補邊（老大 2026-12-21，航海王「非常召集」M-0109 漫畫畫面不是 16:9）
    const media = a.image || a.anim ? Q.blkHTML(Object.assign({}, a, { text: '' }), { noCap: true, cls: a.mid ? 'ans-media ans-nat' : 'ans-media' }) : '';
    // 答案字數多時縮小字級（例如「Lady Gaga & Bruno Mars〈Die With A Smile〉」），框的高度也會跟著內容長高
    // 英數字約半個字寬，以「全形字數」估算長度
    const txt = a.text || Q.blkText(a), len = [...txt].reduce((n, c) => n + (/[\x20-\x7e]/.test(c) ? 0.55 : 1), 0);
    const sz = len > 24 ? ' xlong' : len > 15 ? ' long' : '';
    return `<div class="ans-card ${cls || ''}${sz}">${media}<div class="ans-body"><small>答案</small><b>${esc(txt)}</b>${q.note ? `<span>${esc(Q.noteShow(q))}</span>` : ''}</div></div>`;
  };

  /* ---------- E：看圖揭曉 ---------- */
  const boxOf = (q) => q.focusBox || (q.focus ? [q.focus[0] - 16, q.focus[1] - 16, 32, 32] : null);
  // 每個特效各自的範圍框（素材卡 fxBoxes → q.fxBox）：zoom 起點、pan 移動範圍；mosaic／tiles／silhouette 只處理這個範圍
  const fxBoxOf = (q, eff) => (q.fxBox && Q.isBox(q.fxBox[eff]) ? q.fxBox[eff] : null);
  const camBoxOf = (q, eff) => fxBoxOf(q, eff) || boxOf(q);
  const figOpts = (q, eff) => {
    const sil = eff === 'silhouette' ? fxBoxOf(q, 'silhouette') : null;
    return { mosaic: eff.includes('mosaic'), mosBox: eff.includes('mosaic') ? fxBoxOf(q, 'mosaic') : null,
      silBox: sil, cls: eff === 'silhouette' && !sil ? 'fx-sil' : '' };
  };
  function viewE(el, q, n, animate) {
    const fig = el.querySelector('.fig'); if (!fig || !fig._g) return;
    const eff = el._eff || effectOf(q), box = camBoxOf(q, eff);
    const p0 = Q.types.open.plan(q, el._ctx), p = { orig: p0.orig ? p0.orig - 1 : 0, reveal: p0.reveal - 1 };   // 第 0 步還沒出圖：畫面效果的步數從出圖那一步起算
    n = Math.max(0, n - 1);
    const revealed = n >= (p.orig || p.reveal);   // 畫面是否已經是原圖（原圖那一步起就完整清楚，答案到公布才出現）
    const full = { tx: 0, ty: 0, s: 1 };
    // 放大拉遠：第 n 步倍率 s0＋(1−s0)×n/orig（orig＝原圖那一步），中心固定在起點框中心，碰邊才內推
    if (eff === 'zoom' && box) Q.figSet(fig, revealed ? full : (() => { const s0 = Q.figView(fig, box).s; return Q.figZoomAt(fig, box, s0 + (1 - s0) * n / (p.orig || p.reveal)); })(), animate);
    else if (eff === 'pan' && box) { if (revealed) Q.figSet(fig, full, animate); else Q.figPan(fig, box); }
    else Q.figSet(fig, full, false);
    if (eff.includes('mosaic')) Q.figMosaic(fig, revealed ? null : n);
    if (eff === 'tiles') { // 遮罩：色塊逐步掀開
      const ts = [...fig.querySelectorAll('.fig-tiles i')], k = revealed ? ts.length : Math.round(ts.length * (0.2 + 0.8 * n / p.reveal));
      ts.forEach((t) => t.classList.toggle('off', +t.dataset.o < k));
    }
    if (eff.includes('rotate')) { // 顛倒＋左右翻轉 → 逐步轉正
      const k = revealed ? 0 : 1 - n / p.reveal, vp = fig.querySelector('.fig-vp');
      vp.style.transition = animate ? 'transform .9s cubic-bezier(.3,.7,.2,1)' : 'none';
      vp.style.transform = k ? `rotate(${Math.round(180 * k)}deg) scaleX(${n === 0 ? -1 : 1})` : '';
    }
  }

  // 圖片框依圖片比例放到最大；有換答案圖時，公布答案會換成答案圖的比例
  const ratioOf = (src) => new Promise((res) => { if (!src) return res(null); const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = Q.url(src); });
  // 遮罩：5×3 色塊，掀開順序依題號固定
  function addTiles(cam, id, box) {
    if (!cam) return;
    const N = 15, order = [...Array(N).keys()], r = Q.rng(Q.hash(String(id)));
    for (let i = N - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    const at = box ? ` style="inset:auto;left:${box[0]}%;top:${box[1]}%;width:${box[2]}%;height:${box[3]}%"` : ''; // 局部色塊：只蓋範圍
    cam.insertAdjacentHTML('beforeend', `<div class="fig-tiles${box ? ' part' : ''}"${at}>${order.map((o) => `<i data-o="${o}"></i>`).join('')}</div>`);
  }
  function fitE(el, qsrc, asrc, tbox, abox, done, feather) {
    Promise.all([ratioOf(qsrc), ratioOf(asrc)]).then(([iq, ia]) => {
      const st = el.querySelector('.e-stage'); if (!st) return;
      const W = st.clientWidth, H = st.clientHeight;
      const size = (im) => { if (!im || !W || !H) return null; const r = im.naturalWidth / im.naturalHeight; let w = W, h = W / r; if (h > H) { h = H; w = H * r; } return [Math.round(w), Math.round(h)]; };
      el._szQ = size(iq); el._szA = size(ia);
      // 題目區寬度改變（手機搶答右側名次出現／收起）時重算圖片框
      el._refit = () => {
        const s2 = el.querySelector('.e-stage'); if (!s2) return;
        const W2 = s2.clientWidth, H2 = s2.clientHeight;
        const size2 = (im) => { if (!im || !W2 || !H2) return null; const r = im.naturalWidth / im.naturalHeight; let w = W2, h = W2 / r; if (h > H2) { h = H2; w = H2 * r; } return [Math.round(w), Math.round(h)]; };
        el._szQ = size2(iq); el._szA = size2(ia);
        sizeE(el, false);
        Q.figMount(el.querySelector('.fig'), done);
      };
      // 文字區的底色決定字的顏色（淺底用深字）
      const tone = (im, bx, node) => { if (im && bx && node) node.classList.add(lightAt(im, bx) ? 'on-light' : 'on-dark'); };
      tone(iq, tbox, el.querySelector('.e-qbox'));
      if (feather) {
        const bn = el.querySelector('.e-banner.in-box'); if (bn) bn.classList.add('on-dark');
        if (ia && hasAlpha(ia)) el.querySelector('.e-frame').classList.add('cut'); // 去背的產品圖：不淡出，直接放在背景上
      }
      else tone(ia || iq, abox, el.querySelector('.e-banner.in-box'));
      sizeE(el, false);
      done();
      fitText(el.querySelector('.e-qbox'));
    });
  }
  function sizeE(el, animate) {
    const fr = el.querySelector('.e-frame'), sz = (el._rev && el._szA) || el._szQ; if (!fr || !sz) return;
    fr.style.transition = animate ? '' : 'none';
    fr.style.width = sz[0] + 'px'; fr.style.height = sz[1] + 'px';
    if (el._rev) setTimeout(() => fitText(el.querySelector('.e-banner.in-box')), animate ? 750 : 0);
    fitBanner(el);
  }
  // 不透明部分的平均亮度偏暗 → 深色標誌
  function darkLogo(im) {
    try {
      const c = document.createElement('canvas'); c.width = c.height = 48; const g = c.getContext('2d');
      g.drawImage(im, 0, 0, 48, 48); const d = g.getImageData(0, 0, 48, 48).data; let sum = 0, n = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 160) { sum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; n++; }
      return n > 0 && sum / n < 90;
    } catch (e) { return false; }
  }
  // 品牌標誌的淺色底盤（全部標誌都加）：依標誌實際有顏色的範圍決定底盤位置與大小（% 相對於標誌框）
  // 接近正方形的標誌用圓形，寬（或高）的標誌用圓角長條
  function logoPlate(im, br) {
    try {
      const N = 96, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d');
      g.drawImage(im, 0, 0, N, N); const d = g.getImageData(0, 0, N, N).data;
      let x0 = N, y0 = N, x1 = -1, y1 = -1;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (d[(y * N + x) * 4 + 3] > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      if (x1 < 0) return;
      const W = im.naturalWidth, H = im.naturalHeight;   // 換成原圖像素，才能判斷真正的長寬比
      const bx = x0 / N * W, by = y0 / N * H, bw = (x1 - x0 + 1) / N * W, bh = (y1 - y0 + 1) / N * H;
      const cx = bx + bw / 2, cy = by + bh / 2, r = bw / bh;
      let pw, ph;
      if (r > 0.6 && r < 1.75) { pw = ph = Math.hypot(bw, bh) * 0.92 + Math.max(bw, bh) * 0.12; }   // 圓形
      else { const pad = Math.min(bw, bh) * 0.32 + Math.max(bw, bh) * 0.05; pw = bw + pad * 2; ph = bh + pad * 2; }   // 圓角長條
      const pct = (v, t) => (v / t * 100).toFixed(2) + '%';
      br.style.setProperty('--pl-l', pct(cx - pw / 2, W)); br.style.setProperty('--pl-t', pct(cy - ph / 2, H));
      br.style.setProperty('--pl-w', pct(pw, W)); br.style.setProperty('--pl-h', pct(ph, H));
      br.classList.add('plate');
    } catch (e) { /* 讀不到像素就不加底盤，維持白色外光 */ }
  }
  function hasAlpha(im) {
    try {
      const c = document.createElement('canvas'); c.width = 16; c.height = 16;
      const g = c.getContext('2d'); g.drawImage(im, 0, 0, 16, 16);
      const d = g.getImageData(0, 0, 16, 16).data, at = (x, y) => d[(y * 16 + x) * 4 + 3];
      let edge = 0, clear = 0; // 圖片外圍有三成以上是透明的 → 去背圖
      for (let i = 0; i < 16; i++) [[i, 0], [i, 15], [0, i], [15, i]].forEach(([x, y]) => { edge++; if (at(x, y) < 20) clear++; });
      return clear / edge > 0.3;
    } catch (e) { return false; }
  }
  function lightAt(im, bx) {
    try {
      const c = document.createElement('canvas'); c.width = 24; c.height = 24;
      const g = c.getContext('2d'), W = im.naturalWidth, H = im.naturalHeight;
      g.drawImage(im, (bx[0] / 100) * W, (bx[1] / 100) * H, (bx[2] / 100) * W, (bx[3] / 100) * H, 0, 0, 24, 24);
      const d = g.getImageData(0, 0, 24, 24).data; let sum = 0;
      for (let i = 0; i < d.length; i += 4) sum += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
      return sum / (d.length / 4) > 150;
    } catch (e) { return false; }
  }
  // 字放不下就縮小
  function fitText(box) {
    if (!box) return;
    const b = box.querySelector('b'), sp = box.querySelector('span'); if (!b) return;
    const shrink = () => {
      b.style.fontSize = '';
      let fs = parseFloat(getComputedStyle(b).fontSize), n = 0;
      while ((box.scrollHeight > box.clientHeight + 1 || b.scrollWidth > box.clientWidth + 1) && fs > 22 && n++ < 40) { fs -= 3; b.style.fontSize = fs + 'px'; }
      return fs;
    };
    if (sp) sp.style.display = '';
    const base = parseFloat(getComputedStyle(b).fontSize);
    if (shrink() < base * 0.6 && sp) { sp.style.display = 'none'; shrink(); } // 補充說明太擠就先拿掉，讓答案保持大字
  }

  // 公布的名稱太長（整串不換行的詞比可用寬度 avail 寬）：先縮字；縮到原本的 0.62 倍還放不下就改成可換行（公司名優先斷在「股份有限公司」前）。放得下的短名稱完全不動
  function fitName(b, avail) {
    if (!b) return;
    if (b._html != null) b.innerHTML = b._html;
    b.classList.remove('name-wrap'); b.style.fontSize = '';
    if (!(avail > 0)) return;
    const over = () => [...b.querySelectorAll('.w')].some((w) => w.offsetWidth > avail + 1);
    if (!over()) return;
    const base = parseFloat(getComputedStyle(b).fontSize);
    let fs = base;
    const shrink = (min) => { while (over() && fs > min) { fs = Math.max(min, fs - 2); b.style.fontSize = fs + 'px'; } };
    shrink(base * 0.62);
    if (!over()) return;
    fs = base; b.style.fontSize = '';
    const m = /^(.{2,}?)((?:股份)?有限公司)$/.exec(b.textContent);
    if (m) { if (b._html == null) b._html = b.innerHTML; b.innerHTML = `<i class="w">${esc(m[1])}</i><wbr><i class="w">${esc(m[2])}</i>`; }
    else b.classList.add('name-wrap');
    shrink(22);
  }

  // 答案框（非文字區）的說明：框的高度不超過圖片框高度減上下各 28px；用目標尺寸計算（圖片框換答案圖時有 .7 秒動畫）
  function fitBanner(el) {
    const fr = el.querySelector('.e-frame, .h-frame'), bn = fr && fr.querySelector(':scope > .e-banner:not(.in-box)');
    if (!bn) return;
    const W = parseFloat(fr.style.width) || fr.clientWidth, H = parseFloat(fr.style.height) || fr.clientHeight;
    if (!W || !H) return;
    bn.style.maxWidth = Math.round(W * 0.92) + 'px';
    const cs = getComputedStyle(bn), side = ['paddingLeft', 'paddingRight', 'borderLeftWidth', 'borderRightWidth'].reduce((t, k) => t + parseFloat(cs[k]), 0);
    fitName(bn.querySelector('b'), Math.round(W * 0.92) - side);
    Q.fitNote(bn.querySelector('span'), () => bn.offsetHeight <= H - 56);
  }
  // 直式照片（乙排法）E：題目、答案卡放不下時依序縮：說明（最小 26px）→ 題目（最小 72%）→ 答案字（最小 70%）→ 說明（最小 22px、限制行數）→ 題目（最小 60%）
  function fitPtE(el) {
    const qt = el.querySelector(':scope > .q-text'), card = el.querySelector(':scope > .pt-ans');
    if (!qt || !card || !el.isConnected || !el.clientHeight) return;
    const b = card.querySelector('b'), note = card.querySelector('span');
    qt.style.fontSize = ''; b.style.fontSize = ''; el.style.gap = '';
    if (note) { note.style.fontSize = ''; note.style.webkitLineClamp = ''; note.classList.remove('note-clamp'); }
    const fs = (e) => parseFloat(getComputedStyle(e).fontSize);
    const room = Q.bodyRoom(el), fits = () => Q.bodyNeed(el) <= room;
    const qBase = fs(qt), bBase = fs(b);
    const shrink = (e, min) => { let n = 0; while (!fits() && fs(e) > min && n++ < 80) e.style.fontSize = (fs(e) - 2) + 'px'; };
    if (fits()) return;
    if (parseFloat(getComputedStyle(el).rowGap) > 32) el.style.gap = '32px';
    if (note) Q.fitNote(note, fits, { min: 26, keep: true, noClamp: true });
    shrink(qt, qBase * 0.72); shrink(b, bBase * 0.7);
    if (note) Q.fitNote(note, fits, { min: 22, keep: true });
    shrink(qt, qBase * 0.6); shrink(b, bBase * 0.5);
  }
  // D 翻牌：答案卡放不下說明時先把卡片長高（最多到題目區剩餘高度），再縮說明字級、限制行數
  function fitFlip(el) {
    const flip = el.querySelector(':scope > .flip'), back = flip && flip.querySelector('.flip-back');
    const card = back && back.querySelector('.ans-card'), body = card && card.querySelector('.ans-body');
    if (!body || !el.isConnected || !el.clientHeight) return;
    flip.style.height = ''; el.style.gap = '';
    const note = body.querySelector('span');
    if (note) { note.style.fontSize = ''; note.style.webkitLineClamp = ''; note.classList.remove('note-clamp'); }
    const room = Q.bodyRoom(el), base = flip.offsetHeight;
    const cc = getComputedStyle(card), bc = getComputedStyle(back);
    const padV = parseFloat(cc.paddingTop) + parseFloat(cc.paddingBottom) + parseFloat(bc.borderTopWidth) + parseFloat(bc.borderBottomWidth);
    const fits = () => {
      flip.style.height = base + 'px';
      const avail = room - (Q.bodyNeed(el) - base), want = Math.ceil(body.offsetHeight + padV);
      const h = Math.max(base, Math.min(want, avail));
      flip.style.height = h + 'px';
      return want <= h;
    };
    if (fits()) return;
    if (parseFloat(getComputedStyle(el).rowGap) > 32) el.style.gap = '32px';
    Q.fitNote(note, fits, { keep: true });
  }
  // 品牌題：品牌名稱比答案區寬就縮字／換行；答案區（名稱＋說明）放不下時縮說明
  function fitBrand(el) {
    const ans = el.querySelector('.br-ans'); if (!ans || !ans.clientHeight) return;
    const pad = getComputedStyle(ans), avail = ans.clientWidth - parseFloat(pad.paddingLeft) - parseFloat(pad.paddingRight);
    ans.querySelectorAll(':scope > b').forEach((b) => fitName(b, avail));
    const fits = () => {
      const cs = getComputedStyle(ans);
      const h = [...ans.children].reduce((t, c) => { const s = getComputedStyle(c); return t + c.offsetHeight + parseFloat(s.marginTop) + parseFloat(s.marginBottom); }, 0);
      return h + parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom) <= ans.clientHeight;
    };
    Q.fitNote(ans.querySelector(':scope > span'), fits);
  }

  /* ---------- G：聽音 ---------- */
  const playAudio = Q.playQAudio;   // 和選擇題的聽歌題共用（js/media.js）

  /* ---------- H：影片 ---------- */
  function playVideo(el, seg) {
    const v = el.querySelector('.h-frame video'); if (!v) return;
    el.classList.add('playing'); el.classList.remove('paused-q');
    Q.playSeg(v, seg.start, seg.end, () => { el.classList.remove('playing'); if (!el.classList.contains('revealed')) el.classList.add('paused-q'); });
  }
  // 影片的遮罩（regions 的字幕／作品名／台標…，百分比＝16:9 畫面；框和影片同比例，所以位置對得上）：出題時蓋住、公布時露出（hide: blur 一直模糊）
  function vidMasks(q) {
    const rs = (q.regions || []).filter((r) => Q.HIDE_KINDS.includes(r.kind) && Array.isArray(r.box));
    if (!rs.length) return '';
    return `<div class="fig h-masks">${rs.map((r) => { const [x, y, w, h] = r.box, m = r.hide || 'mask';
      return `<div class="fig-mask ${m === 'mask' ? 'm-mask' : m === 'blur' ? 'm-blur v-blur' : 'v-blur'}" style="left:${x}%;top:${y}%;width:${w}%;height:${h}%">${m === 'mask' ? `<span>${esc(r.kind)}</span>` : ''}</div>`; }).join('')}</div>`;
  }
  const answerSeg = (q) => { const a = Q.blk(q.answer), b = Q.blk(q.question); return a.video && a.video === b.video ? { start: a.start, end: a.end } : null; };


  /* ---------- J：歌詞填空（播到空格前停下 → 顯示歌詞空格；公布時不重播，答案直接填入空格，按 L 才從頭播） ---------- */
  function lyricsHTML(text) {
    let d = 0;
    return esc(text || '').replace(/\[([^\]]+)\]/g, '［$1］').replace(/［([^］]+)］/g, (m, w) => {
      const box = (c) => (/[\p{L}\p{N}]/u.test(c) ? `<i class="ch" style="--d:${(d++) * 60}ms"><b>${c}</b></i>` : `<span class="pu">${c}</span>`);
      if (/[A-Za-z]/.test(w)) { // 英文：一個單字一個長條框，框長跟著單字長短（老大 2026-12-27：英文以單字為單位，不以字母）
        const ws = w.trim().split(/\s+/);
        return `<span class="j-blank en">${ws.map((x) => `<i class="ch w" style="--d:${(d++) * 60}ms;--n:${x.replace(/&[a-z#0-9]+;/gi, 'x').length}"><b>${x}</b></i>`).join(' ')}</span>`;
      }
      return `<span class="j-blank">${[...w].map(box).join('')}</span>`;   // 一個字一個圓圈，不另外寫字數（老大 2026-12-26）
    }).replace(/\n/g, '<br>');
  }
  /* 歌詞填空：題目畫面一開始就顯示「歌手〈歌名〉」（2026-12-03 老大）。
     來源依序：題目的 song 欄位 → note 開頭的「歌手〈歌名〉」（K 歌之王題目都這樣寫，例如「光良〈童話〉副歌」）→ 答案是「歌手〈歌名〉」時 */
  function songOf(q) {
    if (q.song && typeof q.song === 'string') return q.song;
    const m = /^\s*(.+?〈[^〉]+〉)/.exec(String(q.note || ''));
    if (m) return m[1].trim();
    const a = Q.blkText(q.answer || '');
    return /〈[^〉]+〉/.test(a) ? a : '';
  }
  function playJ(el, q, full) {
    const b = Q.blk(q.question), pause = +q.pause;
    if (!b.audio) return;
    if (el._jt) { el._jt(); el._jt = null; }
    if (!el._audio) el._audio = Q.audioFor(b.audio);
    const au = el._audio, st = el.querySelector('.g-status');
    el.classList.add('playing'); el.classList.remove('ended');
    if (st) st.textContent = '播放中…';
    // 公布後按 L 從頭播完整段：答案維持填在空格裡（公布那一步本身不播放，見 stopJ）
    if (full) el.classList.add('j-show', 'j-filled');
    Q.playSeg(au, b.start, full ? b.end : pause, () => {
      el.classList.remove('playing'); el.classList.add('ended', 'j-show');
      if (full) el.classList.add('j-filled');
      const s = el.querySelector('.g-status'); if (s) s.textContent = full ? '播放結束｜按 L 重播' : '已停在空格前｜按 L 重播';
      if (!full && Q.onLyricStop) Q.onLyricStop(q);   // 唱到停點、空格出現：自動開始倒數（老大 2026-12-30「音樂填空題，素材播完後就開始倒數」，js/app.js）
    });
  }

  // 有手機時主持人在歌唱到停點前就按「開始倒數」：直接停歌、顯示歌詞空格（和唱到停點停下的畫面一樣）
  function cutJ(el) {
    const au = el._audio;
    if (el.classList.contains('j-show') && (!au || au.paused)) return;
    if (au) { Q.segOff(au); au.pause(); }
    el.classList.remove('playing'); el.classList.add('ended', 'j-show');
    const s = el.querySelector('.g-status'); if (s) s.textContent = '已停在空格前｜按 L 重播';
  }

  function stopJ(el) {
    if (el._jt) { el._jt(); el._jt = null; }
    Q.stopMedia(el); if (el._audio) { Q.segOff(el._audio); try { el._audio.pause(); } catch (e) {} }
    el.classList.remove('playing'); el.classList.add('ended', 'j-show');
    const s = el.querySelector('.g-status'); if (s) s.textContent = '已公布答案｜按 L 從頭播放';
  }

  /* ---------- K：錯棚現場（句子裡的錯詞寫成［錯詞|正確詞|錯詞出處作品］，每一步由左到右揭開一個） ---------- */
  const MIX_RE = /［([^］|]*)\|([^］|]*)\|([^］]*)］/g;
  // 拆成 [文字, {bad, fix, from}, 文字, …]
  function mixParts(text) {
    const out = [], s = String(text || ''), re = new RegExp(MIX_RE.source, 'g');
    let last = 0, m;
    while ((m = re.exec(s))) {
      if (m.index > last) out.push(s.slice(last, m.index));
      out.push({ bad: m[1].trim(), fix: m[2].trim(), from: m[3].trim() });
      last = m.index + m[0].length;
    }
    if (last < s.length) out.push(s.slice(last));
    return out;
  }
  const mixPairs = (q) => mixParts(Q.blk(q.question).text).filter((x) => typeof x === 'object');
  Q.mixPairs = mixPairs;
  const isMix = (q) => new RegExp(MIX_RE.source).test(Q.blk(q.question).text || '');
  function mixHTML(text) {
    let i = 0;
    return mixParts(text).map((x) => (typeof x === 'string' ? esc(x).replace(/\n/g, '<br>')
      : `<span class="k-w" data-i="${i++}"><b class="k-fix">${esc(x.fix)}</b><span class="k-sub"><s class="k-bad">${esc(x.bad)}</s><small class="k-from">來自：${esc(x.from)}</small></span></span>`)).join('');
  }
  // 字級：以「全部揭開」的高度計算（揭曉時版面不跳動、圖片不縮放）；句子區最多佔題目區 56%
  function fitK(el) {
    const say = el.querySelector('.k-say'), p = say && say.querySelector('p'), stage = el.querySelector('.k-stage');
    if (!p || !el.isConnected || !el.clientHeight) return;
    const ws = [...p.querySelectorAll('.k-w')], was = ws.map((w) => w.classList.contains('on'));
    el.classList.add('k-measure');
    ws.forEach((w) => w.classList.add('on'));
    say.style.minHeight = ''; p.style.fontSize = '';
    const room = Q.bodyRoom(el) * 0.56;
    let fs = parseFloat(getComputedStyle(p).fontSize), n = 0;
    while ((say.offsetHeight > room || p.scrollWidth > p.clientWidth + 1) && fs > 30 && n++ < 60) { fs -= 2; p.style.fontSize = fs + 'px'; }
    spaceK(p, ws);
    say.style.minHeight = say.offsetHeight + 'px';
    ws.forEach((w, i) => w.classList.toggle('on', was[i]));
    void el.offsetHeight; el.classList.remove('k-measure');
    // 作品圖：依剩餘空間與圖片比例放到最大
    const fr = el.querySelector('.k-frame'), img = fr && fr.querySelector('.fig-img');
    const size = () => {
      const W = stage.clientWidth, H = stage.clientHeight, r = img.naturalWidth / img.naturalHeight; if (!W || !H || !r) return;
      let w = W, h = W / r; if (h > H) { h = H; w = H * r; }
      fr.style.width = Math.round(w) + 'px'; fr.style.height = Math.round(h) + 'px';
      Q.figMount(fr.querySelector('.fig'));
    };
    if (img) { if (img.complete && img.naturalWidth) size(); else img.addEventListener('load', size, { once: true }); }
  }
  // 下方小字（錯詞＋出處）不佔寬度：同一行相鄰的小字重疊就把後面的詞往右推；超出句子框就往內移
  function spaceK(p, ws) {
    const pr = p.getBoundingClientRect(), gap = parseFloat(getComputedStyle(p).fontSize) * 0.4;
    ws.forEach((w) => { w.style.removeProperty('--kml'); w.style.removeProperty('--kmr'); w.style.removeProperty('--kx'); });
    ws.forEach((w, i) => {
      const r = w.querySelector('.k-sub > s').getBoundingClientRect(), f = w.querySelector('.k-from').getBoundingClientRect();
      const L = Math.min(r.left, f.left), R = Math.max(r.right, f.right);
      if (L < pr.left) w.style.setProperty('--kx', Math.ceil(pr.left - L) + 'px');
      else if (R > pr.right) w.style.setProperty('--kx', -Math.ceil(R - pr.right) + 'px');
      if (!i) return;
      const a = ws[i - 1].querySelector('.k-from').getBoundingClientRect();
      if (Math.abs(a.top - f.top) < 4 && L < a.right + gap) w.style.setProperty('--kml', `calc(.1em + ${Math.ceil(a.right + gap - L)}px)`);
    });
  }
  function stepK(el, n, prev) {
    const ws = [...el.querySelectorAll('.k-w')], first = prev == null, from = first ? n : Math.min(prev, n);
    ws.forEach((w, i) => {
      const on = i < n;
      // 一次揭開好幾個（⏭）時，依序錯開出現
      w.style.setProperty('--kd', first || !on || i < from ? '0ms' : `${(i - from) * 280}ms`);
      w.classList.toggle('on', on);
    });
    el.classList.toggle('k-still', first);   // 重新進到題目（例如上一題回來）：直接顯示，不播動畫
  }

  Q.openRefit = (el) => { if (el._refit) el._refit(); };
  Q.types.open = {
    label: '問答題',
    templates: ['D', 'E', 'G', 'H', 'J', 'K'],
    template(q) {
      if (q.template) return q.template;
      if (q.play === '錯棚現場' || isMix(q)) return 'K';
      const b = Q.blk(q.question);
      if (b.audio) return 'G';
      if (b.video) return 'H';
      if (b.image) return 'E';
      return 'D';
    },
    plan(q, ctx) {
      const t = this.template(q);
      if (t === 'G' || t === 'H' || t === 'J') return { ready: 1, reveal: 2 };
      if (t === 'K') return { ready: 0, reveal: Math.max(1, mixPairs(q).length) };
      const e = effectOf(q, ctx);
      if (t === 'E' && (STEPPED.includes(e) || (e === 'zoom' && camBoxOf(q, e)))) {
        const n = hintsOf(q, e) + 1;
        // 放大縮小、馬賽克：第 orig 步＝原圖（沒有答案），再下一步才公布
        // 第 0 步只有題目、第 1 步出圖（老大 2026-12-26 作答方式定案），之後照舊
        return ORIG_STEP.includes(e) ? { ready: 1, orig: n + 1, reveal: n + 2 } : { ready: 1, reveal: n + 1 };
      }
      return t === 'E' ? { ready: 1, reveal: 2 } : { ready: 0, reveal: 1 };
    },
    // 有 effects 清單時，出題時隨機挑一個效果
    build(q, count, rng) {
      if (!Array.isArray(q.effects) || !q.effects.length) return undefined;
      return { effect: q.effects[Math.floor((rng || Math.random)() * q.effects.length)] };
    },
    mount(el, q, ctx) {
      const t = this.template(q), b = Q.blk(q.question), a = Q.blk(q.answer);
      el.dataset.tpl = t;
      if (t === 'K') {
        const len = [...String(b.text || '').replace(new RegExp(MIX_RE.source, 'g'), '$1')].length;
        el.innerHTML = `
          <div class="k-stage"><div class="k-frame">${b.image ? Q.figHTML(b.image, q.regions) : ''}</div></div>
          <div class="k-say${len > 40 ? ' xlong' : len > 28 ? ' long' : ''}"><p>${mixHTML(b.text)}</p>${q.note ? `<span class="k-note">${esc(Q.noteShow(q))}</span>` : ''}</div>`;
        Q.watchFit(el, () => fitK(el));
        return;
      }
      if (t === 'E' && q.layout === 'brand') {
        // 品牌題：題目頁「標誌｜題目」，公布時轉場成「答案｜去背產品照」
        const eff = effectOf(q, ctx);
        el._eff = eff; el._ctx = ctx;
        const m = /^(.+?)\s+([A-Za-z0-9].*)$/.exec(a.text || '') || [null, a.text || '', ''];
        el.innerHTML = `
          <div class="br${(q.bleed || []).length ? ' bleed' : ''}">
            <div class="br-light"></div><div class="br-ped"></div><div class="br-side"></div>
            <div class="br-q">${q.ask && q.ask !== '猜品牌' ? `<p class="kicker-chip">${esc(q.ask)}</p>` : ''}<h2>${words(b.text || '')}</h2></div>
            <div class="br-ans"><small>答案</small><b>${words(m[1])}</b>${m[2] ? `<b class="en">${esc(m[2])}</b>` : ''}${q.note ? `<span>${esc(Q.noteShow(q))}</span>` : ''}</div>
            <div class="br-logo"><div class="e-stage"><div class="e-frame fx-${eff}">${Q.figHTML(b.image, q.regions, figOpts(q, eff))}</div></div></div>
            ${a.image ? `<div class="br-prod${(q.bleed || []).map((x) => ' bl-' + x).join('')}"><img src="${esc(Q.url(a.image))}" alt="" draggable="false"></div>` : ''}
          </div>`;
        if (eff === 'tiles') addTiles(el.querySelector('.fig-cam'), q.id, fxBoxOf(q, 'tiles'));
        // 深色標誌（例如香奈兒）在深色背景上：標誌後面加半透明淺色底盤（2026-12-02 老大選定）
        ratioOf(b.image).then((im) => { const br = el.querySelector('.br'); if (br && im) { if (darkLogo(im)) br.classList.add('dark'); logoPlate(im, br); } });   // 老大 2026-12-02：20 個品牌標誌全部加淡色底盤
        // 從右側進入的產品要佔滿整個畫面高度：記下展示區到畫面上下緣的距離
        requestAnimationFrame(() => {
          const br = el.querySelector('.br'), stage = document.getElementById('stage'); if (!br || !stage) return;
          const sr = stage.getBoundingClientRect(), r = br.getBoundingClientRect(), k = sr.height / 1080 || 1;
          br.style.setProperty('--br-top', Math.round((r.top - sr.top) / k) + 'px');
          br.style.setProperty('--br-bot', Math.round((sr.bottom - r.bottom) / k) + 'px');
        });
        fitE(el, b.image, null, null, null, () => Q.figMount(el.querySelector('.fig'), () => viewE(el, q, el._n || 0, false)), false);
        Q.watchFit(el, () => fitBrand(el));
        return;
      }
      if (t === 'E' && ctx && ctx.pt) {
        // 直式照片（乙排法）：照片靠右從上排到下（css 的 .pt-fig），左側是題目與答案卡（公布時才顯示，位置先留好）。
        // 文字區（regions 的「文字區」、answerTextBox）、plate、feather 在這個版型不使用：字一律寫在左側。
        const eff = effectOf(q, ctx), swap = a.image && a.image !== b.image;
        el._eff = eff; el._ctx = ctx;
        el.classList.add('pt');
        const qText = (q.fxAsk && q.fxAsk[eff.includes('rotate') ? 'rotate' : eff]) || b.text || '';
        const txt = a.text || '', len = [...txt].reduce((n, c) => n + (/[\x20-\x7e]/.test(c) ? 0.55 : 1), 0);
        el.innerHTML = `
          <h2 class="q-text sm e-q">${esc(qText)}</h2>
          <div class="pt-ans${len > 24 ? ' xlong' : len > 14 ? ' long' : ''}"><small>答案</small><b>${words(txt)}</b>${q.note ? `<span>${esc(Q.noteShow(q))}</span>` : ''}</div>
          <div class="pt-fig"><div class="e-frame fx-${eff}">
            ${Q.figHTML(b.image, q.regions, figOpts(q, eff))}
            ${swap ? `<img class="e-ans" src="${esc(Q.url(a.image))}" alt="" draggable="false">` : ''}
          </div></div>`;
        if (eff === 'tiles') addTiles(el.querySelector('.fig-cam'), q.id, fxBoxOf(q, 'tiles'));
        Q.ptMount(el.querySelector('.e-frame'), () => viewE(el, q, el._n || 0, false));
        Q.watchFit(el, () => fitPtE(el));
        return;
      }
      if (t === 'E') {
        const eff = effectOf(q, ctx), swap = a.image && a.image !== b.image;
        el._eff = eff; el._ctx = ctx;
        // 依展示方式換題目文字（例如放大時只看得到一個角色，就不說「左邊」）
        const qText = (q.fxAsk && q.fxAsk[eff.includes('rotate') ? 'rotate' : eff]) || b.text || '';
        // 文字區：圖上留白的地方。題目圖有文字區 → 題目寫在圖上；答案寫在答案圖的 answerTextBox（沒有換圖時用題目圖的文字區）
        // 鏡頭會放大移動時，題目字留在圖片上方（字不跟著鏡頭跑）
        const tbox = ['zoom', 'pan'].includes(eff) ? null : ((q.regions || []).find((r) => r.kind === '文字區') || {}).box;
        const abox = swap ? q.answerTextBox : ((q.regions || []).find((r) => r.kind === '文字區') || {}).box;
        const pos = (bx) => `left:${bx[0]}%;top:${bx[1]}%;width:${bx[2]}%;height:${bx[3]}%`;
        el.innerHTML = `
          ${tbox ? '' : `<h2 class="q-text sm center e-q">${esc(qText)}</h2>`}
          <div class="e-stage">
            <div class="e-frame fx-${eff}${q.plate ? ' plate' : ''}${q.feather ? ' feather' : ''}">
              ${Q.figHTML(b.image, q.regions, figOpts(q, eff))}
              ${swap ? `<img class="e-ans" src="${esc(Q.url(a.image))}" alt="" draggable="false">` : ''}
              ${tbox ? `<div class="e-qbox" style="${pos(tbox)}"><b>${words(qText)}</b></div>` : ''}
              <div class="e-banner${abox ? ' in-box' : ''}${(a.text || '').length > 16 ? ' long' : ''}"${abox ? ` style="${pos(abox)}"` : ''}><small>答案</small><b>${words(a.text)}</b>${q.note ? `<span>${esc(Q.noteShow(q))}</span>` : ''}</div>
            </div>
          </div>`;
        if (eff === 'tiles') addTiles(el.querySelector('.fig-cam'), q.id, fxBoxOf(q, 'tiles'));
        fitE(el, b.image, swap ? a.image : null, tbox, abox, () => Q.figMount(el.querySelector('.fig'), () => viewE(el, q, el._n || 0, false)), q.feather);
        Q.watchFit(el, () => fitBanner(el));
        return;
      }
      if (t === 'J') {
        el.innerHTML = `${Q.gStageHTML('j-top')}
          ${songOf(q) ? `<p class="j-song"><span>♪</span>${esc(songOf(q))}</p>` : ''}
          <h2 class="q-text sm center">${esc(b.text || '')}</h2>
          <div class="j-lyrics${[...(q.lyrics || '')].length > 56 ? ' xlong' : [...(q.lyrics || '')].length > 36 ? ' long' : ''}"><p>${lyricsHTML(q.lyrics)}</p>${q.note ? `<span class="j-note">${esc(Q.noteShow(q))}</span>` : ''}</div>`;
        Q.watchFit(el, () => Q.fitBodyNote(el, el.querySelector('.j-note')));
        return;
      }
      if (t === 'G') {
        el.innerHTML = `${Q.gStageHTML()}
          <h2 class="q-text sm center">${esc(b.text || '')}</h2>
          ${ansCard(q, 'g-ans')}`;
        // 答案框已經是最小高度（240px）時，再縮說明也不會讓版面變小，就停在這裡
        const gAns = el.querySelector('.g-ans');
        Q.watchFit(el, () => Q.fitBodyNote(el, el.querySelector('.g-ans .ans-body span'), () => gAns.offsetHeight <= parseFloat(getComputedStyle(gAns).minHeight) + 1));
        return;
      }
      if (t === 'H') {
        // 影片接台詞（play 猜台詞、答案是文字）：照歌詞填空的方式呈現（老大 2026-12-30「直接用歌詞填空的方式呈現」）：
        // 影片播完 → 題目卡片下方一字一圈；公布 → 圈裡的字填進去、卡片轉綠，不另外出答案卡
        // 卡片上的題目固定寫「他接下來說了什麼？」（老大 2026-12-30「題目只要寫『他接下來說了什麼?』」；題庫原文不改，主持人手機照原文）
        const hq = q.play === '猜台詞' && !!String(a.text || '').trim();
        el.classList.toggle('h-quote-on', hq);
        el.innerHTML = `
          <div class="h-frame">${Q.blkHTML(Object.assign({}, b, { text: '' }), { noCap: true })}${vidMasks(q)}
            ${b.muted ? '<div class="h-mute">🔇 靜音片段</div>' : ''}
            ${hq ? `<div class="h-q h-quote"><small><i class="hq-q">題目</i><i class="hq-a">答案</i></small><b>他接下來說了什麼？</b><p class="h-lyric${[...a.text].length > 14 ? ' long' : ''}">${lyricsHTML('［' + a.text + '］')}</p>${q.note ? `<span class="h-note">${esc(Q.noteShow(q))}</span>` : ''}</div>`
              : `<div class="h-q"><small>題目</small><b>${esc(b.text || '')}</b></div>`}
            <div class="h-play">▶ 按下一步播放</div>
            ${hq ? '' : `<div class="e-banner${(a.text || '').length > 16 ? ' long' : ''}"><small>答案</small><b>${esc(a.text || '')}</b>${q.note ? `<span>${esc(Q.noteShow(q))}</span>` : ''}</div>`}
          </div>`;
        const v = el.querySelector('video');
        const seek = () => { try { v.currentTime = +b.start || 0; } catch (e) {} };
        if (v.readyState >= 1) seek(); else v.addEventListener('loadedmetadata', seek, { once: true });
        Q.watchFit(el, () => fitBanner(el));
        return;
      }
      // D
      const media = b.image || b.anim ? `<div class="d-media">${Q.blkHTML(Object.assign({}, b, { text: '' }), { noCap: true })}</div>` : '';
      el.innerHTML = `
        ${q.title ? `<p class="kicker-chip">${esc(q.title)}</p>` : ''}
        ${media}
        <h2 class="q-text center">${esc(b.text || '')}</h2>
        <div class="flip"><div class="flip-in">
          <div class="flip-front"><small>答案</small><b>?</b></div>
          <div class="flip-back">${ansCard(q, 'flat')}</div>
        </div></div>`;
      Q.watchFit(el, () => fitFlip(el));
    },
    step(el, q, ctx, n, prev) {
      const t = this.template(q), p = this.plan(q, ctx), revealed = n >= p.reveal;
      const first = prev == null;
      el.classList.toggle('revealed', revealed);
      // 答案是另一支影片（和題目不同）：公布時先顯示答案，約 1 秒後放大播放，播完回到答案畫面（js/media.js Q.rvPlay）
      if (Q.revealVid(q)) {
        if (first) Q.rvMount(el, q);
        if (!revealed) Q.rvStop(el);
        else if (!first && prev < p.reveal) Q.rvPlay(el, q, 1000);
      }
      if (t === 'K') {
        stepK(el, n, prev);
        Q.figReveal(el.querySelector('.fig'), revealed);
        if (first || n <= prev) return null;
        return revealed ? 'reveal' : 'option';
      }
      if (t === 'E') {
        el._n = n; el._rev = revealed;
        el.classList.toggle('pic-off', n < 1 && !revealed);   // 蓋章前不出圖
        sizeE(el, !first);
        viewE(el, q, n, !first);
        Q.figReveal(el.querySelector('.fig'), revealed);
        el.querySelector('.e-frame').classList.toggle('show-ans', revealed);
        const br = el.querySelector('.br'); if (br) br.classList.toggle('show', revealed);
        if (n === prev) return null;
        if (revealed && (first || prev < p.reveal)) return 'reveal';
        if (!first && n > prev) return 'option';
        return null;
      }
      if (t === 'J') {
        if (revealed) el.classList.add('j-show');
        if (!first && n === 1 && prev === 0) playJ(el, q, false);
        // 公布：不重播音樂（2026-12-18 老大），停掉還在播的聲音，答案直接填進空格；要聽再按 L
        if (revealed && !first && prev < p.reveal) { stopJ(el); el.classList.add('j-filled'); return 'reveal'; }
        if (revealed && first) el.classList.add('j-filled');
        if (!revealed) el.classList.remove('j-filled');
        return null;
      }
      if (t === 'G') {
        if (!first && n === 1 && prev === 0) playAudio(el, q);
        if (revealed && !first && prev < p.reveal) {
          if (Q.blk(q.answer).audio) playAudio(el, q, true);
          return 'reveal';
        }
        return revealed && first ? null : null;
      }
      if (t === 'H') {
        const b = Q.blk(q.question);
        if (!first && n === 1 && prev === 0) playVideo(el, b);
        Q.figReveal(el.querySelector('.h-masks'), revealed);
        el.classList.toggle('j-filled', revealed && el.classList.contains('h-quote-on'));
        if (revealed) {
          el.classList.remove('paused-q');
          if (!first && prev < p.reveal) {
            const cn = ctx && ctx.carryNext, v = el.querySelector('.h-frame video');
            if (cn && v) {   // 下一題接著這支影片（系列 carry）：公布後不管 question.end，從目前位置一直播到下一題的停點（已過就停住）
              el.classList.add('playing');
              Q.playTo(v, cn.stop, () => el.classList.remove('playing'));
              return 'reveal';
            }
            const seg = answerSeg(q); if (seg) playVideo(el, seg); return 'reveal';
          }
        }
        return null;
      }
      // D（空耳題：公布時播放答案的片段）
      el.querySelector('.flip').classList.toggle('flipped', revealed);
      const ad = Q.blk(q.answer);
      if (ad.audio && revealed && !first && prev < p.reveal) { if (!el._audio) el._audio = Q.audioFor(ad.audio); Q.playSeg(el._audio, ad.start, ad.end); }
      return revealed && n !== prev && (first || prev < 1) ? 'reveal' : null;
    },
    answer(q) {
      if (this.template(q) !== 'K') return Q.blkText(q.answer);
      // 錯棚現場：答案＝正確詞（題庫有寫 answer 就用題庫的）；（完整：…）＝每組「✓正確詞（出處）」（老大 2026-12-02：手機只列正確詞與出處），手機答案卡列在下方
      const ps = mixPairs(q), base = q.answer != null ? Q.blkText(q.answer) : ps.map((x) => x.fix).join('、');
      return ps.length ? `${base}（完整：${ps.map((x) => `✓${x.fix}（${x.from}）`).join('／')}）` : base;
    },
    options() { return []; },
    describe(q, ctx, n) {
      const t = this.template(q), p = this.plan(q, ctx);
      if (n >= p.reveal) return '已公布答案';
      if (t === 'K') {
        const N = p.reveal, k = n + 1;
        return `${n ? `已揭開 ${n}／${N} 個錯詞` : `題目已顯示（共 ${N} 個錯詞）`}，下一步${k < N ? `揭開第 ${k} 個錯詞` : N > 1 ? '揭開最後一個錯詞並公布答案' : '揭開錯詞並公布答案'}`;
      }
      if (t === 'G') return n === 0 ? '下一步開始播放聲音（播放中按 L 可重播）' : '聲音播放中，下一步公布答案';
      if (t === 'J') return n === 0 ? '下一步開始播放，播到空格前會停下並顯示歌詞' : '歌詞空格已顯示，下一步公布答案（不重播音樂）';
      if (t === 'H') return n === 0 ? '下一步開始播放影片' : '影片播放中／已暫停，下一步公布答案';
      if (t === 'E' && n === 0) return '圖片還沒出現，下一步出圖並開放搶答';
      const k = n - 1;   // 出圖後的第幾步
      if (t === 'E' && p.orig) return n >= p.orig ? '原圖已顯示（還沒公布答案），下一步公布答案' : `提示 ${k + 1}／${p.orig - 1}，下一步${n + 1 < p.orig ? (effectOf(q, ctx) === 'zoom' ? '拉遠一點' : '清楚一點') : '看原圖'}`;
      if (t === 'E' && p.reveal > 2) return `提示 ${k + 1}／${p.reveal - 1}，下一步${n + 1 < p.reveal ? '拉遠／更清楚一點' : '公布答案'}`;
      if (t === 'E' && effectOf(q, ctx) === 'pan') return '畫面在主題範圍內移動中，下一步拉遠並公布答案';
      return '題目已顯示，下一步公布答案';
    },
    beforeBuzz(el, q) { if (this.template(q) === 'J') cutJ(el); },
    leave(el) { if (el._jt) { el._jt(); el._jt = null; } const f = el.querySelector('.fig'); if (f) Q.figStop(f); Q.stopMedia(el); [el._audio, el._ansAudio].forEach((a) => { if (a) { try { a.pause(); } catch (e) {} } }); },
    replay(el, q) {
      if (el.classList.contains('revealed') && Q.rvPlay(el, q, 0)) return;
      const t = this.template(q);
      if (t === 'G') playAudio(el, q, el.classList.contains('revealed') && !!Q.blk(q.answer).audio);
      if (t === 'D' && el._audio && el.classList.contains('revealed')) { const ad = Q.blk(q.answer); Q.playSeg(el._audio, ad.start, ad.end); }
      if (t === 'J') playJ(el, q, el.classList.contains('revealed'));
      if (t === 'H') { const seg = el.classList.contains('revealed') && answerSeg(q) ? answerSeg(q) : Q.blk(q.question); playVideo(el, seg); }
    }
  };
})();
