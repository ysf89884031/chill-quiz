/* 題庫編輯頁：素材標籤（顯示用）
   一個素材一列六欄：類型／用途／遮罩／是否問答／作品／題目或答案
   例：圖片/LOGO題/馬賽克/問答/馬自達/題目　圖片/LOGO題/無遮罩/無問答/馬自達/答案　影片/系列關卡Q1/馬賽克/問答/名偵探柯南/題目答案
   全部由現有欄位推得，不新增資料欄位、不改題庫檔。
   - 類型：圖片、影片、音檔（素材檔的種類）
   - 用途：題目所屬的關卡（ED.roundsOf；系列關卡＝系列關卡Q1～Q10，獨立關卡＝獨立關卡，示範關＝示範關，其他＝關卡名稱去掉編號，例：猜 LOGO 1 → LOGO題）
   - 遮罩：不合併、不改名，只顯示原名。圖片素材卡＝這一題提問方式指定的展示方式（shows，多個時取第一個＝出題時使用的那種：馬賽克／滑動／遮罩／放大拉遠／轉向），沒有指定＝無遮罩；
     一般圖片（沒有素材卡）看 regions 第一個範圍框的蓋法（遮罩／馬賽克／一直模糊），沒有＝無遮罩；影片素材一律＝馬賽克；音檔、答案用的素材＝無遮罩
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
  // 素材卡某個提問方式指定的展示方式（原名：馬賽克／滑動／遮罩／放大拉遠／轉向）；有多個時取第一個＝出題時使用的那種；沒有＝無遮罩
  const askMask = (st, ask, it) => ED.onShows(it, st, ask)[0] || '無遮罩';
  // 一般圖片的遮罩：看 regions 的蓋法（第一個範圍框的蓋法原名：遮罩／馬賽克／一直模糊）；沒有範圍框＝無遮罩
  const HIDE_NAME = { mosaic: '馬賽克', blur: '一直模糊' };
  const regionMask = (regions) => {
    const rs = (regions || []).filter((r) => r && Array.isArray(r.box) && r.box.length === 4);
    return rs.length ? HIDE_NAME[rs[0].hide] || '遮罩' : '無遮罩';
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
  // ctx：{qid, round（關卡物件）, n（第幾題）}——整關試播分頁用，指定這一題在這一關的用途；沒給＝這個項目出現過的所有關卡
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
      const mask = asks.length ? askMask(st, asks[0], it) : '無遮罩';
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
      const mask = f.kind === 'video' ? '馬賽克' : f.kind === 'image' && f.Q ? regionMask(regions) : '無遮罩';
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
