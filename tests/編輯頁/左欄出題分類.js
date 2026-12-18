// 編輯頁左欄改版（2026-12-18）：圖片、聲音左欄改成【出題】【未出題】；聲音右欄「整首是素材」；系列關卡移到整關試播底下
// 用法：python3 -m http.server 8941 &   然後   PORT=8941 NODE_PATH=$(npm root -g) node tests/編輯頁/左欄出題分類.js
// 截圖存 inbox/產出/2026-12-18_編輯頁狂人_左欄出題分類/。只動瀏覽器記憶體。
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.env.BASE || `http://localhost:${process.env.PORT || 8941}/`;
const OUT = path.join(__dirname, '..', '..', 'inbox', '產出', '2026-12-18_編輯頁狂人_左欄出題分類');
fs.mkdirSync(OUT, { recursive: true });
const OUT2 = path.join(__dirname, '..', '..', 'inbox', '產出', '2026-12-18_編輯頁狂人_小修正'); fs.mkdirSync(OUT2, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0; const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : ' ' + JSON.stringify(x))); if (!c) bad++; };
(async () => {
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 1600, height: 1300 }, deviceScaleFactor: 1 }), p = await ctx.newPage();
  const errs = [];
  p.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  const load = async (q) => { await p.goto(BASE + 'editor.html' + (q || '')); await p.waitForFunction(() => window.ED && ED.items && ED.items.length > 100 && ED.rounds && ED.audioInfo && ED.imgList && ED.mr, null, { timeout: 60000 }); await sleep(1500); };
  const shot = async (n) => { await sleep(600); await p.screenshot({ path: path.join(/^小修正/.test(n) ? OUT2 : OUT, n + '.png') }); };
  const secs = (v) => p.evaluate((v) => { localStorage.setItem('chill-editor-sections', JSON.stringify(v)); ED.renderList(); }, v);
  await load();

  /* ===== 圖片 ===== */
  await p.click('#tabs [data-tab=image]'); await sleep(800);
  await p.evaluate(() => { localStorage.setItem('chill-editor-sections', JSON.stringify({ 'img2:t:出題': true, 'img2:t:未出題': true, 'img2:s:出題|人物': true, 'img2:s:未出題|人物': true, 'img2:s:出題|場景': true, 'img2:s:未出題|商標': false })); ED.renderList(); });
  await sleep(500);
  const I = await p.evaluate(() => {
    const heads = [...document.querySelectorAll('#list .sec-h')].map((h) => ({ id: h.dataset.sec, nm: h.querySelector('.nm').textContent, n: +h.querySelector('.cnt').textContent }));
    const rows = [...document.querySelectorAll('#list .i2row:not(.i2prod) .lb')].map((l) => l.firstChild.textContent);
    return { heads, rows, sum: document.querySelector('#list .lsum').textContent };
  });
  const top = I.heads.filter((h) => /^img2:t:/.test(h.id)), sub = I.heads.filter((h) => /^img2:s:/.test(h.id));
  console.log('  ', I.sum, JSON.stringify(top), JSON.stringify(sub.map((h) => h.id + '=' + h.n)));
  ok('圖片最上層只有 出題、未出題', top.map((h) => h.nm).join() === '出題,未出題', top);
  ok('第二層只有 人物／場景／LOGO 商標／其他', sub.length >= 3 && sub.every((h) => ['人物', '場景', 'LOGO 商標', '其他'].includes(h.nm)), sub);
  ok('第二層加總＝最上層', sub.reduce((a, h) => a + h.n, 0) === top.reduce((a, h) => a + h.n, 0), [sub, top]);
  ok('摘要有「出題 N・未出題 M」', /出題 \d+・未出題 \d+/.test(I.sum), I.sum);
  ok('名稱格式「作品｜名稱」或「作品｜名稱｜展示方式」', I.rows.length > 0 && I.rows.every((t) => /^[^｜]+｜[^｜]+(｜(放大拉遠|馬賽克|遮罩|轉向))?$/.test(t)), I.rows.filter((t) => !/^[^｜]+｜[^｜]+(｜(放大拉遠|馬賽克|遮罩|轉向))?$/.test(t)).slice(0, 5));
  ok('有三段式名稱的列', I.rows.some((t) => t.split('｜').length === 3), I.rows.slice(0, 5));
  const nOut = +I.sum.match(/出題 (\d+)/)[1], nUn = +I.sum.match(/未出題 (\d+)/)[1];
  console.log(`  圖片實測：出題 ${nOut}、未出題 ${nUn}`);
  ok('出題數＝最上層出題標題數字', top[0].n === nOut && top[1].n === nUn, [top, nOut, nUn]);
  // 展開預設：第二層預設收合（清掉記憶、重畫）
  await secs({}); await sleep(300);
  const D0 = await p.evaluate(() => ({ t: [...document.querySelectorAll('#list .sec-h')].filter((h) => /img2:t:/.test(h.dataset.sec)).map((h) => h.querySelector('.ar').textContent), s: [...document.querySelectorAll('#list .sec-h')].filter((h) => /img2:s:/.test(h.dataset.sec)).map((h) => h.querySelector('.ar').textContent) }));
  ok('預設最上層展開、第二層收合', D0.t.every((a) => a === '▾') && D0.s.length && D0.s.every((a) => a === '▸'), D0);
  // 找一張沒鎖、未出題的有 mid 卡，勾「允許單獨出題」→ 移到出題；取消 → 回未出題
  const pick = await p.evaluate(() => {
    const x = ED.items.find((y) => y.tab === 'image' && y.element && y.raw && y.raw.mid && !ED.mr.matState(y.raw.mid).solo && !ED.mr.matLock(y.raw.mid) && !ED.mr.matApproved(y.raw.mid) && ED.stateOf(y).status !== 'off');
    return x ? { uid: x.uid, mid: x.raw.mid } : null;
  });
  ok('找得到可試的未出題卡', !!pick, pick);
  const pos = (uid) => p.evaluate((uid) => { const r = document.querySelector(`#list [data-uid="${uid}"]`); if (!r) return null; let h = r.previousElementSibling; while (h && !(h.classList.contains('sec-h') && /img2:t:/.test(h.dataset.sec))) h = h.previousElementSibling; return h ? h.querySelector('.nm').textContent : null; }, uid);
  await p.evaluate((u) => ED.open(u), pick.uid); await sleep(800);
  ok('開卡後在「未出題」', (await pos(pick.uid)) === '未出題', await pos(pick.uid));
  await p.evaluate(() => document.querySelector('#i2-approve [data-mat=solo]').click()); await sleep(600);
  ok('勾「允許單獨出題」後換到「出題」', (await pos(pick.uid)) === '出題', await pos(pick.uid));
  const s2 = await p.evaluate(() => document.querySelector('#list .lsum').textContent);
  ok('摘要數字跟著變', +s2.match(/出題 (\d+)/)[1] === nOut + 1, s2);
  await p.evaluate(() => document.querySelector('#i2-approve [data-mat=solo]').click()); await sleep(600);
  ok('取消後回到「未出題」', (await pos(pick.uid)) === '未出題', await pos(pick.uid));
  // 只勾插圖＝未出題
  await p.evaluate(() => document.querySelector('#i2-approve [data-mat=illus]').click()); await sleep(600);
  ok('只勾插圖仍是「未出題」', (await pos(pick.uid)) === '未出題', await pos(pick.uid));
  await p.evaluate(() => document.querySelector('#i2-approve [data-mat=illus]').click()); await sleep(400);
  // 截圖：出題、未出題展開（第二層全展開）
  await p.evaluate(() => { const s = {}; ['出題', '未出題'].forEach((t) => { s['img2:t:' + t] = true; ['人物', '場景', 'LOGO 商標', '其他'].forEach((k) => { s['img2:s:' + t + '|' + k] = k === '人物' || k === 'LOGO 商標'; }); }); localStorage.setItem('chill-editor-sections', JSON.stringify(s)); ED.renderList(); });
  await shot('1_圖片左欄');

  /* ===== 聲音 ===== */
  await p.click('#tabs [data-tab=audio]'); await sleep(900);
  await secs({});
  const A = await p.evaluate(() => {
    const heads = [...document.querySelectorAll('#list .sec-h')].filter((h) => /audio:aud2:/.test(h.dataset.sec)).map((h) => ({ nm: h.querySelector('.nm').textContent, n: +h.querySelector('.cnt').textContent.match(/\d+/)[0] }));
    const uids = [...document.querySelectorAll('#list .item.aud')].map((r) => r.dataset.uid);
    const all = ED.items.filter((x) => x.tab === 'audio' && !(x.src === 'bank' && ED.songOf()[x.id]));
    const files = new Set(all.map((x) => x.file || x.uid));
    const info = [...files].map((f) => { const g = all.filter((x) => (x.file || x.uid) === f); return { g, inf: ED.audioInfo(g) }; });
    const zero = info.filter((r) => r.g[0].done && r.g[0].done.length && r.inf.segN === 0 && !r.g.some((x) => ED.stateOf(x).wholeMat)).map((r) => `${r.inf.parts[0]}／${r.inf.parts[1]}（${r.g[0].done.length} 題）`);
    return { heads, uids, dup: uids.length - new Set(uids).size, files: files.size, out: info.filter((r) => r.inf.segN >= 1).length, zero, tip: document.querySelector('#lbar .tip').textContent, newSec: !!document.querySelector('#list [data-sec="audio:new"]'), playSecs: [...document.querySelectorAll('#list .sec-h .nm')].map((n) => n.textContent) };
  });
  console.log('  聲音：', JSON.stringify(A.heads), '檔數', A.files, '0 段有題號：', A.zero.length, A.zero.join('、'));
  ok('聲音只有 出題、未出題 兩組', A.heads.map((h) => h.nm).join() === '出題,未出題', A.heads);
  ok('沒有重複列', A.dup === 0 && A.uids.length === A.files, [A.dup, A.uids.length, A.files]);
  ok('兩組加總＝一首一行', A.heads[0].n + A.heads[1].n === A.files, A);
  ok('出題數＝有剪片段的歌數', A.heads[0].n === A.out, [A.heads[0].n, A.out]);
  ok('沒有「新上傳」分區、沒有玩法分組', !A.newSec && !A.playSecs.some((n) => /空耳|猜主題曲|歌詞填空|素材$/.test(n)), A.playSecs);
  ok('說明文字符合新分法', /出題/.test(A.tip) && /未出題/.test(A.tip), A.tip);
  // 找一首未出題的歌，勾整首是素材
  const su = await p.evaluate(() => { const r = [...document.querySelectorAll('#list .item.aud')].find((e) => /^0 段/.test(e.querySelector('.segn').textContent)); return r ? r.dataset.uid : null; });
  ok('找得到未出題的歌', !!su, su);
  const apos = (uid) => p.evaluate((uid) => { const r = document.querySelector(`#list [data-uid="${uid}"]`); if (!r) return null; let h = r.previousElementSibling; while (h && !(h.classList.contains('sec-h') && /aud2:/.test(h.dataset.sec))) h = h.previousElementSibling; return h ? h.querySelector('.nm').textContent : null; }, su);
  await p.evaluate((u) => ED.open(u), su); await sleep(900);
  ok('開歌後在「未出題」', (await apos()) === '未出題', await apos());
  await p.evaluate(() => document.querySelector('[data-whole]').click()); await sleep(600);
  ok('勾「整首是素材」後換到「出題」', (await apos()) === '出題', await apos());
  const txt = await p.evaluate(() => { const t = document.querySelector('#copy'); return ED.exportableKeys().length; });
  ok('勾了會進待送出', txt >= 1, txt);
  await shot('3_聲音右欄整首是素材');
  const out = await p.evaluate((u) => { const k = ED.draft[u]; return JSON.stringify(k); }, su);
  const exported = await p.evaluate(async () => { let t = ''; const w = navigator.clipboard; try { Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (x) => { t = x; } }, configurable: true }); } catch (e) { /* 略過 */ } document.querySelector('#copy').click(); await new Promise((r) => setTimeout(r, 400)); const ta = document.querySelector('#out'); return t || (ta && ta.value) || ''; });
  console.log('  匯出文字：\n' + exported.split('\n').filter((l) => /wholeMat/.test(l)).join('\n'));
  ok('匯出文字含 wholeMat', /"wholeMat":true/.test(exported), exported.slice(0, 300));
  await p.evaluate(() => { const c = document.querySelector('#close'); if (c && !document.querySelector('#modal').hidden) c.click(); });
  // 取消勾選：回未出題、草稿清掉
  await p.evaluate(() => document.querySelector('[data-whole]').click()); await sleep(600);
  ok('取消後回「未出題」且草稿清掉', (await apos()) === '未出題' && !(await p.evaluate((u) => ED.draft[u], su)), await apos());
  await p.evaluate(() => document.querySelector('[data-whole]').click()); await sleep(500); // 留著勾選拍截圖
  await secs({ 'audio:aud2:出題': true, 'audio:aud2:未出題': true });
  await shot('2_聲音左欄');
  await p.evaluate(() => document.querySelector('[data-whole]').click()); await sleep(300);

  /* ===== 出題類型下拉 ===== */
  const nu = await p.evaluate(() => { const x = ED.items.find((y) => y.tab === 'audio' && y.src === 'inbox' && !y.done && !ED.draft[y.uid] && ED.items.filter((z) => z.file === y.file).length === 1 && (y.orig.segments || []).length <= 1); return x ? x.uid : null; });
  ok('找得到新上傳音檔', !!nu, nu);
  await p.evaluate((u) => ED.open(u), nu); await sleep(900);
  await p.evaluate(() => { if (!ED.state.segments.length) document.querySelector('#m-add').click(); }); await sleep(400);
  const sel0 = await p.evaluate(() => { const s = document.querySelector('select#audtype'); return s ? { opts: [...s.options].map((o) => o.textContent), val: s.value } : null; });
  ok('下拉有「自動」＋ 9 種類型', !!sel0 && sel0.opts.length === 10 && /^自動/.test(sel0.opts[0]) && sel0.val === '', sel0);
  await shot('6_聲音右欄出題類型下拉');
  await p.selectOption('select#audtype', '猜歌名'); await sleep(500);
  const nm3 = await p.evaluate((u) => ({ name: ED.stateOf(ED.items.find((x) => x.uid === u)).name, nt: ED.stateOf(ED.items.find((x) => x.uid === u)).nameType, inp: document.querySelector('select#audtype').value }), nu);
  ok('選猜歌名後類型＝猜歌名（name 第三段或 nameType）', (/猜歌名$/.test(nm3.name || '') || nm3.nt === '猜歌名') && nm3.inp === '猜歌名', nm3);
  // 小修正（2026-12-18）：未填歌手選類型，name 不能以斜線開頭；左欄不出現「（未命名）／」；老大選的類型不被自動蓋掉
  ok('name 沒有開頭斜線／空白', !/^[\/\s]/.test(nm3.name || ''), nm3);
  await shot('小修正_未填歌手選類型_右欄');
  const lf = await p.evaluate((u) => { ED.renderList(); const r = document.querySelector(`#list [data-uid="${u}"] .lb`); return r ? r.textContent : null; }, nu);
  ok('左欄沒有「（未命名）」', lf != null && !/未命名/.test(lf) && !/^／/.test(lf), lf);
  const hasSinger = await p.evaluate((u) => ED.audioInfo(ED.items.filter((x) => x.file === ED.items.find((y) => y.uid === u).file)).parts[0], nu);
  console.log('  自動歌手或作品=', JSON.stringify(hasSinger), '左欄=', lf);
  await p.evaluate(() => { const l = document.querySelector('#list'); const r = document.querySelector('#list .item.aud.on'); if (r) r.scrollIntoView({ block: 'center' }); }); await sleep(300);
  await shot('小修正_未填歌手選類型_左欄');
  await p.selectOption('select#audtype', '猜歌手'); await sleep(300);
  ok('再選猜歌手＝以選的為準', await p.evaluate(() => document.querySelector('select#audtype').value === '猜歌手' && /猜歌手/.test(ED.audioInfo(ED.items.filter((x) => x.file === ED.cur.file)).parts[2])), 0);
  await p.selectOption('select#audtype', '猜歌名'); await sleep(300);
  await p.evaluate(() => document.querySelector('#m-add').click()); await sleep(400);
  const still = await p.evaluate(() => ({ v: document.querySelector('select#audtype').value, dis: document.querySelector('select#audtype').disabled, n: ED.state.segments.length }));
  ok('再新增一段後類型仍是猜歌名、下拉沒鎖', still.v === '猜歌名' && !still.dis && still.n >= 2, still);
  await p.evaluate(() => { const s = [...document.querySelectorAll('[data-del]')]; s.slice(1).forEach((b) => b.click()); }); await sleep(300);
  const ex3 = await p.evaluate(async () => { let t = ''; Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (x) => { t = x; } }, configurable: true }); document.querySelector('#copy').click(); await new Promise((r) => setTimeout(r, 400)); return t || document.querySelector('#out').value; });
  ok('匯出含出題類型猜歌名（name 第三段或 nameType）', /"name":"[^"]*猜歌名"/.test(ex3) || /"nameType":"猜歌名"/.test(ex3), ex3.slice(0, 400));
  await p.evaluate(() => { const c = document.querySelector('#close'); if (c && !document.querySelector('#modal').hidden) c.click(); });
  await p.selectOption('select#audtype', ''); await sleep(300);
  ok('選回自動後下拉顯示「自動」', await p.evaluate(() => document.querySelector('select#audtype').value === ''), 0);
  ok('選回自動＝第三格留空', await p.evaluate((u) => { const st = ED.stateOf(ED.items.find((x) => x.uid === u)), n = st.name || ''; return (n.split('/').length < 3 || !n.split('/')[2]) && !st.nameType; }, nu), 0);
  await p.evaluate((u) => { delete ED.draft[u]; }, nu);
  // 審查退回修正：沒歌手的新歌，改歌名＋選類型（兩種順序），匯出不能有開頭「/」的 name，要有 nameTitle、nameType
  const expo = () => p.evaluate(async () => { let t = ''; Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (x) => { t = x; } }, configurable: true }); document.querySelector('#copy').click(); await new Promise((r) => setTimeout(r, 400)); const o = t || document.querySelector('#out').value; const c = document.querySelector('#close'); if (c && !document.querySelector('#modal').hidden) c.click(); return o; });
  const stN = () => p.evaluate((u) => { const s = ED.stateOf(ED.items.find((x) => x.uid === u)); return { name: s.name || '', nt: s.nameTitle || '', ny: s.nameType || '' }; }, nu);
  const autoT = await p.evaluate((u) => ED.audioInfo(ED.items.filter((x) => x.file === ED.items.find((y) => y.uid === u).file)).autoTitle, nu);
  for (const order of ['先改歌名再選類型', '先選類型再改歌名']) {
    await p.evaluate((u) => { delete ED.draft[u]; ED.open(u); }, nu); await sleep(800);
    const setT = async () => { await p.selectOption('select#audtype', '猜歌名'); await sleep(300); };
    const setN = async () => { await p.fill('[data-nm="1"]', '我問天'); await p.dispatchEvent('[data-nm="1"]', 'change'); await sleep(300); };
    if (order === '先改歌名再選類型') { await setN(); await setT(); } else { await setT(); await setN(); }
    const S = await stN(), X = await expo();
    ok(order + '：name 空、nameTitle=我問天、nameType=猜歌名', S.name === '' && S.nt === '我問天' && S.ny === '猜歌名', S);
    ok(order + '：匯出沒有開頭「/」的 name，有 nameTitle 與 nameType', !/"name":"\//.test(X) && /"nameTitle":"我問天"/.test(X) && /"nameType":"猜歌名"/.test(X), X.slice(0, 300));
    await p.evaluate((u) => ED.open(u), nu); await sleep(800);
    ok(order + '：左欄顯示歌名、重開後右欄不再顯示「自動推算」', await p.evaluate(() => { ED.renderList(); const r = document.querySelector('#list .item.aud.on .lb'); return !!r && !/未命名|^／/.test(r.textContent) && r.textContent.includes('我問天') && !document.querySelector('#audname h3 .tip'); }), 0);
    if (order === '先改歌名再選類型') { await shot('小修正_未填歌手改歌名選類型_右欄'); }
    await p.fill('[data-nm="1"]', autoT); await p.dispatchEvent('[data-nm="1"]', 'change'); await sleep(300);
    ok(order + '：歌名改回推算值清掉 nameTitle', (await stN()).nt === '', await stN());
    await p.selectOption('select#audtype', ''); await sleep(300);
    const S2 = await stN();
    ok(order + '：選回自動清掉 nameType、沒有 name', S2.ny === '' && S2.name === '', S2);
  }
  // 二審：清空歌手欄不能帶回舊歌手；沒推算歌手時不寫 name，並與重開後畫面一致
  await p.evaluate((u) => { delete ED.draft[u]; ED.open(u); }, nu); await sleep(800);
  const fillN = async (i, v) => { await p.fill(`[data-nm="${i}"]`, v); await p.dispatchEvent(`[data-nm="${i}"]`, 'change'); await sleep(250); };
  await fillN(1, '我問天'); await p.selectOption('select#audtype', '猜歌名'); await sleep(250);
  await fillN(0, '某歌手'); ok('填歌手後 name＝某歌手/我問天/猜歌名', (await stN()).name === '某歌手/我問天/猜歌名', await stN());
  await fillN(0, '');
  const c1 = await stN(), X1 = await expo();
  ok('清空歌手欄：name 空、改記 nameTitle／nameType', c1.name === '' && c1.nt === '我問天' && c1.ny === '猜歌名', c1);
  ok('清空歌手欄：匯出沒有某歌手、沒有開頭「/」的 name', !/某歌手/.test(X1) && !/"name":"\//.test(X1) && /"nameTitle":"我問天"/.test(X1), X1.slice(0, 300));
  await p.evaluate((u) => ED.open(u), nu); await sleep(800);
  ok('重開後歌手欄仍是空的、歌名與類型都在', await p.evaluate(() => document.querySelector('[data-nm="0"]').value === '' && document.querySelector('[data-nm="1"]').value === '我問天' && document.querySelector('select#audtype').value === '猜歌名'), 0);
  // 已存 name 的歌：清空歌手欄 → 匯出 "name":null（或推算歌手），重開畫面一致
  const nmd = await p.evaluate((u) => { const x = ED.items.find((y) => y.tab === 'audio' && y.src === 'inbox' && !y.done && y.uid !== u && ED.items.filter((z) => z.file === y.file).length === 1 && !ED.draft[y.uid]); if (!x) return null; x.orig.name = '王力宏/唯一/猜歌名'; delete ED.draft[x.uid]; return { uid: x.uid, name: x.orig.name, auto: ED.audioInfo(ED.items.filter((z) => z.tab === 'audio' && z.file === x.file)).autoSinger }; }, nu);
  console.log('  已存 name 的歌', JSON.stringify(nmd));
  if (nmd) {
    await p.evaluate((u) => { ED.open(u); }, nmd.uid); await sleep(800);
    await fillN(0, '');
    const X2 = await expo(), box0 = await p.evaluate(() => document.querySelector('[data-nm="0"]').value);
    await p.evaluate((u) => ED.open(u), nmd.uid); await sleep(800);
    const box1 = await p.evaluate(() => document.querySelector('[data-nm="0"]').value);
    ok('已存 name 清空歌手：匯出不帶舊歌手（name:null 或推算歌手）', !new RegExp('"name":"' + nmd.name.split('/')[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '/').test(X2) || nmd.auto === nmd.name.split('/')[0], X2.slice(0, 300));
    const L2 = X2.split('\n').find((l) => /060_Happiness/.test(l)) || ''; // 素材（inbox）整筆匯出，沒有 name 欄就等於清掉；已有 orig.name 的題走 diffOf 會輸出 "name":null（既有做法）
    ok('已存 name 清空歌手：匯出沒有 name（或 null），重開後歌手欄一致', box1 === (nmd.auto || '') && !/"name":"/.test(L2) && /"nameType":"猜歌名"/.test(L2), { box0, box1, L2 });
    await p.evaluate((u) => { delete ED.draft[u]; delete ED.items.find((y) => y.uid === u).orig.name; }, nmd.uid);
  }
  // 二審：名稱欄 change 在換題後才觸發，不能寫到新打開的那首
  const two = await p.evaluate((u) => { const x = ED.items.find((y) => y.tab === 'audio' && y.src === 'inbox' && !y.done && y.uid !== u && ED.items.filter((z) => z.file === y.file).length === 1); return x ? x.uid : null; }, nu);
  await p.evaluate((u) => { delete ED.draft[u]; ED.open(u); }, two); await sleep(800);
  await p.evaluate(() => { const i = document.querySelector('[data-nm="1"]'); i.value = '乙歌名'; window.__i = i; });
  await p.evaluate((u) => { delete ED.draft[u]; }, nu);
  await p.evaluate((u) => ED.open(u), nu); await sleep(800);
  await p.evaluate(() => window.__i.dispatchEvent(new Event('change'))); await sleep(300);
  ok('乙歌的草稿有寫到乙歌自己', await p.evaluate((u) => (ED.draft[u] || {}).nameTitle === '乙歌名', two), await p.evaluate((u) => ED.draft[u], two));
  const nA = await stN();
  ok('換題後才觸發的名稱寫入沒有寫到新打開的那首', nA.name === '' && nA.nt === '' && nA.ny === '', nA);
  await p.evaluate((u) => { delete ED.draft[u]; }, two); await p.evaluate((u) => { delete ED.draft[u]; }, nu);
  // 舊資料：已存開頭「/」的 name 能正確拆、再改時改寫成 nameTitle／nameType
  await p.evaluate((u) => { ED.draft[u] = { name: '/我問天/猜歌名' }; ED.open(u); }, nu); await sleep(800);
  const lg = await p.evaluate(() => ({ b: document.querySelector('[data-nm="1"]').value, c: document.querySelector('select#audtype').value }));
  ok('舊「/歌名/類型」讀得出歌名與類型', lg.b === '我問天' && lg.c === '猜歌名', lg);
  await p.selectOption('select#audtype', '猜歌手'); await sleep(300);
  const lg2 = await stN();
  ok('舊資料再改＝改寫成 nameTitle／nameType', lg2.name === '' && lg2.nt === '我問天' && lg2.ny === '猜歌手', lg2);
  await p.evaluate((u) => { delete ED.draft[u]; }, nu);

  /* ===== 系列關卡 ===== */
  await p.evaluate(() => ED.close && 0);
  const T = await p.evaluate(() => ({ tabs: [...document.querySelectorAll('#tabs [data-tab]')].map((b) => b.dataset.tab), ser: !!document.querySelector('#list [data-sec="series"]') }));
  ok('素材編輯只剩 文字、圖片、聲音、影片', T.tabs.join() === 'text,image,audio,video', T.tabs);
  for (const t of ['text', 'audio', 'video']) {
    await p.click(`#tabs [data-tab=${t}]`); await sleep(500);
    const has = await p.evaluate(() => !![...document.querySelectorAll('#list .sec-h .nm')].find((n) => /系列關卡/.test(n.textContent)));
    ok(`${t} 分頁左欄沒有系列關卡分區`, !has, has);
  }
  await p.click('#tabs [data-tab=text]'); await sleep(500);
  await p.click('#mtabs [data-view=live]'); await sleep(1500);
  const L = await p.evaluate(() => ({ btn: !!document.querySelector('#live-lbar [data-lseries]'), lt: document.body.classList.contains('live-mode') }));
  ok('整關試播左欄有「系列關卡」入口', L.btn && L.lt, L);
  await shot('4_整關試播系列關卡入口');
  await p.click('#live-lbar [data-lseries]'); await sleep(1500);
  const S = await p.evaluate(() => ({ tab: ED.tab, ser: ED.serKey, rows: document.querySelectorAll('#list .serrow').length, mt: document.querySelector('#mtabs .on').dataset.view, tabsHidden: getComputedStyle(document.querySelector('#tabs')).display }));
  ok('點入口能打開系列關卡編輯（上方亮「整關試播」）', S.tab === 'series' && S.rows > 0 && S.ser && S.mt === 'live' && S.tabsHidden === 'none', S);
  await shot('5_系列關卡編輯');
  // 草稿與匯出：改一組的問法
  const key = S.ser;
  // ?open=round:key
  await p.click('#mtabs [data-view=edit]'); await sleep(800);
  ok('從系列關卡按「素材編輯」回到文字分頁', await p.evaluate(() => ED.tab === 'text' && document.querySelector('#mtabs .on').dataset.view === 'edit'), 0);
  await p.click('#mtabs [data-view=live]'); await sleep(800);
  ok('再回整關試播沒有錯誤', await p.evaluate(() => document.body.classList.contains('live-mode')), 0);
  await p.evaluate((k) => { ED.draft['round:' + k] = { override: {} }; }, key);
  await load('?open=round:' + key);
  const O = await p.evaluate(() => ({ tab: ED.tab, ser: ED.serKey, mt: document.querySelector('#mtabs .on').dataset.view }));
  ok('?open=round:<key> 直接打開那一組（上方亮「整關試播」）', O.tab === 'series' && O.ser === key && O.mt === 'live', O);
  // 系列關卡草稿匯出
  const ex = await p.evaluate((k) => {
    const rd = ED.series().find((r) => r.key === k); const id = rd.ids[1];
    ED.draft['round:' + k] = { override: { [id]: { question: '測試問法' } } };
    return ED.exportableKeys().includes('round:' + k);
  }, key);
  ok('系列關卡草稿 round:<key> 列入可匯出', ex, ex);

  /* ===== 產品圖列不截斷（小修正） ===== */
  await load(); await p.click('#tabs [data-tab=image]'); await sleep(800);
  await p.evaluate(() => { const o = {}; document.querySelectorAll('#list .sec-h').forEach((h) => { o[h.dataset.sec] = true; }); ['img2:t:出題', 'img2:t:未出題', 'img2:s:出題|LOGO 商標', 'img2:s:未出題|LOGO 商標'].forEach((k) => { o[k] = true; }); localStorage.setItem('chill-editor-sections', JSON.stringify(o)); ED.renderList(); }); await sleep(600);
  for (const w of [1366, 1024]) {
    await p.setViewportSize({ width: w, height: 900 }); await sleep(600);
    const P = await p.evaluate(() => { const r = [...document.querySelectorAll('#list .i2prod')]; r[0] && r[0].scrollIntoView({ block: 'center' }); return { n: r.length, cut: r.filter((x) => { const l = x.querySelector('.lb'); const cs = getComputedStyle(l); return cs.textOverflow === 'ellipsis' || cs.whiteSpace === 'nowrap' || l.scrollWidth > l.clientWidth + 1; }).length, txt: r.slice(0, 3).map((x) => x.querySelector('.lb').textContent) }; });
    console.log('  ' + w + ' 寬產品圖列', JSON.stringify(P));
    ok(w + ' 寬：有產品圖列且名稱沒被截斷', P.n > 0 && P.cut === 0, P);
    await sleep(300); await p.screenshot({ path: path.join(OUT2, '產品圖列_' + w + '.png') });
  }
  ok('console 沒有錯誤', errs.length === 0, errs);
  console.log(bad ? `\n失敗 ${bad} 項` : '\n全部通過');
  await b.close();
  process.exit(bad ? 1 : 0);
})();
