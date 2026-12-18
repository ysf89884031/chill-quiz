// 聲音分頁「同一首歌合併成一行」（2026-12-18，老大：同一首歌剪成好幾個檔，要合併成一行嗎？對）
// 用法：python3 -m http.server 8765 &   然後   NODE_PATH=$(npm root -g) node tests/編輯頁/聲音整首合併.js
// 截圖存 inbox/產出/2026-12-18_編輯頁狂人_聲音整首合併/。只動瀏覽器記憶體。
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.env.BASE || 'http://localhost:8765/';
const OUT = path.join(__dirname, '..', '..', 'inbox', '產出', '2026-12-18_編輯頁狂人_聲音整首合併');
fs.mkdirSync(OUT, { recursive: true });
const SONGS = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'bank', 'songs.json'), 'utf8')).items;
const TORN = 'inbox/素材/已採用/音樂/龍捲風.mp3';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0; const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : ' ' + JSON.stringify(x))); if (!c) bad++; };
(async () => {
  const b = await chromium.launch(), p = await (await b.newContext({ viewport: { width: 1600, height: 1400 } })).newPage();
  const errs = [];
  p.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  await p.goto(BASE + 'editor.html'); await p.waitForFunction(() => window.ED && ED.items && ED.items.length > 100 && ED.rounds && ED.audioInfo, null, { timeout: 60000 }); await sleep(1500);
  await p.click('#tabs [data-tab=audio]'); await sleep(800);
  const shot = async (n) => { await sleep(600); await p.screenshot({ path: path.join(OUT, n + '.png') }); };
  const expandAll = () => p.evaluate(() => { const s = JSON.parse(localStorage.getItem('chill-editor-sections') || '{}'); document.querySelectorAll('#list .sec-h').forEach((h) => { const k = h.dataset.sec || h.dataset.key; if (k) s[k] = true; }); [...new Set(ED.items.filter((x) => x.tab === 'audio' && !(x.src === 'bank' && ED.songOf()[x.id])).map((x) => ED.audioInfo(ED.items.filter((y) => y.tab === 'audio' && y.file === x.file)).parts[2] || '素材'))].forEach((n) => { s['audio:aud:' + n] = true; }); localStorage.setItem('chill-editor-sections', JSON.stringify(s)); ED.renderList(); });
  await expandAll(); await sleep(500);

  const songKeys = Object.keys(SONGS), qSet = new Set(songKeys.flatMap((k) => SONGS[k].questions));
  const D = await p.evaluate((songKeys) => {
    const au = ED.items.filter((x) => x.tab === 'audio');
    const before = new Set(au.filter((x) => x.src === 'bank').map((x) => x.file)).size; // 合併前：每個剪輯檔一行
    const rows = [...document.querySelectorAll('#list .item.aud')];
    const tabN = +(document.querySelector('#tabs [data-tab=audio] em').textContent.match(/^\d+/) || [])[0];
    const songItems = au.filter((x) => x.src === 'inbox' && x.done);
    const nonSongFiles = new Set(au.filter((x) => x.src === 'bank' && !ED.songOf()[x.id]).map((x) => x.file)).size;
    const bankFiles = new Set(au.filter((x) => x.src === 'bank' && !ED.songOf()[x.id]).map((x) => x.file)), inboxFiles = new Set(au.filter((x) => x.src === 'inbox' && !x.done && !bankFiles.has(x.file)).map((x) => x.file || x.uid)).size; // 新上傳（inbox，不是整首歌、也沒被題庫用到）的音檔一檔一行
    return { before, rows: rows.length, tabN, songItems: songItems.length, nonSongFiles: bankFiles.size, inboxFiles, bankInRows: rows.filter((r) => { const i = ED.items.find((x) => x.uid === r.dataset.uid); return i && i.src === 'bank' && ED.songOf()[i.id]; }).length, items: au.length };
  }, songKeys);
  console.log('  左欄行數 合併前（一個剪輯檔一行）=' + D.before + '，合併後=' + D.rows + '；聲音分頁標籤數字=' + D.tabN);
  ok('songs.json 每首歌都有整首歌項目', D.songItems === songKeys.length && songKeys.length === 76, D);
  ok('左欄行數＝整首歌數＋不在 songs.json 的題庫音檔數＋inbox 新上傳音檔數', D.rows === D.songItems + D.nonSongFiles + D.inboxFiles, D);
  ok('分頁標籤聲音數字＝左欄行數', D.tabN === D.rows, D);
  ok('屬於歌的題目不再單獨列在左欄', D.bankInRows === 0, D);
  // 左欄第一層＝玩法（名稱第三段）
  const G = await p.evaluate(() => {
    const heads = [...document.querySelectorAll('#list .sec-h')].filter((h) => (h.dataset.sec || '').startsWith('audio:aud:'));
    return { names: heads.map((h) => h.querySelector('.nm').textContent), cnts: heads.map((h) => +h.querySelector('.cnt').textContent.match(/\d+/)[0]), tip: (document.querySelector('#lbar .tip') || {}).textContent || '' };
  });
  const ORD = ['空耳', '猜主題曲', '歌詞填空', '猜歌手', '猜歌名', '素材'], ix = (n) => (ORD.indexOf(n) < 0 ? 99 : ORD.indexOf(n));
  ok('分組名稱都是玩法、順序為 空耳→猜主題曲→歌詞填空→猜歌手→猜歌名→素材→其他', G.names.length >= 2 && G.names.every((n, i) => i === 0 || ix(G.names[i - 1]) <= ix(n)) && G.names.some((n) => ORD.includes(n)), G.names);
  ok('各組行數加總＝左欄行數', G.cnts.reduce((a, b) => a + b, 0) === D.rows, [G.cnts, D.rows]);
  ok('左上說明字「依玩法（名稱第三段）分組，一首歌一行」', /依玩法（名稱第三段）分組，一首歌一行/.test(G.tip), G.tip);
  const chg = await p.evaluate(() => { const r = document.querySelector('#list .item.aud'); const it = ED.items.find((x) => x.uid === r.dataset.uid); return { uid: it.uid, cur: ED.audioInfo([it]).parts[2] || '素材' }; });
  await p.evaluate((u) => ED.open(u), chg.uid); await sleep(700);
  const to = chg.cur === '素材' ? '歌詞填空' : '素材';
  await p.fill('[data-nm="2"]', to); await sleep(600);
  await expandAll(); await sleep(400);
  const G2 = await p.evaluate((u) => { const r = document.querySelector(`#list .item.aud[data-uid="${u}"]`); let h = r; while (h && !(h.classList && h.classList.contains('sec-h'))) h = h.previousElementSibling; return h ? h.querySelector('.nm').textContent : null; }, chg.uid);
  ok('改名稱第三段後該行立即換到新組', G2 === to, [chg.cur, to, G2]);
  await p.evaluate(() => { ED.draft = {}; ED.saveDraft(true); }); await p.evaluate(() => ED.renderList());
  ok('行數比合併前少', D.rows < D.before, D);

  // 龍捲風只有一行
  const torn = await p.evaluate((f) => { const it = ED.items.find((x) => x.file === f); const rows = [...document.querySelectorAll('#list .item.aud')]; const mine = rows.filter((r) => r.dataset.uid === it.uid); const clips = rows.filter((r) => /龍捲風/.test(r.textContent)); return { mine: mine.length, clips: clips.length, txt: mine[0] && mine[0].textContent, done: it.done }; }, TORN);
  ok('〈龍捲風〉左欄只有一行', torn.mine === 1 && torn.clips === 1, torn);
  ok('列上顯示 6 題', /6 題/.test(torn.txt || ''), torn);
  await shot('01_左欄');
  // 題號 ksong-001／070 沒有單獨列
  const single = await p.evaluate(() => ['ksong-001', 'ksong-070', 'ksong-072'].map((id) => { const it = ED.items.find((x) => x.id === id); return !!document.querySelector(`#list [data-uid="${it.uid}"]`); }));
  ok('龍捲風的題號 ksong-001／070／072 不單獨列出', single.every((v) => !v), single);

  // 動畫題仍一音檔一行
  const an = await p.evaluate(() => { const items = ED.items.filter((x) => x.tab === 'audio' && x.src === 'bank' && /^anime-/.test(x.id)); const files = new Set(items.map((x) => x.file)); const shown = items.filter((x) => document.querySelector(`#list [data-uid="${x.uid}"]`)); const rowsFiles = new Set(shown.map((x) => x.file)); const rowsN = [...document.querySelectorAll('#list .item.aud')].filter((r) => { const i = ED.items.find((x) => x.uid === r.dataset.uid); return i && /^anime-/.test(i.id || ''); }).length; return { items: items.length, files: files.size, rowsN, owned: items.filter((x) => ED.songOf()[x.id]).length }; });
  ok('動畫題（anime-*）仍是一個音檔一行', an.items > 0 && an.owned === 0 && an.rowsN === an.files, an);

  // 點龍捲風
  await p.evaluate((f) => document.querySelector(`#list .item.aud[data-uid="${ED.items.find((x) => x.file === f).uid}"]`).click(), TORN); await sleep(1200);
  const c = await p.evaluate(() => ({ src: document.querySelector('#m-el').getAttribute('src'), head: document.querySelector('#stage .mhd').textContent, segs: ED.state.segments.map((s) => [s.start, s.end, s.part]), card: [...document.querySelectorAll('#segs .srow.aud .sl .t')].map((t) => t.textContent), nm: [...document.querySelectorAll('[data-nm]')].map((x) => x.value), qs: [...document.querySelectorAll('[data-sib]')].map((x) => x.dataset.sib), dur: document.querySelector('#m-time').textContent, rule: (document.querySelector('.sibs') || {}).textContent }));
  ok('中欄載入原始整首檔', c.src === TORN && /完整音軌/.test(c.head), c);
  ok('片段卡是整首時間位置（140–150 秒＝2:20–2:30）', JSON.stringify(c.segs) === JSON.stringify([[140, 150, '副歌']]) && /2:20/.test(c.card[0]) && /2:30/.test(c.card[0]), c);
  ok('名稱三格初值：周杰倫／龍捲風／素材', c.nm.join('/') === '周杰倫/龍捲風/素材', c.nm);
  ok('題號清單在片段卡下方：6 題', c.qs.join(',') === 'ksong-001,ksong-002,ksong-003,ksong-070,ksong-071,ksong-072' && /這首歌底下共有 6 題/.test(c.rule), c);
  ok('單段：段落副歌、性質素材（停用）', await p.evaluate(() => /素材/.test(document.querySelector('[data-nat]').textContent) && document.querySelector('[data-nat]').classList.contains('off') && document.querySelector('[data-part]').textContent.startsWith('副歌')));
  ok('題號清單在片段卡之後', await p.evaluate(() => { const a = document.querySelector('#segs .srow.aud'), s = document.querySelector('#segs .sibs'); return !!(a.compareDocumentPosition(s) & Node.DOCUMENT_POSITION_FOLLOWING); }));
  await shot('02_龍捲風整首');
  // 點單題檢視 → 回到整首歌
  await p.click('[data-sib="ksong-070"]'); await sleep(900);
  const one = await p.evaluate(() => ({ id: ED.cur.id, back: !!document.querySelector('[data-toprim]'), txt: document.querySelector('[data-toprim]') && document.querySelector('[data-toprim]').textContent, left: document.querySelectorAll('#list .item.aud.on').length }));
  ok('點題號可單獨檢視該題，左欄仍標示這首歌', one.id === 'ksong-070' && one.back && one.txt === '回到整首歌' && one.left === 1, one);
  await p.click('[data-toprim]'); await sleep(800);
  ok('回到整首歌', await p.evaluate((f) => ED.cur.file === f, TORN));

  // 兩段 + 名稱 → 匯出
  await p.click('#m-add'); await sleep(500);
  await p.evaluate(() => { ED.state.segments[1].start = 30; ED.state.segments[1].end = 40; ED.changed(); ED.open(ED.cur.uid); }); await sleep(800);
  await p.fill('[data-nm="2"]', '猜歌名'); await sleep(300);
  await shot('03_兩段加名稱');
  const exp = async () => { await p.click('#copy'); await sleep(500); const t = await p.evaluate(() => document.querySelector('#out').value); await p.click('#close'); return t; };
  const t = await exp();
  const line = t.split('\n').find((l) => l.includes(TORN)) || '';
  ok('匯出：以 file（整首檔路徑）為 key，含 nature、answer、segments 與 name 行', /"nature":"題目"/.test(line) && /"nature":"答案"/.test(line) && line.includes('"answer":"周杰倫〈龍捲風〉"') && line.includes('"name":"周杰倫/龍捲風/猜歌名"') && line.includes('"type":"audio"'), line);
  console.log('  匯出：' + line);
  ok('匯出的 segments 時間在整首時間（含 140–150）', line.includes('"start":140,"end":150'), line);
  // 暫存規則：已出題歌 doneAt（暫存比題庫更新時間舊就清掉）
  const dn = await p.evaluate((f) => { const it = ED.items.find((x) => x.file === f); return { doneAt: it.doneAt, uid: it.uid }; }, TORN);
  ok('歌曲項目保有 doneAt（沿用已出題歌暫存清除規則）', dn.doneAt > 0, dn);
  await p.evaluate(() => { ED.draft = {}; ED.saveDraft(true); });

  // 從 ?open=ksong-070 進來會打開整首歌
  await p.goto(BASE + 'editor.html?open=ksong-070'); await p.waitForFunction(() => window.ED && ED.cur, null, { timeout: 60000 }); await sleep(1200);
  ok('?open=ksong-070 打開整首歌', await p.evaluate((f) => ED.cur && ED.cur.file === f, TORN));

  ok('console 無錯誤', errs.length === 0, errs.slice(0, 5));
  await b.close();
  console.log(bad ? `\n${bad} 項失敗` : '\n全部通過');
  process.exit(bad ? 1 : 0);
})();
