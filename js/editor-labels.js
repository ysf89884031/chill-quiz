/* 題庫編輯頁：素材標籤（顯示用）
   一個素材一列六欄：類型／用途／遮罩／是否問答／作品／題目或答案
   例：圖片/LOGO題/馬賽克/問答/馬自達/題目　圖片/LOGO題/無遮罩/無問答/馬自達/答案　影片/系列關卡Q1/全遮/問答/名偵探柯南/題目答案
   全部由現有欄位推得，不新增資料欄位、不改題庫檔。
   - 類型：圖片、影片、音檔（素材檔的種類）
   - 用途：題目所屬的關卡（ED.roundsOf；系列關卡＝系列關卡Q1～Q10，獨立關卡＝獨立關卡，示範關＝示範關，其他＝關卡名稱去掉編號，例：猜 LOGO 1 → LOGO題）
   - 遮罩（題目用的素材才有）：素材卡看 shows（ED.SHOWS＝js/core.js 的 Q.SHOWS）與 fxBoxes——馬賽克＝馬賽克、遮罩（tiles）＝全遮、滑動／放大拉遠（只看範圍）＝局部遮、轉向＝無遮罩；
     該特效有範圍框（fxBoxes）或猜台詞（只蓋字幕）＝局部遮。一般圖片／影片看 regions：全部是馬賽克＝馬賽克、蓋住 8 成以上＝全遮、其他＝局部遮、沒有＝無遮罩。無法判斷＝無遮罩
   - 是否問答：題目的作答方式是問答（open、fill）＝問答；選擇題、答案用的素材＝無問答（系列關卡看這組的改寫）
   - 作品：標籤的「作品」類別（沒有就找「品牌」類別，再找素材卡的作品名）
   - 題目或答案：素材出現在題目＝題目；只出現在答案（answer、reveal、素材卡的答案圖）＝答案；兩邊都有＝題目答案 */
(function () {
  'use strict';
  const { esc } = ED;
  const KIND = { image: '圖片', video: '影片', audio: '音檔' };
  const SUFFIX = { person: '猜人物', work: '猜作品', quote: '猜台詞', move: '猜招式', brand: '猜品牌', item: '猜物品', place: '猜地點' };
  const isOpen = (t) => t === 'open' || t === 'fill';

  /* ---------- 用途 ---------- */
  // 這個項目（或某一題）出現在哪些關卡：[{r, n, id}]（含獨立關卡 freeRounds）
  const hitMemo = {};
  const hitsOf = (it) => {
    const k = it.uid;
    if (hitMemo[k] && hitMemo[k].rev === ED.rounds.length + ':' + ED.freeRounds.length) return hitMemo[k].v;
    const v = ED.roundsOf(it).slice();
    ED.freeRounds.forEach((r) => r.ids.forEach((id, i) => { if (id === it.id || (it.element && id.startsWith(it.id + '-'))) v.push({ r, n: i + 1, id }); }));
    hitMemo[k] = { rev: ED.rounds.length + ':' + ED.freeRounds.length, v };
    return v;
  };
  const baseName = (r) => {
    let n = String(r.name || r.key).replace(/（[^）]*）/g, '').replace(/[\s　]*\d+$/, '').trim();
    const m = /^猜[\s　]*(.+)$/.exec(n);
    if (m && !/題$/.test(n)) n = m[1].trim() + '題';
    return n.length > 10 ? n.slice(0, 10) + '…' : n;
  };
  const useOf = (h) => (h.r.series ? `系列關卡Q${h.n}` : h.r.demo ? '示範關' : h.r.free ? '獨立關卡' : baseName(h.r));
  ED.useLabel = useOf;

  /* ---------- 遮罩 ---------- */
  const CODE_MASK = { mosaic: '馬賽克', tiles: '全遮', pan: '局部遮', zoom: '局部遮', rotate: '無遮罩' };
  const joinMask = (list) => {
    const u = [...new Set(list)];
    const real = u.filter((x) => x !== '無遮罩');
    return (real.length ? real : u).join('、') || '無遮罩';
  };
  // 素材卡某個提問的遮罩
  const askMask = (st, ask, it) => {
    const shows = ED.onShows(it, st, ask), fxb = st.fxBoxes || {};
    return joinMask(shows.map((nm) => {
      const code = ED.SHOWS[nm];
      if (!code) return '無遮罩';
      if (ask === '猜台詞' && (code === 'mosaic' || code === 'tiles')) return '局部遮'; // 猜台詞的遮罩只蓋字幕
      const boxes = fxb[code] || {};
      const has = Object.keys(boxes).some((k) => (ask === '猜人物' ? k.startsWith('人物:') : k === ask));
      if (has && (code === 'mosaic' || code === 'tiles')) return '局部遮';
      return CODE_MASK[code] || '無遮罩';
    }));
  };
  // 一般圖片／影片的遮罩：看 regions
  const regionMask = (regions) => {
    const rs = (regions || []).filter((r) => r && Array.isArray(r.box) && r.box.length === 4);
    if (!rs.length) return '無遮罩';
    if (rs.every((r) => r.hide === 'mosaic')) return '馬賽克';
    const area = rs.reduce((n, r) => n + (r.box[2] * r.box[3]) / 100, 0); // 占畫面的百分比（框重疊時只是估計）
    return area >= 80 ? '全遮' : '局部遮';
  };

  /* ---------- 作品 ---------- */
  const workOf = (it, st) => {
    const tags = (st.tags || []).concat((it.raw && it.raw.tags) || []);
    for (const g of ['作品', '品牌']) {
      const list = ED.tags.groups[g] || [], t = tags.find((x) => list.includes(x));
      if (t) return t.replace(/^#/, '');
    }
    const r = it.raw || {};
    return String(r.work || '').replace(/疾風傳$/, '') || '—';
  };

  /* ---------- 一個項目的素材行 ---------- */
  // ctx：{qid, round（關卡物件）, n（第幾題）}——實際畫面分頁用，指定這一題在這一關的用途；沒給＝這個項目出現過的所有關卡
  ED.matLines = (it, ctx) => {
    ctx = ctx || {};
    if (!it || it.src !== 'bank' || it.done) return [];
    const st = ED.stateOf(it), q = it.raw || {};
    let hits = hitsOf(it);
    if (ctx.qid) hits = hits.filter((h) => h.id === ctx.qid);
    if (ctx.round) hits = [{ r: ctx.round, n: ctx.n || 0, id: ctx.qid }];
    const use = [...new Set(hits.map(useOf))].slice(0, 3).join('、') || '未排入關卡';
    const work = workOf(it, st);
    const out = [];
    const line = (kind, mask, qa, role, file) => out.push({ type: KIND[kind], use, mask, qa, work, role, file, cells: [KIND[kind], use, mask, qa, work, role] });
    if (it.element) {
      // 素材卡：題目圖（依提問方式的展示方式遮住）；品牌題另有答案圖（不遮）
      let asks = ED.activeAsks(it, st);
      if (ctx.qid) {
        const suf = ctx.qid.slice(it.id.length + 1), cm = /^c(\d+)$/.exec(suf), name = cm ? ((st.asksCustom || [])[+cm[1] - 1] || {}).name : SUFFIX[suf.replace(/\d+$/, '')];
        asks = name ? [name] : asks;
      } else if (hits.length) {
        const sufs = hits.map((h) => h.id.slice(it.id.length + 1)), names = sufs.map((suf) => { const cm = /^c(\d+)$/.exec(suf); return cm ? ((st.asksCustom || [])[+cm[1] - 1] || {}).name : SUFFIX[suf.replace(/\d+$/, '')]; }).filter(Boolean);
        if (names.length) asks = [...new Set(names)];
      }
      const mask = asks.length ? joinMask(asks.map((a) => askMask(st, a, it))) : '無遮罩';
      line('image', mask, '問答', '題目', q.image);
      const showsAnswer = !asks.length || asks.includes('猜品牌');
      if (q.answerImage && showsAnswer) line('image', '無遮罩', '無問答', '答案', q.answerImage);
      return out;
    }
    // 一般題目：題目（question）、答案（answer）、揭曉（reveal）裡的圖片／影片／聲音，同一個檔案出現在兩邊＝題目答案
    const ov = ctx.round && ctx.round.series && ED.seriesPane ? (ED.seriesPane.ovOf(ctx.round)[ctx.qid || it.id] || {}) : {};
    const type = ov.type || (st.type || q.type);
    const files = [];
    [['question', q.question, 'Q'], ['answer', q.answer, 'A'], ['reveal', q.reveal, 'A']].forEach(([, b, side]) => {
      const blk = ED.blockOf(b);
      ['video', 'audio', 'image'].forEach((k) => {
        if (!blk[k]) return;
        const f = files.find((x) => x.src === blk[k]);
        if (f) f[side] = true; else files.push({ kind: k, src: blk[k], [side]: true });
      });
    });
    const regions = st.regions || q.regions || [];
    files.forEach((f) => {
      const role = f.Q && f.A ? '題目答案' : f.Q ? '題目' : '答案';
      const mask = f.Q && f.kind !== 'audio' ? regionMask(regions) : '無遮罩';
      line(f.kind, mask, role === '答案' ? '無問答' : isOpen(type) ? '問答' : '無問答', role, f.src);
    });
    return out;
  };
  const cellsHTML = (l) => l.cells.map(esc).join('<i>/</i>');
  // 左側清單：只列第一個素材（題目）
  ED.matLine = (it) => {
    if (!it || it.src !== 'bank' || it.done) return '';
    const l = ED.matLines(it)[0];
    return l ? `<em class="mt" title="類型／用途／遮罩／是否問答／作品／題目或答案">${cellsHTML(l)}</em>` : '';
  };
  ED.matLineOf = (l) => `<em class="mt" title="類型／用途／遮罩／是否問答／作品／題目或答案">${cellsHTML(l)}</em>`;
  // 右欄：這個項目的所有素材
  ED.matBlock = (it) => {
    const ls = ED.matLines(it);
    if (!ls.length) return '';
    return `<div class="mtbox" id="mtbox"><b>素材標籤</b>${ls.map((l) => ED.matLineOf(l)).join('')}<small>類型／用途／遮罩／是否問答／作品／題目或答案</small></div>`;
  };
})();
