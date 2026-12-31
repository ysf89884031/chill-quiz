/* CHILL 益智問答：主持人畫面（連線程式的手機；雙螢幕筆電也能用）
   2026-12-21 F-12 手機搶答改版：全部頁面照樣本（inbox/產出/2026-12-21_浮誇舞台師_手機搶答樣本/），一頁一個大按鈕，翻頁器「下一頁」（PageDown／→）＝下一步。
   頁面：開始頁｜選題組（→ 選擇關卡 → 選主題 → 選關卡）｜分組與連線｜選關卡｜念題／開始倒數｜搶答題判對錯｜選擇題（自動）｜關卡結算｜⚙ 更多。
   投影的狀態整包由 js/app.js snapshot() 送來（S），這裡只負責畫出來、把按鈕送回去（send）。S.buzz＝手機搶答進度（app.js buzzInfo）。 */
(function () {
  const Q = window.QUIZ;
  const $ = (s) => document.querySelector(s);
  const esc = Q.esc, pad = Q.pad;
  let S = null, got = false;
  const SCREEN = { title: '開始頁', pick: '選題組或選關卡', gap: '過場卡', teams: '分組與連線', saves: '選擇存檔', loading: '素材預載', menu: '選關卡', intro: '關卡片頭', material: '素材', setend: '素材小結', chaseend: '追分結算', q: '答題中', result: '關卡結算', rest: '休息卡', ranking: '最終排名', gallery: '版型展示' };

  let net = 'local';
  const showNet = () => { const el = $('#net'); el.textContent = net === 'online' ? '●' : net === 'offline' ? '● 重新連線中…' : ''; el.className = 'net ' + net; };
  const bus = Q.channel((m) => { if (m && m.from === 'main') { got = true; S = m; render(); } else if (m && m.from === 'main-flash') toast(m.msg); }, (st) => { net = st; showNet(); if (st === 'online') send('hello'); });
  const send = (cmd, arg) => bus.post({ from: 'presenter', cmd, arg });
  send('hello');
  setInterval(() => send('ping'), 3000);
  setTimeout(() => { if (!got) $('#host').innerHTML = `<p class="empty">${net === 'local' ? '找不到投影畫面。請在投影畫面按 P 開啟主持人視窗，或確認兩個視窗是從同一個網址開啟。' : '已連上電腦，等待投影畫面…請確認電腦上的投影畫面是開著的。'}</p>`; }, 3000);

  let toastTimer = 0;
  function toast(msg) {
    let el = $('#toast');
    if (!el) { el = document.createElement('div'); el.id = 'toast'; el.className = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
    el.textContent = msg; el.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, 2600);
  }
  const setHTML = (el, html) => { if (el._html !== html) { el._html = html; el.innerHTML = html; return true; } return false; };

  /* ---------- 小零件 ---------- */
  const hb = (cls, attrs, main, sub, style) => `<button type="button" class="hb ${cls}" ${attrs || ''}${style ? ` style="${style}"` : ''}><b>${main}</b>${sub ? `<small>${sub}</small>` : ''}</button>`;
  const box = (html, cls) => `<div class="box ${cls || ''}">${html}</div>`;
  const note = (b, s) => `<div class="box note"><b>${b}</b>${s ? `<span>${s}</span>` : ''}</div>`;
  function preloadLine() {
    const p = S.preload; if (!p || !p.total) return '';
    return p.ready ? '<p class="pl ok">✓ 題目已就緒</p>' : `<div class="pl"><span>載入題目中 ${p.pct}%（${p.done} / ${p.total}）</span><i style="--p:${p.pct}%"></i></div>`;
  }
  const tcolor = (t) => `--c:${t.color}`;
  const SMALL = (q) => `<div class="small">
    <button type="button" data-cmd="prev"><i>←</i>上一步</button>
    <button type="button" data-cmd="replay"${q && q.media ? '' : ' disabled'}><i>↻</i>重播影音</button>
    <button type="button" data-cmd="tip"${q && !q.revealed && q.tipTotal && q.tipLeft ? '' : ' disabled'}><i>💡</i>${q && q.tipTotal ? `提示 ${q.tipLeft || 0}` : '提示'}</button>
    <button type="button" data-cmd="bgmToggle"${S.bgm ? '' : ' disabled'}><i>♪</i>背景音樂</button>
    <button type="button" id="btn-more"><i>⚙</i>更多</button></div>`;
  function accept(note) { const m = /\s*也接受[:：]\s*(.+?)\s*$/.exec(note || ''); return m ? m[1].replace(/[。．.]$/, '') : ''; }

  let pv = { v: 'home', id: '' };   // 選題組或選關卡頁的內層：home｜group 題組的關卡｜cat 主題的關卡
  let lastScreen = '';

  /* 底色跟投影的 ⚙ 設定一致（2026-12-23） */
  function applyBackdrop() {
    if (!S.display) return;
    const bd = Q.backdrop(S.display), st = document.documentElement.style;
    document.documentElement.dataset.tone = Q.displayTone(S.display);
    st.setProperty('--bg', bd.bg1); st.setProperty('--panel', bd.panel); st.setProperty('--line', bd.line);
  }
  function render() {
    applyBackdrop();
    const q = S.q, b = S.buzz || { on: false, conn: [] };
    const where = q ? `第 ${q.no} 題／${q.total}　${q.mode || '搶答題'}` : S.end ? `${SCREEN[S.screen]}｜第 ${S.end.no}／${S.end.total} 關` : SCREEN[S.screen] || S.screen;
    $('#where').textContent = where;
    $('#black-ind').hidden = !S.blackout;
    document.body.dataset.screen = S.screen;
    if (S.screen !== lastScreen) { lastScreen = S.screen; if (S.screen !== 'pick') pv = { v: 'home', id: '' }; sv = { v: 'list', id: '', armed: '' }; window.scrollTo(0, 0); $('#host').scrollTop = 0; setMore(false); }
    const land = landMq.matches && LAND_SCREENS.includes(S.screen);
    document.body.classList.toggle('land', land);
    const h = land ? pageLand() : S.q ? pageQ(q, b) : pageOther(b);
    const changed = setHTML($('#host'), h);
    if (S.screen === 'teams') $('#host').querySelectorAll('.tn-in').forEach((inp) => { const t = S.teams[+inp.dataset.ti]; if (t && document.activeElement !== inp && !inp._dirty) inp.value = t.name; });
    renderSheet();
    if (changed) { splitWide(); fitTexts(); }
  }
  /* 大螢幕（寬 1000 以上，2026-12-31 老大「把整個畫面占滿，站遠看得到」）：左欄放答案、念題、狀態，右欄放按鈕和組別卡，下排小圖示橫跨整排。
     手機寬度不動。開始頁、選題組、選關卡、存檔頁沒有「資訊／操作」之分，不分欄 */
  const wideMq = matchMedia('(min-width: 1000px) and (min-height: 561px)');
  function splitWide() {
    const host = $('#host');
    host.classList.remove('split');
    if (!wideMq.matches || ['title', 'pick', 'menu', 'saves'].includes(S.screen)) return;
    const kids = [...host.children].filter((e) => !e.matches('.small'));
    const info = kids.filter((e) => e.matches('.box, .cur, .rows, .demo-note, .count-row, .tn-list') || (e.matches('.list') && e.querySelector(':scope > .li')));
    const act = kids.filter((e) => !info.includes(e));
    if (!info.length || !act.some((e) => !e.matches('.grow'))) return;
    const col = (cls, list) => { const d = document.createElement('div'); d.className = `col ${cls}`; d.append(...list); return d; };
    const foot = host.querySelector(':scope > .small');
    host.prepend(col('col-info', info), col('col-act', act));
    if (foot) host.append(foot);
    host.classList.add('split');
  }
  wideMq.addEventListener('change', () => { $('#host')._html = null; if (S) render(); });
  /* 手機橫拿（老大 2026-12-31：助手幫忙加分）：上緣一排正方形按鈕（上一頁最左、下一頁最右），下面各組加分卡片。
     不管什麼題目，按鈕位置和大小都固定，用不到的變灰不消失；題目、選項、答案看筆電。直拿照原本版面；開始頁、選題組等不加分的頁也照原本 */
  const landMq = matchMedia('(orientation: landscape) and (max-height: 560px)');
  const LAND_SCREENS = ['q', 'intro', 'gap', 'material', 'setend', 'chaseend', 'result', 'rest', 'ranking'];
  landMq.addEventListener('change', () => { $('#host')._html = null; if (S) render(); });
  function pageLand() {
    const q = S.q, mat = S.screen === 'material' && S.mat && ['video', 'audio'].includes(S.mat.kind);
    const sq = (cls, attrs, icon, label, off) => `<button type="button" class="ls ${cls}" ${attrs}${off ? ' disabled' : ''}><i>${icon}</i><b>${label}</b></button>`;
    const ch = q && q.chase && S.chase && S.chase.kind === 'on' ? S.chase : null;
    const half = !ch && q && q.revealed && q.half > 0 ? q.half : 0, off = S.canScore ? '' : ' disabled';
    const cards = S.teams.map((t, i) => {
      const u = ch && ch.up.find((x) => x.i === i), watch = !!(ch && ch.watch.some((x) => x.i === i));
      return `<div class="lcard${watch ? ' watch' : ''}" style="${tcolor(t)}"><button type="button" class="lc-plus" data-score="${i}" data-sign="1"${off}><span>${esc(t.name)}</span><b>${ch ? (watch ? '觀戰' : `${u ? u.c : 0}題`) : t.score}</b></button>
        <div class="lc-foot"><button type="button" class="lc-minus" data-score="${i}" data-sign="-1"${off}>${ch ? '取消' : `扣 −${(S.pts || {}).minus || 1}`}</button><button type="button" class="lc-half" data-score="${i}" data-sign="1" data-half="1"${half && !off ? '' : ' disabled'}>對 2 個${half ? ` +${half}` : ''}</button></div></div>`;
    }).join('');
    return `<div class="ltop">${sq('nav', 'data-cmd="prev"', '←', '上一頁')}${sq('', `data-cmd="${mat ? 'matReplay' : 'mediaPlay'}"`, '▶', '素材播放', !(mat || (q && q.media)))}${sq('', 'data-cmd="replay"', '↻', '重播', !(q && q.media))}${sq('tip', 'data-cmd="tip"', '💡', q && q.tipTotal ? `提示 ${q.tipLeft || 0}` : '提示', !(q && !q.revealed && q.tipTotal && q.tipLeft))}${sq('', 'id="btn-more"', '⚙', '更多')}${sq('nav', `data-cmd="next"${q && q.revealed ? ' data-guard' : ''}`, '→', '下一頁')}</div>
      <div class="lcards n${S.teams.length}">${cards}</div>`;
  }
  // 念題框：字放到最大（框撐滿中間），放不下就縮小
  function fitTexts() {
    document.querySelectorAll('#host .qbox').forEach((el) => {
      const t = el.firstElementChild; if (!t) return;
      let f = wideMq.matches ? Math.round(innerHeight * 0.085) : 64; t.style.fontSize = f + 'px';
      const min = innerHeight <= 760 && !wideMq.matches ? 16 : 22;   // 矮螢幕：字再小一點也要整題看得到
      // 合併卡片（筆電）：照卡片實際的內距算，縮到整張放得下為止
      const cs = el.classList.contains('qa') ? getComputedStyle(el) : null, pad2 = cs ? parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom) + 2 : 24;
      while (f > (cs ? 14 : min) && (t.scrollHeight > el.clientHeight - pad2)) { f -= 2; t.style.fontSize = f + 'px'; }
      Q.fitLines(el.querySelectorAll('.opts-l .ol'), 14);   // 選項一行一個、放不下縮字
    });
  }
  addEventListener('resize', fitTexts);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitTexts);

  /* ---------- 題目頁 ---------- */
  function stepLeft(q) {
    if (!q || q.revealed || q.step + 1 >= q.reveal) return null;
    const m = /下一步(.+?)(?:（|$)/.exec(q.status || '');
    return m ? m[1] : '下一步';
  }
  function scoreCards() {
    const ch = S.q && S.q.chase && S.chase && S.chase.kind === 'on' ? S.chase : null;
    const cnt = (i) => { const u = ch && ch.up.find((x) => x.i === i); return u ? u.c : 0; };
    const watch = (i) => !!(ch && ch.watch.some((x) => x.i === i));
    const P = S.pts || { plus: 1, minus: 1 };
    // 排順序公布後：每組多一顆「對 2 個」
    const half = !ch && S.q && S.q.revealed && S.q.half > 0 ? S.q.half : 0;
    return `<div class="tcards n${S.teams.length}">${S.teams.map((t, i) => `<div class="tcard${watch(i) ? ' watch' : ''}" style="${tcolor(t)}"><button type="button" class="tc-main" data-score="${i}" data-sign="1">${esc(t.name)}${watch(i) ? '<small>觀戰</small>' : ''}</button><b>${ch ? (watch(i) ? '' : cnt(i) + '題') : t.score}</b><button type="button" class="tc-minus" data-score="${i}" data-sign="-1">${ch ? '取消' : '−'}</button>${half ? `<button type="button" class="tc-half" data-score="${i}" data-sign="1" data-half="1">對 2 個 +${half}</button>` : ''}</div>`).join('')}</div>`;
  }
  function pageQ(q, b) {
    const noBuzz = !!((q.chase || q.hand) && b.on && b.kind !== 'choice' && b.kind !== 'order');   // 這題不用手機搶答（追分關的問答題、⚙ 手機搶答關掉的搶答題）：照沒有手機的方式主持（答案、公布、組別卡記題數）。選擇題、是非題、排順序照一般手機作答
    if (noBuzz) b = { on: false, conn: b.conn };
    const t0 = '<div class="host-in">', t1 = '</div>';
    const optsVisible = q.options && q.options.length && q.step >= (q.ready || 0);
    const optText = optsVisible ? q.options.map((o) => `<span class="ol">${o.key} ${esc(o.text)}</span>`).join('') : '';
    const ans = q.answer ? accept(q.note) : '';
    // ⚙ 倒數、蓋章開關：關掉的東西按鈕和說明不寫
    const goLabel = q.preOn ? '開始倒數' : '開始搶答';
    const lead = (tail) => [q.preOn ? '3、2、1' : '', q.stamp ? '蓋章「開始搶答！」' : ''].filter(Boolean).join(' 後') + (tail || '');
    const allSub = (tail) => [q.stamp ? '蓋章「開始作答！」' : '', q.timed ? '開始倒數' : ''].filter(Boolean).join('、') + (tail || '');
    // 筆電大字版（老大 2026-12-31「左邊合併成一個卡片」）：題目在上、下面是答案。選擇、是非直接框正確選項；排順序照正確順序列出
    const wide = wideMq.matches;
    const qaCard = () => {
      const li = (no, text, right, tail) => `<li class="${right ? 'right' : ''}"><i>${no}</i><span>${esc(text)}</span>${tail ? `<em>${tail}</em>` : ''}</li>`;
      const body = q.ordered ? `<ol class="qa-opts">${q.ordered.map((o, i) => li(i + 1, o.text, false, o.key)).join('')}</ol>`
        : q.options && q.options.length ? `<ul class="qa-opts">${q.options.map((o) => li(o.key, o.text, o.right, o.right ? '✓' : '')).join('')}</ul>`
        : `<div class="qa-a"><small>答案</small>${esc(q.answer)}</div>`;
      const extra = accept(q.note);
      return `<div class="box qbox qa${q.stage ? (q.stage.race ? ' sg-mark' : ' sg-mark sg-text') : ''}"><div><p class="qa-q">${esc(q.question)}</p>${body}${extra ? `<p class="qa-sub">也接受：${esc(extra)}</p>` : ''}${q.counted ? '<p class="qa-sub">這題已計分，分數不再變動</p>' : ''}</div></div>`;
    };
    const answerBox = wide ? qaCard() : `<div class="box gold${q.stage ? (q.stage.race ? ' sg-mark' : ' sg-mark sg-text') : ''}"><span class="cap">${noBuzz ? (q.chase ? '正確答案｜追分關不用手機搶答' : '正確答案｜這題舉手搶答，點組別加分') : '正確答案（只有主持人看得到）'}</span><b>${esc(q.answer)}</b>${ans ? `<span class="acc">也接受：${esc(ans)}</span>` : ''}${q.counted ? '<span class="acc counted">這題已計分，分數不再變動</span>' : ''}</div>`;
    const choice = !!(q.options && q.options.length);
    // 念題框：選擇題選項出現後，下面一起列出選項
    const qbox = wide ? '' : `<div class="box qbox"><div><b>念題：</b>${esc(q.question)}${optsVisible ? `<div class="opts-l">${optText}</div>` : ''}</div></div>`;
    let h = '';
    // 兩階段提示的猜台詞：標目前第幾階段，按鈕文字直接寫「給提示（開頭字）」（2026-12-30 改三下）
    const sg = q.stage, nx = sg ? sg.next : stepLeft(q);
    const nxLabel = (d) => (sg ? esc(nx || '公布答案') : `下一步：${esc(nx || d)}`);
    const stageBox = (extra) => (sg ? box(`目前：<b>${esc(sg.now)}</b>${extra ? `<br>${extra}` : ''}`, 'center sg-now') : '');
    if (sg && b.phase === 'done' && !q.revealed) b = Object.assign({}, b, { phase: 'idle' });   // 公布後按上一步退回提示階段
    // 素材搶答第 2 下：蓋章「開始搶答！」後才播素材／出圖（老大 2026-12-26）
    const early = q.step < (q.ready || 0), playOpen = q.flow === 'material' && early;
    const openBtn = (sub) => hb('purple tall', 'data-cmd="next"', q.media ? '播放並開放搶答' : '出圖並開放搶答', q.stamp ? sub : '');
    const earlyLabel = sg ? esc(sg.next || '下一步') : q.qAudio && !optsVisible ? (q.noStart ? '▶ 播放音樂' : '▶ 開始作答（播放音樂）') : q.media ? (q.media === 'video' ? '▶ 播放影片' : '▶ 播放音樂') : choice ? '顯示選項' : q.template === 'F' ? '顯示台詞' : '下一步';
    const autoSub = q.qAudio && !optsVisible ? [q.stamp ? '蓋章「開始作答！」' : '', '播放音樂、出現選項', q.timed ? '開始倒數' : ''].filter(Boolean).join('，') : q.auto && !q.noStart && (q.stamp || q.timed) ? '出現 1 秒後自動開始作答；翻頁器「下一頁」也可以' : '翻頁器「下一頁」也可以';
    const startLabel = q.byHost && q.stamp ? '開始作答（蓋章）' : '開始作答';   // 要主持人念的題（超過 8 字）：念完按這顆才蓋章
    if (q.go === 'wait' && !q.revealed) {
      h = `${answerBox}${qbox}${box('選項出現 1 秒後自動蓋章「開始作答！」', 'center')}<div class="grow"></div>${hb('blue tall', `data-cmd="${b.on ? 'buzzStart' : 'next'}"`, '馬上開始作答', '翻頁器「下一頁」也可以')}`;
    } else if (q.go === 'busy' && !q.revealed && q.flow !== 'all') {
      h = `${answerBox}${qbox}${box(q.flow === 'material' ? '蓋章「開始搶答！」，接著播放' : '倒數 3、2、1…', 'center')}<div class="grow"></div>${hb('gray tall', 'data-cmd="next"', '跳過動畫', '翻頁器「下一頁」也可以')}`;
    } else if (q.revealed) {
      h = `${answerBox}${buzzResult(b, !!q.stage)}${(!b.on || q.chase) && S.canScore ? scoreCards() : ''}<div class="grow"></div>${hb('blue tall', 'data-cmd="next" data-guard', q.set && q.set.last ? (q.set.bgm ? '系列小結 →' : '素材小結 →') : q.no >= q.total ? (q.chase ? '追分結算 →' : '本關結算 →') : '下一題 →', '翻頁器「下一頁」也可以')}`;
    } else if (b.on && b.kind === 'open' && b.phase !== 'idle' && b.phase !== 'ans') {
      const locked = (b.locked || []).length ? `<br>這題不能再搶：${b.locked.map(esc).join('、')}` : '';
      const media = q.media ? `<div class="grid2">${hb('gray tall2', 'data-cmd="mediaPlay"', '↻ 重播')}${hb('gray tall2', 'data-cmd="stopMedia"', '■ 暫停')}</div>` : '';
      const step = q.step + 1 < q.reveal ? hb('purple tall2', 'data-cmd="next"', nxLabel('看原圖'), '翻頁器「下一頁」也可以') : '';
      const giveUp = sg && !step ? '公布答案' : '沒人搶・直接公布';
      const status = `${b.phase === 'arm' ? '等素材開始…' : b.phase === 'hold' ? '有人按了！' : '開放搶答中'}${locked}`;
      if (b.phase === 'stuck') h = `${answerBox}${stageBox()}${box(`全部組都不能再搶${locked}`, 'center')}<div class="grow"></div>${step}${hb('purple tall', 'data-cmd="buzzAgain"', '開放新一輪搶答', '全部組都能再搶，不再扣分')}${hb('blue tall', 'data-cmd="buzzGiveUp"', '直接公布', '這題沒有人得分')}`;
      else h = `${answerBox}${stageBox(status)}${qbox}${sg ? '' : box(status, 'center')}${b.phase === 'open' ? media : ''}<div class="grow"></div>${step}${hb('gray tall2', 'data-cmd="buzzGiveUp"', giveUp, step ? '' : sg ? '沒人答對｜翻頁器「下一頁」也可以' : '翻頁器「下一頁」也可以')}`;
    } else if (b.on && b.phase === 'ans') {
      const cur = b.order[b.cur], nextT = b.order[b.cur + 1];
      const seq = b.order.map((x) => `${x.wrong ? '✕' : ''}${esc(x.name)}${x.d < 0 ? '（太早）' : ''}`).join(' → ');
      const noLabel = nextT ? `答錯　換 ${esc(nextT.name)}` : b.kind === 'open' || sg ? '答錯　繼續搶' : '答錯（沒有人了）';
      const step = (b.kind === 'open' || sg) && q.step + 1 < q.reveal ? hb('purple', 'data-cmd="next"', nxLabel('看原圖'), '') : '';
      h = `${answerBox}<div class="cur" style="${tcolor(cur)}"><div class="l">目前回答　順序 ${seq}${sg ? `<br>${esc(sg.now)}` : ''}</div><div class="n"><span>${esc(cur.name)}</span> ${b.ansLeft == null ? '' : `<span>${b.ansLeft > 0 ? `剩 ${b.ansLeft} 秒` : '時間到'}</span>`}</div></div>
        ${hb(sg ? 'green tall2' : 'green grow', 'data-cmd="buzzJudge" data-arg="ok"', `答對 ＋${(S.pts || {}).plus || 1}`, '')}${hb(sg ? 'red tall2' : 'red grow', 'data-cmd="buzzJudge" data-arg="no"', noLabel, b.fast ? '0.5 秒內按的：答錯扣 1 分' : '')}${step}`;
    } else if (b.on && b.phase === 'pick' && b.kind === 'order' && b.ord) {
      h = `${answerBox}${box(`作答中${b.untimed ? '' : `　剩 ${b.ord.left} 秒`}<br>已送出 ${b.ord.sent}／${b.ord.teams.length} 組${orderList(b.ord)}`, 'center')}${box(b.untimed ? '全部送出就公布' : '全部送出就公布<br>時間到自動收齊、公布、加分', 'center')}<div class="grow"></div>${b.untimed ? hb('blue tall', 'data-cmd="next"', '收卷公布', '翻頁器「下一頁」也可以') : hb('gray tall dis', 'disabled', '下一題', '公布後才會亮')}`;
    } else if (b.on && b.phase === 'pick') {
      h = `${answerBox}<div class="cur"><div class="l">作答中${b.untimed ? '' : `　剩 ${b.left} 秒`}</div><div class="n">已選 ${(b.picked || []).length}／${b.answering != null ? b.answering : b.conn.filter(Boolean).length} 組</div></div>${box(b.untimed ? (q.chase ? '上場組都選了就公布' : '全部組都選了就公布') : q.chase ? `${b.total} 秒內上場組可以改選<br>上場組都選了就提早公布<br>時間到自動鎖住、公布、記下答對的組` : `${b.total} 秒內各組可以改選<br>全部組都選了就提早公布<br>時間到自動鎖住、公布、加分`, 'center')}<div class="grow"></div>${b.untimed ? hb('blue tall', 'data-cmd="next"', '收卷公布', '翻頁器「下一頁」也可以') : hb('gray tall dis', 'disabled', '下一題', '公布後才會亮')}`;
    } else if (b.on && b.phase !== 'idle') {
      const lab = { cd: '倒數 3、2、1…', wait: q.preOn ? '倒數結束，等各組按下…' : '等各組按下…', rank: '名次出爐，準備回答…' }[b.phase] || '搶答進行中';
      const hintLeft = !!sg && q.step + 1 < q.reveal;   // 台詞填空三下：沒人按之前還可以給短提示
      const cancel = hb('gray', 'data-cmd="buzzCancel"', '取消搶答', '回到題目，可以重新倒數');
      const none = b.phase !== 'wait' ? '' : hintLeft ? `${hb('purple tall2', 'data-cmd="next"', nxLabel(''), '翻頁器「下一頁」也可以')}<div class="grid2">${hb('gray tall2', 'data-cmd="reveal"', '直接公布', '沒人搶')}${cancel}</div>`
        : hb('blue tall', 'data-cmd="next"', '沒人搶・直接公布', '這題沒有人得分｜翻頁器「下一頁」也可以');   // S-1（Fable 審查 12-27）：倒數結束沒人按，手機也能公布
      h = `${answerBox}${sg ? stageBox(lab) : `${qbox}${box(lab, 'center')}`}${sg ? qbox : ''}<div class="grow"></div>${none}${hintLeft && b.phase === 'wait' ? '' : cancel}`;
    } else if (b.on) {
      // 搶答／選擇題：念題 → （播音樂／顯示選項）→ 開始倒數
      const ready = q.step >= (q.ready || 0);
      const stagger = choice && !ready;
      if (!ready) {
        h = `${answerBox}${stageBox()}${qbox}${stagger ? box('投影目前只有題目，選項還沒出現', 'center') : ''}${playOpen ? openBtn('蓋章「開始搶答！」後各組就能搶') : hb(`purple tall${q.qAudio && !optsVisible ? ' lbl-long' : ''}`, 'data-cmd="next"', earlyLabel, autoSub)}`;
      } else if (b.kind === 'open' && sg && q.step === 0 && q.go !== 'done') {
        h = `${answerBox}${stageBox()}${qbox}${hb('blue tall', 'data-cmd="next"', goLabel, lead('；翻頁器也可以'))}`;
      } else if (b.kind === 'open') {
        const media = q.media ? `<div class="grid2">${hb('gray tall2', 'data-cmd="mediaPlay"', '↻ 重播')}${hb('gray tall2', 'data-cmd="stopMedia"', '■ 暫停')}</div>` : '';
        const step = sg ? hb('purple tall', 'data-cmd="next"', nxLabel(''), '翻頁器「下一頁」也可以') : '';
        h = `${answerBox}${stageBox()}${qbox}${media}${step}${hb('blue tall', 'data-cmd="buzzStart"', '開放搶答', '蓋章後各組就能搶')}`;
      } else {
        const media = q.media ? `<div class="grid2">${hb('gray tall2', 'data-cmd="mediaPlay"', '↻ 重播')}${hb('gray tall2', 'data-cmd="stopMedia"', '■ 暫停')}</div>` : '';
        // 搶答取消（沒人搶）後已經走過起點：翻頁器「下一頁」改成往下一步，手機也給一顆同樣的按鈕
        const on = (!!q.orig && q.step > (q.ready || 0)) || (!!sg && !sg.race && (q.go === 'done' || q.step > (q.ready || 0)));
        const step = on ? hb('purple tall', 'data-cmd="next"', `下一步：${esc(nx || '公布答案')}`, '翻頁器「下一頁」也可以') : '';
        h = `${answerBox}${stageBox()}${qbox}${media}${step}${hb('blue tall', 'data-cmd="buzzStart"', b.kind === 'choice' || b.kind === 'order' ? startLabel : goLabel, on ? '' : choice ? allSub('；翻頁器「下一頁」也可以') : q.template === 'J' ? '歌還沒停就按：直接停歌、顯示空格' : lead('；翻頁器也可以'))}`;
      }
    } else {
      // 沒有手機連線：原本的主持方式（下一步＝公布答案，組別卡手動加分）
      const media = q.media ? `<div class="grid2">${hb('gray tall2', 'data-cmd="mediaPlay"', q.rvName != null ? '↻ 重播畫面' : q.chorus ? '↻ 副歌重播' : '↻ 重播')}${hb('gray tall2', 'data-cmd="stopMedia"', '■ 停止')}</div>` : '';
      // 第 2 下（顯示選項／內容／播放）→ 第 3 下（開始作答／開始倒數）→ 公布
      const toStart = q.flow !== 'material' && !early && !q.noStart && q.go !== 'done' && q.go !== 'busy';
      const main = playOpen ? openBtn('蓋章「開始搶答！」後播放')
        : early ? hb(`purple tall${q.qAudio && !optsVisible ? ' lbl-long' : ''}`, 'data-cmd="next"', earlyLabel, autoSub)
        : toStart ? hb('blue tall', 'data-cmd="next"', q.flow === 'all' ? startLabel : goLabel, q.flow === 'all' ? allSub() : lead())
        : hb('blue tall', `data-cmd="${nx != null ? 'next' : 'reveal'}"`, nx != null ? nxLabel('') : q.orig ? '下一步：公布答案' : '公布答案', sg && sg.race ? `有人答對：點下面那組，加 ${q.points} 分並直接公布` : `${q.type === 'order' && !q.chase ? `全對 +${q.points}${q.half ? `｜對 2 個 +${q.half}` : ''}` : `答對 ${q.chase ? '記 1 題' : `+${q.points}`}`}｜翻頁器「下一頁」也可以`);
      h = `${answerBox}${stageBox()}${qbox}${media}${main}${S.canScore ? scoreCards() : ''}`;
    }
    return h + SMALL(q);
  }
  // 排順序：各組順序（作答中）或結果（公布後）一組一列
  function orderList(o) {
    return `<div class="od-rows">${o.teams.map((t) => `<div><span style="--c:${t.color}">${esc(t.name)}</span><em>${t.seq || (t.res ? '－' : '還沒按')}${t.res ? '' : t.sent ? ' ✓' : t.len === 4 ? '（沒按送出）' : t.len ? '（按到一半）' : ''}</em>${t.res ? `<i>${t.res.label} ${t.res.counted ? '已計分' : t.res.chase ? '' : '+' + t.res.gain}</i>` : ''}</div>`).join('')}</div>`;
  }
  function buzzResult(b, staged) {
    const r = b.result; if (!r) return '';
    if (b.kind === 'order') return b.ord ? box(`<b>各組結果</b>${orderList(b.ord)}`, 'center') : '';
    if (b.kind === 'choice') {
      const names = (r.winners || []).map((i) => esc(S.teams[i].name)).join('、');
      return box(`<b>答對的組：</b>${names || '沒有人答對'}`, 'center');
    }
    return box(r.win >= 0 ? `<b>${esc(S.teams[r.win].name)}</b> 答對${S.q && S.q.counted ? '' : '，已加分'}` : staged ? '沒人答對，這題沒有人得分' : '全部答錯，這題沒有人得分', 'center');
  }

  /* ---------- 團存檔（F-09）：選存檔、新增（手機打字命名）、換存檔；⋯＝改名、清紀錄、刪除（按兩次）。匯出、匯入在電腦做 ---------- */
  let sv = { v: 'list', id: '', armed: '' };
  const AUD = { kids: ['有小朋友', '兒童不宜的題目不出'], elder: ['有長輩', '音樂關優先排老歌'] };
  const audTag = () => (S.save && AUD[S.save.aud] ? `<i class="aud-tag">${AUD[S.save.aud][0]}</i>` : '');
  const audRow = () => (S.save ? `<div class="count-row aud-row"><span>對象</span>${[['', '一般'], ['kids', '有小朋友'], ['elder', '有長輩']].map(([v, name]) => `<button type="button" class="${(S.save.aud || '') === v ? 'on' : ''}" data-cmd="aud" data-arg="${v}">${name}</button>`).join('')}</div>` : '');
  const saveBar = () => (S.save ? `<div class="svbar"><span>目前存檔　<b>${esc(S.save.name)}</b>${audTag()}</span><button type="button" data-cmd="saveSwitch">換存檔</button></div>` : '');
  function pageSaves() {
    const d = S.saves || { list: [] }, one = d.list.find((s) => s.id === sv.id);
    const back = `<div class="grow"></div>${hb('gray s', 'data-sv="list"', '← 返回')}`;
    if (sv.v === 'new' || (sv.v === 'rename' && one)) {
      return `<div class="lab">${one ? '改成什麼名字？' : '這群人叫什麼名字？'}</div>
        <input class="sv-name" id="sv-name" maxlength="16" autocomplete="off" enterkeyhint="done" aria-label="存檔名稱" value="${one ? esc(one.name) : ''}">
        ${hb('blue tall', 'data-sv="ok"', one ? '儲存' : '建立並開始', one ? '' : '新存檔從 0 開始，所有關卡都可以玩')}${back}`;
    }
    if (sv.v === 'one' && one) {
      const del = sv.armed === 'delete', clr = sv.armed === 'clear';
      return `<div class="lab">${esc(one.name)}：${one.last === "還沒玩過" ? one.last : `上次玩 ${one.last}`}${one.left == null ? '' : `｜玩過 ${one.played} 關`}</div>
        ${hb('blue tall2', `data-save="${esc(one.id)}"`, '用這個存檔')}
        ${hb('gray tall2', 'data-sv="rename"', '改名')}
        ${hb(clr ? 'red tall2' : 'gray tall2', 'data-sv="clear"', clr ? '再按一次清掉紀錄' : '清紀錄', '清之前自動備份，可以復原一次')}
        ${hb(del ? 'red tall2' : 'gray tall2', 'data-sv="delete"', del ? '再按一次刪除' : '刪除', '刪之前自動備份，可以復原一次')}${back}`;
    }
    const row = (s) => `<div class="svm">${hb(s.id === d.current || (!d.current && d.list[d.sel] === s) ? 'blue' : 'gray', `data-save="${esc(s.id)}"`, esc(s.name), s.left == null ? '讀取中…' : `${s.last === "還沒玩過" ? s.last : `上次玩 ${s.last}`}｜玩過 ${s.played} 關<br>還有 ${s.left} 關沒玩${s.warn ? `<br>⚠ ${s.warn}` : ''}`)}<button type="button" class="hb gray more" data-sv="one" data-id="${esc(s.id)}" aria-label="管理 ${esc(s.name)}">⋯</button></div>`;
    const u = d.undo;
    return `<div class="lab">這次是哪一群人？（投影幕同步顯示）</div>
      <div class="list">${d.list.map(row).join('')}</div>
      ${hb('purple tall2', 'data-sv="new"', '＋ 新增存檔', '用手機打字輸入名稱')}
      ${u ? hb('gray s', 'data-cmd="saveUndo"', `↶ 復原${u.type === 'delete' ? '刪除' : '清紀錄'}「${esc(u.name)}」`) : ''}
      ${d.back ? hb('gray s', 'data-cmd="saveBack"', '← 返回') : ''}
      <p class="hint">匯出／匯入存檔請在電腦上操作</p>${moreBtn()}`;
  }
  function savesTap(b) {
    const k = b.dataset.sv;
    if (k === 'ok') {
      const name = (($('#sv-name') || {}).value || '').trim();
      if (!name) return toast('請輸入名稱');
      if (sv.v === 'rename') { send('saveRename', { id: sv.id, name }); sv = { v: 'list', id: '', armed: '' }; } else send('saveNew', { name });
      return render();
    }
    if (k === 'clear' || k === 'delete') {
      if (sv.armed !== k) { sv.armed = k; return render(); }
      send(k === 'clear' ? 'saveClear' : 'saveDelete', { id: sv.id });
      sv = { v: 'list', id: '', armed: '' }; return render();
    }
    sv = k === 'one' ? { v: 'one', id: b.dataset.id, armed: '' } : k === 'rename' ? { v: 'rename', id: sv.id, armed: '' } : { v: k, id: '', armed: '' };
    render(); window.scrollTo(0, 0); $('#host').scrollTop = 0;
    const inp = $('#sv-name'); if (inp) inp.focus();
  }

  /* ---------- 其他頁面 ---------- */
  const roundBtn = (r, k) => hb(`${r.done ? 'gray' : 'blue'}${r.next ? ' nextr' : ''} rnd`, `data-play="${esc(r.key)}"${r.done ? ' disabled' : ''}`, `關卡 ${r.no || k + 1}${r.music ? ' 🎵' : ''}`, `${esc(r.name)}${r.done ? '｜✓' : ''}`);
  function pageOther(b) {
    const s = S.screen;
    if (s === 'saves') return pageSaves();
    if (s === 'title') return `${saveBar()}<div class="center-col">${hb('blue huge', 'data-cmd="next"', '進入遊戲', '翻頁器「下一頁」也可以')}${S.canBack ? hb('gray big2', 'data-cmd="backGame"', '選下一關', '分數保留，回到選題組或選關卡') : ''}${S.canResume ? hb('gray big2', 'data-cmd="resume"', '回到上次停的畫面', '接著上次那裡繼續玩') : ''}</div>`;
    if (s === 'pick') return pagePick();
    if (s === 'teams') return pageTeams(b);
    if (s === 'loading') return `${preloadLine()}<p class="hint">載入完成會自動進入下一步</p><div class="grow"></div>${hb('blue tall', 'data-cmd="next"', '直接開始 →')}`;
    if (s === 'menu') return pageMenu();
    if (s === 'result' || s === 'rest') return pageEnd(s);
    if (s === 'ranking') return `<div class="rows">${rankRows()}</div><div class="grow"></div>${S.rank.step >= S.rank.n ? hb('gray tall', 'data-cmd="menu"', '回到選單', '全部揭曉完畢 🎉') : hb('blue tall', 'data-cmd="next"', '揭曉下一名 →', `已揭曉 ${S.rank.step} / ${S.rank.n} 名（從最後一名開始）`)}${moreBtn()}`;
    if (s === 'intro' && S.chase && ['near', 'off', 'on'].includes(S.chase.kind) && !S.chase.settled) return viewChase() + '<div class="grow"></div>' + hb('blue tall', 'data-cmd="next"', S.chase.kind === 'on' ? (S.chase.pub ? '開始第 1 題 →' : '公布追分 →') : '開始第一題 →', '') + moreBtn();
    if (s === 'chaseend' && S.chase && S.chase.kind === 'on' && !S.chase.settled) return viewChaseEnd() + '<div class="grow"></div>' + hb('blue tall', 'data-cmd="next"', '確認加分 →', '才會寫進總分｜↶ 可復原整關追分') + moreBtn();
    // 一般過場：說明＋一個大按鈕
    let info = '', label = '下一步 →', sub = '翻頁器「下一頁」也可以';
    if (s === 'intro') { const r = S.round; info = r && r.demo ? note('示範關・練習計分，進入遊戲後歸零', `示範 ${(S.demoSteps || []).length} 題，熟悉作答方式`) : note(`投影在關卡片頭`, r ? `作答方式：${esc(r.mode)}` : ''); label = r && r.demo ? '開始示範題 →' : '開始第一題 →'; sub = r ? `${esc(S.theme)}｜${S.setN} 題｜${esc(r.mode)}｜${esc(r.scoring)}` : sub; }
    else if (s === 'gap' && S.gap) { info = note('投影在過場卡（說明答題方式）', ''); label = `開始這 ${S.gap.n} 題 →`; sub = `${esc(S.gap.name)}${S.gap.how ? `｜${esc(S.gap.how)}` : ''}`; }
    else if (s === 'material' && S.mat) { info = note(`投影${S.mat.kind === 'video' || S.mat.kind === 'audio' ? '正在播放' : '顯示'}素材`, esc(S.mat.label)); label = '進入第 1 題 →'; sub = `${esc(S.mat.label)}｜共 ${S.mat.n} 題`; if (S.mat.kind === 'video' || S.mat.kind === 'audio') info += hb('gray', 'data-cmd="matReplay"', '↺ 重播素材'); }
    else if (s === 'setend' && S.mat) { info = note(S.mat.bgm ? '這個系列結束' : '這組素材結束', `${esc(S.mat.label)}｜${S.mat.n} 題完成（小結不計分）`); label = S.mat.last ? '本關結算 →' : '下一題 →'; sub = ''; }
    else info = note(esc(SCREEN[s] || s), '');
    if (s === 'intro' && audTag()) info += `<p class="hint">${audTag()} ${AUD[S.save.aud][1]}</p>`;
    return `${info}<div class="grow"></div>${hb('blue tall', 'data-cmd="next"', label, sub)}${moreBtn()}`;
  }
  const moreBtn = () => `<div class="small one"><button type="button" id="btn-more"><i>⚙</i>更多</button></div>`;

  function pagePick() {
    const levels = (list, attr) => `<div class="grid2">${list.map((r, k) => hb(`${r.done ? 'gray' : 'blue'} rnd`, `${attr(r)}${r.done ? ' disabled' : ''}`, `關卡 ${k + 1}${r.music ? ' 🎵' : ''}`, `${esc(r.name)}${r.tag ? `｜${esc(r.tag)}` : ''}${!r.done && r.desc ? `｜${esc(r.desc)}` : ''}`)).join('')}</div>`;
    const back = `<div class="grow"></div>${hb('gray s', 'data-pv="home"', '← 返回')}`;
    const gs = S.groups || [], cats = S.cats || [];
    const g = pv.v === 'group' && gs[+pv.id], c = pv.v === 'cat' && cats.find((x) => x.name === pv.id);
    const who = S.save ? S.save.name : '';
    const doneText = (r) => (r.done ? `${who}玩過` : r.again || S.replaying ? '重玩' : r.sub ? '遞補' : '');
    const marked = (r) => Object.assign({}, r, { tag: doneText(r) });
    if (g) return `<div class="lab">${esc(g.name)}：點一關從那一關開始</div>${levels(g.rounds.map(marked), (r) => `data-gfrom="${esc(r.key)}" data-gi="${g.i}"`)}${back}`;
    if (c) return `<div class="lab">${esc(c.name)}：點一關就開始（灰色＝玩過）</div>${levels(c.rounds.map(marked), (r) => `data-single="${esc(r.key)}"`)}${back}`;
    const pair = (title, sub, a, z) => `<div class="pkrow"><div class="pkt"><b>${title}</b><small>${sub}</small></div><div class="grid2">${a}${z}</div></div>`;
    const spent = S.spent ? `${note('這團全部玩過了', '紀錄不會自動清掉')}${hb('purple s', 'data-cmd="replayOld"', '重玩最久以前玩過的')}` : S.replaying ? note('重玩中', '依上次玩的日期，由舊到新遞補') : '';
    return `${saveBar()}${spent}<div class="list">${gs.map((x) => pair(esc(x.name), `${x.tag ? `<em>${esc(x.tag)}</em>　` : ''}${esc(x.outline)}`,
        hb('blue s', `data-group="${x.i}"${x.full ? ' disabled' : ''}`, '▶ 開始遊戲'), hb('gray s', `data-pv="group" data-id="${x.i}"${x.full ? ' disabled' : ''}`, '展開'))).join('')}</div>
      <div class="lab">單玩一關</div><div class="list">${cats.map((x) => pair(esc(x.name), `剩 ${x.left}／${x.n} 關`,
        hb('violet s', `data-random="${esc(x.name)}"${x.left ? '' : ' disabled'}`, '🎲 隨機開始'), hb('gray s', `data-pv="cat" data-id="${esc(x.name)}"`, '選擇關卡'))).join('')}</div>
      ${S.started ? '' : hb('gray s', 'data-cmd="prev"', '← 回分組')}${preloadLine()}${moreBtn()}`;
  }
  function pageTeams(b) {
    const n = S.teams.length, conn = b.conn || [];
    return `${box(S.phoneTeams ? `已連線 ${S.phoneTeams} 支手機，自動分成 ${n} 組` : '投影幕正在秀 QR code，各組掃描加入')}
      ${S.phoneTeams ? '' : `<div class="count-row">${[2, 3, 4, 5, 6].map((k) => `<button type="button" class="${k === n ? 'on' : ''}" data-tcount="${k}">${k} 組</button>`).join('')}</div>`}
      ${audRow()}
      <div class="list tn-list${n > 4 ? ' many' : ''}">${S.teams.map((t, i) => `<div class="tn" style="${tcolor(t)}"><input class="tn-in" data-ti="${i}" maxlength="10" aria-label="第 ${i + 1} 組組名" enterkeyhint="done"><span class="cs ${conn[i] ? 'ok' : ''}">${t.score ? `${t.score} 分｜` : ''}${conn[i] ? '✓ 已連線' : '等待中…'}</span><button type="button" data-trand="${i}">🎲</button></div>`).join('')}</div>
      <div class="grid2">${hb('gray s', 'data-cmd="teamRandAll"', '🎲 全部隨機取名')}${S.started ? hb('purple s', 'data-cmd="backGame"', '回到比賽') : S.demoOK ? hb('purple s', 'data-cmd="teamDemo"', '試玩示範關') : ''}</div>
      ${hb('gray s', 'data-cmd="showQR"', S.qrOn ? '▦ 收起 QR' : '▦ 秀大 QR')}${preloadLine()}
      <div class="grow"></div>${hb('blue tall2', 'data-cmd="next"', '進入遊戲', `${n} 組｜分數${S.started ? '歸零重新' : '從 0 '}開始`)}`;
  }
  function pageMenu() {
    const rs = S.rounds || [];
    if (!rs.length) return `<div class="list">${S.themes.map((t) => hb('blue', `data-play="${t.key}"`, esc(t.name))).join('')}</div>`;
    return `<div class="lab">${S.group ? `<b>${esc(S.group.name)}</b>｜` : ''}照順序玩，也可以點任一關直接開始（灰色＝已玩）</div><div class="grid2">${rs.map(roundBtn).join('')}</div><div class="grow"></div>${hb('gray s', 'data-cmd="pickEdit"', '← 選題組或選關卡')}${moreBtn()}`;
  }
  function rankRows() {
    const order = S.teams.map((t, i) => ({ t, i })).sort((a, b) => b.t.score - a.t.score);
    let place = 0, last = null; order.forEach((r, k) => { if (r.t.score !== last) { place = k + 1; last = r.t.score; } r.place = place; });
    const n = order.length, shown = S.rank.step;
    return order.map((r, k) => `<div class="li${k >= n - shown ? ' in' : ''}" style="${tcolor(r.t)}">${r.place}　${esc(r.t.name)} <span>${r.t.score}${k >= n - shown ? '' : k === n - shown - 1 ? '｜下一個揭曉' : '｜未揭曉'}</span></div>`).join('');
  }
  function pageEnd(s) {
    const e = S.end, rest = s === 'rest';
    let rows = '';
    if (e) rows = e.rows.map((x) => `<div class="li" style="--c:${x.color}">${esc(x.name)} <span>本關 ${x.got > 0 ? '+' : ''}${x.got}｜${e.last ? '總分保密' : `總分 ${x.total}`}</span></div>`).join('');
    else { const g = S.gain || S.teams.map(() => 0); rows = S.teams.map((t, i) => ({ t, g: g[i] })).sort((a, b) => b.g - a.g).map((r) => `<div class="li" style="${tcolor(r.t)}">${esc(r.t.name)} <span>本關 ${r.g > 0 ? '+' : ''}${r.g}｜總分 ${r.t.score}</span></div>`).join(''); }
    const hl = e && e.hl && e.hl.length ? `<div class="box hl">${e.hl.map((x) => `<div>${x.icon} ${x.label ? esc(x.label) + '：' : ''}${esc(x.text)}</div>`).join('')}</div>` : '';
    let main;
    if (S.quick) { const c = (S.cats || []).find((x) => x.name === S.quick); main = hb('blue tall2', 'data-cmd="quickHome"', '回選題組或選關卡 →') + (c && c.left ? hb('gray s', `data-random="${esc(S.quick)}"`, '🎲 再隨機一關', esc(S.quick)) : ''); }
    else if (e) { const nx = e.next; main = nx ? hb('blue tall2', 'data-cmd="next"', `下一關：第 ${nx.no} 關 →`, `${esc(nx.name)}｜${esc(nx.mode)}`) : hb('blue tall2', 'data-cmd="next"', '🏆 揭曉最終排名 →', `${e.total} 關全部完成`); }
    else main = hb('blue tall2', 'data-cmd="next"', '回到選單 →', '接著玩下一關');
    return `${rest ? '<p class="demo-note">☕ 投影正在顯示休息卡</p>' : ''}${hl}<div class="list">${rows}</div><div class="grow"></div>${main}<div class="grid2">${hb('gray s', 'data-cmd="scores"', '投影排名')}${e ? hb('gray s', 'data-cmd="rest"', rest ? '↩ 回到結算' : '☕ 休息一下') : hb('gray s', 'data-cmd="menu"', '回選關卡')}</div>${e ? hb('gray s', 'data-cmd="menu"', '回選關卡') : ''}`;
  }
  const chaseWatch = (c) => (c.watch.length ? `<p class="hint">觀戰：${c.watch.map((u) => `<b style="color:${u.color}">${esc(u.name)}</b>（${u.score} 分）`).join('、')}</p>` : '');
  function viewChase() {
    const c = S.chase;
    if (c.kind === 'near') return note('分數接近，照一般關卡玩', '沒有組別跟第一名差超過 5 分，這關不追分');
    if (c.kind === 'off') return note('已選擇不追分', '這關照一般關卡玩');
    const per = `目標 ${c.target} 分｜${c.why}｜關卡結束一次加分，小數無條件捨去`;
    const rows = c.up.map((u) => `<div class="li" style="--c:${u.color}"><b>${u.i + 1}　${esc(u.name)}</b> <span>${u.score} 分｜全對可到 ${c.reach} 分</span></div>`).join('');
    return `${note(`第 6 關追分｜${c.pub ? '已公布，按下面開始第 1 題' : '上場組如下，確認後按「公布」'}`, per)}<div class="list">${rows}</div>${chaseWatch(c)}`;
  }
  function viewChaseEnd() {
    const c = S.chase, d = c.deltas || [];
    const rows = c.up.map((u) => ({ t: S.teams[u.i], u, d: d[u.i] || 0 }));
    return `${note('追分結算', `加分＝（目標 ${c.target} − 開場分數）× 答對題數 ÷ ${c.n}，小數無條件捨去｜按「確認加分」才會寫進總分；↶ 可以一次復原整關追分`)}<div class="list">${rows.map((x) => `<div class="li" style="${tcolor(x.t)}"><b>${esc(x.t.name)}</b> <span>答對 ${x.u.c} 題 → ${x.d > 0 ? '+' : ''}${x.d} 分｜${x.t.score} → ${x.t.score + x.d}</span></div>`).join('')}</div>`;
  }

  /* ---------- ⚙ 更多（很少用的功能） ---------- */
  function setMore(on) {
    $('#sheet').hidden = !on; $('#scrim').hidden = !on; document.body.classList.toggle('sheet-open', on);
    if (!on) $('#jumplist').hidden = true;
    if (on && S) renderSheet();
  }
  function renderSheet() {
    if (!S || $('#sheet').hidden) return;
    const tg = (id, on) => $(id).classList.toggle('on', !!on);
    setHTML($('#adj'), S.teams.map((t, i) => `<div class="adjr" style="${tcolor(t)}"><span>${esc(t.name)}<small>總分 ${t.score}</small></span><button type="button" data-score="${i}" data-sign="-1">−</button><button type="button" data-score="${i}" data-sign="1">＋</button></div>`).join(''));
    const u = $('#btn-undo'), l = S.last && S.teams[S.last.team];
    u.disabled = !S.canUndo; u.textContent = S.canUndo && l ? `↶ 復原 ${l.name} ${S.last.cq ? (S.last.delta > 0 ? '答對' : '取消答對') : `${S.last.delta > 0 ? '+' : ''}${S.last.delta || ''}`}` : '↶ 復原';
    tg('#btn-black', S.blackout); $('#btn-black').textContent = `⬛ 黑畫面：${S.blackout ? '開' : '關'}`;
    tg('#btn-scores', S.scoresFull); tg('#btn-sb', S.scorebar); tg('#btn-qr', S.qrOn);
    $('#btn-snd').textContent = S.sound !== false ? '🔊 音效：開' : '🔇 音效：關';
    const tm = S.timer || {}, tOn = !!(S.q && tm.on && !S.q.revealed);
    $('#btn-tps').hidden = !tOn; $('#btn-trs').hidden = !tOn; $('#btn-tend').hidden = !tOn;
    $('#btn-tps').textContent = tm.running ? '⏸ 暫停倒數' : tm.done ? '▶ 再倒數一次' : '▶ 開始／繼續倒數';
    $('#btn-tend').disabled = !tm.running && (tm.done || !tm.left);
    $('#btn-bzc').hidden = !(S.buzz && S.buzz.phase && !['idle', 'done'].includes(S.buzz.phase));
    $('#btn-chase').hidden = !(S.screen === 'intro' && S.chase && S.chase.kind === 'on' && !S.chase.settled);
    $('#btn-jump').hidden = !S.jump;
    if (!S.jump) $('#jumplist').hidden = true;
    setHTML($('#jumplist'), (S.jump || []).map((x) => `<button type="button" class="jumpi${x.cur ? ' cur' : ''}${x.done ? ' done' : ''}" data-cmd="jump" data-arg="${x.n}"><b>第 ${x.n} 題</b><span>${esc(x.t)}</span>${x.cur ? '<em>目前</em>' : ''}${x.done ? '<em class="d">已公布</em>' : ''}</button>`).join(''));
    $('#btn-pickedit').hidden = S.screen !== 'menu'; $('#btn-regroup').hidden = !['pick', 'menu', 'result', 'rest'].includes(S.screen); $('#btn-rest').hidden = !(S.end && ['result', 'rest'].includes(S.screen));
    const b = S.buzz || { conn: [] };
    const cb = $('#connbox'); if (!cb.hidden) cb.innerHTML = S.teams.map((t, i) => `<div class="li" style="${tcolor(t)}">${esc(t.name)} <span>${b.conn[i] ? '✓ 手機已連線' : '尚未連線'}</span></div>`).join('');
    renderDisp();
  }
  function renderDisp() {
    const d = S.display; if (!d) return;
    setHTML($('#d-modes'), Q.MODES.map(([k, n]) => `<button type="button" class="${d.mode === k ? 'on' : ''}" data-mode="${k}">${n}</button>`).join(''));
    $('#d-custom-row').hidden = d.mode !== 'custom';
    setHTML($('#d-swatches'), Q.CUSTOM_COLORS.map(([h, n]) => `<button type="button" class="${d.custom === h ? 'on' : ''}" data-swatch="${h}" style="--sw:${h}"><i></i>${n}</button>`).join(''));
    const [bl, bh] = Q.brightRange(d), br = $('#d-bright');
    br.min = bl; br.max = bh; br.disabled = bl === bh;
    $('#d-bright-r').textContent = bl === bh ? '（高對比不調整）' : `（${bl}～+${bh}）`;
    const set = (id, v) => { const el = $(id); if (document.activeElement !== el) el.value = v; };
    set('#d-bright', d.bright); set('#d-fs', d.fs); set('#d-margin', d.margin);
    $('#d-decor').checked = d.decor; $('#d-decor').disabled = d.mode === 'contrast';
    $('#d-bright-v').textContent = (d.bright > 0 ? '+' : '') + d.bright; $('#d-fs-v').textContent = d.fs + '%'; $('#d-margin-v').textContent = d.margin + '%';
  }
  $('#btn-jump').addEventListener('click', () => { const l = $('#jumplist'); l.hidden = !l.hidden; });
  $('#btn-conn').addEventListener('click', () => { const cb = $('#connbox'); cb.hidden = !cb.hidden; renderSheet(); });
  $('#btn-close').addEventListener('click', () => setMore(false));
  $('#btn-close2').addEventListener('click', () => setMore(false));
  $('#scrim').addEventListener('click', () => setMore(false));

  /* ⚙ 更多最下面：版本狀態（和投影右上角小標籤同一段文字） */
  let updBusy = false;
  const pollUpd = () => {
    if (updBusy || $('#sheet').hidden) return;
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

  document.addEventListener('input', (e) => {
    const k = e.target.dataset.disp;
    if (k) { const v = k === 'decor' ? e.target.checked : k === 'custom' ? e.target.value : Number(e.target.value); return send('display', { [k]: v }); }
    if (e.target.dataset.ti != null) { // 組名：打字停 0.3 秒再送出
      const inp = e.target; inp._dirty = true; clearTimeout(inp._t);
      inp._t = setTimeout(() => { inp._dirty = false; send('teamName', { i: +inp.dataset.ti, name: inp.value }); }, 300);
    }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.dataset && e.target.dataset.ti != null) e.target.blur(); }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing && e.target.id === 'sv-name') { const b = document.querySelector('#host [data-sv="ok"]'); if (b) b.click(); } });

  /* ---------- 確認對話框（回選單、最終排名） ---------- */
  let cfAct = null;
  const ASK = {
    menu: () => (['q', 'intro', 'gap', 'material', 'setend'].includes(S && S.screen) ? { t: '回到選單？', p: S.round && S.round.demo ? '示範關的分數會歸零。' : '這一關已經加的分數會保留。', ok: '回到選單' } : null),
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
  $('#cf-ok').addEventListener('click', () => { const k = cfAct; cfClose(); setMore(false); if (k) send(k); });
  $('#confirm').addEventListener('click', (e) => { if (e.target.id === 'confirm') cfClose(); });

  /* ---------- 按鈕 ---------- */
  const vib = (p) => { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) {} };
  let revealAt = 0;
  document.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    b.classList.remove('hit'); void b.offsetWidth; b.classList.add('hit'); setTimeout(() => b.classList.remove('hit'), 260);
    vib(12);
  });
  document.addEventListener('contextmenu', (e) => { if (e.target.closest('.hb')) e.preventDefault(); });
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || b.closest('#confirm') || b.disabled) return;
    if (b.id === 'btn-more') return setMore(true);
    const d = b.dataset;
    if (d.guard != null && b.dataset.cmd === 'next') { if (Date.now() - revealAt < 800) return; revealAt = Date.now(); }
    if (d.mode) return send('display', { mode: d.mode });
    if (d.swatch) return send('display', { custom: d.swatch });
    if (d.sv) return savesTap(b);
    if (d.save) return send('saveSelect', { id: d.save });
    if (d.pv) { pv = { v: d.pv, id: d.id || '' }; $('#host').scrollTop = 0; return render(); }
    if (d.gfrom) return send('groupFrom', { i: +d.gi, key: d.gfrom });
    if (d.single) return send('single', d.single);
    if (d.random) return send('random', d.random);
    if (d.ask) return ask(d.ask);
    if (d.cmd) { if (b.closest('#sheet') && !['undo', 'scores', 'sound', 'blackout', 'scorebar', 'timerPause', 'showQR'].includes(d.cmd)) setMore(false); return send(d.cmd, d.arg); }
    if (d.score != null) return send('score', { team: +d.score, sign: +d.sign, manual: !!b.closest('#adj'), half: !!d.half });   // ⚙ 手動改分：重出的已計分題也可以加
    if (d.play) return send('play', d.play);
    if (d.group != null) return send('group', +d.group);
    if (d.tcount) return send('teamCount', +d.tcount);
    if (d.trand != null) return send('teamRand', +d.trand);
  });
  document.addEventListener('touchstart', () => {}, { passive: true });
  document.addEventListener('keydown', (e) => {
    if (e.target.closest('input, select, textarea')) return;
    if (!$('#confirm').hidden) { if (e.key === 'Escape') cfClose(); return; }
    if (e.key === 'Escape' && !$('#sheet').hidden) return setMore(false);
    const digit = /^(?:Digit|Numpad)([1-6])$/.exec(e.code);
    if (digit) { e.preventDefault(); return send('score', { team: +digit[1] - 1, sign: e.shiftKey ? -1 : 1 }); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); return send('undo'); }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    // 翻頁器的「下一頁」通常送 PageDown 或 →：都是「下一步」
    const map = { ArrowRight: 'next', PageDown: 'next', ' ': 'next', Enter: 'next', ArrowDown: 'next', ArrowLeft: 'prev', PageUp: 'prev', ArrowUp: 'prev' };
    if (map[e.key]) { e.preventDefault(); return send(map[e.key]); }
    const key = e.key.toLowerCase();
    if (key === 'q') return ask('menu');
    if (key === 'n') return send('chaseSkip');
    const matR = S && (S.screen === 'material' || (S.q && S.q.set && !S.q.set.bgm));
    if (key === 't' && e.shiftKey) return send('timerEnd');
    const k = { z: 'undo', s: 'scores', c: 'scorebar', m: 'sound', t: 'timerPause', r: matR ? 'matReplay' : 'timerRestart', b: 'blackout', '.': 'blackout', w: 'rest', i: 'tip', l: 'replay', g: 'bgmToggle', k: 'bgmLevel' }[key];
    if (k) send(k);
  });
})();
