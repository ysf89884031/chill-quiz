/* CHILL 益智問答：共用核心（題庫註冊、設定、儲存、隨機題組、視窗同步） */
(function () {
  const Q = (window.QUIZ = window.QUIZ || {});
  Q.themes = {};
  Q.bank = {};
  Q.types = Q.types || {};
  Q.BUILD = Q.BUILD || { version: 'dev', built: '' };

  /* ---------- 題庫註冊 ---------- */
  Q.registerTheme = (t) => { Q.themes[t.key] = t; };
  Q.addQuestions = (key, list) => {
    (Q.bank[key] = Q.bank[key] || []).push(...list.map((q) => Object.assign({ level: 1, status: 'on' }, q)));
  };
  /* ---------- 素材卡：一張圖片的作品、人物、台詞、招式，自動展開成多種玩法的題目 ----------
     同一張素材卡產生的題目有相同的 group，在同一個題組裡只會出現一次。 */
  Q.elements = {};
  /* 圖片題規格：提問方式 × 展示方式。素材卡的 shows = { 提問: [展示, …] } 指定開啟的組合（沒寫就用 def；空陣列＝不出這種提問）。
     出題時一張素材卡只出一題：從開啟的提問中挑一種，再從它開啟的展示方式隨機挑一種。 */
  // 剪影已取消（老大 2026-12-02）：素材卡 shows 寫了「剪影」也會略過（tools/build.py、js/editor.js 的 SHOWS 同步）
  // 只留三種（老大 2026-12-19）：全圖（沒有效果，通常用在出題的插圖）、馬賽克（全圖＋馬賽克）、放大縮小；滑動、遮罩、轉向取消。
  // 名稱照中二命題員出題資料格式（inbox/產出/2026-12-19_中二命題員_出題資料格式/方案.md 第三節）。
  Q.SHOWS = { 全圖: 'swap', 馬賽克: 'mosaic', 放大縮小: 'zoom' };
  // 舊名稱自動換算（題庫改版前的素材卡照樣能出題，換算同方案第三節）：放大拉遠、滑動→放大縮小；遮罩、轉向→馬賽克（猜台詞的遮罩→全圖）
  Q.SHOW_OLD = { 放大拉遠: '放大縮小', 滑動: '放大縮小', 遮罩: '馬賽克', 轉向: '馬賽克' };
  Q.ASKS = {
    猜人物: { level: 2, def: ['放大縮小', '馬賽克'] },
    猜作品: { level: 1, def: ['馬賽克'] },
    猜台詞: { level: 2, def: ['全圖'], only: ['全圖', '馬賽克'] },   // 全圖＝不加效果（題庫改版前字幕照樣用 regions 蓋住，公布時露出）
    猜招式: { level: 2, def: ['放大縮小', '馬賽克'] },
    猜品牌: { level: 1, def: ['馬賽克'] },
    猜物品: { level: 2, def: ['放大縮小', '馬賽克'] },
    猜地點: { level: 2, def: ['馬賽克'] },
  };
  // 這張素材卡可以用哪些提問（依資料）
  Q.asksOf = (el) => Object.keys(Q.ASKS).filter((a) => ({
    猜人物: (el.people || []).length > 0, 猜作品: !!el.work && !el.hideWork, 猜台詞: !!el.quote, 猜招式: !!el.move,
    猜品牌: !!el.brand, 猜物品: !!el.item, 猜地點: !!el.place,
  }[a]));
  // 系列關卡主題曲每一題的預設狀態（投影 js/app.js 的 bgmWant 與編輯頁 js/editor-series.js 共用，要改預設只改這裡）：
  // 第 1 題題目與公布都播放（題目自己有聲音／影片則 mute＝整題不播），第 2 題起小聲；回傳 {q: 題目畫面, a: 答案畫面}，值 play｜low｜mute
  Q.musicDefault = (isFirst, hasOwnAV) => (isFirst ? (hasOwnAV ? { q: 'mute', a: 'mute' } : { q: 'play', a: 'play' }) : { q: 'low', a: 'low' });
  Q.CUSTOM_SHOWS = ['馬賽克'];  // 自訂提問（asksCustom）預設展示方式（tools/build.py 的 CUSTOM_SHOWS 同步）
  // 素材卡 shows 的舊名稱先換算、去掉重複，再只留這種提問允許的；空陣列（不出這種提問）照舊
  Q.showsOf = (el, ask) => {
    const own = el.shows && Array.isArray(el.shows[ask]) ? el.shows[ask] : null;
    const def = Q.ASKS[ask] ? Q.ASKS[ask].def : Q.CUSTOM_SHOWS;
    const only = (Q.ASKS[ask] && Q.ASKS[ask].only) || Object.keys(Q.SHOWS);
    const conv = (x) => (ask === '猜台詞' && x === '遮罩' ? '全圖' : Q.SHOW_OLD[x] || x);
    const pick = (s) => s.map(conv).filter((x, i, a) => x in Q.SHOWS && only.includes(x) && a.indexOf(x) === i);
    const s = pick(own || def);
    return s.length || (own && !own.length) ? s : pick(def);   // 換算後沒有可用的（例：猜台詞只勾滑動）→ 用預設，題目不消失
  };
  // 有原音的猜台詞題自動提示：開頭 k 個字（k＝字數÷3 取整，1～4；標點不算字），整句太短（不到 2 字）就不給
  Q.autoHint = (text) => {
    const t = String(text || ''), isCh = (c) => /[\p{L}\p{N}]/u.test(c), n = [...t].filter(isCh).length;
    const k = Math.min(4, Math.max(1, Math.floor(n / 3)));
    if (n < 2) return null;
    let cnt = 0, out = '';
    for (const c of t) { if (cnt >= k) break; out += c; if (isCh(c)) cnt++; }
    return out && out !== t ? { stageHint: out } : null;
  };
  Q.splitQuote = (text) => {
    const segs = []; const re = /([^，。！？、；：…—\s,.!?]+)([，。！？、；：…—\s,.!?]*)/g; let m;
    while ((m = re.exec(text))) segs.push({ t: m[1], p: m[2] });
    return segs;
  };
  const PUNCT = /[，。！？、；：…—\s,.!?「」『』（）()]/g;
  // 字的單位：連續的英文字母／數字算 1 個單位（Armani＝1 字），中文每字 1 個
  Q.units = (t) => String(t || '').match(/[A-Za-z0-9]+|[\s\S]/gu) || [];
  Q.quoteLen = (t) => Q.units(String(t || '').replace(PUNCT, '')).length;
  Q.isBox = (b) => Array.isArray(b) && b.length === 4 && b.every((v) => typeof v === 'number' && v >= 0 && v <= 100) && b[2] > 0 && b[3] > 0;
  /* ---------- 素材卡改版（2026-12-19；格式 inbox/產出/2026-12-19_偏執素材控_素材卡格式/格式.md、inbox/產出/2026-12-19_中二命題員_出題資料格式/方案.md） ----------
     素材卡放 bank/materials.json（mid → 圖檔、特效框 fx、能不能用）；出題卡（bank/pic.js 等）用 mid 指向素材卡、不再寫 image。
     出題卡沒有 image 時才走新做法（舊卡照舊，搬家前後都能播）：圖、答案產品圖（image2）、特效框都讀素材卡；
     素材卡要「已核准＋允許單獨出題」才展開；展示方式由素材卡的 effect（無特效／馬賽克／放大縮小＋zoom 起點框）決定，一張一種。
     一般題目的 {"mid": "M-…"} 區塊在 Q.blk 讀取時換成素材卡的圖（一律全圖），見 js/media.js。 */
  Q.materials = {};
  Q.matOf = (mid) => (mid && Q.materials[mid]) || null;
  const matCard = (el) => !el.image && !!el.mid;
  const matUse = (el) => {
    const m = Q.matOf(el.mid);
    if (!m || m.state !== '已核准' || !m.solo || !m.image) return null;
    // 一張照片只有一種特效（老大 2026-12-19，取代出題卡 shows 的展示方式）。
    // 素材卡 effect：無特效＝全圖（swap）、馬賽克＝整張馬賽克（mosaic）、放大縮小＝從 zoom 起點框拉遠（zoom）；放大縮小沒有 zoom 框時當全圖。
    // 過渡：還沒有 effect 的舊素材卡讀 fx（有 fx.zoom＝放大縮小；否則有 fx.mosaic＝馬賽克；都沒有＝全圖）
    const box = {};
    let one;
    if (m.effect) {
      one = m.effect === '馬賽克' ? '馬賽克' : m.effect === '放大縮小' && Q.isBox(m.zoom) ? '放大縮小' : '全圖';
      if (one === '放大縮小') box.zoom = m.zoom;
    } else {
      const fx = m.fx && typeof m.fx === 'object' ? m.fx : {};
      ['zoom', 'mosaic'].forEach((k) => { if (Q.isBox(fx[k])) box[k] = fx[k]; });
      one = box.zoom ? '放大縮小' : 'mosaic' in fx ? '馬賽克' : '全圖';
      if (one === '放大縮小') delete box.mosaic;
    }
    return { m, box, one };
  };
  Q.expandElement = (el) => {
    let mu = null;
    if (matCard(el)) {
      mu = matUse(el); if (!mu) return [];
      // 出哪些提問：出題卡 asks（只列要出的提問，含 asksCustom 的 name；空清單＝這張不出題；中二命題員方案第八節）；
      // 過渡：還沒有 asks 的卡看 shows（空陣列＝不出這種提問）。展示方式一律用素材卡那一種，這種提問不允許時改全圖（例：猜台詞不能放大縮小）
      const askOn = Array.isArray(el.asks) ? (a) => el.asks.includes(a) : (a) => Q.showsOf(el, a).length > 0;
      const shows = {};
      Object.keys(Q.ASKS).concat((el.asksCustom || []).map((c) => c && c.name).filter(Boolean)).forEach((a) => {
        const only = (Q.ASKS[a] && Q.ASKS[a].only) || Object.keys(Q.SHOWS);
        shows[a] = !askOn(a) ? [] : only.includes(mu.one) ? [mu.one] : only.includes('全圖') ? ['全圖'] : [];
      });
      el = Object.assign({}, el, { image: mu.m.image, answerImage: mu.m.image2 || el.answerImage, regions: [], fxBoxes: null, shows });
    }
    const out = [], regions = el.regions || [];
    const boxOf = (name) => { const r = regions.find((x) => x.name === name); return r ? r.box : null; };
    const subject = mu ? mu.box.zoom || null : Q.subjectBox ? Q.subjectBox(regions) : null;
    const work = el.work ? `《${el.work}》` : '';
    const join = (...a) => a.filter(Boolean).join('　');
    const img = (text) => ({ image: el.image, text });
    const fx = (ask) => Q.showsOf(el, ask).map((x) => Q.SHOWS[x]);
    const base = (suffix, play, ask) => ({ id: `${el.id}-${suffix}`, group: el.id, element: el.id, play, ask: ask || play,
      level: (el.levels && el.levels[play]) || Q.ASKS[ask || play].level, domain: el.domain, tags: el.tags || [], status: el.status || 'on', regions });
    const open = (suffix, ask, text, answer, extra) => {
      const effects = fx(ask); if (!effects.length) return;
      out.push(Object.assign(base(suffix, ask), { type: 'open', question: img(text), answer, effects }, extra));
    };
    const asks = Q.asksOf(el);
    // 有位置（左邊、右邊…）的角色：放大拉遠、滑動時畫面只看得到這個角色，不提位置；轉向時說「轉正後」
    const posAsk = (p) => (!p.ask && p.pos ? { fxAsk: { zoom: '這個角色是誰？', pan: '這個角色是誰？', rotate: `畫面轉正後，${p.pos}的角色是誰？` } } : {});
    if (asks.includes('猜作品')) open('work', '猜作品', '這是哪部作品？', el.work, { note: el.workNote || '', focusBox: subject });
    if (asks.includes('猜人物')) (el.people || []).forEach((p, i) => {
      open('person' + (i + 1), '猜人物', p.ask || (p.pos ? `畫面${p.pos}的角色是誰？` : '這個角色是誰？'), p.name, Object.assign({ note: join(work, p.note), focusBox: boxOf(p.region || p.name) || subject }, posAsk(p)));
    });
    if (asks.includes('猜台詞')) {
      const qt = el.quote, effects = fx('猜台詞').map((e) => (e === 'tiles' || e === 'swap' ? 'mask' : e));   // 全圖＝mask（不加效果，只蓋 regions 的字幕）
      if (effects.length) {
        const common = { type: 'fill', image: el.image, quote: qt.text, segments: Q.splitQuote(qt.text), before: qt.before || '', after: qt.after || '', effects, focusBox: subject };
        // 台詞原音 quote.audio＝{ audio: mp3 或 mp4（只播聲音）, start?, end? }：公布答案時播一次（題目欄位 revealAudio，不放進 answer）
        if (qt.audio && qt.audio.audio) common.revealAudio = qt.audio;
        // quote.blanks：老大指定的空格（全形［ ］框起來），照這些空格出題，不隨機挖空、不額外露字
        const bl = typeof qt.blanks === 'string' && /［[^］]+］/.test(qt.blanks) ? qt.blanks : '';
        // 兩階段提示（老大 2026-12-24；和 tools/build.py 相同）：quote.hint（台詞開頭幾個字）／hintBefore（前一句）二選一，
        // 有時整句全空格（mode all）、hints 0，不走 fill、blanks
        const has = (v) => !!String(v || '').trim(), hH = has(qt.hint), hB = has(qt.hintBefore);
        const stage = hH && !hB && typeof qt.hint === 'string' && String(qt.text).startsWith(qt.hint) && qt.hint !== qt.text ? { stageHint: qt.hint }
          : hB && !hH && typeof qt.hintBefore === 'string' ? { stageBefore: qt.hintBefore }
          // 沒寫 hint／hintBefore：有台詞原音（quote.audio），或整句猜台詞（沒有 fill／blanks），一律走兩階段，短提示自動露開頭字（字數÷3，1～4 字；老大 2026-12-29「猜台詞是先放圖片，提示放文字，解答撥音檔」、2026-12-30 沒提示沒原音的也一律三下；tools/build.py 要同步）
          : !hH && !hB && !bl && (common.revealAudio || !qt.fill) ? Q.autoHint(qt.text) : null;   // 有指定空格（blanks）一律照空格出題，有原音照樣公布時播（老大在編輯頁用 [ ] 指定；中二命題員 2026-12-30 轉）
        if (stage) out.push(Object.assign(base('quote', '猜台詞'), common, stage, { mode: 'all', hints: 0,
          // 出題卡的 ask 若引用了前一句，提示 1 就會露出來 → 改用預設問句（前一句留到提示 2）
          ask: (qt.ask && !(stage.stageBefore && qt.ask.includes(stage.stageBefore)) ? qt.ask : '') || (Q.quoteLen(qt.text) > 10 ? '全文背誦：這一幕的經典台詞是？' : '這一幕的經典台詞是？'), note: join(work, qt.original, qt.note) }));
        else if (bl) out.push(Object.assign(base('quote', '猜台詞'), common, { quote: bl.replace(/［|］/g, ''), segments: Q.splitQuote(bl.replace(/［|］/g, '')),
          question: bl.replace(/［([^］]+)］/g, '{$1}'), ask: qt.ask || '空格裡的台詞是什麼？', title: el.work || '', note: join(work, qt.original, qt.note) }));
        else if (qt.fill) out.push(Object.assign(base('quote', '台詞填空', '猜台詞'), common, { mode: 'pick', ask: qt.ask || '台詞填空', title: el.work || '', note: join(qt.original, qt.note) }));
        else out.push(Object.assign(base('quote', '猜台詞'), common, { mode: 'all', hints: Q.quoteLen(qt.text) > 10 ? 2 : 0,
          ask: qt.ask || (Q.quoteLen(qt.text) > 10 ? '全文背誦：這一幕的經典台詞是？' : '這一幕的經典台詞是？'), note: join(work, qt.original, qt.note) }));
      }
    }
    if (asks.includes('猜招式')) open('move', '猜招式', '這是什麼招式？', el.move, { note: work, focusBox: subject });
    if (asks.includes('猜品牌')) open('brand', '猜品牌', el.brandAsk || '這是哪個品牌？', el.answerImage ? { image: el.answerImage, text: el.brand } : el.brand,
      Object.assign({ note: el.brandNote || '', focusBox: subject, answerTextBox: el.answerTextBox, plate: !!el.logo, feather: !!el.answerImage && !el.cutout }, el.cutout ? { layout: 'brand', bleed: el.bleed || [] } : {}));
    if (asks.includes('猜物品')) open('item', '猜物品', el.itemAsk || '放大的是什麼東西？', el.item, { note: el.itemNote || '', focusBox: subject });
    // 自訂提問 asksCustom：每一項出一題，id「素材卡-c1」起、play「自訂提問」、問答題（tools/build.py 的 expand_element 同步；ask、answer 空的不出題）
    (Array.isArray(el.asksCustom) ? el.asksCustom : []).forEach((c, i) => {
      if (!c || !c.name) return;
      const effects = Q.showsOf(el, c.name).map((x) => Q.SHOWS[x]);
      if (!effects.length || !c.ask || !c.answer) return;
      out.push(Object.assign(base('c' + (i + 1), '自訂提問', '猜人物'), { ask: c.name, playName: c.name, level: (el.levels && el.levels[c.name]) || 2,
        type: 'open', question: img(c.ask), answer: c.answer, note: join(work, c.note), effects, focusBox: boxOf(c.name) || subject, _fx: c.name }));
    });
    if (asks.includes('猜地點')) open('place', '猜地點', el.placeAsk || '這是哪裡？', el.place, { note: el.placeNote || '', focusBox: subject });
    // fxBoxes：每個特效各自的範圍框 { 特效: { 對象: [左, 上, 寬, 高] } }；對象＝「人物:名字」（猜人物）或提問名稱（自訂提問用 name）
    // 每題只放對象符合這一題的設定 → q.fxBox = { zoom: […], mosaic: […] … }（沒有就照預設：zoom／pan 用 focusBox，其他整張圖）
    const fxb = el.fxBoxes && typeof el.fxBoxes === 'object' ? el.fxBoxes : null;
    out.forEach((q) => {
      const who = q._fx || (q.play === '猜人物' ? '人物:' + q.answer : q.play === '台詞填空' ? '猜台詞' : q.play);
      delete q._fx;
      if (!fxb) return;
      const box = {};
      Object.keys(fxb).forEach((f) => { const b = fxb[f] && fxb[f][who]; if (Q.isBox(b)) box[f] = b; });
      if (Object.keys(box).length) q.fxBox = box;
    });
    if (mu && Object.keys(mu.box).length) out.forEach((q) => { q.fxBox = Object.assign({}, mu.box); });   // 新素材卡：每題都用素材卡的特效框
    out.forEach((q) => { const t = (el.tips || {})[q.playName || q.play]; if (t) q.tip = t; Object.keys(q).forEach((k) => { if (q[k] == null) delete q[k]; }); });
    return out;
  };
  // 題組依標籤歸類：素材卡的猜人物題一律歸到「猜人物」題組（key: who）（tools/build.py 的 ROUTE 要同步）
  Q.ROUTE = { 猜人物: 'who' };
  const addExpanded = (key, list) => {
    const qs = list.flatMap(Q.expandElement), dest = (q) => (Q.ROUTE[q.play] && Q.ROUTE[q.play] !== key ? Q.ROUTE[q.play] : key), by = {};
    qs.forEach((q) => (by[dest(q)] = by[dest(q)] || []).push(dest(q) === key ? q : Object.assign({ from: key }, q)));
    Object.keys(by).forEach((k) => Q.addQuestions(k, by[k]));
  };
  Q.addElements = (key, list) => {
    (Q.elements[key] = Q.elements[key] || []).push(...list);
    addExpanded(key, list);   // 新素材卡此時素材還沒讀進來，先不展開；Q.loadMaterials 讀完再展開
  };
  // 讀 bank/materials.json（沒有這個檔＝還沒搬家，照舊）；讀完把新做法的出題卡重新展開。Q.loadRounds 會先等它
  Q.loadMaterials = () => {
    if (Q._matP) return Q._matP;
    const get = Q.MATERIALS ? Promise.resolve(Q.MATERIALS) : fetch('bank/materials.json').then((r) => (r.ok ? r.json() : null)).catch(() => null);
    Q._matP = get.then((list) => {
      (Array.isArray(list) ? list : []).forEach((m) => { if (m && m.mid) Q.materials[m.mid] = m; });
      Object.keys(Q.elements).forEach((key) => {
        const cards = Q.elements[key].filter(matCard); if (!cards.length) return;
        const ids = new Set(cards.map((e) => e.id));
        Object.keys(Q.bank).forEach((k) => { Q.bank[k] = Q.bank[k].filter((q) => !ids.has(q.element)); });
        addExpanded(key, cards);
      });
      // 一般題目的插圖 {"mid"}／{"mids"}：素材卡要「已核准＋允許作為插圖」，否則整題不出（方案第五節；build.py 同樣警告）
      if (Object.keys(Q.materials).length) {
        const okIllus = (mid) => { const m = Q.matOf(mid); return !!(m && m.state === '已核准' && m.illus && m.image); };
        const midsOf = (b) => (b && typeof b === 'object' ? [].concat(b.mid ? [b.mid] : [], Array.isArray(b.mids) ? b.mids : []) : []);
        const bad = (q) => !q.element && [q.question, q.answer, q.reveal, q.material].concat(Array.isArray(q.wrong) ? q.wrong : []).some((b) => midsOf(b).some((x) => !okIllus(x)));
        Object.keys(Q.bank).forEach((k) => { Q.bank[k] = Q.bank[k].filter((q) => !bad(q)); });
      }
      return Q.materials;
    });
    return Q._matP;
  };

  Q.themeList = () => Object.values(Q.themes).filter((t) => !t.virtual && !t.topic).sort((a, b) => (a.order || 99) - (b.order || 99));
  /* ---------- 專題：依標籤把各主題的題目收成一關（標籤清單由 build.py 算好放在 QUIZ.BUILD.topics） ---------- */
  Q.topicList = () => Object.values(Q.themes).filter((t) => t.topic);
  Q.setupTopics = () => {
    const base = Q.themes.topic; if (!base) return;
    ((Q.BUILD || {}).topics || []).forEach((tp) => {
      const key = 'topic:' + tp.tag, seen = new Set(), list = [];
      Object.keys(Q.bank).forEach((k) => { if (k === 'sample' || k.startsWith('topic:')) return; Q.bank[k].forEach((q) => {
        if (!(q.tags || []).includes(tp.tag) || seen.has(q.id)) return;
        // 答案就是專題本身的猜歌手／猜人物沒有意義（例如周杰倫專題的猜歌手），不收
        const ans = typeof q.answer === 'string' ? q.answer : (q.answer && q.answer.text) || '';
        if (['猜歌手', '猜人物'].includes(q.play) && ans.includes(tp.tag.slice(1))) return;
        seen.add(q.id); list.push(q);
      }); });
      if (!list.length) return;
      Q.bank[key] = list;
      Q.themes[key] = Object.assign({}, base, { key, name: tp.tag.slice(1) + ' 專題', tagline: `跨 ${tp.themes.length} 個主題，共 ${list.length} 題`, topic: tp.tag, virtual: false, order: 90 });
    });
  };
  /* ---------- 活動題組（bank/rounds.json）：固定題目、固定順序、題組自己的計分規則 ----------
     有 QUIZ.ROUNDS（之後可由 build.py 產生）就直接用，否則讀 bank/rounds.json。 */
  Q.rounds = [];
  Q.loadRounds = () => {
    if (Q._roundsP) return Q._roundsP;
    const use = (d) => {
      const list = Array.isArray(d) ? d : (d && d.rounds) || [];
      Q.rounds = list.filter((r) => r && r.key && Array.isArray(r.ids));
      // 獨立關卡（freeRounds，各類型關卡用；與題組 groups 無關）
      Q.freeRounds = (d && Array.isArray(d.freeRounds) ? d.freeRounds : []).filter((r) => r && r.key && Array.isArray(r.ids)).map((r) => Object.assign({}, r, { free: true }));
      // 示範題（開場熟悉答題方式，不計分）
      Q.demoRound = d && d.demo && Array.isArray(d.demo.ids) ? Object.assign({ key: 'demo', name: '示範關' }, d.demo, { demo: true }) : null;
      // 題組（一場活動＝10 個關卡串成、共用積分）：開場讓主持人選一個；沒有 groups 時由 Q.autoGroup() 自動排一組
      // 暫停的題組（"hidden": true，老大 2026-12-31「綜合跟知識王可以先暫停」）與只剩示範關的題組不列出，避免出現空題組卡片
      Q.groups = (d && Array.isArray(d.groups) ? d.groups : []).filter((g) => g && g.key && !g.hidden && Array.isArray(g.rounds) && g.rounds.some((k) => k !== 'demo'));
      Q.program = d && d.program && typeof d.program === 'object' ? d.program : null;
      return Q.rounds;
    };
    // 同時讀標籤字典（bank/tags.json）的「作品」分組，供「作品問答」判斷；讀不到就當沒有（各類型關卡照常，只是不合併）
    const tagsP = fetch('bank/tags.json').then((r) => (r.ok ? r.json() : null)).then((t) => {
      const g = t && t.groups && t.groups['作品'];
      Q.workTags = new Set(Array.isArray(g) ? g.map((x) => String(x).replace(/^#/, '')) : []);
    }).catch(() => {});
    Q._roundsP = Promise.all([tagsP, Q.loadMaterials()]).then(() => (Q.ROUNDS ? use(Q.ROUNDS)
      : fetch('bank/rounds.json').then((r) => (r.ok ? r.json() : null)).then(use).catch(() => use(null))));
    return Q._roundsP;
  };
  Q.freeRounds = [];
  Q.workTags = new Set();
  Q.demoRound = null;
  Q.groups = [];
  Q.program = null;
  Q.findRound = (key) => (key === 'demo' && Q.demoRound) || Q.rounds.find((r) => r.key === key) || Q.freeRounds.find((r) => r.key === key) || null;
  Q.bankOf = (id) => Object.keys(Q.bank).find((k) => !k.startsWith('topic:') && Q.bank[k].some((q) => q.id === id)) || null;
  /* ---------- 系列關卡（rounds.json 的 round 有 "series": true）----------
     照 ids 的順序整關出（不打亂、不抽題）；override 是「這題在系列裡的改寫」：{題號: {question, wrong, note, type, level, …, base}}。
     出題時把 override 的欄位淺層覆蓋到題目的「複本」上（base 只給檢查用，不套用），題庫裡的原題完全不動，
     所以同一個題號在其他關卡、預覽、使用紀錄都還是原題。type 決定作答方式（choice＝所有人答，open／fill＝搶答），level 決定計分與倒數。
     系列裡的題目一律算同一組（set＝series:關卡 key）：只在開頭放一張過場卡、題目上方標「系列 A｜第 N／10 題」、最後有系列小結；
     主題曲（背景音樂）寫在關卡的 song：{audio, caption, loop, bgm}；沒有 song 時用第 1 題的 material（舊寫法），都沒有就是沒有背景音樂（2026-12-03 老大）。
     舊的 set／setIndex 寫法照常可用；同時有兩種時以 rounds.json 的 ids 順序為準。 */
  Q.isSeries = (r) => !!(r && r.series === true);
  /* 投影顯示的說明：歌曲題 note 的片段標記（「〈歌名〉前奏」的前奏／副歌／主歌／中間片段等）不投影（Fable 第二批審查 12-27）。
     題庫原文不改：js/app.js songPart 仍靠 note 的這幾個字找同一首歌的副歌。 */
  Q.noteShow = (q) => String((q && q.note) || '').replace(/〉\s*(前奏|副歌|主歌|中間片段|間奏|尾奏)(?=$|[。．・（(＋\s])/g, '〉').replace(/〉・\s*/g, '〉 ').trim();
  /* 系列關卡的名稱保密（2026-12-03 老大；題組 1 試玩後改成一律保密）：投影與手機上系列關卡的名稱永遠只顯示
     冒號（：或 :）前面的「系列關卡」，第 1 題公布後、玩完也一樣。畫面上要顯示關卡名稱一律用 Q.roundTitle(r)。一般關卡照原名。 */
  Q.SERIES_TITLE = '系列關卡';
  Q.roundTitle = (r) => {
    if (!r) return '';
    const name = String(r.name || '');
    if (!Q.isSeries(r)) return name;
    return Q.SERIES_TITLE;   // 系列關卡名稱一律只顯示「系列關卡」（2026-12-30 關卡名稱改成「系列・作品 篇名」，不再靠冒號切）
  };
  /* 說明文字（題組 desc、關卡 desc）裡出現的系列關卡名稱也一起遮：完整名稱換成 Q.roundTitle 的結果，
     剩下單獨出現的作品名（冒號後面、它的第一個詞、topic）換成「？？？」 */
  Q.hideRoundNames = (text, rounds) => {
    let s = String(text || '');
    const ser = (rounds || []).filter((r) => Q.isSeries(r));
    // 先換掉所有系列關卡的完整名稱（長的先換），再處理單獨出現的作品名，避免別關的作品名先被換掉、留下「中忍考試篇」這類尾巴
    ser.map((r) => String(r.name || '')).filter(Boolean).sort((a, b) => b.length - a.length).forEach((name) => { s = s.split(name).join(Q.SERIES_TITLE); });
    const title = Q.SERIES_TITLE, words = new Set();
    ser.forEach((r) => {
      const name = String(r.name || '');
      const work = /[：:・]/.test(name) ? name.replace(/^[^：:・]*[：:・]/, '').trim() : '';   // 「系列・航海王 推進城篇」或舊寫法「系列關卡：…」
      [work, work.split(/\s+/)[0], String(r.topic || '').trim()].forEach((w) => { if (w && w !== title) words.add(w); });
    });
    [...words].sort((a, b) => b.length - a.length).forEach((w) => { s = s.split(w).join('？？？'); });   // 所有關卡的作品名一起由長到短換
    s = s.split(title + '：？？？').join(title).split(title + ':？？？').join(title).split('系列・？？？').join(title);   // 「系列關卡：？？？」「系列・？？？」收成「系列關卡」
    return s;
  };
  // 題目＋系列改寫 → 新的複本（不改原題）
  Q.withOver = (q, ov) => {
    if (!q) return q;
    const c = Object.assign({}, q);
    if (ov && typeof ov === 'object') Object.keys(ov).forEach((k) => { if (k !== 'base' && k !== 'id' && ov[k] !== undefined) c[k] = ov[k]; });
    if (!Q.types[c.type] || (c.type === 'choice' && !(Array.isArray(c.wrong) && c.wrong.length))) c.type = q.type;   // 改成選擇題卻沒有錯誤選項：照原題型
    if (c.type !== q.type && c.template && Q.types[c.type] && !(Q.types[c.type].templates || []).includes(c.template)) delete c.template;   // 原題指定的版型不適用新題型
    if (c.type !== q.type) { delete c.mode; }   // 素材卡填空的出題方式（pick）只適用原題型
    return c;
  };
  // 系列關卡裡第 i 題的實際題目（有 override 就套用）
  const seriesCache = new WeakMap();
  // set：出題中的題組（G.set）；有 series 資訊時回傳系列裡的複本，否則就是原題
  Q.setQ = (set, id) => {
    const q = Q.findQ(id);
    if (!q || !set || !set.series) return q;
    let m = seriesCache.get(set); if (!m) seriesCache.set(set, (m = new Map()));
    if (m.has(id) && m.get(id).src === q) return m.get(id).q;
    const sr = set.series, c = Q.withOver(q, (sr.over || {})[id]);
    // 系列關卡一律整關算同一個系列（2026-12-03 老大）：第 1 題沒有素材時也一樣，只是沒有背景音樂
    c.set = 'series:' + sr.key; c.setIndex = set.ids.indexOf(id) + 1; c.seriesMat = sr.mat || null;
    m.set(id, { src: q, q: c });
    return c;
  };
  /* 系列關卡的主題曲（共用素材）：優先用關卡本身的 song（rounds.json／series.json：{audio, caption, loop, bgm}），
     沒有 song 時退回第 1 題的 material（舊寫法：第 1 題所在 set 的 material），都沒有就是 null（沒有背景音樂）。
     同一個關卡物件只算一次（回傳同一個物件，app.js 判斷是否換歌時比對 key 與檔案）。 */
  const songCache = new WeakMap();
  Q.seriesMat = (r) => {
    if (!r) return null;
    const sg = r.song;
    if (sg && typeof sg === 'object' && Q.matKind(sg)) {
      if (!songCache.has(r) || songCache.get(r).src !== sg) songCache.set(r, { src: sg, m: Object.assign({}, sg) });
      return songCache.get(r).m;
    }
    const q = Q.findQ((r.ids || [])[0]);
    return q ? q.material || Q.setMaterial(q) || null : null;
  };
  // 關卡層級的媒體（系列主題曲）：預載用
  Q.roundExtraMedia = (r) => (Q.isSeries(r) && r.song && typeof r.song === 'object' && Q.blkMedia ? Q.blkMedia(r.song) : []);
  // 題組可以出的題目（找得到、題型存在、沒有停用）；系列關卡回傳套用 override 後的複本
  Q.roundQs = (r) => {
    const ser = Q.isSeries(r) ? { series: { key: r.key, over: r.override || {}, mat: Q.seriesMat(r) }, ids: r.ids || [] } : null;
    return (r.ids || []).map((id) => (ser ? Q.setQ(ser, id) : Q.findQ(id))).filter((q) => q && q.status !== 'off' && Q.types[q.type]);
  };
  /* 每次抽題上限（關卡欄位 "pick": 10，看片猜作品）：題目多於 pick 時隨機抽 pick 題，同一個 group（同作品／同素材卡）一場只出一題；
     抽到的題目維持 rounds.json 原本的順序（由易到難）。抽好的題號由 app.js 存在比賽狀態（G.roundPicks），重新整理／續玩不變。
     沒寫 pick 的題組照舊：全部題目都出。 */
  Q.roundLimit = (r) => { const n = Math.floor(+(r && r.pick)); return n > 0 ? n : 0; };
  Q.roundPick = (r, seed, pool) => {   // pool：只從這些題目抽（團存檔避開玩過的），不給＝整關
    const qs = pool || Q.roundQs(r), lim = Q.roundLimit(r);
    if (!lim || Q.isSeries(r)) return qs.map((q) => q.id);   // 系列關卡整關照順序出，不抽題
    const rnd = Q.rng(seed || Math.floor(Math.random() * 1e9)), got = new Set(), groups = new Set();
    let k = 0;
    shuffle(qs, rnd).forEach((q) => {
      const g = q.set ? 'set:' + q.set : (q.group || q.id);
      if (k >= lim || groups.has(g)) return;
      groups.add(g); k++;
      // 素材題組整組一起出（算 1 個）；一般題目同一個 group 只取這一題
      (q.set ? qs.filter((x) => x.set === q.set) : [q]).forEach((x) => got.add(x.id));
    });
    return qs.filter((q) => got.has(q.id)).map((q) => q.id);
  };
  // 選單、選題組畫面顯示的題數：有 pick 時＝min(可出的作品數, pick)
  Q.roundN = (r) => {
    const qs = Q.roundQs(r), lim = Q.roundLimit(r);
    if (!lim || Q.isSeries(r)) return qs.length;
    return Math.min(lim, new Set(qs.map((q) => (q.set ? 'set:' + q.set : (q.group || q.id)))).size);
  };
  // 題組外觀：用題目最多的那個主題，整關一致（混合主題時字體、顏色不跳來跳去）
  Q.roundTheme = (r) => {
    const n = {}; let best = null;
    (r.ids || []).forEach((id) => { const k = Q.bankOf(id); if (k && Q.themes[k]) { n[k] = (n[k] || 0) + 1; if (!best || n[k] > n[best]) best = k; } });
    return best;
  };
  /* ---------- 關卡屬性（題組排程、畫面標示共用） ----------
     作答方式只有兩種：選擇＝所有人一起回答；問答（open、fill）＝搶答（docs/名詞定義.md）。
     關卡欄位 type（choice｜open｜mixed；mixed＝系列關卡）、topic、slot（warmup｜main｜music）可省略，省略時由題目與舊欄位推算。 */
  Q.ANSWER_LABEL = { choice: '所有人一起回答', open: '搶答', mixed: '所有人一起回答＋搶答' };
  const ansOf = (q) => (q.type === 'choice' || q.type === 'truefalse' || q.type === 'order' ? 'choice' : 'open');
  // 依題目實際的題型：全選擇＝choice、全問答＝open、混合＝mixed
  Q.roundAnswer = (r) => {
    if (!r) return '';
    const ts = new Set(Q.roundQs(r).map(ansOf));
    if (ts.size === 1) return [...ts][0];
    if (ts.size > 1) return 'mixed';
    return r.type === 'choice' ? 'choice' : r.type === 'mixed' ? 'mixed' : /全員|所有人/.test(r.mode || '') ? 'choice' : 'open';
  };
  Q.roundType = (r) => (r && ['choice', 'open', 'mixed'].includes(r.type) ? r.type : Q.roundAnswer(r));
  Q.roundModeLabel = (r) => (!r ? '' : r.demo ? '示範，練習計分' : Q.ANSWER_LABEL[Q.roundAnswer(r)] || '');
  Q.roundTopic = (r) => (r ? String(r.topic || r.family || r.key) : '');
  Q.roundSlot = (r) => {
    if (!r) return '';
    if (r.demo) return 'demo';
    if (r.slot) return r.slot;
    if (r.music && !Q.roundQs(r).some((q) => q.set)) return 'music';   // 系列關卡（主題曲背景音樂）算主關卡
    return /^cold/.test(r.key) && Q.roundType(r) === 'choice' ? 'warmup' : 'main';
  };
  // 素材組（一段素材 × 5 題，已取消）：開場自動排題組時不排；系列關卡（背景音樂）照常
  Q.roundHasMat = (r) => Q.isSeries(r) ? !!(Q.seriesMat(r) && !Q.seriesMat(r).bgm) : Q.roundQs(r).some((q) => q.set && !((Q.setMaterial(q) || {}).bgm));
  Q.DEFAULT_SLOTS = ['demo', 'warmup', 'main', 'main', 'main', 'main', 'main', 'main', 'main', 'music', 'music'];
  /* 沒有 groups 時自動排一組：照 program.slots（沒有就用預設：示範→暖場→7 個主關卡→2 個音樂，示範關＋10 個正式關卡，老大 2026-12-03 定案），
     相鄰兩關 program.adjacentDiff（預設 topic、type）盡量不同（音樂關卡之間不比 type）、同 family 盡量不重複；試多次取違規最少的排法 */
  Q.autoGroup = (rnd) => {
    rnd = rnd || Math.random;
    const prog = Q.program || {};
    const slots = Array.isArray(prog.slots) && prog.slots.length ? prog.slots : Q.DEFAULT_SLOTS;
    const diff = Array.isArray(prog.adjacentDiff) ? prog.adjacentDiff : ['topic', 'type'];
    const val = { topic: Q.roundTopic, type: Q.roundType };
    const pool = Q.rounds.filter((r) => !r.demo && Q.roundTheme(r) && Q.roundN(r) > 0 && !Q.roundHasMat(r) && Q.roundAllowed(r));
    const by = {}; pool.forEach((r) => (by[Q.roundSlot(r)] = by[Q.roundSlot(r)] || []).push(r));
    let best = null, bestS = Infinity;
    for (let k = 0; k < 500 && bestS > 0; k++) {
      const used = new Set(), out = [], fams = {}; let s = 0;
      slots.forEach((slot) => {
        if (slot === 'demo') { if (Q.demoRound) out.push(Q.demoRound); return; }
        const free = (list) => (list || []).filter((r) => !used.has(r.key));
        let c = free(by[slot]);
        if (!c.length && slot === 'warmup') c = free(by.main).filter((r) => Q.roundType(r) === 'choice');
        if (!c.length && slot !== 'music') c = free(by.main);
        if (!c.length) { s += 100; return; }
        const r = c[Math.floor(rnd() * c.length)];
        used.add(r.key); out.push(r);
        const f = r.family || r.key; if (fams[f]) s += 0.5; fams[f] = 1;
      });
      for (let i = 1; i < out.length; i++) {
        const a = out[i - 1], b = out[i]; if (a.demo || b.demo) continue;
        diff.forEach((f) => { if (f === 'type' && Q.roundSlot(a) === 'music' && Q.roundSlot(b) === 'music') return; if (val[f] && val[f](a) === val[f](b)) s += 1; });   // 最後兩個音樂關卡都是搶答，只要求主題不同
      }
      if (s < bestS) { bestS = s; best = out; }
    }
    return { key: 'auto', name: '預設題組', desc: '依關卡排法自動組成（示範關→暖場→主關卡→音樂壓軸）', auto: true, rounds: (best || []).map((r) => r.key) };
  };
  // 能不能自動排進題組（投影頁的「只顯示已核准關卡」由 js/app.js 換掉這個判斷）
  Q.roundAllowed = () => true;
  // 題組裡找得到的關卡（依順序）
  Q.groupRounds = (g) => ((g && g.rounds) || []).map(Q.findRound).filter((r) => r && (r.demo || Q.roundTheme(r)));
  // 計分規則文字：「答對 +1」「答對 +1，困難題 +2」「答錯扣 1」
  Q.scoringText = (sc) => {
    sc = sc || {}; let t;
    if (sc.level) {
      const l = [1, 2, 3].map((k) => +sc.level[k] || 1);
      t = l[0] === l[1] && l[1] === l[2] ? `答對 +${l[0]}` : l[0] === l[1] ? `答對 +${l[0]}，困難題 +${l[2]}` : `答對 簡單 +${l[0]}／中等 +${l[1]}／困難 +${l[2]}`;
    } else t = `答對 +${+sc.fixed || 1}`;
    return t + (+sc.penalty > 0 ? `，答錯扣 ${+sc.penalty}` : '');
  };
  /* ---------- 素材題組：同一組（set）的題目共用一段素材（第 1 題的 material），固定照 setIndex 順序連著出 ---------- */
  Q.setMaterial = (q) => {
    if (!q || !q.set) return null;
    if (Q.isSeriesSet(q)) return q.seriesMat || null;   // 系列關卡（rounds.json series）：第 1 題的 material（沒有就是 null）
    if (q.material) return q.material;
    for (const k in Q.bank) { if (k.startsWith('topic:')) continue; const f = Q.bank[k].find((x) => x.set === q.set && x.material); if (f) return f.material; }
    return null;
  };
  Q.isSeriesSet = (q) => !!(q && q.set && String(q.set).startsWith('series:'));
  Q.matKind = (m) => (!m ? '' : m.video ? 'video' : m.audio ? 'audio' : m.image ? 'image' : m.text ? 'text' : '');
  // 同組的題目收成一塊（放在第一次出現的位置），塊內照 setIndex 排
  Q.orderSets = (ids) => {
    const out = [], done = new Set();
    ids.forEach((id) => {
      if (done.has(id)) return;
      const q = Q.findQ(id);
      if (!q || !q.set) { out.push(id); done.add(id); return; }
      const same = ids.filter((x) => { const y = Q.findQ(x); return y && y.set === q.set; });
      same.map(Q.findQ).sort((a, b) => (+a.setIndex || 99) - (+b.setIndex || 99)).forEach((y) => { out.push(y.id); done.add(y.id); });
    });
    return out;
  };
  // ids：這一場抽好的題號（有 pick 的題組，由 app.js 傳入）；不傳就是全部題目
  Q.roundSet = (r, ids) => {
    const theme = Q.roundTheme(r); if (!theme) return null;
    const ok = new Set(Q.roundQs(r).map((q) => q.id));
    if (Q.isSeries(r)) {   // 系列關卡：照 ids 的順序、全部題目（團存檔跳過玩過的題目時只出傳入的那些），套用 override
      const sr = { key: r.key, over: r.override || {}, mat: Q.seriesMat(r) };
      const set = Q.setFromIds(theme, Q.roundQs(r).map((q) => q.id).filter((id) => !ids || ids.includes(id)), sr);
      set.round = { key: r.key, name: r.name, desc: r.desc || '', mode: r.mode || '', modeText: r.modeText || '', scoring: r.scoring || { fixed: 1 }, music: !!r.music, family: r.family || r.key, demo: !!r.demo, series: true, spec2: !!r.spec2 };
      return set;
    }
    const set = Q.setFromIds(theme, Q.orderSets(ids ? ids.filter((id) => ok.has(id)) : Q.roundQs(r).map((q) => q.id)));
    set.round = { key: r.key, name: r.name, desc: r.desc || '', mode: r.mode || '', modeText: r.modeText || '', scoring: r.scoring || { fixed: 1 }, music: !!r.music, family: r.family || r.key, demo: !!r.demo };
    return set;
  };
  Q.active = (key) => (Q.bank[key] || []).filter((q) => q.status !== 'off' && Q.types[q.type]);
  Q.findQ = (id) => { for (const k in Q.bank) { const f = Q.bank[k].find((q) => q.id === id); if (f) return f; } return null; };
  Q.LEVEL = { 1: '簡單', 2: '中等', 3: '困難' };
  Q.DOMAINS = ['生活', '科學自然', '人文歷史', '語文', '社會財經', '品牌', '影視動漫', '音樂', '運動'];
  // 玩法（題目的 play 欄位），完整說明見 docs/玩法對照.md
  Q.PLAYS = {"圖片": ["猜人物", "猜作品", "猜台詞", "猜招式", "猜品牌", "猜物品", "猜地點", "猜LOGO", "真假LOGO", "局部特寫", "童年照", "觀察題", "找不同"], "歌曲／聲音": ["猜歌名", "猜歌手", "歌詞填空", "空耳猜歌", "倒放猜歌", "猜主題曲", "聽音效"], "影片": ["看片猜作品", "猜劇情", "靜音猜台詞", "廣告猜品牌"], "文字": ["冷知識", "是非快問", "知識問答", "成語填空", "腦筋急轉彎", "猜燈謎", "數字估算", "排序"], "動畫": ["猜梗出處", "猜情境"]};
  Q.isSample = (id) => /^(sample|demo)-/.test(id);   // 版型展示頁（sample-）與示範關預覽（demo-）的題目不計使用紀錄

  /* ---------- 預設設定 ---------- */
  Q.DEFAULTS = {
    // 倒數、蓋章四個開關（老大 2026-12-31：全部先關掉、可再打開）。用新欄位名，以前存的 enabled 不算數
    countdown: { answerOn: false, preOn: false, ansRingOn: false, stamp: false, seconds: { 1: 15, 2: 20, 3: 25, order: 10 }, autoReveal: false, lockReveal: false, tick: true },
    reveal: { flow: 'stagger' },                // direct 題目和選項一起出現｜stagger 先出題目、下一步全部選項一起出現（2026-12-03 老大）｜eliminate 先刪去錯誤選項
    scoring: { mode: 'level', fixed: 1, level: { 1: 1, 2: 2, 3: 3 }, penalty: false, penaltyPoints: 1 },
    set: { count: 10, optionCount: 4, mix: { 1: 50, 2: 30, 3: 20 }, excludeUsed: true, sortByLevel: true },
    sound: { enabled: true, volume: 0.7 },
    dual: { enabled: false },
    display: { showKeys: false, scorebar: 'hide' },
    phoneBuzz: { on: true },                    // ⚙「手機搶答」（老大 2026-12-28）：關掉時搶答題改舉手、主持人按組別加分；選擇、是非、排順序照樣用手機
    approvedOnly: { on: true },                 // ⚙「只顯示已核准關卡」（老大 2026-12-31「開關預設打開」）：活動畫面只出現 bank/review.json 核准過的關卡，示範關不用核准
    chase: { on: false }                        // 第 6 關追分（F-20）：⚙ 開關，預設關（老大 2026-12-27）；關掉＝完全照一般關卡玩。欄位名從 enabled 改 on：舊電腦存過的 enabled:true 不再算數，一律從關開始
  };
  Q.THEME_SECTIONS = ['countdown', 'reveal', 'scoring', 'set'];   // 可依主題自訂的區塊

  /* ---------- 第 6 關追分（F-20，規則見 inbox/產出/2026-12-17_甩鍋總監_最後一名加分關/需求稿.md 第五版，2026-12-25）：純計算，不碰畫面 ----------
     目標分數 T：第一、二名差 ≤ 5 分＝第二名分數；差 > 5 分＝(第一名＋第二名)÷2。
     上場：落後第一名「超過」5 分、而且分數 < T 的組；沒有人上場回傳 null（Q.chasePlan(各組總分)）。
     每組各自算：得分＝(T − 自己開場分數) × 答對題數 ÷ 題數，關卡結束才一次加，小數無條件捨去（老大 2026-12-25）。
     Q.chaseGain(plan, 組別序號, 答對題數)：這組拿到的分數；Q.chaseSettle(plan, 各組答對題數)：每組要加的分數。plan.n＝這關題數（沒寫當 10）。 */
  Q.CHASE_GAP = 5;
  Q.chasePlan = (scores) => {
    if (!scores || scores.length < 2) return null;
    const S = scores.slice().sort((a, b) => b - a), target = S[0] - S[1] > Q.CHASE_GAP ? (S[0] + S[1]) / 2 : S[1], up = [], watch = [];
    scores.forEach((s, i) => (S[0] - s > Q.CHASE_GAP && s < target ? up : watch).push(i));
    if (!up.length) return null;
    return { v: 5, s0: scores.slice(), target, up, watch };
  };
  Q.chaseGain = (p, team, c) => {
    if (!p || !p.up.includes(team)) return 0;
    const n = p.n || 10, need2 = Math.round((p.target - p.s0[team]) * 2);   // T 最多到 .5：乘 2 用整數算，避免小數誤差
    c = Math.max(0, Math.min(n, +c || 0));
    return Math.floor((need2 * c) / (2 * n));   // floor(need × c ÷ n)
  };
  Q.chaseSettle = (p, counts) => (p ? p.s0.map((_, i) => Q.chaseGain(p, i, counts[i] || 0)) : []);

  const clone = (o) => JSON.parse(JSON.stringify(o));
  const merge = (base, over) => {
    const out = clone(base);
    for (const k in over || {}) {
      if (over[k] && typeof over[k] === 'object' && !Array.isArray(over[k]) && out[k] && typeof out[k] === 'object') out[k] = merge(out[k], over[k]);
      else out[k] = over[k];
    }
    return out;
  };
  Q.clone = clone; Q.merge = merge;

  /* ---------- 本機儲存（失敗時照常運作） ---------- */
  const P = 'chillquiz.';
  Q.load = (k, fb) => { try { const v = localStorage.getItem(P + k); return v ? JSON.parse(v) : fb; } catch (e) { return fb; } };
  Q.save = (k, v) => { try { localStorage.setItem(P + k, JSON.stringify(v)); } catch (e) { /* 無法儲存時忽略 */ } };
  Q.remove = (k) => { try { localStorage.removeItem(P + k); } catch (e) {} };

  // settings = { global: {...}, themes: { cold: { countdown: {...} } } }
  Q.getSettings = () => {
    const s = Q.load('settings', {}) || {};
    const global = merge(Q.DEFAULTS, s.global || {});
    global.set.optionCount = Math.min(4, +global.set.optionCount || 4);   // 最多 4 個（老大 2026-12-26）；以前存過 5、6 的讀成 4
    return { global, themes: s.themes || {} };
  };
  Q.setSettings = (s) => Q.save('settings', s);
  Q.effective = (themeKey) => {
    const s = Q.getSettings();
    let e = s.global;
    const o = s.themes[themeKey] || {};
    Q.THEME_SECTIONS.forEach((sec) => { if (o[sec]) e = merge(e, { [sec]: o[sec] }); });
    if (e.set && e.set.optionCount > 4) e = merge(e, { set: { optionCount: 4 } });
    // 倒數、蓋章開關在「全域」關掉時，主題自訂值不能把它蓋回打開（老大 2026-12-31「倒數全部拿掉，先關閉」）
    ['answerOn', 'preOn', 'ansRingOn', 'stamp'].forEach((k) => { if (s.global.countdown[k] === false) e = merge(e, { countdown: { [k]: false } }); });
    return e;
  };

  /* ---------- 使用紀錄 ---------- */
  Q.getUsed = () => Q.load('used', {}) || {};      // { id: '2026-11-28' }
  Q.markUsed = (id) => { if (Q.isSample(id)) return; const u = Q.getUsed(); u[id] = new Date().toISOString().slice(0, 10); Q.save('used', u); };

  /* ---------- 隨機題組（可重現：同一題組編號 + 同樣的題庫與排除條件 = 同一組題目） ---------- */
  Q.rng = (seed) => {
    let a = seed >>> 0;
    return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  };
  const shuffle = (arr, r) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  Q.shuffle = shuffle;

  Q.makeSet = (themeKey, seed) => {
    const cfg = Q.effective(themeKey).set;
    seed = seed || Math.floor(1000 + Math.random() * 9000);
    const r = Q.rng(seed);
    const used = cfg.excludeUsed ? Q.getUsed() : {};
    const all = Q.active(themeKey).filter((q) => !q.set);   // 素材題組要整組出，只放在活動題組（rounds.json），不參加隨機抽題
    const groupOf = (q) => q.group || q.id;
    // 一般關卡：同一張素材卡／同一首歌只出一題；專題：來源較少，每個來源平均分配最多幾題
    const ng = new Set(all.map(groupOf)).size;
    const per = String(themeKey).startsWith('topic:') ? Math.max(1, Math.ceil(cfg.count / Math.max(1, ng))) : 1;
    const n = Math.min(cfg.count, ng * per, all.length);
    // 依難度比例分配題數（最大餘數法）
    const mix = cfg.mix || {}; const total = (mix[1] || 0) + (mix[2] || 0) + (mix[3] || 0) || 1;
    const raw = [1, 2, 3].map((l) => (n * (mix[l] || 0)) / total);
    const want = raw.map(Math.floor);
    let rest = n - want.reduce((a, b) => a + b, 0);
    raw.map((v, i) => [v - Math.floor(v), i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (rest > 0) { want[i]++; rest--; } });
    // 每個難度：先挑沒用過的，再挑最久沒用的；同一張素材卡（group）在題組裡只出現一次
    const pick = []; const left = []; const groups = new Map();
    // 同一段音樂／同一張圖只出一次（避免猜歌名、猜歌手同一段互相洩題）
    const media = new Set(), mk = (q) => { const b = Q.blk(q.question), a = Q.blk(q.answer); return b.audio || b.image || b.video || a.audio || q.image || q.id; };
    const take = (list, k) => { let c = 0; list.forEach((q) => { const g = groupOf(q); if (c < k && (groups.get(g) || 0) < per && !media.has(mk(q))) { pick.push(q); groups.set(g, (groups.get(g) || 0) + 1); media.add(mk(q)); c++; } else left.push(q); }); };
    [1, 2, 3].forEach((l, i) => {
      const pool = shuffle(all.filter((q) => q.level === l), r);
      const fresh = pool.filter((q) => !used[q.id]);
      const old = pool.filter((q) => used[q.id]).sort((a, b) => (used[a.id] < used[b.id] ? -1 : 1));
      take(fresh.concat(old), want[i]);
    });
    // 某難度不夠時，用其他題目補齊
    if (pick.length < n) {
      const rest2 = left.splice(0);
      take(rest2.filter((q) => !used[q.id]).concat(rest2.filter((q) => used[q.id])), n - pick.length);
    }
    let list = cfg.sortByLevel ? shuffle(pick, r).sort((a, b) => a.level - b.level) : shuffle(pick, r);
    const opts = {};
    list.forEach((q) => { const t = Q.types[q.type]; if (t && t.build) opts[q.id] = t.build(q, cfg.optionCount, r); });
    return { theme: themeKey, seed, ids: list.map((q) => q.id), opts };
  };

  // 用指定的題目建立題組（版型展示頁使用）
  // series：系列關卡資訊 {key, over, mat}（存在題組裡，出題時 Q.setQ 依它套用 override）
  Q.setFromIds = (themeKey, ids, series) => {
    const cfg = Q.effective(themeKey).set, r = Q.rng(Q.hash(ids.join()));
    const opts = {}, set = { theme: themeKey, seed: 0, ids: ids.slice(), opts };
    if (series) set.series = series;
    ids.forEach((id) => { const q = Q.setQ(set, id), t = q && Q.types[q.type]; if (t && t.build) opts[id] = t.build(q, cfg.optionCount, r); });
    return set;
  };

  // 換掉題組中的某一題（同難度優先）
  Q.swapInSet = (set, idx) => {
    const cur = Q.findQ(set.ids[idx]);
    const used = Q.effective(set.theme).set.excludeUsed ? Q.getUsed() : {};
    const usedGroups = new Set(set.ids.filter((x) => x !== cur.id).map((x) => { const qq = Q.findQ(x); return (qq && qq.group) || x; }));
    const pool = Q.active(set.theme).filter((q) => !q.set && !set.ids.includes(q.id) && !usedGroups.has(q.group || q.id));
    const sameFresh = pool.filter((q) => q.level === cur.level && !used[q.id]);
    const cand = sameFresh.length ? sameFresh : pool.filter((q) => q.level === cur.level).length ? pool.filter((q) => q.level === cur.level) : pool;
    if (!cand.length) return false;
    const nq = cand[Math.floor(Math.random() * cand.length)];
    set.ids[idx] = nq.id;
    delete set.opts[cur.id];
    if (Q.types[nq.type].build) set.opts[nq.id] = Q.types[nq.type].build(nq, Q.effective(set.theme).set.optionCount, Math.random);
    return true;
  };

  /* ---------- 視窗同步（投影畫面 ⇄ 主持人畫面） ----------
     同一台電腦：BroadcastChannel（或 localStorage 事件）
     手機：由電腦上的「手機主持人連線程式」（server/chill_server.py）轉傳 WebSocket
     onStatus(狀態) 會收到 'local'（只有本機）、'online'（已連上轉傳）、'offline'（轉傳中斷，重新連線中） */
  Q.relay = null;   // 連線程式提供的資訊（埠號、手機網址、密碼）
  Q.relayKnown = !/^http:$/.test(location.protocol);   // 已經知道「是不是連線程式提供的網頁」（https、本機檔案一定不是；http 要等 api/info 回應）
  Q.channel = (onMsg, onStatus) => {
    const seen = new Set(), order = [];
    const deliver = (m) => {
      if (!m) return;
      if (m._id) { if (seen.has(m._id)) return; seen.add(m._id); order.push(m._id); if (order.length > 300) seen.delete(order.shift()); }
      onMsg(m);
    };
    let bc = null;
    try { bc = new BroadcastChannel('chillquiz'); bc.onmessage = (e) => deliver(e.data); } catch (e) { bc = null; }
    if (!bc) window.addEventListener('storage', (e) => { if (e.key === P + 'bus' && e.newValue) { try { deliver(JSON.parse(e.newValue).m); } catch (err) {} } });
    let ws = null;
    const status = (s) => { if (onStatus) onStatus(s); };
    status('local');
    const key = new URLSearchParams(location.search).get('k') || '';
    const connect = () => {
      if (!/^http:$/.test(location.protocol)) return;          // GitHub Pages（https）不使用轉傳
      fetch('api/info', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((info) => {
        Q.relayKnown = true;
        if (!info || !info.ok) return;
        Q.relay = info;
        const role = /presenter\.html$/.test(location.pathname) ? 'presenter' : 'main';
        ws = new WebSocket(`ws://${location.host}/ws?k=${encodeURIComponent(key)}&role=${role}`);
        ws.onopen = () => status('online');
        ws.onmessage = (e) => { try { deliver(JSON.parse(e.data)); } catch (err) {} };
        ws.onclose = () => { ws = null; status('offline'); setTimeout(connect, 2000); };
      }).catch(() => { Q.relayKnown = true; if (Q.relay) { status('offline'); setTimeout(connect, 3000); } });
    };
    connect();
    return {
      post(m) {
        m = Object.assign({ _id: Math.random().toString(36).slice(2) + Date.now().toString(36) }, m);
        if (bc) { try { bc.postMessage(m); } catch (e) {} }
        else { try { localStorage.setItem(P + 'bus', JSON.stringify({ m, t: Date.now() + Math.random() })); } catch (e) {} }
        if (ws && ws.readyState === 1) { try { ws.send(JSON.stringify(m)); } catch (e) {} }
      }
    };
  };

  /* ---------- 版本與更新狀態（投影開始畫面／選題組畫面右上角、手機 ⚙ 設定選單共用，2026-12-03 老大）----------
     Q.friendlyVersion(版本號, 建置時間)：'2026.12.03-115299' + '2026-12-03 23:51' → '12/03 23:51'；沒有建置時間 → '12/03 版（115299）'。
       server/chill_server.py 的 friendly_version() 寫法相同，兩邊要同步。
     Q.checkUpdate() → Promise<{ kind, text, click } | null>（null＝還不知道，稍後再問）
       kind：ok 綠（已是最新）｜busy 黃（下載中）｜ready 黃（已下載好）｜new 黃（網站上有新版本）｜off 灰（離線、無法確認、比網站新）
       連線程式提供網頁時問 GET /api/update；否則（GitHub Pages、本機 http.server）抓網站上的 js/version.js 比對版本號。 */
  Q.SITE_URL = 'https://ysf89884031.github.io/chill-quiz/';
  Q.friendlyVersion = (v, built) => {
    const m = /^(\d{4})[.-](\d\d)[.-](\d\d)(?:-(\w+))?/.exec(v || '');
    const b = /^\d{4}-(\d\d)-(\d\d)[ T](\d\d:\d\d)/.exec(built || '');
    if (b) return `${b[1]}/${b[2]} ${b[3]}`;
    if (m) return `${m[2]}/${m[3]} 版${m[4] ? `（${m[4]}）` : ''}`;
    return v || '?';
  };
  const curVer = () => Q.friendlyVersion(Q.BUILD.version, Q.BUILD.built);
  const offText = () => ({ kind: 'off', text: `目前版本 ${curVer()}（離線，無法確認）` });
  let webMemo = null;   // 網站版本只每 60 秒問一次
  const checkWeb = (viaRelay) => {
    if (webMemo && Date.now() - webMemo.t < 60000) return Promise.resolve(webMemo.r);
    return fetch(Q.SITE_URL + 'js/version.js?t=' + Date.now(), { cache: 'no-store', mode: 'cors', credentials: 'omit' })
      .then((r) => (r.ok ? r.text() : Promise.reject(r.status))).then((t) => {
        const v = (/"version":\s*"([^"]+)"/.exec(t) || [])[1], built = (/"built":\s*"([^"]+)"/.exec(t) || [])[1] || '';
        if (!v) return offText();
        if (v === Q.BUILD.version) return { kind: 'ok', text: `✓ 已是最新版本（${curVer()}）` };
        if (built && Q.BUILD.built && Q.BUILD.built > built) return { kind: 'off', text: `目前版本 ${curVer()}（比網站上的 ${Q.friendlyVersion(v, built)} 新）` };
        const nv = Q.friendlyVersion(v, built);
        return viaRelay ? { kind: 'new', text: `網站上有新版本 ${nv}，重開連線程式就會下載` }
          : { kind: 'new', text: `有新版本 ${nv}，重新整理一次就會更新`, click: 'reload' };
      }, offText).then((r) => { webMemo = { t: Date.now(), r }; return r; });
  };
  // 一般網頁模式：發現網站有新版本時，自動叫 service worker 去背景下載（只叫一次），不用先重新整理
  let autoUpdated = false;
  const autoUpdate = (r) => {
    if (r && r.kind === 'new' && !autoUpdated && navigator.serviceWorker) {
      autoUpdated = true;
      navigator.serviceWorker.getRegistration().then((reg) => reg && reg.update()).catch(() => {});
    }
    return r;
  };
  Q.checkUpdate = () => {
    if (!Q.relayKnown) return Promise.resolve(null);
    if (!Q.relay) return checkWeb(false).then(autoUpdate);
    return fetch('api/update', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null), () => null).then((u) => {
      if (!u || !u.state || u.state === 'off') return checkWeb(true);   // 舊版連線程式、從儲存庫執行：改問網站
      switch (u.state) {
        case 'uptodate': return { kind: 'ok', text: `✓ 已是最新版本（${curVer()}）` };
        case 'downloading': return { kind: 'busy', text: `⬇ 新版本下載中 ${u.done}／${u.total}`, done: +u.done || 0, total: +u.total || 0 };
        case 'ready': return { kind: 'ready', text: '✓ 新版本已下載好，重開連線程式就會換上' };
        case 'offline': case 'error': return offText();
        default: return { kind: 'off', text: `目前版本 ${curVer()}（正在檢查有沒有新版本…）` };
      }
    });
  };

  /* ---------- 公布答案區的說明自動縮字（所有題型共用） ----------
     Q.fitNote(說明, fits, {min})：fits() 為真就停；否則說明字級每次縮 1px，最小到 min（預設 22px）；
     縮到最小仍放不下就限制行數，多的用「…」省略（.note-clamp）。opt.keep：不先還原字級（接著前面的縮字繼續）；opt.noClamp：只縮字不限行數。
     Q.bodyRoom／Q.bodyNeed：題目區（.q-body）可用高度／內容需要的高度。
     Q.watchFit(el, fn)：題目區高度改變（例如按 C 叫出計分板）或字型載入完成時重算；el 離開畫面後自動停止。 */
  /* 選項文字保持一行、放不下就縮字（老大 2026-12-26：「选项字如果太多的话，不要换行，就缩小字体大小」）。
     同一組選項用同一個字級（不讓字的大小透露哪個不一樣）；縮到 min 還放不下的那一個才准換行 */
  Q.fitLines = function (list, min) {
    const els = [...list]; if (!els.length) return;
    els.forEach((e) => { e.style.fontSize = ''; e.style.whiteSpace = 'nowrap'; });
    const seen = els.filter((e) => e.clientWidth > 0); if (!seen.length) return;
    const over = () => seen.some((e) => e.scrollWidth > e.clientWidth + 1);
    if (!over()) return;
    const base = parseFloat(getComputedStyle(seen[0]).fontSize);
    let fs = Math.max(min, Math.floor(base * Math.min(...seen.map((e) => e.clientWidth / e.scrollWidth))));
    const set = () => els.forEach((e) => { e.style.fontSize = fs + 'px'; });
    set();
    while (fs > min && over()) { fs--; set(); }
    seen.forEach((e) => { if (e.scrollWidth > e.clientWidth + 1) e.style.whiteSpace = ''; });
  };
  Q.OPT_MIN = 28;   // 投影（1920×1080）選項字最小字級
  Q.fitNote = function (note, fits, opt) {
    if (!note) return;
    const min = (opt && opt.min) || 22;
    if (!(opt && opt.keep)) { note.style.fontSize = ''; note.style.webkitLineClamp = ''; note.classList.remove('note-clamp'); }
    if (!note.isConnected || note.offsetParent === null || fits()) return;
    let fs = parseFloat(getComputedStyle(note).fontSize), k = 0;
    while (!fits() && fs > min && k++ < 80) { fs = Math.max(min, fs - 1); note.style.fontSize = fs + 'px'; }
    if (fits() || (opt && opt.noClamp)) return;
    const lh = parseFloat(getComputedStyle(note).lineHeight) || fs * 1.4;
    let lines = Math.max(1, Math.round(note.offsetHeight / lh));
    note.classList.add('note-clamp');
    k = 0;
    do { note.style.webkitLineClamp = String(lines); } while (!fits() && --lines >= 1 && k++ < 40);
    if (lines < 1) note.style.webkitLineClamp = '1';
  };
  Q.bodyRoom = (el) => { const cs = getComputedStyle(el); return el.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom); };
  Q.bodyNeed = (el) => {
    const kids = [...el.children].filter((c) => c.offsetParent !== null && getComputedStyle(c).position !== 'absolute');
    return kids.reduce((h, c) => h + c.offsetHeight, 0) + Math.max(0, kids.length - 1) * (parseFloat(getComputedStyle(el).rowGap) || 0);
  };
  // 題目區放不下時：區塊間距縮到 32px → 說明縮字／限制行數
  // enough()：另外的停止條件（例如說明所在的框已經是最小高度，再縮也不會讓版面變小）
  Q.fitBodyNote = function (el, note, enough) {
    if (!el || !el.isConnected || !el.clientHeight) return;
    el.style.gap = '';
    if (!note) return;
    note.style.fontSize = ''; note.style.webkitLineClamp = ''; note.classList.remove('note-clamp');
    const room = Q.bodyRoom(el), fits = () => Q.bodyNeed(el) <= room || !!(enough && enough());
    if (!fits() && parseFloat(getComputedStyle(el).rowGap) > 32) el.style.gap = '32px';
    Q.fitNote(note, fits, { keep: true });
  };
  Q.watchFit = function (el, fn) {
    if (el._fitRO) { el._fitRO.disconnect(); el._fitRO = null; }
    let h = -1, raf = 0;
    const run = () => { if (el.clientHeight && el.clientHeight !== h) { h = el.clientHeight; fn(); } };
    run();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (el.isConnected) { h = -1; run(); } });
    if (window.ResizeObserver) {
      const ro = new ResizeObserver(() => {
        if (!el.isConnected) { ro.disconnect(); return; }
        cancelAnimationFrame(raf); raf = requestAnimationFrame(run);
      });
      ro.observe(el); el._fitRO = ro;
    }
  };

  Q.esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  Q.pad = (n) => String(n).padStart(2, '0');
})();
