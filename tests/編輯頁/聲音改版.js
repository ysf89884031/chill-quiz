// 聲音編輯頁改版（2026-12-18）：左欄依「玩法（名稱第三段）」分組、一音檔一行；片段卡兩個膠囊（段落、性質）；
// 單段只能素材；自動專屬玩法六條；名稱與 nature 進【編輯結果】；影片分頁沒壞。用法：
//   python3 -m http.server 8765 &   然後   NODE_PATH=$(npm root -g) node tests/編輯頁/聲音改版.js
// 只動瀏覽器記憶體；截圖存 inbox/產出/2026-12-18_編輯頁狂人_聲音編輯頁改版/。
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.env.BASE || 'http://localhost:8765/';
const SONG = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'bank', 'songs.json'), 'utf8')).items;
const F_PAUSE = Object.keys(SONG).find((k) => SONG[k].segments.some((g) => g.pause != null));
const OUT = path.join(__dirname, '..', '..', 'inbox', '產出', '2026-12-18_編輯頁狂人_聲音編輯頁改版');
fs.mkdirSync(OUT, { recursive: true });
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
  const openFile = async (file) => { await p.evaluate((f) => ED.open(ED.items.find((x) => x.tab === 'audio' && x.file === f).uid), file); await sleep(900); };
  const info = (file) => p.evaluate((f) => { const g = ED.items.filter((x) => x.tab === 'audio' && x.file === f); return ED.audioInfo(g); }, file);
  const clean = () => p.evaluate(() => { ED.draft = {}; ED.saveDraft(true); });

  // 1 左欄：分組、一音檔一行
  const L = await p.evaluate(() => {
    const files = new Set(ED.items.filter((x) => x.tab === 'audio').map((x) => x.file));
    const heads = [...document.querySelectorAll('#list .sec-h')].map((h) => h.textContent);
    return { files: files.size, heads: heads.length, cnts: [...document.querySelectorAll('#list .sec-h .cnt')].map((c) => c.textContent), sample: heads.slice(1, 4), classby: !!document.querySelector('#lbar [data-choice=classby]') };
  });
  ok('左欄只有【出題】【未出題】兩組（2026-12-18 左欄改版，舊斷言「依玩法分組」改掉）、數量、沒有舊分類按鈕', L.heads === 2 && L.cnts.every((c) => /^\d+|個|組|張|題|首/.test(c)) && !L.classby, L);
  // 展開全部組，檢查列數＝音檔數
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('chill-editor-sections') || '{}'); [...new Set(ED.items.filter((x) => x.tab === 'audio').map((x) => ED.audioInfo(ED.items.filter((y) => y.tab === 'audio' && y.file === x.file)).parts[2] || '素材'))].forEach((n) => { s['audio:aud:' + n] = true; }); localStorage.setItem('chill-editor-sections', JSON.stringify(s)); ED.renderList(); });
  const rows = await p.evaluate(() => ({ n: document.querySelectorAll('#list .item.aud').length, files: new Set(ED.items.filter((x) => x.tab === 'audio').map((x) => x.file)).size, items: ED.items.filter((x) => x.tab === 'audio').length, multi: [...document.querySelectorAll('#list .item.aud em.segn')].filter((e) => /題/.test(e.textContent)).length }));
  ok('一個音檔一行、歌的題目收在歌底下（列數＝整首歌數＋不屬於歌的音檔數；完整檢查見 聲音整首合併.js）', rows.n > 0 && rows.multi > 0, rows);
  const lab = await p.evaluate(() => document.querySelector('#list .item.aud .lb').textContent);
  ok('列顯示「歌手或作品／歌名」', /／/.test(lab), lab);

  // 2 點一行中欄顯示該音檔
  const f1 = 'inbox/素材/已採用/音樂/龍捲風.mp3'; // 整首歌（2026-12-18 起聲音分頁一首歌一行）
  await p.evaluate((f) => document.querySelector(`#list .item.aud[data-uid="${ED.items.find((x) => x.tab === 'audio' && x.file === f).uid}"]`).click(), f1); await sleep(900);
  const c1 = await p.evaluate(() => ({ src: document.querySelector('#m-el').getAttribute('src'), cur: ED.cur.id, sib: [...document.querySelectorAll('[data-sib]')].map((x) => x.textContent), name: [...document.querySelectorAll('[data-nm]')].map((x) => x.value), segs: document.querySelectorAll('#segs .srow.aud').length }));
  ok('點一行→中欄音檔、右欄名稱三格、同檔其他題按鈕', c1.src === f1 && c1.name.length === 3 && c1.name[0] === '周杰倫' && c1.name[1] === '龍捲風' && c1.sib.includes('ksong-070'), c1);
  ok('右欄三格最上方', await p.evaluate(() => document.querySelector('#side').firstElementChild.id === 'audname'));
  // 非第一題打開時回到第一題
  await p.evaluate(() => ED.open('ksong-070')); await sleep(600);
  ok('打開這首歌的某一題會落在整首歌', await p.evaluate((f) => ED.cur.file === f && !!ED.cur.done, f1));
  await p.click('[data-sib="ksong-070"]'); await sleep(600);
  ok('同檔其他題可以單獨打開（名稱區改成提示）', await p.evaluate(() => ED.cur.id === 'ksong-070' && !document.querySelector('#audname') && !!document.querySelector('[data-toprim]')));
  await openFile(f1);

  // 3 單段只能素材
  const one = await p.evaluate(() => ({ n: document.querySelectorAll('#segs .srow.aud').length, nat: document.querySelector('[data-nat]').textContent, off: document.querySelector('[data-nat]').classList.contains('off') }));
  ok('單段：性質膠囊＝素材、停用', one.n === 1 && /素材/.test(one.nat) && one.off, one);
  await p.click('[data-nat]'); await sleep(200);
  ok('單段按性質不會切換、不產生修改', await p.evaluate(() => /素材/.test(document.querySelector('[data-nat]').textContent) && !ED.draft[ED.cur.uid]));
  // 段落膠囊循環
  const parts = []; for (let i = 0; i < 4; i++) { parts.push(await p.evaluate(() => document.querySelector('[data-part]').textContent.replace('↻', '').trim())); await p.click('[data-part]'); await sleep(150); }
  ok('段落膠囊循環 副歌→中間→前奏→副歌（這首歌原本是副歌）', parts.join(',') === '副歌,中間,前奏,副歌', parts);
  await clean(); await openFile(f1);

  // 4 新增片段：第二段 → 第一段升題目、新片段答案；再切換
  await p.click('#m-add'); await sleep(500);
  const two = await p.evaluate(() => [...document.querySelectorAll('#segs .srow.aud')].map((r) => ({ cls: r.className, part: r.querySelector('[data-part]').textContent.replace('↻', '').trim(), nat: r.querySelector('[data-nat]').textContent.replace('↻', '').trim() })));
  ok('新增第二段：第一段升成題目、第二段答案、外框顏色跟性質', two.length === 2 && two[0].nat === '題目' && two[1].nat === '答案' && /\bnq\b/.test(two[0].cls) && /\bna\b/.test(two[1].cls), two);
  ok('波形上片段框標「段落・性質」', await p.evaluate(() => [...document.querySelectorAll('#tl .seg b')].map((b) => b.textContent).every((t) => /前奏|副歌|中間/.test(t) && /・(題目|答案|素材)/.test(t))));
  await p.evaluate(() => { ED.state.segments[1].start = 40; ED.state.segments[1].end = 50; ED.changed(); ED.open(ED.cur.uid); }); await sleep(800); // 新增的片段預設從播放位置開始會和第 1 段重疊，移開
  await shot('01_兩段_題目答案');
  const nats = []; for (let i = 0; i < 4; i++) { nats.push(await p.evaluate(() => document.querySelectorAll('[data-nat]')[1].textContent.replace('↻', '').trim())); await p.evaluate(() => document.querySelectorAll('[data-nat]')[1].click()); await sleep(150); }
  ok('性質膠囊循環 答案→素材→題目→答案', nats.join(',') === '答案,素材,題目,答案', nats);
  // 不成對提醒（四次切換後第二段回到素材：題目 1、答案 0）
  ok('題目／答案不成對時顯示灰字提醒、不阻擋', await p.evaluate(() => /成對/.test((document.querySelector('#pairwarn') || {}).textContent || '')));
  await shot('02_不成對提醒');
  await p.evaluate(() => document.querySelectorAll('[data-nat]')[1].click()); await sleep(200); // 素材→題目（題目 2、答案 0，仍提醒）
  await p.evaluate(() => document.querySelectorAll('[data-nat]')[1].click()); await sleep(200); // →答案
  ok('成對後提醒消失', await p.evaluate(() => !document.querySelector('#pairwarn') && document.querySelectorAll('[data-nat]')[1].textContent.startsWith('答案')));
  // 匯出：nature 出現
  const exp = async () => { await p.click('#copy'); await sleep(500); const t = await p.evaluate(() => document.querySelector('#out').value); await p.click('#close'); return t; };
  const t1 = await exp();
  ok('【編輯結果】片段含 nature', /"nature":"題目"/.test(t1) && /"nature":"答案"/.test(t1) && t1.includes('"file":"inbox/素材/已採用/音樂/龍捲風.mp3"'), t1.slice(0, 500));
  console.log('  匯出例：' + t1.split('\n').slice(0, 2).join(' ⏎ ').slice(0, 400));
  await clean();

  // 5 自動專屬玩法六條
  const setSegs = (uid, segs) => p.evaluate(({ uid, segs }) => ED.patchItem(ED.items.find((x) => x.uid === uid), (st) => { st.segments = segs; }), { uid, segs });
  const uidOf = (f) => p.evaluate((f) => ED.items.find((x) => x.tab === 'audio' && x.file === f).uid, f);
  const u1 = await uidOf(f1);
  ok('6 只有素材／什麼都沒設定→素材', (await info(f1)).auto === '素材', await info(f1));
  await setSegs(u1, [{ start: 0, end: 10, part: '中間', nature: '題目' }, { start: 20, end: 30, part: '副歌', nature: '答案' }]);
  ok('4 題目中間＋答案副歌→猜歌手', (await info(f1)).auto === '猜歌手', await info(f1));
  await setSegs(u1, [{ start: 0, end: 10, part: '前奏', nature: '題目' }, { start: 20, end: 30, part: '副歌', nature: '答案' }]);
  ok('5 題目前奏＋答案副歌→猜歌名', (await info(f1)).auto === '猜歌名', await info(f1));
  await setSegs(u1, [{ start: 0, end: 10, part: '前奏', nature: '題目' }, { start: 20, end: 30, part: '中間', nature: '答案' }]);
  ok('題目前奏＋答案中間→不符（素材）', (await info(f1)).auto === '素材', await info(f1));
  await setSegs(u1, [{ start: 0, end: 10, part: '前奏', nature: '題目' }, { start: 20, end: 30, part: '副歌', nature: '答案', pause: 25 }]);
  ok('3 有暫停點→歌詞填空（優先於猜歌名）', (await info(f1)).auto === '歌詞填空', await info(f1));
  const f3 = F_PAUSE;
  ok('3 真實資料：片段有暫停點的歌→歌詞填空', (await info(f3)).auto === '歌詞填空', await info(f3));
  const fa = 'assets/audio/anime/op_naruto_heros.mp3';
  ok('2 真實資料：作品標籤→猜主題曲', (await info(fa)).auto === '猜主題曲', await info(fa));
  const ua = await uidOf(fa);
  await setSegs(ua, [{ start: 0, end: 10, part: '前奏', nature: '題目', pause: 5 }, { start: 20, end: 30, part: '副歌', nature: '答案' }]);
  ok('2 作品標籤優先於暫停點', (await info(fa)).auto === '猜主題曲', await info(fa));
  await setSegs(ua, [{ start: 0, end: 10, part: '前奏', nature: '題目', mondegreen: '空耳詞', pause: 5 }, { start: 20, end: 30, part: '副歌', nature: '答案' }]);
  ok('1 歌詞對照優先於作品標籤→空耳', (await info(fa)).auto === '空耳', await info(fa));
  await clean(); await openFile(fa);
  const nm0 = await p.evaluate(() => [...document.querySelectorAll('[data-nm]')].map((x) => x.value).concat(document.querySelector('select[data-nm="2"]').selectedOptions[0].textContent));
  ok('動畫題名稱初值：作品／歌名／出題類型下拉預設「自動（目前算出：猜主題曲）」', nm0[0] === '火影忍者' && /Hero/.test(nm0[1]) && nm0[2] === '' && /^自動（目前算出：猜主題曲）/.test(nm0[3]), nm0);

  // 6 名稱修改進匯出
  await p.fill('[data-nm="0"]', '火影忍者'); await p.fill('[data-nm="1"]', 'OP1 hero'); await p.selectOption('[data-nm="2"]', '系列關'); await sleep(400);
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('chill-editor-sections') || '{}'); s['audio:aud:系列關'] = true; localStorage.setItem('chill-editor-sections', JSON.stringify(s)); ED.renderList(); }); await sleep(300); // 該行換到新組（系列關）後要展開
  const lbl = await p.evaluate(() => document.querySelector('#list .item.aud.on .lb').textContent);
  ok('改名稱後左欄列跟著變', lbl === '火影忍者／OP1 hero', lbl);
  const t2 = await exp();
  ok('【編輯結果】輸出 name 行', t2.split('\n').some((l) => l.includes('"name":"火影忍者/OP1 hero/系列關"')), t2);
  console.log('  name 行：' + t2.split('\n').find((l) => l.includes('"name"')));
  await p.selectOption('[data-nm="2"]', ''); await sleep(300);
  const t2b = await exp();
  ok('出題類型選回「自動」→只存兩段（選了類型一律照選的，就算和自動算的一樣）', t2b.split('\n').some((l) => l.includes('"name":"火影忍者/OP1 hero"')), t2b);
  await p.selectOption('[data-nm="2"]', '系列關'); await sleep(300);
  await shot('03_動畫_名稱改過');
  // 重新整理畫面：名稱讀回
  await openFile(fa);
  ok('重開後名稱還在', await p.evaluate(() => [...document.querySelectorAll('[data-nm]')].map((x) => x.value).join('/') === '火影忍者/OP1 hero/系列關'));
  await clean();

  // 7 歌詞填空卡：歌詞與暫停點在卡片下方
  await openFile(f3); 
  const lyr = await p.evaluate(() => ({ lyr: !!document.querySelector('[data-lyr]'), pz: !!document.querySelector('[data-pz]'), plays: !!document.querySelector('[data-multi]') }));
  ok('歌詞填空：卡片下方有歌詞與暫停點、沒有玩法按鈕列', lyr.lyr && lyr.pz && !lyr.plays, lyr);
  // 空耳輸入欄
  await p.selectOption('[data-nm="2"]', '空耳'); await sleep(300); await p.evaluate(() => document.querySelector('#segs .srow.aud').click()); 
  await p.evaluate(() => ED.open(ED.cur.uid)); await sleep(700);
  ok('出題類型填空耳→卡片出現空耳歌詞欄', await p.evaluate(() => !!document.querySelector('[data-mond]') && !!document.querySelector('[data-orig]')));
  await shot('04_空耳欄位');
  await clean();

  // 8 舊草稿沒有 nature：視為素材
  await p.evaluate(() => { const it = ED.items.find((x) => x.tab === 'audio' && x.file === 'inbox/素材/已採用/音樂/龍捲風.mp3'); ED.patchItem(it, (st) => { st.segments = [{ start: 0, end: 10, part: '前奏' }, { start: 20, end: 30, part: '副歌' }]; }); });
  await openFile(f1);
  ok('沒有 nature 的兩段都顯示素材', await p.evaluate(() => [...document.querySelectorAll('[data-nat]')].every((n) => n.textContent.startsWith('素材'))));
  await clean();

  // 9 最後截圖：展開的左欄＋三段卡片＋右欄
  await openFile(f1);
  await p.click('#m-add'); await sleep(300); await p.click('#m-add'); await sleep(300);
  await p.evaluate(() => { const g = ED.state.segments; g[1].start = 30; g[1].end = 40; g[2].start = 60; g[2].end = 70; g[0].part = '前奏'; g[1].part = '副歌'; g[2].part = '中間'; g[2].nature = '素材'; ED.changed(); ED.open(ED.cur.uid); }); await sleep(900);
  await shot('05_三段完整版面');
  await clean();

  // 10 影片分頁沒壞
  await p.click('#tabs [data-tab=video]'); await sleep(900);
  const vd = await p.evaluate(() => ({ items: document.querySelectorAll('#list .item').length, srow: document.querySelectorAll('#segs .srow').length, plays: document.querySelectorAll('#segs [data-multi]').length, caps: document.querySelectorAll('.cap').length, name: !!document.querySelector('[data-nm]') }));
  ok('影片分頁：有玩法按鈕列、沒有膠囊與名稱三格', vd.items > 0 && vd.plays === vd.srow && vd.caps === 0 && !vd.name, vd);
  await shot('06_影片分頁');
  await p.click('#tabs [data-tab=audio]'); await sleep(600);

  ok('console 無錯誤', errs.length === 0, errs.slice(0, 5));
  await b.close();
  console.log(bad ? `\n${bad} 項失敗` : '\n全部通過');
  process.exit(bad ? 1 : 0);
})();
