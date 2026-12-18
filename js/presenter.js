/* CHILL 益智問答：主持人畫面（雙螢幕的筆電，或連線程式的手機）
   「卡片＝按鈕」：每個畫面只放主持人當下要按的卡片，不顯示題目（主持人看投影）。
   上方列：目前位置｜📊 計分板（＝C）｜↶ 復原（黃色，沒有可復原時變淡）。
   題目頁：最上方答案卡（固定高度；跟投影 → 鍵一樣：有中間步驟（拉遠等）時按＝做下一步，步驟用完按＝公布答案；
   公布後同一張卡變成「下一題 →」；字依卡片大小自動放大縮小），
   卡片左上角「↩」＝上一題（同投影 ← 鍵）、右上角「⏭」＝跳過剩下的步驟直接公布（只在還有中間步驟時出現）；兩個都是獨立按鈕，不會觸發答案卡
   → 組別卡（每列 2 張；點整張卡＝加分，「−」小按鈕＝扣分）→ 中間留白（提示訊息顯示在這裡）
   → 最下排固定 4 等份：💡 提示｜🎵 音樂操作（2 格：題目播放／停止、系列背景音樂、素材）｜⚙ 設定（選單從底部往上展開）；用不到的格子淡化、位置不跳動。
   其他畫面：主要大按鈕在最上面（左上角同樣有「↩」）。手機 390×844 題目頁不用捲動；寬螢幕（筆電）左右兩欄。 */
(function () {
  const Q = window.QUIZ;
  const $ = (s) => document.querySelector(s);
  const esc = Q.esc, pad = Q.pad;
  let S = null, got = false;
  const SCREEN = { title: '標題畫面', pick: '選擇題組', gap: '過場卡', teams: '分組', loading: '素材預載', menu: '關卡選單', intro: '關卡片頭', material: '素材', setend: '素材小結', chaseend: '追分結算', q: '答題中', result: '本關結算', rest: '休息卡', ranking: '最終排名', gallery: '版型展示' };

  let net = 'local';
  const netText = { online: '●', offline: '● 重新連線中…', local: '' };
  const showNet = () => { const el = $('#net'); el.textContent = netText[net] || ''; el.className = 'net ' + net; el.title = net === 'online' ? '已連線' : ''; };
  const bus = Q.channel((m) => { if (m && m.from === 'main') { got = true; S = m; render(); } else if (m && m.from === 'main-flash') toast(m.msg); }, (st) => { net = st; showNet(); if (st === 'online') send('hello'); });
  const send = (cmd, arg) => bus.post({ from: 'presenter', cmd, arg });
  send('hello');
  setInterval(() => send('ping'), 3000);   // 投影左下角的「雙螢幕」標籤：主持人視窗還開著
  setTimeout(() => { if (!got) $('#view').innerHTML = `<p class="empty">${net === 'local' ? '找不到投影畫面。請在投影畫面按 P 開啟主持人視窗，或確認兩個視窗是從同一個網址開啟。' : '已連上電腦，等待投影畫面…請確認電腦上的投影畫面是開著的。'}</p>`; }, 3000);

  // 投影畫面的提示訊息（例如「示範題不計分」）
  let toastTimer = 0;
  function toast(msg) {
    let el = $('#toast');
    if (!el) { el = document.createElement('div'); el.id = 'toast'; el.className = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
    el.textContent = msg; el.hidden = false; placeToast(); clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, 2600);
  }
  // 題目頁：放在組別卡與圖示列之間的提示訊息區（.lane）正中間，不蓋住答案卡；其他畫面照 CSS 放在下方
  function placeToast() {
    const el = $('#toast'); if (!el || el.hidden) return;
    const lane = $('#lane'), r = lane.getClientRects().length ? lane.getBoundingClientRect() : null;
    if (r && r.top < innerHeight && r.bottom > 0) { el.style.top = Math.round(r.top + r.height / 2) + 'px'; el.style.bottom = 'auto'; el.style.transform = 'translate(-50%, -50%)'; }
    else { el.style.top = el.style.bottom = el.style.transform = ''; }
  }

  // 主要卡片的大字：依卡片大小放到最大，放不下就縮小（不溢出、英文單字不從中間斷開）
  function fitText() {
    document.querySelectorAll('#foot .card').forEach((c) => {
      const t = c.querySelector('.a-text, .a-next, :scope > b'); if (!t) return;
      const key = c.clientWidth + 'x' + c.clientHeight; if (c._fit === key) return;   // 卡片內容與大小沒變就不重算
      const ans = c.classList.contains('ans');
      t.style.fontSize = '';
      const base = parseFloat(getComputedStyle(t).fontSize);
      const h = c.clientHeight, tall = h >= (ans ? 170 : 130);
      c.classList.toggle('tall', tall);
      const was = c.querySelector('.a-was');   // 公布後的答案（長答案先縮這行，「下一題 →」永遠完整）
      if (was) was.style.fontSize = '';
      const fitWas = () => { if (!was) return; let f = parseFloat(getComputedStyle(was).fontSize); while (f > 12 && (c.scrollHeight > c.clientHeight + 1 || was.scrollWidth > was.clientWidth + 1)) { f -= 1; was.style.fontSize = f + 'px'; } };
      const acc = c.querySelector('.acc.pairs'); if (acc) acc.style.fontSize = '';
      // 錯棚現場的錯詞清單：卡片放不下時先縮清單（最小 11px）
      const fitAcc = () => { if (acc) for (let f = parseFloat(getComputedStyle(acc).fontSize); c.scrollHeight > c.clientHeight + 1 && f > 11; f--) acc.style.fontSize = (f - 1) + 'px'; };
      if (!tall) { fitAcc(); fitWas(); c._fit = key; return; }   // 卡片沒長高（組別多、畫面矮）：維持原本大小
      const max = Math.max(base, Math.min(ans ? 76 : 44, Math.round(h * (ans ? 0.2 : 0.16))));
      const words = (t.textContent.match(/[A-Za-z0-9'’\-]+/g) || []);
      for (let f = max; f >= 16; f -= 2) {
        t.style.fontSize = f + 'px';
        const lines = Math.round(t.offsetHeight / (f * 1.18));
        const wide = t.scrollWidth > t.clientWidth + 1;   // 很長的英文單字超出卡片寬
        if (!wide && c.scrollHeight <= c.clientHeight + 1 && (lines <= 2 || f <= base || !words.length && lines <= 3)) break;
        if (was && f <= base) { fitWas(); if (c.scrollHeight <= c.clientHeight + 1 && !wide) break; }
        if (acc && f <= 22) { fitAcc(); if (c.scrollHeight <= c.clientHeight + 1) break; }
      }
      fitWas();
      c._fit = c.clientWidth + 'x' + c.clientHeight;
    });
  }
  addEventListener('resize', () => { fitText(); placeToast(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { document.querySelectorAll('#foot .card').forEach((c) => { c._fit = ''; }); fitText(); });

  // 只有內容真的變了才重畫（避免手指按下去的瞬間卡片被換掉，按了沒反應）
  const setHTML = (el, html) => { if (el._html !== html) { el._html = html; el.innerHTML = html; return true; } return false; };

  let lastView = '', revealAt = 0, wasRevealed = false;
  function render() {
    const q = S.q;
    $('#where').textContent = q ? `Q${pad(q.no)}/${pad(q.total)}${q.set ? `｜${q.set.label} ${q.set.no}／${q.set.n}` : ''}｜${S.theme}` : S.end ? `${SCREEN[S.screen]}｜第 ${S.end.no}／${S.end.total} 關` : `${SCREEN[S.screen] || S.screen}${S.theme && !['menu', 'pick', 'ranking', 'title'].includes(S.screen) ? '｜' + S.theme : ''}`;
    $('#black-ind').hidden = !S.blackout;
    const tg = (id, on, txt) => { const b = $(id); b.classList.toggle('on', on); b.innerHTML = txt; };
    tg('#btn-black', S.blackout, `黑畫面：${S.blackout ? '開' : '關'}<span class="k"> (B)</span>`);
    const sb = $('#btn-sb'); sb.classList.toggle('on', !!S.scorebar); sb.setAttribute('aria-pressed', !!S.scorebar); sb.title = `主畫面計分板：${S.scorebar ? '顯示中，點一下收起' : '隱藏中，點一下叫出'}（C）`;
    const snd = S.sound !== false;
    tg('#btn-snd', !snd, `${snd ? '🔊 音效：開' : '🔇 音效：關'}<span class="k"> (M)</span>`);
    renderUndo();
    tg('#btn-scores', !!S.scoresFull, `投影完整排名：${S.scoresFull ? '顯示' : '關閉'}<span class="k"> (S)</span>`);
    const tm = S.timer || {};
    const tOn = !!(q && tm.on && !q.revealed);
    $('#btn-trs').hidden = !tOn; $('#btn-tps').hidden = !tOn;
    $('#btn-tps').textContent = tm.running ? `⏸ 暫停倒數` : tm.done ? '▶ 再倒數一次' : '▶ 開始／繼續倒數';
    // ⏹ 結束倒數（同 Shift+T）：倒數進行中（含暫停）才能按；已結束就淡化
    $('#btn-chase').hidden = !(S.screen === 'intro' && S.chase && S.chase.kind === 'on' && !S.chase.settled);   // 第 6 關追分：⚙ 裡的「不追分，照一般玩」
    const te = $('#btn-tend'); te.hidden = !tOn; te.disabled = !tm.running && (tm.done || !tm.left);
    // 剛公布的 0.8 秒內，答案卡（同一個位置變成「下一題」）不接受點擊，避免連點直接跳題
    const rv = !!(q && q.revealed);
    if (rv && !wasRevealed) revealAt = Date.now();
    wasRevealed = rv;
    document.body.dataset.screen = S.screen;
    document.body.classList.toggle('ans-top', !!q);   // 題目頁：答案卡排最上面
    renderView(); renderFoot(); renderDock(); renderTeams(); renderDisp();
    fitText(); placeToast();
    const view = S.screen + (q ? q.no : '');
    if (view !== lastView) { lastView = view; $('#view').scrollTop = 0; window.scrollTo(0, 0); }
  }

  // note 裡「也接受：…」拆出來
  function accept(note) { const m = /\s*也接受[:：]\s*(.+?)\s*$/.exec(note || ''); return m ? m[1].replace(/[。．.]$/, '') : ''; }
  const sizeCls = (t) => { const n = [...String(t || '')].length; return n > 26 ? ' l3' : n > 12 ? ' l2' : ''; };
  // 卡片：icon、主文字、副文字
  const card = (attrs, cls, main, sub) => `<button type="button" class="card ${cls}" ${attrs}><b>${main}</b>${sub ? `<small>${sub}</small>` : ''}</button>`;

  /* ---------- 最下排（4 等份）：💡 提示｜🎵 音樂操作（2 格）｜⚙ 設定 ---------- */
  const ib = (attrs, cls, icon, label) => `<button type="button" class="ib ${cls}" ${attrs}><i aria-hidden="true">${icon}</i><span>${label}</span></button>`;
  const ghost = (label) => `<span class="ib ghost" aria-hidden="true"><i>${label}</i></span>`;
  // 系列專題的背景音樂（跟題目的 🎵 播放分開）：圖示＝開／關，旁邊小切換鈕＝大／小（半格時只放一顆「大／小」切換）
  function bgmGroup(half) {
    const b = S.bgm; if (!b) return '';
    const st = !b.on ? '背景 關' : b.black || b.ducked ? '背景 暫停' : '背景 開';
    const why = !b.on ? '背景音樂已暫停，點一下繼續' : b.black ? '黑畫面中（暫停）' : b.ducked ? '題目聲音播放中（暫停）' : `背景音樂播放中（${b.loud ? '大聲' : '小聲'}），點一下暫停`;
    const vol = half
      ? `<button type="button" class="on" data-cmd="bgmLevel" title="背景音樂音量：${b.loud ? '大聲' : '小聲'}（點一下切換）" aria-label="背景音樂音量：${b.loud ? '大聲' : '小聲'}，點一下切換">${b.loud ? '大' : '小'}</button>`
      : `<button type="button" class="${b.loud ? 'on' : ''}" data-cmd="bgmBig" aria-pressed="${b.loud}">大</button><button type="button" class="${b.loud ? '' : 'on'}" data-cmd="bgmSmall" aria-pressed="${!b.loud}">小</button>`;
    return `<div class="mg ib-bgm${b.on ? ' on' : ''}">${ib(`data-cmd="bgmToggle" aria-pressed="${b.on}" title="${why}" aria-label="${why}"`, 'bgm', '🎵', half ? (b.on ? '背景' : '背景 關') : st)}<div class="ib-vol${half ? ' one' : ''}" role="group" aria-label="背景音樂音量">${vol}</div></div>`;
  }
  // 上方列的「↶ 復原」：有可復原的加分時顯示「+1」等（顏色＝那一組）
  function renderUndo() {
    const b = $('#btn-undo'), l = S.last && S.teams[S.last.team], can = !!(S.canUndo && l);
    const d = l ? (S.last.chase ? '追分' : S.last.cq ? `${S.last.delta > 0 ? '+' : '−'}1題` : `${S.last.delta > 0 ? '+' : ''}${S.last.delta}`) : '';
    const tip = can ? (S.last.chase ? '復原：整關追分加分（回到結算前）' : `復原：${l.name} ${d}`) : '沒有可以復原的加分';
    b.disabled = !S.canUndo; b.title = tip; b.setAttribute('aria-label', tip);
    if (can) b.style.setProperty('--c', l.color); else b.style.removeProperty('--c');
    setHTML($('#undo-t'), can ? `<em>${d}</em>` : '復原');
  }

  /* 音樂操作的 2 格：題目播放／停止、系列背景音樂、素材（重播／放大／關閉）；兩組都有時左右各半 */
  function musicGroups() {
    const g = [], q = S.q;
    if (q && q.media) {
      const first = q.step === 0 && q.ready >= 1 && !q.revealed;
      g.push((half) => `<div class="mg media">${ib('data-cmd="mediaPlay" data-hold="stopMedia" title="長按停止"', 'media play', q.media === 'video' ? '🎬' : '🎵', q.rvName != null ? `<b class="rvn">重播畫面：${esc(q.rvName)}</b>` : q.chorus ? (half ? '副歌' : '副歌重播') : (first ? (half ? '播放' : '題目播放') : (half ? '重播' : '題目重播')) + (q.muted ? '（靜音）' : ''))}${ib('data-cmd="stopMedia" title="停止" aria-label="停止"', 'media stop', '■', '停止')}</div>`);
    }
    const st = q && q.set;
    if (st && !st.bgm) {
      const av = st.kind === 'video' || st.kind === 'audio';
      g.push(() => `<div class="mg">${st.open ? ib('data-cmd="matClose"', 'mat on', '✕', '關閉素材') : ib('data-cmd="matReplay"', 'mat', av ? '🎞' : '🔍', av ? '重播素材' : '放大素材')}</div>`);
    }
    if (S.bgm && (q || S.screen === 'setend' || S.screen === 'material')) g.push((half) => bgmGroup(half));
    return g.slice(0, 2);
  }
  function renderDock() {
    const q = S.q;
    let tip = ghost('💡');
    if (q && !q.revealed && q.tipTotal) {
      const tl = q.tipLeft || 0;
      tip = ib(`data-cmd="tip"${tl ? '' : ' disabled'}`, 'tip', '💡', tl ? `提示 ${tl}` : '提示用完');
    }
    setHTML($('#dk-tip'), tip);
    const g = musicGroups(), half = g.length > 1;
    setHTML($('#dk-mus'), g.length ? g.map((f) => f(half)).join('') : ghost('🎵'));
    $('#dk-mus').classList.toggle('split', half);
  }
  // 答案卡（或主要大卡）的左上角「↩」、右上角「⏭」：獨立按鈕（不在卡片裡），按了不會觸發卡片本身
  const prevOK = () => !['title', 'menu', 'pick', 'loading'].includes(S.screen);
  const corner = (side, attrs, icon, label) => `<button type="button" class="corner ${side}" ${attrs} title="${esc(label)}" aria-label="${esc(label)}">${icon}</button>`;
  // 公布前還有中間步驟（選項逐一出現、圖片拉遠、提示字…）：回傳下一步的說明文字（沒有＝null）
  function stepLeft() {
    const q = S.q;
    if (!q || q.revealed || q.step + 1 >= q.reveal) return null;
    const m = /下一步(.+?)(?:（|$)/.exec(q.status || '');
    return m ? m[1] : '下一步';
  }
  function corners() {
    let h = prevOK() ? corner('lt', 'data-cmd="prev" data-stop', '↩', '上一題（同投影 ← 鍵）') : '';
    if (stepLeft() != null && !(S.q && S.q.media)) h += corner('rt', 'data-cmd="reveal" data-stop', '⏭', '跳過剩下的步驟，直接公布答案');   // 影音題不放 ⏭（老大 2026-12-01：避免不小心跳過播放）
    return h;
  }
  const boxed = (inner) => (inner ? `<div class="ans-box">${inner}${corners()}</div>` : '');
  function footQ() {
    const q = S.q, acc = accept(q.note);
    let ans = q.answer, full = '';
    const fm = /^(.*?)（完整：(.+)）$/.exec(ans); if (fm) { ans = fm[1]; full = fm[2]; }
    const st = q.set;
    const nextTxt = st && st.last ? (st.bgm ? '系列小結 →' : '素材小結 →') : q.no >= q.total ? (q.chase ? '追分結算 →' : '本關結算 →') : '下一題 →';
    if (!q.revealed) {
      const nx = stepLeft();   // 有中間步驟：點答案卡＝做下一步（跟投影 → 鍵一樣）；步驟用完才公布
      return `<button type="button" class="card ans" data-cmd="${nx != null ? 'next' : 'reveal'}">
        <small class="cap">正確答案｜${q.chase ? '答對 記 1 題' : `答對 +${q.points}`}</small>
        <b class="a-text${sizeCls(ans)}">${esc(ans)}</b>
        ${acc ? `<span class="acc">也接受：${esc(acc)}</span>` : ''}${full ? `<span class="acc full${full.startsWith('✓') ? ' pairs' : ''}">${full.startsWith('✓') ? `正確詞（錯詞來自）：<br>${full.split('／').map((x) => esc(x.slice(1))).join('<br>')}` : `整句：${esc(full)}`}</span>` : ''}
        <em class="act">按一下 → ${nx != null ? esc(nx) : '投影公布答案'}</em></button>`;
    }
    // 公布後同一張卡變成「下一題 →」（題目評價已取消，2026-12-03 老大）
    return `<button type="button" class="card ans done" data-cmd="next" data-guard>
      <small class="cap">✓ 已公布</small>
      <span class="a-was${sizeCls(ans)}">${esc(ans)}</span>
      <b class="a-next">${nextTxt}</b></button>`;
  }

  /* ---------- 其他畫面 ---------- */
  const big = (attrs, main, sub, cls) => `<button type="button" class="card big ${cls || ''}" ${attrs}><b>${main}</b>${sub ? `<small>${sub}</small>` : ''}</button>`;
  function preloadLine() {
    const p = S.preload; if (!p || !p.total) return '';
    return p.ready ? '<p class="pl ok">✓ 題目已就緒</p>' : `<div class="pl"><span>載入題目中 ${p.pct}%（${p.done} / ${p.total}）</span><i style="--p:${p.pct}%"></i></div>`;
  }
  // 關卡卡片（選單、10 關清單）：第 N 關｜名稱｜作答方式｜題數｜🎵
  const roundCard = (r, attr) => `<button type="button" class="card round${r.done ? ' done' : ''}${r.next ? ' sel' : ''}" ${attr}><b>${r.no ? `<i>${r.no}</i>` : ''}${esc(r.name)}${r.music ? ' 🎵' : ''}</b><small>${esc(r.mode)}｜${r.n} 題${r.done ? '｜✓ 已完成' : r.next ? '｜下一關' : ''}</small></button>`;

  function viewMenu() {
    const rs = S.rounds || [];
    // 讀不到題組時的備援：主題卡
    if (!rs.length) return `<h2 class="sec">主題（隨機抽題）</h2><div class="list">${S.themes.map((t) => `<button type="button" class="card round" data-play="${t.key}"><b>${esc(t.name)}</b></button>`).join('')}</div>`;
    return `<p class="hint">${S.group ? `<b>${esc(S.group.name)}</b>｜` : ''}照順序玩，也可以點任一關直接開始</p>
        <div class="list">${rs.map((r) => roundCard(r, `data-play="${esc(r.key)}"`)).join('')}</div>
        <div class="row2"><button type="button" class="card sm" data-cmd="pickEdit">✎ 換題組</button><button type="button" class="card sm" data-ask="ranking">🏆 最終排名</button></div>`;
  }
  // 選一個題組：題組卡按 ▶ → 「要先玩示範關嗎？」→ 分組；下面一排「各類型關卡」快速玩（不分組、不計分）
  function viewPick() {
    const gs = S.groups || [], qc = S.quickCats || [];
    if (S.ask) {
      return `<p class="hint center"><b>${esc(S.ask.name)}</b></p>
        <div class="ask-demo"><h2>要先玩示範關嗎？</h2><p>示範關 ${S.ask.n} 題，先熟悉作答方式（不算在 ${S.ask.k} 關裡）</p>
        <button type="button" class="card big alt" data-cmd="demoChoice" data-arg="demo"><b>▶ 播放示範關</b><small>示範完接著玩第 1 關</small></button>
        <button type="button" class="card big" data-cmd="demoChoice" data-arg="direct"><b>直接開始</b><small>從第 1 關開始</small></button>
        <button type="button" class="card sm wide" data-cmd="askCancel">取消</button></div>`;
    }
    return `<p class="hint">${S.pickFrom === 'menu' ? '點題組就換成那一組' : '按 ▶ 開始一個題組（示範關＋10 關）'}</p>
      <div class="list">${gs.map((g) => `<button type="button" class="card round grp${g.i === S.pickSel ? ' sel' : ''}" data-group="${g.i}"><b><i class="play">▶</i>${esc(g.name)}</b>${g.desc ? `<small>${esc(g.desc)}</small>` : ''}<small class="gl">${g.rounds.map((r, k) => `${k + 1}. ${esc(r.name)}${r.music ? ' 🎵' : ''}`).join('　')}</small></button>`).join('')}</div>
      ${qc.length ? `<h2 class="sec">各類型關卡<small>隨機玩一關，不分組、不計分</small></h2><div class="quick">${qc.map((c) => (c.done ? `<div class="card sm qk done"><b>${esc(c.label)}${c.music ? ' 🎵' : ''}</b><small>已全部玩過（共 ${c.n} 關）</small><button type="button" class="card sm" data-cmd="quickReset" data-arg="${esc(c.key)}">重置</button></div>` : `<button type="button" class="card sm qk" data-quick="${esc(c.key)}"><b>${esc(c.label)}${c.music ? ' 🎵' : ''}</b><small>剩 ${c.left}／總 ${c.n} 關</small></button>`)).join('')}</div>` : ''}
      ${S.pickFrom === 'menu' ? '<button type="button" class="card sm wide" data-cmd="pickBack">取消，回到選單</button>' : ''}${preloadLine()}`;
  }

  function rankOrder() {
    const order = S.teams.map((t, i) => ({ t, i })).sort((a, b) => b.t.score - a.t.score);
    let place = 0, last = null;
    order.forEach((r, k) => { if (r.t.score !== last) { place = k + 1; last = r.t.score; } r.place = place; });
    return order;
  }

  /* 題組結算＋休息卡（方案 A）：亮點卡、排名（名次變化）、☕ 休息一下｜☰ 回關卡選單；最後一關只有手機看得到累計 */
  function viewEnd() {
    const e = S.end, rest = S.screen === 'rest';
    const hl = e.hl.slice();
    if (e.last) hl.push({ icon: '🤫', label: '', text: '投影不顯示累計，留到最終排名揭曉' });
    const hlCard = hl.length ? `<div class="end-hl">${hl.map((h, k) => `<p class="${k ? 'sub' : 'main'} k-${h.k || 'note'}">${h.icon} ${h.label ? `${esc(h.label)}：` : ''}${esc(h.text)}</p>`).join('')}</div>` : '';
    const mv = (x) => (!x.move ? '' : x.move > 0 ? `｜<span class="up">▲${x.move}</span>` : `｜<span class="down">▼${-x.move}</span>`);
    const list = `<ol class="rank-list end-list">${e.rows.map((x) => `<li class="in" style="--c:${x.color}"><span class="pl">${e.last ? '•' : x.place}</span><b>${esc(x.name)}</b><em>${x.got > 0 ? '+' : ''}${x.got}</em><small>總分 ${x.total}${e.last ? '（只有手機看得到）' : mv(x)}</small></li>`).join('')}</ol>`;
    return `${rest ? '<p class="demo-note rest-note">☕ 投影正在顯示休息卡</p>' : ''}${hlCard}${list}
      <div class="row2"><button type="button" class="card sm end-btn${rest ? ' on' : ''}" data-cmd="rest"><b>${rest ? '↩ 回到結算' : '☕ 休息一下'}</b><small>${rest ? '投影回到本關結算' : '投影顯示休息＋預告'}</small></button><button type="button" class="card sm end-btn" data-cmd="menu"><b>☰ 回關卡選單</b><small>改玩別關</small></button></div>`;
  }

  /* 第 6 關追分（F-20）：確認卡（公布前後都在）、結算卡 */
  const chaseOnS = () => !!(S.chase && S.chase.kind === 'on' && !S.chase.settled);
  const chaseWatch = (c) => (c.watch.length ? `<p class="hint">觀戰：${c.watch.map((u) => `<b style="color:${u.color}">${esc(u.name)}</b>（${u.score} 分）`).join('、')}</p>` : '');
  function viewChase() {
    const c = S.chase;
    if (c.kind === 'near') return '<div class="note-card chase-note"><b>分數接近，照一般系列關卡玩</b><span>沒有組別跟第一名差超過 5 分，這關不追分</span></div>';
    if (c.kind === 'off') return '<div class="note-card chase-note"><b>已選擇不追分</b><span>這關照一般系列關卡玩</span></div>';
    const per = c.solo ? `追到 ${c.target} 分（差 ${c.full} 分）` : `獎池 ${c.pool} 分｜每答對 1 題約 ${c.per} 分`;
    const rows = c.up.map((u) => `<li class="in" style="--c:${u.color}"><span class="pl">${u.i + 1}</span><b>${esc(u.name)}</b><em>${u.score} 分</em><small>${c.solo ? `答對 5 題 +${c.half}｜8 題 +${c.full}｜全對 +${c.full} 並從第一名搶 ${c.steal} 分` : `答對 1 題約 +${c.per} 分`}</small></li>`).join('');
    return `<div class="note-card chase-note"><b>第 6 關追分｜${c.pub ? '已公布，按下面開始第 1 題' : '上場組如下，確認後按「公布」'}</b><span>${per}</span></div><ol class="rank-list end-list chase-list">${rows}</ol>${chaseWatch(c)}`;
  }
  function viewChaseEnd() {
    const c = S.chase, d = c.deltas || [];
    const rows = S.teams.map((t, i) => ({ t, i, u: c.up.find((x) => x.i === i), d: d[i] || 0 })).filter((x) => x.u || x.d).sort((a, b) => (b.u ? 1 : 0) - (a.u ? 1 : 0) || a.i - b.i);
    const steal = c.solo && c.up[0].c >= c.n;
    return `<div class="note-card chase-note${steal ? ' big' : ''}"><b>${steal ? '🔥 全部答對！從第一名搶 ' + c.steal + ' 分' : '追分結算'}</b><span>按「確認加分」才會寫進總分；↶ 可以一次復原整關追分</span></div>
      <ol class="rank-list end-list chase-list">${rows.map((x) => `<li class="in" style="--c:${x.t.color}"><span class="pl">${x.i + 1}</span><b>${esc(x.t.name)}</b><em>${x.d > 0 ? '+' : ''}${x.d}</em><small>${x.u ? `答對 ${x.u.c} 題｜` : '被搶分｜'}總分 ${x.t.score} → ${x.t.score + x.d}</small></li>`).join('')}</ol>`;
  }
  function renderView() {
    const v = $('#view');
    let h = '';
    if (S.q) h = '';
    else if (S.screen === 'title') h = S.canResume ? big('data-cmd="resume"', '↻ 繼續上次的比賽', '回到上次停下來的地方', 'alt') : '<p class="hint center">投影在標題畫面</p>';
    else if (S.screen === 'pick') h = viewPick();
    else if (S.screen === 'teams') {
      const n = S.teams.length;
      h = `<div class="count-row">${[2, 3, 4, 5, 6].map((k) => `<button type="button" class="card sm${k === n ? ' on' : ''}" data-tcount="${k}">${k} 組</button>`).join('')}</div>
        <div class="tn-list">${S.teams.map((t, i) => `<div class="tn" style="--c:${t.color}"><span class="key">${i + 1}</span><input class="tn-in" data-ti="${i}" maxlength="10" aria-label="第 ${i + 1} 組組名" enterkeyhint="done"><button type="button" class="card sm" data-trand="${i}">🎲</button></div>`).join('')}</div>
        <button type="button" class="card sm wide" data-cmd="teamRandAll">🎲 全部隨機取名</button>${preloadLine()}`;
    } else if (S.screen === 'loading') h = `${preloadLine()}<p class="hint">載入完成會自動進入下一步</p>`;
    else if (S.screen === 'menu') h = viewMenu();
    else if (S.screen === 'intro' && S.chase && ['near', 'off', 'on'].includes(S.chase.kind) && !S.chase.settled) h = viewChase();
    else if (S.screen === 'chaseend' && chaseOnS()) h = viewChaseEnd();
    else if (S.screen === 'intro') h = S.round && S.round.demo && S.demoSteps ? `<p class="demo-note">示範關・不計分</p><p class="hint">示範 ${S.demoSteps.length} 題，熟悉作答方式；「不計分」是口頭說明，示範時加的分數會算進累計</p>` : `<p class="hint center">投影在關卡片頭${S.round ? `<br>作答方式：${esc(S.round.mode)}` : ''}</p>`;
    else if (S.screen === 'gap') h = '<p class="hint center">投影在過場卡（說明答題方式）</p>';
    else if (S.screen === 'material' && S.mat) {
      const av = S.mat.kind === 'video' || S.mat.kind === 'audio';
      h = `<p class="hint center">投影${av ? '正在播放' : '顯示'}素材：${esc(S.mat.label)}</p>${av ? big('data-cmd="matReplay"', '↺ 重播素材', '', 'alt') : ''}`;
    } else if (S.screen === 'setend' && S.mat) h = `<div class="note-card"><b>${S.mat.bgm ? '這個系列結束' : '這組素材結束'}</b><span>${esc(S.mat.label)}${S.mat.caption ? `｜${esc(S.mat.caption)}` : ''}｜${S.mat.n} 題完成</span><span>按上面「${S.mat.last ? '本關結算' : '下一題'} →」繼續（小結不計分）</span></div>`;
    else if ((S.screen === 'result' || S.screen === 'rest') && S.end) h = viewEnd();
    else if (S.screen === 'result' && S.quick) h = `<p class="hint center">快速玩｜${esc(S.quick)}：這一關結束</p><button type="button" class="card sm wide" data-quick="${esc(S.quick)}"><b>🎲 再玩一關「${esc(S.quick)}」</b></button>`;
    else if (S.screen === 'result') {
      const g = S.gain || S.teams.map(() => 0);
      const rows = S.teams.map((t, i) => ({ t, got: g[i] })).sort((a, b) => b.got - a.got);
      h = `<ol class="rank-list">${rows.map((r, k) => `<li class="in" style="--c:${r.t.color}"><span class="pl">${k + 1}</span><b>${esc(r.t.name)}</b><em>${r.got >= 0 ? '+' : ''}${r.got}</em><small>總分 ${r.t.score}</small></li>`).join('')}</ol>
        <button type="button" class="card sm wide" data-ask="ranking">🏆 活動結束：最終排名</button>`;
    } else if (S.screen === 'ranking') {
      const order = rankOrder(), n = order.length, shown = S.rank.step;
      h = `<ol class="rank-list">${order.map((r, k) => `<li class="${k >= n - shown ? 'in' : ''}" style="--c:${r.t.color}"><span class="pl">${r.place}</span><b>${esc(r.t.name)}</b><em>${r.t.score}</em><small>${k >= n - shown ? '' : k === n - shown - 1 ? '下一個揭曉' : '未揭曉'}</small></li>`).join('')}</ol>`;
    } else h = `<p class="hint center">${esc(SCREEN[S.screen] || '')}</p>`;
    setHTML(v, h);
    if (S.screen === 'teams') v.querySelectorAll('.tn-in').forEach((inp) => { const t = S.teams[+inp.dataset.ti]; if (t && document.activeElement !== inp && !inp._dirty) inp.value = t.name; });
  }

  function renderFoot() {
    let h = '';
    const s = S.screen;
    if (S.q) h = footQ();
    else if (s === 'title') h = big('data-cmd="next"', '開始 →', '選一個題組');
    else if (s === 'pick') {
      if (S.ask) h = '';   // 對話框的兩個選項在下面
      else { const g = (S.groups || [])[S.pickSel || 0]; h = big(`data-cmd="next"${g ? '' : ' disabled'}`, S.pickFrom === 'menu' ? '換成這一組 →' : '▶ 開始這個題組', g ? esc(g.name) : '先選題組'); }
    }
    else if (s === 'teams') h = big('data-cmd="next"', '確定分組 →', `${S.teams.length} 組`);
    else if (s === 'loading') h = big('data-cmd="next"', '直接開始 →', '');
    else if (s === 'intro' && chaseOnS()) h = big('data-cmd="next"', S.chase.pub ? '開始第 1 題 →' : '公布追分 →', S.chase.pub ? '追分關卡｜投影已公布上場組' : '投影公布上場組與可拿分數');
    else if (s === 'chaseend' && chaseOnS()) h = big('data-cmd="next"', '確認加分 →', '才會寫進總分｜↶ 可復原整關追分');
    else if (s === 'intro') {
      const r = S.round;
      h = r && r.demo ? big('data-cmd="next"', '開始示範題 →', '不計分') : big('data-cmd="next"', '開始第一題 →', `${esc(S.theme)}｜${S.setN} 題${r ? `｜${esc(r.mode)}｜${esc(r.scoring)}` : ''}`);
    } else if (s === 'gap' && S.gap) { const g = S.gap; h = big('data-cmd="next"', `開始這 ${g.n} 題 →`, `${esc(g.name)}${g.how ? `｜${esc(g.how)}` : ''}`); }
    else if (s === 'material' && S.mat) h = big('data-cmd="next"', '進入第 1 題 →', `${esc(S.mat.label)}｜共 ${S.mat.n} 題`);
    else if (s === 'setend' && S.mat) h = big('data-cmd="next"', S.mat.last ? (S.chase && S.chase.kind === 'on' && S.chase.live && !S.chase.settled ? '追分結算 →' : '本關結算 →') : '下一題 →', '');
    else if ((s === 'result' || s === 'rest') && S.end) { const e = S.end, nx = e.next; h = nx ? big('data-cmd="next"', `開始第 ${nx.no} 關 →`, `${esc(nx.name)}｜${esc(nx.mode)}`) : big('data-cmd="next"', '🏆 揭曉最終排名 →', `${e.total} 關全部完成`); }
    else if (s === 'result' && S.quick) h = big('data-cmd="quickHome"', '回到開始畫面 →', '選題組或其他類型');
    else if (s === 'result') h = big('data-cmd="next"', '回到選單 →', '接著玩下一關');
    else if (s === 'ranking') h = S.rank.step >= S.rank.n ? big('data-cmd="menu"', '回到選單', '全部揭曉完畢 🎉', 'alt') : big('data-cmd="next"', '揭曉下一名 →', `已揭曉 ${S.rank.step} / ${S.rank.n} 名（從最後一名開始）`);
    else if (s === 'menu') { const rs = S.rounds || [], nx = rs.find((r) => r.next); h = !rs.length ? '' : nx ? big('data-cmd="next"', `開始第 ${nx.no} 關 →`, `${esc(nx.name)}｜${esc(nx.mode)}`) : big('data-ask="ranking"', '🏆 最終排名 →', `${rs.length} 關都完成了`); }
    else h = big('data-cmd="next"', '下一步 →', '');
    setHTML($('#foot'), boxed(h));
  }


  // 計分：組數、組名、顏色、分數設定不變時只更新分數，連按多組不會漏按
  const prevScore = [];
  function renderTeams() {
    const box = $('#teams'), sec = $('#score');
    const here = S.screen === 'q' && S.teams.length > 0;
    sec.hidden = !here;
    $('#sc-off').hidden = true;   // 示範題也能加分（「不計分」只是主持人口頭說明，加的分數照算）
    const on = here && S.canScore;
    box.hidden = !on;
    document.body.classList.toggle('has-score', on);
    box.dataset.n = S.teams.length;
    const P = S.pts || { plus: 1, minus: 1 };
    // 第 6 關追分進行中：組別卡改記答對題數（顯示「N 題」），觀戰組變灰、按了不記
    const ch = S.q && S.q.chase && S.chase && S.chase.kind === 'on' ? S.chase : null;
    const cnt = (i) => { const u = ch && ch.up.find((x) => x.i === i); return u ? u.c : 0; };
    const watch = (i) => !!(ch && ch.watch.some((x) => x.i === i));
    setHTML(box, S.teams.map((t, i) => `
      <div class="tcard${watch(i) ? ' watch' : ''}${ch ? ' chase' : ''}" style="--c:${t.color}">
        <button type="button" class="tc-main" data-score="${i}" data-sign="1" aria-label="${ch ? (watch(i) ? `${esc(t.name)} 本關觀戰` : `${esc(t.name)} 記答對 1 題`) : `${esc(t.name)} 加 ${P.plus} 分`}"><span class="name">${esc(t.name)}${watch(i) ? '<small class="wtag">觀戰</small>' : ''}</span></button>
        <div class="tc-dock">
          <button type="button" class="tc-minus" data-score="${i}" data-sign="-1" aria-label="${ch ? `${esc(t.name)} 取消這題答對` : `${esc(t.name)} 扣 ${P.minus} 分`}">${ch ? '取消' : P.minus > 1 ? '−' + P.minus : '−'}</button>
          <b class="score" aria-hidden="true"></b><span class="tc-plus" aria-hidden="true">${ch ? '＋1題' : P.plus > 1 ? '+' + P.plus : '＋'}</span>
        </div>
      </div>`).join(''));
    box.querySelectorAll('.tcard').forEach((c, i) => {
      const t = S.teams[i];
      const shown = ch ? (watch(i) ? '' : `${cnt(i)}題`) : t.score;
      c.querySelector('.score').textContent = shown;
      if (ch) { const k = ch.up.find((x) => x.i === i); prevScore[i] = k ? k.c : prevScore[i]; if (k && c._cnt != null && c._cnt !== k.c) { c.classList.remove('up', 'down'); void c.offsetWidth; c.classList.add(k.c > c._cnt ? 'up' : 'down'); } c._cnt = k ? k.c : null; return; }
      c._cnt = null;
      if (prevScore[i] != null && prevScore[i] !== t.score) { c.classList.remove('up', 'down'); void c.offsetWidth; c.classList.add(t.score > prevScore[i] ? 'up' : 'down'); }
      prevScore[i] = t.score;
    });
    prevScore.length = S.teams.length;
  }

  function renderDisp() {
    const d = S.display; if (!d) return;
    setHTML($('#d-modes'), Q.MODES.map(([k, n]) => `<button type="button" class="${d.mode === k ? 'on' : ''}" data-mode="${k}">${n}</button>`).join(''));
    $('#d-custom-row').hidden = d.mode !== 'custom';
    setHTML($('#d-swatches'), Q.CUSTOM_COLORS.map(([h, n]) => `<button type="button" class="${d.custom === h ? 'on' : ''}" data-swatch="${h}" style="--sw:${h}"><i></i>${n}</button>`).join(''));
    // 亮度範圍跟著深淺系（深色 −60～+20、淺色 −20～+60、高對比不調整）
    const [bl, bh] = Q.brightRange(d), br = $('#d-bright');
    br.min = bl; br.max = bh; br.disabled = bl === bh;
    $('#d-bright-r').textContent = bl === bh ? '（高對比不調整）' : `（${bl}～+${bh}）`;
    const set = (id, v) => { const el = $(id); if (document.activeElement !== el) el.value = v; };
    set('#d-bright', d.bright); set('#d-fs', d.fs); set('#d-margin', d.margin);
    $('#d-decor').checked = d.decor; $('#d-decor').disabled = d.mode === 'contrast';
    $('#d-bright-v').textContent = (d.bright > 0 ? '+' : '') + d.bright; $('#d-fs-v').textContent = d.fs + '%'; $('#d-margin-v').textContent = d.margin + '%';
  }
  document.addEventListener('input', (e) => {
    const k = e.target.dataset.disp;
    if (k) { const v = k === 'decor' ? e.target.checked : k === 'custom' ? e.target.value : Number(e.target.value); return send('display', { [k]: v }); }
    if (e.target.dataset.ti != null) { // 組名：打字停 0.3 秒再送出
      const inp = e.target; inp._dirty = true; clearTimeout(inp._t);
      inp._t = setTimeout(() => { inp._dirty = false; send('teamName', { i: +inp.dataset.ti, name: inp.value }); }, 300);
    }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.dataset && e.target.dataset.ti != null) e.target.blur(); }, true);

  /* ---------- 確認對話框（回選單、最終排名） ---------- */
  let cfAct = null;
  const ASK = {
    menu: () => (['q', 'intro', 'gap', 'material', 'setend'].includes(S && S.screen) ? (S.quick ? { t: '回到開始畫面？', p: '快速玩不計分，回到選題組的畫面。', ok: '回到開始畫面' } : { t: '回到選單？', p: S.round && S.round.demo ? '已加的分數會保留。' : '這一關已經加的分數會保留。', ok: '回到選單' }) : null),
    ranking: () => ({ t: '進入最終排名？', p: '投影會切到最終排名，從最後一名開始揭曉。', ok: '進入最終排名' })
  };
  function ask(kind) {
    const a = ASK[kind] && ASK[kind]();
    if (!a) return send(kind);
    cfAct = kind;
    $('#cf-title').textContent = a.t; $('#cf-text').textContent = a.p; $('#cf-ok').textContent = a.ok;
    $('#confirm').hidden = false; $('#cf-ok').focus();
  }
  const cfClose = () => { $('#confirm').hidden = true; cfAct = null; };
  $('#cf-no').addEventListener('click', cfClose);
  $('#cf-ok').addEventListener('click', () => { const k = cfAct; cfClose(); if (k) send(k); });
  $('#confirm').addEventListener('click', (e) => { if (e.target.id === 'confirm') cfClose(); });

  /* ---------- 「⚙ 設定」：選單從底部往上展開；點選單外面（半透明遮罩）＝關閉，不會誤按到後面的卡片 ---------- */
  const setMore = (on) => {
    document.body.classList.toggle('tools-open', on); $('#scrim').hidden = !on;
    const b = $('#btn-more'); b.setAttribute('aria-expanded', on); b.classList.toggle('on', on);
    b.innerHTML = on ? '<i aria-hidden="true">✕</i><span>關閉</span>' : '<i aria-hidden="true">⚙</i><span>設定</span>';
  };
  $('#btn-more').addEventListener('click', () => setMore(!document.body.classList.contains('tools-open')));

  /* ---------- ⚙ 設定選單最下面：版本狀態（和投影右上角小標籤同一段文字，js/core.js Q.checkUpdate；選單打開時每 3 秒更新） ---------- */
  let updBusy = false;
  const pollUpd = () => {
    if (updBusy || !document.body.classList.contains('tools-open')) return;
    updBusy = true;
    Q.checkUpdate().then((r) => {
      if (!r) return;
      const el = $('#upd-line');
      el.textContent = r.text; el.hidden = false; el.dataset.kind = r.kind;
      el.classList.toggle('clickable', !!r.click);
      el.onclick = r.click ? () => location.reload() : null;
    }).catch(() => {}).then(() => { updBusy = false; });
  };
  setInterval(pollUpd, 3000);
  $('#btn-more').addEventListener('click', () => setTimeout(pollUpd, 0));
  $('#scrim').addEventListener('click', () => setMore(false));

  /* ---------- 按下回饋：變色＋震動；長按（音樂卡＝停止） ---------- */
  const buzz = (p) => { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) {} };
  let hold = null;
  const clearHold = () => { if (hold) { clearTimeout(hold.t); hold = null; } };
  document.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    b.classList.remove('hit'); void b.offsetWidth; b.classList.add('hit');
    setTimeout(() => b.classList.remove('hit'), 260);
    buzz(12);
    clearHold();
    if (b.dataset.hold) {
      b._held = false;
      hold = { b, x: e.clientX, y: e.clientY, t: setTimeout(() => {
        b._held = true; buzz([30, 40, 30]);
        send(b.dataset.hold);
        b.classList.add('held'); setTimeout(() => b.classList.remove('held'), 400);
      }, 550) };
    }
  });
  document.addEventListener('pointermove', (e) => { if (hold && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > 14) clearHold(); });
  ['pointerup', 'pointercancel'].forEach((ev) => document.addEventListener(ev, () => { if (hold) clearTimeout(hold.t); }));
  document.addEventListener('contextmenu', (e) => { if (e.target.closest('.card, .tc-main')) e.preventDefault(); });
  document.addEventListener('touchstart', () => {}, { passive: true }); // 讓 iOS 的 :active 生效

  document.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || b.id === 'btn-more' || b.closest('#confirm')) return;
    if (b._held) { b._held = false; hold = null; return; }   // 長按已處理，放開不再重播
    hold = null;
    if (b.hasAttribute('data-close')) setMore(false);
    if (b.hasAttribute('data-stop')) e.stopPropagation();   // 答案卡角落的 ↩／⏭：只做自己的事
    if (b.hasAttribute('data-guard') && Date.now() - revealAt < 800) return;
    if (b.dataset.mode) return send('display', { mode: b.dataset.mode });
    if (b.dataset.swatch) return send('display', { custom: b.dataset.swatch });
    if (b.dataset.ask) return ask(b.dataset.ask);
    if (b.dataset.cmd) return send(b.dataset.cmd, b.dataset.arg);
    if (b.dataset.quick) return send('quick', b.dataset.quick);
    if (b.dataset.score != null) { e.stopPropagation(); return send('score', { team: +b.dataset.score, sign: +b.dataset.sign }); } // 「−」是獨立按鈕（不在加分卡裡），按它只扣分
    if (b.dataset.play) return send('play', b.dataset.play);
    if (b.dataset.group != null) return send('group', +b.dataset.group);
    if (b.dataset.tcount) return send('teamCount', +b.dataset.tcount);
    if (b.dataset.trand != null) return send('teamRand', +b.dataset.trand);
  });
  document.addEventListener('keydown', (e) => {
    if (e.target.closest('input, select, textarea')) return;
    if (!$('#confirm').hidden) { if (e.key === 'Escape') cfClose(); return; }
    const digit = /^(?:Digit|Numpad)([1-6])$/.exec(e.code);   // 筆電右側數字盤也能加分
    if (digit) { e.preventDefault(); return send('score', { team: +digit[1] - 1, sign: e.shiftKey ? -1 : 1 }); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); return send('undo'); }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const map = { ArrowRight: 'next', PageDown: 'next', ' ': 'next', Enter: 'next', ArrowDown: 'next', ArrowLeft: 'prev', PageUp: 'prev', ArrowUp: 'prev' };
    if (map[e.key]) { e.preventDefault(); return send(map[e.key]); }
    const key = e.key.toLowerCase();
    if (key === 'q') return ask('menu');
    if (key === 'n') return send('chaseSkip');   // 第 6 關追分：不追分，照一般玩
    const matR = S && (S.screen === 'material' || (S.q && S.q.set && !S.q.set.bgm));
    if (key === 't' && e.shiftKey) return send('timerEnd');   // Shift+T＝結束倒數
    const k = { z: 'undo', s: 'scores', c: 'scorebar', m: 'sound', t: 'timerPause', r: matR ? 'matReplay' : 'timerRestart', b: 'blackout', '.': 'blackout', w: 'rest', i: 'tip', l: 'replay', g: 'bgmToggle', k: 'bgmLevel' }[key];
    if (k) send(k);
  });
})();
