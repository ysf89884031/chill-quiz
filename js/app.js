/* CHILL 益智問答：投影主畫面
   流程（2026-12-25 老大加團存檔）：saves（先選這群人的存檔）→ title → teams（分組與組名；可試玩示範關，玩完分數歸零）→ pick（選題組或選關卡，同一頁；展開／選擇關卡另開一頁）
         → 題組：（loading）→ intro → q … → result → 依序下一關 … → ranking；單玩一關：intro → q … → result → pick
   題組＝示範關（可選）＋ 10 個正式關卡；示範關不算在 10 關裡（2026-12-03 老大）。Q 鍵回選單可以跳關。 */
(function () {
  const Q = window.QUIZ;
  const $ = (s, el) => (el || document).querySelector(s);
  const esc = Q.esc, pad = Q.pad;
  Q.setupTopics(); // 專題（依標籤跨主題收題目）
  const TEAM_COLORS = ['#FF6B6B', '#FFB443', '#3DD6C6', '#5B8CFF', 'var(--team5)', '#8BE36B'];   // var(--…)：深淺色不同，定義在 css（app、team、presenter）
  const realColor = (c) => (c.startsWith('var(') ? getComputedStyle(document.documentElement).getPropertyValue(c.slice(4, -1)).trim() : c);   // canvas 不吃 var()
  const themeGlow = (t) => (t.key === 'cold' ? `var(--glow-cold, ${t.colors.glow})` : t.colors.glow);   // 冷知識在淺色系改用所選底色的光暈（--glow-cold 由 applyTheme 寫入）
  const GENERIC_NAMES = ['答題特攻隊', '一題都不能錯', '搶答快手', '腦力全開', '分數收割機', '佛系答題', '神隊友', '冠軍預定', '靈感大爆發', '亂猜也會中'];

  /* ---------- 狀態 ---------- */
  const fresh = () => ({ screen: 'title', teams: [], set: null, qi: 0, step: 0, roundStart: null, roundRank: null, endKey: '', endLines: null, rankStep: 0, history: [], chase: null, chaseDone: false, started: false, regroup: null, pending: {}, roundPicks: {}, picked: [], demoDone: false, done: {}, finished: {}, orderRes: {}, lock: '', group: '', groupName: '', groupDesc: '', groupRounds: [], auto: null, pickView: 'cards', pickSel: 0, pickGroup: 0, pickCat: '', listSel: 0, startKey: '', startCat: '', quick: '', sid: Date.now().toString(36), saveId: '', plans: {}, replay: {}, replaySince: '', nobgm: {} });   // pickView＝cards｜group（題組展開頁）｜theme（主題關卡列表頁）；quick＝單玩一關時的主題名稱
  let G = fresh();
  let saved = Q.load('game', null);
  const liveGame = (s) => !!(s && s.teams && s.teams.length && (s.started || s.screen !== 'title'));   // 存檔裡有進行中的比賽
  // 續玩用哪一份：待命中的頁面不寫存檔，存檔裡若有比賽就是最新的（可能在這頁開啟後又打了幾題）
  const latest = () => { const s = Q.load('game', null); return liveGame(s) ? s : saved; };
  let settings = Q.getSettings();
  let blackout = false, scoresFull = false, overlay = null, sbForce = false;
  let tipN = 0, tipOut = []; // 本題已用的提示次數、提示刪去的選項
  let updateReady = false, offline = { text: '檢查離線狀態中…', ok: false };
  const T = { total: 0, left: 0, running: false, done: false, last: 0, lastSec: null, raf: 0 };
  let B = null, qrOn = false;   // F-12 手機搶答：B＝目前這題的搶答／作答進度；qrOn＝投影正在秀大 QR code
  const conn = {};               // 各組手機連線：組別序號 → { cid, last }

  const GALLERY = !!window.QUIZ_GALLERY;
  // 預覽模式（題庫編輯頁的「實際畫面」）：index.html?preview=題號，只顯示這一題，不存狀態、不計使用紀錄、不出聲
  // 整關試播（編輯頁「▶ 整關試播」）：index.html?preview=round:關卡key，照真的比賽播完這一關（過場卡、系列主題曲、小結、結算），
  // 一樣不存狀態、不計使用紀錄與評價、不連手機；但有聲音（2026-12-03 老大）
  const PREVIEW = new URLSearchParams(location.search).get('preview');
  const PREVIEW_ROUND = PREVIEW && PREVIEW.startsWith('round:') ? PREVIEW.slice(6) : '';   // 整關試播的關卡 key
  const PREVIEW_Q = !!PREVIEW && !PREVIEW_ROUND;   // 單題預覽
  let galleryFlow = null;
  // 這一頁能不能當投影頁：probe 剛開、在等別頁回應｜waiting 待命（沒人回應，等第一個動作）｜main 主控｜standby 停用（規則在下面「多開投影頁」）；預覽、版型展示不參加
  let role = PREVIEW || GALLERY ? 'main' : 'probe';
  const setRole = (r) => { role = r; const el = document.getElementById('stage'); if (el) el.dataset.role = r; };
  setRole(role);
  /* 團存檔（js/saves.js）：SID＝目前用的存檔；開頁一律先選存檔（畫面 saves），選了才進開始頁 */
  const Saves = Q.saves;
  let SID = '';
  const saveCur = () => (SID ? Saves.get(SID) : null);
  const sameSave = (s) => !s.saveId || s.saveId === SID;   // 進行中的比賽屬於目前這個存檔
  const persist = () => {
    if (GALLERY || PREVIEW || role !== 'main') return;
    if (SID) G.saveId = SID;
    // 開始頁、選存檔頁的空狀態不要蓋掉還能「繼續上次的比賽」的那一份
    if (['title', 'saves'].includes(G.screen) && !liveGame(G) && liveGame(Q.load('game', null))) return;
    Q.save('game', G);
  };
  const theme = () => (G.set ? Q.themes[G.set.theme] : null);
  const eff = () => Q.effective(G.set ? G.set.theme : null);
  // 出題中的題目：系列關卡（rounds.json series）會套用 override，回傳複本（原題不動）
  const sq = (id) => (G.set ? Q.setQ(G.set, id) : Q.findQ(id));
  const curQ = () => (G.set ? sq(G.set.ids[G.qi]) : null);
  const round = () => (G.set && G.set.round) || null;   // 目前是活動題組（bank/rounds.json）時的設定
  const isDemo = () => !!(round() && round().demo);
  // 完整的關卡資料（rounds.json；作答方式標示要看全部題目與系列 override）；找不到就用題組裡存的摘要
  const spec2 = () => !!(round() && round().spec2);   // 示範關新規格預覽（samples/demo/demo.js）才有
  const roundFull = () => { const r = round(); return r ? Q.findRound(r.key) || r : null; };

  /* ---------- 作答方式（過場卡、示範關、題目上方標示） ----------
     作答方式只有兩種（docs/名詞定義.md）：選擇題＝所有人一起回答；問答題、填空＝搶答。
     一般題目看題型（type）；音樂題與看片猜作品看玩法（play）。是非題已停用，說明保留。 */
  const MUSIC_PLAYS = ['猜歌名', '猜歌手', '歌詞填空', '空耳猜歌', '猜主題曲', '倒放猜歌', '聽片頭曲猜作品'];
  const PLAY_MODES = MUSIC_PLAYS.concat(['看片猜作品']);
  const MODES = {
    choice: ['選擇題', '所有人一起回答'],
    open: ['問答題', '搶答'],
    truefalse: ['是非題', '所有人一起回答，比出 ○（對）或 ✕（錯）'],
    order: ['排順序', '所有人一起回答，依先後排出 4 個選項的順序'],
    fill: ['填空題', '搶答'],
    猜歌名: ['猜歌名', '聽音樂，搶答歌名'],
    猜歌手: ['猜歌手', '聽音樂，搶答是誰唱的'],
    歌詞填空: ['歌詞填空', '搶答，說出空格裡的歌詞'],
    空耳猜歌: ['空耳猜歌', '看空耳歌詞，搶答原本是哪一首歌'],
    猜主題曲: ['猜主題曲', '聽音樂，搶答是哪部作品的主題曲'],
    倒放猜歌: ['倒放猜歌', '歌倒著放，搶答歌名'],
    看片猜作品: ['看片猜作品', '看片段，搶答作品名稱'],
    聽片頭曲猜作品: ['聽片頭曲猜作品', '聽片頭曲，搶答作品名稱']
  };
  const modeKey = (q) => (!q ? '' : PLAY_MODES.includes(q.play) ? q.play : q.type);
  function modeInfo(q, r) {
    const k = modeKey(q);
    let [name, how] = MODES[k] || [k, ''];
    if (r && (r.demo || r.spec2)) { if (k === 'open') name = '搶答'; else if (MUSIC_PLAYS.includes(k) && k !== '歌詞填空') name = '聽歌搶答'; }
    if (q && !PLAY_MODES.includes(q.play) && Q.bankOf(q.id) === 'brand') name = '品牌題';   // 品牌題標示主題，不標作答方式（2026-12-03 老大；作答方式寫在 how）
    return { key: k, name, how };
  }
  // 第 i 題前面要不要放過場卡：活動題組（示範題除外）的第一題；作答方式不同不再插卡（2026-12-21）
  // 素材題組整組視為一塊：組的前後一定放過場卡，組內不因答題方式不同而插過場卡
  function needsGap(i) {
    const r = round(); if (!r || r.demo || !G.set) return false;
    if (r.spec2) return false;   // 示範關（新規格預覽，2026-12-17 老大）：任何地方都不放過場卡（第 1 題前只有開場卡，作答方式換了也直接接下一題）
    if (i === 0) return false;   // 關卡標題頁之後直接進第 1 題（2026-12-23 老大：拿掉說明頁）
    const a = sq(G.set.ids[i]), b = sq(G.set.ids[i - 1]);
    if (setKey(a) || setKey(b)) return setKey(a) !== setKey(b);
    return false;   // 關卡中間作答方式換了不再插過場卡，直接接下一題（老大 2026-12-21：「這種分頁都拿掉」；開場卡、系列關卡與素材題組的說明卡保留）
  }
  function gapInfo(i) {
    const ids = G.set.ids, sb = setBlock(i);
    if (round() && round().spec2) {   // 示範關（新規格預覽）：每次作答方式換了都說明「接下來 N 題」，不看系列
      const k = modeKey(sq(ids[i])); let n = 0; while (i + n < ids.length && modeKey(sq(ids[i + n])) === k) n++;
      const mi = modeInfo(sq(ids[i]), round());
      return Object.assign(mi, { how: mi.how === mi.name ? '' : mi.how, n, from: i + 1 });   // 說明和名稱一樣（搶答／搶答）就不重複
    }
    if (sb && sb.bgm && !bgmLate(sb)) return { key: 'set', set: true, bgm: true, name: '系列關卡', how: `先聽主題曲猜作品，接下來 ${sb.n} 題都跟這部作品有關；選擇題所有人一起回答、問答題搶答`, n: sb.n, from: i + 1, label: sb.label, caption: '' };   // 曲名不先公布（第 1 題要猜）
    if (sb && sb.ser) return { key: 'set', set: true, name: '系列關卡', how: `接下來 ${sb.n} 題是同一個系列；選擇題所有人一起回答、問答題搶答`, n: sb.n, from: i + 1, label: sb.label, caption: '' };   // 沒有背景音樂、或第 1 題自己有影音（主題曲第 2 題起才播）的系列
    if (sb) return { key: 'set', set: true, name: '素材題組', how: `先看素材，${sb.n} 題都跟它有關，每題依難度給分`, n: sb.n, from: i + 1, label: sb.label, caption: sb.mat.caption || '' };
    // 中間換作答方式不再插卡（2026-12-21），所以這張卡涵蓋到下一個素材題組／系列為止；有幾種作答方式就一起列出
    let n = 0; const infos = [];
    while (i + n < ids.length && !setKey(sq(ids[i + n]))) { const mi = modeInfo(sq(ids[i + n]), round()); if (!infos.some((x) => x.key === mi.key)) infos.push(mi); n++; }
    if (infos.length < 2) return Object.assign(modeInfo(sq(ids[i]), round()), { n, from: i + 1 });
    return { key: infos[0].key, multi: true, name: infos.map((x) => x.name).join('、'), how: infos.map((x) => `${x.name}：${x.how}`).join('；'), n, from: i + 1 };
  }

  /* ---------- 素材題組（set／setIndex／material）：素材畫面 → 同組題目（角落素材縮圖可重播）→ 小結 ---------- */
  const setKey = (q) => (q && q.set ? String(q.set) : '');
  // 第 i 題所在的素材組：起訖位置、第幾題、素材 A／B…（依本關出現順序）
  function setBlock(i) {
    if (!G.set) return null;
    const ids = G.set.ids, q = sq(ids[i]), k = setKey(q); if (!k) return null;
    let a = i, b = i;
    while (a > 0 && setKey(sq(ids[a - 1])) === k) a--;
    while (b < ids.length - 1 && setKey(sq(ids[b + 1])) === k) b++;
    const mat = Q.setMaterial(q) || {}, ser = isSerBlock(q, mat);
    const bgm = isBgmMat(mat) && !(Q.isSeriesSet(q) && G.nobgm && G.nobgm[k.slice(7)]);   // 主題曲這團聽過了：這關不播背景音樂
    // 素材題組、系列專題各自依本關出現順序編 A／B…
    const keys = []; ids.forEach((id) => { const y = sq(id), s = setKey(y); if (s && !keys.includes(s) && isSerBlock(y, Q.setMaterial(y) || {}) === ser) keys.push(s); });
    const letter = String.fromCharCode(65 + Math.max(0, keys.indexOf(k)));
    let no = i - a + 1, n = b - a + 1;
    if (PREVIEW_Q) { // 預覽只有這一題：用題庫裡同組的題數
      const all = []; Object.keys(Q.bank).forEach((x) => { if (!x.startsWith('topic:')) Q.bank[x].forEach((y) => { if (y.set === q.set) all.push(y); }); });
      no = +q.setIndex || 1; n = Math.max(no, all.length);
    }
    const demo2 = !!(round() && round().spec2);   // 示範關（新規格預覽）：畫面上叫「示範關」，不叫系列
    return { key: k, start: a, end: b, no, n, letter, bgm, ser, label: demo2 ? '示範關' : (ser ? '系列 ' : '素材 ') + letter, mat };
  }
  // 系列（ser）：有背景音樂的素材組，或 rounds.json 的系列關卡沒有素材（2026-12-03 老大：系列關卡一律整關算一個系列，沒有素材就是沒有背景音樂）
  // 系列不放素材畫面、不能放大／重播素材；只有 bgm 才播背景音樂
  const isSerBlock = (q, m) => isBgmMat(m) || (Q.isSeriesSet(q) && !Q.matKind(m));
  // 系列專題：第 1 題的素材是背景音樂（material.bgm），不另外放素材畫面，第 1 題直接播
  const isBgmMat = (m) => !!(m && m.bgm && m.audio);
  const matFirst = (i) => { const sb = setBlock(i); return !!sb && sb.start === i && !PREVIEW_Q && !sb.ser; };
  const matLast = (i) => { const sb = setBlock(i); return !!sb && sb.end === i && !PREVIEW_Q; };
  // 素材內容（素材畫面、放大檢視共用）
  function matHTML(m) {
    const k = Q.matKind(m);
    if (k === 'video') return `<div class="mat-media mat-video"><video src="${esc(Q.url(m.video))}" playsinline preload="auto"></video></div>`;
    if (k === 'audio') return `<div class="mat-media mat-audio g-stage"><div class="g-disc"><span>♪</span></div><div class="g-eq" aria-hidden="true">${Array.from({ length: 28 }, (_, i) => `<i style="--i:${i}"></i>`).join('')}</div></div>`;
    if (k === 'image') return `<div class="mat-media mat-image"><img src="${esc(Q.url(m.image))}" alt="" draggable="false"></div>`;
    if (k === 'text') return `<div class="mat-media mat-textbox"><p class="mat-text${[...m.text].length > 60 ? ' long' : ''}">${esc(m.text)}</p></div>`;
    return '<div class="mat-media"><p class="mat-text">（找不到素材）</p></div>';
  }
  function matPlay(box, m) {
    if (!box || !m) return;
    const k = Q.matKind(m), st = box.querySelector('.mat-status');
    const say = (t) => { if (st) st.textContent = t; };
    if (k === 'video') {
      const v = box.querySelector('video'); if (!v) return;
      box.classList.add('playing'); say('播放中…');
      Q.playSeg(v, m.start, m.end, () => { box.classList.remove('playing'); say('播放完畢｜按 L 重播'); });
    } else if (k === 'audio') {
      Q.stopMedia(box); if (box._audio) { try { box._audio.pause(); } catch (e) {} }
      const a = box._audio = Q.audioFor(m.audio);
      box.classList.add('playing'); say('播放中…');
      Q.playSeg(a, m.start, m.end, () => { box.classList.remove('playing'); say('播放完畢｜按 L 重播'); });
    }
  }
  function matThumb(m) {
    const k = Q.matKind(m);
    if (k === 'video') return `<span class="mc-thumb k-video"><video src="${esc(Q.url(m.video))}" muted playsinline preload="auto"></video><i>▶</i></span>`;
    if (k === 'audio') return '<span class="mc-thumb k-audio"><i>♪</i></span>';
    if (k === 'image') return `<span class="mc-thumb k-image"><img src="${esc(Q.url(m.image))}" alt="" draggable="false"></span>`;
    if (k === 'text') return `<span class="mc-thumb k-text"><i>${esc([...m.text].slice(0, 6).join(''))}…</i></span>`;
    return '<span class="mc-thumb"></span>';
  }
  // 答題中重播／放大素材（蓋在題目上，點一下或按 R／Esc 關閉；重播時倒數暫停）
  const matView = document.createElement('div');
  matView.className = 'matview'; matView.hidden = true;
  let matTimerWas = false;
  function openMatView() {
    if (G.screen !== 'q') return;
    const sb = setBlock(G.qi); if (!sb || sb.ser) return;
    const m = sb.mat, k = Q.matKind(m);
    if (!matView.hidden) { matPlay(matView.querySelector('.mv-body'), m); return broadcast(); }   // 開著時再按＝從頭重播
    matTimerWas = T.running; if (T.running) timerStop();
    Q.stopMedia($('#qbody'));
    matView.innerHTML = `<div class="mv-box">
        <header class="mv-head"><b>${esc(sb.label)}</b>${m.caption ? `<span>${esc(m.caption)}</span>` : ''}<em>第 ${sb.no}／${sb.n} 題</em></header>
        <div class="mv-body">${matHTML(m)}${k === 'video' || k === 'audio' ? '<p class="mat-status"></p>' : ''}</div>
        <p class="mv-foot">點一下或按 R 關閉${k === 'video' || k === 'audio' ? '｜L 重播' : ''}</p>
      </div>`;
    matView.hidden = false;
    matPlay(matView.querySelector('.mv-body'), m);
    if (k === 'video' || k === 'audio') Q.sound.play('whoosh');
    broadcast();
  }
  function closeMatView() {
    if (matView.hidden) return;
    Q.stopMedia(matView); const b = matView.querySelector('.mv-body'); if (b && b._audio) { try { b._audio.pause(); } catch (e) {} }
    matView.hidden = true; matView.innerHTML = '';
    if (matTimerWas && G.screen === 'q') timerStart();
    matTimerWas = false;
    broadcast();
  }
  function matReplay() {
    if (G.screen === 'material') { const sb = setBlock(G.qi); return matPlay($('.mat-body'), sb && sb.mat); }
    if (G.screen === 'q') { const sb = setBlock(G.qi); if (sb && !sb.ser) return openMatView(); }
  }
  const matReplayable = () => { if (G.screen === 'material') return true; if (G.screen !== 'q') return false; const sb = setBlock(G.qi); return !!sb && !sb.ser; };

  /* ---------- 系列專題：背景音樂（系列關卡的 song，或素材題組第 1 題 material 有 bgm: true） ----------
     依第 1 題分三種（2026-12-03 老大）：
     ① 第 1 題沒有自己的聲音／影片（主題曲就是題目）：第 1 題（含公布）正常音量從頭播 → 第 2 題開始才平滑轉小聲，換題不中斷、不重播（2026-12-03 老大）
     ② 第 1 題是有聲音的影片、③ 第 1 題是一段聲音（不是主題曲）：第 1 題（含公布）不播背景音樂，第 2 題起才從頭小聲循環播放
     第 2 題以後預設小聲；題目自己的聲音／有聲影片、公布時的揭曉影片（reveal）播放時先淡出暫停，結束後接回小聲（靜音影片不讓位）。
     每題可用 override.music {"q": 題目畫面, "a": 公布後} 指定 "play"（正常）｜"low"（小聲）｜"mute"（靜音）；有寫的那一面照寫的播、不自動讓位。
     小結畫面回到正常音量、循環播放 → 離開小結、回選單、退出題組時淡出停止。黑畫面時淡出暫停、關掉黑畫面再接回。
     主持人可開／關（G）、切換大／小聲（K）；手動的設定優先於自動，到下一題（換畫面）時恢復自動。單題預覽不播（照舊靜音）；整關試播照常播。 */
  const BGM_SMALL = 0.25;   // 背景小聲＝正常音量的 25%
  const MUSIC_LV = ['play', 'low', 'mute'];
  let bgmVol = null;   // 示範關新規格：背景音樂自己的音量（設定面板調整，換題保持）；null＝還沒調過，沿用目前的影音音量（啟動時才設成設定值，所以不能在這裡先抓）；一般流程仍跟著影音音量
  const bgmVolNow = () => (bgmVol == null ? (Q.getMediaVolume ? Q.getMediaVolume() : 0.8) : bgmVol);
  const BGM = { el: null, key: '', slot: '', want: null, off: false, man: '', ducked: false, resumeT: 0 };
  // 題目自己有聲音或影片（題目區塊的 audio／video；靜音影片也算，第 1 題就不是主題曲）
  const ownAV = (q) => { const b = Q.blk(q && q.question); return !!(b.audio || b.video); };
  // 系列第 1 題自己有影音（情況 ②③）：背景音樂第 2 題起才播
  const bgmLate = (sb) => !!(sb && sb.bgm && G.set) && ownAV(sq(G.set.ids[sb.start]));
  // 現在要的背景音樂：{key, mat, level: play｜low｜mute｜none（還沒開始）, duck: 題目聲音播放時要不要自動讓位, secret: 曲名先不顯示, slot}
  function bgmWant() {
    if (PREVIEW_Q || !G.set || !['q', 'setend'].includes(G.screen)) return null;
    const sb = setBlock(G.qi); if (!sb || !sb.bgm) return null;
    const base = { key: sb.key, mat: sb.mat, slot: G.screen + ':' + G.qi, secret: false };
    if (G.screen === 'setend') return Object.assign(base, { level: 'play', duck: true, loop: true });
    const q = curQ(), revealed = !!q && G.step >= planFor(q).reveal, first = G.qi === sb.start;
    const ov = q && q.music && typeof q.music === 'object' ? q.music[revealed ? 'a' : 'q'] : null;
    let level, duck = true;
    if (MUSIC_LV.includes(ov)) { level = ov; duck = false; }   // 編輯頁指定：照寫的播
    else {
      level = Q.musicDefault(first, first && bgmLate(sb))[revealed ? 'a' : 'q'];   // ① 公布後也保持正常音量；預設值統一在 js/core.js
      if (first && level === 'mute') level = 'none';   // 情況 ②③ 的第 1 題：還沒開始
    }
    const takeover = revealed && ov === 'play' && ownAV(q);   // 指定公布時播主題曲、題目自己也有聲音（鬼滅 KMY 第 1 題，老大 2026-12-21）：公布時先停題目聲音，主題曲從頭播，不重疊；之後按 L 重播題目片段時主題曲照樣讓位
    return Object.assign(base, { fixed: MUSIC_LV.includes(ov), level, duck: duck || takeover, takeover, secret: (first || seriesSecret()) && !revealed, loop: !!sb.mat.loop });   // 系列關卡：每題公布前都不顯示曲名
  }
  // 實際音量等級：主持人手動（off／big／small）優先，其次自動
  // 示範關新規格（2026-12-17）：主持人手動的開關與大小聲（G、K、設定面板）是「基準」，換題保持；
  // 每一題仍套用預設的暫時讓位：override.music 指定的面（例如 mute）照寫的播，題目自帶影音播放時照樣讓位；換題後回到基準。基準是「關」時一律關。
  const bgmLv2 = () => (BGM.off ? 'mute' : BGM.want && BGM.want.fixed ? BGM.want.level : BGM.man === 'big' ? 'play' : BGM.man === 'small' ? 'low' : !BGM.want || BGM.want.level === 'none' ? 'mute' : BGM.want.level);
  const bgmLv = () => spec2() ? bgmLv2() : (BGM.man === 'off' ? 'mute' : BGM.man === 'big' ? 'play' : BGM.man === 'small' ? 'low' : !BGM.want || BGM.want.level === 'none' ? 'mute' : BGM.want.level);
  const bgmDucking = () => (spec2() || !BGM.man || (!!BGM.want && BGM.want.takeover)) && !!BGM.want && BGM.want.duck && BGM.ducked;   // takeover（鬼滅 KMY）：主持人先按 K 手動調大小聲，按 L 重播題目片段時主題曲照樣讓位，不重疊（老大 2026-12-22）
  const bgmOn = () => bgmLv() !== 'mute';
  const bgmLoud = () => bgmLv() === 'play';
  const bgmTarget = () => (spec2() ? bgmVolNow() : Q.getMediaVolume ? Q.getMediaVolume() : 0.8) * (bgmLoud() ? 1 : BGM_SMALL);
  const bgmShould = () => !!BGM.el && bgmOn() && !blackout && !bgmDucking();
  function bgmFade(a, to, ms, done) {
    clearInterval(a._fade);
    const from = a.volume, t0 = performance.now();
    if (!(ms > 0)) { a.volume = Math.max(0, Math.min(1, to)); if (done) done(); return; }
    a._fade = setInterval(() => {
      const k = Math.min(1, (performance.now() - t0) / ms);
      a.volume = Math.max(0, Math.min(1, from + (to - from) * k));
      if (k >= 1) { clearInterval(a._fade); if (done) done(); }
    }, 30);
  }
  function bgmApply(ms) {
    const a = BGM.el; if (!a) return;
    if (bgmShould()) {
      if (a.paused) { if (ms !== 0) a.volume = 0; const p = a.play(); if (p && p.catch) p.catch(() => {}); }
      bgmFade(a, bgmTarget(), ms == null ? 700 : ms);
    } else if (!a.paused) bgmFade(a, 0, ms == null ? 400 : ms, () => { if (BGM.el === a && !bgmShould()) a.pause(); });
    bgmChip(); setSync();
  }
  function bgmStop() {
    const a = BGM.el; if (!a) return;
    clearTimeout(BGM.resumeT);
    Object.assign(BGM, { el: null, key: '', slot: '', want: null, off: false, man: '', ducked: false });
    if (a.paused || a.readyState < 3 || !a.currentTime) { clearInterval(a._fade); a.pause(); return; }   // 還沒真的出聲（載入中）就直接停，不淡出
    bgmFade(a, 0, 900, () => { a.pause(); a.removeAttribute('src'); try { a.load(); } catch (e) {} });
  }
  // 整關試播直接跳頁（goto）：hold＝跳頁途中背景音樂完全不動；jump＝到達後一次設定好（不淡入）；settleUntil＝到達頁的聲音還在載入，先當作播放中，不要先開後關
  const BGMJ = { hold: false, jump: false, settleUntil: 0 };
  const bgmBusy = () => Q.mediaBusy() || (performance.now() < BGMJ.settleUntil && Q.mediaPending());
  function bgmSync() {
    if (BGMJ.hold) return;
    const w = bgmWant();
    if (!w) { if (BGM.el) bgmStop(); BGM.want = null; return bgmChip(); }
    if (BGM.el && BGM.key !== w.key) bgmStop();
    if (BGM.slot !== w.slot) { BGM.slot = w.slot; if (!spec2()) BGM.man = ''; }   // 換題／換畫面：主持人手動的設定恢復自動（示範關新規格：手動的暫停／大小聲優先於預設，換題也保持）
    const was = BGM.want && BGM.el ? bgmLv() : '';
    BGM.want = w;
    if (BGMJ.jump && BGM.el && w.level === 'none') { bgmStop(); BGM.want = w; }   // 直接跳到「背景音樂還沒開始」的頁：收掉，之後照正常走到時一樣從頭播
    if (!BGM.el) {
      if (w.level === 'none') return bgmChip();   // 情況 ②③ 的第 1 題：還沒開始
      if (w.takeover) { const body = $('#qbody'); Q.stopMedia(body); if (body && body._audio) { try { body._audio.pause(); } catch (e) {} } }
      const a = new Audio(Q.url(w.mat.audio)); a.preload = 'auto';
      Object.assign(BGM, { el: a, key: w.key, ducked: bgmBusy() });
      BGM.el.loop = !!w.loop;
      return bgmApply(BGMJ.jump || (w.level === 'play' && w.secret) ? 0 : 1500);   // 情況 ① 第 1 題直接用正常音量從頭播；第 2 題起才開始的淡入
    }
    BGM.el.loop = !!w.loop;
    if (BGMJ.jump) { clearTimeout(BGM.resumeT); BGM.ducked = bgmBusy(); return bgmApply(0); }
    bgmApply(was && was !== bgmLv() ? 1500 : undefined);
  }
  // 題目自己的聲音／影片開始播：背景音樂淡出暫停；停止後 0.4 秒接回（有指定 music 的那一面、或主持人手動時不讓位）
  // 歌詞填空：歌唱到停點、空格出現時自動開始倒數（老大 2026-12-30「音樂填空題，素材播完後就開始倒數」）。
  // 只在「下一步＝開始倒數」那一步、還沒開始搶答或倒數時才動作；公布後按 L 重播、已經開始倒數、換題了都不動作
  Q.onLyricStop = (q) => {
    const c = curQ();
    if (G.screen !== 'q' || !c || !q || c.id !== q.id || blackout) return;
    const p = planFor(c);
    if (G.step !== p.ready || G.step >= p.reveal || goState() || GO.state === 'busy' || T.running) return;
    if (buzzHere() && B.phase !== 'done') return;
    if (!buzzOn() && noStart(c)) return;   // 蓋章、倒數都關：歌停了不自動做任何事（不能自己公布）
    next();
  };
  Q.onMediaChange = () => {
    if (!BGM.el || BGMJ.hold) return;
    clearTimeout(BGM.resumeT);
    if (bgmBusy()) { if (!BGM.ducked) { BGM.ducked = true; bgmApply(300); broadcast(); } }
    else if (BGM.ducked) BGM.resumeT = setTimeout(() => { if (BGM.el && !bgmBusy()) { BGM.ducked = false; bgmApply(1000); broadcast(); } }, 400);
  };
  Q.onVolume = () => { if (BGM.el) bgmApply(200); };
  function bgmToggle() {
    if (!BGM.el) return flash('目前沒有背景音樂');
    if (spec2()) { BGM.off = !BGM.off; bgmApply(); flash(BGM.off ? '背景音樂：關（之後每題都保持關）' : '背景音樂：開'); return broadcast(); }   // 示範關：只切換「開關」基準（大小聲另外記在 BGM.man，關掉再打開回到 K 設的大小聲）；這題被預設暫時靜音／讓位時照舊
    if (bgmOn()) BGM.man = 'off';
    else { BGM.man = ''; if (!bgmOn()) BGM.man = 'small'; }   // 打開：回到自動；自動是靜音（music: mute）時改成小聲播
    bgmApply();
    flash(bgmOn() ? '背景音樂：播放' : '背景音樂：暫停'); broadcast();
  }
  function bgmLevel(lv) {
    if (!BGM.el) return flash('目前沒有背景音樂');
    if (spec2()) {   // 示範關：K 只改大小聲基準（不動開關）
      const loud = BGM.man ? BGM.man === 'big' : !!BGM.want && BGM.want.level === 'play' && !BGM.want.fixed;
      BGM.man = lv === 'big' || lv === 'small' ? lv : loud ? 'small' : 'big';
      bgmApply(500); flash(`背景音樂：${BGM.man === 'big' ? '大聲' : '小聲'}${BGM.off ? '（目前是關，打開後生效）' : ''}`); return broadcast();
    }
    BGM.man = lv === 'big' || lv === 'small' ? lv : bgmLoud() ? 'small' : 'big';
    bgmApply(500);
    flash(`背景音樂：${BGM.man === 'big' ? '大聲' : '小聲'}`); broadcast();
  }
  const bgmInfo = () => (BGM.el ? { on: bgmOn(), loud: bgmLoud(), ducked: bgmDucking(), black: blackout } : null);
  const capFull = new WeakMap();   // 曲名卡片的完整曲名（不放進頁面文字，公布前不洩漏）
  function bgmChip() {
    const c = $('.bgm-chip'); if (!c) return;
    const lsb = setBlock(G.qi), late = !BGM.el && bgmLate(lsb);
    const fq = late && G.set ? sq(G.set.ids[lsb.start]) : null;
    const atReveal = !!(fq && fq.music && typeof fq.music === 'object' && ['play', 'low'].includes(fq.music.a));   // 第 1 題指定公布時播主題曲（鬼滅 KMY）：寫「公布時播」，不寫「第 2 題起」（老大 2026-12-22）
    c.classList.toggle('off', !BGM.el || !bgmOn() || blackout);
    const s = c.querySelector('.mc-state'); if (s) s.textContent = late ? (atReveal ? '公布時播' : '第 2 題起') : !BGM.el ? '' : !bgmOn() ? (BGM.man === 'off' || BGM.off ? '已暫停' : '靜音') : bgmDucking() ? '題目播放中' : bgmLoud() ? '大聲' : '小聲';
    // 曲名：公布前保密（題目可能問歌名）。老大 2026-12-29 選方案 A：卡片不再藏起來（避免每題一閃一閃），公布前寫「背景音樂」、公布後換成曲名
    const cap = c.querySelector('.mc-cap');
    if (cap) {
      if (!capFull.has(cap)) { capFull.set(cap, cap.textContent); }
      const full = capFull.get(cap), secret = !BGM.want || BGM.want.secret;
      const txt = secret ? (/^♪/.test(full) ? '♪ 背景音樂' : '背景音樂') : full;
      if (cap.textContent !== txt) cap.textContent = txt;
      cap.hidden = !BGM.el;
    }
    if (c.classList.contains('now-playing')) c.hidden = !cap || cap.hidden;   // 投影只留「♪ 歌名」，還沒有背景音樂時整張不出現（老大 2026-12-24）
    seriesEqState();
  }
  /* 系列第 1 題：題目下方的大型跳動音量條（公布前顯示，公布後收起；背景音樂暫停時停住變灰；預覽模式照常跳動） */
  function seriesEqHTML() {
    const N = 36, mid = (N - 1) / 2, r = Q.rng(Q.hash('series-eq'));
    return `<div class="series-eq" aria-hidden="true"><div class="seq-bars">${Array.from({ length: N }, (_, i) => {
      const env = 0.42 + 0.58 * Math.cos(((i - mid) / (mid + 1)) * Math.PI / 2) ** 1.4;   // 中間高、兩側低
      return `<i style="--h:${env.toFixed(2)};--d:${(0.55 + r() * 0.5).toFixed(2)}s;--w:${-(r() * 1.2).toFixed(2)}s;--k:${i % 3}"></i>`;
    }).join('')}</div><span class="seq-off">❚❚ 背景音樂暫停</span></div>`;
  }
  function seriesEqState() {
    const e = $('.series-eq'); if (!e) return;
    e.classList.toggle('off', !!BGM.el && (!bgmOn() || blackout || bgmDucking()));
  }
  function seriesEqStep(revealed, instant) {
    const e = $('.series-eq'); if (!e) return;
    if (instant) e.style.transition = 'none';
    const body = $('#qbody'); if (body) e.style.setProperty('--gap', getComputedStyle(body).rowGap || '0px');
    e.classList.toggle('gone', revealed);
    if (instant) { void e.offsetHeight; e.style.transition = ''; }
    seriesEqState();
  }
  // 測試用：目前背景音樂的狀態
  Q.bgmState = () => (BGM.el ? { key: BGM.key, level: bgmLv(), auto: BGM.want ? BGM.want.level : '', man: BGM.man, on: bgmOn(), loud: bgmLoud(), ducked: bgmDucking(), paused: BGM.el.paused, loop: BGM.el.loop, volume: BGM.el.volume, currentTime: BGM.el.currentTime, src: BGM.el.src } : null);

  /* ---------- 只顯示已核准關卡（老大 2026-12-26 關卡核准；12-31「開關預設打開」「示範關不用核准」） ----------
     bank/review.json 的 approvedRounds：{ 關卡key: { ids } }。關卡現在的 ids 跟核准時完全一樣（同順序同內容）才算核准。
     沒有檔案或沒有 approvedRounds＝全部未核准。讀檔失敗（離線、連線中斷）用這台電腦上次讀到的那一份。
     預覽、整關試播、版型展示頁不過濾。 */
  const APPR_KEY = 'approved-rounds';
  let approved = {}, apprLoaded = false;
  const apprOn = () => !PREVIEW && !GALLERY && settings.global.approvedOnly.on !== false;
  const approvedOk = (r) => {
    if (!apprOn() || r.demo) return true;
    const a = approved[r.key], ids = a && a.ids;
    return Array.isArray(ids) && ids.length === r.ids.length && ids.every((x, i) => x === r.ids[i]);
  };
  // 目前的過濾條件（開關關掉＝空字串）：排好的題組記著它，條件變了就重排
  let apprHash = '';
  const apprSig = () => (apprOn() ? apprHash : '');
  function setApproved(a) {
    approved = a && typeof a === 'object' && !Array.isArray(a) ? a : {};
    let h = 5381; const s = JSON.stringify(approved);
    for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
    apprHash = 'a' + h.toString(36);
  }
  function loadApproved() {
    if (PREVIEW || GALLERY) return Promise.resolve();
    const last = () => Q.load(APPR_KEY, {});
    const read = fetch('bank/review.json', { cache: 'no-cache' }).then((r) => {
      if (r.status === 404) return {};
      if (!r.ok) throw new Error(r.status);
      return r.json().then((j) => (j && j.approvedRounds) || {});
    }).then((a) => { Q.save(APPR_KEY, a); return a; });
    const slow = new Promise((res) => setTimeout(() => res(last()), 6000));
    return Promise.race([read, slow]).catch(last).then((a) => { setApproved(a); apprLoaded = true; });
  }
  setApproved({});
  const approvedP = loadApproved();
  const loadRoundsOnly = Q.loadRounds;
  Q.loadRounds = () => Promise.all([loadRoundsOnly(), approvedP]).then(() => Q.rounds);
  Q.roundAllowed = approvedOk;

  /* ---------- 題組（一場活動＝10 個關卡，開場選一個；選單只列這 10 關） ---------- */
  const playable = () => Q.rounds.filter((r) => Q.roundTheme(r));
  // 可以選的題組：bank/rounds.json 的 groups；還沒有 groups 時自動排一組「預設題組」（存在比賽狀態，重新整理不變）
  function groupList() {
    if (Q.groups && Q.groups.length) return Q.groups;
    if (!G.auto && playable().length) { G.auto = Q.autoGroup(); persist(); }
    return G.auto ? [G.auto] : [];
  }
  // 這一場選定的正式關卡（依順序；示範關不算在題組的 10 關裡，2026-12-03 老大）
  const groupRoundObjs = () => (G.groupRounds || []).filter((k) => k !== 'demo').map(Q.findRound).filter((r) => r && !r.demo && Q.roundTheme(r));
  const demoOK = () => !!(Q.demoRound && Q.roundQs(Q.demoRound).length);
  const roundDone = (r) => (r.demo ? !!G.demoDone : isPlayed(r));
  /* 系列關卡名稱一律保密（2026-12-03 老大，題組 1 試玩）：投影與手機凡是出現關卡名稱的地方都只顯示「系列關卡」，
     第 1 題公布後、玩完也不顯示作品名。畫面與手機上的關卡名稱一律經過 rTitle()，說明文字經過 maskNames() */
  const rTitle = (r) => Q.roundTitle(r);
  const maskNames = (text, rs) => Q.hideRoundNames(text, rs);
  // 目前這一關是系列關卡：手機的 #標籤與曲名在這題公布前不給（避免洩漏作品名）
  const seriesSecret = () => { const r = round(); return !!r && Q.isSeries(r); };
  // 下一個還沒玩的正式關卡（選單、結算按 → 直接開始）：從目前這關往後找，後面都玩過才回頭找前面的
  const nextRoundObj = () => {
    const list = groupRoundObjs(), cur = round() ? list.findIndex((r) => r.key === round().key) : -1;
    return list.slice(cur + 1).concat(list.slice(0, cur + 1)).find((r) => !roundDone(r)) || null;
  };
  // 預載、手機清單用：示範關以外的關卡
  function pickedOrder() { return groupRoundObjs().filter((r) => !r.demo); }
  function savePicks() { Q.save('picked', G.picked); }

  /* ---------- 關卡結算（方案 A＋休息卡，2026-12-03 老大） ----------
     題組裡的關卡結束：左邊累計排名（本關得分、累計、名次變化），右邊下一關卡片，右上 10 個進度點。
     → 直接開始下一關（不經過選單）；Q 回選單可改玩別關；W／手機「☕ 休息一下」切到休息卡，再按一次回結算。
     最後一關：投影不顯示累計與名次（保密到最終排名），手機照樣看得到。
     示範關在分組頁試玩：練習計分，玩完回分組頁，按「進入遊戲」才歸零。 */
  /* 結算亮點的隨機台詞（每句 10 字以內；要改台詞改這裡就好）。結算第一次出現時抽一句存在 G.endLines，重畫、休息卡、續玩、手機都用同一句 */
  const END_LINES = {
    top: ['這關是我們的', '就這？太簡單', '無敵是多麼寂寞', '其他組在睡覺嗎', '下一關也包了', '請叫我們學霸', '輕鬆拿下', '實力不允許低調'],   // 🏅 本關最高分
    zero: ['有些機會不是屬於我的', '菜就多練', '下一關等你逆轉！', '分數：我先走一步', '這關就當作熱身吧', '實力保留中…', '掛零也是一種風格', '不是不會，是在讓'],   // 🥚 本關零分
    zeroLast: ['重在參與，掌聲鼓勵！', '有些機會不是屬於我的', '菜就多練，明年再來', '至少我們很快樂'],   // 🥚 本關零分（最後一關）
  };
  const pickLine = (list) => list[Math.floor(Math.random() * list.length)];
  function endLines(key, last) {
    const L = G.endLines;
    if (!L || L.key !== key || L.last !== last) { G.endLines = { key, last, top: pickLine(END_LINES.top), zero: pickLine(last ? END_LINES.zeroLast : END_LINES.zero) }; }
    return G.endLines;
  }
  let resultQuiet = false;   // 從休息卡回結算、結算頁補分時重畫：不再放音效
  // 題組結算頁：題組裡的正式關卡，或題組開場的示範關（示範結束頁的下一關＝第 1 關）
  const endMode = () => !GALLERY && !PREVIEW && !G.quick && !!round() && (round().demo ? groupRoundObjs().length > 0 : groupRoundObjs().some((x) => x.key === round().key));
  // 名次（同分同名次）
  function placesOf(scores) { return (scores || []).map((v) => 1 + scores.filter((x) => x > v).length); }
  const nameCls = (t, a, b) => { const n = [...String(t || '')].length; return n > b ? ' xl' : n > a ? ' l' : ''; };
  const ANS_KIND = { choice: '選擇', open: '問答', mixed: '選擇＋問答' };
  const ANS_HOW = { choice: '每組一起作答，答對的組都加分', open: '搶答！先舉手的組先回答，答對加分', mixed: '選擇題所有人一起回答，問答題搶答' };
  // 排順序的作答秒數（手機作答時間與沒手機的倒數共用，不分難度）
  const orderSec = (c) => Math.max(5, +((c || eff().countdown).seconds || {}).order || 10);
  // 關卡的計分說明：整關都是排順序時，寫排順序的固定分數（關卡 scoring 對它無效）
  function roundScoreText(r, ids) {
    const o = Q.types.order;
    if (ids && ids.length && ids.every((id) => (Q.findQ(id) || {}).type === 'order')) return `全對 +${o.full}，對 2 個 +${o.part}`;
    return Q.scoringText(r.scoring);
  }
  // 所有人一起答的作答秒數（老大 2026-12-26 作答方式定案）：選擇 8、是非 5、排順序 10（⚙ 可改）；搶答沒有作答倒數
  const ansSec = (type, c) => (type === 'order' ? orderSec(c) : type === 'truefalse' ? BZ_PICK_TF / 1000 : BZ_PICK / 1000);
  const ALL_NAME = { choice: '選擇', truefalse: '是非', order: '排順序' };
  function cdText(tk, ids) {
    const c = Q.effective(tk || null).countdown; if (!c || !c.answerOn) return '不倒數';
    const types = new Set((ids || []).map((id) => (sq(id) || Q.findQ(id) || {}).type));
    const list = Object.keys(ALL_NAME).filter((t) => types.has(t));
    if (!list.length) return '搶答不倒數';
    if (list.length === 1 && types.size === 1) return `每題倒數 ${ansSec(list[0], c)} 秒`;
    return '倒數：' + list.map((t) => `${ALL_NAME[t]} ${ansSec(t, c)} 秒`).join('・');
  }
  function endData() {
    const list = groupRoundObjs(), r = Q.findRound(G.endKey) || round(), demo = !!(r && r.demo);
    const nx = nextRoundObj(), n = G.teams.length;
    const start = G.roundStart && G.roundStart.length === n ? G.roundStart : G.teams.map(() => 0);
    const before = G.roundRank && G.roundRank.length === n ? G.roundRank : placesOf(start);
    const now = placesOf(G.teams.map((t) => t.score));
    const last = !nx && !demo;
    const rows = G.teams.map((tm, i) => {
      const got = tm.score - (start[i] || 0);
      return { i, name: tm.name, color: tm.color, got, total: tm.score, place: now[i], from: before[i], move: before[i] - now[i] };   // 名次變化：和這一關開始時比（大家同分＝並列第 1）
    });
    rows.sort(last ? (a, b) => b.got - a.got || a.i - b.i : (a, b) => a.place - b.place || b.got - a.got || a.i - b.i);
    const hl = [];
    if (n) {
      const lines = endLines(r ? r.key : '', last);
      const names = (xs) => xs.map((x) => x.name).join('、');
      const max = Math.max(...rows.map((x) => x.got));
      if (max > 0) { const ws = rows.filter((x) => x.got === max); hl.push({ k: 'top', icon: '🏅', label: '本關最高分', text: `${names(ws)} +${max}　${lines.top}` }); }
      const up = Math.max(...rows.map((x) => x.move));
      if (!last && up > 0) hl.push({ k: 'jump', icon: '🚀', label: '名次躍升', text: rows.filter((x) => x.move === up).map((x) => `${x.name} 第 ${x.from} → 第 ${x.place}`).join('、') });
      const zs = rows.filter((x) => x.got === 0);
      if (zs.length && zs.length < n) hl.push({ k: 'zero', icon: '🥚', label: '本關零分', text: `${names(zs)}　${lines.zero}` });
    }
    const no = r && !demo ? list.findIndex((x) => x.key === r.key) + 1 : 0;
    const doneN = list.filter(roundDone).length;
    let next = null;
    if (nx) {
      const tk = Q.roundTheme(nx), th = tk && Q.themes[tk], ans = Q.roundAnswer(nx) || 'open';
      next = { key: 'round:' + nx.key, no: list.indexOf(nx) + 1, name: rTitle(nx), mode: Q.roundModeLabel(nx), kind: ANS_KIND[ans] || '', ans, how: ANS_HOW[ans] || '', n: nOf(nx), music: !!nx.music, theme: tk || '', color: th ? themeGlow(th) : '#8FE6FF', cd: cdText(tk, nx.ids) };
    }
    const dots = list.map((x) => (r && x.key === r.key ? 'c' : x === nx ? 'n' : roundDone(x) ? 'd' : ''));
    return { demo, last, no, doneN, group: G.groupName || '', total: list.length, name: r ? rTitle(r) : '', next, rows, hl, dots };
  }
  function endHTML(e, quiet) {
    const max = Math.max(1, ...e.rows.map((x) => Math.abs(x.got)));
    const mv = (x) => (x.move > 0 ? `<span class="ea-mv up">▲ ${x.move}</span>` : x.move < 0 ? `<span class="ea-mv down">▼ ${-x.move}</span>` : '<span class="ea-mv same">－</span>');
    const chips = e.hl.map((h) => `<span class="ea-chip k-${h.k}">${h.icon} <b>${h.label}</b>　${esc(h.text)}</span>`).join('')
      + (e.last ? '<span class="ea-chip k-secret">🤫 累計分數與名次留到最終排名揭曉</span>' : '');
    const left = `<div class="ea-st">
          <div class="ea-row ea-head"><span>${e.last ? '' : '名次'}</span><span>組別</span><span>本關得分${e.last ? '（依本關得分排序）' : ''}</span><span class="r">累計</span><span class="c">${e.last ? '名次' : '名次變化'}</span></div>
          ${e.rows.map((x, k) => `<div class="ea-row${!e.last && x.place === 1 ? ' top' : ''}" style="--c:${x.color};--w:${x.got ? Math.max(4, (Math.abs(x.got) / max) * 100) : 0}%;--d:${quiet ? 0 : k * 120}ms">
            <span class="ea-pl">${e.last ? '<i></i>' : x.place}</span><span class="ea-name">${esc(x.name)}</span>
            <span class="ea-bar"><i></i><b>${x.got > 0 ? '+' : ''}${x.got}</b></span>
            <span class="ea-tot">${e.last ? '？' : x.total}</span>${e.last ? '<span class="ea-mv secret">保密</span>' : mv(x)}</div>`).join('')}
        </div>`;
    const nx = e.next;
    // 右邊的下一關卡片整張是按鈕（滑鼠點一下＝→ 鍵）
    const card = nx
      ? `<button type="button" class="ea-nx" data-act="endnext" style="--c:${nx.color}"><span class="nx-k">下一關</span><span class="nx-no">第 ${nx.no} 關<small>／${e.total}</small></span>
          <span class="nx-name${nameCls(nx.name, 7, 11)}">${esc(nx.name)}${nx.music ? ' 🎵' : ''}</span>
          <span class="nx-chips"><span class="ea-chip">${nx.n} 題</span></span>
          <span class="nx-go">開始第 ${nx.no} 關 →</span></button>`
      : `<button type="button" class="ea-nx is-final" data-act="endnext" style="--c:var(--t-l2)"><span class="nx-k">${e.group ? `${esc(e.group)}｜題組完成` : '全部完成'}</span><span class="nx-no">${e.total}<small>／${e.total} 關</small></span>
          <span class="nx-name">🏆 最終排名</span><span class="nx-how">${e.total} 關都玩完了！<br>累計分數先保密，<br>從最後一名開始揭曉。</span><span class="nx-go">揭曉最終排名 →</span></button>`;
    return `
      <div class="endA${e.last ? ' is-last' : ''}${e.demo ? ' is-demo' : ''}${quiet ? ' quiet' : ''}" data-n="${e.rows.length}">
        <header class="ea-top">
          <div><p class="intro-kicker ea-k">${e.demo ? '示範關' : `第 ${e.no}／${e.total} 關｜${esc(e.name)}`}</p><h1>${e.demo ? '示範結束' : '本關結算'}</h1></div>
        </header>
        ${chips ? `<div class="ea-hl">${chips}</div>` : ''}
        <div class="ea-main">${left}${card}</div>
        <div class="ea-foot"><button type="button" class="btn small ghost" data-act="endprev">← 回本關最後一題</button><button type="button" class="btn small ghost" data-act="tomenu">☰ 回關卡選單（Q，可改玩別關）</button><button type="button" class="btn small ghost" data-act="rest">☕ 休息一下（W）</button></div>
      </div>`;
  }
  // 結算頁補分、復原後重畫（不放音效、不重跑長條動畫）
  function endRefresh() {
    if (G.screen === 'result' && G.endKey && endMode()) { screenEl.innerHTML = endHTML(endData(), true); }
  }
  /* ---------- 選題組或選關卡（2026-12-23 老大）----------
     同一頁：上排題組卡（大綱＋「展開」「開始遊戲」）、下排主題卡（進度條＋「隨機開始」「選擇關卡」）；展開／選擇關卡另開一頁（G.pickView）。
     主題讀關卡的 category（rounds.json）；整份都還沒有 category 時照 topic 推估，有一部分有時，沒寫的歸「其他」。系列關卡看 series。
     單玩一關的清單＝各類型關卡（freeRounds）＋系列、歌曲類關卡。
     玩過紀錄：記在目前的團存檔（js/saves.js），題組、單玩合成一套；只有按「重置」才會清。題目完全相同的關卡一起算玩過。 */
  const CATS = ['知識題', '動漫題', '影視題', '音樂題', '系列關卡'];
  const CAT_OTHER = '其他';
  // 分類色（開始頁色卡、選題組或選關卡頁共用）
  const CAT_COLOR = { 知識題: '#3DD6C6', 動漫題: '#FFB443', 影視題: '#5B8CFF', 音樂題: 'var(--cat-music)', 系列關卡: '#FF6B6B', [CAT_OTHER]: 'var(--cat-other)' };
  const KNOW_TOPICS = ['冷知識', '硬知識', '品牌', '生活安全', '學校知識', '2027新年'];
  const ANIME_TOPICS = ['動漫', '猜人物', '猜作品'];
  const WORK_FALLBACK = ['進擊的巨人', '鋼之鍊金術師', '關於我轉生變成史萊姆這檔事', '美食獵人'];
  // 同一關＝名稱相同，或題目重疊達一半以上（題組版和單玩版算同一關，任一邊玩過另一邊也變灰；只看兩關直接比，不連鎖）
  const sameRound = (a, b) => {
    if (a.key === b.key || (a.name && a.name === b.name && !Q.isSeries(a) && !Q.isSeries(b))) return true;
    const ids = new Set(a.ids || []), n = (b.ids || []).filter((id) => ids.has(id)).length;
    return n > 0 && n * 2 >= Math.min(ids.size, (b.ids || []).length);
  };
  const sameMemo = new WeakMap();
  const sameRounds = (r) => {
    let v = sameMemo.get(r);
    if (!v) sameMemo.set(r, (v = [r.key].concat(Q.rounds.concat(Q.freeRounds).filter((o) => o.key !== r.key && sameRound(r, o)).map((o) => o.key))));
    return v;
  };

  /* ---------- 素材認定：同一個檔案＝同一素材；素材卡編號（mid，含檔名 M-0000-xx）相同＝同一素材；歌曲題的歌名相同＝同一首歌 ---------- */
  const songKey = (t) => 'song:' + String(t).replace(/[\s〈〉《》「」『』]/g, '').toLowerCase();
  const midOf = (f) => (/(?:^|\/)(M-\d{4})(?=[-_.])/.exec(f) || [])[1];
  const fileKeys = (files) => { const out = []; files.forEach((f) => { out.push(f); const m = midOf(f); if (m) out.push('mid:' + m); }); return out; };
  const assetMemo = new WeakMap();
  function assetKeys(q) {
    let v = assetMemo.get(q);
    if (v) return v;
    const files = Q.qMedia(q).concat(chorusFiles(q));
    if (q.set && !Q.isSeriesSet(q)) { const m = Q.setMaterial(q); if (m) files.push(...Q.blkMedia(m)); }   // 素材題組：同組每一題都用到那段素材
    const keys = fileKeys(files);
    const blocks = [q.question, q.answer, q.reveal, q.material].concat(Array.isArray(q.wrong) ? q.wrong : []).filter((b) => b && typeof b === 'object');
    [q.mid].concat(...blocks.map((b) => [b.mid].concat(b.mids || []))).filter(Boolean).forEach((m) => keys.push('mid:' + m));
    if (MUSIC_PLAYS.includes(q.play) && (Q.blk(q.question).audio || Q.blk(q.answer).audio)) {
      const t = /〈([^〉]+)〉/.exec(Q.blk(q.answer).text || '') || /〈([^〉]+)〉/.exec(q.note || '');
      if (t) keys.push(songKey(t[1]));
    }
    assetMemo.set(q, (v = [...new Set(keys)]));
    return v;
  }
  // 系列關卡的主題曲（背景音樂）
  function songKeys(r) {
    const m = Q.isSeries(r) ? Q.seriesMat(r) : null;
    if (!m || !m.audio) return [];
    return fileKeys([m.audio]).concat(m.caption ? [songKey(m.caption)] : []);
  }
  const qsMemo = new WeakMap();
  const allQsOf = (r) => { let v = qsMemo.get(r); if (!v) qsMemo.set(r, (v = Q.roundQs(r))); return v; };
  /* ---------- 對象（團存檔的設定，老大 2026-12-26）：選「有小朋友」時，標了 #兒童不宜 的題目不出。
     濾掉的題目照「玩過的題目」那套遞補（有 pick 的從剩下的抽）；濾完剩 8 題以上出剩下的，不到 8 題整關不能用：單玩不列、題組換別關。
     「有長輩」（老大 2026-12-28「音樂關排老歌」）：只影響題組裡的音樂關（slot music），見 buildPlan。 ---------- */
  const AUDS = [['', '一般'], ['kids', '有小朋友'], ['elder', '有長輩']];
  const audOf = () => { const s = saveCur(); return (s && s.aud) || ''; };
  const kidsOn = () => audOf() === 'kids';
  const kidBlocked = (q) => !!q && (q.tags || []).includes('#兒童不宜');
  const elderOn = () => audOf() === 'elder';
  const AUD_NOTE = { kids: '兒童不宜的題目不出', elder: '音樂關優先排老歌' };
  const audName = () => (AUDS.find((a) => a[0] === audOf()) || AUDS[0])[1];
  const audTag = () => (audOf() ? `<i class="aud-tag">${audName()}</i>` : '');
  // 年代看音樂關的 topic（經典老歌、華語2000／華語2010、西洋流行…），不寫死關卡代號
  const musicSlot = (r) => r.slot === 'music';
  const elderSkip = (r) => elderOn() && musicSlot(r) && /西洋|20[12]\d/.test(r.topic || '');   // 2010 年代以後、西洋流行
  const elderOld = (r) => musicSlot(r) && /老歌|19\d\d|200\d/.test(r.topic || '');   // 經典老歌、2000 年代
  function roundQsOf(r) {
    const qs = allQsOf(r);
    if (!kidsOn()) return qs;
    const dead = qs.map(kidBlocked);
    for (let i = 1; i < qs.length; i++) if (qs[i].carry && (dead[i] || dead[i - 1])) dead[i] = dead[i - 1] = true;   // 接續影片的兩題要嘛一起出、要嘛都不出
    return dead.some(Boolean) ? qs.filter((_, i) => !dead[i]) : qs;
  }
  // 整關（不看玩過沒）這個對象可以出幾題
  function fullN(r) {
    const qs = roundQsOf(r), lim = Q.roundLimit(r);
    if (!lim || Q.isSeries(r)) return qs.length;
    return Math.min(lim, new Set(qs.map((q) => (q.set ? 'set:' + q.set : (q.group || q.id)))).size);
  }
  function setAud(v) {
    if (!SID || G.screen !== 'teams' || !AUDS.some((a) => a[0] === v) || v === audOf()) return;
    Saves.setAud(SID, v);
    G.roundPicks = {}; G.nobgm = {}; G.set = null;   // 抽好的題目重抽
    if (!G.started) G.plans = {}; else replan();
    Q.sound.play('option', 1); show('teams');
  }
  // 比賽中改對象：打完的位置不動，其他位置照新的對象重排
  function replan() {
    Object.keys(G.plans || {}).forEach((key) => {
      const g = groupList().find((x) => x.key === key); if (!g) return;
      const prev = G.plans[key], locked = {};
      prev.keys.forEach((k, i) => { const r = k && Q.findRound(k); if (r && (isPlayed(r) || (G.set && round() && round().key === k))) locked[i] = k; });   // 打完的、正在打的不動
      const p = buildPlan(g, locked);
      Object.values(locked).forEach((k) => { if (prev.from[k]) p.from[k] = prev.from[k]; if (prev.replay[k]) p.replay[k] = prev.replay[k]; });
      G.plans[key] = p; Object.assign(G.replay, p.replay);
      if (key === G.group) {
        G.groupRounds = p.keys.filter((k) => Q.findRound(k));
        if (G.chase && !G.chase.settled && !G.groupRounds.includes(G.chase.key)) chaseClear();
      }
    });
  }
  // 排好的題組如果是照別的過濾條件排的（開關切換、核准紀錄更新後重開）：照現在的條件重排
  function planCheck() {
    if (apprLoaded && Object.values(G.plans || {}).some((p) => (p.appr || '') !== apprSig())) replan();
  }
  // 這個存檔還沒玩過、素材也沒出現過的題目（沒有存檔＝全部）
  function freshQs(r, save) {
    const qs = roundQsOf(r);
    if (!save || r.demo) return qs;
    const dead = qs.map((q) => !!save.qs[q.id] || assetKeys(q).some((k) => save.assets[k]));
    // 系列第 1 題沒有自己的影音（主題曲就是題目）：主題曲出現過就不出第 1 題
    if (qs.length && Q.isSeries(r) && !ownAV(qs[0]) && songKeys(r).some((k) => save.assets[k])) dead[0] = true;
    for (let i = 1; i < qs.length; i++) if (qs[i].carry && (dead[i] || dead[i - 1])) dead[i] = dead[i - 1] = true;   // 接續影片的兩題要嘛一起出、要嘛都不出
    return qs.filter((_, i) => !dead[i]);
  }
  const hasRound = (r, save) => sameRounds(r).some((k) => save.rounds[k]);
  // 這個存檔來說「玩過了」：打完過這一關，或整關已經沒有可以出的題
  const spent = (r, save) => hasRound(r, save) || (roundQsOf(r).length > 0 && !freshQs(r, save).length);
  // 最後一次玩這關的時間（重玩遞補的順序）
  function lastTs(r, save) {
    let t = '';
    sameRounds(r).forEach((k) => { if ((save.rounds[k] || '') > t) t = save.rounds[k]; });
    if (!t) roundQsOf(r).forEach((q) => { if ((save.qs[q.id] || '') > t) t = save.qs[q.id]; });
    return t || Saves.OLD;
  }
  const doneMemo = { stamp: '', map: new Map() };
  // 目前這一場來說「玩過了」（灰色、不能選）：重玩模式只算重玩開始後打完的；這一場開始打的關卡要打完才算
  function isPlayed(r) {
    const save = saveCur(); if (!save || !r) return false;
    const since = (G.replay && G.replay[r.key]) || G.replaySince;
    if (since) return sameRounds(r).some((k) => (save.rounds[k] || '') >= since);
    if (G.roundPicks && G.roundPicks[r.key]) return hasRound(r, save);
    const stamp = SID + ':' + Saves.rev();
    if (doneMemo.stamp !== stamp) { doneMemo.stamp = stamp; doneMemo.map.clear(); }
    let v = doneMemo.map.get(r);
    if (v === undefined) doneMemo.map.set(r, (v = spent(r, save)));
    return v;
  }
  function markPlayed(r) {
    if (PREVIEW || GALLERY || !SID || !r || r.demo || r.spec2) return;
    Saves.markRound(SID, r.key, (G.replay && G.replay[r.key]) || G.replaySince);
  }
  // 公布一題：記進目前的存檔
  function recordShown(q) {
    const r = round();
    if (PREVIEW || GALLERY || !SID || !q || (r && (r.demo || r.spec2))) return;
    const full = r ? Q.findRound(r.key) : null;
    const keys = assetKeys(q).concat(full && !(G.nobgm && G.nobgm[r.key]) ? songKeys(full) : []);
    Saves.record(SID, q.id, keys);
  }
  // 這一關會出哪些題：這一場出過的照舊；否則避開玩過的（重玩、或全部都玩過時整關出）
  function playPool(r) {
    const save = saveCur();
    if (!save || G.replaySince || (G.replay && G.replay[r.key])) return roundQsOf(r);
    const f = freshQs(r, save);
    return f.length ? f : roundQsOf(r);
  }
  function nOf(r) {
    if (!r || r.demo || isPlayed(r)) return r ? fullN(r) : 0;
    const had = G.roundPicks && G.roundPicks[r.key];
    if (had) return had.length;
    const pool = playPool(r), lim = Q.roundLimit(r);
    if (!lim || Q.isSeries(r)) return pool.length;
    return Math.min(lim, new Set(pool.map((q) => (q.set ? 'set:' + q.set : (q.group || q.id)))).size);
  }
  // 重置：給關卡清單（本主題、本題組）；不給＝整個存檔清掉（清之前自動備份）
  function resetPlayed(rs) {
    if (!SID) return;
    if (!rs) Saves.clear(SID);
    else {
      const keys = new Set(), qids = new Set(), assets = new Set();
      rs.forEach((r) => sameRounds(r).forEach((k) => {
        keys.add(k);
        const o = Q.findRound(k); if (!o) return;
        allQsOf(o).forEach((q) => { qids.add(q.id); assetKeys(q).forEach((a) => assets.add(a)); });
        songKeys(o).forEach((a) => assets.add(a));
      }));
      Saves.reset(SID, [...keys], [...qids], [...assets]);
    }
    forgetActivity(rs);
  }
  // 存檔紀錄改了：這一場排好的遞補、抽好的題目重算
  function forgetActivity(rs) {
    const keys = rs ? [].concat(...rs.map(sameRounds)) : null;
    if (keys) keys.forEach((k) => { delete G.roundPicks[k]; delete G.nobgm[k]; delete G.replay[k]; }); else { G.roundPicks = {}; G.nobgm = {}; G.replay = {}; G.replaySince = ''; }
    G.plans = {};
  }
  // 沒做完的關卡自動不列進選單（全面實測 S-13）：可出的題不到 8 題；系列關卡第 1 題沒有素材（題目沒附圖、影、音，系列也沒有素材，或第 1 題被停用）
  const MIN_N = 8;
  // 被對象濾掉題目、剩不到 8 題的關卡：不能用
  const unusable = (r) => !r.demo && kidsOn() && roundQsOf(r).length < allQsOf(r).length && fullN(r) < MIN_N;
  // 老大核准過的關卡（ids 和核准時一樣）：題數不滿也照列（老大 2026-12-31「只要如果我有核准的話，就不用管題數夠不夠」）；至少要有 1 題
  const isApproved = (r) => { const ids = approved[r.key] && approved[r.key].ids; return Array.isArray(ids) && ids.length === r.ids.length && ids.every((x, i) => x === r.ids[i]); };
  const unfinished = (r) => {
    const n = Q.roundN(r);
    if (n < 1 || (n < MIN_N && !isApproved(r))) return true;
    if (!Q.isSeries(r)) return false;
    const f = Q.roundQs(r)[0];
    return f.id !== r.ids[0] || !(Q.blkMedia(f.question).length || f.image || Q.matKind(Q.setMaterial(f)));
  };
  // 單玩清單：系列、歌曲類、各類型關卡，再加上沒有同一關的題組專用關卡（同一關只列一次）
  function singlePool() {
    const usable = (r) => !r.demo && !r.hidden && approvedOk(r) && Q.roundTheme(r) && !unfinished(r) && !unusable(r);   // hidden：素材還沒補齊的關卡先不列（rounds.json，命題員 2026-12-25）
    const list = Q.rounds.filter((r) => Q.isSeries(r) || r.music || r.topic === '動畫片頭').concat(Q.freeRounds).filter(usable);
    Q.rounds.filter(usable).forEach((r) => { if (!list.some((o) => sameRound(o, r))) list.push(r); });
    return list;
  }
  function catOf(r) {
    if (CATS.includes(r.category)) return r.category;
    if (Q.isSeries(r)) return '系列關卡';
    if (Q.rounds.concat(Q.freeRounds).some((x) => CATS.includes(x.category))) return CAT_OTHER;
    const t = String(r.topic || r.family || '');
    if (r.music || t === '動畫片頭') return '音樂題';
    if (KNOW_TOPICS.includes(t)) return '知識題';
    if (t === '影視') return '影視題';
    if (ANIME_TOPICS.includes(t) || (Q.workTags.size ? Q.workTags.has(t) : WORK_FALLBACK.includes(t))) return '動漫題';
    return CAT_OTHER;
  }
  function catList() {
    const pool = singlePool();
    return CATS.concat(CAT_OTHER).map((c) => {
      const rounds = pool.filter((r) => catOf(r) === c), left = rounds.filter((r) => !isPlayed(r));
      return { name: c, rounds, left, music: rounds.length > 0 && rounds.every((r) => r.music) };
    }).filter((c) => c.rounds.length);
  }
  const groupOwnRounds = (g) => Q.groupRounds(g).filter((r) => !r.demo);
  function groupOutline(g) {
    const n = {}; (apprOn() ? groupState(g).rounds : groupOwnRounds(g)).forEach((r) => { const c = catOf(r); n[c] = (n[c] || 0) + 1; });
    return CATS.concat(CAT_OTHER).filter((c) => n[c]).map((c) => ({ name: c, n: n[c] }));
  }
  /* ---------- 題組遞補（老大 2026-12-25「玩過的就不要再出現」）----------
     題組某一關這團玩過了（在開始這個題組之前），換一關沒玩過的補在同一個位置：
     一般位置：同分類同玩法 → 同分類 → 其他分類（不拿系列關卡）；同一層裡 added 新的優先（沒有 added 的當最舊）。
     系列關卡位置：沒玩過的系列關卡，沒有時借一般關卡。
     追分關位置（老大 2026-12-26「限定用所有人一起回答的題型」）：只用整關都是選擇、是非、排順序的沒玩過關卡（不限系列、不限分類；added 新的優先），
     沒有才重玩最久以前玩過的同類關卡；跳過玩過的題目後照實際題數算，一題都沒有才換關。追分關位置先挑，免得同類關卡被別的位置拿走。
     都沒有沒玩過的：重玩最久以前玩過的（依日期由舊到新，同一天再比分類、玩法）。
     開始題組時定案（G.plans，這一場固定）；還沒開始時展開頁看到的是預排。
     只顯示已核准關卡（開關打開時）：沒核准的關從題組拿掉，換一關沒玩過的已核准「同分類」關（追分位置還要是所有人一起答的；不重玩玩過的來補）；
     沒有可以補的就少一關（plan.keys 那一格是 null，位置照留，追分關的位置才不會跑掉）。 */
  const playMemo = new WeakMap();
  const playOf = (r) => {
    if (r.play) return r.play;
    let v = playMemo.get(r);
    if (v === undefined) {
      const n = {}; roundQsOf(r).forEach((q) => { n[q.play] = (n[q.play] || 0) + 1; });
      playMemo.set(r, (v = Object.keys(n).sort((a, b) => n[b] - n[a])[0] || ''));
    }
    return v;
  };
  const addedOf = (r) => String(r.added || '');
  const chaseSlot = (g) => +g.chase - 1;   // 第幾個正式關卡（0 起算）
  const ALL_TYPES = ['choice', 'truefalse', 'order'];
  const allTogether = (r) => { const qs = roundQsOf(r); return qs.length > 0 && qs.every((q) => ALL_TYPES.includes(q.type)); };   // 整關都是所有人一起答
  function buildPlan(g, locked) {   // locked＝{ 位置: 關卡key }：比賽中重排時不動的位置
    const orig = groupOwnRounds(g), save = saveCur(), replaying = !!G.replaySince;
    const plan = { keys: orig.map((r) => r.key), from: {}, replay: {}, appr: apprSig() };
    const okOrig = orig.filter(approvedOk), gated = okOrig.length < orig.length;
    if (!save && !gated) return plan;
    Object.entries(locked || {}).forEach(([i, k]) => { plan.keys[i] = k; });
    const unplayedOrig = replaying ? [] : orig.filter((r) => !isPlayed(r));
    if (!replaying && !locked && okOrig.length && okOrig.every(isPlayed)) {   // 整組玩過：卡片變灰，不遞補
      orig.forEach((r, i) => { if (!approvedOk(r)) plan.keys[i] = null; });
      return plan;
    }
    const first = chaseSlot(g), isLocked = (i) => !!locked && i in locked;
    // 對象不適合的關卡（剩不到 8 題、有長輩的新歌關）跟玩過一樣要換
    const keep = orig.filter((r, i) => !isLocked(i) && unplayedOrig.includes(r) && approvedOk(r) && !unusable(r) && !(i !== first && elderSkip(r)));
    const pool = singlePool();
    const cands = replaying ? orig.filter((r) => approvedOk(r) && !pool.some((c) => c.key === r.key)).concat(pool) : pool;
    const taken = new Set([].concat(...keep.map(sameRounds), ...Object.values(locked || {}).map((k) => sameRounds(Q.findRound(k) || { key: k }))));
    const free = (c) => !sameRounds(c).some((k) => taken.has(k));
    const stamp = new Date().toISOString();
    const rank = ([r, i]) => (i === first ? 0 : approvedOk(r) ? 1 : 2);   // 追分位置先挑，沒核准的位置最後挑
    orig.map((r, i) => [r, i]).sort((a, b) => rank(a) - rank(b)).forEach(([r, i]) => {
      if (isLocked(i) || keep.includes(r)) return;
      const chase = i === first, series = Q.isSeries(r), cat = catOf(r), play = playOf(r), ans = Q.roundAnswer(r);
      const tier = (c) => (catOf(c) !== cat ? 2 : playOf(c) !== play ? 1 : 0);
      const near = (a, b) => tier(a) - tier(b) || (addedOf(b) > addedOf(a) ? 1 : addedOf(b) < addedOf(a) ? -1 : 0) || (Q.roundAnswer(a) === ans ? 0 : 1) - (Q.roundAnswer(b) === ans ? 0 : 1);
      // 這個位置可以放哪些關卡：追分位置只看題型；系列位置要系列、一般位置不拿系列
      const fits = (c) => (chase ? allTogether(c) : Q.isSeries(c) === series && !elderSkip(c));
      const oldFirst = (a, b) => (elderOn() && musicSlot(r) ? (elderOld(b) ? 1 : 0) - (elderOld(a) ? 1 : 0) : 0);   // 有長輩的音樂關：老歌先
      const byAdded = (a, b) => (addedOf(b) > addedOf(a) ? 1 : addedOf(b) < addedOf(a) ? -1 : 0) || tier(a) - tier(b);
      const miss = !approvedOk(r);
      const open = cands.filter((c) => free(c) && (!miss || catOf(c) === cat));
      let hit = null, again = false;
      if (!replaying) {
        const unplayed = open.filter((c) => !isPlayed(c));
        // 有長輩、這關只是因為是新歌才要換：只換成沒玩過的老歌關，沒有就照原本的出
        if (!miss && !chase && elderSkip(r) && !unusable(r) && !isPlayed(r)) {
          hit = unplayed.filter((c) => elderOld(c) && !unusable(c)).sort(near)[0];
          if (!hit) { sameRounds(r).forEach((k) => taken.add(k)); return; }
        }
        if (!hit) hit = unplayed.filter(fits).sort(chase ? byAdded : (a, b) => oldFirst(a, b) || near(a, b))[0];
        if (!hit && series && !chase) hit = unplayed.sort(near)[0];
      }
      if (!hit && save && (!miss || replaying)) {
        const day = (c) => lastTs(c, save).slice(0, 10);
        hit = open.filter((c) => fits(c) && !sameRounds(c).some((k) => G.replay[k]))
          .sort((a, b) => (day(a) < day(b) ? -1 : day(a) > day(b) ? 1 : 0) || tier(a) - tier(b) || (a.key === r.key ? -1 : b.key === r.key ? 1 : 0))[0];
        again = !!hit;
      }
      if (!hit) {   // 沒有可以補的：原本那關留著（灰色）；沒核准的拿掉
        if (miss) plan.keys[i] = null; else sameRounds(r).forEach((k) => taken.add(k));
        return;
      }
      sameRounds(hit).forEach((k) => taken.add(k));
      plan.keys[i] = hit.key;
      if (hit.key !== r.key) plan.from[hit.key] = r.key;
      if (again) plan.replay[hit.key] = stamp;
    });
    return plan;
  }
  const planMemo = { stamp: '', map: new Map() };
  function groupPlan(g) {
    if (G.plans[g.key]) return G.plans[g.key];
    const stamp = [SID, Saves.rev(), G.replaySince, Object.keys(G.roundPicks || {}).length, apprSig()].join(':');
    if (planMemo.stamp !== stamp) { planMemo.stamp = stamp; planMemo.map.clear(); }
    let p = planMemo.map.get(g.key);
    if (!p) planMemo.map.set(g.key, (p = buildPlan(g)));
    return p;
  }
  // 題組現在的 10 關與每一關的狀態
  function groupState(g) {
    const fixed = !!G.plans[g.key], p = groupPlan(g), orig = groupOwnRounds(g);
    const items = p.keys.filter(Boolean).map((k) => {
      const r = Q.findRound(k), again = !!p.replay[k];
      return { r, again, from: p.from[k] ? Q.findRound(p.from[k]) : null, done: unusable(r) || (!(again && !fixed) && isPlayed(r)) };
    }).filter((x) => x.r);
    const okOrig = orig.filter(approvedOk);
    const left = items.filter((x) => !x.done).length, origLeft = okOrig.filter((r) => !isPlayed(r)).length;
    const full = !left || (!fixed && !G.replaySince && okOrig.length > 0 && !origLeft);
    const subs = items.filter((x) => x.from).length;
    let tag = '', isNew = false;
    if (!items.length) tag = '沒有已核准關卡';
    else if (saveCur()) {
      if (full) tag = '全部玩過了';
      else if (G.replaySince) tag = '重玩舊關卡';
      else if (!fixed && origLeft === okOrig.length && left === items.length) { tag = '這團沒玩過'; isNew = true; }
      else tag = fixed || !okOrig.length ? `剩 ${left} 關沒玩` : `剩 ${origLeft} 關沒玩${subs ? `，${subs} 關遞補` : ''}`;
    }
    return { items, rounds: items.map((x) => x.r), left, full, tag, isNew };
  }
  // 全部單玩清單都玩過了：可以選「重玩最久以前玩過的」
  const allSpent = () => { const save = saveCur(), pool = singlePool(); return !!save && !G.replaySince && pool.length > 0 && pool.every(isPlayed); };
  function replayOld() {
    if (!allSpent()) return;
    Object.assign(G, { replaySince: new Date().toISOString(), replay: {}, plans: {}, roundPicks: {}, nobgm: {}, pickView: 'cards' });
    Q.sound.play('start'); flash('重玩最久以前玩過的（紀錄不清除）'); show('pick');
  }
  function setGroup(i) {
    const g = groupList()[i]; if (!g) return null;
    if (!(G.chase && G.chase.settled)) chaseClear();   // 換題組：還沒結算確認的追分紀錄當下清掉（已結算的留著，Z 仍可撤回整關；本場已追分，不會再追）
    G.pickSel = i;
    G.group = g.key; G.groupName = g.name || ''; G.groupDesc = g.desc || '';
    G.groupRounds = groupPlan(g).keys.filter((k) => Q.findRound(k));
    return g;
  }
  // 開始題組：key＝指定從哪一關開始；沒給＝第一個還沒玩的關卡（都沒玩過就是第 1 關）
  function startGroup(i, key) {
    const g = groupList()[i]; if (!g) return;
    if (!groupOwnRounds(g).length) { flash('這個題組沒有可以玩的關卡'); Q.sound.play('error'); return; }
    const st = groupState(g);
    if (!st.items.length) { flash('這個題組沒有已核准的關卡'); Q.sound.play('error'); return; }
    const it = key ? st.items.find((x) => x.r.key === key) : st.items.find((x) => !x.done);
    if (st.full || !it || it.done) { flash(key ? '這一關玩過了' : '這個題組的關卡都玩過了'); Q.sound.play('error'); return; }
    const r = it.r;
    Q.sound.unlock(); Q.sound.play('whoosh');
    if (!G.plans[g.key]) { const p = groupPlan(g); G.plans[g.key] = p; Object.assign(G.replay, p.replay); }
    G.set = null; setGroup(i);
    G.quick = ''; G.pickView = 'cards'; G.startKey = 'round:' + r.key;
    show('loading');
  }
  const launch = () => (G.startKey ? startRound(G.startKey) : show('pick'));
  // 單玩一關：照常計分、沿用目前的組別
  function startSingle(key) {
    const r = Q.findRound(key); if (!r || !Q.roundTheme(r) || !approvedOk(r)) return;
    if (isPlayed(r)) { flash('這一關玩過了'); Q.sound.play('error'); return; }
    Q.sound.unlock(); Q.sound.play('start');
    if (!(G.chase && G.chase.settled)) chaseClear();
    G.set = null; Object.assign(G, { quick: catOf(r), group: '', groupName: '', groupDesc: '', groupRounds: [], startKey: '', pickView: 'cards' });
    startRound('round:' + r.key);
  }
  // 隨機開始：這個主題沒玩過的關卡挑一關
  function randomStart(name) {
    const c = catList().find((x) => x.name === name); if (!c) return;
    if (!c.left.length) { flash('這個主題的關卡都玩過了'); Q.sound.play('error'); return; }
    let pool;
    if (G.replaySince) {   // 重玩：最久以前玩過的先
      const save = saveCur(), day = (r) => lastTs(r, save).slice(0, 10), first = c.left.map(day).sort()[0];
      pool = c.left.filter((r) => day(r) === first);
    } else {   // 新加的關卡優先
      const top = c.left.map(addedOf).sort().pop();
      pool = c.left.filter((r) => addedOf(r) === top);
    }
    startSingle(pool[Math.floor(Math.random() * pool.length)].key);
  }
  // 單玩一關結束（或按 Q）：回到選題組或選關卡
  function quickHome() {
    G.quick = ''; G.set = null; G.pickView = 'cards';
    show('pick');
  }
  function openList(view, v) {
    if (view === 'group') { const g = groupList()[+v]; if (!g) return; const st = groupState(g); if (st.full) { flash(st.items.length ? '這個題組的關卡都玩過了' : '這個題組沒有已核准的關卡'); Q.sound.play('error'); return; } G.pickGroup = +v; G.pickSel = +v; }
    else { const i = catList().findIndex((c) => c.name === v); if (i < 0) return; G.pickCat = v; G.pickSel = groupList().length + i; }
    G.pickView = view; G.listSel = 0; Q.sound.play('option', 1); show('pick');
  }
  // 上一頁：列表頁回選題組／關卡頁；比賽進行中的選題組／關卡頁不再回分組（要重新分組走 ⚙ 設定）
  function pickBack() {
    if (G.pickView !== 'cards') { G.pickView = 'cards'; return show('pick'); }
    if (G.started) return flash('比賽進行中，要重新分組請到 ⚙ 設定');
    show('teams');
  }
  // ⚙「重新分組」：記下目前的組別，「回到比賽」時分數原封不動
  function openRegroup() {
    G.regroup = G.teams.map((t) => Object.assign({}, t));
    G.pickView = 'cards'; show('teams');
  }
  // 回到比賽（不歸零）：分組頁上少掉的組（例如手機斷線）補回來
  function backToGame() {
    const old = G.regroup || [];
    for (let i = G.teams.length; i < old.length; i++) G.teams[i] = old[i];
    G.regroup = null; nameTeams();
    G.set = null; G.quick = ''; G.pickView = 'cards';
    show('pick');
  }
  // 開始頁「繼續比賽」：回到選題組或選關卡（組別、分數照舊）
  const ongoing = () => { if (G.started) return G; const s = latest(); return s && s.started && s.teams && s.teams.length && sameSave(s) ? s : null; };
  function continueGame(cat) {
    const s = ongoing(); if (!s) return;
    if (s !== G) G = Object.assign(fresh(), s);
    chaseMigrate();
    G.set = null; G.quick = ''; G.pickView = 'cards'; G.regroup = null; Q.sound.unlock();
    Q.loadRounds().then(() => (cat ? openList('theme', cat) : show('pick')));
  }
  // 開始頁分類色卡：有進行中的比賽＝直接到該分類的關卡頁；沒有＝先分組，按「進入遊戲」後到該分類的關卡頁
  function titleCat(name) {
    if (ongoing()) return continueGame(name);
    startFlow(); G.startCat = name;
  }
  const canResumeNow = () => !!(saved && saved.teams && saved.teams.length && !['title', ...(saved.started ? ['pick', 'teams', 'saves'] : [])].includes(saved.screen) && sameSave(saved));
  function pickEdit() { G.pickView = 'cards'; G.quick = ''; show('pick'); }
  const listItems = () => [...screenEl.querySelectorAll('.lv-card:not(:disabled)')];

  /* ---------- 團存檔畫面（F-09）：選存檔｜新增｜改名｜管理（改名、清紀錄、刪除、復原）；匯出、匯入只在電腦 ---------- */
  let SV = { view: 'list', sel: 0, id: '', from: '', armed: '' };   // from＝按「換存檔」前的畫面（選回同一個就回去）
  let armTimer = 0;
  // 兩次確認：第一次回傳 false 並記住，4 秒內再按一次才回傳 true
  function armed(what, msg) {
    if (SV.armed === what) { SV.armed = ''; clearTimeout(armTimer); return true; }
    SV.armed = what; clearTimeout(armTimer);
    armTimer = setTimeout(() => { SV.armed = ''; refreshSaves(); }, 4000);
    flash(msg); Q.sound.play('error'); refreshSaves();
    return false;
  }
  const dayText = (t) => (!t ? '還沒玩過' : t === Saves.OLD ? '日期不明' : (() => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()}`; })());
  function saveStats(save) {
    const pool = singlePool(), left = pool.filter((r) => !spent(r, save)).length;
    return { total: pool.length, left, played: pool.length - left };
  }
  const saveWarn = (st) => (!st.total ? '' : !st.left ? '這團全部玩過了' : st.left < 10 ? '剩不到一組題組（10 關）了' : '');
  const agoText = (t) => {
    if (!t || t === Saves.OLD) return '';
    const day = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()), n = Math.round((day(new Date()) - day(new Date(t))) / 86400000);
    return n <= 0 ? '（今天）' : `（${n} 天前）`;
  };
  // 開始頁、選題組頁、展開頁頂端的「目前存檔」
  function saveHead(inline) {
    const s = saveCur(); if (!s) return '';
    const st = inline ? null : saveStats(s);
    return `<div class="sv-head${inline ? ' inline' : ''}">目前存檔<b>${esc(s.name)}</b>${audTag()}${st ? `<span>${s.last ? `上次玩 ${dayText(s.last)}` : dayText(s.last)}｜玩過 ${st.played} 關</span>` : ''}<button type="button" class="btn small ghost" data-sv="switch">換存檔</button></div>`;
  }
  function openSaves(from) {
    SV = { view: 'list', sel: Math.max(0, Saves.list().findIndex((s) => s.id === SID)), id: '', from: from || '', armed: '' };
    Q.sound.play('option', 1); show('saves');
  }
  function refreshSaves() {
    if (G.screen !== 'saves') return;
    const a = document.activeElement;
    if (a && a.id === 'sv-name') return;   // 打字中不重畫
    RENDER.saves(); broadcast();
  }
  // 選定一個存檔
  function chooseSave(id) {
    const s = Saves.get(id); if (!s) return;
    const other = !!(G.started && G.saveId && G.saveId !== id);   // 換成別團：這一場要重新分組
    if (other && G.teams.some((t) => t.score !== 0) && !armed('switch:' + id, `目前有分數，再按一次換成「${s.name}」並重新分組`)) return;
    const from = SV.from, same = G.saveId === id;
    SID = id; Saves.select(id);
    SV = { view: 'list', sel: 0, id: '', from: '', armed: '' };
    Q.sound.play('whoosh');
    if (from && same) return show(from);
    if (other) {   // 換存檔一定重新分組（F-09）
      G = fresh(); Q.remove('game'); saved = null;
      return startFlow();
    }
    if (!same) { G = fresh(); G.saveId = id; }
    show('title');
  }
  function submitName(name) {
    name = Saves.cleanName(name);
    if (!name) { flash('請輸入名稱'); Q.sound.play('error'); return; }
    if (SV.view === 'rename') {
      if (!Saves.rename(SV.id, name)) { flash('已經有同名的存檔'); Q.sound.play('error'); return; }
      SV.view = 'manage'; SV.id = ''; Q.sound.play('option', 1); return show('saves');
    }
    const had = Saves.byName(name);
    if (had) flash(`已經有「${had.name}」，直接用這個存檔`);
    chooseSave(had ? had.id : Saves.create(name));
  }
  function savesView(view, id) {
    Object.assign(SV, { view, id: id || '', armed: '' });
    if (view === 'list') SV.sel = Math.max(0, Saves.list().findIndex((s) => s.id === SID));
    Q.sound.play('option', 1); show('saves');
  }
  function savesBack() {
    if (SV.view === 'rename') return savesView('manage');
    if (SV.view !== 'list') return savesView('list');
    if (SV.from && SID && Saves.get(SID) && (!G.saveId || G.saveId === SID)) { const f = SV.from; SV.from = ''; return show(f); }
  }
  function saveClear(id) {
    const s = Saves.get(id); if (!s || !armed('clear:' + id, `再按一次清掉「${s.name}」的全部紀錄`)) return;
    Saves.clear(id);
    if (id === SID) forgetActivity();
    flash(`已清掉「${s.name}」的紀錄（可以復原一次）`); Q.sound.play('minus'); refreshSaves();
  }
  function saveDelete(id) {
    const s = Saves.get(id); if (!s || !armed('delete:' + id, `再按一次刪除「${s.name}」`)) return;
    Saves.remove(id);
    if (id === SID) { SID = ''; SV.from = ''; }
    flash(`已刪除「${s.name}」（可以復原一次）`); Q.sound.play('minus'); refreshSaves();
  }
  function saveUndo() {
    const u = Saves.undoInfo(); if (!u) return;
    const id = Saves.undo(); if (!id) return;
    if (id === SID) forgetActivity();
    flash(`已復原「${u.name}」`); Q.sound.play('plus'); refreshSaves();
  }
  function saveExport() {
    const data = Saves.exportData();
    if (!data.saves.length) { flash('還沒有存檔可以匯出'); return; }
    try {
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }));
      const a = document.createElement('a'), d = new Date(), p2 = (n) => String(n).padStart(2, '0');
      a.href = url; a.download = `CHILL團存檔_${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}.json`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      flash(`已匯出 ${data.saves.length} 個存檔`);
    } catch (e) { flash('匯出失敗，請再試一次'); }
  }
  const importInput = document.createElement('input');
  importInput.type = 'file'; importInput.accept = '.json,application/json'; importInput.id = 'sv-file'; importInput.hidden = true;
  document.body.appendChild(importInput);
  importInput.addEventListener('change', () => {
    const f = importInput.files && importInput.files[0]; importInput.value = '';
    if (!f) return;
    const bad = () => { flash('這個檔案不是團存檔'); Q.sound.play('error'); };
    if (f.size > 5e6) return bad();
    f.text().then((t) => {
      let data = null; try { data = JSON.parse(t); } catch (e) { return bad(); }
      const r = Saves.importData(data);
      if (!r) return bad();
      forgetActivity();
      flash(`匯入完成：新增 ${r.added} 個、合併 ${r.merged} 個`); Q.sound.play('plus'); refreshSaves();
    }).catch(bad);
  });
  function savesDo(cmd) {
    const i = cmd.indexOf(':'), k = i < 0 ? cmd : cmd.slice(0, i), id = i < 0 ? '' : cmd.slice(i + 1);
    switch (k) {
      case 'switch': return openSaves(G.screen);
      case 'use': return chooseSave(id);
      case 'new': return savesView('new');
      case 'manage': return savesView('manage');
      case 'list': return savesView('list');
      case 'back': return savesBack();
      case 'ok': return submitName(($('#sv-name') || {}).value);
      case 'rename': return savesView('rename', id);
      case 'clear': return saveClear(id);
      case 'delete': return saveDelete(id);
      case 'undo': return saveUndo();
      case 'export': return saveExport();
      case 'import': return importInput.click();
    }
  }
  function savesEnter() {
    if (SV.view === 'new' || SV.view === 'rename') return savesDo('ok');
    if (SV.view !== 'list') return;
    const list = Saves.list();
    if (SV.sel >= list.length) return savesView('new');
    chooseSave(list[SV.sel].id);
  }
  function savesKey(e) {
    const k = e.key;
    if (['f', 'F', 'm', 'M', 'p', 'P', 'o', 'O', 'h', 'H', 'b', 'B', '.'].includes(k)) return false;   // 全螢幕、音效、手機連線、設定照常
    if ((k === 'Enter' || k === ' ') && e.target.closest('#screen button')) return true;
    if (k === 'Escape' || k === 'PageUp') { e.preventDefault(); savesBack(); return true; }
    if (k === 'Enter' || k === 'PageDown' || k === ' ') { e.preventDefault(); savesEnter(); return true; }
    const d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -4, ArrowDown: 4 }[k];
    if (d != null && SV.view === 'list') {
      e.preventDefault();
      const n = Saves.list().length + 1;
      SV.sel = Math.max(0, Math.min(n - 1, SV.sel + d)); Q.sound.play('option', SV.sel % 5); RENDER.saves(); broadcast();
    }
    return true;
  }
  // 存檔資料從檔案合併進來、或別的地方改了：畫面重畫
  function savesChanged() {
    if (SID && !Saves.get(SID)) { SID = ''; if (G.screen !== 'saves' && !G.set) return openSaves(); }
    if (overlay) return;
    if (G.screen === 'saves') return refreshSaves();
    if (G.screen === 'title' || G.screen === 'pick') { RENDER[G.screen](); broadcast(); }
  }
  // 舊版「已玩過的關卡」紀錄轉進「預設」存檔（只做一次，舊資料留著不刪）
  function migratePlayed() {
    const FLAG = 'chill-saves-legacy';
    try {
      if (localStorage.getItem(FLAG)) return;
      const a = JSON.parse(localStorage.getItem('chill-free-played') || '[]');
      if (Array.isArray(a) && a.length) {
        const qids = new Set(), assets = new Set();
        a.map((k) => Q.findRound(k)).filter(Boolean).forEach((r) => { allQsOf(r).forEach((q) => { qids.add(q.id); assetKeys(q).forEach((x) => assets.add(x)); }); songKeys(r).forEach((x) => assets.add(x)); });
        Saves.legacy(a.filter((k) => typeof k === 'string'), [...qids], [...assets]);
      }
      localStorage.setItem(FLAG, '1');
    } catch (e) { /* 讀不到舊紀錄就算了 */ }
  }
  function markSel() {
    if (G.pickView === 'cards') screenEl.querySelectorAll('.pc').forEach((c, i) => c.classList.toggle('on', i === G.pickSel));
    else listItems().forEach((c, i) => c.classList.toggle('on', i === G.listSel));
    persist(); broadcast();
  }
  function pickMove(d) {
    const cards = G.pickView === 'cards';
    const n = cards ? screenEl.querySelectorAll('.pc').length : listItems().length; if (!n) return;
    const cur = cards ? G.pickSel : G.listSel, to = Math.max(0, Math.min(n - 1, (cur || 0) + d));
    if (cards) G.pickSel = to; else G.listSel = to;
    Q.sound.play('option', to % 5); markSel();
  }
  // Enter／翻頁器下一頁：選中的題組＝開始遊戲、主題＝隨機開始；列表頁＝開始選中的關卡
  function pickDone() {
    if (G.pickView !== 'cards') { const b = listItems()[G.listSel || 0]; if (b) b.click(); return; }
    const ng = groupList().length, i = G.pickSel || 0;
    if (i < ng) return startGroup(i);
    const c = catList()[i - ng]; if (c) randomStart(c.name);
  }
  function pickKey(e) {
    const k = e.key, cards = G.pickView === 'cards';
    if (k === 'Escape' || k === 'PageUp' || (!cards && k === 'ArrowLeft')) { e.preventDefault(); pickBack(); return true; }
    if ((k === 'Enter' || k === ' ') && e.target.closest('#screen button')) return true;   // 焦點在按鈕上：照按鈕本身的動作
    if (k === 'Enter' || k === 'PageDown') { e.preventDefault(); pickDone(); return true; }
    const ng = groupList().length;
    if (k === ' ') {
      e.preventDefault();
      if (!cards) { pickDone(); return true; }
      const i = G.pickSel || 0;
      if (i < ng) openList('group', i); else { const c = catList()[i - ng]; if (c) openList('theme', c.name); }
      return true;
    }
    const d = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
    if (d) { e.preventDefault(); if (cards && +d[1] <= ng) pickMove(+d[1] - 1 - (G.pickSel || 0)); return true; }
    if (cards) {
      const i = G.pickSel || 0, down = i < ng ? Math.min(i + ng, ng + catList().length - 1) - i : 0, up = i >= ng ? Math.min(i - ng, ng - 1) - i : 0;
      const mv = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: up, ArrowDown: down }[k];
      if (mv != null) { e.preventDefault(); if (mv) pickMove(mv); return true; }
    } else {
      const cols = screenEl.querySelector('.lv.dense') ? 6 : 5, mv = { ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols }[k];
      if (mv != null) { e.preventDefault(); pickMove(mv); return true; }
    }
    return false;
  }
  /* 舊的多選題組（已不顯示，程式保留） */
  function togglePick(key) {
    const r = Q.findRound(key); if (!r || r.demo) return;
    const i = G.picked.indexOf(key);
    if (i >= 0) G.picked.splice(i, 1); else G.picked.push(key);
    Q.sound.play(i >= 0 ? 'minus' : 'option', G.picked.length);
    savePicks(); preloadPicked();
  }
  // 隨機：4 個一般題組＋1 個音樂題組，同一個 family 只挑一個；照 rounds.json 的順序排
  function randomPicks() {
    const rs = playable(), fam = (r) => r.family || r.key;
    const groups = (music) => { const g = {}; rs.filter((r) => !!r.music === music).forEach((r) => (g[fam(r)] = g[fam(r)] || []).push(r)); return Object.values(g); };
    const one = (list) => list[Math.floor(Math.random() * list.length)];
    const draw = () => {
      const main = Q.shuffle(groups(false), Math.random).slice(0, 4).map(one), mus = groups(true).length ? [one(groups(true).map(one))] : [];
      return rs.filter((r) => main.includes(r)).concat(mus).map((r) => r.key);
    };
    const before = pickedOrder().map((r) => r.key).join();
    let pick = draw();
    for (let k = 0; k < 6 && pick.join() === before; k++) pick = draw();
    G.picked = pick; savePicks(); preloadPicked();
    Q.sound.play('start');
  }
  const ctxFor = (q) => {
    const c = { flow: (GALLERY && galleryFlow) || eff().reveal.flow, opts: G.set && G.set.opts && G.set.opts[q.id] };
    const ci = carryInfo(q); if (ci) c.carry = ci;
    const cn = carryNext(q); if (cn) c.carryNext = cn;
    if (Q.portraitOf(q, c) === true) c.pt = true;   // 直式照片版型（乙排法）：題目圖片高大於寬（js/media.js Q.portraitOf）
    return c;
  };
  const planFor = (q) => Q.types[q.type].plan(q, ctxFor(q));
  let phones = 0;   // 已連線的手機數
  const dual = () => settings.global.dual.enabled || phones > 0;
  const phoneMode = () => !!Q.relay;

  /* ---------- 舞台縮放（固定 1920×1080） ---------- */
  const stage = $('#stage');
  const fit = () => {
    const s = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
    stage.style.transform = `translate(-50%, -50%) scale(${s})`;
  };
  window.addEventListener('resize', fit); fit();
  // 畫面固定不捲動（按鈕取得焦點、捲到可見範圍時，舞台不會被推歪）
  window.addEventListener('scroll', () => { if (window.scrollX || window.scrollY) window.scrollTo(0, 0); });
  document.documentElement.style.setProperty('--fs', '1');

  /* ---------- 主題外觀 ---------- */
  let curTheme = null;
  function applyTheme(t) {
    curTheme = t || null;
    const root = document.documentElement;
    const pal = Q.palette(t, disp);
    Object.keys(Q.PALETTE_VARS).forEach((k) => root.style.setProperty(Q.PALETTE_VARS[k], pal[k]));
    stage.dataset.theme = t ? t.key : '';
    root.dataset.tone = pal.tone;
    if (pal.tone === 'light') root.style.setProperty('--glow-cold', Q.backdrop(disp).light.coldGlow);
    else root.style.removeProperty('--glow-cold');
    stage.dataset.decor = (t && t.decor && disp.decor && disp.mode !== 'contrast') ? t.decor : '';
    stage.dataset.mode = disp.mode;
    Q.sound.theme(t);
  }

  /* ---------- 投影調整（按 V） ---------- */
  let disp = Q.getDisplay();
  function applyDisplay() {
    const root = document.documentElement;
    root.style.setProperty('--fs', String((+disp.fs || 100) / 100));
    const b = +disp.bright || 0;
    root.style.setProperty('--shade-color', b < 0 ? '#000' : '#fff');
    root.style.setProperty('--shade-op', String(Math.min(0.8, Math.abs(b) / 100)));
    const bd = Q.backdrop(disp);
    root.dataset.bd = disp.backdrop;
    ['bg1', 'panel', 'accent', 'muted'].forEach((k) => root.style.setProperty('--bd-' + k, bd[k]));
    root.style.setProperty('--bd-line', bd.cardLine);
    const m = Math.max(0, Math.min(12, +disp.margin || 0)) / 100;
    $('#safe').style.transform = m ? `scale(${1 - 2 * m})` : '';
    applyTheme(curTheme);
  }
  function setDisp(patch) {
    disp = Q.setDisplay(patch);
    applyDisplay();
    if (!$('#dock').hidden) renderDock();
    broadcast();
  }
  // 範例畫面：用第一個主題的第一題，顯示公布答案後的樣子，方便檢查投影顏色
  let sampleOn = false;
  function showSample() {
    const t = Q.themeList()[0]; const q = t && Q.active(t.key)[0];
    if (!q) return;
    sampleOn = true;
    applyTheme(t);
    stage.dataset.screen = 'q';
    screenEl.innerHTML = `
      <div class="qs">
        <header class="q-head"><span class="q-pill">${esc(t.name)}</span><span class="q-no">Q01<small> / 10</small></span>
          <span class="q-level l1">簡單</span><span class="q-level l2">中等</span><span class="q-level l3">困難</span><span class="grow"></span>
          <span class="sample-tag">範例畫面｜按任意鍵返回</span></header>
        <div class="q-body" id="qbody"></div>
      </div>`;
    const ty = Q.types[q.type], body = $('#qbody');
    const ctx = { flow: 'direct', opts: ty.build ? ty.build(q, 4, Q.rng(1)) : null };
    ty.mount(body, q, ctx);
    const rv = ty.plan(q, ctx).reveal; ty.step(body, q, ctx, rv, rv);
    const bar = $('#scorebar'); bar.hidden = false;
    const teams = G.teams.length ? G.teams : [0, 1, 2, 3].map((i) => ({ name: `第 ${i + 1} 組`, color: ['#FF6B6B', '#FFB443', '#3DD6C6', '#5B8CFF'][i], score: i * 2 }));
    bar.innerHTML = teams.map((tm, i) => `<div class="sb-team" style="--c:${tm.color}"><span class="sb-key">${i + 1}</span><span class="sb-name">${esc(tm.name)}</span><b class="sb-score">${tm.score}</b></div>`).join('');
  }
  function endSample() { if (!sampleOn) return false; sampleOn = false; show(G.screen); return true; }

  function openDock() { $('#dock').hidden = false; renderDock(); }
  function closeDock() { $('#dock').hidden = true; $('#dock').innerHTML = ''; endSample(); }
  function renderDock() {
    const d = disp, el = $('#dock'), [bl, bh] = Q.brightRange(d);
    el.innerHTML = `
      <div class="dock-box">
        <header><h2>投影調整</h2><button type="button" class="btn small ghost" data-act="closedock">完成</button></header>
        <p class="dock-tip">邊看投影邊調整，只會存在這台電腦。</p>
        <div class="dock-row"><span>背景模式</span>
          <div class="seg">${Q.MODES.map(([k, n]) => `<button type="button" class="${d.mode === k ? 'on' : ''}" data-mode="${k}">${n}</button>`).join('')}</div>
        </div>
        ${d.mode === 'custom' ? `<div class="dock-row"><span>背景顏色</span><div class="swatches">${Q.CUSTOM_COLORS.map(([h, n]) => `<button type="button" class="${d.custom === h ? 'on' : ''}" data-swatch="${h}" style="--sw:${h}"><i></i>${n}</button>`).join('')}</div></div>` : ''}
        <label class="dock-row"><span>背景亮度<small>${bl === bh ? '（高對比模式不調整）' : `（${bl}～+${bh}）`}</small><b>${d.bright > 0 ? '+' : ''}${d.bright}</b></span><input type="range" id="d-bright" min="${bl}" max="${bh}" step="5" value="${d.bright}" data-disp="bright" ${bl === bh ? 'disabled' : ''}></label>
        <label class="dock-row"><span>文字大小 <b>${d.fs}%</b></span><input type="range" id="d-fs" min="80" max="130" step="5" value="${d.fs}" data-disp="fs"></label>
        <label class="dock-row"><span>畫面邊界 <b>${d.margin}%</b></span><input type="range" id="d-margin" min="0" max="12" step="1" value="${d.margin}" data-disp="margin"></label>
        <label class="dock-check"><input type="checkbox" id="d-decor" data-disp="decor" ${d.decor ? 'checked' : ''} ${d.mode === 'contrast' ? 'disabled' : ''}> 背景裝飾動畫${d.mode === 'contrast' ? '（高對比模式不顯示）' : ''}</label>
        <div class="dock-foot"><button type="button" class="btn small ghost" data-act="dockreset">恢復預設</button><button type="button" class="btn small ghost" data-act="docksample">顯示範例題目</button></div>
      </div>`;
  }

  /* ---------- 畫面切換 ---------- */
  const screenEl = $('#screen');
  function show(screen) {
    goReset();   // 換頁：還沒蓋完的章、3、2、1、排定中的播放一律取消
    if (overlay && overlay.kind === 'jump') { overlay = null; $('#overlay').hidden = true; $('#overlay').innerHTML = ''; }
    if (GALLERY && (screen === 'title' || screen === 'menu' || screen === 'result')) screen = 'gallery';
    if (screen === 'title' && !PREVIEW && !GALLERY && !(SID && saveCur())) screen = 'saves';   // 沒選存檔：先選存檔
    if (carryT) { clearTimeout(carryT); carryT = 0; carryFn = null; }
    carrySeq++;
    if (screen !== 'q' && carryHand) { carryHand.v._carryKeep = false; carryHand = null; }
    if (screen === 'q' && !carryHand && G.screen === 'q' && carryQi === G.qi) {   // 同一題重畫（例：改設定）：carry 影片照樣接著播
      const cv = $('#qbody .carry-media video'); if (cv) { cv._carryKeep = true; carryHand = { v: cv, rect: null }; }
    }
    Q.stopMedia(); if (!matView.hidden) { matView.hidden = true; matView.innerHTML = ''; matTimerWas = false; }
    const tk = screen === 'q' ? 'q' + G.qi : screen;   // 換題或換畫面：收掉上一題的加分提示
    if (tk !== toastQ) { clearScoreToasts(); toastQ = tk; }
    if (B && B.key !== (screen === 'q' && G.set ? G.set.ids[G.qi] + '#' + G.qi : '')) buzzEnd();   // 離開這一題：搶答結束
    G.screen = screen;
    G.teams.forEach((t, i) => { t.color = TEAM_COLORS[i]; });   // 組別顏色照順序固定；舊存檔裡的色碼一併換掉
    stage.dataset.screen = screen;
    stage.classList.remove('portrait');   // 直式照片版型只有題目頁用到，RENDER.q 會再加回去
    stage.classList.toggle('spec2', !!(G.set && G.set.round && G.set.round.spec2));   // 示範關（新規格預覽）才有；一般流程永遠沒有這個 class
    if (screen === 'q' && carryHand) screenEl.className = 'screen';   // carry 換題：畫面不整個淡入（影片不能閃）
    else {
      screenEl.className = 'screen enter';
      void screenEl.offsetWidth;
      screenEl.className = 'screen';
    }
    RENDER[screen]();
    if (screen === 'intro' && audOf()) screenEl.insertAdjacentHTML('beforeend', `<div class="aud-corner">${audName()}｜${AUD_NOTE[audOf()]}</div>`);   // 關卡片頭角落
    bgmSync();
    renderExit(); setSync(); renderScorebar(); chaseRender(); renderHints(); persist(); broadcast(); buzzSend(); syncLock();
    if (updInit) { renderUpd(); pollUpd(); }   // 新版本下載小標籤（定義在「控制方式小標籤」後面）
  }

  let ptRedraw = false;   // 直式照片：量到圖片尺寸後重畫同一題（不再播一次出題音效）
  const RENDER = {
    saves() {
      applyTheme(null);
      const list = Saves.list(), ready = singlePool().length > 0;
      const u = Saves.undoInfo();
      const undo = u ? `<button type="button" class="btn ghost sv-undo" data-sv="undo">↶ 復原${u.type === 'delete' ? '刪除' : '清紀錄'}「${esc(u.name)}」</button>` : '';
      const where = Saves.file.on ? `存檔同時寫在這台電腦：${esc(Saves.file.path)}` : '存檔只記在這個瀏覽器；換電腦用「匯出存檔／匯入存檔」';
      let body;
      if (SV.view === 'new' || SV.view === 'rename') {
        const s = SV.view === 'rename' ? Saves.get(SV.id) : null;
        body = `<div class="sv-box"><h1>${s ? '改名' : '新增存檔'}</h1><p class="sv-sub">這群人叫什麼名字？</p>
          <input id="sv-name" class="sv-input" maxlength="16" autocomplete="off" aria-label="存檔名稱" value="${s ? esc(s.name) : ''}">
          <div class="sv-foot"><button type="button" class="btn primary big" data-sv="ok">${s ? '儲存' : '建立並開始'}</button><button type="button" class="btn ghost big" data-sv="back">取消</button></div>
          ${s ? '' : '<p class="sv-sub">新存檔從 0 開始，所有關卡都可以玩</p>'}</div>`;
      } else if (SV.view === 'manage') {
        body = `<div><h1>管理存檔</h1><p class="sv-sub">清紀錄、刪除要按兩次；做之前會自動備份，可以復原一次</p></div>
          <div class="sv-rows">${list.map((s) => { const st = ready ? saveStats(s) : null; return `<div class="sv-row">
            <b>${esc(s.name)}</b><span>${s.last ? `上次玩 ${dayText(s.last)}` : dayText(s.last)}${st ? `｜玩過 ${st.played}／${st.total} 關` : ''}</span>
            <button type="button" class="btn small ghost" data-sv="rename:${esc(s.id)}">改名</button>
            <button type="button" class="btn small ghost${SV.armed === 'clear:' + s.id ? ' arm' : ''}" data-sv="clear:${esc(s.id)}">${SV.armed === 'clear:' + s.id ? '再按一次清掉' : '清紀錄'}</button>
            <button type="button" class="btn small ghost${SV.armed === 'delete:' + s.id ? ' arm' : ''}" data-sv="delete:${esc(s.id)}">${SV.armed === 'delete:' + s.id ? '再按一次刪除' : '刪除'}</button></div>`; }).join('') || '<p class="sv-sub">還沒有存檔</p>'}</div>
          <div class="sv-foot">${undo}<button type="button" class="btn primary" data-sv="list">完成</button></div>`;
      } else {
        SV.sel = Math.max(0, Math.min(list.length, SV.sel));
        body = `<div><h1>選擇存檔</h1><p class="sv-sub">同一群人選同一個存檔，玩過的關卡不會再出現</p></div>
          <div class="sv-grid${list.length > 7 ? ' many' : ''}">${list.map((s, i) => {
            const st = ready ? saveStats(s) : null, warn = st ? saveWarn(st) : '', on = i === SV.sel;
            const c = TEAM_COLORS[[2, 1, 3, 0, 4, 5][i % 6]];
            return `<section class="sv${on ? ' on' : ''}${warn ? ' warn' : ''}" style="--c:${c}" data-sv="use:${esc(s.id)}">
              <h2 class="${[...s.name].length > 7 ? 'long' : ''}">${esc(s.name)}</h2><div class="when">${s.last ? `上次玩：${dayText(s.last)}${agoText(s.last)}` : dayText(s.last)}</div>
              ${st ? `<div class="left">還有<b>${st.left}</b>關沒玩</div><div class="bar">${warn ? `<em>${warn}</em>` : ''}<span>玩過 ${st.played}／${st.total} 關</span><i><u style="width:${st.total ? (st.played / st.total) * 100 : 0}%"></u></i></div>` : '<div class="left">讀取中…</div><div class="bar"></div>'}
              <button type="button" class="btn ${on ? 'primary' : 'ghost'}" data-sv="use:${esc(s.id)}">${SV.armed === 'switch:' + s.id ? '再按一次換存檔' : on ? '用這個存檔' : '選這個'}</button></section>`; }).join('')}
            <button type="button" class="sv new${SV.sel === list.length ? ' on' : ''}" data-sv="new"><b>＋</b><span>新增存檔</span></button></div>
          <div class="sv-foot">${SV.from && SID ? '<button type="button" class="btn ghost" data-sv="back">← 返回</button>' : ''}
            <button type="button" class="btn ghost" data-sv="export"${list.length ? '' : ' disabled'}>匯出存檔</button><button type="button" class="btn ghost" data-sv="import">匯入存檔</button>
            <button type="button" class="btn ghost" data-sv="manage"${list.length ? '' : ' disabled'}>管理（改名・清紀錄・刪除）</button>${undo}</div>`;
      }
      screenEl.innerHTML = `<div class="sv-wrap">${body}<p class="sv-where">${where}</p>${SV.view === 'list' ? '<p class="sv-sub keyhint">←→ 選擇｜Enter 確定</p>' : ''}</div>
        <div class="corner-info">${esc(offline.text)}${updateReady ? '　<button class="link" data-act="update" type="button">套用新版本</button>' : ''}</div>`;
      const inp = $('#sv-name'); if (inp && role === 'main') { inp.focus(); inp.select(); }
      if (updateReady) applyUpdate();
    },

    gallery() {
      const themes = Q.themeList();
      const tk = G.galTheme && Q.themes[G.galTheme] ? G.galTheme : (themes[0] && themes[0].key);
      G.galTheme = tk;
      applyTheme(Q.themes[tk]);
      const flow = galleryFlow || eff().reveal.flow;
      const list = Q.GALLERY_LIST || [];
      screenEl.innerHTML = `
        <div class="gallery">
          <header class="gal-head">
            <div><h1>版型展示</h1><p>點一個版型開始播放，按 → 前進、Q 回到這裡、V 投影調整、L 重播影音</p></div>
            <div class="gal-ctl">
              <label>主題配色 <select id="gal-theme">${themes.map((t) => `<option value="${t.key}" ${t.key === tk ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select></label>
              <div class="seg3">${[['direct', '直接公布'], ['stagger', '先題目後選項'], ['eliminate', '刪去法']].map(([k, n]) => `<button type="button" class="${flow === k ? 'on' : ''}" data-gflow="${k}">${n}</button>`).join('')}</div>
            </div>
          </header>
          <div class="gal-grid">${list.map((g) => `
            <button type="button" class="gal-card" data-gal="${g.tpl}">
              <span class="gal-tpl">${g.tpl}</span>
              <span class="gal-body"><b>${esc(g.name)}</b><small>${esc(g.desc)}</small><em>${g.ids.length} 題範例</em></span>
            </button>`).join('')}
          </div>
        </div>`;
      const sel = $('#gal-theme'); if (sel) sel.onchange = () => { G.galTheme = sel.value; show('gallery'); };
    },

    title() {
      applyTheme(null);
      const canBack = !!ongoing();
      const canResume = canResumeNow();
      screenEl.innerHTML = `
        ${saveHead(false)}
        <div class="title-wrap">
          <div class="title-logo"><span class="logo-en">CHILL</span><span class="logo-tc">益智問答</span></div>
          <div class="title-rounds">${catList().filter((c) => CATS.includes(c.name)).map((c) => `<button type="button" data-titlecat="${c.name}" style="--c:${CAT_COLOR[c.name]}">${c.name}<small>剩 ${c.left.length}／${c.rounds.length} 關</small></button>`).join('')}</div>
          <div class="title-actions">
            <button class="btn big primary" data-act="start" type="button">開始</button>
            ${canBack ? '<button class="btn big ghost" data-act="backgame" type="button">選下一關（分數保留）</button>' : ''}
            ${canResume ? '<button class="btn big ghost" data-act="resume" type="button">回到上次停的畫面</button>' : ''}
          </div>
          <p class="title-sub keyhint">按 Enter 開始｜F 全螢幕｜V 投影調整｜O 設定${phoneMode() ? '｜P 手機主持人' : dual() ? '｜P 開啟主持人視窗' : ''}</p>
        </div>
        <div class="pick-keys title-tools" role="group" aria-label="常用功能">${[['all', '☰', '所有功能'], ['full', 'F', '全螢幕'], ['phone', 'P', '手機連線'], ['set', 'O', '設定'], ['mute', 'M', '音效開關']].map((k) => `<button type="button" class="pick-key" data-pk="${k[0]}"><kbd>${k[1]}</kbd><span>${k[2]}</span></button>`).join('')}</div>
        <div class="corner-info">${esc(offline.text)}${updateReady ? '　<button class="link" data-act="update" type="button">套用新版本</button>' : ''}</div>`;
      if (updateReady) applyUpdate();
    },

    pick() {
      applyTheme(null);
      planCheck();
      const groups = groupList(), cats = catList();
      const color = (i) => TEAM_COLORS[i % TEAM_COLORS.length];
      if (G.pickView === 'group' && !groups[G.pickGroup]) G.pickView = 'cards';
      if (G.pickView === 'theme' && !cats.some((c) => c.name === G.pickCat)) G.pickView = 'cards';
      const keys = (list) => `<div class="pick-keys" role="group" aria-label="快速鍵">${list.map((k) => `<button type="button" class="pick-key" data-pk="${k[0]}"><kbd>${k[1]}</kbd><span>${k[2]}</span></button>`).join('')}</div>`;
      const common = [['all', '☰', '所有功能'], ['full', 'F', '全螢幕'], ['phone', 'P', '手機連線'], ['set', 'O', '設定'], ['mute', 'M', '音效開關']];
      const scored = G.teams.some((t) => t.score !== 0);
      if (G.pickView !== 'cards') {
        const isG = G.pickView === 'group';
        const g = isG ? groups[G.pickGroup] : null, c = isG ? null : cats.find((x) => x.name === G.pickCat);
        const st = isG ? groupState(g) : null;
        const items = isG ? st.items : c.rounds.map((r) => ({ r, done: isPlayed(r) }));
        const list = items.map((x) => x.r), save = saveCur(), name = save ? save.name : '';
        const col = isG ? color(G.pickGroup) : CAT_COLOR[c.name];
        const left = items.filter((x) => !x.done).length;
        G.listSel = Math.max(0, Math.min(left - 1, G.listSel || 0));
        let k = 0;
        screenEl.innerHTML = `
          <div class="pk2 lv${list.length > 10 ? ' many' : ''}${list.length > 20 ? ' dense' : ''}" style="--c:${col}">
            <header class="pk2-head">
              <button type="button" class="btn small ghost" data-act="pickback">← 返回</button>
              <h1>${esc(isG ? g.name || g.key : c.name)}</h1>
              ${saveHead(true)}
              <span class="lv-count">已玩 ${list.length - left}／${list.length}</span>
              <button type="button" class="btn small ghost lv-reset" data-reset="${isG ? 'group' : 'theme'}"${(isG ? groupOwnRounds(g).concat(list) : list).some((r) => save && sameRounds(r).some((k) => save.rounds[k])) || left < list.length ? '' : ' disabled'}>重置${isG ? '本題組' : '本主題'}已玩紀錄</button>
            </header>
            <div class="lv-scroll"><div class="lv-grid">${items.map((it, i) => {
              const r = it.r, done = it.done, on = !done && k++ === G.listSel;
              const tag = done ? `<span class="lv-done">${unusable(r) ? '題數不足' : `${esc(name)}玩過`}</span>` : it.again || G.replaySince ? `<span class="lv-done sub">重玩${save && G.replaySince ? `・上次 ${dayText(lastTs(r, save))}` : ''}</span>` : it.from ? '<span class="lv-done sub">遞補</span>' : '';
              const was = it.from && !done ? `<small class="lv-was">${!approvedOk(it.from) ? '原本那關未核准' : isPlayed(it.from) ? `原本那關${esc(name)}玩過` : unusable(it.from) ? '原本那關過濾後題數不足' : elderSkip(it.from) ? '原本那關是新歌' : '原本那關換掉了'}</small>` : '';
              const desc = maskNames(r.desc || '', [r]);
              return `<button type="button" class="lv-card${on ? ' on' : ''}" ${isG ? 'data-from' : 'data-single'}="${esc(r.key)}"${done ? ' disabled' : ''}>
                <span class="lv-no">${isG ? `第 ${i + 1} 關` : i + 1}</span>${tag}
                <b>${esc(rTitle(r))}${r.music ? ' 🎵' : ''}</b>${desc ? `<small>${esc(desc)}</small>` : ''}${was}
              </button>`; }).join('')}</div></div>
            ${keys([['list', '↑↓→', '選擇'], ['go', 'Enter', '開始'], ['back', '← Esc', '返回']].concat(common))}
          </div>`;
        return;
      }
      const total = groups.length + cats.length;
      G.pickSel = Math.max(0, Math.min(total - 1, G.pickSel || 0));
      screenEl.innerHTML = `
        <div class="pk2">
          <header class="pk2-head">
            <button type="button" class="btn small ghost" data-act="pickback">← 分組</button>
            <h1>選題組或選關卡</h1>
            ${saveHead(true)}
            ${scored ? '<button type="button" class="btn small ghost pk2-rank" data-act="ranking">🏆 最終排名</button>' : ''}
          </header>
          <div class="pk2-body">
            ${apprOn() && apprLoaded && !cats.length && !groups.some((g) => groupState(g).items.length) ? '<div class="sv-alert"><b>沒有已核准的關卡</b><span>到 ⚙ 設定關掉「只顯示已核准關卡」就會全部出現</span></div>' : ''}
            ${allSpent() ? '<div class="sv-alert"><b>這團全部玩過了</b><span>紀錄不會自動清掉</span><button type="button" class="btn primary" data-act="replayold">重玩最久以前玩過的</button></div>' : G.replaySince ? '<div class="sv-alert"><b>重玩中</b><span>依上次玩的日期，由舊到新遞補</span></div>' : ''}
            ${total ? `<div class="pk2-grid" style="--n:${Math.max(5, groups.length)}">${groups.map((g, i) => {
              const st = groupState(g), none = st.full;
              return `<section class="pc pc-group${i === G.pickSel ? ' on' : ''}${none ? ' full' : ''}" style="--c:${color(i)}">
                <h2>${esc(g.name || g.key)}</h2>
                ${st.tag ? `<span class="pc-tag${st.isNew ? ' new' : ''}">${st.tag}</span>` : ''}
                ${g.desc ? `<p class="pc-desc">${esc(g.desc)}</p>` : `<ul>${groupOutline(g).map((o) => `<li><b>${esc(o.name)}</b><span>${o.n} 關</span></li>`).join('')}</ul>`}
                <div class="pc-act"><button type="button" class="btn ghost" data-expand="${i}"${none ? ' disabled' : ''}>展開</button><button type="button" class="btn primary" data-group="${i}"${none ? ' disabled' : ''}>開始遊戲</button></div>
              </section>`; }).join('')}</div>
            <div class="pk2-grid" style="--n:${Math.max(5, cats.length)}">${cats.map((c, i) => {
              const done = c.rounds.length - c.left.length;
              return `<section class="pc pc-cat${groups.length + i === G.pickSel ? ' on' : ''}" style="--c:${CAT_COLOR[c.name]}">
                <h2>${esc(c.name)}</h2>
                <div class="pc-prog"><span>剩 ${c.left.length}／${c.rounds.length} 關</span><i><u style="width:${(done / c.rounds.length) * 100}%"></u></i></div>
                <div class="pc-act"><button type="button" class="btn primary" data-random="${esc(c.name)}"${c.left.length ? '' : ' disabled'}>隨機開始</button><button type="button" class="btn ghost" data-cat="${esc(c.name)}">選擇關卡</button></div>
              </section>`; }).join('')}</div>` : '<p class="ps-foot">關卡資料讀取中…</p>'}
          </div>
          ${keys([['move', '←→↑↓', '選擇'], ['go', 'Enter', '開始'], ['open', 'Space', '展開'], ['back', 'Esc', '上一頁']].concat(common))}
        </div>`;
    },

    teams() {
      applyTheme(null);
      if (!G.teams.length) G.teams = Q.load('teams', null) || [];
      if (!G.teams.length) setTeamCount(4);
      autoTeams();
      const n = G.teams.length, auto = liveSlots(), scored = G.teams.some((t) => t.score !== 0);
      screenEl.innerHTML = `
        <div class="teams-page">
          <div class="panel-screen">
            <header class="ps-head"><h1>分組與組名</h1><p>${auto.length ? '依連線的手機自動分組（最多 6 組），組名可以直接改' : '選擇組數，輸入組名或按「隨機」'}</p></header>
            ${auto.length ? `<div class="auto-count">📱 已連線 <b>${auto.length}</b> 支手機，分成 <b>${n}</b> 組</div>` : `<div class="count-row" role="group" aria-label="組數">${[2, 3, 4, 5, 6].map((k) => `<button type="button" class="count${k === n ? ' on' : ''}" data-count="${k}">${k} 組</button>`).join('')}</div>`}
            ${saveCur() ? `<div class="aud-row" role="group" aria-label="對象"><span>對象</span>${AUDS.map(([v, name]) => `<button type="button" class="count${v === audOf() ? ' on' : ''}${v && v === audOf() ? ' special' : ''}" data-aud="${v}">${name}</button>`).join('')}${audOf() ? `<em>${AUD_NOTE[audOf()]}</em>` : ''}</div>` : ''}
            <div class="team-grid n${n}">${G.teams.map((t, i) => `
              <div class="team-card" style="--c:${t.color}">
                <span class="team-no">${i + 1}</span>
                <input id="team-${i}" class="team-input" value="${esc(t.name)}" maxlength="10" aria-label="第 ${i + 1} 組組名">
                ${scored ? `<span class="team-score"><small>${G.started ? '目前' : '示範關'}</small>${t.score} 分</span>` : ''}
                ${auto.includes(i) ? '<span class="team-phone" title="手機已連線">📱✓</span>' : ''}
                <button type="button" class="btn small ghost" data-rand="${i}">隨機</button>
              </div>`).join('')}
            </div>
            <div class="ps-actions">
              <button type="button" class="btn ghost" data-act="randall">全部隨機取名</button>
              ${G.started ? '<button type="button" class="btn ghost" data-act="backgame">回到比賽</button>' : demoOK() ? '<button type="button" class="btn ghost" data-act="demo">試玩示範關</button>' : ''}
              <button type="button" class="btn primary" data-act="teamsdone">進入遊戲</button>
            </div>
            <p class="ps-foot keyhint">比賽中按數字鍵 1～${n} 幫該組加分，Shift + 數字鍵扣分，Z 復原</p>
          </div>
          <div class="join-box" id="join-box" hidden></div>
        </div>
        <div class="pl-badge" id="pl-badge" aria-live="polite"></div>`;
      plUpdate(); renderJoin();
      screenEl.querySelectorAll('.team-input').forEach((inp, i) => inp.addEventListener('input', () => { G.teams[i].name = inp.value; renderScorebar(); persist(); buzzSend(); broadcast(); }));
    },

    loading() {
      applyTheme(null);
      screenEl.innerHTML = `
        <div class="panel-screen center">
          <h1>素材預載中</h1>
          <div class="load-bar"><i id="load-fill"></i></div>
          <p id="load-text">準備中…</p>
          <p class="muted" id="load-offline">${esc(offline.text)}</p>
        </div>`;
      plUpdate();
      preloadPicked().then((missing) => {
        const txt = $('#load-text');
        if (!txt || G.screen !== 'loading') return;
        if (missing.length) {
          txt.innerHTML = `有 ${missing.length} 個檔案讀取失敗：<br><small>${missing.slice(0, 12).map(esc).join('<br>')}${missing.length > 12 ? '<br>…' : ''}</small><br>按「下一步」仍可繼續`;
          Q.sound.play('error');
        } else { txt.textContent = '全部素材已就緒'; setTimeout(() => G.screen === 'loading' && launch(), 250); }
      });
    },

    menu() {
      applyTheme(null);
      G.set = null;
      const themes = Q.themeList();
      const list = groupRoundObjs(), has = list.length > 0, nx = nextRoundObj();
      const themeCards = () => `<div class="theme-grid">${themes.map((t) => {
            const all = Q.active(t.key).length, n = Math.min(Q.effective(t.key).set.count, all);
            return `
            <article class="theme-card" style="--c:${themeGlow(t)}">
              <div class="tc-top"><h2>${esc(t.name)}</h2><p>${esc(t.tagline || '')}</p></div>
              <div class="tc-meta"><span>題庫 ${all} 題</span><span>本次 ${n} 題</span>${G.pending[t.key] ? `<span>題組 #${G.pending[t.key].seed}</span>` : ''}</div>
              <div class="tc-act">
                <button type="button" class="btn primary" data-play="${t.key}">開始這一關</button>
                <button type="button" class="btn ghost" data-preview="${t.key}">預覽題組</button>
              </div>
            </article>`; }).join('')}
            ${Q.topicList().length ? `<article class="theme-card topic-card" style="--c:#2EC4B6">
              <div class="tc-top"><h2>專題</h2><p>一個主角，歌曲、圖片、文字題混在一起</p></div>
              <div class="topic-chips">${Q.topicList().map((t) => `<button type="button" class="topic-chip" data-play="${esc(t.key)}"><b>${esc(t.topic.slice(1))}</b><small>${Q.active(t.key).length} 題</small></button>`).join('')}</div>
            </article>` : ''}
          </div>`;
      let body;
      if (has) {
        const card = (r, i) => {
          const t = Q.themes[Q.roundTheme(r)], done = roundDone(r), isNext = nx === r;
          return `<button type="button" class="round-card${done ? ' done' : ''}${r.music ? ' music' : ''}${isNext ? ' next' : ''}" data-play="round:${esc(r.key)}"${done ? ' disabled' : ''} style="--c:${t ? themeGlow(t) : '#8FE6FF'}">
            <span class="pk-no">${i + 1}</span>
            <span class="rc-no">第 ${i + 1} 關${r.music ? ' 🎵' : ''}</span>
            <span class="rc-name">${esc(rTitle(r))}</span>
            <span class="rc-meta"><span class="rc-mode">${esc(Q.roundModeLabel(r))}</span><span>${nOf(r)} 題</span>${done ? '<span class="rc-done">✓ 已完成</span>' : isNext ? '<span class="rc-next">下一關</span>' : ''}</span>
          </button>`; };
        body = `<section class="round-sec"><div class="round-grid grp-menu">${list.map(card).join('')}</div></section>`;
      } else body = themeCards();   // 讀不到題組時的備援：主題卡
      const nxNo = nx ? list.indexOf(nx) + 1 : 0;
      screenEl.innerHTML = `
        <div class="menu${has ? ' has-rounds has-group' : ''}">
          <header class="menu-head"><div class="ps-head left"><h1>${has ? esc(G.groupName || '題組') : '選擇關卡'}</h1><p>${has ? (nx ? `照順序玩：按 → 開始第 ${nxNo} 關「${esc(rTitle(nx))}」；也可以直接點任一關` : `${list.length} 關都完成了！按 → 或「最終排名」揭曉`) : '每次開始都會依設定隨機抽題'}</p></div>
            ${has || groupList().length ? '<div class="mh-act"><button type="button" class="btn small ghost" data-act="pickedit">← 選題組或選關卡</button></div>' : ''}</header>
          <div class="menu-scroll">${body}</div>
          <div class="menu-actions">
            <button type="button" class="btn primary" data-act="ranking">最終排名</button>
            <button type="button" class="btn ghost" data-act="settings">設定</button>
            <button type="button" class="btn ghost" data-act="display">投影調整</button>
            ${phoneMode() ? '<button type="button" class="btn ghost" data-act="presenter">手機主持人</button>' : dual() ? '<button type="button" class="btn ghost" data-act="presenter">主持人視窗</button>' : ''}
          </div>
        </div>`;
    },

    intro() {
      const t = theme(), e = eff(), r = round();
      applyTheme(t);
      if (r && r.demo) {
        const steps = G.set.ids.map((id) => modeInfo(sq(id), r).name);
        screenEl.innerHTML = `
          <div class="intro round-intro demo-intro">
            <p class="intro-kicker">開始之前</p>
            <h1 class="intro-name">示範關</h1>
            <p class="intro-tag">先熟悉作答方式，練習計分，進入遊戲後歸零</p>
            <ol class="demo-steps">${steps.map((n, i) => `<li><i>${i + 1}</i>${esc(n)}</li>`).join('')}</ol>
            <div class="intro-rules"><span>共 ${G.set.ids.length} 題</span><span class="intro-score">練習計分</span></div>
          </div>`;
        Q.sound.play('whoosh');
        return;
      }
      if (r && chaseOn()) { screenEl.innerHTML = chaseIntroHTML(chaseView(), r); Q.sound.play(G.chase.pub ? 'reveal' : 'whoosh'); return; }
      if (r) {
        // 片頭不寫倒數秒數（老大 2026-12-27：作答方式不同秒數不同，寫一個會以偏概全）
        const no = groupRoundObjs().findIndex((x) => x.key === r.key) + 1, main = maskNames(r.desc || '', [r]) || rTitle(r), tot = groupRoundObjs().length;
        // 上方小字不重複（老大 2026-12-24）：和下面的關卡名稱一樣就不放；單玩「音樂題」「系列關卡」不再加「｜🎵 音樂」
        const kick = r.spec2 ? '開始之前' : no ? `第 ${no}／${tot} 關` : G.quick || '關卡';
        const mus = r.music && !(!no && ['音樂題', '系列關卡'].includes(G.quick));
        screenEl.innerHTML = `
          <div class="intro round-intro title-page">
            ${kick === rTitle(r) ? '' : `<p class="intro-kicker">${esc(kick)}${mus ? '｜🎵 音樂' : ''}</p>`}
            <h1 class="intro-name${[...main].length > 13 ? ' long' : ''}">${esc(main)}</h1>
            <p class="intro-tag">${esc(rTitle(r))}</p>
            <div class="intro-rules"><span>共 ${G.set.ids.length} 題</span><span class="intro-score">${r.spec2 ? '不計分' : esc(roundScoreText(r, G.set.ids))}</span></div>
          </div>`;
        Q.sound.play('whoosh');
        return;
      }
      const sc = e.scoring.mode === 'level' ? `答對 ${e.scoring.level[1]}／${e.scoring.level[2]}／${e.scoring.level[3]} 分（依難度）` : `答對 ${e.scoring.fixed} 分`;
      const flow = { direct: '直接公布答案', stagger: '先出題目，再出選項', eliminate: '逐一刪去錯誤選項' }[e.reveal.flow];
      screenEl.innerHTML = `
        <div class="intro">
          <p class="intro-kicker">ROUND</p>
          <h1 class="intro-name">${esc(t.name)}</h1>
          <p class="intro-tag">${esc(t.tagline || '')}</p>
          <div class="intro-rules"><span>共 ${G.set.ids.length} 題</span><span>${sc}${e.scoring.penalty ? `，答錯扣 ${e.scoring.penaltyPoints} 分` : ''}</span><span>${flow}</span></div>
        </div>`;
      Q.sound.play('whoosh');
    },

    gap() {
      const t = theme(), r = round(), g = gapInfo(G.qi);
      applyTheme(t);
      timerReset(null, false); stage.classList.remove('is-revealed');
      screenEl.innerHTML = `
        <div class="gap">
          <p class="intro-kicker">${esc(r ? rTitle(r) : t.name)}</p>
          <h1 class="gap-title">接下來 <b>${g.n}</b> 題${g.set ? '：' : ''}</h1>
          <div class="gap-mode${g.multi ? ' gap-mode-multi' : ''}">${esc(g.name)}</div>
          ${g.set && g.name !== '系列關卡' ? `<p class="gap-set">${esc(g.label)}${g.caption ? `｜${esc(g.caption)}` : ''}</p>` : ''}
          ${g.how ? `<p class="gap-how">${esc(g.how)}</p>` : ''}
          <p class="gap-range">第 ${g.from}${g.n > 1 ? `～${g.from + g.n - 1}` : ''} 題／共 ${G.set.ids.length} 題</p>
          <p class="ps-foot keyhint">按 → 開始</p>
        </div>`;
      Q.sound.play('whoosh');
    },

    material() {
      const t = theme(), r = round(), sb = setBlock(G.qi), m = (sb && sb.mat) || {}, k = Q.matKind(m);
      applyTheme(t);
      timerReset(null, false); stage.classList.remove('is-revealed');
      screenEl.innerHTML = `
        <div class="mat">
          <header class="mat-head">
            <p class="intro-kicker">${esc(r ? rTitle(r) : t.name)}</p>
            <h1 class="mat-title"><b>${esc(sb ? sb.label : '素材')}</b>${m.caption ? `<span>｜${esc(m.caption)}</span>` : ''}</h1>
          </header>
          <div class="mat-body k-${k}">${matHTML(m)}${k === 'video' || k === 'audio' ? '<p class="mat-status">播放中…</p>' : ''}</div>
          <p class="ps-foot keyhint">${sb ? `接下來 ${sb.n} 題都跟這個素材有關，答題時可以按 R 重播｜` : ''}看完按 → 進入第 1 題${k === 'video' || k === 'audio' ? '｜L 重播' : ''}</p>
        </div>`;
      Q.sound.play('whoosh');
      const box = $('.mat-body');
      setTimeout(() => { if (box.isConnected) matPlay(box, m); }, 450);   // 期間換過頁就不播
    },

    setend() {
      const t = theme(), r = round(), sb = setBlock(G.qi);
      applyTheme(t);
      timerReset(null, false); stage.classList.remove('is-revealed');
      const last = G.qi >= G.set.ids.length - 1, bgm = !!(sb && sb.bgm), ser = !!(sb && sb.ser);
      // 系列關卡打完（老大 2026-12-24）：不寫「系列關卡」「系列 A」，寫題組名稱；題組最後一關打完才寫「題組完成」
      const pub = ser && !(r && r.spec2), allDone = pub && !!G.groupName && groupRoundObjs().length > 0 && !nextRoundObj();
      const kicker = pub ? G.groupName : r ? rTitle(r) : t.name;
      screenEl.innerHTML = `
        <div class="gap set-end${bgm ? ' is-bgm' : ''}">
          ${kicker ? `<p class="intro-kicker">${esc(kicker)}</p>` : ''}
          ${pub ? '' : `<p class="se-kicker">${r && r.spec2 ? '示範關結束' : '這組素材結束'}</p>`}
          <h1 class="se-title"><b>${pub ? (allDone ? '題組完成' : '本關完成') : esc(sb ? sb.label : '素材')}</b>${sb && sb.mat.caption ? `<span>${bgm ? '♪ ' : ''}${esc(sb.mat.caption)}</span>` : ''}</h1>
          ${bgm ? `<div class="g-eq se-eq" aria-hidden="true">${Array.from({ length: 28 }, (_, i) => `<i style="--i:${i}"></i>`).join('')}</div>` : ''}
          <p class="se-done">${sb ? sb.n : 5} 題完成 ✓</p>
          <p class="ps-foot keyhint">按 → ${last ? (GALLERY ? '回到版型展示' : '進入本關結算') : '繼續下一題'}</p>
        </div>`;
      Q.sound.play('fanfare');
    },

    q() {
      const t = theme(), q = curQ(), r = round();
      applyTheme(t);
      const qctx = ctxFor(q);
      if (qctx.pt) stage.classList.add('portrait');
      else if (Q.portraitOf(q, qctx) === null) {   // 還不知道圖片尺寸（沒預載過，例如預覽）：先照一般版型，量到是直式就重畫這一題
        Q.probeDims(Q.ptSrc(q, qctx)).then(() => { if (G.screen === 'q' && curQ() === q && ctxFor(q).pt) { ptRedraw = true; show('q'); } });
      }
      const n = G.set.ids.length, mi = r ? modeInfo(q, r) : null, sb = setBlock(G.qi), sp = !!(r && r.spec2);   // sp：示範關新規格，左上角只留題號／玩法／難易度（2026-12-17 老大）
      screenEl.innerHTML = `
        <div class="qs${r && r.demo ? ' is-demo' : ''}${qctx.pt ? ' pt' : ''}">
          <header class="q-head">
            ${sp ? '' : `<span class="q-pill">${esc(r ? rTitle(r) : t.name)}</span>`}
            ${r && r.demo && mi.how ? `${r.spec2 ? `<span class="q-how">${esc(mi.how)}</span>` : ''}<span class="q-free">${r.spec2 ? '不計分' : '練習計分'}</span>` : ''}
            <span class="q-no">${sp ? `第 ${G.qi + 1}<small>／${n} 題</small>` : `Q${pad(G.qi + 1)}<small> / ${pad(n)}</small>`}</span>
            ${sp && (q.playName || q.play) ? `<span class="q-mode">${esc(q.playName || q.play)}</span>` : ''}
            <span class="q-level l${q.level}">${Q.LEVEL[q.level]}</span>
            <span class="a-slot"></span>
            <span class="grow"></span>
            ${sb && sb.bgm && r && r.spec2 ? `<button type="button" class="mat-chip bgm-chip" data-act="bgm" title="按一下或按 G 開／關背景音樂"><span class="mc-thumb k-audio"><i>♪</i></span><span class="mc-txt"><b>${esc(sb.label)}</b><small>第 ${sb.no}／${sb.n} 題</small>${sb.mat.caption ? `<em class="mc-cap" hidden>♪ ${esc(sb.mat.caption)}</em>` : ''}</span><span class="mc-key">G 背景音樂<em class="mc-state"></em></span></button>` : ''}
            ${sb && sb.bgm && !(r && r.spec2) && sb.mat.caption ? `<button type="button" class="mat-chip bgm-chip now-playing" data-act="bgm" hidden title="按一下或按 G 開／關背景音樂"><span class="mc-thumb k-audio"><i>♪</i></span><em class="mc-cap">${esc(sb.mat.caption)}</em></button>` : ''}
            ${sb && !sb.ser ? `<button type="button" class="mat-chip" data-act="matview" title="按一下或按 R 重播素材">${matThumb(sb.mat)}<span class="mc-txt"><b>${esc(sb.label)}</b><small>第 ${sb.no}／${sb.n} 題</small></span><span class="mc-key">${['video', 'audio'].includes(Q.matKind(sb.mat)) ? 'R 重播' : 'R 放大'}</span></button>` : ''}
            <div class="timer" id="timer" hidden>
              <svg viewBox="0 0 120 120" aria-hidden="true"><circle class="tr-bg" cx="60" cy="60" r="52"/><circle class="tr-fg" id="tr-fg" cx="60" cy="60" r="52"/></svg>
              <b id="tr-num"></b>
            </div>
          </header>
          <div class="q-body type-${q.type}" id="qbody"></div>
          <div class="tipbox" id="tipbox" hidden></div>
          <button type="button" class="tip-btn" id="tip-btn" data-act="tip" hidden>💡 提示</button>
          <div class="q-progress">${G.set.ids.map((_, i) => `<i class="${i < G.qi ? 'done' : i === G.qi ? 'cur' : ''}"></i>`).join('')}</div>
        </div>`;
      const body = $('#qbody');
      // 素材縮圖：取影片片段中間的一格畫成靜態預覽圖
      const tv = $('.mc-thumb video');
      if (tv) {
        const s0 = +sb.mat.start || 0, at = sb.mat.end != null ? (s0 + +sb.mat.end) / 2 : s0 + 1;
        tv.addEventListener('seeked', () => {
          try { const c = document.createElement('canvas'); c.width = 300; c.height = 168; const g = c.getContext('2d'), r = Math.max(300 / tv.videoWidth, 168 / tv.videoHeight);
            g.drawImage(tv, (300 - tv.videoWidth * r) / 2, (168 - tv.videoHeight * r) / 2, tv.videoWidth * r, tv.videoHeight * r); tv.replaceWith(c); } catch (e) {}
        }, { once: true });
        const go = () => { try { tv.currentTime = at; } catch (e) {} };
        if (tv.readyState >= 1) go(); else tv.addEventListener('loadedmetadata', go, { once: true });
      }
      carryQi = G.qi;
      if (carryHand) Q.carryVid = carryHand.v;
      Q.types[q.type].mount(body, q, qctx);
      Q.carryVid = null;
      const why = noPhoneWhy();
      if (!ptRedraw && why === 'chase' && chaseLive() && connTeams().length) flash(NO_PHONE_MSG[why]);   // 追分關有手機連線時，說明這題不用手機搶答（⚙ 手機搶答關掉時不跳：老大 12-28「都不要跳」）
      carryLand();
      if (sb && sb.bgm && G.qi === sb.start && !bgmLate(sb)) {   // 系列第 1 題（主題曲就是題目）：放在題目文字下方
        const qt = body.querySelector('.q-text');
        if (qt) qt.insertAdjacentHTML('afterend', seriesEqHTML()); else body.insertAdjacentHTML('afterbegin', seriesEqHTML());
      }
      if (seriesVidCover(q)) {   // 系列關卡第 1 題有影片：題目階段只放聲音，畫面用不透明的卡片蓋住，公布答案才露出（2026-12-03 老大）
        const v = body.querySelector('video'), host = v && (v.closest('.h-frame, .tb-media, .fig') || v.parentElement);
        if (host) { if (getComputedStyle(host).position === 'static') host.style.position = 'relative'; host.insertAdjacentHTML('beforeend', `<div class="v-cover" aria-hidden="true"><i>🎧</i><b>${esc(Q.blk(q.question).text || '聽聲音猜猜看')}</b></div>`); }
      }
      tipN = 0; tipOut = [];
      if (G.step === 0 && !ptRedraw) { shownAt = Date.now(); warnedKey = ''; }   // 新的一題
      capsuleMount(q, G.step === 0 && !ptRedraw);
      if (G.step === 0 && !ptRedraw && picQuote(q)) cardHold(body, capAnims.length ? 1650 : 0);
      timerReset(q, false);
      applyStep(null, G.step > 0);
      if (G.step === 0 && !ptRedraw) Q.sound.play('question');
      ptRedraw = false;
    },

    result() {
      const t = theme(), r = round(), quiet = resultQuiet;
      resultQuiet = false;
      applyTheme(t);
      markPlayed(r);
      // 題組裡的關卡：單頁結算（左：累計排名＋名次變化；右：下一關卡片）；主題隨機玩（備援）維持舊版
      if (endMode()) {
        G.endKey = r.key;
        screenEl.innerHTML = endHTML(endData(), quiet);
        if (!quiet) Q.sound.play('fanfare');
        return;
      }
      const rows = G.teams.map((tm, i) => ({ tm, i, got: tm.score - (G.roundStart ? G.roundStart[i] || 0 : 0) })).sort((a, b) => b.got - a.got);
      const max = Math.max(1, ...rows.map((r) => Math.abs(r.got)));
      screenEl.innerHTML = `
        <div class="result">
          <header class="ps-head"><p class="intro-kicker">${esc(G.quick ? G.quick + '｜' : '')}${esc(r ? rTitle(r) : t.name)}</p><h1>${r && r.spec2 ? '示範結束（不計分）' : '本關結算'}</h1></header>
          <div class="bars">${rows.map((r, k) => `
            <div class="bar-row" style="--c:${r.tm.color};--w:${Math.max(2, (Math.abs(r.got) / max) * 100)}%;--d:${k * 120}ms">
              <span class="bar-name">${esc(r.tm.name)}</span>
              <span class="bar-track"><i></i></span>
              <span class="bar-got">${r.got > 0 ? '+' : ''}${r.got}</span>
              <span class="bar-total">累計 ${r.tm.score}</span>
            </div>`).join('')}
          </div>
          ${G.quick ? `<div class="ps-actions">${catList().some((c) => c.name === G.quick && c.left.length) ? `<button type="button" class="btn ghost" data-random="${esc(G.quick)}">再隨機一關「${esc(G.quick)}」</button>` : ''}<button type="button" class="btn primary" data-act="quickhome">回選題組或選關卡 →</button></div>` : ''}
          <p class="ps-foot keyhint">${PREVIEW_ROUND ? '整關試播結束' : G.quick ? '→ 回選題組或選關卡　← 回本關最後一題' : '按下一步回到關卡選單'}</p>
        </div>`;
      Q.sound.play('fanfare');
    },

    // 追分結算畫面（第 10 題公布後按 →）：答對 N 題 → +M 分；主持人確認後才寫進總分
    chaseend() {
      applyTheme(theme());
      timerReset(null, false); stage.classList.remove('is-revealed');
      screenEl.innerHTML = chaseEndHTML(chaseView(), chaseDeltas());
      Q.sound.play('reveal');
    },

    // ☕ 休息卡（結算頁按 W／手機「☕ 休息一下」才出現）：大大的下一關預告＋一排小分數；不倒數
    rest() {
      const e = endData(), nx = e.next;
      applyTheme(nx && nx.theme ? Q.themes[nx.theme] : null);
      const mini = e.rows.slice().sort((a, b) => (e.last ? a.i - b.i : a.place - b.place || a.i - b.i))
        .map((x) => `<span style="--c:${x.color}">${e.last ? '' : `<em>${x.place}</em>`}${esc(x.name)} <b>${e.last ? '？' : x.total}</b></span>`).join('');
      screenEl.innerHTML = `
        <div class="rest">
          <header class="rest-top"><h1>☕ 休息一下</h1>${e.last ? '<span class="rest-sub">累計分數保密中</span>' : ''}</header>
          <button type="button" class="rest-pv${nx ? '' : ' is-final'}" data-act="endnext" style="--c:${nx ? nx.color : 'var(--t-l2)'}">
            ${nx ? `<span class="rest-k">NEXT・第 ${nx.no}／${e.total} 關</span>
            <span class="rest-nm${nameCls(nx.name, 9, 13)}">${esc(nx.name)}${nx.music ? ' 🎵' : ''}</span>
            <span class="rest-how"><span><i>${nx.ans === 'choice' ? '✋' : nx.ans === 'open' ? '🙋' : '✋🙋'}</i>${esc(nx.mode)}</span><span><i>📝</i>${nx.n} 題</span></span>
            <span class="rest-line">${esc(nx.how)}</span>` : `<span class="rest-k">NEXT・全部完成</span>
            <span class="rest-nm">🏆 最終排名</span>
            <span class="rest-line">${e.total} 關都玩完了！累計分數先保密，從最後一名開始揭曉</span>`}
          </button>
          <div class="rest-mini">${mini}</div>
          <div class="rest-foot"><button type="button" class="btn small ghost" data-act="rest">↩ 回到結算（W）</button></div>
        </div>`;
      Q.sound.play('whoosh');
    },

    ranking() {
      applyTheme(null);
      const order = rankOrder();
      const n = order.length;
      screenEl.innerHTML = `
        <div class="ranking">
          <header class="ps-head"><h1>最終排名</h1><p id="rank-hint"></p></header>
          <div class="podium">${order.map((r, k) => `
            <div class="rank-card${k === 0 ? ' first' : ''}" data-rank="${k}" style="--c:${r.tm.color}">
              <span class="rank-no">${r.place}</span>
              <span class="rank-name">${esc(r.tm.name)}</span>
              <span class="rank-score">${r.tm.score}<small> 分</small></span>
            </div>`).join('')}
          </div>
          <canvas id="confetti" width="1920" height="1080"></canvas>
        </div>`;
      G.rankStep = Math.min(G.rankStep, n);
      rankApply(false);
    }
  };

  /* ---------- 分組 ---------- */
  function namePool() {
    const pool = [];
    Q.themeList().forEach((t) => pool.push(...(t.teamNames || [])));
    return pool.concat(GENERIC_NAMES);
  }
  function randomName(exclude) {
    const pool = namePool().filter((n) => !exclude.includes(n));
    return pool.length ? pool[Math.floor(Math.random() * pool.length)] : `第 ${exclude.length + 1} 組`;
  }
  function setTeamCount(n) {
    const old = G.teams;
    G.teams = Array.from({ length: n }, (_, i) => old[i] || { name: '', color: TEAM_COLORS[i], score: 0 });
    G.teams.forEach((t, i) => { t.color = TEAM_COLORS[i]; if (!t.name) t.name = randomName(G.teams.map((x) => x.name)); });
  }

  /* ---------- 預載 ---------- */
  // 關卡用到的題目（就算停用也算）；系列關卡另外加上套用 override 後的題目（override 可能換了圖片、聲音）
  const roundMediaQs = (r) => (r.ids || []).map(Q.findQ).filter(Boolean).concat(Q.isSeries(r) ? Q.roundQs(r) : []);
  function mediaList() {
    const files = [];
    // 活動題組的題目（就算停用也先載入，避免現場缺圖）
    Q.rounds.forEach((r) => { roundMediaQs(r).forEach((q) => files.push(...Q.qMedia(q), ...chorusFiles(q))); files.push(...Q.roundExtraMedia(r)); });
    Q.themeList().forEach((t) => { if (t.cover) files.push(t.cover); });
    Object.values(Q.bank).forEach((list) => list.forEach((q) => { if (q.status !== 'off') files.push(...Q.qMedia(q)); }));
    return [...new Set(files)];
  }
  // 只預載「今天選的題組＋示範題」用到的圖片、音檔（在選題組時就開始，背景進行）；之後加選的題組會接著載
  const PL = { seen: new Set(), jobs: [], total: 0, done: 0, missing: [], pct: -1 };
  const plReady = () => PL.done >= PL.total;
  function preloadPicked() {
    return Q.loadRounds().then(() => {
      const files = [];
      if (!PL.jobs.length) {
        ['500 40px "Noto Sans TC"', '900 40px "Noto Sans TC"', '800 40px "CQ Display"'].forEach((f) => {
          PL.total++; PL.jobs.push(Promise.resolve(document.fonts ? document.fonts.load(f, '冷知識ABC123').catch(() => null) : null).then(() => { PL.done++; plUpdate(); }));
        });
        Q.themeList().forEach((t) => { if (t.cover) files.push(t.cover); });
      }
      const rs = pickedOrder().concat(Q.demoRound ? [Q.demoRound] : []);
      rs.forEach((r) => { roundMediaQs(r).forEach((q) => files.push(...Q.qMedia(q), ...chorusFiles(q))); files.push(...Q.roundExtraMedia(r)); });   // 猜歌題公布時播的副歌也預載   // 系列主題曲（關卡的 song）也預載
      files.forEach((f) => {
        if (PL.seen.has(f)) return;
        PL.seen.add(f); PL.total++;
        PL.jobs.push(Q.preloadOne(f).then((ok) => { if (!ok) PL.missing.push(f); PL.done++; plUpdate(); }));
      });
      plUpdate();
      return Promise.all(PL.jobs.slice()).then(() => PL.missing.slice());
    });
  }
  function plUpdate() {
    const pct = PL.total ? Math.floor((PL.done / PL.total) * 100) : 0, ready = plReady() && PL.total > 0;
    const fill = $('#load-fill'), txt = $('#load-text'), badge = $('#pl-badge');
    if (fill) fill.style.width = `${pct}%`;
    if (txt && !ready) txt.textContent = `已載入 ${PL.done} / ${PL.total}`;
    if (badge) {
      badge.classList.toggle('ok', ready);
      badge.innerHTML = ready ? '<b>✓ 題目已就緒</b>'
        : `<span class="pl-top"><b>${pct}%</b><small>載入題目中</small></span><span class="pl-bar"><i style="width:${pct}%"></i></span>`;
    }
    if (pct !== PL.pct) { PL.pct = pct; broadcast(); }
  }
  /* ---------- 關卡 ---------- */
  // 第一次進入一關時決定出哪些題（避開這團玩過的；有 pick 的再抽），存在比賽狀態，這一場之後（重新整理、續玩、再進一次）都用同一組
  function roundIds(r) {
    G.roundPicks = G.roundPicks || {}; G.nobgm = G.nobgm || {};
    const ok = new Set(roundQsOf(r).map((q) => q.id)), had = G.roundPicks[r.key];
    if (!Array.isArray(had) || !had.length || !had.every((id) => ok.has(id))) {
      const save = saveCur();
      G.nobgm[r.key] = !!(save && !G.replaySince && !(G.replay && G.replay[r.key]) && songKeys(r).some((k) => save.assets[k]));
      const pool = playPool(r);
      G.roundPicks[r.key] = Q.roundLimit(r) ? Q.roundPick(r, 0, pool) : pool.map((q) => q.id);
      persist();
    }
    return G.roundPicks[r.key];
  }
  function startRound(key) {
    key = String(key || '');
    let set;
    if (key.startsWith('round:')) {
      const r = Q.findRound(key.slice(6));
      set = r && Q.roundSet(r, roundIds(r));
      if (!set) { toast('找不到這個關卡'); return; }
    } else {
      if (!Q.themes[key]) return;
      set = G.pending[key] || Q.makeSet(key);
      delete G.pending[key];
    }
    if (kidsOn()) set = Object.assign({}, set, { ids: set.ids.filter((id) => !kidBlocked(Q.findQ(id))) });   // 沒有關卡清單時的主題題組也要濾
    if (!set.ids.length) { toast('這個主題沒有可用的題目'); return; }
    G.set = set; G.qi = 0; G.step = 0;
    newPlay();
    G.roundStart = G.teams.map((t) => t.score);
    G.roundRank = placesOf(G.roundStart);   // 開始這一關時的名次（結算頁算名次變化；存在狀態，續玩也對得上）
    G.endKey = ''; G.endLines = null;   // 重玩同一關：亮點台詞重抽
    chaseSetup(set.round);   // 第 6 關追分（沒有 chase 的題組、獨立關卡、示範關不啟動）
    show('intro');
  }

  /* ---------- 系列關卡 carry：第 2 題接續第 1 題的影片（2026-12-04 老大） ----------
     override 寫 "carry": {"stop": 82, "revealStop": 85, "from": 72（可省略）}：上一題題目區塊的 video 不中斷接著播，
     第 1 題公布後一直播到 stop → 換題時答案框、標題收起，影片一邊播一邊滑到左邊（同一個 video 元素搬過去，不重載、不跳秒）→
     第 2 題左影片、右直排選項，播到 stop 停住 → 公布時接著播到 revealStop 停住 → 換下一題時選項、標題、影片一起收起。
     沒有前一題影片在播（跳題、← 回來、重新整理）：從 from（沒寫＝stop 前 10 秒）播到 stop；已公布就停在 revealStop 的畫面。 */
  function carryInfo(q) {
    const c = q && q.carry;
    if (!c || typeof c !== 'object' || !G.set || PREVIEW_Q || !(+c.stop >= 0)) return null;
    const i = G.set.ids.indexOf(q.id); if (i < 1) return null;
    const pq = sq(G.set.ids[i - 1]), b = Q.blk(pq && pq.question);
    if (!b.video) return null;
    const stop = +c.stop, rs = +c.revealStop > stop ? +c.revealStop : stop;
    const from = c.from != null && +c.from >= 0 && +c.from < stop ? +c.from : Math.max(0, stop - 10);
    return { video: b.video, muted: !!b.muted, from, stop, revealStop: rs, src: pq.id };
  }
  // 下一題要接這一題的影片：{stop}（第 1 題公布後播到這裡）
  function carryNext(q) {
    if (!q || !G.set || PREVIEW_Q) return null;
    const i = G.set.ids.indexOf(q.id); if (i < 0 || i >= G.set.ids.length - 1) return null;
    const ci = carryInfo(sq(G.set.ids[i + 1]));
    return ci && ci.src === q.id ? ci : null;
  }
  let carryT = 0, carrySeq = 0, carryHand = null, carryQi = -1, carryFn = null;
  // 換題前的收起動畫：cls 加在 .qs 上，ms 後才真的換題（期間按 → ←＝立刻換完再做下一步；中途換到別的畫面就取消）
  function carryAnim(cls, ms, fn) {
    const qs = $('.qs'); if (!qs) return fn();
    qs.classList.add(cls);
    const seq = ++carrySeq;
    carryFn = () => { if (seq === carrySeq) fn(); };
    carryT = setTimeout(carryDone, ms);
  }
  function carryDone() { clearTimeout(carryT); carryT = 0; const f = carryFn; carryFn = null; if (f) f(); }
  // 第 1 題 → 第 2 題：答案框與標題收起（影片繼續播），再換題，把影片元素交給第 2 題
  function carryPass(ci, go) {
    const body = $('#qbody');
    const v = body && [...body.querySelectorAll('video')].find((x) => x.getAttribute('src') === Q.url(ci.video));
    if (!v) return go();
    carryAnim('carry-pass', 380, () => {
      const fr = v.closest('.h-frame') || v.parentElement;
      carryHand = { v, rect: fr.getBoundingClientRect() };
      v._carryKeep = true;
      go();
    });
  }
  // 交接後：影片框從第 1 題的位置滑到左邊（FLIP）
  function carryLand() {
    const h = carryHand; carryHand = null;
    if (!h) return;
    h.v._carryKeep = false;
    const box = $('#qbody .carry-media');
    if (!box || !box.contains(h.v)) { Q.halt(h.v); return; }
    const qs = $('.qs'); if (qs && h.rect) qs.classList.add('carry-in');
    if (!h.rect) return;
    const nr = box.getBoundingClientRect(), k = box.offsetWidth ? nr.width / box.offsetWidth : 1;
    if (!nr.width || !nr.height) return;
    box.style.transformOrigin = '0 0';
    box.style.transition = 'none';
    box.style.transform = `translate(${(h.rect.left - nr.left) / k}px, ${(h.rect.top - nr.top) / k}px) scale(${h.rect.width / nr.width}, ${h.rect.height / nr.height})`;
    void box.offsetWidth;
    box.style.transition = 'transform .85s cubic-bezier(.5,0,.2,1)';
    box.style.transform = '';
    box.addEventListener('transitionend', () => { box.style.transition = ''; box.style.transformOrigin = ''; }, { once: true });
  }

  // 系列關卡第 1 題自己有影片：題目畫面蓋住影片（只聽聲音）
  function seriesVidCover(q) {
    const r = round(), sb = setBlock(G.qi);
    return !!(r && Q.isSeries(r) && sb && sb.start === G.qi && q && Q.blk(q.question).video);
  }
  /* ---------- K 歌之王：猜歌名／猜歌手題公布時播同一首歌的副歌（2026-12-04 老大） ----------
     題目片段不是副歌（note 去掉「〈歌名〉」「歌手〈歌名〉」後以「前奏」「中間片段」開頭）時，找同一個 group、note 段落是「副歌」的題目，
     用它的 question.audio 與 start／end 播一次。執行期找、不改題庫；副歌那一題停用或不在這關也照用。沒有副歌片段就不播。 */
  const CHORUS_FROM = ['猜歌名', '猜歌手', '猜主題曲', '歌詞填空'];   // 副歌片段從這些玩法的題目找（依序優先；倒放、空耳不用）
  const songPart = (q) => String((q && q.note) || '').replace(/^[^〉\n]*〉/, '').split('・')[0].trim();
  const chorusMemo = {};
  function chorusOf(q) {
    if (!q || !q.group || !['猜歌名', '猜歌手'].includes(q.play)) return null;
    if (!Q.blk(q.question).audio || songPart(q) === '副歌') return null;
    if (Q.blk(q.answer).audio) return null;   // 題目自己有答案片段（題目／答案成對）：公布與按 L 都播自己的答案片段，不找別題的副歌（2026-12-18 偏執素材控轉老大指示）
    if (q.group in chorusMemo) return chorusMemo[q.group];
    const all = [];
    for (const k in Q.bank) Q.bank[k].forEach((x) => { if (x.group === q.group) all.push(x); });
    const ok = all.filter((x) => CHORUS_FROM.includes(x.play) && songPart(x) === '副歌' && Q.blk(x.question).audio && !/-rev\.[a-z0-9]+$/i.test(Q.blk(x.question).audio));
    ok.sort((a, b) => CHORUS_FROM.indexOf(a.play) - CHORUS_FROM.indexOf(b.play));
    const c = ok.length ? Q.blk(ok[0].question) : null;
    return (chorusMemo[q.group] = c ? { audio: c.audio, start: c.start, end: c.end, id: ok[0].id } : null);
  }
  const chorusFiles = (q) => { const c = chorusOf(q); return c ? [c.audio] : []; };
  function chorusPlay(body, q) {
    const c = chorusOf(q); if (!c || !body) return false;
    Q.stopMedia(body); if (body._audio) { try { body._audio.pause(); } catch (e) {} }   // 題目自己的聲音先停，換副歌
    if (!body._chorus) body._chorus = Q.audioFor(c.audio);
    const seq = body._chorusSeq = (body._chorusSeq || 0) + 1;
    body.classList.add('playing', 'chorus-on'); body.classList.remove('ended');
    const st = body.querySelector('.g-status'); if (st) st.textContent = '♪ 副歌播放中…';
    Q.playSeg(body._chorus, c.start, c.end, () => {
      if (seq !== body._chorusSeq) return;
      body.classList.remove('playing', 'chorus-on'); body.classList.add('ended');
      const s = body.querySelector('.g-status'); if (s) s.textContent = '副歌播放結束｜按 L 重播';
    });
    return true;
  }
  function chorusStop(body) {
    if (!body || !body._chorus) return;
    body._chorusSeq = (body._chorusSeq || 0) + 1;
    Q.halt(body._chorus);
    body.classList.remove('chorus-on');
  }
  // L 鍵／手機 🎵 卡：公布後有副歌就重播副歌，否則照題型原本的重播
  function replayQ() {
    const q = curQ(), body = $('#qbody');
    if (G.screen !== 'q' || !q || !body) return;
    if (G.step >= planFor(q).reveal && chorusPlay(body, q)) return;
    if (Q.types[q.type].replay) Q.types[q.type].replay(body, q, ctxFor(q));
  }
  /* ---------- 作答方式：進場膠囊、蓋章、開始流程（老大 2026-12-26 定案；樣本 inbox/產出/2026-12-26_浮誇舞台師_作答方式動畫/） ----------
     膠囊只有 4 種字：選擇題、是非題、排順序、搶答。flow：all 一起答｜text 文字搶答（3、2、1 後蓋章）｜material 素材搶答（蓋章、章淡掉後才播素材／出圖）。
     主持人按的順序：
     一起答（老大 2026-12-31「1.進關>答題膠囊>題目or素材 2.給選項1秒>蓋章+倒數 3.揭曉」）：進題目（膠囊＋題目／素材）→ 第 1 下出選項，1 秒後自動蓋章開始作答 → 第 2 下揭曉。
       要由主持人控制蓋章的題（autoStamps 回傳 false）：第 1 下出選項 → 第 2 下蓋章 → 第 3 下揭曉。聽歌選擇題維持原流程。
     其他：①下一題（進場動畫＋題目）②顯示內容／（素材：蓋章並播放）③開始倒數 */
  const STAMP_MS = 900;   // 蓋章：彈出、停約 0.8 秒、淡掉
  const CAP_ICON = {
    all: '<svg viewBox="0 0 100 100"><rect x="8" y="8" width="36" height="36" rx="8"/><rect x="56" y="8" width="36" height="36" rx="8"/><rect x="8" y="56" width="36" height="36" rx="8"/><rect x="56" y="56" width="36" height="36" rx="8" style="fill:currentColor"/></svg>',
    buzz: '<svg viewBox="0 0 100 100"><path d="M58 6 L20 56 H46 L38 94 L80 40 H54 Z" style="fill:currentColor"/></svg>'
  };
  const capName = (q) => (q.type === 'choice' ? '選擇題' : q.type === 'truefalse' ? '是非題' : q.type === 'order' ? '排順序' : '搶答');
  const flowOf = (q) => (allAnswer(q) ? 'all' : isRace(q) && !Q.isStaged(q) ? 'material' : 'text');
  const icon = (tone) => `<span class="at-icon">${CAP_ICON[tone]}</span>`;
  let capAnims = [];
  // 膠囊放在題目列的 .a-slot；anim＝新的一題：中央彈出，再縮到題號旁
  function capsuleMount(q, anim) {
    capAnims = [];
    const qs = screenEl.querySelector('.qs'), slot = qs && qs.querySelector('.q-head .a-slot'); if (!slot) return;
    const tone = allAnswer(q) ? 'all' : 'buzz';
    qs.insertAdjacentHTML('beforeend', `<div class="a-ring k-${tone}"></div><div class="a-badge k-${tone}">${icon(tone)}<span class="at-label">${capName(q)}</span></div>`);
    const b = qs.querySelector('.a-badge'), ring = qs.querySelector('.a-ring'), W = b.offsetWidth, H = b.offsetHeight, K = .36;
    slot.style.width = Math.round(W * K) + 'px';
    // .qs 不能設 position（直式照片的 .pt-fig 要對整個版面定位）：位置一律換算到膠囊自己的 offsetParent
    const host = b.offsetParent || qs;
    let x = 0, y = 0;
    for (let e = slot; e && e !== host; e = e.offsetParent) { x += e.offsetLeft; y += e.offsetTop; }
    const at = (cx, cy, s) => `translate(${cx - W * s / 2}px,${cy - H * s / 2}px) scale(${s})`;
    const home = at(x + W * K / 2, y + slot.offsetHeight / 2, K);
    b.style.transform = home;
    if (!anim || matchMedia('(prefers-reduced-motion: reduce)').matches) { ring.remove(); return; }
    const sr = stage.getBoundingClientRect(), k = sr.width / 1920 || 1, r = host.getBoundingClientRect();
    const cx = (sr.left + 960 * k - r.left) / k, cy = (sr.top + 500 * k - r.top) / k;
    ring.style.left = cx + 'px'; ring.style.top = cy + 'px';
    const run = (el, frames, delay, duration, easing, fill) => { const a = el.animate(frames, { delay, duration, easing: easing || 'cubic-bezier(.2,.8,.2,1)', fill: fill || 'both' }); capAnims.push(a); return a; };
    run(b, [{ transform: at(cx, cy, .3), opacity: 0 }, { transform: at(cx, cy, 1.1), opacity: 1, offset: .65 }, { transform: at(cx, cy, 1), opacity: 1 }], 0, 420, 'ease-out');
    run(ring, [{ transform: 'scale(.4)', opacity: .9 }, { transform: 'scale(2.2)', opacity: 0 }], 220, 650);
    run(b, [{ transform: at(cx, cy, 1) }, { transform: home }], 1000, 420, 'cubic-bezier(.6,0,.2,1)', 'forwards');
    run(qs.querySelector('.q-head'), [{ opacity: 0 }, { opacity: 1 }], 850, 350);
    run(qs.querySelector('.q-body'), [{ opacity: 0 }, { opacity: 1 }], 1250, 400);
  }
  // 主持人不等動畫就按下一步：直接跳到結束狀態
  function capsuleSettle() { capAnims.forEach((a) => { try { a.finish(); } catch (e) {} }); capAnims = []; }

  let stampT = 0;
  function clearStamp() { clearTimeout(stampT); stampLayer.innerHTML = ''; }
  const stampMs = () => (eff().countdown.stamp ? STAMP_MS : 0);   // ⚙ 蓋章關掉：不出章、也不等章淡掉
  function goStamp(text, tone, sec) {
    clearStamp();
    if (!eff().countdown.stamp) { flyPending = false; return; }
    stampLayer.innerHTML = `<div class="stamp k-${tone}">${icon(tone)}<b>${text}</b></div>`;
    stampT = setTimeout(clearStamp, STAMP_MS);
    flyPending = tone === 'all' && sec != null; if (flyPending) flyRing(sec);

  }
  // 「開始作答！」：大倒數圈一開始就藏在章下面，章淡掉直接露出數字，倒數開始時整個縮小飛到右上角（老大 2026-12-27）
  let flyPending = false;
  function flyRing(sec) {
    flyLayer.innerHTML = '';
    const src = $('#timer'); if (!src || sec == null) { flyPending = false; return; }
    const c = src.cloneNode(true); c.removeAttribute('id'); c.hidden = false;
    c.querySelectorAll('[id]').forEach((x) => x.removeAttribute('id'));
    c.classList.remove('bz-hide', 'urgent', 'paused', 'idle'); c.classList.add('fly-ring');
    const fg = c.querySelector('.tr-fg'); if (fg) fg.style.strokeDashoffset = 0;
    const b = c.querySelector('b'); if (b) b.textContent = sec;
    flyLayer.appendChild(c);
  }
  let flyDone = null;   // 圈正在飛：呼叫＝直接落到右上角
  function flyTimer() {
    if (!flyPending) return; flyPending = false;
    const el = $('#timer'), ring = flyLayer.firstElementChild;
    if (!ring) return;
    if (!el || G.screen !== 'q' || el.hidden || el.classList.contains('bz-hide') || matchMedia('(prefers-reduced-motion: reduce)').matches) { flyLayer.innerHTML = ''; return; }
    const sr = stage.getBoundingClientRect(), r = el.getBoundingClientRect(), k = sr.width / 1920;
    const dx = (r.left + r.width / 2 - sr.left) / k - 960, dy = (r.top + r.height / 2 - sr.top) / k - 540;
    el.style.opacity = 0; ring.classList.add('go');
    const a = ring.animate([{ transform: 'translate(-50%, -50%) scale(3)' }, { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(1)` }],
      { duration: 650, easing: 'cubic-bezier(.5,0,.2,1)', fill: 'forwards' });
    const land = () => { if (flyDone !== land) return; flyDone = null; el.style.opacity = ''; flyLayer.innerHTML = ''; };
    flyDone = land; a.onfinish = a.oncancel = land;
  }
  // GO：這一題「開始」按過沒有。state：wait＝選項出現了、等 1 秒自動蓋章｜busy＝蓋章或 3、2、1 進行中｜done＝開始了
  // skip（busy 時）：連按時立刻跳到這段動畫的結束狀態；回傳 true＝這一下就用在這裡，false＝接著做下一步
  let GO = { key: '', state: '', timers: [] };
  const goState = () => (GO.key && GO.key === bkey() ? GO.state : '');
  function goCut() { GO.timers.forEach(clearTimeout); GO.timers = []; cdEl.innerHTML = ''; clearStamp(); }
  function goStop() { goCut(); flyPending = false; flyDone = null; flyLayer.innerHTML = ''; const t = $('#timer'); if (t) t.style.opacity = ''; }
  function goReset() { goStop(); GO = { key: '', state: '', timers: [] }; }
  function goFinish() { if (GO.state === 'busy') { goStop(); GO.state = 'done'; } }
  const goLater = (ms, fn) => GO.timers.push(setTimeout(fn, ms));
  // 有圖片的猜台詞：進題目先只看圖，圖片出現 1 秒後字框才自動出現（老大 2026-12-30「開圖片1秒>放題目」）
  const CARD_WAIT = 1000;
  let cardT = 0;
  function cardShow() { clearTimeout(cardT); const b = $('#qbody'); if (b) b.classList.remove('card-wait'); }
  function cardHold(body, animMs) {   // animMs：進場動畫多久後圖片才完全淡入
    clearTimeout(cardT); body.classList.add('card-wait');
    const t0 = performance.now(); let seen = 0;
    const tick = () => {
      if (!body.isConnected || !body.classList.contains('card-wait')) return;
      const now = performance.now(), fig = body.querySelector('.fig'), im = fig && fig.querySelector('.fig-img');
      if (!seen && ((fig && fig._g && im && im.complete) || now - t0 > 4000)) seen = Math.max(now, t0 + animMs);
      if (seen && now >= seen + CARD_WAIT) return cardShow();
      cardT = setTimeout(tick, 50);
    };
    tick();
  }
  const picQuote = (q) => Q.isStaged(q) || Q.isThree(q);
  /* 蓋章和倒數都關掉時，「開始」這一下畫面上什麼都不會發生：不算一步，下一步直接公布。
     例外：素材搶答（這一下要播素材）、歌詞填空歌還沒停（這一下要停歌、顯示空格） */
  function noStart(q) {
    const c = eff().countdown;
    if (c.stamp || (allAnswer(q) ? c.answerOn : c.preOn) || flowOf(q) === 'material') return false;
    const body = $('#qbody');
    return !(q.type === 'open' && Q.types.open.template(q) === 'J' && body && !body.classList.contains('j-show'));
  }
  // 下一步（或手機的開始鍵）：回傳 true＝這一下被「開始」流程吃掉了
  function flowNext(q, p) {
    if (G.step >= p.reveal) return false;
    const fl = flowOf(q), material = fl === 'material', staged = Q.isStaged(q);
    // 整句猜台詞有手機時也由這裡倒數（倒數完才開放搶答）；猜台詞給了短提示之後不再倒數
    if (material ? G.step >= p.ready : (buzzOn() && !staged) || G.step < buzzReady(q, p) || (picQuote(q) && G.step > p.ready) || goState() === 'done') return false;
    if (!buzzOn() && noStart(q)) return Date.now() - shownAt < 1000;   // 剛換到這一題 1 秒內照樣不往下走，避免連按直接公布
    if (Date.now() - shownAt < 1000) return true;   // 剛換到這一題：1 秒內不接受開始（全面實測 S-9）
    goReset(); cardShow(); GO.key = bkey(); GO.state = 'busy';
    const done = () => { GO.state = 'done'; broadcast(); };
    const later = (ms, fn, used) => { goLater(ms, fn); GO.skip = () => { goCut(); fn(); return used; }; };
    if (material) {   // 第 2 下：先蓋章，章淡掉後才播素材（出圖），同時開放搶答
      dismissed = ''; Q.sound.play('whistle'); goStamp('開始搶答！', 'buzz');
      later(stampMs(), () => { const pv = G.step; G.step = p.ready; done(); applyStep(pv); }, true);
    } else {
      const ty = Q.types[q.type]; if (ty.beforeBuzz) ty.beforeBuzz($('#qbody'), q);   // 歌詞填空：歌還沒唱到停點就先停歌、顯示空格
      if (songQ(q)) {   // 聽歌選擇題：章出現的同時就開始倒數
        Q.sound.play('whistle'); goStamp('開始作答！', 'all'); done(); timerStart();
      } else if (fl === 'all') {
        Q.sound.play('whistle'); goStamp('開始作答！', 'all', Math.ceil(T.total || 0) || null);
        later(stampMs(), () => { done(); timerStart(); }, false);
      } else {   // 文字搶答：3、2、1 → 蓋章「開始搶答！」；⚙「搶答倒數」關掉＝直接蓋章
        const open1 = () => {
          cdEl.innerHTML = ''; Q.sound.play('whistle'); goStamp('開始搶答！', 'buzz'); done();
          if (staged && buzzOn() && !buzzHere() && !blackout && !overlay) { dismissed = ''; raceStart(true); }   // 整句猜台詞：蓋章時開放搶答
        };
        if (!eff().countdown.preOn) open1();
        else {
          [3, 2, 1].forEach((n, i) => {
            const show1 = () => { cdEl.innerHTML = cdHTML(n); Q.sound.play(n <= 1 ? 'tickFinal' : 'tick'); };
            if (i) goLater(i * 1000, show1); else show1();
          });
          later(BZ_CD, open1, true);
        }
      }
    }
    broadcast(); return true;
  }

  /* ---------- 一起答：選項出現 1 秒後自動蓋章（老大 2026-12-31） ---------- */
  const OPT_WAIT = 1000;
  // 由主持人控制蓋章的題（老大：「如果題目是需要主持人念的，則蓋章由主持人控制」「文字8字內(含)判斷為不用念」）：
  // 題目超過 8 字，或所有選項加起來超過 8 字（老大「選擇排序的選項已所有字總和計算」；不算標點空白）＝要念。圖片選項沒有文字可念；是非題只看題目
  const READ_FREE = 8;
  const hostStamps = (q) => { const ty = Q.types[q.type], opts = ty.readTexts ? ty.readTexts(q) : [];
    return Q.quoteLen(Q.blk(q.question).text) > READ_FREE || opts.reduce((n, t) => n + Q.quoteLen(t), 0) > READ_FREE; };
  // 聽歌選擇題（老大 2026-12-31「蓋章後播放聲音+顯示選項，同時開始倒數」）：第 1 下就蓋章，播聲音、出選項、開始倒數同時發生；不套用 8 字判斷
  const songQ = (q) => !!q && q.type === 'choice' && !!Q.blk(q.question).audio;
  const autoStamps = (q) => !!q && allAnswer(q) && !songQ(q) && !hostStamps(q);
  function autoStamp(prev) {   // prev：這一下之前的步驟；剛好走到「選項出現」才排定
    const q = curQ(); if (G.screen !== 'q' || !(autoStamps(q) || songQ(q)) || buzzHere() || goState()) return;
    const p = planFor(q); if (!(prev < p.ready && G.step >= p.ready && G.step < p.reveal)) return;
    if (!buzzOn() && noStart(q)) return;
    goReset(); GO = { key: bkey(), state: 'wait', timers: [] };
    shownAt = 0;   // 出選項那一下已經算主持人按過，自動蓋章不受「進題 1 秒內不接受開始」限制
    if (songQ(q)) { goReset(); if (buzzOn()) buzzStart(); else flowNext(q, p); return; }
    goLater(OPT_WAIT, () => {
      const here = GO.key === bkey() && !blackout && !overlay;
      goReset();
      if (here) { if (buzzOn()) buzzStart(); else flowNext(q, p); }
      broadcast();
    });
    broadcast();
  }

  /* ---------- 換頁連按（老大 2026-12-31：「要先馬上結束當前動畫再馬上播放下一個動畫，不能同時進行」） ---------- */
  // 正在跑的進場、轉場、揭曉、章、倒數圈飛行一律跳到結束狀態（無限循環的裝飾、計分提示不動）
  function settleAnims() {
    capsuleSettle(); cardShow(); clearStamp();
    stage.getAnimations({ subtree: true }).forEach((a) => {
      const e = a.effect, t = e && e.target;
      if (!t || e.getComputedTiming().endTime === Infinity || t.closest('#scorebar, .flash')) return;
      try { a.finish(); } catch (x) {}
    });
    if (flyDone) flyDone();
  }
  // forward＝按的是下一步：回傳 true＝這一下已經用掉（接著播的動畫剛開始，不再往下走）
  function settle(forward) {
    if (carryT) carryDone();
    if (forward && G.screen === 'q') {
      if (goState() === 'busy' && GO.skip) { settleAnims(); if (GO.skip()) return true; }
      else if (buzzHere() && B.phase === 'cd') { settleAnims(); B.endAt = nowMs(); buzzTick(); return true; }   // 手機搶答的 3、2、1 → 直接蓋章
      else if (buzzHere() && B.phase === 'pick' && nowMs() < B.cdAt) {   // 「開始作答！」的章還沒淡掉：直接收掉、開始算秒
        B.cdAt = nowMs(); B.pickEnd = B.cdAt + B.total; buzzDraw(); settleAnims(); buzzSend(); broadcast(); return true;
      }
    }
    settleAnims();
    return false;
  }

  function applyStep(prev, silent) {
    const q = curQ(); if (!q) return;
    const body = $('#qbody'); if (!body) return;
    const s = Q.types[q.type].step(body, q, ctxFor(q), G.step, prev);
    if (s && !silent) Array.isArray(s) ? Q.sound.play(s[0], s[1]) : Q.sound.play(s);
    const p = planFor(q);
    if (G.step > 0) cardShow();
    if (G.step < p.reveal) chorusStop(body);
    else if (prev != null && prev < p.reveal) chorusPlay(body, q);   // 公布的當下立刻播副歌
    // 公布過的題又秀出「還沒公布」的樣子＝重出：鎖住自動計分
    if (!PREVIEW && !GALLERY && G.step < p.reveal && G.done[qKey()]) G.lock = qKey();
    if (G.step >= p.reveal) { if (!PREVIEW) { Q.markUsed(q.id); recordShown(q); } if (!PREVIEW && !GALLERY) G.done[qKey()] = 1; if (G.qi >= G.set.ids.length - 1) { markPlayed(round()); if (!PREVIEW) G.finished[roundKey()] = 1; } timerStop(); stage.classList.add('is-revealed'); }
    else stage.classList.remove('is-revealed');
    seriesEqStep(G.step >= p.reveal, prev == null);
    orderFoot();
    renderTip();
    if (G.step >= p.reveal) goFinish();   // 公布了：蓋章、3、2、1 一起收掉
    if (prev != null && !silent) raceAuto();
    bgmSync(); renderHints(); persist(); broadcast();
    if (noPhoneWhy() === 'off') buzzSend();   // ⚙ 手機搶答關掉的搶答題：公布時各組手機改成「這題結束了」
  }

  /* ---------- 前進 / 後退 ---------- */
  function next() {
    if (settle(true)) return;
    switch (G.screen) {
      case 'title': return startFlow();
      case 'saves': return savesEnter();
      case 'pick': return pickDone();
      case 'teams': return teamsDone();
      case 'loading': return launch();
      case 'menu': { if (!groupRoundObjs().length) return; const nx = nextRoundObj(); if (nx) return startRound('round:' + nx.key); G.rankStep = 0; return show('ranking'); }
      case 'intro':
        if (chaseOn() && !G.chase.pub) return chasePublish();   // 追分：第一下 → 先公布上場組，第二下才開始第 1 題
        G.qi = 0; G.step = 0; return enterQ();
      case 'chaseend': return chaseSettle();
      case 'gap': G.step = 0; return show(matFirst(G.qi) ? 'material' : 'q');
      case 'material': G.step = 0; return show('q');
      case 'setend':
        if (G.qi < G.set.ids.length - 1) { G.qi++; G.step = 0; if (!needsGap(G.qi)) Q.sound.play('whoosh'); return enterQ(); }
        if (isDemo()) return demoEnd();
        return toResult();
      case 'q': {
        const q = curQ(), p = planFor(q), e = eff().countdown;
        if (buzzNext(q, p)) return;   // 有手機連線：下一步＝開始作答／開始倒數（搶答中不能公布）
        if (flowNext(q, p)) return;   // 素材搶答的蓋章、沒手機時的開始作答／開始倒數
        if (G.step < p.reveal) {
          if (G.step + 1 === p.reveal && T.running && e.answerOn && e.lockReveal) { flash('倒數中，按 T 暫停或 Shift+T 結束倒數後就能公布答案'); Q.sound.play('error'); return; }
          const prev = G.step; G.step++; applyStep(prev); return autoStamp(prev);
        }
        if (PREVIEW_Q) return;
        if (noScoreWarn()) return;
        if (matLast(G.qi)) return show('setend');
        const nextQ = () => { G.qi++; G.step = 0; if (!needsGap(G.qi)) Q.sound.play('whoosh'); return enterQ(); };
        if (G.qi < G.set.ids.length - 1) {
          const cn = carryNext(q);
          if (cn) return carryPass(cn, nextQ);   // 第 1 題 → 第 2 題：影片不中斷，滑到左邊
          if (carryInfo(q) && $('#qbody .carry-media')) return carryAnim('carry-out', 480, nextQ);   // 第 2 題 → 第 3 題：選項、標題、影片一起收起
          return nextQ();
        }
        if (isDemo()) return demoEnd();
        return toResult();
      }
      case 'result': if (PREVIEW_ROUND) return;   // 整關試播：結算後停住，不接其他關卡
        if (G.quick) return quickHome();   // 快速玩：回到開始畫面
        if (!G.endKey) return show('menu');   // 主題隨機玩（沒有題組）：照舊回選單
      // falls through：題組結算 → 直接開始下一關（不經過選單）；最後一關 → 最終排名
      case 'rest': { const nx = nextRoundObj(); if (nx) return startRound('round:' + nx.key); G.rankStep = 0; return show('ranking'); }
      case 'ranking': return rankNext();
    }
  }
  // 沒手機（手動加分）時公布後沒幫任何一組加分就按下一步：先提醒一次（全面實測 S-8）。追分關＝沒有記任何組答對
  let shownAt = 0, warnedKey = '';
  function noScoreWarn() {
    if (PREVIEW || GALLERY || !G.teams.length || buzzOn() || locked() || warnedKey === qKey()) return false;
    const got = chaseLive() ? G.chase.res[G.qi].length > 0 : G.teams.some((_, i) => G.history.reduce((n, h) => n + (h.q === qKey() && h.team === i ? h.delta : 0), 0) > 0);
    if (got) return false;
    warnedKey = qKey(); flash('這題沒有人加分，確定的話再按一次下一步'); Q.sound.play('error'); return true;
  }
  function prev() {
    settle(false);
    G.lock = '';   // 往回看公布過的題不算重出（照舊可以補分）；往回退到還沒公布的樣子，applyStep 會再鎖上
    if (G.screen === 'setend') { G.step = planFor(curQ()).reveal; return show('q'); }
    if (G.screen === 'q' || G.screen === 'gap' || G.screen === 'material') {
      if (PREVIEW_Q) { if (G.step > 0) { G.step--; show('q'); } return; }
      goReset();
      // 有圖片的猜台詞：← 一階一階退回（公布 → 短提示 → 圖片＋字框），退到底才回上一題
      if (G.screen === 'q' && picQuote(curQ()) && G.step > planFor(curQ()).ready) {
        const pv = G.step; G.step--;
        GO = { key: bkey(), state: 'done', timers: [] };   // 退回後的下一步直接往下走，不再倒數一次
        return applyStep(pv);
      }
      if (G.screen === 'q' && matFirst(G.qi)) return show('material');
      if (G.screen !== 'gap' && needsGap(G.qi)) return show('gap');
      if (G.qi > 0) { G.qi--; if (matLast(G.qi)) return show('setend'); const q = curQ(); G.step = planFor(q).reveal; return show('q'); }
      return show(GALLERY ? 'gallery' : 'intro');
    }
    if (G.screen === 'saves') return savesBack();
    if (G.screen === 'pick') return pickBack();
    if (G.screen === 'teams') return G.started ? backToGame() : show('title');
    if (G.screen === 'menu') return pickEdit();
    if (G.screen === 'rest') { resultQuiet = true; return show('result'); }
    if (G.screen === 'chaseend' && G.set && G.set.ids.length) {   // 追分結算：← 回本關最後一題（已公布）
      G.qi = G.set.ids.length - 1;
      if (matLast(G.qi)) return show('setend');
      G.step = planFor(curQ()).reveal; return show('q');
    }
    if (G.screen === 'result' && (G.endKey || PREVIEW_ROUND || G.quick) && G.set && G.set.ids.length) {   // 題組結算：← 回本關最後一題（已公布）
      G.qi = G.set.ids.length - 1;
      if (matLast(G.qi)) return show('setend');
      G.step = planFor(curQ()).reveal; return show('q');
    }
    if (PREVIEW_ROUND) return;   // 整關試播沒有選單
    if (G.screen === 'intro' && isDemo()) return toMenu();
    if (G.screen === 'intro' && G.quick) return quickHome();
    if (G.screen === 'intro' || G.screen === 'result') return show('menu');
    if (G.screen === 'ranking' && G.rankStep > 0) { G.rankStep--; rankApply(false); persist(); broadcast(); }
  }
  // 進入第 G.qi 題：答題方式換了就先放過場卡
  function enterQ() { return show(needsGap(G.qi) ? 'gap' : matFirst(G.qi) ? 'material' : 'q'); }
  function demoEnd() {
    if (PREVIEW_ROUND) { G.demoDone = true; return show('result'); }
    demoLeave('示範結束！');
  }
  // 示範關結束或中途退出：回分組頁、分數保留（各組卡片顯示示範關分數），按「進入遊戲」才歸零
  function demoLeave(msg) {
    G.demoDone = true; G.set = null; G.pickView = 'cards';
    show('teams'); flash(`${msg}按「進入遊戲」後分數歸零`);
  }
  function zeroScores() {
    G.teams.forEach((t) => { t.score = 0; });
    G.history = []; G.done = {}; G.finished = {}; G.orderRes = {}; G.lock = ''; G.chase = null; G.chaseDone = false; G.roundStart = null; G.roundRank = null; G.endKey = ''; G.endLines = null;
  }
  // ☕ 休息卡：只在題組結算頁叫出；再按一次回結算
  function toggleRest() {
    if (G.screen === 'rest') { resultQuiet = true; return show('result'); }
    if (G.screen === 'result' && G.endKey) return show('rest');
    flash('休息卡在本關結算畫面才能叫出');
  }
  function startFlow() {
    Q.sound.unlock(); Q.sound.play('start');
    G = fresh(); G.teams = Q.load('teams', null) || [];
    G.picked = []; savePicks();   // 每次開始都從空白選起（「繼續上次的比賽」仍保留原本的選擇）
    Q.loadRounds().then(() => { show('teams'); preloadPicked(); });
  }
  function nameTeams() {
    G.teams.forEach((t, i) => { t.name = (t.name || '').trim() || `第 ${i + 1} 組`; });
    Q.save('teams', G.teams.map((t) => ({ name: t.name, color: t.color, score: 0 })));
  }
  // 分組頁「進入遊戲」：所有組分數歸零 → 選題組或選關卡。比賽進行中（⚙ 重新分組）且已有分數時要再按一次，避免誤觸清掉
  let zeroArmed = 0;
  function teamsDone() {
    if (G.started && G.teams.some((t) => t.score !== 0) && Date.now() - zeroArmed > 4000) { zeroArmed = Date.now(); flash('目前有分數，再按一次「進入遊戲」會全部歸零'); Q.sound.play('error'); return; }
    zeroArmed = 0;
    nameTeams(); zeroScores();
    G.started = true; G.regroup = null;
    Q.sound.play('whoosh');
    G.set = null; G.quick = ''; G.pickView = 'cards'; G.pickSel = 0; G.demoDone = false;
    if (!groupList().length && !catList().length) return show('menu');   // 讀不到關卡時的備援
    const cat = G.startCat; G.startCat = '';   // 開始頁點分類色卡進來的
    if (cat && catList().some((c) => c.name === cat)) return openList('theme', cat);
    show('pick');
  }
  // 分組頁「試玩示範關」（開始比賽前才有）：照常計分，按「進入遊戲」時歸零
  function startDemo() {
    if (!demoOK() || G.started) return;
    nameTeams();
    Q.sound.unlock(); Q.sound.play('start');
    G.set = null; Object.assign(G, { quick: '', group: '', groupName: '', groupDesc: '', groupRounds: [], demoDone: false });
    startRound('round:demo');
  }

  /* ---------- 計分 ---------- */
  function points(q) {
    if (q && q.type === 'order') return Q.types.order.full;   // 排順序固定分數，不分難度、不看關卡 scoring
    const r = round();
    if (r) { const sc = r.scoring || {}; return sc.level ? +sc.level[q ? q.level : 1] || 1 : +sc.fixed || 1; }
    const s = eff().scoring;
    return s.mode === 'level' ? +s.level[q ? q.level : 1] || 1 : +s.fixed || 1;
  }
  const SCORE_SCREENS = ['q', 'intro', 'gap', 'material', 'result', 'menu'];   // 素材小結（setend）只是過場，不計分
  // amount：加分時指定分數（排順序對 2 個）；省略＝這題的分數
  function score(team, sign, manual, amount) {
    if (!G.teams[team]) return;
    if (chaseMark(team, sign, manual)) return;   // 第 6 關追分進行中：不直接加總分，改記答對題數
    if (G.screen === 'setend') { flash('小結畫面不加分（要補分請按 ← 回到上一題）'); return; }
    if (!SCORE_SCREENS.includes(G.screen)) return;
    const s = eff().scoring, q = G.screen === 'q' ? curQ() : null;
    const r = round(), pen = r ? +(r.scoring || {}).penalty || 0 : (s.penalty ? +s.penaltyPoints || 1 : 0);
    const delta = sign > 0 ? (amount != null ? amount : points(q)) : -(pen || points(q));
    if (!delta) return;
    // 重出的已計分題：加分（手機搶答自動給的、題目頁點組加的）不算；⚙ 手動改分、扣分更正、↶ 照舊
    if (sign > 0 && !manual && locked()) {
      tellHost(LOCK_MSG);
      if (Q.isStaged(q) && !buzzOn() && G.step < planFor(q).reveal) buzzReveal();   // 兩階段台詞沒手機：點組照樣公布
      return;
    }
    G.teams[team].score += delta;
    G.history.push({ team, delta, q: G.screen === 'q' ? qKey() : '' });
    Q.sound.play(delta > 0 ? 'plus' : 'minus');
    endRefresh(); renderScorebar(team, delta); persist(); broadcast();
    // 兩階段提示的猜台詞、沒有手機搶答：替某組加分＝有人答對 → 直接公布（手機搶答時由「答對」公布）
    if (sign > 0 && G.screen === 'q' && Q.isStaged(q) && !buzzOn() && G.step < planFor(q).reveal) buzzReveal();
  }
  function undo() {
    const h = G.history.pop();
    if (!h) { flash('沒有可以復原的計分'); return; }
    if (h.cq || h.chase) return chaseUndo(h);   // 追分：一次復原一題的答對，或復原整關追分結算
    G.teams[h.team].score -= h.delta;
    Q.sound.play('minus');
    teamsRefresh(); endRefresh(); renderScorebar(h.team, -h.delta); flash(`已復原：${G.teams[h.team].name} ${h.delta > 0 ? '-' : '+'}${Math.abs(h.delta)}`);
    persist(); broadcast();
  }

  /* ---------- 公布過的題：可以重出，分數不動（2026-12-25 老大） ----------
     「公布后公布过的题目分数就不不会再重复记…还是可以回到题目刚秀出来的样子」。
     G.done 記公布過哪些題；同一題再秀出還沒公布的樣子，G.lock 記成這一題，直到往回走或換題。
     鎖住時照常播素材、倒數、搶答、公布，只是不自動加扣分（手機搶答、題目頁點組加分、追分記答對）。
     整關播完重置後再玩、示範關重新試玩＝新的一場，重新計分。 */
  const LOCK_MSG = '這題已計分，分數不再變動';
  const roundKey = () => (G.set ? (G.set.round && G.set.round.key) || G.set.theme : '');
  const qKey = () => roundKey() + '|' + G.set.ids[G.qi];
  const locked = () => !!(G.screen === 'q' && G.set && G.lock && G.lock === qKey());
  const tellHost = (msg) => { if (!PREVIEW) bus.post({ from: 'main-flash', msg }); };   // 只給主持人手機，投影不顯示
  function newPlay() {
    const rk = roundKey(), r = G.set.round;
    G.lock = '';
    if (!G.finished[rk] && r && !r.demo) return;   // 打到一半回選單再進：照舊記得哪些題公布過
    delete G.finished[rk];
    [G.done, G.orderRes].forEach((m) => Object.keys(m).filter((k) => k.startsWith(rk + '|')).forEach((k) => delete m[k]));
  }

  /* ---------- 第 6 關追分（F-20）：規則與公式在 js/core.js Q.chasePlan；這裡管狀態、畫面、計分按鍵 ----------
     G.chase（跟著 persist 存，重新整理、重新連線都會恢復）：
       { kind: 'on'（追分）｜'near'（分數接近，照一般關卡玩）｜'off'（主持人按了「不追分」）, key: 關卡 key, pub: 已公布, settled: 已結算,
         s0: 開始時各組總分, res: 每題答對的組（陣列；問答題最多一組、選擇題可多組）, up／watch／target／n, v: 規則版本 }
     進行中總分不變；答對只記在 res；第 10 題之後按 → 先到「追分結算」畫面，主持人確認才一次寫進總分（G.history 一筆合併紀錄，復原一次撤回整關）。 */
  const chaseOn = () => !!(G.chase && G.chase.kind === 'on' && !G.chase.settled && !PREVIEW && !GALLERY && G.set && G.set.round && G.set.round.key === G.chase.key);
  const chaseLive = () => chaseOn() && !!G.chase.pub;
  // 清掉追分狀態，同時移除屬於這次追分的 G.history 紀錄（Z 不能再作用到已不存在的追分）
  function chaseClear() {
    const id = G.chase && G.chase.id;
    if (id) G.history = G.history.filter((h) => h.cid !== id);
    G.chase = null;
  }
  function chaseSetup(r) {
    /* 追分紀錄屬於「這場比賽＋這個題組」：進出任何關卡都不清（已結算的一直留到比賽結束）；
       只在 開新比賽、換題組（setGroup）、N 不追分、⚙ 關閉（chaseOff）時清。這裡只決定「這關要不要新建」。 */
    if (G.chaseDone) return;   // 一場只追一次（老大 12-18）：本場已結算確認過，不論哪個題組、哪一關都照一般關卡玩
    const old = G.chase;
    if (old && old.grp !== G.group) chaseClear();   // 保險：不同題組的殘留
    else if (old && old.kind !== 'near') return;   // 有紀錄：不管進哪一關都原樣保留（同一關沿用續玩、off、已結算都不重算）
    else if (old) G.chase = null;   // near（沒有任何紀錄）：下次重新判斷
    if (G.chase || !r || r.demo || PREVIEW || GALLERY || G.quick || !endMode()) return;   // 追分關是哪一關只看題組的 chase，不限系列關卡（老大 2026-12-25：追分關固定用選擇題）
    if (!Q.getSettings().global.chase.on) return;
    const g = groupList().find((x) => x.key === G.group), ci = g ? +g.chase : 0;
    const p = G.plans[G.group], slot = p ? p.keys[ci - 1] : (groupRoundObjs()[ci - 1] || {}).key;   // 示範關不算，chase:6＝第 6 個位置（遞補過的照這一場實際那一關；那一格沒核准也沒得補＝不追分）
    if (!(ci >= 1) || slot !== r.key) return;
    const s0 = G.teams.map((t) => t.score), plan = Q.chasePlan(s0);
    if (!plan) { G.chase = { kind: 'near', key: r.key, grp: G.group, id: 'c' + Date.now(), pub: false, settled: false, s0 }; return; }
    const n = G.set.ids.length;
    G.chase = Object.assign({ kind: 'on', key: r.key, grp: G.group, id: 'c' + Date.now(), pub: false, settled: false, s0, n, res: Array.from({ length: n }, () => []) }, plan);
  }
  // 舊版規則存下的追分紀錄（更新前開的比賽）：照開場分數換成現在的規則
  function chaseMigrate() {
    const c = G.chase; if (!c || c.kind !== 'on' || c.v === 5) return;
    const plan = Q.chasePlan(c.s0);
    if (!plan) { c.kind = 'near'; return; }
    Object.assign(c, plan, { res: (c.res || []).map((x) => (Array.isArray(x) ? x : x >= 0 && plan.up.includes(x) ? [x] : [])) });
  }
  const chaseCounts = () => G.teams.map((_, i) => (G.chase && G.chase.res ? G.chase.res.filter((x) => x.includes(i)).length : 0));
  const fmtN = (x) => String(Math.round(x * 100) / 100);
  const fmt1 = (x) => String(Math.round(x * 10) / 10);
  // 投影與手機畫面用的資料（沒有追分回傳 null）
  function chaseView() {
    const c = G.chase; if (!c) return null;
    const base = { kind: c.kind, key: c.key, pub: !!c.pub, settled: !!c.settled };
    if (c.kind !== 'on') return base;
    // 進行中只給答對題數（c）；分數到結算才算
    const cnt = chaseCounts(), top = c.s0.slice().sort((a, b) => b - a).slice(0, 2);
    const row = (i) => { const t = G.teams[i] || { name: '', color: '#888' }; return { i, name: t.name, color: t.color, score: c.s0[i], c: cnt[i], gain: Q.chaseGain(c, i, cnt[i]) }; };
    const why = top[0] - top[1] > Q.CHASE_GAP ? `第一、二名差超過 ${Q.CHASE_GAP} 分：目標＝兩隊中間（${top[0]}＋${top[1]}）÷2` : `第一、二名差在 ${Q.CHASE_GAP} 分以內：目標＝第二名的分數`;
    // reach：全對實際會到幾分（小數無條件捨去；目標是 .5 時比目標少 0.5）
    const reach = Math.floor(c.target);
    const live = chaseLive();
    return Object.assign(base, { live, n: c.n, target: c.target, why, reach, up: c.up.map(row), watch: c.watch.map(row), done: cnt.reduce((a, b) => a + b, 0), deltas: G.screen === 'chaseend' ? chaseDeltas() : null, canSkip: G.screen === 'intro' });
  }
  function chasePublish() {
    G.chase.pub = true; Q.sound.play('fanfare'); show('intro');
  }
  // ⚙「第 6 關追分」切到關：追分進行中的紀錄當下清掉（已結算確認的不清：分數已寫進總分，Z 仍要能撤回）
  function chaseOff() {
    if (!G.chase || G.chase.settled) return;
    chaseClear(); chaseRender(); renderHints(); persist(); broadcast();
    if (G.screen === 'intro') show('intro');
    flash('第 6 關追分已關閉，這關照一般玩');
  }
  function chaseSkip() {   // N 鍵、手機「不追分，照一般玩」：這關完全照一般關卡玩
    if (!G.chase || G.chase.kind !== 'on' || G.chase.settled || G.screen !== 'intro') { flash('不追分只能在第 6 關開始前選'); return; }
    G.history = G.history.filter((h) => h.cid !== G.chase.id);   // 不追分：已記的逐題紀錄一起移除
    G.chase.res = G.chase.res.map(() => []);
    G.chase.kind = 'off';
    Q.sound.play('whoosh'); flash('不追分，照一般關卡玩');
    show('intro');
  }
  // 計分鍵（數字鍵、Shift+數字、手機加分／扣分）在追分進行中：回傳 true＝已由追分接手
  function chaseMark(team, sign, manual) {
    if (!chaseOn() || !['q', 'intro', 'gap', 'material', 'setend', 'chaseend'].includes(G.screen)) return false;
    const c = G.chase, t = G.teams[team], err = (m) => { flash(m); Q.sound.play('error'); return true; };
    if (G.screen !== 'q') return err(G.screen === 'chaseend' ? '追分結算中，請先按「確認加分」' : '追分關卡：請在題目畫面記答對題數');
    if (!c.pub) return err('追分還沒公布');
    if (!c.up.includes(team)) return err('這組本關觀戰');
    const qi = G.qi, got = c.res[qi], has = got.includes(team);
    if (sign > 0) {
      if (!manual && locked() && !(c.fix && c.fix[qi])) { tellHost(LOCK_MSG); return true; }   // c.fix：取消過紀錄的題可以重記（更正）
      if (has) return err('這題已記答對（Shift+數字可取消）');
      if (got.length && !allAnswer(sq(G.set.ids[qi]))) return err('這題已有組答對');   // 所有人一起答的題：答對的組都記；問答題搶答只有一組
      got.push(team); G.history.push({ cq: true, cid: c.id, team, qi, on: true });
      Q.sound.play('plus'); flash(`${t.name} 答對（第 ${qi + 1} 題）`);
    } else {
      if (!has) return err(got.length ? `這題是「${got.map((i) => G.teams[i].name).join('」「')}」答對的` : '這題還沒有記答對，不用取消');
      got.splice(got.indexOf(team), 1); (c.fix = c.fix || {})[qi] = 1; G.history.push({ cq: true, cid: c.id, team, qi, on: false });
      Q.sound.play('minus'); flash(`${t.name} 取消第 ${qi + 1} 題答對`);
    }
    chaseRender(team); persist(); broadcast();
    return true;
  }
  function chaseUndo(h) {
    if (h.cq) {
      const got = G.chase && G.chase.res && G.chase.res[h.qi];
      if (got) { const k = got.indexOf(h.team); if (h.on && k >= 0) got.splice(k, 1); else if (!h.on && k < 0) got.push(h.team); if (h.on) (G.chase.fix = G.chase.fix || {})[h.qi] = 1; }
      Q.sound.play('minus'); flash(`已復原：${G.teams[h.team] ? G.teams[h.team].name : ''} 第 ${h.qi + 1} 題答對${h.on ? '（取消）' : '（恢復）'}`);
      chaseRender(); persist(); broadcast(); return;
    }
    (h.deltas || []).forEach((d, i) => { if (G.teams[i]) G.teams[i].score -= d; });
    const same = G.chase && G.chase.key === h.key;
    if (same) G.chase.settled = false;
    G.chaseDone = false;   // 撤回整關：本場回到「還沒追分」，可再確認一次（確認時才重新設定）
    Q.sound.play('minus');
    if (same && ['result', 'rest'].includes(G.screen) && G.set && G.set.round && G.set.round.key === h.key) { flash('已復原：整關追分加分（回到結算前）'); return show('chaseend'); }
    flash('已復原第 6 關追分加分');   // 不在第 6 關：只撤回分數、本場回到可追分，不強制跳畫面
    renderScorebar(); endRefresh(); persist(); broadcast();
  }
  const toResult = () => {
    if (G.chase && G.chase.kind === 'on' && G.chase.settled && G.set && G.set.round && G.set.round.key === G.chase.key) flash('這關追分已加分，不會再加一次');
    return chaseLive() ? show('chaseend') : show(GALLERY ? 'gallery' : 'result');
  };
  // 追分結算：各組要加的分數
  const chaseDeltas = () => (G.chase && G.chase.kind === 'on' ? Q.chaseSettle(G.chase, chaseCounts()) : []);
  function chaseSettle() {
    if (!chaseLive()) return show('result');
    const d = chaseDeltas();
    d.forEach((v, i) => { G.teams[i].score += v; });
    G.chase.settled = true; G.chaseDone = true;   // 本場已追分：跟著 persist 存，只有開新比賽（fresh）重置
    let k = 0; d.forEach((v, i) => { if (Math.abs(v) > Math.abs(d[k])) k = i; });
    G.history.push({ chase: true, cid: G.chase.id, key: G.chase.key, deltas: d, team: k, delta: d[k] || 0 });
    Q.sound.play('plus');
    show('result');
  }
  // 追分公布畫面：取代關卡標題頁（關卡名稱走 rTitle：系列關卡照樣只寫「系列關卡」，不露出作品名）
  function chaseIntroHTML(v, r) {
    const no = groupRoundObjs().findIndex((x) => x.key === r.key) + 1, tot = groupRoundObjs().length;
    const head = `<p class="intro-kicker">第 ${no}／${tot} 關｜${esc(rTitle(r))}${r.music ? '｜🎵 音樂' : ''}</p><h1 class="ch-title"><small>第 ${no} 關</small>追分關卡</h1>`;
    if (!v.pub) return `<div class="intro round-intro chase-intro is-wait">${head}<p class="ch-sub">分數落後的組別，這一關有機會追上來！</p><p class="ch-wait">準備公布上場組…</p></div>`;
    const card = (u) => `<div class="ch-team" style="--c:${u.color}"><span class="ch-no">${u.i + 1}</span><b class="ch-name${nameCls(u.name, 6, 9)}">${esc(u.name)}</b><span class="ch-now">目前 <em>${u.score}</em> 分</span><span class="ch-full">全對可到 <em>${v.reach}</em> 分</span></div>`;
    // 作答說明照這關實際的題型寫：全選擇題／全問答題／兩種都有
    const kinds = G.set.ids.map((id) => allAnswer(sq(id))), allChoice = kinds.every(Boolean), noChoice = !kinds.some(Boolean);
    const types = new Set(G.set.ids.map((id) => sq(id).type));
    const how = v.up.length === 1 ? '只有上場組作答｜答錯直接下一題'
      : allChoice && types.has('order') ? `${types.size === 1 ? '排順序：上場組一起作答，全部排對才算' : '上場組一起作答，答對的組都算（排順序要全部排對）'}`
      : allChoice ? '選擇題：上場組一起作答，答對的組都算'
        : noChoice ? '搶答：每題只有一組算答對，答錯直接下一題'
          : '問答題搶答：每題只有一組算答對，答錯直接下一題｜選擇題：答對的組都算';
    const body = `<div class="ch-goal"><small>目標分數</small><b>${fmtN(v.target)}</b><small>分</small></div>
         <p class="ch-why">${v.why}</p>
         <div class="ch-ups n${v.up.length}">${v.up.map(card).join('')}</div>
         <p class="ch-rule">${how}<br>關卡結束後依答對題數一次加分，小數無條件捨去</p>`;
    const watch = v.watch.length ? `<p class="ch-watch">觀戰：${v.watch.map((u) => `<span style="--c:${u.color}"><i></i>${esc(u.name)} <em>${u.score}</em></span>`).join('')}</p>` : '';
    return `<div class="intro round-intro chase-intro">${head}${body}${watch}<p class="ps-foot keyhint">按 → 開始第 1 題</p></div>`;
  }
  // 追分結算畫面
  function chaseEndHTML(v, d) {
    const line = (u) => `<span class="ce-c">答對 <em>${u.c}</em> 題</span><span class="ce-arrow">→</span><span class="ce-gain ${d[u.i] > 0 ? 'up' : ''}">${d[u.i] > 0 ? '+' : ''}${d[u.i]} 分</span>`;
    return `<div class="ce">
      <header class="ce-top"><p class="intro-kicker">第 ${groupRoundObjs().findIndex((x) => G.set.round && x.key === G.set.round.key) + 1} 關｜追分結算</p><h1>追分結算</h1></header>
      <div class="ce-rows${v.up.length > 3 ? ' many' : ''}">${v.up.map((u, k) => { const t = G.teams[u.i]; return `<div class="ce-row" style="--c:${t.color};--d:${k * 150}ms"><span class="ce-no">${u.i + 1}</span><b class="ce-name">${esc(t.name)}</b>${line(u)}<span class="ce-tot"><s>${t.score}</s>→<em>${t.score + d[u.i]}</em></span></div>`; }).join('')}</div>
      <p class="ce-note">目標 ${fmtN(v.target)} 分｜加分＝（目標 − 開場分數）× 答對題數 ÷ ${v.n}，小數無條件捨去｜按確認才會加進總分</p>
      <div class="ce-act"><button type="button" class="btn small ghost" data-act="endprev">← 回最後一題</button><button type="button" class="btn primary ce-ok" data-act="chaseok">確認加分 →（Enter）</button></div>
    </div>`;
  }
  // 追分進度列（投影上方）：每個上場組的答對題數（組名一行、題數一行，5 組上場也排得下），右側目標分數；不顯示累計分
  function chaseBarHTML(v) {
    const long = (name) => ([...name].length > 7 ? ' class="long"' : '');   // 8～10 個字的組名縮小，不截字
    return `<div class="cb-multi">${v.up.map((u) => `<span class="cb-chip" data-i="${u.i}" style="--c:${u.color}"><b${long(u.name)}>${esc(u.name)}</b><span class="cb-line"><small>答對 <em>${u.c}</em> 題</small></span></span>`).join('')}<span class="cb-goal"><small>目標</small> <b>${fmtN(v.target)}</b></span></div>`;
  }
  let chaseBarKey = '';
  function chaseRender(bumpTeam) {
    const el = $('#chasebar'); if (!el) return;
    const v = chaseView(), vis = !!(v && v.kind === 'on' && v.live && ['q', 'gap', 'material', 'setend'].includes(G.screen));
    el.hidden = !vis; stage.dataset.chase = vis ? 'on' : 'off';
    if (!vis) { chaseBarKey = ''; return; }
    const html = chaseBarHTML(v);
    if (html !== chaseBarKey) { chaseBarKey = html; el.innerHTML = html; }
    if (bumpTeam != null) { const chip = el.querySelector(`.cb-chip[data-i="${bumpTeam}"]`); if (chip) { chip.classList.remove('bump'); void chip.offsetWidth; chip.classList.add('bump'); } }
  }
  // 主畫面計分板：設定「一律隱藏／有第二畫面時隱藏／一律顯示」，主持人畫面可以暫時叫出（C 鍵）
  const sbVisible = () => {
    if (sbForce) return true;
    const m = settings.global.display.scorebar || 'hide';
    return m === 'show' || (m === 'auto' && !dual());
  };
  // 計分板隱藏時的加分提示：連按多組（全員作答）會並排顯示，同一組連按會合併成一個數字
  const toasts = {};
  // 換題時立刻收掉上一題的加分提示（不要蓋到下一題的畫面）
  let toastQ = null;
  function clearScoreToasts() {
    Object.keys(toasts).forEach((k) => { clearTimeout(toasts[k].timer); toasts[k].el.remove(); delete toasts[k]; });
  }
  function scoreToast(team, delta) {
    const t = G.teams[team]; if (!t) return;
    let box = $('#sb-toasts');
    if (!box) { box = document.createElement('div'); box.id = 'sb-toasts'; box.className = 'sb-toasts'; $('#safe').appendChild(box); }
    let k = toasts[team];
    if (k && k.el.isConnected) { k.sum += delta; clearTimeout(k.timer); k.el.classList.remove('again'); void k.el.offsetWidth; k.el.classList.add('again'); }
    else {
      k = toasts[team] = { sum: delta, el: document.createElement('div') };
      k.el.className = 'sb-toast'; k.el.dataset.team = team; k.el.style.setProperty('--c', t.color);
      const after = [...box.children].find((c) => +c.dataset.team > team);
      box.insertBefore(k.el, after || null);
    }
    k.el.innerHTML = `<span class="sb-key">${team + 1}</span><b>${esc(t.name)}</b><i>${k.sum > 0 ? '+' : ''}${k.sum}</i>`;
    k.timer = setTimeout(() => { k.el.classList.add('out'); setTimeout(() => { k.el.remove(); if (toasts[team] === k) delete toasts[team]; }, 350); }, 2600);
  }
  function renderScorebar(team, delta) {
    const bar = $('#scorebar');
    const inScreen = G.teams.length && SCORE_SCREENS.includes(G.screen);
    // 題組結算頁本身就是排名（最後一關還要保密累計）：計分板不自動出現，按 C 才叫出
    const showIt = inScreen && (sbForce || (sbVisible() && !(G.screen === 'result' && G.endKey)));
    stage.dataset.sb = showIt ? 'on' : 'off';
    bar.hidden = !showIt;
    if (showIt) clearScoreToasts();   // 叫出計分板時立刻收掉加分提示（計分板本身會顯示分數）
    if (!showIt) { if (inScreen && team != null && delta) scoreToast(team, delta); renderScoresFull(); return; }
    // 同樣的組數只更新分數，前一組的加分動畫不會被蓋掉（全員作答連按多組時每組都看得到 +1）
    const cells = bar.querySelectorAll('.sb-team');
    if (cells.length !== G.teams.length) {
      bar.innerHTML = G.teams.map((t, i) => `
        <div class="sb-team" style="--c:${t.color}">
          <span class="sb-key">${i + 1}</span><span class="sb-name">${esc(t.name)}</span><b class="sb-score">${t.score}</b>
        </div>`).join('');
    }
    bar.querySelectorAll('.sb-team').forEach((c, i) => {
      const t = G.teams[i];
      c.style.setProperty('--c', t.color);
      c.querySelector('.sb-name').textContent = t.name;
      c.querySelector('.sb-score').textContent = t.score;
      if (i === team && delta) {
        c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump');
        const d = document.createElement('span');
        d.className = `sb-delta ${delta > 0 ? 'up' : 'down'}`; d.textContent = `${delta > 0 ? '+' : ''}${delta}`;
        c.appendChild(d); setTimeout(() => d.remove(), 1300);
      }
    });
    renderScoresFull();
  }
  function renderScoresFull() {
    const el = $('#scores-full');
    el.hidden = !scoresFull;
    if (!scoresFull) return;
    const order = G.teams.map((tm, i) => ({ tm, i })).sort((a, b) => b.tm.score - a.tm.score);
    el.innerHTML = `<div class="sf-box"><h2>目前分數</h2>${order.map((r, k) => `<div class="sf-row" style="--c:${r.tm.color}"><span>${k + 1}</span><b>${esc(r.tm.name)}</b><em>${r.tm.score}</em></div>`).join('')}<p>按 S 關閉</p></div>`;
  }

  /* ---------- 排名 ---------- */
  function rankOrder() {
    const sorted = G.teams.map((tm, i) => ({ tm, i })).sort((a, b) => b.tm.score - a.tm.score);
    let place = 0, last = null;
    sorted.forEach((r, k) => { if (r.tm.score !== last) { place = k + 1; last = r.tm.score; } r.place = place; });
    return sorted;
  }
  function rankApply(sound) {
    const cards = [...document.querySelectorAll('.rank-card')];
    const n = cards.length;
    cards.forEach((c) => { const k = +c.dataset.rank; c.classList.toggle('in', k >= n - G.rankStep); });
    const hint = $('#rank-hint');
    if (hint) hint.textContent = G.rankStep >= n ? '恭喜所有隊伍！' : G.rankStep === n - 1 ? '按下一步揭曉冠軍' : '';
    if (sound && G.rankStep === n) { Q.sound.play('fanfare'); confetti(); }
    else if (sound) Q.sound.play(G.rankStep === n - 1 ? 'drum' : 'reveal');
  }
  function rankNext() {
    const n = G.teams.length;
    if (G.rankStep >= n) return;
    G.rankStep++; rankApply(true); persist(); broadcast();
  }
  function confetti() {
    const cv = $('#confetti'); if (!cv || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const g = cv.getContext('2d');
    const ps = Array.from({ length: 220 }, () => ({ x: 960 + (Math.random() - 0.5) * 300, y: 420, vx: (Math.random() - 0.5) * 26, vy: -Math.random() * 26 - 6, r: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.3, c: realColor(TEAM_COLORS[Math.floor(Math.random() * 6)]), w: 10 + Math.random() * 12 }));
    let f = 0;
    (function loop() {
      g.clearRect(0, 0, 1920, 1080);
      ps.forEach((p) => { p.vy += 0.55; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr; g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.fillStyle = p.c; g.fillRect(-p.w / 2, -p.w / 4, p.w, p.w / 2); g.restore(); });
      if (++f < 260 && G.screen === 'ranking') requestAnimationFrame(loop); else g.clearRect(0, 0, 1920, 1080);
    })();
  }

  /* ---------- 倒數 ---------- */
  function timerReset(q, start) {
    const e = eff().countdown;
    T.running = false; T.done = false; cancelAnimationFrame(T.raf);
    const el = $('#timer');
    if (el) el.classList.remove('bz-time', 'bz-hide');
    // 手機搶答時不跑題目倒數；倒數圈先留著位置（看不見），作答倒數時才顯示，題目列高度不會變
    if (q && buzzOn()) { if (el) { el.hidden = false; el.classList.remove('urgent'); el.classList.add('bz-hide'); } T.total = 0; return; }
    // 只有所有人一起答（選擇、是非、排順序）有作答倒數；搶答不倒數（老大 2026-12-26）
    if (!e.answerOn || !q || !allAnswer(q)) { if (el) el.hidden = true; T.total = 0; return; }
    T.total = ansSec(q.type, e); T.left = T.total; T.lastSec = null;
    if (el) el.classList.toggle('bz-hide', !start && goState() !== 'done');   // 按「開始作答」之前倒數圈先留位置不顯示
    if (el) el.hidden = false;
    drawTimer();
    if (start) timerStart();
  }
  function timerStart() {
    const e = eff().countdown;
    if (!e.answerOn || !T.total || T.done || buzzOn()) return;
    const el = $('#timer'); if (el) el.classList.remove('bz-hide');
    flyTimer();
    T.running = true; T.last = performance.now();
    cancelAnimationFrame(T.raf); T.raf = requestAnimationFrame(timerLoop);
    broadcast();
  }
  function timerStop() { T.running = false; cancelAnimationFrame(T.raf); drawTimer(); broadcast(); }
  function timerLoop(now) {
    if (!T.running) return;
    T.left = Math.max(0, T.left - (now - T.last) / 1000); T.last = now;
    const sec = Math.ceil(T.left);
    if (sec !== T.lastSec) {
      T.lastSec = sec;
      if (eff().countdown.tick && T.left > 0) Q.sound.play(sec <= 5 ? 'tickFinal' : 'tick');
      broadcast();
    }
    drawTimer();
    if (T.left <= 0) return timeUp();
    T.raf = requestAnimationFrame(timerLoop);
  }
  // 倒數結束（時間到，或 Shift+T／手機「⏹ 結束倒數」立刻歸零）
  function timeUp() {
    cancelAnimationFrame(T.raf);
    T.left = 0; T.running = false; T.done = true; drawTimer();
    Q.sound.play('timeUp'); stage.classList.add('time-up');
    setTimeout(() => stage.classList.remove('time-up'), 900);
    if (eff().countdown.autoReveal && G.screen === 'q') { const q = curQ(), p = planFor(q); if (G.step < p.reveal) { const pv = G.step; G.step = p.reveal; applyStep(pv); } }
    broadcast();
  }
  function drawTimer() {
    const fg = $('#tr-fg'), num = $('#tr-num'), el = $('#timer');
    if (!fg || !T.total) return;
    const c = 2 * Math.PI * 52;
    fg.style.strokeDasharray = c; fg.style.strokeDashoffset = c * (1 - T.left / T.total);
    num.textContent = Math.ceil(T.left);
    el.classList.toggle('urgent', T.left <= 5 && T.left > 0);
    el.classList.toggle('paused', !T.running && !T.done && T.left < T.total);
    el.classList.toggle('idle', !T.running);
  }
  // T 鍵＝倒數暫停／繼續（2026-12-02 老大：跟手機 ⚙「⏸ 暫停倒數」一致；重新倒數用 R）；倒數已結束時按 T＝再倒數一次
  function timerToggle() {
    if (G.screen !== 'q' || !T.total) return;
    if (T.running) { timerStop(); flash('倒數暫停｜按 T 繼續'); return; }
    if (T.done) return timerReset(curQ(), true);
    timerStart();
  }
  function timerRestart() { if (G.screen === 'q') timerReset(curQ(), true); }
  // Shift+T＝倒數立刻歸零結束（2026-12-02 老大；手機 ⚙「⏹ 結束倒數」）：倒數中或暫停中都可以
  function timerEnd() {
    if (G.screen !== 'q' || !T.total || T.done) return;
    timeUp();
  }

  /* ---------- 題目提示（💡 按鈕、I 鍵、主持人畫面） ----------
     自訂提示（tip）先給；選擇題再一次刪去一個錯誤選項（留 2 個）；是非題只有自訂提示；
     其他題型：先顯示答案字數（○○○），再一個字一個字揭開（最後一個字不揭開） */
  const isCh = (c) => /[\p{L}\p{N}]/u.test(c);
  function tipSteps(q) {
    const steps = q.tip ? [{ text: q.tip }] : [];
    if (picQuote(q)) {
      // 圖片台詞題：短提示（開頭字／前一句）是提示按鈕的效果，露在字框裡（老大 2026-12-31）
      steps.push(...Q.types.fill.tips(q, $('#qbody')));
    } else if (q.type === 'choice') {
      const body = $('#qbody'), n = body ? body.querySelectorAll('.opt').length : 0;
      for (let i = 0; i < n - 2; i++) steps.push({ elim: true });
    } else if (q.type === 'order') {
      // 排順序：自訂提示之後，先說第 1 個、再說最後 1 個
      const ty = Q.types.order, c = ctxFor(q), k = ty.keys(q, c), o = ty.options(q, c), say = (x) => `${x} ${(o.find((z) => z.key === x) || {}).text || ''}`;
      steps.push({ text: `第 1 個是 ${say(k[0])}` }, { text: `最後 1 個是 ${say(k[3])}` });
    } else if (q.template === 'J') {
      // 歌詞填空：直接把字一格一格填進方框（最後一個字不填）
      const k = $('#qbody') ? $('#qbody').querySelectorAll('.j-blank .ch').length : 0, en = !!($('#qbody') && $('#qbody').querySelector('.j-blank .ch.w'));
      for (let r = 1; r < k; r++) steps.push({ boxes: r, text: `已提示 ${r} 個${en ? '單字' : '字'}` });
    } else if (Q.mixPairs && Q.types[q.type].template(q) === 'K') {
      // 錯棚現場：先說有幾個錯詞，再依序說每個錯詞來自哪部作品
      const ps = Q.mixPairs(q);
      if (ps.length) steps.push({ text: `句子裡有 ${ps.length} 個錯詞` });
      ps.forEach((x, i) => steps.push({ text: `第 ${i + 1} 個錯詞來自《${x.from}》` }));
    } else if (q.type !== 'truefalse') {
      const ans = String(Q.types[q.type].answer(q, ctxFor(q)) || '').replace(/（完整：.*$/, ''), chars = [...ans], k = chars.filter(isCh).length;
      if (k) for (let r = 0; r < Math.max(1, k - 1); r++) {
        let seen = 0; const shown = chars.map((c) => (isCh(c) ? (seen++ < r ? c : '○') : c)).join('');
        steps.push({ text: r === 0 ? `${shown}（共 ${k} 個字）` : shown });
      }
    }
    return steps;
  }
  function tipState() {
    const q = G.screen === 'q' ? curQ() : null; if (!q) return null;
    const p = planFor(q), steps = tipSteps(q);
    return { q, steps, revealed: G.step >= p.reveal, left: Math.max(0, steps.length - tipN) };
  }
  function renderTip() {
    const box = $('#tipbox'), btn = $('#tip-btn'), s = tipState(); if (!box || !btn) return;
    const done = !s || s.revealed;
    btn.hidden = done || dual();
    btn.disabled = !s || !s.left;
    const shown = s ? s.steps.slice(0, tipN).filter((x) => x.text && x.quote == null) : [];   // 台詞的露字直接顯示在字框，不在提示框重複
    const elim = tipOut.length;
    const txt = shown.length ? shown[shown.length - 1].text : '';
    const parts = [s && s.q.tip && tipN > 0 ? s.q.tip : '', txt && txt !== (s && s.q.tip) ? txt : '', elim ? `已刪去 ${elim} 個錯誤選項` : ''].filter(Boolean);
    box.hidden = done || !parts.length;
    box.innerHTML = parts.length ? `<b>💡 提示</b>${parts.map((t) => `<span>${esc(t)}</span>`).join('')}` : '';
    const body = $('#qbody'); if (body) body.querySelectorAll('.opt').forEach((o) => o.classList.toggle('tip-out', !done && tipOut.includes(o.dataset.oi)));
    if (s && body && picQuote(s.q)) { const used = s.steps.slice(0, tipN).filter((x) => x.quote != null); Q.types.fill.showTip(body, s.q, Math.max(0, ...used.map((x) => x.quote)), used.some((x) => x.before)); }
    const nb = s ? Math.max(0, ...s.steps.slice(0, tipN).map((x) => x.boxes || 0)) : 0;
    if (body) body.querySelectorAll('.j-blank .ch').forEach((c, i) => c.classList.toggle('hint', !done && i < nb));
  }
  function useTip() {
    const s = tipState(); if (!s || s.revealed) return;
    if (!s.left) { flash('沒有更多提示了'); return; }
    const st = s.steps[tipN]; tipN++;
    if (st.elim) {
      const body = $('#qbody'), q = s.q;
      const cand = [...body.querySelectorAll('.opt')].map((o) => o.dataset.oi).filter((r) => r !== 'a' && !tipOut.includes(r) && !body.querySelector(`.opt[data-oi="${r}"]`).classList.contains('out'));
      const pick = Q.shuffle(cand, Q.rng(Q.hash(q.id) + tipN))[0];
      if (pick != null) tipOut.push(pick);
      Q.sound.play('eliminate');
    } else Q.sound.play('option', tipN);
    renderTip(); broadcast();
  }

  /* ---------- 提示 / 訊息 ---------- */
  function renderHints() {
    const el = $('#hints');
    const keys = !!settings.global.display.showKeys;
    stage.classList.toggle('show-keys', keys);   // 左上「‹ 選單」、各頁底部的按鍵提示與按鍵列、結算底部按鈕：預設隱藏，按 H 一起顯示（老大 2026-12-24）
    const on = keys && ['q', 'intro', 'gap', 'material', 'setend', 'chaseend', 'result', 'rest', 'ranking'].includes(G.screen);
    el.hidden = !on;
    renderTip();
    let t = '→ 下一步　← 上一題' + (G.teams.length ? '　1～' + G.teams.length + ' 加分　Shift+數字 扣分　Z 復原　C 計分板　S 排名' : '');
    if (G.screen === 'q') t += matReplayable() ? '　T 暫停／繼續倒數　Shift+T 結束倒數　R 重播素材　L 重播影音　I 提示　J 跳題' : '　T 暫停／繼續倒數　Shift+T 結束倒數　R 重新倒數　L 重播影音　I 提示　J 跳題';
    if (G.screen === 'material') t += '　L／R 重播素材';
    if (G.screen === 'setend') t = '→ 下一步　← 回上一題　Z 復原　C 計分板　S 排名';
    if (chaseOn()) {   // 第 6 關追分：數字鍵改記答對題數
      const k = G.chase.up.map((i) => i + 1).join('、');
      if (G.screen === 'intro') t = G.chase.pub ? `→ 開始第 1 題　N 不追分，照一般玩　B 黑畫面` : `→ 公布追分上場組　N 不追分，照一般玩　B 黑畫面`;
      else if (G.screen === 'chaseend') t = '→／Enter 確認加分（才會寫進總分）　← 回最後一題　Z 復原上一題答對';
      else t = `追分關卡：${k} 記答對 1 題　Shift+${k} 取消這題　Z 復原　→ 下一步　← 上一題　T 倒數`;
    }
    if (G.screen === 'result' && G.endKey) { const nx = nextRoundObj(); t = `→ ${nx ? `開始第 ${groupRoundObjs().indexOf(nx) + 1} 關` : '最終排名'}　← 回本關最後一題　1～${G.teams.length} 補分　Shift+數字 扣分　Z 復原　W 休息一下　B 黑畫面`; }
    if (G.screen === 'rest') { const nx = nextRoundObj(); t = `→ ${nx ? `開始第 ${groupRoundObjs().indexOf(nx) + 1} 關` : '最終排名'}　← 或 W 回本關結算　B 黑畫面`; }
    if (BGM.el) t += '　G 背景音樂開／關　K 大／小聲';
    t += PREVIEW_ROUND ? '　H 隱藏提示' : '　Q 選單　H 隱藏提示';
    el.textContent = t;
  }
  let flashTimer = 0;
  function flash(msg) {
    const el = $('#flash'); el.textContent = msg; el.hidden = false; clearTimeout(flashTimer); flashTimer = setTimeout(() => { el.hidden = true; }, 2200);
    if (!PREVIEW) { try { bus.post({ from: 'main-flash', msg }); } catch (e) { /* 啟動中，轉傳還沒建立 */ } }   // 主持人畫面（手機）也看得到提示訊息
  }
  const toast = flash;
  let menuArmed = 0;
  function toMenu() {
    if (['menu', 'gallery', 'title', 'teams', 'pick', 'saves'].includes(G.screen)) return;
    if (G.screen === 'q' && Date.now() - menuArmed > 2500) { menuArmed = Date.now(); flash('再按一次 Q 回到關卡選單'); return; }
    timerStop();
    if (GALLERY) return show('gallery');
    if (isDemo()) return demoLeave('示範關結束。');
    if (G.quick) return quickHome();   // 單玩一關：回到選題組或選關卡
    if (!G.teams.length) return show('title');
    show(groupRoundObjs().length ? 'menu' : 'pick');
  }

  /* ---------- 左上角「退出」按鈕：題目、片頭、過場卡、示範題都有，按下先確認 ---------- */
  const exitBtn = document.createElement('button');
  exitBtn.type = 'button'; exitBtn.className = 'exit-btn'; exitBtn.dataset.act = 'exitask'; exitBtn.hidden = true;
  exitBtn.setAttribute('aria-label', '回到選單');
  exitBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg><small>選單</small>';
  stage.appendChild(exitBtn);
  function renderExit() {
    const sp = spec2();   // 示範關新規格：左上角常駐「上一頁」，題目、公布、過場卡、結算都有，按下直接跳出（2026-12-17 老大）
    exitBtn.hidden = (PREVIEW && !(PREVIEW_ROUND && sp)) || GALLERY || !(sp ? ['intro', 'q', 'gap', 'material', 'setend', 'result'] : ['intro', 'q', 'gap', 'material', 'setend']).includes(G.screen);
    exitBtn.dataset.act = sp ? 'exitnow' : 'exitask'; exitBtn.classList.toggle('s2', sp);
    const sm = exitBtn.querySelector('small'); if (sm) sm.textContent = sp ? '上一頁' : '選單';
    exitBtn.setAttribute('aria-label', sp ? '上一頁（跳出關卡）' : '回到選單');
  }
  stage.appendChild(matView);
  matView.addEventListener('click', (e) => { e.stopPropagation(); closeMatView(); });
  function askExit() {
    overlay = { kind: 'exit' };
    const el = $('#overlay'); el.hidden = false;
    el.innerHTML = `
      <div class="ov-box exit-box" role="dialog" aria-label="回到選單？">
        <h2>回到選單？</h2>
        <p>${G.quick ? '回到選題組或選關卡，分數保留' : isDemo() ? '示範關的分數會歸零' : '這一關的進度會保留在結算'}</p>
        <div class="exit-act"><button type="button" class="btn ghost" data-act="closeov">繼續</button><button type="button" class="btn primary" data-act="exitok" id="exit-ok">回到選單</button></div>
      </div>`;
    const ok = $('#exit-ok'); if (ok) ok.focus();
  }
  function exitNow() {   // 示範關新規格：不問，直接跳出關卡；分數保留（整關試播沒有選單，回到首頁）
    bgmStop(); timerStop(); Q.stopMedia();
    if (PREVIEW_ROUND) { location.href = location.pathname.replace(/[^/]*$/, '') + 'index.html'; return; }
    overlay = null; menuArmed = Date.now(); toMenu();
  }
  function exitOk() { overlay = null; $('#overlay').hidden = true; $('#overlay').innerHTML = ''; menuArmed = Date.now(); toMenu(); }

  /* ---------- 題組預覽 ---------- */
  function openPreview(key) {
    const set = G.pending[key] || Q.makeSet(key);
    G.pending[key] = set; persist();
    overlay = { kind: 'preview', key };
    renderPreview();
  }
  function renderPreview() {
    const el = $('#overlay'); const key = overlay.key; const set = G.pending[key]; const t = Q.themes[key];
    const used = Q.getUsed();
    el.hidden = false;
    el.innerHTML = `
      <div class="ov-box wide">
        <header class="ov-head"><h2>預覽題組：${esc(t.name)}</h2><button type="button" class="btn small ghost" data-act="closeov">關閉</button></header>
        <div class="pv-tools">
          <span>題組編號 <b>#${set.seed}</b></span>
          <label>用編號重現 <input id="pv-seed" type="number" min="1" max="999999" placeholder="輸入編號"></label>
          <button type="button" class="btn small ghost" data-act="pvseed">套用編號</button>
          <button type="button" class="btn small ghost" data-act="pvnew">重新抽題</button>
        </div>
        <ol class="pv-list">${set.ids.map((id, i) => { const q = Q.findQ(id); return `
          <li><span class="pv-lv l${q.level}">${Q.LEVEL[q.level]}</span>${q.play ? `<span class="pv-play">${esc(q.playName || q.play)}</span>` : ''}<span class="pv-q">${esc(Q.qText(q))}</span>
          ${used[id] ? `<span class="pv-used">用過 ${used[id]}</span>` : ''}<button type="button" class="btn small ghost" data-swap="${i}">換一題</button></li>`; }).join('')}
        </ol>
        <div class="ov-foot"><span class="muted">確認後，按「開始這一關」就會使用這組題目</span><button type="button" class="btn primary" data-act="closeov">確定</button></div>
      </div>`;
  }

  /* ---------- 設定 ---------- */
  const SCHEMA = [
    { sec: 'countdown', title: '倒數與蓋章', fields: [
      ['answerOn', 'bool', '答題倒數（選擇、是非、排順序的作答倒數）'], ['preOn', 'bool', '搶答倒數：蓋章前的 3、2、1'], ['ansRingOn', 'bool', '搶到之後的回答倒數（5 秒，手機搶答才用得到）'], ['stamp', 'bool', '蓋章（開始作答！／開始搶答！）'], ['seconds.order', 'num', '排順序作答（秒，不分難度）', 5, 600],
      ['tick', 'bool', '倒數滴答音效'], ['autoReveal', 'bool', '時間到自動公布答案'], ['lockReveal', 'bool', '倒數結束前不能公布答案（按 T 暫停或 Shift+T 結束倒數後可公布）']] },
    { sec: 'reveal', title: '公布答案流程', fields: [
      ['flow', 'select', '流程', [['direct', '題目和選項一起出現，按一次公布'], ['stagger', '先出題目，下一步全部選項一起出現，再公布'], ['eliminate', '逐一刪去錯誤選項，再公布']]]] },
    { sec: 'scoring', title: '計分', fields: [
      ['mode', 'select', '計分方式', [['level', '依難度給分'], ['fixed', '每題固定分數']]], ['fixed', 'num', '固定分數', 1, 100],
      ['level.1', 'num', '簡單題分數', 0, 100], ['level.2', 'num', '中等題分數', 0, 100], ['level.3', 'num', '困難題分數', 0, 100],
      ['penalty', 'bool', '答錯扣分（Shift + 數字鍵）'], ['penaltyPoints', 'num', '扣分分數', 1, 100]] },
    { sec: 'set', title: '題組', fields: [
      ['count', 'num', '每次出題數', 1, 200], ['mix.1', 'num', '簡單題比例（%）', 0, 100], ['mix.2', 'num', '中等題比例（%）', 0, 100], ['mix.3', 'num', '困難題比例（%）', 0, 100],
      ['excludeUsed', 'bool', '優先排除用過的題目'], ['sortByLevel', 'bool', '由簡單到困難排列'], ['optionCount', 'num', '選擇題顯示幾個選項（最多 4 個；錯誤選項不夠時全部顯示）', 2, 4]] },
    { sec: 'sound', title: '音效', global: true, fields: [['enabled', 'bool', '開啟音效'], ['volume', 'range', '音量', 0, 1]] },
    { sec: 'dual', title: '雙螢幕', global: true, fields: [['enabled', 'bool', '使用主持人視窗（按 P 開啟）']] },
    { sec: 'display', title: '畫面', global: true, fields: [['showKeys', 'bool', '投影畫面顯示按鍵提示（按 H 切換）'], ['scorebar', 'select', '主畫面計分板（主持人畫面可以隨時叫出）', [['hide', '一律隱藏'], ['auto', '有第二畫面時隱藏'], ['show', '一律顯示']]]] },
    { sec: 'phoneBuzz', title: '手機搶答', global: true, anyScope: true, fields: [['on', 'bool', '手機搶答（關掉時搶答題改舉手，主持人按組別加分；選擇、是非、排順序照樣用手機）']] },
    { sec: 'approvedOnly', title: '關卡核准', global: true, anyScope: true, fields: [['on', 'bool', '只顯示已核准關卡（示範關一律出現；關掉＝全部出現）']] },
    { sec: 'chase', title: '第 6 關追分', global: true, anyScope: true, fields: [['on', 'bool', '追分（打開後，第 6 關會照各組分差啟動追分；預設關）']] }
  ];
  const getPath = (o, p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
  const setPath = (o, p, v) => { const ks = p.split('.'); let a = o; ks.slice(0, -1).forEach((k) => { a[k] = a[k] || {}; a = a[k]; }); a[ks[ks.length - 1]] = v; };

  function openSettings(scope) {
    overlay = { kind: 'settings', scope: scope || 'global' };
    renderSettings();
  }
  function renderSettings() {
    settings = Q.getSettings();
    const scope = overlay.scope, isG = scope === 'global';
    const usedN = Object.keys(Q.getUsed()).length, sv = saveCur();
    const el = $('#overlay'); el.hidden = false;
    const secs = SCHEMA.filter((s) => isG || !s.global || s.anyScope).map((s) => {
      const cg = !!s.anyScope;   // 手機搶答、第 6 關追分是全域設定：任何範圍都看得到、改的都是全域
      const custom = !isG && !cg && !!(settings.themes[scope] || {})[s.sec];
      const src = isG || cg ? settings.global[s.sec] : Q.effective(scope)[s.sec];
      const dis = !isG && !cg && !custom;
      return `<fieldset class="set-sec"><legend>${s.title}</legend>
        ${isG || cg ? '' : `<label class="set-row custom"><input type="checkbox" id="cus-${s.sec}" data-custom="${s.sec}" ${custom ? 'checked' : ''}> 此主題使用自訂值（不勾選＝沿用全域）</label>`}
        ${s.fields.map(([k, type, label, a, b]) => {
          const id = `f-${s.sec}-${k.replace('.', '-')}`, v = getPath(src, k), d = dis ? 'disabled' : '';
          if (type === 'bool') return `<label class="set-row"><input type="checkbox" id="${id}" data-f="${s.sec}|${k}|bool" ${v ? 'checked' : ''} ${d}> ${label}</label>`;
          if (type === 'select') return `<label class="set-row">${label}<select id="${id}" data-f="${s.sec}|${k}|select" ${d}>${a.map(([ov, ol]) => `<option value="${ov}" ${ov === v ? 'selected' : ''}>${ol}</option>`).join('')}</select></label>`;
          if (type === 'range') return `<label class="set-row">${label}<input type="range" id="${id}" min="${a}" max="${b}" step="0.05" value="${v}" data-f="${s.sec}|${k}|num" ${d}></label>`;
          return `<label class="set-row">${label}<input type="number" id="${id}" min="${a}" max="${b}" value="${v}" data-f="${s.sec}|${k}|num" ${d}></label>`;
        }).join('')}</fieldset>`;
    }).join('');
    el.innerHTML = `
      <div class="ov-box wide">
        <header class="ov-head"><h2>設定</h2>
          <label class="scope">套用範圍 <select id="scope" data-act="scope"><option value="global" ${isG ? 'selected' : ''}>全域預設</option>${Q.themeList().map((t) => `<option value="${t.key}" ${scope === t.key ? 'selected' : ''}>主題：${esc(t.name)}</option>`).join('')}</select></label>
          ${['pick', 'menu', 'result', 'rest'].includes(G.screen) && !PREVIEW && !GALLERY ? '<button type="button" class="btn small ghost" data-act="regroup">重新分組</button>' : ''}
          <button type="button" class="btn small ghost" data-act="closeov">完成</button></header>
        <div class="bd-row"><b>底色</b>${Object.entries(Q.BACKDROPS).map(([k, b]) => `<button type="button" class="${disp.backdrop === k ? 'on' : ''}" aria-pressed="${disp.backdrop === k}" data-backdrop="${k}" style="--a:${Q.displayTone(disp) === 'light' ? b.light.bg1 : b.bg1};--b:${Q.displayTone(disp) === 'light' ? b.light.bg2 : b.bg2}"><i></i>${b.name}</button>`).join('')}<small>整場活動所有畫面同一個底色${disp.mode === 'dark' ? '' : disp.mode === 'light' ? '（淺色模式用同色系的淺色）' : `（目前背景模式是${Q.MODES.find(([k]) => k === disp.mode)[1]}，不套用底色）`}</small></div>
        <div class="set-grid">${secs}</div>
        <div class="ov-foot">
          <span class="muted">設定會自動儲存在這台電腦的瀏覽器</span>
          <button type="button" class="btn small ghost" data-act="display">投影調整</button>
          <button type="button" class="btn small ghost" data-act="editor">題庫編輯</button>
          ${sv ? `<button type="button" class="btn small ghost" data-act="resetplayed">重置已玩過的關卡（${Object.keys(sv.rounds).length} 關）｜${esc(sv.name)}</button>` : ''}
          <button type="button" class="btn small ghost" data-act="clearused">清除使用紀錄（${usedN} 題）</button>
          <button type="button" class="btn small ghost" data-act="fbdown">⬇ 下載回饋紀錄（${fbAll().length} 筆）</button>
          <button type="button" class="btn small ghost" data-act="fbclear">清除回饋紀錄</button>
          <button type="button" class="btn small ghost" data-act="resetset">全部恢復預設</button>
        </div>
      </div>`;
  }
  function onSettingChange(target) {
    const scope = overlay.scope;
    if (target.dataset.custom) {
      const sec = target.dataset.custom;
      settings.themes[scope] = settings.themes[scope] || {};
      if (target.checked) settings.themes[scope][sec] = Q.clone(settings.global[sec]); else delete settings.themes[scope][sec];
      Q.setSettings(settings); renderSettings(); return;
    }
    const [sec, key, type] = target.dataset.f.split('|');
    let v = type === 'bool' ? target.checked : type === 'num' ? Number(target.value) : target.value;
    if (type === 'num' && !Number.isFinite(v)) return;
    const gl = scope === 'global' || SCHEMA.some((s) => s.sec === sec && s.anyScope);
    const obj = gl ? settings.global : (settings.themes[scope] = settings.themes[scope] || {});
    if (!gl) obj[sec] = obj[sec] || Q.clone(settings.global[sec]);
    setPath(gl ? settings.global[sec] : obj[sec], key, v);
    Q.setSettings(settings);
    Q.sound.config(settings.global.sound);
    Q.mediaVolume(settings.global.sound.enabled ? settings.global.sound.volume : 0);
    if (sec === 'sound' && key === 'volume') Q.sound.play('plus');
    if (sec === 'chase' && key === 'on' && !v) chaseOff();
    if (sec === 'approvedOnly') planCheck();
    renderHints(); renderScorebar(); buzzSend(); broadcast();
  }
  function closeOverlay() {
    overlay = null; $('#overlay').hidden = true; $('#overlay').innerHTML = '';
    if (G.screen === 'menu' || G.screen === 'title' || G.screen === 'pick' || G.screen === 'saves') show(G.screen); else broadcast();
  }

  /* ---------- 回饋紀錄（舊的題目評價） ----------
     題目評價（手機答案卡下方 5 顆星、沒評價不能下一題）已取消（2026-12-03 老大，題組 1 試玩）：公布後主持人直接按下一題。
     以前存下的紀錄（這台電腦的瀏覽器 chillquiz.feedback-v1）仍可以在「設定」下載或清除。 */
  const FB_KEY = 'feedback-v1';
  const fbAll = () => { const a = Q.load(FB_KEY, []); return Array.isArray(a) ? a : []; };
  const nowText = () => { const d = new Date(), p2 = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`; };
  const csvCell = (v) => { const s = String(v == null ? '' : v); return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  function fbCSV() {
    const rows = fbAll().slice().sort((a, b) => (a.time < b.time ? -1 : a.time > b.time ? 1 : 0));
    return '﻿' + [['時間', '題號', '題目', '題組', '主題', '星數']].concat(rows.map((r) => [r.time, r.id, r.q, r.set, r.theme, r.stars])).map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
  }
  function fbDownload() {
    const n = fbAll().length;
    if (!n) { flash('還沒有回饋紀錄'); return; }
    try {
      const url = URL.createObjectURL(new Blob([fbCSV()], { type: 'text/csv;charset=utf-8' }));
      const a = document.createElement('a'), d = nowText().replace(/[-:]/g, '').replace(' ', '-').slice(0, 13);
      a.href = url; a.download = `回饋紀錄_${d}.csv`; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      flash(`已下載回饋紀錄（${n} 筆）`);
    } catch (e) { flash('下載失敗，請再試一次'); }
  }

  /* ---------- 主持人視窗 ---------- */
  let presenterWin = null;
  function openPresenter() {
    if (phoneMode()) return openPhone();
    if (!settings.global.dual.enabled) { flash('請先在設定開啟「雙螢幕」'); return; }
    presenterWin = window.open('presenter.html', 'chillquiz-presenter', 'width=1280,height=800');
    if (!presenterWin) flash('瀏覽器擋住了彈出視窗，請允許此網站開啟彈出視窗');
    renderCtl(); setTimeout(broadcast, 800);
  }
  /* ---------- 控制方式小標籤（投影左下角，2026-12-03 老大）：單螢幕｜雙螢幕（主持人視窗開著）｜手機控制（手機已連線）----------
     主持人視窗每 3 秒送一次 ping（js/presenter.js）；7 秒沒收到就當作關掉了。預覽、版型展示不顯示。 */
  let presenterSeen = 0;
  function ctlMode() {
    if (phones > 0) return ['phone', '手機控制'];
    if ((presenterWin && !presenterWin.closed) || (!phoneMode() && Date.now() - presenterSeen < 7000)) return ['dual', '雙螢幕'];
    return ['single', '單螢幕'];
  }
  const ctlEl = document.createElement('div');
  ctlEl.className = 'ctl-mode'; ctlEl.setAttribute('aria-hidden', 'true'); ctlEl.hidden = !!((PREVIEW && PREVIEW_ROUND !== 'DEMO') || GALLERY);   // 示範關預覽（新規格）也顯示，設定鈕只在單螢幕出現
  stage.appendChild(ctlEl);
  let ctlLast = '';
  function renderCtl() {
    if (ctlEl.hidden) return;
    const [k, t] = ctlMode();
    if (k === ctlLast) return;
    const first = !ctlLast; ctlLast = k;
    ctlEl.dataset.mode = k;
    ctlEl.innerHTML = `<i>${k === 'phone' ? '📱' : k === 'dual' ? '🖥🖥' : '🖥'}</i>${t}`;
    setSync();
    if (!first) broadcast();
  }
  setInterval(renderCtl, 2000);
  /* ---------- 單螢幕答題設定（示範關新規格，2026-12-17 老大）：畫面右下角【提示】右側的【設定】----------
     只在示範關、題目頁、單螢幕（沒有主持人視窗、沒有手機）出現。背景音樂開關／音量、題目影音音量、音效開關／音量；調整立即生效，
     都存在這個頁面的記憶體裡，換題不重設（背景音樂的手動暫停也一樣）。再按一次【設定】或點面板外面關閉。 */
  const sfx = { on: !!settings.global.sound.enabled, vol: +settings.global.sound.volume || 0.7 };
  const setBtn = document.createElement('button');
  setBtn.type = 'button'; setBtn.className = 'set-btn'; setBtn.hidden = true; setBtn.textContent = '⚙ 設定';
  const setPanel = document.createElement('div');
  setPanel.className = 'set-panel'; setPanel.hidden = true;
  setPanel.innerHTML = `
    <h3>答題設定</h3>
    <div class="sp-row"><span>背景音樂</span><button type="button" class="sp-tog" data-sp="bgmon"></button></div>
    <div class="sp-row"><span>音樂音量</span><input type="range" min="0" max="100" step="5" data-sp="bgmvol"><b data-sv="bgmvol"></b></div>
    <div class="sp-row"><span>題目影音</span><input type="range" min="0" max="100" step="5" data-sp="mediavol"><b data-sv="mediavol"></b></div>
    <div class="sp-row"><span>音效</span><button type="button" class="sp-tog" data-sp="sfxon"></button></div>
    <div class="sp-row"><span>音效音量</span><input type="range" min="0" max="100" step="5" data-sp="sfxvol"><b data-sv="sfxvol"></b></div>
    <p class="sp-note" hidden></p>`;
  stage.appendChild(setBtn); stage.appendChild(setPanel);
  const pct = (v) => Math.round(v * 100);
  function setSync() {
    const show = spec2() && G.screen === 'q' && !ctlEl.hidden && ctlMode()[0] === 'single';
    setBtn.hidden = !show; stage.classList.toggle('has-set', show);
    if (!show) setPanel.hidden = true;
    if (setPanel.hidden) return;
    const tog = (k, on, dis) => { const b = setPanel.querySelector(`[data-sp="${k}"]`); b.textContent = on ? '開' : '關'; b.classList.toggle('on', !!on); b.disabled = !!dis; };
    tog('bgmon', BGM.el ? !BGM.off : false, !BGM.el);   // 顯示的是基準（開／關），這題被預設暫時靜音時仍顯示開
    tog('sfxon', sfx.on);
    const put = (k, v) => { const i = setPanel.querySelector(`input[data-sp="${k}"]`); if (i !== document.activeElement) i.value = pct(v); setPanel.querySelector(`[data-sv="${k}"]`).textContent = pct(v) + '%'; };
    put('bgmvol', bgmVolNow()); put('mediavol', Q.getMediaVolume()); put('sfxvol', sfx.vol);
    const note = setPanel.querySelector('.sp-note'); note.textContent = '這題還沒有背景音樂（第 2 題起才播）'; note.hidden = !!BGM.el;
  }
  setBtn.addEventListener('click', (e) => { e.stopPropagation(); setPanel.hidden = !setPanel.hidden; setSync(); setBtn.blur(); });
  setPanel.addEventListener('click', (e) => {
    e.stopPropagation();
    const b = e.target.closest('button[data-sp]'); if (!b) return;
    if (b.dataset.sp === 'bgmon') bgmToggle();
    else if (b.dataset.sp === 'sfxon') { sfx.on = !sfx.on; Q.sound.config({ enabled: sfx.on, volume: sfx.vol }); if (sfx.on) Q.sound.play('option', 1); }
    b.blur(); setSync();
  });
  setPanel.addEventListener('input', (e) => {
    const k = e.target.dataset.sp, v = (+e.target.value || 0) / 100;
    if (k === 'bgmvol') { bgmVol = v; bgmApply(150); }
    else if (k === 'mediavol') Q.mediaVolume(v);
    else if (k === 'sfxvol') { sfx.vol = v; Q.sound.config({ enabled: sfx.on, volume: v }); }
    setSync();
  });
  setPanel.addEventListener('change', (e) => { if (e.target.dataset.sp === 'sfxvol' && sfx.on) Q.sound.play('option', 1); e.target.blur(); });
  let spClosed = 0;   // 點面板外面只是關閉面板，這一下不算「點一下＝下一步」
  document.addEventListener('pointerdown', (e) => { if (!setPanel.hidden && !e.target.closest('.set-panel, .set-btn')) { setPanel.hidden = true; spClosed = Date.now(); } }, true);

  /* ---------- 版本狀態小標籤（投影右上角，2026-12-03 老大）----------
     只在開始畫面與選題組畫面顯示（題目、說明、結算一律不顯示；預覽、版型展示不顯示）。文字由 js/core.js Q.checkUpdate() 決定：
     綠＝已是最新｜黃＝下載中、已下載好、網站上有新版本（可以點：重新整理）｜灰＝離線無法確認。畫面顯示時每 3 秒問一次。 */
  const updEl = document.createElement('div');
  updEl.className = 'upd-badge'; updEl.hidden = true;
  stage.appendChild(updEl);
  // 下載進度條（開始／選題組／存檔畫面右上角，在版本小標籤下面；2026-12-31 從上方中央移過來，避免蓋到「目前存檔」列）：網頁模式來自 service worker 的 dl 訊息，連線程式模式來自 updInfo 的 done／total
  const dlEl = document.createElement('div');
  dlEl.className = 'dl-bar'; dlEl.hidden = true;
  dlEl.innerHTML = '<b></b><i><u></u></i>';
  stage.appendChild(dlEl);
  let updInfo = null, updBusy = false, dlSw = null;
  function renderDl() {
    let d = null;
    if (updOn()) {
      if (updInfo && updInfo.kind === 'busy' && updInfo.total) d = { done: updInfo.done, total: updInfo.total };
      else if (dlSw && dlSw.done < dlSw.total) d = dlSw;
    }
    dlEl.hidden = !d;
    if (!d) return;
    const pct = Math.min(100, Math.floor(d.done / d.total * 100));
    const t = !(updInfo && updInfo.kind === 'busy') ? `⬇ 離線檔案下載中 ${pct}%` :   // 網頁模式（第一次與更新）一律這個說法（2026-12-04 老大）
      `⬇ 新版本下載中 ${pct}%（${d.done}／${d.total}）`;
    const b = dlEl.firstChild; if (b.textContent !== t) b.textContent = t;
    dlEl.querySelector('u').style.width = pct + '%';
  }
  if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', (e) => {
    const d = e.data;
    if (!d || d.type !== 'dl' || !d.total) return;
    dlSw = { done: d.done, total: d.total, first: d.version === Q.BUILD.version };   // 版本跟頁面一樣＝第一次安裝
    renderDl();
  });
  const updOff = !!(PREVIEW || GALLERY);
  const updOn = () => !updOff && (G.screen === 'title' || G.screen === 'pick' || G.screen === 'saves');
  function renderUpd() {
    let r = updOn() ? updInfo : null;
    if (r && r.kind === 'new' && updateReady) r = { kind: 'ready', text: '✓ 新版本已下載好，點這裡更新', click: 'apply' };
    renderDl();
    // 進度列已經顯示「下載中」時，右上角不再重複一個下載中標籤（老大 2026-12-31 實測：同一件事出現兩次）；進度列頂到最上面
    const dup = !!r && r.kind === 'busy' && !dlEl.hidden;
    dlEl.classList.toggle('solo', !r || dup);
    updEl.hidden = !r || dup;
    if (!r || dup) return;
    if (updEl.textContent !== r.text) updEl.textContent = r.text;
    updEl.dataset.kind = r.kind;
    updEl.classList.toggle('clickable', !!r.click);
    updEl.onclick = r.click ? () => { if (r.click === 'apply' && swReg && swReg.waiting) applyUpdate(true); else location.reload(); } : null;
    updEl.title = r.click ? '點一下重新整理' : '';
  }
  function pollUpd() {
    if (!updOn() || updBusy) return renderUpd();
    updBusy = true;
    Q.checkUpdate().then((r) => { if (r) updInfo = r; }).catch(() => {}).then(() => { updBusy = false; renderUpd(); });
  }
  var updInit = true;   // 用 var：show() 在這之前呼叫時是 undefined，不會碰到還沒建立的標籤
  setInterval(pollUpd, 3000);
  pollUpd();
  /* ---------- 手機主持人（電腦執行連線程式時） ---------- */
  let phoneIdx = 0;
  function openPhone() {
    overlay = { kind: 'phone' };
    fetch('api/info', { cache: 'no-store' }).then((r) => r.json()).then((info) => { Q.relay = info; renderPhone(); }).catch(() => renderPhone());
    renderPhone();
  }
  function renderPhone() {
    if (!overlay || overlay.kind !== 'phone') return;
    const el = $('#overlay'); el.hidden = false;
    const urls = (Q.relay && Q.relay.phone) || [];
    phoneIdx = Math.min(phoneIdx, Math.max(0, urls.length - 1));
    const url = urls[phoneIdx];
    let qr = '';
    if (url && window.qrcode) { const g = window.qrcode(0, 'M'); g.addData(url); g.make(); qr = g.createSvgTag({ cellSize: 10, margin: 2, scalable: true }); }
    el.innerHTML = `
      <div class="ov-box phone-box">
        <header class="ov-head"><h2>手機主持人</h2><button type="button" class="btn small ghost" data-act="closeov">完成</button></header>
        ${url ? `
        <div class="phone-grid">
          <div class="phone-qr">${qr}</div>
          <div class="phone-info">
            <ol>
              <li>手機連到<b>和這台電腦同一個 Wi-Fi</b>（或這台電腦開的熱點）</li>
              <li>用手機相機掃描左邊的 QR code</li>
              <li>手機會打開主持人畫面，可以看答案、翻頁、加分、操作倒數</li>
            </ol>
            <p class="phone-url">${esc(url)}</p>
            ${urls.length > 1 ? `<p class="muted">掃不到時，換一個網路位址試試：${urls.map((u, i) => `<button type="button" class="btn small ${i === phoneIdx ? 'primary' : 'ghost'}" data-ip="${i}">${esc(u.split('/')[2])}</button>`).join(' ')}</p>` : ''}
            <p class="phone-count ${phones ? 'on' : ''}">${phones ? `✓ 已連線 ${phones} 支手機` : '尚未有手機連線'}</p>
          </div>
        </div>` : `<p>找不到區域網路。請先讓這台電腦連上 Wi-Fi，或開啟行動熱點，再按 P 重新整理。</p>`}
      </div>`;
  }

  let relayOnline = false;
  const link = Q.channel((m) => {
    if (!m) return;
    if (m.from === 'guard') return guardMsg(m);
    if (m.from === 'server' && m.type === 'peers') {
      const before = phones; phones = m.phones;
      if (role === 'probe' || role === 'standby') return;
      if (phones > before) { flash('手機主持人已連線'); Q.sound.play('plus'); }
      else if (phones < before) flash('手機主持人已中斷連線');
      renderHints(); renderPhone(); renderCtl();
      if (G.screen === 'title' || G.screen === 'menu') show(G.screen); else refreshSaves();
      return;
    }
    if (role === 'probe' || role === 'standby') return;   // 確認中、停用中：手機的訊息一律不理
    if (m.from === 'team') {
      if (role === 'main' || m.type === 'sync') return buzzMsg(m);   // 待命中：對時照常回
      if (m.type === 'hello' || m.type === 'ping') firstAction(() => buzzMsg(m));   // 組手機報到＝第一個動作
      return;
    }
    if (m.from !== 'presenter') return;
    if (m.cmd === 'hello' || m.cmd === 'ping') { presenterSeen = Date.now(); renderCtl(); if (m.cmd === 'hello') broadcast(); return; }
    if (role === 'waiting') return firstAction(() => handle(m.cmd, m.arg), true);   // 主持人手機按任何指令＝第一個動作
    handle(m.cmd, m.arg);
  }, (st) => {
    relayOnline = st === 'online';
    if (st !== 'online') return;
    if (role === 'main' && !PREVIEW && !GALLERY) setTimeout(announce, 0);   // 轉傳重新連上：跟別的投影頁對一下誰是主控
    if (G.screen === 'title' || G.screen === 'menu') show(G.screen);
  });
  // 只有主控、待命（已確認沒有別頁回應）的投影頁可以對外送訊息；存檔只有主控能寫
  const bus = { post: (m) => { if (role === 'main' || role === 'waiting') link.post(m); } };
  /* ---------- 多開投影頁（2026-12-25 實測 S-3）----------
     同時只能有一個投影頁主控（手機、存檔都認它）。只有主控寫存檔。
     - 怎麼知道別頁在比賽：(1) 比賽中的主控頁持有瀏覽器鎖 chill-busy，卡住多久都查得到，關掉或重新整理就自動放開（同一瀏覽器）；
       (2) 問一聲，比賽中的主控頁回應（不同瀏覽器靠連線程式轉傳）。
     - 新開（含重新整理）：先等 3 秒。有 → 停在提醒畫面，不收任何手機指令，按兩次「改用這一頁接手」。
     - 沒有 → 待命：開始頁照舊，把畫面送給手機、回對時，但不寫存檔。第一個動作（這一頁按按鈕或按鍵、主持人手機任何指令、組手機報到）
       才當主控：當下再查一次，有別頁在比賽就改提醒、不執行。
     訊息 from:'guard'：who 有人嗎｜here 我是主控｜take 我要接手｜handover 交出比賽狀態。同一瀏覽器走 BroadcastChannel，不同瀏覽器靠連線程式轉傳。 */
  const GID = Math.random().toString(36).slice(2, 8), BORN = Date.now();
  let taking = 0;   // 正在接手：等原本那頁交出狀態的計時器
  let pending = null;   // 待命中有了第一個動作：正在問有沒有別頁 { user: 人按的那一下（只留第一下）, rest: 組手機報到 }
  const busy = () => !['title', 'saves'].includes(G.screen) || !!G.started;
  const PROBE_WAIT = 3000, ASK_WAIT = 400;
  const guardPost = (type, more) => link.post(Object.assign({ from: 'guard', type, id: GID, born: BORN }, more));
  function announce() { if (role === 'main') guardPost('here', { busy: busy() }); }
  // 比賽中的主控頁持有這把鎖（shared：新舊主控交接時不用排隊）。主執行緒忙不過來時鎖還在，別頁照樣查得到
  const LOCK = 'chill-busy';
  let held = null, wasBusy = false;
  function syncLock() {
    if (PREVIEW || GALLERY) return;
    const want = role === 'main' && busy();
    // 主控從「選存檔／開始頁」進到比賽：告訴其他待命中的頁面（第一個動作通常只是選存檔，那時還沒有比賽）
    const started = want && !wasBusy; wasBusy = want;
    if (started) setTimeout(announce, 0);
    if (!navigator.locks) return;
    if (want && !held) {
      const t = held = {};
      navigator.locks.request(LOCK, { mode: 'shared' }, () => new Promise((res) => { t.release = res; if (t.done) res(); })).catch(() => {});
    } else if (!want && held) { held.done = true; if (held.release) held.release(); held = null; }
  }
  const othersBusy = () => (navigator.locks ? navigator.locks.query().then((q) => q.held.some((l) => l.name === LOCK), () => false) : Promise.resolve(false));
  function guardMsg(m) {
    if (PREVIEW || GALLERY || m.id === GID) return;
    // 有人在問：比賽中的主控回應，順便把手機畫面和存檔補回來（問的那頁可能先送過開始頁給手機）
    if (m.type === 'who') { if (role === 'main' && busy()) { announce(); persist(); broadcast(); buzzSend(); } return; }
    if (m.type === 'here') {
      if (role === 'probe' || role === 'waiting') { if (m.busy) toStandby('busy'); return; }
      if (role !== 'main') return;
      // 兩頁都以為自己是主控：有比賽的贏；都有比賽＝先開的贏；都沒有＝後開的贏
      const older = m.born < BORN || (m.born === BORN && m.id < GID);
      if (m.busy !== busy() ? m.busy : busy() ? older : !older) return toStandby('moved');
      // 對方可能因為這一頁一時沒回應而先當了主控（送過畫面、寫過存檔）：叫它讓開，並把畫面和存檔補回來
      announce(); persist(); broadcast(); buzzSend();
      return;
    }
    if (m.type === 'take') { if (role === 'main') { guardPost('handover', { to: m.id, state: G }); toStandby('moved'); } return; }
    if (m.type === 'handover' && m.to === GID && taking) finishTake(m.state);
  }
  function becomeMain() {
    setRole('main'); guardPanel(null); syncLock();
    // 這時還停在開始頁：存檔裡有比賽就先不蓋掉（等動作本身改變比賽時才寫）
    if (!liveGame(Q.load('game', null))) persist();
    broadcast(); buzzSend(); announce(); Saves.sync();
  }
  // 待命中的第一個動作：先查有沒有別頁在比賽，沒有才當主控、執行
  function firstAction(run, byUser) {
    const add = () => { if (!byUser) pending.rest.push(run); else if (!pending.user) pending.user = run; };
    if (pending) return add();
    pending = { user: null, rest: [] }; add(); guardPost('who');
    setTimeout(() => othersBusy().then((other) => {
      const todo = pending; pending = null;
      if (role !== 'waiting') return;
      if (other) return toStandby('busy');
      becomeMain();
      todo.rest.forEach((f) => f()); if (todo.user) todo.user();
      setTimeout(announce, 0);   // 做完動作若已開始比賽：讓其他待命中的頁面改成提醒
    }), ASK_WAIT);
  }
  // 停用這一頁：停掉倒數、聲音、搶答，蓋上提醒
  function toStandby(kind) {
    if (role === 'standby') return;
    setRole('standby'); syncLock();
    if (carryT) { clearTimeout(carryT); carryT = 0; }
    T.running = false; cancelAnimationFrame(T.raf);
    chorusStop($('#qbody')); Q.stopMedia(); bgmStop();
    B = null; buzzDraw();
    guardPanel(kind);
  }
  function takeOver() {
    if (taking) return;
    guardPost('take');
    taking = setTimeout(() => finishTake(null), 800);   // 原本那頁已經關掉：用這台電腦最後存的比賽
  }
  function finishTake(state) {
    clearTimeout(taking); taking = 0;
    const s = state || Q.load('game', null);
    settings = Q.getSettings();
    setRole('main'); guardPanel(null); syncLock();
    if (liveGame(s)) { if (s.saveId && Saves.get(s.saveId)) SID = s.saveId; resumeGame(s); } else show(G.screen);
    announce(); Saves.sync();
  }
  const guardEl = document.createElement('div'); guardEl.id = 'guard'; guardEl.className = 'guard'; guardEl.hidden = true; stage.appendChild(guardEl);
  function guardPanel(kind, asking) {
    guardEl.hidden = !kind; if (!kind) return;
    guardEl.dataset.kind = kind; guardEl.dataset.asking = asking ? '1' : '';
    const TITLE = { busy: '已有投影頁在進行比賽', moved: '已改用另一個投影頁' };
    guardEl.innerHTML = `<div class="guard-box" role="alertdialog">
      <h2>${asking ? '確定改用這一頁？' : TITLE[kind]}</h2>
      <p>${asking ? '其他開著的投影頁會停用，手機改連到這一頁。<br>倒數或搶答到一半的題目要重新開始。' : '請關掉這一頁。'}</p>
      <div class="guard-actions">${asking
        ? '<button type="button" class="btn big primary" data-gd="yes">確定接手</button><button type="button" class="btn big ghost" data-gd="no">取消</button>'
        : '<button type="button" class="btn big ghost" data-gd="ask">改用這一頁接手</button>'}</div></div>`;
  }
  // 主控以外：probe、停用中一律不作用（停用中只剩提醒上的按鈕）；待命中的第一個按鈕／按鍵先攔下來走 firstAction
  const MOD_KEYS = ['Shift', 'Control', 'Alt', 'Meta', 'Tab', 'CapsLock'];
  ['keydown', 'click', 'input', 'change'].forEach((type) => window.addEventListener(type, (e) => {
    if (role === 'main') return;
    const browserKey = type === 'keydown' && (e.ctrlKey || e.metaKey || e.altKey || MOD_KEYS.includes(e.key) || /^F\d/.test(e.key));   // 瀏覽器快捷鍵照常
    if (role === 'waiting') {
      if (type === 'keydown' && !browserKey) {
        e.preventDefault(); e.stopPropagation();
        const t = e.target, k = { key: e.key, code: e.code, shiftKey: e.shiftKey, bubbles: true, cancelable: true };
        firstAction(() => (t.isConnected ? t : document.body).dispatchEvent(new KeyboardEvent('keydown', k)), true);
      } else if (type === 'click') {
        const t = e.target.closest('button, a, section.sv'); if (!t) return;   // 點空白處不算
        e.preventDefault(); e.stopPropagation();
        const attr = ['data-act', 'data-titlecat', 'data-sv'].find((x) => t.hasAttribute(x)), sel = attr && `[${attr}="${t.getAttribute(attr)}"]`;
        firstAction(() => ((t.isConnected || !sel ? t : document.querySelector(sel)) || t).click(), true);   // 等待中開始頁可能重畫過
      }
      return;
    }
    if (browserKey) return;
    e.stopPropagation();
    const b = role === 'standby' && type === 'click' && e.target.closest('[data-gd]'); if (!b) return;
    Q.sound.unlock();
    if (b.dataset.gd === 'yes') { b.disabled = true; takeOver(); } else guardPanel(guardEl.dataset.kind, b.dataset.gd === 'ask');
  }, true));

  /* ---------- F-12 手機搶答（排名規則在 js/buzz.js；各組手機是 team.html；規則全文：docs/交接/浮誇舞台師.md「F-12 手機搶答」） ----------
     時間一律用這個視窗的 performance.now()（毫秒）。各組手機自己量按下的時間，用對時結果換算成這個時鐘，所以網路延遲不影響名次。
     搶答題：倒數 3、2、1（B.endAt 結束）→ 各組按（每組只記第一次）→ 所有連線的組都按完或倒數結束後 1 秒 → 名次畫面停 2 秒 → 縮到右側，第 1 名回答 5 秒
             → 主持人按「答對」（加分、公布答案）或「答錯」（換下一名；全錯＝沒人得分、公布答案）。
     選擇題、是非題、排順序（老大 2026-12-26：不要響哨前的倒數）：按「開始作答」蓋章「開始作答！」（響哨），各組手機立刻可以按；章淡掉（STAMP_MS）後倒數圈開始算，
     選擇 8 秒、是非 5 秒（可改選，以最後選的為準）、排順序 10 秒（⚙ 排順序作答秒數），自動公布並加分。
     搶答扣分（老大 2026-12-26）：開放時間點起 0.5 秒內按又答錯扣 1 分。文字搶答的開放時間點＝蓋章那一刻（倒數結束），素材搶答＝章淡掉、素材開始的那一刻。
     選擇題、排順序只要有連線的組全部送出就提早收齊公布（選擇題最後一次選完再等 BZ_PICKWAIT，排順序按「送出」才算）。
     是非題：同選擇題（手機兩格「對／錯」）。選擇題、是非題公布後，投影在每個選項旁列出選它的組。
     開放搶答（B.kind＝open：問答題版型 G 聽音／E 看圖／H 影片，第二版 2026-12-22）：素材一開始播放／圖片一出現就開放、不倒數；有組按下先暫停素材、回答 5 秒；
             答錯這組這題不能再搶（開放後 0.5 秒內按又答錯扣 1 分），照按下先後換下一組，沒有下一組就接著播繼續搶；全部鎖住由主持人選「開放新一輪」或「直接公布」。
     B.phase：cd 倒數中｜wait 倒數結束等按（搶答題）｜rank 名次畫面｜ans 回答中｜pick 選擇題作答中｜done 這題搶答結束
             開放搶答另有：arm 等素材開始｜open 開放中｜hold 剛有人按（0.2 秒收齊同時按的組）｜stuck 全部鎖住 */
  const nowMs = () => performance.now();
  const connTeams = () => G.teams.map((_, i) => i).filter((i) => conn[i] && nowMs() - conn[i].last < 7000);
  const liveSlots = () => [0, 1, 2, 3, 4, 5].filter((i) => conn[i] && nowMs() - conn[i].last < 7000);   // 有手機連線的組別（分組頁用，不受目前組數限制）
  // 組數依連線手機自動決定（最少 2、最多 6）；沒有手機時維持手動選的組數。縮掉的組名先記著，手機回來時沿用
  const teamMemo = [];
  function autoTeams() {
    const live = liveSlots(); if (!live.length) return;
    const n = Math.max(2, live[live.length - 1] + 1); if (n === G.teams.length) return;
    G.teams.forEach((t, i) => { teamMemo[i] = t; });
    for (let i = G.teams.length; i < n; i++) if (teamMemo[i]) G.teams[i] = teamMemo[i];
    setTeamCount(n);
  }
  // 分組頁重畫（不重播進場動畫；打字中的組名欄位保留焦點）
  function teamsRefresh() {
    if (G.screen !== 'teams') return;
    const a = document.activeElement, id = a && a.classList.contains('team-input') ? a.id : '', pos = id ? a.selectionStart : 0;
    RENDER.teams(); renderScorebar(); persist();
    const inp = id ? document.getElementById(id) : null; if (inp) { inp.focus(); inp.setSelectionRange(pos, pos); }
  }
  // 手機看到的組別：分組頁＝目前有人的組再多一個空位（第一支只看到第 1 組），其他畫面＝實際組別
  function phoneTeams() {
    if (G.screen !== 'teams') return G.teams.map((t) => ({ name: t.name, color: t.color }));
    const live = liveSlots(), n = live.length ? Math.min(6, live[live.length - 1] + 2) : 1;
    return Array.from({ length: n }, (_, i) => ({ name: G.teams[i] ? G.teams[i].name : `第 ${i + 1} 組`, color: TEAM_COLORS[i] }));
  }
  const bkey = () => (G.set && G.screen === 'q' ? G.set.ids[G.qi] + '#' + G.qi : '');
  /* 第 6 關追分與手機（老大 2026-12-26）：「所有人一起回答」的題型（選擇題、是非題、排順序）跟一般關卡一樣用手機作答，只收上場組、答對自動記；
     問答題、填空在追分關不用手機搶答（主持人用組別卡記，一題一組）。
     排順序在追分關只把「全部排對」的組交給 recordWinners（記 1 題，不加部分分數）。 */
  const allAnswer = (q) => ['choice', 'order'].includes(kindOf(q));
  const chaseNoPhone = () => chaseOn() && !(G.screen === 'q' ? allAnswer(curQ()) : G.set.ids.some((id) => allAnswer(sq(id))));   // 這一刻手機不用作答
  /* 這題不用手機搶答（照沒有手機的方式主持）：'chase'＝追分關的問答題；'off'＝⚙「手機搶答」關掉（老大 2026-12-28）；''＝照常。
     所有人一起答的題不受影響。比賽中才關掉時，已經開始搶答的這一題照手機流程做完（取消搶答後就改手動），下一題起生效。 */
  const noPhoneWhy = () => {
    if (G.screen === 'q' && allAnswer(curQ())) return '';
    if (chaseOn()) return 'chase';
    return !Q.getSettings().global.phoneBuzz.on && !buzzHere() ? 'off' : '';
  };
  const NO_PHONE_MSG = { chase: '追分關不用手機搶答', off: '這題舉手搶答，不用手機' };
  const chaseWatching = (t) => chaseOn() && !G.chase.up.includes(t);
  const buzzOn = () => !PREVIEW && !GALLERY && !noPhoneWhy() && connTeams().length > 0;
  const buzzHere = () => !!B && B.key === bkey();
  const BZ_CD = 3000, BZ_PICK = 8000, BZ_PICK_TF = 5000, BZ_PICKWAIT = 500, BZ_ANS = 5000, BZ_WAIT = 1000, BZ_HOLD = 2000, BZ_GRACE = 350, BZ_UNTIMED = 3600000;
  const BZ_ARM = 1500, BZ_SAMEWAIT = 200, BZ_FAST = 0.5, BZ_GUARD = 800;   // 開放搶答：素材最多等多久、同時按收齊、幾秒內按答錯要扣分、剛開放時擋翻頁器連按
  let dismissed = '';   // 主持人按了「取消搶答」的題目：不再自動開放
  // 整句猜台詞（fill.js）的搶答規則比照看圖題 E（開放搶答），但倒數 3、2、1 蓋章後才開放（老大 2026-12-30）
  const raceTpl = (q) => (Q.isStaged(q) ? 'E' : Q.types.open.template(q));
  const isRace = (q) => !!q && (Q.isStaged(q) || (q.type === 'open' && ['G', 'E', 'H'].includes(Q.types.open.template(q))));
  const kindOf = (q) => (!q ? 'rush' : q.type === 'order' ? 'order' : q.type === 'choice' || q.type === 'truefalse' ? 'choice' : isRace(q) ? 'open' : 'rush');
  // 手機搶答從第幾步開始：有圖片的填空（猜台詞除外，它第 0 步就有字框）要先顯示空格字卡（第 1 步）
  const buzzReady = (q, p) => (q && q.type === 'fill' && q.image && !picQuote(q) ? Math.max(1, p.ready) : p.ready);
  const teamName = (i) => (G.teams[i] ? G.teams[i].name : '');
  const teamColor = (i) => (G.teams[i] ? G.teams[i].color : '#999');
  // 主持人按「下一步」：回傳 true＝這一下被搶答吃掉了
  function buzzNext(q, p) {
    if (buzzHere() && B.phase === 'pick' && B.untimed) {   // 不限時作答：下一步＝收卷公布（剛開始 1 秒內擋連按）
      if (nowMs() - B.start < 1000) return true;
      if (B.kind === 'order') buzzFinalOrder(); else buzzFinalChoice();
      return true;
    }
    if (buzzHere() && B.phase !== 'done' && B.kind === 'open') {
      if (G.step + 1 < p.reveal) return false;   // 放大縮小、馬賽克：照樣可以翻到原圖（不能公布）
      if (B.phase === 'arm' || B.phase === 'open') { if (nowMs() - B.start >= BZ_GUARD) buzzGiveUp(); return true; }   // 沒人搶：公布
      flash(B.phase === 'stuck' ? '請在手機選「開放新一輪搶答」或「直接公布」' : '請在手機按「答對」或「答錯」'); Q.sound.play('error'); return true;
    }
    if (buzzHere() && B.phase !== 'done') {
      if (B.phase === 'wait' && !Object.keys(B.presses).length) {
        buzzEnd(); return false;   // 沒人搶：照一般流程公布
      }
      if (B.phase === 'ans' && G.step + 1 < p.reveal) return false;                              // 回答中仍可翻提示步驟（不能公布）
      flash(B.phase === 'ans' ? '請在手機按「答對」或「答錯」' : '搶答進行中'); Q.sound.play('error'); return true;
    }
    if (!buzzOn() || buzzHere() || isRace(q) || G.step !== buzzReady(q, p) || G.step >= p.reveal) return false;
    buzzStart(); return true;
  }
  const pickMs = (q) => (q && q.type === 'truefalse' ? BZ_PICK_TF : BZ_PICK);   // 手機按選項作答的時間（選擇、是非）
  function buzzStart() {
    const q = curQ(); if (!q) return;
    if (!buzzOn()) { flash((connTeams().length && NO_PHONE_MSG[noPhoneWhy()]) || '沒有手機連線，照原本方式操作'); return; }
    const p = planFor(q);
    if (G.step >= p.reveal) { flash('答案已經公布'); return; }
    if (GO.state === 'busy' && goState()) return;
    if (Q.isStaged(q) && G.step === p.ready && goState() !== 'done') return flowNext(q, p);   // 整句猜台詞：先倒數蓋章
    if (G.step < buzzReady(q, p)) {
      if (isRace(q)) return flowNext(q, p);   // 素材搶答：蓋章後才播素材
      const pv = G.step; G.step++; applyStep(pv); return autoStamp(pv);
    }
    if (buzzHere() && B.phase !== 'done') return;
    if (Date.now() - shownAt < 1000) return;   // 剛換到這一題：1 秒內不接受開始（全面實測 S-9，避免連按衝進作答）
    if (isRace(q)) { dismissed = ''; goStamp('開始搶答！', 'buzz'); return raceStart(true); }   // 取消後重新開放：一樣蓋章
    const ty = Q.types[q.type]; if (ty.beforeBuzz) ty.beforeBuzz($('#qbody'), q);   // 歌詞填空：歌還沒唱到停點就先停歌、顯示空格
    cardShow();
    if (goState() === 'wait') goReset();   // 手機按鈕在 1 秒等待中直接開始
    const t = nowMs();
    const kind = kindOf(q), untimed = kind !== 'rush' && !eff().countdown.answerOn, total = untimed ? BZ_UNTIMED : kind === 'order' ? orderSec() * 1000 : pickMs(q);
    const lead = eff().countdown.preOn ? BZ_CD : 0;   // 手機搶答題的 3、2、1（⚙ 可關）
    B = { id: newId(), key: bkey(), kind, untimed, phase: 'cd', start: t, endAt: t + lead, pickEnd: t + lead + total, total,
      presses: {}, picks: {}, orders: {}, rnd: {}, order: [], list: [], cur: 0, ansEnd: 0, rankAt: 0, last: 4, sec: -1, shown: {}, wrong: [], pen: [], noPen: locked(), cdAt: 0, result: null };
    G.teams.forEach((_, i) => { B.rnd[i] = Math.random(); });
    // 按選項作答沒有 3、2、1：蓋章「開始作答！」各組立刻可以按，章淡掉（cdAt）後倒數圈才開始算
    if (kind !== 'rush') {
      const cd = songQ(q) ? 0 : stampMs();   // 聽歌選擇題：章出現的同時就開始算秒
      Object.assign(B, { phase: 'pick', endAt: t, cdAt: t + cd, pickEnd: t + cd + total }); Q.sound.play('whistle'); goStamp('開始作答！', 'all', cd && !B.untimed ? Math.round(total / 1000) : null);
    }
    buzzTick(); buzzSend(); broadcast();
  }
  function buzzEnd() {
    clearStamp();
    B = null; buzzDraw(); buzzSend(); broadcast();
  }
  function buzzCancel() {
    if (!B) return;
    const race = B.kind === 'open';
    if (race) { dismissed = B.key; mediaResume(); }
    buzzEnd(); flash(race ? '已取消搶答，可以再按「開放搶答」' : '已取消搶答，可以重新倒數');
  }
  const newId = () => Math.random().toString(36).slice(2, 8);

  /* ---- 開放搶答（聽音 G／看圖 E／影片 H） ---- */
  const mediaEl = () => { const body = $('#qbody'), q = curQ(); if (!body || !q) return null; const t = raceTpl(q); return t === 'G' ? body._audio || null : t === 'H' ? body.querySelector('.h-frame video') : null; };
  function mediaPause() {
    const m = mediaEl(); if (!m || m.paused || m.ended) return;
    m.pause(); B.paused = true;
    const body = $('#qbody'); if (m.tagName === 'AUDIO') body.classList.remove('playing');   // 影片保留 playing，停住的畫面上不蓋「按下一步播放」
    const st = body.querySelector('.g-status'); if (st) st.textContent = '搶答中，先暫停';
  }
  function mediaResume() {
    if (!B || !B.paused) return;
    B.paused = false;
    const m = mediaEl(); if (!m || m.ended) return;
    const pr = m.play(); if (pr && pr.catch) pr.catch(() => {});
    const body = $('#qbody'); body.classList.add('playing');
    const st = body.querySelector('.g-status'); if (st) st.textContent = '播放中…';
  }
  // 素材一開始播放（G／H）或圖片出現（E、直式、品牌標誌）就開放
  function raceAuto() {
    if (!buzzOn() || G.screen !== 'q' || buzzHere() || blackout || overlay) return;
    const q = curQ(); if (!isRace(q) || bkey() === dismissed) return;
    const p = planFor(q); if (G.step < p.ready || G.step >= p.reveal) return;
    if (Q.isStaged(q) && G.step === p.ready && goState() !== 'done') return;   // 整句猜台詞：倒數蓋章後才開放
    raceStart();
  }
  function raceStart(quiet) {   // quiet：剛蓋章響過哨，開放時不再叮一聲
    const t = nowMs();
    B = { id: newId(), key: bkey(), kind: 'open', phase: 'arm', start: t, openAt: 0, endAt: 0, pickEnd: 0, presses: {}, picks: {}, rnd: {}, order: [], list: [], cur: 0, ansEnd: 0, sec: -1, wrong: [], pen: [], noPen: locked(), paused: false, result: null, quiet: !!quiet };
    G.teams.forEach((_, i) => { B.rnd[i] = Math.random(); });
    raceArm(B.id); buzzSend(); broadcast();
  }
  function raceArm(id) {
    if (!B || B.id !== id || B.phase !== 'arm') return;
    const q = curQ(), body = $('#qbody'); if (!q || !body || !buzzHere()) return;
    let ready = false;
    if (raceTpl(q) === 'E') { const f = body.querySelector('.fig'), im = f && f.querySelector('.fig-img'); ready = !!(f && f._g && im && im.complete); }
    else { const m = mediaEl(); ready = !!m && !m.paused && m.currentTime > (+Q.blk(q.question).start || 0) + 0.001; }
    if (!ready && nowMs() - B.start < BZ_ARM) return setTimeout(() => raceArm(id), 25);
    B.phase = 'open'; B.openAt = nowMs(); if (!B.quiet) Q.sound.play('timeUp'); buzzDraw(); buzzSend(); broadcast();
  }
  function racePress(t, at) {
    if (!['open', 'hold', 'ans'].includes(B.phase) || B.presses[t] || B.wrong.includes(t) || at < B.openAt - 30) return;
    B.presses[t] = { at, d: Math.max(0, (at - B.openAt) / 1000), rcv: nowMs() };
    if (B.phase === 'ans') B.order.push(t);
    else if (B.phase === 'open') { B.phase = 'hold'; B.holdAt = nowMs(); mediaPause(); Q.sound.play('reveal'); }
    buzzDraw(); buzzSend(); broadcast();
  }
  // 收齊幾乎同時按的組（差不到 0.03 秒：分數低的先），第 1 組開始回答
  function raceAnswer() {
    const fresh2 = Object.keys(B.presses).map(Number).filter((t) => !B.order.includes(t));
    const r = Q.buzz.rank(fresh2.map((t) => ({ team: t, d: B.presses[t].d, score: G.teams[t] ? G.teams[t].score : 0, r: B.rnd[t] || 0 })));
    B.cur = B.order.length; B.order = B.order.concat(r.order.map((x) => x.team));
    B.phase = 'ans'; B.ansEnd = nowMs() + BZ_ANS; Q.sound.play('whoosh'); buzzSend(); broadcast();
  }
  const allLocked = () => { const c = connTeams(); return c.length > 0 && c.every((i) => B.wrong.includes(i)); };
  // 固定扣 1 分（不跟題目分值走）
  function penalize(team) {
    if (!G.teams[team] || locked()) return;
    G.teams[team].score -= 1; G.history.push({ team, delta: -1 });
    Q.sound.play('minus'); endRefresh(); renderScorebar(team, -1); persist();
  }
  // 開放時間點起 0.5 秒內按的（文字搶答在倒數結束前按的「太早按」不算）
  const fastPress = (team) => !!B && !B.noPen && !!B.presses[team] && B.presses[team].d >= 0 && B.presses[team].d < BZ_FAST;
  function penFast(team) {
    if (!fastPress(team)) return;
    B.pen.push(team); penalize(team); flash(`${teamName(team)} 開放 0.5 秒內按又答錯，扣 1 分`);
  }
  function raceWrong(team) {
    penFast(team);
    B.wrong.push(team); B.cur++;
    if (B.cur < B.order.length) B.ansEnd = nowMs() + BZ_ANS;
    else if (allLocked()) B.phase = 'stuck';
    else { B.phase = 'open'; mediaResume(); }
    buzzDraw(); buzzSend(); broadcast();
  }
  function buzzAgain() {   // 全部鎖住後「開放新一輪搶答」：全部解鎖，0.5 秒扣分不再算
    if (!buzzHere() || B.phase !== 'stuck') return;
    Object.assign(B, { id: newId(), phase: 'open', presses: {}, order: [], cur: 0, wrong: [], pen: [], noPen: true, start: nowMs() });
    mediaResume(); Q.sound.play('timeUp'); buzzDraw(); buzzSend(); broadcast();
  }
  function buzzGiveUp() { if (buzzHere() && B.kind === 'open' && B.phase !== 'done') buzzFinish({ win: -1 }); }
  const allPressed = () => { const c = connTeams(); return c.length > 0 && c.every((i) => B.presses[i]); };
  function buzzRebuild() {
    const items = Object.keys(B.presses).map(Number).map((t) => ({ team: t, d: B.presses[t].d, score: G.teams[t] ? G.teams[t].score : 0, r: B.rnd[t] || 0 }));
    const r = Q.buzz.rank(items);
    if (B.phase === 'ans') { const fixed = B.order.slice(0, B.cur + 1); B.order = fixed.concat(r.order.map((x) => x.team).filter((t) => !fixed.includes(t))); }
    else B.order = r.order.map((x) => x.team);
    B.list = r.list;
  }
  function buzzPress(m) {
    if (buzzHere() && B.kind === 'open') { if (G.teams[+m.team]) racePress(+m.team, Math.min(+m.at || nowMs(), nowMs())); return; }
    if (!buzzHere() || B.kind !== 'rush' || !['cd', 'wait', 'rank', 'ans'].includes(B.phase)) return;
    const t = +m.team; if (!G.teams[t] || B.presses[t]) return;
    const at = Math.min(+m.at || nowMs(), nowMs());
    B.presses[t] = { at, d: (at - B.endAt) / 1000, rcv: nowMs() };
    if (B.phase === 'rank' || B.phase === 'ans') { buzzRebuild(); B.late = true; }
    buzzTick(); buzzSend();
  }
  function buzzPick(m) {
    if (buzzHere() && B.kind === 'choice' && B.phase === 'done') return latePick(m);
    if (!buzzHere() || B.kind !== 'choice' || B.phase !== 'pick') return;
    const t = +m.team, k = +m.k; if (!G.teams[t] || !(k >= 0 && k < 4)) return;
    if (chaseWatching(t)) return;   // 追分關旁觀組：選了不收
    const at = Math.min(+m.at || nowMs(), nowMs());
    if (at < B.endAt - 30 || at > B.pickEnd) return;                  // 開始前、5 秒結束後的不算
    const old = B.picks[t]; if (old && old.at > at) return;
    B.picks[t] = { k, at }; B.pickedAt = nowMs();
    buzzDraw(); broadcast();
  }
  function buzzReveal() { const q = curQ(); if (!q) return; const p = planFor(q); if (G.step < p.reveal) { const pv = G.step; G.step = p.reveal; applyStep(pv); } }
  function buzzFinish(info) {
    clearStamp();
    B.phase = 'done'; B.result = info;
    buzzReveal();
    if (B && B.kind === 'open') {   // 公布：有答案素材（答案頁聲音／影片、副歌）就播它的；沒有就接著播原素材
      const q = curQ(), a = Q.blk(q.answer);
      const t = raceTpl(q), own = (t === 'G' && (a.audio || chorusOf(q))) || (t === 'H' && a.video) || Q.revealVid(q);
      if (own) B.paused = false; else mediaResume();
    }
    buzzDraw(); buzzSend(); broadcast();
  }
  function buzzJudge(ok) {
    if (!buzzHere() || B.phase !== 'ans') return;
    const team = B.order[B.cur];
    if (ok) { score(team, 1); return buzzFinish({ win: team }); }
    Q.sound.play('error');
    if (B.kind === 'open') return raceWrong(team);
    penFast(team);
    B.wrong.push(team); B.cur++;
    if (B.cur >= B.order.length) {
      // 台詞填空、指定空格（老大 2026-12-31「跟整句一樣繼續搶」）：排隊的答完就轉成開放搶答，沒答錯過的組可以再搶；全部鎖住由主持人決定
      if (Q.isThree(curQ())) {
        Object.assign(B, { id: newId(), kind: 'open', phase: allLocked() ? 'stuck' : 'open', openAt: B.endAt, start: nowMs(), noPen: true, paused: false });
        buzzDraw(); buzzSend(); return broadcast();
      }
      flash('全部答錯，這題沒有人得分'); return buzzFinish({ win: -1 });
    }
    B.ansEnd = nowMs() + BZ_ANS; buzzDraw(); buzzSend(); broadcast();
  }
  // 所有人一起答的題收齊後記分；追分關只記上場組的答對（已手動記過的不重複）。
  // 已計分的題重出：手機自動記一律不算（S-4）；取消過紀錄的題要更正，由主持人手動點組別卡
  function recordWinners(winners) {
    const c = chaseOn() ? G.chase : null;
    const list = c ? winners.filter((t) => c.up.includes(t) && !c.res[G.qi].includes(t)) : winners;
    if (c && locked()) { if (list.length) tellHost(LOCK_MSG); return; }
    list.forEach((t) => score(t, 1));
    if (c && list.length) flash(`${list.map(teamName).join('、')} 答對（第 ${G.qi + 1} 題）`);
  }
  /* S-3（Fable 審查 12-27，老大 12-28「全部都採用」D-3）：提早公布後才送到、但在公布前就按下的改選，算最後亮在手機上的那個。
     公布後 LATE_PICK 毫秒內收到、按下時間早於公布的改選：照新選項重算這組（原本對→扣回、原本錯→補分），投影與手機跟著更新。 */
  const LATE_PICK = 2000;
  function latePick(m) {
    const t = +m.team, k = +m.k, at = Math.min(+m.at || nowMs(), nowMs()), r = B.result;
    if (!r || !B.doneAt || nowMs() - B.doneAt > LATE_PICK || !G.teams[t] || !(k >= 0 && k < 4) || chaseWatching(t)) return;
    if (at > B.doneAt || at < B.endAt - 30 || at > B.pickEnd) return;   // 公布之後才按的不算
    const old = B.picks[t]; if (old && (old.at > at || old.k === k)) return;
    B.picks[t] = { k, at };
    const was = r.winners.includes(t), now = k === r.right;
    if (was && !now) {   // 扣回剛才這題自動加的分（沒加到，例如已計分題重出，就不扣）
      if (chaseOn()) score(t, -1, true);
      else { const h = G.history.slice().reverse().find((x) => x.team === t && x.q === qKey() && x.delta > 0); if (h) score(t, 1, true, -h.delta); }
      r.winners = r.winners.filter((x) => x !== t);
    }
    else if (!was && now) { recordWinners([t]); r.winners = r.winners.concat(t).sort((a, b) => a - b); }
    r.picks = Object.fromEntries(Object.keys(B.picks).map((x) => [x, B.picks[x].k]));
    buzzDraw(); buzzSend(); broadcast(); persist();
  }
  function buzzFinalChoice() {
    const q = curQ(), right = Q.types[q.type].options(q, ctxFor(q)).findIndex((o) => o.right), winners = [];
    Object.keys(B.picks).map(Number).sort((a, b) => a - b).forEach((t) => { if (B.picks[t].k === right) winners.push(t); });
    B.doneAt = nowMs();
    recordWinners(winners);
    buzzFinish({ right, winners, picks: Object.fromEntries(Object.keys(B.picks).map((t) => [t, B.picks[t].k])) });
  }
  /* ---- 排順序：各組手機每按一下就送目前順序（seq＝畫面上的第幾格），送出或按滿 4 個到時間就算數 ---- */
  function buzzOrder(m) {
    if (!buzzHere() || B.kind !== 'order' || B.phase !== 'pick' || m.bid !== B.id) return;
    const t = +m.team, rev = +m.rev || 0, seq = Array.isArray(m.seq) ? m.seq.map(Number) : null;
    if (chaseWatching(t)) return;   // 追分關旁觀組：按了不收
    if (!G.teams[t] || !seq || seq.length > 4 || new Set(seq).size !== seq.length || !seq.every((k) => [0, 1, 2, 3].includes(k))) return;
    const at = Math.min(+m.at || nowMs(), nowMs());
    if (at < B.endAt - 30 || at > B.pickEnd) return;                  // 倒數結束前、時間到之後按的不算
    const old = B.orders[t]; if (old && (old.sent || old.rev >= rev)) return;   // 送出後不能改；晚到的舊訊息不蓋掉新的
    B.orders[t] = { seq, rev, sent: !!m.send && seq.length === 4 };
    if (B.orders[t].sent && !(old && old.sent)) Q.sound.play('option', Object.values(B.orders).filter((x) => x.sent).length);
    buzzDraw(); buzzSend(); broadcast();
  }
  const orderTeams = () => G.teams.map((_, i) => i).filter((i) => !chaseWatching(i) && (connTeams().includes(i) || (B && B.orders && B.orders[i])));
  function buzzFinalOrder() {
    const q = curQ(), ty = Q.types.order, opts = ty.optsOf(q, ctxFor(q)), counted = locked(), chase = chaseOn(), winners = [];
    const rows = orderTeams().map((t) => {
      const o = B.orders[t], items = o && o.seq.length === 4 ? o.seq.map((k) => opts[k]) : null, s = ty.score(items);
      if (s.n === 4) winners.push(t);
      return { t, items, n: s.n, gain: counted || chase ? 0 : s.gain, counted, chase };
    });
    G.orderRes[qKey()] = rows;
    if (chase) recordWinners(winners);   // 追分關：全對記 1 題
    else rows.forEach((r) => { const g = ty.score(r.items).gain; if (g) score(r.t, 1, false, g); });
    buzzFinish({ winners, rows });
    persist();
  }
  // 投影題目下方的作答區（排順序）：作答中的說明與已作答列、公布後各組結果卡
  function orderFoot() {
    if (G.screen !== 'q' || !G.set) return;
    const q = curQ(), body = $('#qbody'); if (!q || q.type !== 'order' || !body) return;
    const b = B && buzzHere() && B.kind === 'order' ? B : null, revealed = G.step >= planFor(q).reveal, c = connTeams();
    const teams = G.teams.map((t, i) => ({ name: t.name, color: t.color, i, sent: !!(b && b.orders[i] && b.orders[i].sent) })).filter((x) => !chaseWatching(x.i) && (c.includes(x.i) || (b && b.orders[x.i])));
    const rows = revealed ? (G.orderRes[qKey()] || []).filter((r) => G.teams[r.t]).map((r) => Object.assign({ name: G.teams[r.t].name, color: G.teams[r.t].color }, r)) : null;
    Q.types.order.foot(body, q, ctxFor(q), { phones: buzzOn(), revealed, teams: teams.filter((x) => !chaseWatching(x.i)), rows, chase: chaseOn() });
  }
  // 每 100 毫秒：推進階段、更新大數字
  // 該作答的組全部送出了嗎（沒連線的組、追分關旁觀組不等）
  function allSent(t) {
    const c = connTeams().filter((i) => !chaseWatching(i)); if (!c.length) return false;
    if (B.kind === 'order') return c.every((i) => B.orders[i] && B.orders[i].sent);
    return B.kind === 'choice' && c.every((i) => B.picks[i]) && t >= B.pickedAt + BZ_PICKWAIT;   // 留一下讓剛好在改選的送到
  }
  function buzzTick() {
    if (role === 'standby') return;
    if (B && !buzzHere()) buzzEnd();
    if (dismissed && dismissed !== bkey()) dismissed = '';
    raceAuto();
    orderFoot();
    if (!B) return;
    const t = nowMs();
    if (B.kind === 'open' && G.step >= planFor(curQ()).reveal && B.phase !== 'done') return buzzFinish({ win: -1 });   // 用 ⏭ 等方式直接公布了
    if (B.phase === 'hold' && t >= B.holdAt + BZ_SAMEWAIT) raceAnswer();
    else if (B.kind === 'open' && B.phase === 'open' && allLocked()) { B.phase = 'stuck'; mediaPause(); buzzSend(); broadcast(); }
    if (B.phase === 'cd') {
      const left = Math.max(1, Math.ceil((B.endAt - t) / 1000));
      if (t < B.endAt && left !== B.last) { B.last = left; Q.sound.play(left <= 1 ? 'tickFinal' : 'tick'); }
      if (t >= B.endAt) { B.phase = 'wait'; Q.sound.play('whistle'); goStamp('開始搶答！', 'buzz'); buzzSend(); broadcast(); }
    }
    if (B.phase === 'wait' && Object.keys(B.presses).length && (allPressed() || t >= B.endAt + BZ_WAIT)) { B.phase = 'rank'; B.rankAt = t; clearStamp(); buzzRebuild(); Q.sound.play('reveal'); buzzSend(); broadcast(); }
    else if (B.phase === 'rank' && t >= B.rankAt + BZ_HOLD) { B.phase = 'ans'; B.cur = 0; B.ansEnd = t + BZ_ANS; Q.sound.play('whoosh'); buzzSend(); broadcast(); }
    else if (B.phase === 'pick' && (t >= B.pickEnd + BZ_GRACE || allSent(t))) return B.kind === 'order' ? buzzFinalOrder() : buzzFinalChoice();
    if (B.kind === 'order' && B.phase === 'pick') {   // 排順序作答時間長：最後 5 秒每秒滴答
      const left = Math.ceil((B.pickEnd - t) / 1000);
      if (t >= B.cdAt && left >= 1 && left <= 5 && left !== B.tickAt) { B.tickAt = left; if (eff().countdown.tick) Q.sound.play('tickFinal'); }
    }
    const sec = Math.floor(t / 1000);
    if (sec !== B.sec) { B.sec = sec; buzzSend(); broadcast(); }
    buzzDraw();
  }
  setInterval(buzzTick, 100);
  // 各組手機看的狀態（時間都是這個視窗的 performance.now）
  // BOOT：這次載入的代號。投影頁重新整理後時鐘從 0 起算，各組手機看到代號換了就丟掉舊的對時樣本、馬上重新對時
  const BOOT = Math.random().toString(36).slice(2, 8);
  function buzzState() {
    const b = B && buzzHere() ? B : null, r = b && b.result;
    const teams = phoneTeams();
    return { from: 'buzz', type: 'state', boot: BOOT, tone: Q.displayTone(), n: teams.length, teams, now: nowMs(),
      bid: b ? b.id : '', kind: b ? b.kind : '', phase: b ? b.phase : 'idle', endAt: b ? b.endAt : 0, cdAt: b && b.cdAt ? b.cdAt : 0, pickEnd: b ? b.pickEnd : 0, ansEnd: b ? b.ansEnd : 0,
      order: b ? b.order : [], cur: b ? b.cur : 0, list: b ? b.list.map((x) => ({ team: x.team, d: x.d })) : [], wrong: b ? b.wrong : [],
      win: r && r.win != null ? r.win : null, right: r && r.right != null ? r.right : null, winners: r && r.winners ? r.winners : null, picks: r && r.picks ? r.picks : null,
      chase: chaseNoPhone() && ['intro', 'q', 'gap', 'material', 'setend', 'chaseend'].includes(G.screen), locked: locked(),
      watch: chaseLive() && ['intro', 'q', 'gap', 'material', 'setend', 'chaseend'].includes(G.screen) ? G.teams.map((_, i) => i).filter(chaseWatching) : [],   // 公布前不告訴手機誰旁觀
      hand: G.screen === 'q' && noPhoneWhy() === 'off' ? (G.step >= planFor(curQ()).reveal ? 'done' : 'wait') : '',   // ⚙ 手機搶答關掉的搶答題：各組手機顯示舉手說明
      pen: b && b.pen ? b.pen : [], noPen: !!(b && b.noPen), openAt: b && b.openAt ? b.openAt : 0, tf: !!(b && b.kind === 'choice' && curQ() && curQ().type === 'truefalse'), untimed: !!(b && b.untimed), noAnsRing: !eff().countdown.ansRingOn,
      opts: b && b.kind === 'choice' && curQ() ? Q.types[curQ().type].options(curQ(), ctxFor(curQ())).length : 0,
      od: b && b.kind === 'order' && curQ() && curQ().type === 'order' ? orderState(b) : null };
  }
  // 排順序給各組手機的資料；正確順序與各組結果只在公布後（done）才送
  function orderState(b) {
    const q = curQ(), c = ctxFor(q), ty = Q.types.order, opts = ty.optsOf(q, c), r = b.phase === 'done' && b.result;
    return { items: ty.options(q, c).map((o) => o.text), hint: q.hint || '', total: b.total, picks: b.orders,
      answer: r ? [0, 1, 2, 3].map((p) => opts.indexOf(p)) : null,
      rows: r && r.rows ? r.rows.map((x) => ({ t: x.t, seq: x.items ? x.items.map((i) => opts.indexOf(i)) : null, n: x.n, gain: x.gain, counted: x.counted, chase: x.chase })) : null };
  }
  const buzzSend = () => { if (!PREVIEW) bus.post(buzzState()); };
  // 手機主持人看的資訊
  function buzzInfo() {
    const c = connTeams(), b = B && buzzHere() ? B : null, t = nowMs(), q = G.screen === 'q' ? curQ() : null;
    const info = { on: c.length > 0, answering: c.filter((i) => !chaseWatching(i)).length, conn: G.teams.map((_, i) => c.includes(i)), phase: b ? b.phase : 'idle', kind: b ? b.kind : kindOf(q) };
    if (b) {
      info.order = b.order.map((i, k) => ({ team: i, name: teamName(i), color: teamColor(i), d: b.presses[i] ? b.presses[i].d : 0, wrong: b.wrong.includes(i), now: k === b.cur && b.phase === 'ans' }));
      info.cur = b.cur; info.presses = Object.keys(b.presses).length;
      info.untimed = !!b.untimed;
      if (b.phase === 'ans' && eff().countdown.ansRingOn) info.ansLeft = Math.max(0, Math.ceil((b.ansEnd - t) / 1000));
      if (b.kind === 'open') {
        info.locked = b.wrong.map(teamName);
        const cur = b.order[b.cur];
        info.fast = b.phase === 'ans' && fastPress(cur);
      }
      if (b.kind === 'rush') info.fast = b.phase === 'ans' && fastPress(b.order[b.cur]);
      if (b.kind === 'choice') { info.picked = Object.keys(b.picks).map(Number); info.total = b.total / 1000; info.left = Math.max(0, Math.ceil((b.pickEnd - Math.max(t, b.cdAt)) / 1000)); }
      if (b.result) info.result = b.result;
      if (b.kind === 'order' && q && q.type === 'order') {   // 手機主持人：各組目前按的內容（含按到一半）與結果
        const od = orderState(b), K = 'ABCD', list = orderTeams();
        info.ord = { left: Math.max(0, Math.ceil((b.pickEnd - Math.max(t, b.cdAt)) / 1000)), sent: list.filter((i) => b.orders[i] && b.orders[i].sent).length,
          teams: list.map((i) => { const o = b.orders[i], row = od.rows && od.rows.find((x) => x.t === i), seq = row ? row.seq : o && o.seq;
            return { name: teamName(i), color: teamColor(i), seq: seq ? seq.map((k) => K[k]).join(' ') : '', len: seq ? seq.length : 0, sent: !!(o && o.sent), res: row ? { label: Q.types.order.label(row.n), gain: row.gain, counted: row.counted, chase: row.chase } : null }; }) };
      }
    }
    return info;
  }
  function buzzMsg(m) {
    const i = +m.team;
    if (m.type === 'sync') { bus.post({ from: 'buzz', type: 'syncr', boot: BOOT, cid: m.cid, id: m.id, t0: m.t0, t1: nowMs() }); return; }
    if (m.type === 'hello' || m.type === 'ping') {
      if (G.teams[i] || (G.screen === 'teams' && Number.isInteger(i) && i >= 0 && i < 6)) {
        const isNew = !conn[i] || nowMs() - conn[i].last >= 7000 || conn[i].cid !== m.cid;
        conn[i] = { cid: m.cid, last: nowMs() };
        if (isNew) {
          if (G.screen === 'teams') teamsRefresh();   // 組數依連線手機自動調整
          flash(`${teamName(i)} 手機已連線`); Q.sound.play('plus'); broadcast(); buzzSend();
        }
      }
      if (m.type === 'hello') buzzSend();
      return;
    }
    if (G.teams[i] && conn[i]) conn[i].last = nowMs();
    if (m.type === 'buzz') buzzPress(m);
    else if (m.type === 'pick') buzzPick(m);
    else if (m.type === 'order') buzzOrder(m);
  }
  // 連線變化（有組別手機斷線／連上）每秒檢查一次，通知手機主持人與投影的加入畫面
  let connKey = '';
  setInterval(() => {
    const k = liveSlots().join();
    if (k !== connKey) { connKey = k; if (G.screen === 'teams') { teamsRefresh(); buzzSend(); } if (!PREVIEW) broadcast(); renderQR(); }
    else if (G.screen === 'teams' && !$('#join-box .qr')) renderJoin();
  }, 1000);

  /* ---- 投影畫面：搶答圖層 ---- */
  const bzEl = document.createElement('div'); bzEl.id = 'buzz'; bzEl.className = 'bz'; stage.appendChild(bzEl);
  const cdEl = document.createElement('div'); cdEl.className = 'bz'; stage.appendChild(cdEl);   // 沒手機時的 3、2、1
  const flyLayer = document.createElement('div'); flyLayer.className = 'bz fly-layer'; stage.appendChild(flyLayer);   // 蓋章下面的大倒數圈
  const stampLayer = document.createElement('div'); stampLayer.className = 'bz stamp-layer'; stage.appendChild(stampLayer);   // 蓋章：獨立一層，不受虛化影響
  const rowHTML = (x, win, isNew, i) => {
    const early = x.d < 0;
    return `<div class="bz-row${early ? ' early' : ''}${win ? ' win' : ''}${isNew ? ' in' : ''}" style="--c:${teamColor(x.team)};--i:${i}"><span class="bz-name">${esc(teamName(x.team))}${win ? '<span class="bz-tag">搶到了</span>' : ''}${early ? '<span class="bz-tag soft">太早按</span>' : ''}</span><span class="bz-t">${Q.buzz.fmt(x.d)}</span></div>`;
  };
  function buzzDraw() { buzzPaint(); buzzLayout(); }
  /* 題目區（文字、圖片、影片、字卡）的位置大小不為搶答元素改變（老大 2026-12-22）。
     名次固定在左側直排（CSS .bz-side，每題同一位置）；開放搶答橫條、已作答列自己找不蓋到內容的位置；下方的橫條、組名列、說明字停在題目進度條上方（照進度條實際位置算） */
  function buzzLayout() {
    const body = G.screen === 'q' ? $('#qbody') : null, prog = body ? screenEl.querySelector('.q-progress') : null;
    const sr = stage.getBoundingClientRect(), k = sr.width / 1920 || 1;
    const at = (y) => (y - sr.top) / k;
    const floor = prog ? Math.max(0, Math.round(1080 - at(prog.getBoundingClientRect().top) + 14)) + 'px' : '0px';
    if (stage.style.getPropertyValue('--bz-floor') !== floor) stage.style.setProperty('--bz-floor', floor);
    if (!body) return;
    // 計分板叫出／收起讓題目區高度改變 → 看圖題重算圖片框（搶答元素本身不再改題目區大小）
    const size = body.clientWidth + 'x' + body.clientHeight, sbShown = $('#scorebar') && !$('#scorebar').hidden;
    if (body._bzSize !== size) { const was = body._bzSize; body._bzSize = size; if ((was || sbShown) && Q.openRefit) Q.openRefit(body); }
    const race = bzEl.querySelector('.bz-race'), status = bzEl.querySelector('.bz-status');
    if (!race && !status) return;
    const boxes = contentBoxes(body);
    const pt = body.classList.contains('pt') ? screenEl.querySelector('.pt-fig') : null;
    const edge = pt ? (pt.getBoundingClientRect().left - sr.left) / k - 16 : 1908;   // 直式照片：放在照片左邊
    const sb = $('#scorebar');
    const bottom = Math.min(prog ? at(prog.getBoundingClientRect().top) - 10 : 1070, sb && !sb.hidden ? at(sb.getBoundingClientRect().top) - 10 : 1070);
    if (race) placeRace(race, boxes, edge, bottom);
    if (status) placeStatus(status, boxes);
  }
  // 題目區、題目列目前看得到的內容（畫面座標 1920×1080）
  function contentBoxes(body) {
    const sr = stage.getBoundingClientRect(), k = sr.width / 1920 || 1, out = [];
    const add = (r) => { if (r.width > 4 && r.height > 4) out.push({ l: (r.left - sr.left) / k, t: (r.top - sr.top) / k, r: (r.right - sr.left) / k, b: (r.bottom - sr.top) / k }); };
    const seen = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    const head = screenEl.querySelector('.q-head'), rg = document.createRange();
    [body, head].forEach((root) => {
      if (!root) return;
      const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let n = w.nextNode(); n; n = w.nextNode()) {
        if (!n.textContent.trim() || n.parentElement.closest('.timer') || !seen(n.parentElement)) continue;
        rg.selectNodeContents(n); [...rg.getClientRects()].forEach(add);
      }
    });
    const FRAMES = '.e-frame, .h-frame, .f-frame, .pt-fig';   // 框裡的圖放大後超出框的部分看不到，只算框
    body.querySelectorAll(`.opt, .tf-disc, .g-disc, .g-eq, .flip, .j-lyrics, .f-card, .fig, .br-prod img, figure, img, video, ${FRAMES}`).forEach((e) => { if (!(e.parentElement && e.parentElement.closest(FRAMES)) && seen(e)) add(e.getBoundingClientRect()); });
    screenEl.querySelectorAll('.q-head .mat-chip, .q-head .timer, .a-badge, .tip-btn, .tipbox').forEach((e) => { if (seen(e)) add(e.getBoundingClientRect()); });
    return out;
  }
  // 在 x0～x1 這一直欄裡，從 top 往下找第一個高度 h 不碰到內容的位置；找不到回傳 null
  function freeTop(boxes, x0, x1, h, top, bottom) {
    let y = top;
    boxes.filter((b) => b.r > x0 - 6 && b.l < x1 + 6).sort((a, b) => a.t - b.t).forEach((b) => { if (b.t - 8 < y + h && b.b + 8 > y) y = b.b + 8; });
    return y + h <= bottom ? Math.round(y) : null;
  }
  // 直排放右側：依序試各種寬度（寬的優先），第一個放得下的就用；都放不下（內容佔滿整個右側）用最窄的、蓋到最少的位置
  function placeColumn(el, sizes, boxes, edge, bottom) {
    const set = (mode, w, y) => {
      el.classList.toggle('slim', mode === 'slim');
      el.style.width = w + 'px'; el.style.left = Math.round(edge - w) + 'px';
      if (y != null) el.style.top = y + 'px';
    };
    let h = 0;
    for (const [mode, w] of sizes) {
      set(mode, w, null); h = el.offsetHeight;
      const y = freeTop(boxes, edge - w, edge, h, 190, bottom);
      if (y != null) { set(mode, w, y); el.dataset.fit = '1'; return; }
    }
    const [mode, w] = sizes[sizes.length - 1], x0 = edge - w;
    let best = 190, low = Infinity;
    for (let y = 190; y <= Math.max(190, bottom - h); y += 10) {
      const area = boxes.reduce((n, b) => n + Math.max(0, Math.min(b.r, edge) - Math.max(b.l, x0)) * Math.max(0, Math.min(b.b, y + h) - Math.max(b.t, y)), 0);
      if (area < low) { low = area; best = y; }
    }
    set(mode, w, best); el.dataset.fit = '0';
  }
  const hitAny = (el, boxes) => {
    const sr = stage.getBoundingClientRect(), k = sr.width / 1920 || 1, r = el.getBoundingClientRect();
    const a = { l: (r.left - sr.left) / k, t: (r.top - sr.top) / k, r: (r.right - sr.left) / k, b: (r.bottom - sr.top) / k };
    return boxes.some((b) => a.l < b.r + 4 && b.l < a.r + 4 && a.t < b.b + 4 && b.t < a.b + 4);
  };
  // 開放搶答橫條：下方放得下就放下方；會蓋到內容就改成右側直排
  function placeRace(el, boxes, edge, bottom) {
    el.classList.remove('side', 'slim'); el.style.left = el.style.top = el.style.width = '';
    if (!hitAny(el, boxes)) return;
    el.classList.add('side');
    placeColumn(el, [['', 360], ['slim', 284], ['slim', 180]], boxes, edge, bottom);
  }
  // 選擇題「已作答」組名列：下方放得下就放下方；會蓋到選項就改放題目列中間的空位（倒數圈左邊）
  function placeStatus(el, boxes) {
    el.classList.remove('head', 'num'); el.style.left = el.style.top = el.style.width = '';
    if (![...el.children].some((c) => hitAny(c, boxes))) return;
    const head = screenEl.querySelector('.q-head'), timer = $('#timer'); if (!head || !timer) return;
    const sr = stage.getBoundingClientRect(), k = sr.width / 1920 || 1;
    const used = [...head.children].filter((e) => e !== timer && !e.classList.contains('grow') && e.getBoundingClientRect().width);
    const left = Math.max(...used.map((e) => (e.getBoundingClientRect().right - sr.left) / k)) + 20, right = (timer.getBoundingClientRect().left - sr.left) / k - 20;
    const hr = head.getBoundingClientRect();
    el.classList.add('head'); el.style.left = Math.round(left) + 'px'; el.style.width = Math.round(right - left) + 'px';
    el.style.top = Math.round((hr.top + hr.height / 2 - sr.top) / k) + 'px';
    if (right - left < 620 || el.offsetHeight > 130) el.classList.add('num');   // 位置不夠寫組名 → 只寫組號
  }
  // 手機搶答的倒數（選擇題、排順序作答，回答中）用右上角原本的倒數圈
  function buzzTimer(left, total) {
    const el = $('#timer'); if (!el || G.screen !== 'q') return;
    if (left == null) {
      if (!el.classList.contains('bz-time')) return;
      el.classList.remove('bz-time', 'urgent'); el.classList.add('bz-hide');
      return;
    }
    if (T.running) timerStop();
    el.hidden = false; el.classList.remove('bz-hide', 'paused', 'idle'); el.classList.add('bz-time');
    el.classList.toggle('urgent', left > 0 && left <= 5);
    const c = 2 * Math.PI * 52, fg = $('#tr-fg');
    fg.style.strokeDasharray = c; fg.style.strokeDashoffset = c * (1 - left / (total || BZ_ANS / 1000));
    $('#tr-num').textContent = Math.ceil(left);
    flyTimer();
  }
  // 開始前的 3、2、1（老大 2026-12-22；倒數完改蓋章，老大 2026-12-26）：半透明大字，照字型實際字身量出字級（數字字高＝畫面高，「GO」略小）
  const cdCtx = document.createElement('canvas').getContext('2d');
  function cdHTML(n, high = 1080, id = 'bz-cdn') {
    const family = getComputedStyle(stage).getPropertyValue('--f-display');
    cdCtx.font = `900 1000px ${family}`;
    const m = cdCtx.measureText(String(n)), up = m.actualBoundingBoxAscent, down = m.actualBoundingBoxDescent, size = high / (up + down) * 1000;
    return `<svg class="bz-cdn" id="${id}" data-n="${n}" viewBox="0 0 1920 1080" aria-hidden="true"><text x="960" y="${((1080 - high) / 2 + up * size / 1000).toFixed(1)}" text-anchor="middle" font-size="${size.toFixed(1)}">${n}</text></svg>`;
  }
  function buzzPaint() {
    const st = stage.classList, b = B && buzzHere() ? B : null, ph = b ? b.phase : 'idle', t = nowMs();
    st.toggle('bz-blur', ph === 'rank');
    st.toggle('bz-answering', ph === 'ans');
    st.toggle('bz-open', !!b && b.kind === 'open' && ph !== 'done');
    buzzTimer(ph === 'ans' && eff().countdown.ansRingOn ? Math.max(0, (b.ansEnd - t) / 1000) : ph === 'pick' && !b.untimed && t >= b.cdAt ? Math.max(0, (b.pickEnd - t) / 1000) : null, ph === 'pick' ? b.total / 1000 : 0);
    let key = '', html = '';
    if (ph === 'cd') {
      const left = Math.max(1, Math.ceil((b.endAt - t) / 1000));
      key = 'cd'; html = cdHTML(left);
      // 每秒換一個數字、重新從中間一個點放大；負的 delay＝這一秒已經過的時間
      const gone = -Math.max(0, Math.round(1000 - (b.endAt - t - (left - 1) * 1000)));
      if (bzEl._k === key) { const n = $('#bz-cdn'); if (n && n.dataset.n !== String(left)) { bzEl.innerHTML = html; $('#bz-cdn').style.animationDelay = gone + 'ms'; } return; }
    } else if (ph === 'wait') { key = 'wait'; html = '<div class="bz-lab">等各組按下…</div>'; }
    else if (ph === 'rank') {
      const first = B.order[0], n = B.list.length;
      let zero = false, rows = '';
      const zeroRow = `<div class="bz-zero"><span>${eff().countdown.preOn ? '倒數結束' : '開始搶答'}　0.00</span></div>`;
      B.list.forEach((x, i) => { if (!zero && x.d >= 0) { rows += zeroRow; zero = true; } rows += rowHTML(x, x.team === first, !B.shown[x.team], i); });
      if (!zero) rows += zeroRow;
      key = 'rank:' + B.list.map((x) => x.team + ':' + x.d).join();
      html = `<div class="bz-title">搶 答 順 序</div><div class="bz-list n${Math.min(6, n + 1)}">${rows}</div>`;
      if (bzEl._k !== key) B.list.forEach((x) => { B.shown[x.team] = 1; });
    } else if (ph === 'ans') {
      // 左側直排：回答中的組放大寫組名，其他只放色卡＋名次號碼；名次順序從頭到尾不重排
      const sideRows = B.order.map((tm, k) => { const w = B.wrong.includes(tm), now = k === B.cur, d = B.presses[tm] ? B.presses[tm].d : 0;
        return `<div class="${now ? 'now' : ''}${w ? ' wrong' : ''}${d < 0 ? ' early' : ''}" style="--c:${teamColor(tm)}" data-team="${tm}">${now ? `<span class="bz-sn">${esc(teamName(tm))}</span>` : k + 1}</div>`; }).join('');
      key = 'ans:' + B.order.join() + ':' + B.cur + ':' + B.wrong.join();
      // 整排只在第一次出現時飛進來；換人時原地縮小、下一名原地放大
      html = `<div class="bz-side${String(bzEl._k).startsWith('ans:') ? ' still' : ''}">${sideRows}</div>`;
    } else if (b && b.kind === 'open' && ((ph === 'open' && b.wrong.length) || ph === 'hold' || ph === 'stuck')) {   // 剛開放只有蓋章，不再掛「開放搶答」標籤（老大 2026-12-26）
      const out = b.wrong.map((i) => `<i style="--c:${teamColor(i)}">${esc(teamName(i))} ✕</i>`).join('');
      key = ph + ':' + b.wrong.join();
      html = `<div class="bz-race ${ph}"><b>${ph === 'open' ? '開放搶答！' : ph === 'hold' ? '有人搶了！' : '全部鎖住，等主持人決定'}</b>${out}</div>`;
    } else if (ph === 'done' && b.kind === 'choice' && b.result && b.result.picks) {
      html = picksHTML(b.result.picks); key = 'picks:' + html;
    } else if (ph === 'pick' && b.kind !== 'order') {   // 排順序的已作答列在題目下方（orderFoot）
      const c = connTeams();
      const many = G.teams.length > 4;   // 5、6 組：「已作答」改打勾，全部排在一行
      const chips = G.teams.map((tm, i) => ({ tm, i })).filter((x) => !chaseWatching(x.i) && (c.includes(x.i) || b.picks[x.i])).map((x) => `<span class="${b.picks[x.i] ? 'ok' : ''}${many ? ' many' : ''}" style="--c:${x.tm.color}" data-n="${x.i + 1}"><em>${esc(x.tm.name)}</em>${b.picks[x.i] ? (many ? ' ✓' : ' 已作答') : ''}</span>`).join('');
      key = 'pick:' + chips; html = `<div class="bz-status">${chips}</div>`;
    }
    if (bzEl._k === key) return;
    bzEl._k = key; bzEl.innerHTML = html;
    if (key.startsWith('picks:')) fitPicks();
  }

  /* ---- 選擇題、是非題公布：每個選項旁列出選它的組（另外蓋一層，不受選項變淡、縮放影響） ---- */
  function picksHTML(picks) {
    const body = $('#qbody'); if (!body || scoresFull || !matView.hidden || Q.rvOn(body)) return '';
    const sr = stage.getBoundingClientRect(), k = sr.width / 1920 || 1;
    const tf = !!body.querySelector('.tf');
    return [...body.querySelectorAll(tf ? '.tf-disc' : '.opt')].map((o, i) => {
      const teams = Object.keys(picks).map(Number).filter((t) => picks[t] === i).sort((a, b) => a - b);
      if (!teams.length) return '';
      const r = o.getBoundingClientRect(), x = (r.left - sr.left) / k, y = (r.top - sr.top) / k, w = r.width / k, h = r.height / k;
      const img = o.classList.contains('img-opt'), stack = !!o.closest('.stack') && !o.closest('.many');   // 5、6 個兩欄：組名照一般選項放在框上緣
      let pos, fit = '';
      if (tf) pos = `${i === 0 ? `right:${Math.round(1920 - x + 36)}px` : `left:${Math.round(x + w + 36)}px`};top:${Math.round(y + h / 2)}px`;
      else {
        let left = x + 120, right = x + w - 20, top = y - 24;
        if (img) { left = x + 92; right = x + w - 6; top = y - 22; }   // 圖片選項：讓開左上角的 A／B／C
        else if (stack) {   // 直排選項上下很擠：放在選項裡面、字的右邊
          const rg = document.createRange(); rg.selectNodeContents(o.querySelector('.opt-txt'));
          left = Math.max(...[...rg.getClientRects()].map((c) => (c.right - sr.left) / k)) + 14; right = x + w - (o.classList.contains('right') ? 130 : 16); top = y + h / 2 - 24;
        }
        pos = `left:${Math.round(left)}px;top:${Math.round(top)}px;width:${Math.round(Math.max(60, right - left))}px`;
        // 組名放不下時 fitPicks 用：選項框、放寬後可用的左緣
        fit = ` data-fit="${stack ? 'stack' : img ? 'img' : 'edge'}" data-box="${[x, y, w, h].map(Math.round).join()}" data-wide="${Math.round(stack ? left : x + 12)}"`;
      }
      return `<div class="bz-picks${tf ? ' side' : ''}" data-opt="${i}" style="${pos}"${fit}>${teams.map((t) => `<span style="--c:${teamColor(t)}" data-n="${t + 1}" title="${esc(teamName(t))}">${esc(teamName(t))}</span>`).join('')}</div>`;
    }).join('');
  }
  /* 組名要整個看得到（全面實測 S-5：3 組以上同選項時被截成 3 個字）。依序試：原位置一排 → 往左放寬一排 → 兩排 → 兩排縮字；
     都放不下（組名很長又很多組、直排選項右邊空位很窄）才只寫組號。
     兩排往上長，碰到上面的題目、圖片、上一排選項的字就往下壓；圖片選項改疊在圖片下緣（最多三排） */
  function fitPicks() {
    const els = [...bzEl.querySelectorAll('.bz-picks[data-fit]')]; if (!els.length) return;
    const body = $('#qbody'), sr = stage.getBoundingClientRect(), k = sr.width / 1920 || 1;
    const opts = [...body.querySelectorAll('.opt')].map((o) => o.getBoundingClientRect());
    const inOpt = (b) => { const cx = (b.l + b.r) / 2 * k + sr.left, cy = (b.t + b.b) / 2 * k + sr.top; return opts.some((r) => cx > r.left && cx < r.right && cy > r.top && cy < r.bottom); };
    const inner = [...body.querySelectorAll('.opt-key, .opt-txt')].flatMap((e) => {
      const rg = document.createRange(); rg.selectNodeContents(e);
      return (e.classList.contains('opt-key') ? [e.getBoundingClientRect()] : [...rg.getClientRects()]).map((r) => ({ l: (r.left - sr.left) / k, t: (r.top - sr.top) / k, r: (r.right - sr.left) / k, b: (r.bottom - sr.top) / k }));
    });
    const above = contentBoxes(body).filter((b) => !inOpt(b)).concat(inner);
    els.forEach((el) => {
      const [x, y, w, h] = el.dataset.box.split(',').map(Number), stack = el.dataset.fit === 'stack', img = el.dataset.fit === 'img';
      const narrow = [parseFloat(el.style.left), parseFloat(el.style.width)], wideL = +el.dataset.wide;   // 右緣不變、左緣往左放寬（直排選項不放寬：左邊是選項文字）
      const wide = [wideL, narrow[0] + narrow[1] - wideL];
      const spans = [...el.children], rowCount = () => new Set(spans.map((s) => s.offsetTop)).size;
      const tryFit = ([l, wd], rows, small) => {
        el.style.left = l + 'px'; el.style.width = wd + 'px'; el.classList.toggle('sm', small);
        return rowCount() <= rows && spans.every((s) => s.scrollWidth <= s.clientWidth + 1) && (!stack || el.offsetHeight <= h + 8);
      };
      const num = () => { el.classList.remove('sm'); el.classList.add('num'); spans.forEach((s) => { s.textContent = s.dataset.n; }); };
      if (img) {   // 圖片選項很窄：一排放不下就改疊在圖片下緣（往上長，不擋 A／B／C、✓ 和題目）
        if (tryFit(narrow, 1, false)) return;
        const box = [x + 8, w - 16];
        if (!(tryFit(box, 2, false) || tryFit(box, 3, true))) num();
        el.style.justifyContent = 'center';
        const pic = body.querySelectorAll('.opt')[+el.dataset.opt].querySelector('.opt-txt').getBoundingClientRect();
        el.style.top = Math.round((pic.bottom - sr.top) / k - el.offsetHeight - 6) + 'px';
        return;
      }
      if (!(tryFit(narrow, 1, false) || tryFit(wide, 1, false) || tryFit(wide, 2, false) || tryFit(wide, 2, true))) num();
      let H = el.offsetHeight;
      if (stack && H > h && el.classList.contains('num')) { el.classList.add('sm'); H = el.offsetHeight; }
      if (stack) { el.style.top = Math.round(y + h / 2 - H / 2) + 'px'; return; }
      if (rowCount() < 2) return;
      const l = parseFloat(el.style.left), r = l + parseFloat(el.style.width);
      const limit = Math.max(0, ...above.filter((b) => b.b <= y + 8 && b.r > l && b.l < r).map((b) => b.b + 4));
      if (!el.classList.contains('num') && y + 50 - H < limit) { el.classList.add('sm'); H = el.offsetHeight; }   // 上面就是題目：縮字讓兩排矮一點
      el.style.top = Math.round(Math.max(y + 24 - H, limit)) + 'px';
      // 往下壓超過選項上緣 50px：只有沒蓋到這個選項自己的 A／B、答案字、✓ 時才可以
      const own = [...body.querySelectorAll('.opt')][+el.dataset.opt], hit = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom - 8 * k && b.top + 8 * k < a.bottom;
      const mine = [...own.querySelectorAll('.opt-key, .opt-txt, .opt-mark')].flatMap((e) => { const rg = document.createRange(); rg.selectNodeContents(e); return e.classList.contains('opt-txt') ? [...rg.getClientRects()] : [e.getBoundingClientRect()]; });
      if (parseFloat(el.style.top) + H > y + 50 && spans.some((s) => mine.some((b) => hit(s.getBoundingClientRect(), b)))) el.style.top = Math.round(y + 50 - H) + 'px';
    });
  }

  /* ---- 加入用的 QR code（分組畫面右上角；手機主持人「再秀 QR」用大的） ---- */
  const teamUrl = () => { const u = (Q.relay && Q.relay.phone && Q.relay.phone[Math.min(phoneIdx, Q.relay.phone.length - 1)]) || ''; return u.replace('presenter.html', 'team.html'); };
  const joinChips = () => G.teams.map((t, i) => `<span class="${connTeams().includes(i) ? 'ok' : ''}" style="--c:${t.color}">${esc(t.name)}${connTeams().includes(i) ? ' ✓' : ''}</span>`).join('');
  function renderJoin() {
    const box = $('#join-box'); if (!box) return;
    const url = teamUrl(); if (!url) { box.hidden = true; return; }
    box.hidden = false;
    const sig = url + '|' + joinChips();
    if (box._sig === sig) return; box._sig = sig;
    box.innerHTML = `<div class="qr">${Q.buzz.qr(url)}</div><div class="jb-txt"><b>各組手機掃描加入</b><small>連到同一個 Wi-Fi<br>掃 QR code，選自己這組</small></div>`;
  }
  const qrEl = document.createElement('div'); qrEl.id = 'bz-qr'; qrEl.className = 'bz-qr'; qrEl.hidden = true; stage.appendChild(qrEl);
  function renderQR() {
    qrEl.hidden = !qrOn; if (!qrOn) return;
    const url = teamUrl();
    qrEl.innerHTML = `<div class="bq-box"><h2>各組手機掃描加入</h2><div class="qr">${url ? Q.buzz.qr(url) : ''}</div><p>${url ? esc(url) : '找不到區域網路位址'}</p><div class="jb-chips">${joinChips()}</div></div>`;
  }
  function snapshot() {
    const q = G.screen === 'q' || G.screen === 'intro' ? (G.screen === 'q' ? curQ() : null) : null;
    const t = theme();
    let qInfo = null, nextInfo = null;
    if (q) {
      const ty = Q.types[q.type], ctx = ctxFor(q), p = ty.plan(q, ctx);
      const mi = round() ? modeInfo(q, round()) : null;
      qInfo = { mode: mi ? mi.name : '', how: mi ? mi.how : '', demo: isDemo(), id: q.id, no: G.qi + 1, total: G.set.ids.length, level: Q.LEVEL[q.level], category: [q.domain || q.category || ''].concat(seriesSecret() && G.step < p.reveal ? [] : q.tags || []).filter(Boolean).join(' '), question: Q.qText(q), template: Q.types[q.type].template(q), play: q.playName || q.play || '', options: ty.options ? ty.options(q, ctx) : [], answer: ty.answer(q, ctx), note: q.note || '', step: G.step, reveal: p.reveal, orig: p.orig || 0, revealed: G.step >= p.reveal, status: ty.describe(q, ctx, G.step, quoteState()), stage: ty.stage ? ty.stage(q, G.step, quoteState()) : null, points: points(q), type: q.type, half: q.type === 'order' ? Q.types.order.part : 0, chase: chaseLive(), hand: noPhoneWhy() === 'off', counted: locked() };
      if (q.type === 'order') qInfo.ordered = ty.optsOf(q, ctx).map((i, k) => [i, qInfo.options[k]]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);   // 筆電主持人視窗：照正確順序排好
      const ts = tipState(); qInfo.tipLeft = ts ? ts.left : 0; qInfo.tipUsed = tipN;
      if (ts) {
        const nx = ts.steps[tipN], shown = ts.steps.slice(0, tipN).filter((x) => x.text);
        qInfo.tipNext = nx ? (nx.elim ? '刪去一個錯誤選項' : nx.text || '') : '';
        qInfo.tipShown = [shown.length ? shown[shown.length - 1].text : '', tipOut.length ? `已刪去 ${tipOut.length} 個錯誤選項` : ''].filter(Boolean);
      }
      // 有聲音／影片的題目：手機主持人顯示播放、停止按鈕
      const mb = [Q.blk(q.question), Q.blk(q.answer), Q.blk(q.reveal)];
      qInfo.media = q.type === 'fill' ? (q.revealAudio && G.step >= p.reveal ? 'audio' : '') : ty.replay ? (mb.some((b) => b.audio) ? 'audio' : mb.some((b) => b.video) ? 'video' : '') : '';
      qInfo.qAudio = q.type === 'choice' && !!mb[0].audio;   // 聽歌選擇題：手機主持人第 2 下的按鈕寫「播放音樂」
      // 選擇題只有答案聲音：公布前沒有題目聲音可重播
      if (q.type === 'choice' && qInfo.media === 'audio' && !qInfo.revealed && !mb[0].audio) qInfo.media = '';
      // 只有揭曉影片（題目本身沒有影音）：公布前不給手機「題目重播」，公布後才出現重播／停止（2026-12-02 老大）
      if (qInfo.media && !qInfo.revealed && Q.revealVid(q) && !mb[0].audio && !mb[0].video) qInfo.media = '';
      // 公布後播的是揭曉影片：手機重播卡寫「重播畫面：<名稱>」（2026-12-02 老大）
      if (qInfo.media && qInfo.revealed && Q.revealVid(q)) qInfo.rvName = (q.reveal && q.reveal.text) || Q.blkText(q.answer) || '';
      // 題目是靜音片段（看片猜作品）：手機音樂格照樣 🎬，標「靜音」；公布後播揭曉影片就不標
      if (qInfo.media === 'video' && mb[0].video && mb[0].muted && qInfo.rvName == null) qInfo.muted = true;
      // 猜歌名／猜歌手：公布後播的是同一首歌的副歌，手機重播卡寫「副歌重播」（2026-12-04）
      if (qInfo.media && qInfo.revealed && chorusOf(q)) qInfo.chorus = true;
      // 系列 carry：🎬 卡公布前＝從 from 播到停點，公布後＝從停點播到公布停點（卡片寫「重播畫面：答案」）
      if (ctx.carry) { qInfo.media = 'video'; if (ctx.carry.muted) qInfo.muted = true; else delete qInfo.muted; if (qInfo.revealed) qInfo.rvName = Q.blkText(q.answer) || ''; else delete qInfo.rvName; }
      qInfo.timed = eff().countdown.answerOn; qInfo.preOn = eff().countdown.preOn; qInfo.stamp = eff().countdown.stamp; qInfo.noStart = !buzzOn() && noStart(q); qInfo.ready = ctx.carry ? 0 : buzzReady(q, p); qInfo.flow = flowOf(q); qInfo.go = goState(); qInfo.auto = autoStamps(q) && p.ready > 0 && !ctx.carry; qInfo.byHost = allAnswer(q) && !songQ(q) && hostStamps(q); qInfo.tipTotal = ts ? ts.steps.length : 0;   // 手機主持人：音樂卡「開始播放」、燈泡卡
      const sb = setBlock(G.qi);
      // bgm：手機主持人頁當成「系列」（不顯示素材重播、小結寫「系列」）；背景音樂本身看 bgmInfo()
      if (sb) qInfo.set = { label: sb.label, caption: sb.ser && seriesSecret() && !qInfo.revealed ? '' : sb.mat.caption || '', kind: Q.matKind(sb.mat), bgm: sb.ser, no: sb.no, n: sb.n, last: sb.end === G.qi, open: !matView.hidden };
    }
    let matInfo = null;
    if (G.set && (G.screen === 'material' || G.screen === 'setend')) {
      const sb = setBlock(G.qi);
      if (sb) matInfo = { label: sb.label, caption: sb.ser && seriesSecret() && G.screen !== 'setend' ? '' : sb.mat.caption || '', kind: Q.matKind(sb.mat), bgm: sb.ser, n: sb.n, last: G.qi >= G.set.ids.length - 1 };
    }
    if (G.set && ['q', 'intro', 'gap', 'material', 'setend'].includes(G.screen)) {
      const ni = G.screen === 'intro' ? 0 : G.screen === 'gap' || G.screen === 'material' ? G.qi : G.qi + 1;
      const nq = sq(G.set.ids[ni]);
      if (nq) nextInfo = { no: ni + 1, question: Q.qText(nq), answer: Q.types[nq.type].answer(nq, ctxFor(nq)) };
    }
    return {
      from: 'main', screen: G.screen, theme: round() ? rTitle(round()) : t ? t.name : '', teams: G.teams, q: qInfo, next: nextInfo, mat: matInfo,
      round: round() ? { name: rTitle(round()), mode: Q.roundModeLabel(roundFull()), modeText: '', scoring: round().demo ? '練習計分，進入遊戲後歸零' : roundScoreText(round(), G.set && G.set.ids), demo: !!round().demo } : null,
      rounds: groupRoundObjs().map((r, i) => ({ key: 'round:' + r.key, id: r.key, no: i + 1, name: rTitle(r), mode: Q.roundModeLabel(r), music: !!r.music, demo: !!r.demo, n: nOf(r), done: roundDone(r), next: nextRoundObj() === r })),
      group: G.groupRounds && G.groupRounds.length ? { key: G.group, name: G.groupName, desc: maskNames(G.groupDesc, groupRoundObjs()), auto: G.group === 'auto' } : null,
      groups: G.screen === 'pick' ? groupList().map((g, i) => { const st = groupState(g); return { i, key: g.key, name: g.name || g.key, outline: groupOutline(g).map((o) => `${o.name} ${o.n} 關`).join('、'), tag: st.tag, full: st.full, rounds: st.items.map((x) => ({ key: x.r.key, name: rTitle(x.r), desc: maskNames(x.r.desc || '', [x.r]), music: !!x.r.music, done: x.done, sub: !!x.from, again: x.again })) }; }) : null,
      save: saveCur() ? { id: SID, name: saveCur().name, aud: audOf() } : null,
      saves: G.screen === 'saves' ? saveSnapshot() : null,
      spent: G.screen === 'pick' && allSpent(), replaying: !!G.replaySince,
      cats: G.screen === 'pick' || (G.screen === 'result' && G.quick) ? catList().map((c) => ({ name: c.name, n: c.rounds.length, left: c.left.length, rounds: c.rounds.map((r) => ({ key: r.key, name: rTitle(r), desc: maskNames(r.desc || '', [r]), music: !!r.music, done: isPlayed(r) })) })) : null,
      pickView: G.pickView, pickSel: G.pickSel || 0, phoneTeams: liveSlots().length, demoOK: demoOK(),
      quick: G.quick || '', ctl: ctlMode()[1],
      demo: Q.demoRound ? { key: 'round:demo', n: fullN(Q.demoRound), done: !!G.demoDone } : null,
      gap: G.screen === 'gap' && G.set ? gapInfo(G.qi) : null,
      demoSteps: G.screen === 'intro' && isDemo() ? G.set.ids.map((id) => modeInfo(sq(id), round()).name) : null,
      preload: { done: PL.done, total: PL.total, pct: Math.max(0, PL.pct), ready: PL.total > 0 && plReady() },
      timer: { on: !!T.total && G.screen === 'q', left: Math.ceil(T.left), total: T.total, running: T.running, done: T.done },
      rank: { step: G.rankStep, n: G.teams.length }, blackout, scorebar: sbVisible(), scoresFull, sound: !!settings.global.sound.enabled, display: disp, canUndo: G.history.length > 0,
      themes: Q.themeList().map((x) => ({ key: x.key, name: x.name })),
      // 手機主持人用：計分按鈕顯示的分數、可不可以計分、最後一次計分、本關得分、題組題數、能不能繼續上次的比賽
      pts: { plus: points(q), minus: (() => { const r = round(), s = eff().scoring, pen = r ? +(r.scoring || {}).penalty || 0 : (s.penalty ? +s.penaltyPoints || 1 : 0); return pen || points(q); })() },
      canScore: G.teams.length > 0 && SCORE_SCREENS.includes(G.screen),
      last: G.history.length ? (() => { const h = G.history[G.history.length - 1]; return h.chase ? { team: h.team, delta: h.delta, chase: true } : h.cq ? { team: h.team, delta: h.on ? 1 : -1, cq: true } : h; })() : null,
      chase: chaseView(),
      gain: G.screen === 'result' && G.roundStart ? G.teams.map((tm, i) => tm.score - (G.roundStart[i] || 0)) : null,
      // 題組結算＋休息卡（手機：開始下一關大按鈕、亮點、排名與名次變化；最後一關手機照樣顯示累計）
      end: (G.screen === 'result' || G.screen === 'rest') && G.endKey ? endData() : null,
      setN: G.set ? G.set.ids.length : 0, bgm: bgmInfo(),
      canResume: G.screen === 'title' && canResumeNow(),
      canBack: G.screen === 'title' && !!ongoing(), started: !!G.started,
      jump: canJump() ? jumpList() : null,
      buzz: buzzInfo(), qrOn
    };
  }
  const saveSnapshot = () => {
    const ready = singlePool().length > 0, list = Saves.list();
    return { list: list.map((s) => { const st = ready ? saveStats(s) : null; return { id: s.id, name: s.name, last: dayText(s.last), played: st ? st.played : null, left: st ? st.left : null, warn: st ? saveWarn(st) : '' }; }),
      sel: SV.sel, current: SID, undo: Saves.undoInfo(), back: !!(SV.from && SID) };
  };
  // 猜台詞的搶答狀態（手機主持人的階段文字）：started＝倒數蓋章過，open＝正在開放
  function quoteState() {
    const live = buzzHere() && B.phase !== 'done' && B.phase !== 'cd', started = goState() === 'done' || (buzzHere() && B.phase !== 'cd');
    return { started, open: buzzOn() ? live : started };
  }
  function broadcast() { if (!PREVIEW) bus.post(snapshot()); }

  /* ---------- 指令（鍵盤與主持人視窗共用） ---------- */
  function handle(cmd, arg) {
    if (cmd === 'next') return next();
    if (cmd === 'jump') return quickJump(+arg);
    if (cmd === 'buzzStart') return settle(true) ? undefined : buzzStart();
    if (cmd === 'buzzJudge') return buzzJudge(arg === 'ok');
    if (cmd === 'buzzCancel') return buzzCancel();
    if (cmd === 'buzzAgain') return buzzAgain();
    if (cmd === 'buzzGiveUp') return buzzGiveUp();
    if (cmd === 'showQR') { qrOn = !qrOn; renderQR(); return broadcast(); }
    if (cmd === 'feedbackDownload') return fbDownload();
    if (cmd === 'prev') return prev();
    if (cmd === 'score') {   // half：排順序「對 2 個」（沒手機時主持人點）
      const q = G.screen === 'q' ? curQ() : null;
      return score(arg.team, arg.sign, arg.manual, arg.half && q && q.type === 'order' ? Q.types.order.part : undefined);
    }
    if (cmd === 'undo') return undo();
    if (cmd === 'chaseSkip') return chaseSkip();
    if (cmd === 'timer') return timerToggle();
    if (cmd === 'timerRestart') return timerRestart();
    if (cmd === 'blackout') { blackout = !blackout; $('#blackout').hidden = !blackout; if (blackout) { chorusStop($('#qbody')); Q.quoteStop($('#qbody')); } bgmApply(); return broadcast(); }
    if (cmd === 'bgmToggle') return bgmToggle();
    if (cmd === 'bgmLevel' || cmd === 'bgmBig' || cmd === 'bgmSmall') return bgmLevel(cmd === 'bgmBig' ? 'big' : cmd === 'bgmSmall' ? 'small' : arg);
    if (cmd === 'scores') { scoresFull = !scoresFull; renderScoresFull(); return broadcast(); }
    if (cmd === 'scorebar') { sbForce = !sbForce; renderScorebar(); return broadcast(); }
    if (cmd === 'tip') return useTip();
    // 音效開關（M 鍵、手機主持人的「🔇 音效」）
    if (cmd === 'sound') { settings.global.sound.enabled = !settings.global.sound.enabled; Q.setSettings(settings); Q.sound.config(settings.global.sound); flash(settings.global.sound.enabled ? '音效已開啟' : '音效已關閉'); return broadcast(); }
    // 手機主持人的卡片：答案卡右上「⏭」（reveal）＝跳過剩下的步驟直接公布（倒數中也公布；答案卡本身＝next，同 → 鍵）、倒數卡＝開始／暫停、音樂卡＝還沒播就開始播（進到下一步），播過就重播
    if (cmd === 'reveal') {
      const q = curQ(); if (G.screen !== 'q' || !q) return;
      const p = planFor(q); if (G.step >= p.reveal) return;
      settle(false); goReset(); if (T.running) timerStop();
      if (Q.isThree(q) && buzzHere() && B.kind === 'rush' && !Object.keys(B.presses).length) buzzEnd();   // 沒人搶就直接公布：搶答收掉
      const pv = G.step; G.step = p.reveal; return applyStep(pv);
    }
    if (cmd === 'timerPause') return timerToggle();
    if (cmd === 'timerEnd') return timerEnd();
    if (cmd === 'mediaPlay') {
      const q = curQ(); if (G.screen !== 'q' || !q) return;
      const p = planFor(q); if (G.step === 0 && p.ready >= 1 && p.reveal > 1 && !ctxFor(q).carry) return next();   // carry 題影片已在播：🎬 卡一律重播
      return handle('replay');
    }
    if (cmd === 'matReplay') return matReplay();
    if (cmd === 'matClose') return closeMatView();
    if (cmd === 'menu') { menuArmed = Date.now(); return toMenu(); }
    // 團存檔（手機主持人）：換存檔、選、新增、改名、清紀錄、刪除、復原（清紀錄、刪除由手機自己確認兩次）
    if (cmd === 'saveSwitch') { if (G.screen === 'title' || G.screen === 'pick') { if (overlay) closeOverlay(); openSaves(G.screen); } return; }
    if (String(cmd).startsWith('save')) {
      if (G.screen !== 'saves') return;
      const a = arg || {}, s = Saves.get(a.id);
      if (cmd === 'saveSelect') return chooseSave(a.id);
      if (cmd === 'saveBack') { SV.view = 'list'; return savesBack(); }
      if (cmd === 'saveNew') { SV.view = 'new'; return submitName(a.name); }
      if (cmd === 'saveRename' && s) { if (!Saves.rename(s.id, a.name)) flash('已經有同名的存檔'); return refreshSaves(); }
      if (cmd === 'saveClear' && s) { SV.armed = 'clear:' + s.id; return saveClear(s.id); }
      if (cmd === 'saveDelete' && s) { SV.armed = 'delete:' + s.id; return saveDelete(s.id); }
      if (cmd === 'saveUndo') return saveUndo();
      return;
    }
    if (cmd === 'aud') return setAud(String(arg || ''));
    if (cmd === 'replayOld') { if (G.screen === 'pick') replayOld(); return; }
    if (cmd === 'rest') return toggleRest();
    if (cmd === 'ranking') { G.rankStep = 0; return show('ranking'); }
    if (cmd === 'play') return startRound(arg);
    // 選題組或選關卡（手機主持人）：group＝開始第 arg 個題組；groupFrom＝從題組的某一關開始；single＝單玩一關；random＝主題隨機開始
    if (cmd === 'group') { if (G.screen === 'pick') { if (overlay) closeOverlay(); startGroup(+arg); } return; }
    if (cmd === 'groupFrom') { if (G.screen === 'pick' && arg) { if (overlay) closeOverlay(); startGroup(+arg.i, String(arg.key)); } return; }
    if (cmd === 'single') { if (G.screen === 'pick') { if (overlay) closeOverlay(); startSingle(String(arg || '')); } return; }
    if (cmd === 'random') { if (G.screen === 'pick' || (G.screen === 'result' && G.quick)) randomStart(String(arg || '')); return; }
    if (cmd === 'quickHome') { if (G.quick) quickHome(); return; }
    if (cmd === 'resetPlayed') { if (G.screen === 'pick') { resetPlayed(); show('pick'); flash('已玩過的關卡紀錄已重置'); } return; }
    if (cmd === 'pickShuffle') { if (G.screen === 'pick' && G.group === 'auto') { G.auto = Q.autoGroup(); show('pick'); } return; }
    if (cmd === 'pickEdit') { if (G.screen === 'menu') pickEdit(); return; }
    if (cmd === 'display') return setDisp(arg || {});
    if (cmd === 'resume') { if (G.screen === 'title') resumeGame(); return; }
    if (cmd === 'backGame') { if (G.screen === 'title') continueGame(); else if (G.screen === 'teams' && G.started) backToGame(); return; }
    if (cmd === 'regroup') { if (['pick', 'menu', 'result', 'rest'].includes(G.screen)) { if (overlay) closeOverlay(); openRegroup(); } return; }
    if (cmd === 'replay') return replayQ();
    if (cmd === 'stopMedia') {
      if (G.screen !== 'q') return;
      Q.stopMedia(); const body = $('#qbody');
      if (body) { body.classList.remove('playing'); const st = body.querySelector('.g-status'); if (st) st.textContent = '已停止｜按 L 重播'; }
      return;
    }
    // 分組（手機上也能改組數與組名）
    if (G.screen !== 'teams') return;
    if (cmd === 'teamCount') { const n = +arg; if (n >= 2 && n <= 6) { setTeamCount(n); Q.sound.play('option', n); show('teams'); } return; }
    if (cmd === 'teamRand') { const i = +arg; if (G.teams[i]) { G.teams[i].name = randomName(G.teams.map((t) => t.name)); Q.sound.play('option', i); show('teams'); } return; }
    if (cmd === 'teamDemo') return startDemo();
    if (cmd === 'teamRandAll') { const names = []; G.teams.forEach((t) => { t.name = randomName(names); names.push(t.name); }); Q.sound.play('start'); return show('teams'); }
    if (cmd === 'teamName') {
      const t = arg && G.teams[+arg.i]; if (!t) return;
      t.name = String(arg.name || '').slice(0, 10); buzzSend();
      const inp = $('#team-' + arg.i); if (inp && document.activeElement !== inp) inp.value = t.name;
      renderScorebar(); persist(); broadcast();
    }
  }
  function resumeGame(s = latest()) {
    G = Object.assign(fresh(), s); Q.sound.unlock();
    chaseMigrate();
    if (s.started === undefined) G.started = !['title', 'teams'].includes(s.screen);   // 舊版存檔
    // 舊版存檔（多選題組）：把當時選的題組接在示範關後面
    G.pickView = G.pickView || 'cards';
    if (!(G.groupRounds && G.groupRounds.length) && G.picked && G.picked.length) { G.groupRounds = ['demo'].concat(G.picked); G.group = 'old'; G.groupName = '上次選的關卡'; }
    Q.loadRounds().then(() => { if (pickedOrder().length) preloadPicked(); });
    if (G.screen === 'saves') G.screen = G.started ? 'pick' : 'title';   // 換存檔畫面上重新整理：回到比賽
    return show(['q', 'gap', 'material', 'setend', 'result'].includes(G.screen) && !G.set ? 'menu' : G.screen === 'loading' ? 'teams' : G.screen);
  }

  document.addEventListener('keydown', (e) => {
    const typing = e.target.closest('input, select, textarea');
    if (typing && e.target.id === 'sv-name') {
      if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); e.target.blur(); submitName(e.target.value); }
      else if (e.key === 'Escape') { e.target.blur(); savesBack(); }
      return;
    }
    if (typing) { if (e.key === 'Enter' && G.screen === 'teams' && !overlay) { e.target.blur(); teamsDone(); } return; }
    if (overlay) {
      if (overlay.kind === 'jump') return jumpKey(e);
      if (e.key === 'Escape') closeOverlay();
      else if (overlay.kind === 'exit' && e.key === 'Enter') { e.preventDefault(); exitOk(); }
      return;
    }
    if (!$('#dock').hidden && e.key === 'Escape') return closeDock();
    if (sampleOn && e.key.toLowerCase() !== 'v') { e.preventDefault(); endSample(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); } return; }
    if (G.screen === 'pick' && !sampleOn && pickKey(e)) return;
    if (G.screen === 'saves' && !sampleOn && savesKey(e)) return;
    const k = e.key;
    const digit = /^(?:Digit|Numpad)([1-6])$/.exec(e.code);   // 筆電右側數字盤也能加分
    if (digit) { e.preventDefault(); return score(+digit[1] - 1, e.shiftKey ? -1 : 1); }
    if (!matView.hidden) { // 素材放大中：R／Esc／→ 關閉，L 從頭重播
      const kk = k.toLowerCase();
      if (['r', 'escape', 'arrowright', 'enter', ' ', 'pagedown', 'arrowdown'].includes(kk)) { e.preventDefault(); return closeMatView(); }
      if (kk === 'l') return matReplay();
      if (!['b', '.', 'c', 's', 'z', 'f', 'h', 'm'].includes(kk)) return;
    }
    switch (k) {
      case 'ArrowRight': case 'PageDown': case ' ': case 'Enter': case 'ArrowDown': e.preventDefault(); return next();
      case 'ArrowLeft': case 'PageUp': case 'ArrowUp': e.preventDefault(); return prev();
    }
    if (PREVIEW_ROUND && ['q', 'escape', 'w', 'p', 'o'].includes(k.toLowerCase())) return;   // 整關試播：不回選單、不叫休息卡、不連手機、不改設定
    switch (k.toLowerCase()) {
      case 'z': return undo();
      case 'n': if (G.screen === 'intro' && G.chase && G.chase.kind === 'on') return chaseSkip(); return;   // 第 6 關追分：不追分，照一般關卡玩
      case 's': return handle('scores');
      case 'c': return handle('scorebar');
      case 't': return e.shiftKey ? timerEnd() : timerToggle();
      case 'r': return matReplayable() ? matReplay() : timerRestart();
      case 'g': return bgmToggle();
      case 'k': return bgmLevel();
      case 'b': case '.': return handle('blackout');
      case 'w': return toggleRest();
      case 'f': return toggleFullscreen();
      case 'p': return openPresenter();
      case 'h': settings = Q.getSettings(); settings.global.display.showKeys = !settings.global.display.showKeys; Q.setSettings(settings); return renderHints();
      case 'm': return handle('sound');
      case 'q': case 'escape': return toMenu();
      case 'o': return openSettings(G.set ? G.set.theme : 'global');
      case 'i': return useTip();
      case 'j': if (G.screen === 'q') openJump(); return;
      case 'l': { if (G.screen === 'material') return matReplay(); return replayQ(); }
      case 'v': return $('#dock').hidden ? openDock() : closeDock();
    }
  });

  // 點一下畫面任一處＝下一步（題目、關卡說明、排名畫面；按鈕、輸入框、選單、設定開著時除外）
  document.addEventListener('click', (e) => {
    if (e.button || e.target.closest('button, a, input, select, textarea, label, .overlay, .dock, .scorebar, .scores-full, .matview, .set-panel')) return;
    if (spClosed && Date.now() - spClosed < 600) { spClosed = 0; return; }   // 剛用這一下關掉設定面板（示範關新規格）
    if (overlay || !$('#dock').hidden || sampleOn || !matView.hidden || !['q', 'intro', 'gap', 'material', 'setend', 'ranking'].includes(G.screen)) return;
    Q.sound.unlock(); next();
  });
  document.addEventListener('click', (e) => {
    const card = e.target.closest('section.sv');   // 存檔卡整張可以點
    if (card && !e.target.closest('button')) { Q.sound.unlock(); return savesDo(card.dataset.sv); }
    const b = e.target.closest('button'); if (!b) return;
    Q.sound.unlock();
    const d = b.dataset;
    if (d.sv) return savesDo(d.sv);
    if (d.mode) return setDisp({ mode: d.mode });
    if (d.swatch) return setDisp({ custom: d.swatch });
    if (d.ip != null) { phoneIdx = +d.ip; return renderPhone(); }
    if (d.gflow) { galleryFlow = d.gflow; return show('gallery'); }
    if (d.gal) { const g = (Q.GALLERY_LIST || []).find((x) => x.tpl === d.gal); if (!g) return; Q.sound.unlock(); G.set = Q.setFromIds(G.galTheme, Q.orderSets(g.ids)); G.qi = 0; G.step = 0; Q.sound.play('whoosh'); return show(matFirst(0) ? 'material' : 'q'); }
    if (d.aud != null) return setAud(d.aud);
    if (d.count) { setTeamCount(+d.count); Q.sound.play('option', +d.count); return show('teams'); }
    if (d.rand != null) { const i = +d.rand; G.teams[i].name = randomName(G.teams.map((t) => t.name)); Q.sound.play('option', i); return show('teams'); }
    if (d.group != null) return startGroup(+d.group);
    if (d.expand != null) return openList('group', d.expand);
    if (d.cat) return openList('theme', d.cat);
    if (d.random) return randomStart(d.random);
    if (d.jump) return quickJump(+d.jump);
    if (d.titlecat) return titleCat(d.titlecat);
    if (d.from) return startGroup(G.pickGroup, d.from);
    if (d.single) return startSingle(d.single);
    if (d.reset) {
      const c = d.reset === 'group' ? groupOwnRounds(groupList()[G.pickGroup]).concat(groupState(groupList()[G.pickGroup]).rounds) : (catList().find((x) => x.name === G.pickCat) || { rounds: [] }).rounds;
      resetPlayed(c); Q.sound.play('option', 1); return show('pick');
    }
    if (d.tool) return runTool(d.tool);
    if (d.pk) {   // 選題組畫面下方的快速鍵按鈕：等同按對應的鍵
      b.blur();
      switch (d.pk) {
        case 'move': case 'list': { const n = G.pickView === 'cards' ? screenEl.querySelectorAll('.pc').length : listItems().length, i = G.pickView === 'cards' ? G.pickSel : G.listSel; return pickMove((i || 0) + 1 >= n ? -(n - 1) : 1); }
        case 'go': return pickDone();
        case 'open': { const c = screenEl.querySelector('.pc.on [data-expand], .pc.on [data-cat]'); if (c) c.click(); return; }
        case 'back': return pickBack();
        case 'full': return toggleFullscreen();
        case 'phone': return openPresenter();
        case 'set': return openSettings(G.set ? G.set.theme : 'global');
        case 'mute': return handle('sound');
        case 'all': return openTools();
      }
      return;
    }
    if (d.backdrop) { setDisp({ backdrop: d.backdrop }); return overlay && overlay.kind === 'settings' ? renderSettings() : null; }
    if (d.play) return startRound(d.play);
    if (d.preview) return openPreview(d.preview);
    if (d.swap != null) { if (!Q.swapInSet(G.pending[overlay.key], +d.swap)) flash('沒有其他題目可以替換'); persist(); return renderPreview(); }
    switch (d.act) {
      case 'start': return startFlow();
      case 'resume': return resumeGame();
      case 'pickdone': return pickDone();
      case 'demo': return startDemo();
      case 'regroup': closeOverlay(); return openRegroup();
      case 'backgame': return G.screen === 'teams' ? backToGame() : continueGame();
      case 'resetplayed': if (b.dataset.armed) { resetPlayed(); flash('已玩過的關卡紀錄已重置'); return renderSettings(); } b.dataset.armed = 1; b.textContent = '再按一次確認重置'; return;
      case 'quickhome': return quickHome();
      case 'replayold': return replayOld();
      case 'endnext': return ['result', 'rest'].includes(G.screen) ? next() : null;   // 結算頁、休息卡的下一關卡片（滑鼠點）
      case 'endprev': return G.screen === 'result' || G.screen === 'chaseend' ? prev() : null;
      case 'chaseok': return G.screen === 'chaseend' ? chaseSettle() : null;
      case 'tomenu': menuArmed = Date.now(); return toMenu();
      case 'rest': return toggleRest();
      case 'pickback': return pickBack();
      case 'pickshuffle': return handle('pickShuffle');
      case 'pickedit': return pickEdit();
      case 'exitask': return askExit();
      case 'exitnow': return exitNow();
      case 'exitok': return exitOk();
      case 'randall': { const names = []; G.teams.forEach((t) => { t.name = randomName(names); names.push(t.name); }); Q.sound.play('start'); return show('teams'); }
      case 'teamsdone': return teamsDone();
      case 'ranking': G.rankStep = 0; return show('ranking');
      case 'settings': return openSettings('global');
      case 'presenter': return openPresenter();
      case 'closeov': return closeOverlay();
      case 'pvnew': G.pending[overlay.key] = Q.makeSet(overlay.key); persist(); return renderPreview();
      case 'pvseed': { const v = parseInt($('#pv-seed').value, 10); if (v > 0) { G.pending[overlay.key] = Q.makeSet(overlay.key, v); persist(); } return renderPreview(); }
      case 'clearused': Q.save('used', {}); return renderSettings();
      case 'fbdown': return fbDownload();
      case 'fbclear': { const n = fbAll().length; if (!n) { flash('沒有回饋紀錄'); return; } if (b.dataset.armed) { Q.remove(FB_KEY); flash(`已清除回饋紀錄（${n} 筆）`); return overlay && overlay.kind === 'settings' ? renderSettings() : null; } b.dataset.armed = 1; b.textContent = `再按一次確認清除 ${n} 筆`; return; }
      case 'resetset': if (b.dataset.armed) { Q.setSettings({}); settings = Q.getSettings(); Q.sound.config(settings.global.sound); planCheck(); return renderSettings(); } b.dataset.armed = 1; b.textContent = '再按一次確認恢復預設'; return;
      case 'update': return applyUpdate(true);
      case 'display': if (overlay) closeOverlay(); return openDock();
      case 'editor': window.open('editor.html', '_blank'); return;
      case 'closedock': return closeDock();
      case 'tip': return useTip();
      case 'matview': return openMatView();
      case 'bgm': return bgmToggle();
      case 'dockreset': return setDisp(Object.assign({}, Q.DISPLAY_DEFAULT, { backdrop: disp.backdrop }));   // 底色在 ⚙ 設定選，投影調整的恢復預設不動它
      case 'docksample': return showSample();
    }
  });
  const onDisp = (e) => {
    const k = e.target.dataset.disp; if (!k) return;
    const v = k === 'decor' ? e.target.checked : k === 'custom' ? e.target.value : Number(e.target.value);
    disp = Q.setDisplay({ [k]: v }); applyDisplay(); broadcast();
    const lab = e.target.closest('.dock-row'); const b = lab && lab.querySelector('b');
    if (b) b.textContent = k === 'bright' ? `${v > 0 ? '+' : ''}${v}` : `${v}%`;
  };
  document.addEventListener('input', onDisp);
  document.addEventListener('change', (e) => { if (e.target.dataset.disp === 'decor') renderDock(); });
  document.addEventListener('change', (e) => {
    if (!overlay || overlay.kind !== 'settings') return;
    if (e.target.id === 'scope') { overlay.scope = e.target.value; return renderSettings(); }
    if (e.target.dataset.f || e.target.dataset.custom) onSettingChange(e.target);
  });

  function toggleFullscreen() {
    try { if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {}); else document.exitFullscreen(); } catch (e) {}
  }

  // 游標閒置時隱藏
  let idle = 0;
  document.addEventListener('mousemove', () => { document.body.classList.remove('nocursor'); clearTimeout(idle); idle = setTimeout(() => document.body.classList.add('nocursor'), 2500); });

  /* ---------- 離線版本與自動更新 ---------- */
  function setOffline(text, ok) { offline = { text, ok }; const el = $('#load-offline'); if (el) el.textContent = text; if (G.screen === 'title') { const c = $('.corner-info'); if (c) RENDER.title(); } else refreshSaves(); }
  let swReg = null, reloading = false;
  function applyUpdate(force) {
    if (!swReg || !swReg.waiting) return;
    // 換版本會讓所有分頁重新整理：自動套用只限主控頁，或剛開、沒人回應又沒有進行中比賽的待命頁
    if (!force && (!['title', 'saves'].includes(G.screen) || !(role === 'main' || (role === 'waiting' && !liveGame(Q.load('game', null)))))) return;
    swReg.waiting.postMessage({ type: 'skipWaiting' });
  }
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    // 只有「換成新版本」才重新整理；第一次啟用離線功能時不重新整理
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (reloading || !hadController) return; reloading = true; location.reload(); });
    navigator.serviceWorker.register('sw.js').then((reg) => {
      swReg = reg;
      const watch = (w) => w && w.addEventListener('statechange', () => {
        if (w.state === 'installed' && navigator.serviceWorker.controller) { updateReady = true; flash('已下載新版本，回到標題畫面時會自動套用'); if (G.screen === 'title' || G.screen === 'saves') applyUpdate(); }
        if (w.state === 'activated') checkOffline();
      });
      if (reg.waiting && navigator.serviceWorker.controller) { updateReady = true; if (G.screen === 'title' || G.screen === 'saves') applyUpdate(); }
      watch(reg.installing);
      reg.addEventListener('updatefound', () => watch(reg.installing));
      reg.update().catch(() => {});
      checkOffline();
    }).catch(() => setOffline('無法啟用離線功能', false));
  } else {
    setOffline(location.protocol === 'file:' ? '本機檔案模式（不支援自動更新）' : '這個瀏覽器不支援離線功能', false);
  }
  function checkOffline() {
    navigator.serviceWorker.ready.then((reg) => {
      const w = reg.active; if (!w) return;
      const ch = new MessageChannel();
      ch.port1.onmessage = (e) => {
        const d = e.data || {};
        if (d.total && d.cached >= d.total) setOffline('✓ 已可離線使用', true);
        else setOffline(`離線檔案下載中 ${d.cached || 0}/${d.total || '?'}，請保持連網`, false);
        if (!(d.total && d.cached >= d.total)) setTimeout(checkOffline, 3000);
      };
      w.postMessage({ type: 'status' }, [ch.port2]);
    });
  }

  /* ---------- 預覽模式 ---------- */
  // 套用題庫編輯頁還沒送出的修改（存在同一個瀏覽器），讓預覽看到最新的範圍與效果
  function applyEditorDraft() {
    let d = {};
    try { d = JSON.parse(localStorage.getItem('chill-editor-draft-v2') || '{}') || {}; } catch (e) { return; }
    const put = (o, x, keys) => keys.forEach((k) => { if (!(k in x)) return; if (x[k] == null) delete o[k]; else o[k] = x[k]; });
    for (const key in Q.elements) Q.elements[key].forEach((el) => {
      const x = d[el.id]; if (!x) return;
      put(el, x, ['imgType', 'regions', 'shows', 'answerTextBox', 'status', 'tips', 'work', 'workNote', 'people', 'quote', 'brand', 'brandAsk', 'brandNote', 'move', 'item', 'place', 'fxBoxes', 'asksCustom']);
      Object.keys(Q.bank).forEach((k) => { Q.bank[k] = Q.bank[k].filter((q) => q.element !== el.id); });
      // 重新展開，並照題組歸類（猜人物→猜人物題組）放回
      Q.expandElement(el).forEach((q) => { const k = Q.ROUTE[q.play] && Q.ROUTE[q.play] !== key ? Q.ROUTE[q.play] : key; (Q.bank[k] = Q.bank[k] || []).push(Object.assign({ level: 1, status: 'on' }, q)); });
    });
    for (const key in Q.bank) Q.bank[key].forEach((q) => { const x = d[q.id]; if (x && !q.element) put(q, x, ['regions', 'focusBox', 'answerTextBox', 'effects', 'effect', 'hints', 'level', 'question', 'answer', 'wrong', 'note', 'tip', 'reveal', 'order', 'orderLabel', 'hint']); });
  }
  // 整關試播：只播 rounds.json 的這一關；編輯頁系列關卡分頁的草稿 "round:<key>": {override: {…整組…}} 取代這關的 override（只在這次試播）
  function startRoundPreview() {
    applyEditorDraft();
    G.teams = TEAM_COLORS.slice(0, 4).map((color, i) => ({ name: `第 ${i + 1} 組`, color, score: 0 }));
    const key = PREVIEW_ROUND;
    // 示範關（新規格預覽）：只有網址是 ?preview=round:DEMO 才動態載入 samples/demo/demo.js（假題目與關卡設定）；一般流程完全不載入
    const loadDemo = () => (key !== 'DEMO' ? Promise.resolve() : new Promise((res) => {
      const sc = document.createElement('script'); sc.src = 'samples/demo/demo.js'; sc.onload = res; sc.onerror = res; document.head.appendChild(sc);
    }));
    Q.loadRounds().then(loadDemo).then(() => {
      if (key === 'DEMO' && Q.DEMO_ROUND && !Q.rounds.some((r) => r.key === key)) Q.rounds.push(Q.DEMO_ROUND);
      const i = Q.rounds.findIndex((r) => r.key === key);
      if (i >= 0) {
        let d = {};
        try { d = JSON.parse(localStorage.getItem('chill-editor-draft-v2') || '{}') || {}; } catch (e) { d = {}; }
        const x = d['round:' + key];
        if (x && x.override && typeof x.override === 'object') Q.rounds[i] = Object.assign({}, Q.rounds[i], { override: x.override });   // 只換記憶體裡的複本
      }
      const r = Q.findRound(key), set = r && Q.roundSet(r, roundIds(r));
      if (!set || !set.ids.length) {
        applyTheme(null);
        screenEl.innerHTML = `<div class="ps-head preview-miss"><h1>${r ? `關卡 ${esc(key)} 沒有可以播的題目` : `找不到關卡 ${esc(key)}`}</h1><p>請確認 bank/rounds.json 有這個關卡，而且題目沒有全部停用。</p></div>`;
        return;
      }
      Q.sound.unlock();
      G.set = set; G.qi = 0; G.step = 0;
      G.roundStart = G.teams.map((t) => t.score); G.roundRank = placesOf(G.roundStart);
      G.endKey = ''; G.endLines = null;
      window.__chillGoto = true;   // 編輯頁偵測到這個旗標才用「直接跳頁」指令（{goto: {ty, n}}）
      show('intro');
    });
  }
  /* 整關試播直接跳頁（老大 2026-12-29：右欄點哪頁就直接到那頁）。ty：intro｜gap｜material｜q｜a｜setend｜result；n＝第幾題（1 起算）。
     不經過中間的頁：停掉聲音影片 → 直接畫出目標頁（公布頁先靜音畫出公布前一步，再走最後一步，只有公布該播的聲音會播）→ 背景音樂最後一次設定好。 */
  let gotoSeq = 0, gotoT = 0;
  function gotoPage(to) {
    const ty = String((to && to.ty) || '');
    if (!G.set || !['intro', 'gap', 'material', 'q', 'a', 'setend', 'result'].includes(ty)) return;
    const seq = ++gotoSeq, len = G.set.ids.length, set = G.set;
    const i = ty === 'intro' ? 0 : ty === 'result' ? len - 1 : Math.max(0, Math.min(len - 1, (Math.floor(+to.n) || 1) - 1));
    // 直式照片要先量好圖片尺寸，免得公布後整頁重畫、把公布的聲音停掉
    if (ty === 'q' || ty === 'a') {
      const q = sq(G.set.ids[i]), was = G.qi; G.qi = i;
      const ctx = ctxFor(q), unknown = Q.portraitOf(q, ctx) === null; G.qi = was;
      if (unknown) return void Q.probeDims(Q.ptSrc(q, ctx)).then((d) => { if (d && seq === gotoSeq && G.set === set) gotoPage(to); });
    }
    const play = Q.sound.play, mute = () => {};
    const heard = (name, arg) => { if (name !== 'whoosh') play(name, arg); };   // 換頁音效一律不播
    BGMJ.hold = true; clearTimeout(gotoT);
    try {
      // 進行中的手機搶答、倒數先結束乾淨（跳到目前這一題也一樣重來）
      if (B) buzzEnd();
      if (T.running) timerStop();
      dismissed = ''; matTimerWas = false;
      // 收掉目前這一頁：收起動畫、要接著播的影片（系列 carry）、聲音影片、蓋章與倒數
      if (carryT) { clearTimeout(carryT); carryT = 0; }
      carrySeq++; carryQi = -1; carryHand = null;
      screenEl.querySelectorAll('video').forEach((v) => { v._carryKeep = false; });
      closeMatView(); goReset(); chorusStop($('#qbody')); Q.stopMedia();
      stage.classList.remove('is-revealed', 'time-up');
      G.qi = i; G.step = 0; G.lock = ''; if (PREVIEW_ROUND) G.demoDone = ty === 'result' && isDemo();
      let page = ty;
      if (page === 'material' && !setBlock(i)) page = 'q';
      if (page === 'setend' && !setBlock(i)) page = 'a';
      if (page === 'a') {
        Q.sound.play = mute;
        const q = curQ(), p = planFor(q), before = Math.max(0, p.reveal - 1);
        G.step = before; show('q');
        Q.stopMedia(screenEl); capsuleSettle();
        // 影片停在「公布前」該停的位置，公布時從那裡接著播
        const cv = carryInfo(q), cn = carryNext(q);
        const v = $(cv ? '#qbody .carry-media video' : '#qbody .h-frame video'), at = cv ? cv.stop : cn && Q.blk(q.question).end;
        if (v && at != null) { const seek = () => { try { v.currentTime = +at; } catch (e) {} }; if (v.readyState >= 1) seek(); else v.addEventListener('loadedmetadata', seek, { once: true }); }
        if (allAnswer(q) && T.total) { GO = { key: bkey(), state: 'done', timers: [] }; const el = $('#timer'); if (el) el.classList.remove('bz-hide'); }
        Q.sound.play = heard;
        G.step = p.reveal; applyStep(before);
      } else {
        Q.sound.play = heard;
        if (page === 'setend' || page === 'result') G.step = planFor(curQ()).reveal;
        show(page);
      }
    } finally {
      Q.sound.play = play;
      BGMJ.hold = false;
    }
    BGMJ.jump = true; BGMJ.settleUntil = performance.now() + 2500;
    try { bgmSync(); seriesEqState(); } finally { BGMJ.jump = false; }
    gotoT = setTimeout(() => Q.onMediaChange(), 2600);   // 聲音一直沒載成：背景音樂接回
    broadcast();
  }
  /* ---------- 快速跳題（老大 2026-12-29：「活動畫面中需要有快速跳題的機制」） ----------
     電腦：題目畫面按 J 叫出面板（點一下，或打題號按 Enter；Esc／J 關閉）；手機：⚙ 更多 → 跳題。
     跳到那一題剛出題的畫面，走 gotoPage：中間的題不經過、不出聲、不計分。已公布過的題照「退回已公布的題目」規則（applyStep 鎖住自動計分）。 */
  const JUMP_SCREENS = ['intro', 'q', 'gap', 'material', 'setend', 'chaseend', 'result'];
  const canJump = () => !!(G.set && !GALLERY && !PREVIEW_Q && JUMP_SCREENS.includes(G.screen));
  // 清單每一題只寫題號（老大 2026-12-30：「面板只寫題號」；面板在投影上，觀眾不能先看到後面的題目）
  function jumpList() {
    return G.set.ids.map((id, i) => ({ n: i + 1, t: '', cur: i === G.qi && !['intro', 'result', 'chaseend'].includes(G.screen), done: !!G.done[roundKey() + '|' + id] }));
  }
  function openJump() {
    if (!canJump()) return;
    overlay = { kind: 'jump', typed: '' };
    renderJump();
  }
  function renderJump() {
    const el = $('#overlay');
    el.hidden = false;
    el.innerHTML = `
      <div class="ov-box jump-box" role="dialog" aria-label="跳題">
        <header class="ov-head"><h2>跳題</h2><button type="button" class="btn small ghost" data-act="closeov">關閉</button></header>
        <div class="jump-list">${jumpList().map((x) => `<button type="button" class="jump-item${x.cur ? ' cur' : ''}${x.done ? ' done' : ''}" data-jump="${x.n}"><b>第 ${x.n} 題</b><span>${esc(x.t)}</span>${x.cur ? '<em>目前</em>' : ''}${x.done ? '<em class="d">已公布</em>' : ''}</button>`).join('')}</div>
        <p class="jump-foot">點一下，或打題號再按 Enter｜J／Esc 關閉<b id="jump-typed">${overlay.typed ? `第 ${esc(overlay.typed)} 題` : ''}</b></p>
      </div>`;
  }
  /* ---------- 所有功能（老大 2026-12-31「加一個按鈕，跳出分頁所有功能一起看」）----------
     開始頁、選題組頁的「☰ 所有功能」：把這一頁能用的功能列成按鈕，點一下＝按對應的鍵（關掉視窗再執行）。 */
  function toolList() {
    const phone = phoneMode() ? '手機主持人' : dual() ? '主持人視窗' : '手機連線';
    const list = [['Enter', '開始／確定', 'start'], ['F', '全螢幕', 'f'], ['V', '投影調整（畫面大小、位置）', 'v'], ['O', '設定（含只顯示已核准關卡）', 'o'], ['P', phone, 'p'], ['M', '音效開關', 'm'], ['H', '顯示／隱藏所有快速鍵提示', 'h']];
    return G.screen === 'pick' ? list.filter((x) => x[2] !== 'start') : list;
  }
  function openTools() { overlay = { kind: 'tools' }; renderTools(); }
  function renderTools() {
    const el = $('#overlay'); el.hidden = false;
    el.innerHTML = `
      <div class="ov-box tools-box" role="dialog" aria-label="所有功能">
        <header class="ov-head"><h2>所有功能</h2><button type="button" class="btn small ghost" data-act="closeov">關閉</button></header>
        <div class="tools-list">${toolList().map((x) => `<button type="button" class="tools-item" data-tool="${x[2]}"><kbd>${esc(x[0])}</kbd><span>${esc(x[1])}</span></button>`).join('')}</div>
        <p class="jump-foot">點一下就執行，也可以直接按鍵盤上的鍵｜Esc 關閉</p>
      </div>`;
  }
  function runTool(k) {
    overlay = null; $('#overlay').hidden = true; $('#overlay').innerHTML = '';
    if (k === 'start') { const b = screenEl.querySelector('[data-act="start"]'); if (b) b.click(); return; }
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
    if (k === 'h' || k === 'm') show(G.screen);
  }
  function closeJump() {
    if (!overlay || overlay.kind !== 'jump') return;
    overlay = null; $('#overlay').hidden = true; $('#overlay').innerHTML = '';
    broadcast();
  }
  function jumpKey(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key, digit = /^(?:Digit|Numpad)([0-9])$/.exec(e.code);
    e.preventDefault();   // 面板開著：翻頁器、其他快速鍵都不動作
    if (e.repeat) return;
    if (k === 'Escape' || k.toLowerCase() === 'j') return closeJump();
    if (digit) { overlay.typed = (overlay.typed + digit[1]).slice(-2); return renderJump(); }
    if (k === 'Backspace') { overlay.typed = overlay.typed.slice(0, -1); return renderJump(); }
    if (k === 'Enter' && overlay.typed) return quickJump(+overlay.typed);
  }
  function quickJump(n) {
    if (!canJump()) return;
    if (!Number.isInteger(n) || n < 1 || n > G.set.ids.length) {
      flash(`本關沒有第 ${n} 題`);
      if (overlay && overlay.kind === 'jump') { overlay.typed = ''; renderJump(); }
      return;
    }
    closeJump();
    settle(false);
    if (chaseOn() && !G.chase.pub) return flash('追分還沒公布，先按下一步公布再跳題');
    Q.sound.unlock();
    gotoPage({ ty: 'q', n });
  }
  function startPreview() {
    if (PREVIEW_ROUND) return startRoundPreview();
    if (!Q._matReady) return Q.loadMaterials().then(() => { Q._matReady = true; startPreview(); });   // 素材卡改版：新出題卡要等素材卡讀完才有題目
    applyEditorDraft();
    Q.sound.config(Object.assign({}, settings.global.sound, { enabled: false }));
    const id = PREVIEW.split(',')[0];
    let key = Object.keys(Q.bank).find((k) => Q.bank[k].some((q) => q.id === id));
    if (!key) { // 這個組合目前關閉：暫時全部打開，只為了預覽
      for (const k in Q.elements) {
        const el = Q.elements[k].find((e) => id.startsWith(e.id + '-')); if (!el) continue;
        const all = {}; Object.keys(Q.ASKS).concat((el.asksCustom || []).map((c) => c && c.name).filter(Boolean)).forEach((a) => (all[a] = Object.keys(Q.SHOWS)));
        const q = Q.expandElement(Object.assign({}, el, { shows: all })).find((x) => x.id === id);
        if (q) { Q.bank[k].push(Object.assign({ level: 1, status: 'on' }, q)); key = k; }
      }
    }
    G.teams = TEAM_COLORS.slice(0, 4).map((color, i) => ({ name: `第 ${i + 1} 組`, color, score: 0 }));
    if (!key) { screenEl.innerHTML = '<div class="ps-head"><h1>這一題目前沒有開啟</h1></div>'; return; }
    G.set = Q.setFromIds(key, [id]);
    const fx = new URLSearchParams(location.search).get('effect');
    if (fx) { G.set.opts = G.set.opts || {}; G.set.opts[id] = Object.assign({}, G.set.opts[id], { effect: fx }); }
    G.qi = 0; G.step = 0;
    show('q');
  }
  window.addEventListener('message', (e) => {
    if (!PREVIEW || !e.data || !e.data.chillPreview) return;
    const a = e.data.chillPreview;
    if (a && a.goto) { if (PREVIEW_ROUND) gotoPage(a.goto); return; }
    if (a === 'next') next(); else if (a === 'prev') prev();
    else if (a === 'reset') { if (PREVIEW_ROUND) { if (G.set) { G.teams.forEach((t) => (t.score = 0)); G.qi = 0; G.step = 0; show('intro'); } } else { G.step = 0; show('q'); } }
  });

  /* ---------- 啟動 ---------- */
  Q.sound.config(settings.global.sound);
  Q.mediaVolume(settings.global.sound.enabled ? settings.global.sound.volume : 0);
  applyDisplay(); renderCtl();
  Saves.writable = () => role === 'main';
  Saves.onChange = savesChanged;
  Saves.onError = () => flash('存檔寫進電腦失敗，紀錄暫時只在瀏覽器裡');
  Q.loadRounds().then(() => {
    if (!PREVIEW && !GALLERY) Saves.sync().then(() => { migratePlayed(); savesChanged(); });
    if (!PREVIEW && !GALLERY && (G.screen === 'menu' || G.screen === 'pick') && !overlay) return show(G.screen);
    if (!PREVIEW && !GALLERY && G.screen === 'title') RENDER.title();   // 關卡讀完才算得出分類色卡
    refreshSaves();   // 關卡讀完才算得出剩幾關
    broadcast();
  });
  if (PREVIEW) startPreview();
  else if (GALLERY) {
    G.teams = ['#FF6B6B', '#FFB443', '#3DD6C6', '#5B8CFF'].map((color, i) => ({ name: `第 ${i + 1} 組`, color, score: 0 }));
    Promise.all(mediaList().map(Q.preloadOne)).then(() => {});
    show('gallery');
  } else show('title');
  // 查有沒有別的投影頁在比賽（不同瀏覽器要等轉傳接通，最多等 4 秒），再等 3 秒；沒有就進待命
  if (role === 'probe') {
    const t0 = Date.now();
    const look = () => othersBusy().then((other) => { if (other && role === 'probe') toStandby('busy'); return other; });
    guardPost('who');
    setTimeout(look, 300);   // 重新整理時，舊頁的鎖要一點時間才放開
    (function wait() {
      if (!(Q.relayKnown && (!Q.relay || relayOnline)) && Date.now() - t0 < 4000) return setTimeout(wait, 50);
      guardPost('who');   // 轉傳接通後再問一次
      if (role !== 'probe') return;
      setTimeout(() => look().then(() => {
        if (role !== 'probe') return;
        setRole('waiting');
        broadcast(); buzzSend();   // 手機拿到開始頁才有按鈕可以按
        if (G.screen === 'title' || G.screen === 'saves') applyUpdate();
      }), PROBE_WAIT);
    })();
  }
})();
