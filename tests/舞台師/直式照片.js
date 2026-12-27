// 直式照片版型（乙排法）實測：題目圖片高大於寬時，照片靠右（3:4，上右下留邊），左側放題目與選項／答案卡。
// 不動題庫、不放素材：用編輯頁草稿（localStorage 'chill-editor-draft-v2'）在單題預覽裡換掉題目文字與圖片路徑，
// 再攔截網路請求，把 assets/img/__t/*.jpg 換成暫時的測試圖（自來也裁成 3:4、9:16、原本的 16:9，路徑在下面 IMG_DIR）。
// 用法：python3 -m http.server 8765 &；NODE_PATH=/opt/node-tools/node_modules node tests/舞台師/直式照片.js
// 截圖存到 inbox/產出/2026-12-18_浮誇舞台師_直式照片版型/截圖/（1920×1080，deviceScaleFactor 1）
const { chromium } = require('playwright');
require('./選關');   // 團存檔：開頁自動選測試存檔
const fs = require('fs'), path = require('path');
const IMG_DIR = process.env.PT_IMG_DIR || '/tmp/claude-0/s/647232259533/scratchpad/直式測試';
const SHOT = path.join(__dirname, '..', '..', 'inbox', '產出', '2026-12-18_浮誇舞台師_直式照片版型', '截圖');
fs.mkdirSync(SHOT, { recursive: true });
const BASE = 'http://localhost:8765/';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) pass++; else fail++; console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? '  ' + JSON.stringify(extra) : '')); };
const errors = [];

let browser;
const IMG = (n) => `assets/img/__t/${n}.jpg`;
// IMG_DIR 沒有測試圖時，現場畫一張同比例的圖（p34＝3:4、p916＝9:16、land＝16:9）
const fixture = (n) => { const [w, h] = /land/.test(n) ? [1600, 900] : /916/.test(n) ? [900, 1600] : [900, 1200]; return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="#357"/><circle cx="${w / 2}" cy="${h / 2}" r="${Math.min(w, h) / 3}" fill="#fc9"/></svg>`; };
const serveImg = (r) => {
  const f = path.join(IMG_DIR, new URL(r.request().url()).pathname.split('/').pop());
  return r.fulfill(fs.existsSync(f) ? { path: f, contentType: 'image/jpeg' } : { contentType: 'image/svg+xml', body: fixture(path.basename(f, '.jpg')) });
};
async function open(id, draft, opt) {
  opt = opt || {};
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
  await ctx.route('**/assets/img/__t/*', serveImg);
  await ctx.addInitScript((d) => { localStorage.setItem('chill-editor-draft-v2', JSON.stringify(d)); }, { [id]: draft });
  await ctx.addInitScript(() => { localStorage.setItem('chillquiz.settings', JSON.stringify({ global: { display: { showKeys: true } } })); });   // 按鍵提示預設隱藏（2026-12-24），這支要量提示列位置
  const p = await ctx.newPage();
  p.on('console', (m) => { if (m.type() === 'error' && !/api\/info|favicon|Failed to load resource.*404/.test(m.text() + m.location().url)) errors.push(`[${id}] ${m.text()}`); });
  p.on('pageerror', (e) => errors.push(`[${id}] pageerror ${e.message}`));
  await p.goto(BASE + `index.html?preview=${id}`);
  await sleep(opt.wait || 2600);
  return { ctx, p };
}
const key = async (p, k, ms) => { await p.keyboard.press(k); await sleep(ms || 1800); };
const shot = (p, name) => { const f = path.join(SHOT, name + '.png'); try { fs.unlinkSync(f); } catch (e) {} return p.screenshot({ path: f }); };

// 量測（在頁面內）：回傳各元素範圍與違規項目
const measure = () => {
  const R = (el) => { const r = el.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) }; };
  const vis = (el) => { const c = getComputedStyle(el), r = el.getBoundingClientRect(); return r.width > 1 && r.height > 1 && c.display !== 'none' && c.visibility !== 'hidden'; };
  const st = document.getElementById('stage'), body = document.getElementById('qbody'), Q = window.QUIZ;
  const sc = st.getBoundingClientRect().width / 1920;   // 舞台縮放（本測試 1920 視窗 = 1）
  const out = { problems: [], rect: {} };
  const photo = document.querySelector('.pt-fig');
  out.portrait = st.classList.contains('portrait'); out.hasPt = !!photo;
  if (!photo) return out;
  const pr = R(photo); out.rect.photo = pr;
  const left = pr.l - 4;
  const sel = ['.q-head', '.q-text', '.opts', '.opt', '.q-note', '.pt-ans', '.pt-ans b', '.pt-ans span', '.q-progress', '#tip-btn', '#tipbox', '#hints', '.timer', '#scorebar', '.set-btn'];
  sel.forEach((s) => document.querySelectorAll(s).forEach((el) => {
    if (el.hidden || !vis(el)) return;
    const r = R(el); (out.rect[s] = out.rect[s] || []).push(r);
    if (r.r > left + 0.5) out.problems.push(`${s} 右緣 ${r.r} 壓到照片（照片左緣 ${pr.l}）`);
    if (r.l < -1) out.problems.push(`${s} 超出畫面左側`);
  }));
  // 題目區：內容高度 ≤ 可用高度，每個子元素都在題目區內、不壓到進度條
  const br = R(body), prog = document.querySelector('.q-progress'), pg = prog ? R(prog) : null;
  out.need = Math.round(Q.bodyNeed(body)); out.room = Math.round(Q.bodyRoom(body));
  if (out.need > out.room + 1) out.problems.push(`題目區內容 ${out.need} > 可用高度 ${out.room}`);
  if (body.scrollHeight > body.clientHeight + 1) out.problems.push(`題目區可捲動（scrollHeight ${body.scrollHeight} > ${body.clientHeight}）`);
  [...body.querySelectorAll('.q-text, .opt, .q-note, .pt-ans')].forEach((el) => {
    if (!vis(el)) return; const r = R(el);
    if (r.b > br.b + 1 || r.t < br.t - 1) out.problems.push(`${el.className.split(' ')[0]} 超出題目區（${r.t}～${r.b}，題目區 ${br.t}～${br.b}）`);
    if (pg && r.b > pg.t + 1) out.problems.push(`${el.className.split(' ')[0]} 壓到進度條`);
    if (el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).overflowX !== 'visible') out.problems.push(`${el.className.split(' ')[0]} 橫向溢出`);
  });
  // 答案卡：答案字與說明都在卡片內（不被擠出右側、不壓到照片）
  const card = body.querySelector('.pt-ans');
  if (card && vis(card)) { const cr = R(card); card.querySelectorAll('b .w, b, span').forEach((e) => { const r = R(e); if (r.r > cr.r + 1 || r.l < cr.l - 1) out.problems.push(`答案卡內文字 ${e.tagName} 超出卡片（${r.l}～${r.r}，卡片 ${cr.l}～${cr.r}）`); }); const b = card.querySelector('b'); if (b.scrollWidth > b.clientWidth + 2) out.problems.push('答案字橫向溢出'); }
  // 選項之間不重疊、公布說明在選項下方
  const opts = [...body.querySelectorAll('.opt')].map(R);
  for (let i = 1; i < opts.length; i++) if (opts[i].t < opts[i - 1].b - 1) out.problems.push(`選項 ${i} 與上一個重疊`);
  const note = body.querySelector('.q-note'), lastOpt = opts[opts.length - 1];
  if (note && lastOpt && R(note).t < lastOpt.b - 1) out.problems.push('說明壓到最後一個選項');
  // 按鍵提示列
  const hints = document.getElementById('hints');
  if (hints && !hints.hidden && vis(hints)) { const hr = R(hints); out.rect.hints = hr; if (pg && hr.t < pg.b + 1) out.problems.push(`按鍵提示列壓到進度條（提示列頂 ${hr.t}，進度條底 ${pg.b}）`); if (hr.b > 1080) out.problems.push('按鍵提示列超出畫面底部'); }
  // 提示鈕與提示框不壓到題目區內容
  ['#tip-btn', '#tipbox'].forEach((s) => { const el = document.querySelector(s); if (el && !el.hidden && vis(el)) { const r = R(el); if (r.r > left + 0.5) out.problems.push(`${s} 壓到照片`); } });
  // 照片：3:4、上右下留邊
  const edge = { top: pr.t, right: Math.round(1920 * sc - pr.r), bottom: Math.round(1080 * sc - pr.b) };
  out.edge = edge;
  if (Math.abs(pr.w / pr.h - 0.75) > 0.01) out.problems.push(`照片框不是 3:4（${pr.w}×${pr.h}）`);
  if (Math.abs(edge.top - 56) > 2 || Math.abs(edge.right - 56) > 2 || Math.abs(edge.bottom - 56) > 2) out.problems.push(`上右下留邊不是 56px：${JSON.stringify(edge)}`);
  // 圖片實際可見範圍（.fig 被框裁切）：覆蓋整個框
  const fig = photo.querySelector('.fig'); if (fig) { const fr = R(fig); out.rect.fig = fr; if (fr.l > pr.l + 4 || fr.t > pr.t + 4 || fr.r < pr.r - 4 || fr.b < pr.b - 4) out.problems.push('圖片沒有蓋滿照片框'); }
  return out;
};
const check = async (p, name) => {
  const m = await p.evaluate(measure);
  ok(`${name}：沒有版面問題`, m.hasPt && !m.problems.length, m.problems.length ? m.problems : { need: m.need, room: m.room, photo: m.rect && m.rect.photo });
  return m;
};

const Q330 = { text: '《火影忍者》第四次忍界大戰開打前，曉組織長期在各地追捕的是什麼？' };
const TEXTS = {
  longQ: '《火影忍者》第四次忍界大戰開打之前，曉組織為了完成月之眼計畫，長年在五大國各地四處追捕、蒐集的最後兩隻目標到底是什麼東西呢？請從下面選出正確的答案',
  longOpt: ['收集最後兩隻還沒有被曉組織抓走的八尾與九尾尾獸並且統一五大國', '替已經過世的長門與彌彥報仇並且讓雨隱村重新回到和平的狀態', '協助佐助完成對木葉高層與團藏的復仇計畫並加入忍界大戰', '奪回被大蛇丸奪走的柱間細胞並且把它還給千手一族的後代'],
  longNote: '一尾到七尾都已經被曉組織抓走，只剩八尾和九尾；面具男（宇智波帶土）向五大國宣戰，就是為了搶到最後這兩隻尾獸，再發動無限月讀，讓所有人沉入同一場幻術之中。這場戰爭也讓五大國第一次組成忍者聯軍，一起對抗共同的敵人，成為忍界歷史上規模最大的一場戰役，另外還牽出許多角色的過去。',
  longAns: '宇智波斑與千手柱間在終結之谷的決戰與傳說',
  longOpenQ: '《火影》斑移植柱間細胞後，除了木遁之外，晚年還覺醒了什麼只有六道仙人才擁有過的傳說中的能力呢？請說出這個能力的名稱，並且說出它的特徵',
};

(async () => {
  browser = await chromium.launch();

  // ---------- 1. 選擇題 3:4：出題、出選項、公布、提示 ----------
  {
    const { ctx, p } = await open('anime-330', { question: { image: IMG('p34'), text: '《火影》第四次忍界大戰的起因是什麼？' } });
    const probeKnown = await p.evaluate(() => !!document.querySelector('.pt-fig'));
    ok('選擇題 3:4：沒預載（尺寸不明）時量到直式後自動重畫成乙排法', probeKnown);
    ok('選擇題 3:4：#stage 有 portrait、.qs 有 pt、沒有橫式的 tb-split', await p.evaluate(() => document.getElementById('stage').classList.contains('portrait') && !!document.querySelector('.qs.pt') && !document.querySelector('.tb-split')));
    await shot(p, '選擇題_1_出題'); await check(p, '選擇題 出題');
    await key(p, 'ArrowRight', 1800);
    await shot(p, '選擇題_2_出選項'); await check(p, '選擇題 出選項');
    ok('選擇題：選項直排一列（4 個，x 相同）', await p.evaluate(() => { const o = [...document.querySelectorAll('#qbody .opt')].map((e) => Math.round(e.getBoundingClientRect().left)); return o.length === 4 && new Set(o).size === 1; }));
    await key(p, 'i', 700);
    await shot(p, '選擇題_3_提示'); const mt = await check(p, '選擇題 提示框與提示鈕');
    ok('選擇題：提示鈕與提示框都有顯示', await p.evaluate(() => !document.getElementById('tip-btn').hidden && !document.getElementById('tipbox').hidden), mt.rect['#tip-btn']);
    await key(p, 'ArrowRight', 1300);   // 開始作答（蓋章，老大 2026-12-26）
    await key(p, 'ArrowRight', 2500);
    await shot(p, '選擇題_4_公布'); const m4 = await check(p, '選擇題 公布');
    ok('選擇題：公布後正解亮、說明出現', await p.evaluate(() => !!document.querySelector('#qbody .opt.right') && getComputedStyle(document.querySelector('#qbody .q-note')).opacity === '1'));
    ok('選擇題：公布後按鍵提示列在左側（有顯示）', !!m4.rect.hints, m4.rect.hints);
    // 已知尺寸（預載過）的同步路徑：回到上一步重畫
    await p.evaluate(() => window.QUIZ.preloadOne('assets/img/__t/p34.jpg')); await key(p, 'ArrowLeft', 1800);
    ok('選擇題：預載過的圖，重畫仍是乙排法', await p.evaluate(() => !!document.querySelector('.pt-fig') && document.getElementById('stage').classList.contains('portrait')));
    // 叫出計分板（C）：照片位置不變、計分板縮在左側
    await key(p, 'c', 900); await shot(p, '選擇題_5_計分板'); const mc = await p.evaluate(measure);
    ok('計分板叫出：不壓到照片、照片仍留邊', !mc.problems.length && mc.rect['#scorebar'], mc.problems.length ? mc.problems : { sb: mc.rect['#scorebar'], photo: mc.rect.photo });
    await ctx.close();
  }

  // ---------- 2. 問答題 3:4：沒有答案圖（維持原照片）----------
  {
    const { ctx, p } = await open('anime-309', { question: { image: IMG('p34'), text: '《火影》斑移植柱間細胞後，除了木遁，晚年還覺醒了什麼傳說能力？' } });
    ok('問答題 3:4：乙排法', await p.evaluate(() => !!document.querySelector('.pt-fig .e-frame') && document.getElementById('stage').classList.contains('portrait')));
    await shot(p, '問答題_1_出題'); await check(p, '問答題 出題');
    ok('問答題：公布前答案卡先留好位置但看不見', await p.evaluate(() => { const a = document.querySelector('.pt-ans'); return getComputedStyle(a).opacity === '0' && a.getBoundingClientRect().height > 100; }));
    for (let i = 0; i < 4 && !(await p.evaluate(() => document.getElementById('stage').classList.contains('is-revealed'))); i++) await key(p, 'ArrowRight', 1200);
    await sleep(2200); await shot(p, '問答題_2_公布'); await check(p, '問答題 公布（沒有答案圖）');
    ok('問答題：公布後答案卡出現、照片維持原圖', await p.evaluate(() => getComputedStyle(document.querySelector('.pt-ans')).opacity === '1' && !document.querySelector('.e-ans') && document.querySelector('.fig-img').src.endsWith('p34.jpg')));
    ok('問答題：答案卡在題目下方、左側', await p.evaluate(() => { const q = document.querySelector('#qbody .q-text').getBoundingClientRect(), a = document.querySelector('.pt-ans').getBoundingClientRect(); return a.top >= q.bottom - 1 && a.right < document.querySelector('.pt-fig').getBoundingClientRect().left; }));
    await ctx.close();
  }

  // ---------- 3. 問答題：有答案圖，公布時換成答案圖 ----------
  {
    const { ctx, p } = await open('anime-309', { question: { image: IMG('p34'), text: '《火影》斑移植柱間細胞後，除了木遁，晚年還覺醒了什麼傳說能力？' }, answer: { image: IMG('p34_ans'), text: '輪迴眼' } });
    await check(p, '有答案圖 出題');
    const before = await p.evaluate(() => { const a = document.querySelector('.e-ans'); return a ? getComputedStyle(a).opacity : 'none'; });
    ok('有答案圖：公布前答案圖是透明的', before === '0', before);
    for (let i = 0; i < 4 && !(await p.evaluate(() => document.getElementById('stage').classList.contains('is-revealed'))); i++) await key(p, 'ArrowRight', 1200);
    await sleep(2400); await shot(p, '問答題_3_公布換答案圖'); await check(p, '有答案圖 公布');
    const after = await p.evaluate(() => { const a = document.querySelector('.e-ans'), f = document.querySelector('.pt-fig').getBoundingClientRect(), r = a.getBoundingClientRect(); return { op: getComputedStyle(a).opacity, src: a.src.split('/').pop(), fit: getComputedStyle(a).objectFit, 同框: Math.abs(r.width - f.width) < 8 && Math.abs(r.height - f.height) < 8 }; });
    ok('有答案圖：公布後換成答案圖（在右側框裡、cover）', after.op === '1' && after.src === 'p34_ans.jpg' && after.fit === 'cover' && after.同框, after);
    await ctx.close();
  }

  // ---------- 4. 9:16 圖：置中裁成 3:4 ----------
  {
    const { ctx, p } = await open('anime-330', { question: { image: IMG('p916'), text: '《火影》第四次忍界大戰的起因是什麼？' } });
    await key(p, 'ArrowRight', 1800); await shot(p, '裁切_9比16_選擇題'); const m = await check(p, '9:16 選擇題');
    const g = await p.evaluate(() => { const f = document.querySelector('.pt-fig').getBoundingClientRect(), g = document.querySelector('.pt-fig .fig').getBoundingClientRect(), i = document.querySelector('.fig-img').getBoundingClientRect(); return { 框: [Math.round(f.width), Math.round(f.height)], fig: [Math.round(g.width), Math.round(g.height)], 圖: [Math.round(i.width), Math.round(i.height)], 圖上緣比框高: Math.round(f.top - i.top), 圖下緣比框低: Math.round(i.bottom - f.bottom) }; });
    ok('9:16：框仍是 3:4，圖寬等於框寬、上下各被裁掉一段（置中）', Math.abs(g.框[0] / g.框[1] - 0.75) < 0.01 && Math.abs(g.圖[0] - g.框[0]) < 8 && g.圖[1] > g.框[1] + 100 && Math.abs(g.圖上緣比框高 - g.圖下緣比框低) < 4, g);
    await ctx.close();
  }

  // ---------- 5. 橫式圖：完全照舊 ----------
  {
    const { ctx, p } = await open('anime-330', { question: { image: IMG('land'), text: '《火影》第四次忍界大戰的起因是什麼？' } });
    await key(p, 'ArrowRight', 1800); await shot(p, '橫式_選擇題_照舊');
    ok('橫式選擇題：沒有 portrait／pt／pt-fig，仍是左圖右選項（tb-split）', await p.evaluate(() => !document.getElementById('stage').classList.contains('portrait') && !document.querySelector('.qs.pt') && !document.querySelector('.pt-fig') && !!document.querySelector('.tb-split .tb-media .fig') && document.querySelector('.qs').style.marginRight === ''));
    ok('橫式選擇題：.qs 沒有被縮窄、按鍵提示列仍置中整行', await p.evaluate(() => { const q = document.querySelector('.qs').getBoundingClientRect(), h = document.getElementById('hints'); return Math.round(q.width) === 1728 && (h.hidden || Math.abs(h.getBoundingClientRect().width - 1920) < 2); }));
    await ctx.close();
    const o = await open('anime-309', { question: { image: IMG('land'), text: '《火影》斑移植柱間細胞後，除了木遁，晚年還覺醒了什麼傳說能力？' } });
    for (let i = 0; i < 4 && !(await o.p.evaluate(() => document.getElementById('stage').classList.contains('is-revealed'))); i++) await key(o.p, 'ArrowRight', 1200);
    await sleep(2000); await shot(o.p, '橫式_問答題_公布_照舊');
    ok('橫式問答題：沒有乙排法，仍是 e-stage＋e-banner', await o.p.evaluate(() => !document.querySelector('.pt-fig') && !!document.querySelector('.e-stage .e-frame .e-banner') && !document.getElementById('stage').classList.contains('portrait')));
    await o.ctx.close();
  }

  // ---------- 6. 最長題目與選項 ----------
  {
    const { ctx, p } = await open('anime-330', { question: { image: IMG('p34'), text: TEXTS.longQ }, answer: TEXTS.longOpt[0], wrong: TEXTS.longOpt.slice(1).concat(['選項五', '選項六']), note: TEXTS.longNote });
    await key(p, 'ArrowRight', 1800); await shot(p, '最長_選擇題_出選項'); const a = await check(p, '最長選擇題 出選項');
    await key(p, 'ArrowRight', 2500); await shot(p, '最長_選擇題_公布'); const b = await check(p, '最長選擇題 公布');
    const fs = await p.evaluate(() => ({ q: getComputedStyle(document.querySelector('#qbody .q-text')).fontSize, o: getComputedStyle(document.querySelector('#qbody .opt')).fontSize, k: getComputedStyle(document.getElementById('qbody')).getPropertyValue('--pt-k'), note: getComputedStyle(document.querySelector('#qbody .q-note')).fontSize, clamp: document.querySelector('#qbody .q-note').classList.contains('note-clamp') }));
    console.log('  最長選擇題縮字結果', JSON.stringify(fs), '內容', b.need, '/', b.room);
    ok('最長選擇題：題目字確實有自動縮小', parseFloat(fs.q) < 58, fs);
    await ctx.close();
  }
  {
    const { ctx, p } = await open('anime-309', { question: { image: IMG('p34'), text: TEXTS.longOpenQ }, answer: { text: TEXTS.longAns }, note: TEXTS.longNote });
    await shot(p, '最長_問答題_出題'); await check(p, '最長問答題 出題');
    for (let i = 0; i < 4 && !(await p.evaluate(() => document.getElementById('stage').classList.contains('is-revealed'))); i++) await key(p, 'ArrowRight', 1200);
    await sleep(2200); await shot(p, '最長_問答題_公布'); const m = await check(p, '最長問答題 公布');
    const fs = await p.evaluate(() => ({ q: getComputedStyle(document.querySelector('#qbody .q-text')).fontSize, b: getComputedStyle(document.querySelector('.pt-ans b')).fontSize, note: getComputedStyle(document.querySelector('.pt-ans span')).fontSize, clamp: document.querySelector('.pt-ans span').classList.contains('note-clamp') }));
    console.log('  最長問答題縮字結果', JSON.stringify(fs), '內容', m.need, '/', m.room);
    await ctx.close();
  }
  // 短題目：確認不會被縮小
  {
    const { ctx, p } = await open('anime-330', { question: { image: IMG('p34'), text: '火影的主角是誰？' }, answer: '鳴人', wrong: ['佐助', '小櫻', '卡卡西'], note: '漩渦鳴人。' });
    await key(p, 'ArrowRight', 1800); await shot(p, '最短_選擇題_出選項'); await check(p, '最短選擇題');
    ok('短題目：字不縮小（58px）', await p.evaluate(() => getComputedStyle(document.querySelector('#qbody .q-text')).fontSize === '58px'));
    await ctx.close();
  }

  // ---------- 6b. 圖片功能：範圍框（zoom／pan）、馬賽克、剪影、轉向、遮罩、蓋住框（regions）在直式照片上照常運作 ----------
  for (const eff of ['zoom', 'pan', 'mosaic', 'silhouette', 'rotate', 'tiles']) {
    const { ctx, p } = await open('anime-309', { question: { image: IMG('p34'), text: '《火影》這個角色是誰？' }, effect: eff, focusBox: [32, 14, 36, 26], regions: [{ name: '字幕', kind: '字幕', box: [4, 84, 92, 12] }], hints: 2 });
    const info = await p.evaluate(() => { const f = document.querySelector('.pt-fig .fig'), cam = f && f.querySelector('.fig-cam'); return { 排好: !!(f && f._g), 蓋住框: !!f.querySelector('.fig-mask'), tf: cam && cam.style.transform, mos: !f.querySelector('.fig-mos') ? null : !f.querySelector('.fig-mos').hidden, tiles: !!f.querySelector('.fig-tiles') }; });
    await shot(p, `圖片功能_${eff}_出題`);
    ok(`直式照片 ${eff}：圖片排好（fig._g）、蓋住框（遮罩）在、版面無問題`, info.排好 && info.蓋住框 && !(await p.evaluate(measure)).problems.length, info);
    if (eff === 'zoom') ok('zoom：出題時鏡頭已放大到範圍框（scale > 1）', /scale\((?!1\))/.test(info.tf), info.tf);
    if (eff === 'mosaic') ok('mosaic：出題時馬賽克顯示', info.mos === true, info);
    if (eff === 'tiles') ok('tiles：遮罩色塊在', info.tiles, info);
    for (let i = 0; i < 6 && !(await p.evaluate(() => document.getElementById('stage').classList.contains('is-revealed'))); i++) await key(p, 'ArrowRight', 1300);
    await sleep(2200); await shot(p, `圖片功能_${eff}_公布`);
    const rv = await p.evaluate(() => { const f = document.querySelector('.pt-fig .fig'), cam = f.querySelector('.fig-cam'), mk = f.querySelector('.fig-mask'); return { tf: getComputedStyle(cam).transform, 遮罩: mk ? getComputedStyle(mk).opacity : null, mos: f.querySelector('.fig-mos') ? !f.querySelector('.fig-mos').hidden : null }; });
    ok(`直式照片 ${eff}：公布後鏡頭回到全圖、遮罩露出`, (/^(none|matrix\(1, 0, 0, 1, 0, 0\))$/.test(rv.tf) || eff === 'pan' || eff === 'rotate') && rv.遮罩 === '0' && (rv.mos == null || rv.mos === false), rv);
    ok(`直式照片 ${eff}：公布後版面無問題`, !(await p.evaluate(measure)).problems.length);
    await ctx.close();
  }

  // ---------- 6c. 揭曉影片（q.reveal）：直式版照片定位不受 .has-rv 影響，揭曉影片範圍與橫式同題一致 ----------
  {
    const RV = { 'anime-019': null, 'anime-320': null };   // 題庫本來就有 reveal 影片；只換題目圖
    const rvBox = (p) => p.evaluate(() => { const o = document.querySelector('#qbody > .rv'), b = o && o.querySelector('.rv-box'); if (!b) return null; const r = (e) => { const x = e.getBoundingClientRect(); return [Math.round(x.left), Math.round(x.top), Math.round(x.width), Math.round(x.height)]; }; return { on: o.classList.contains('on'), rv: r(o), box: r(b) }; });
    const runRv = async (id, img, tag) => {
      const { ctx, p } = await open(id, { question: { image: IMG(img), text: id === 'anime-019' ? '《哈利波特》裡，讓物體飄起來的咒語是哪一句？' : '這段預告是哪一部柯南劇場版？' } });
      await key(p, 'ArrowRight', 1800);   // 出選項
      const pt = img !== 'land';
      if (pt) { const m = await p.evaluate(measure); ok(`${tag} 出選項：照片 726×968、左欄不被壓、題目區不可捲動`, m.hasPt && !m.problems.length && Math.abs(m.rect.photo.l - 1138) <= 1 && m.rect.photo.t === 56 && m.rect.photo.w === 726, m.problems.length ? m.problems : m.rect.photo); }
      await shot(p, `揭曉影片_${tag}_出選項`);
      await key(p, 'ArrowRight', 1300);   // 開始作答（蓋章）
      await key(p, 'ArrowRight', 1500);   // 公布（1 秒後放大播影片）
      let box = null; for (let i = 0; i < 20 && !(box && box.on); i++) { await sleep(300); box = await rvBox(p); }
      ok(`${tag} 公布：揭曉影片放大播放`, box && box.on, box);
      await sleep(600); await shot(p, `揭曉影片_${tag}_公布中`);
      await p.evaluate(() => window.QUIZ.rvStop(document.getElementById('qbody'))); await sleep(1200);
      if (pt) {
        const m = await p.evaluate(measure);
        ok(`${tag} 影片停止後：回到乙排法公布狀態（照片在右、正解亮、說明在左、無版面問題）`, m.hasPt && !m.problems.length && m.rect.photo.l === 1138 && m.rect.photo.t === 56 && m.rect.photo.b === 1024 && (await p.evaluate(() => !!document.querySelector('#qbody .opt.right') && !document.querySelector('#qbody > .rv.on'))), m.problems.length ? m.problems : m.rect.photo);
      }
      await shot(p, `揭曉影片_${tag}_影片結束後`);
      await ctx.close(); return box;
    };
    for (const id of Object.keys(RV)) {
      const land = await runRv(id, 'land', `${id}_橫式`), por = await runRv(id, 'p34', `${id}_直式`);
      ok(`${id}：揭曉影片範圍直式與橫式相同（rv、影片框的位置與大小）`, land && por && JSON.stringify(land.rv) === JSON.stringify(por.rv) && JSON.stringify(land.box) === JSON.stringify(por.box), { 橫式: land, 直式: por });
    }
    // 問答題（版型 E）有揭曉影片
    const { ctx, p } = await open('anime-309', { question: { image: IMG('p34'), text: '《火影》這個角色是誰？' }, reveal: { video: 'assets/video/anime-019_leviosa.mp4', start: 1, end: 30 } });
    for (let i = 0; i < 4 && !(await p.evaluate(() => document.getElementById('stage').classList.contains('is-revealed'))); i++) await key(p, 'ArrowRight', 1200);
    let box = null; for (let i = 0; i < 20 && !(box && box.on); i++) { await sleep(300); box = await rvBox(p); }
    ok('問答題 E 有揭曉影片：公布時放大播放', box && box.on, box);
    await shot(p, '揭曉影片_問答題E_公布中');
    await p.evaluate(() => window.QUIZ.rvStop(document.getElementById('qbody'))); await sleep(1200);
    const m = await p.evaluate(measure);
    ok('問答題 E 影片停止後：照片在右、答案卡在左、無版面問題', m.hasPt && !m.problems.length && m.rect.photo.l === 1138 && m.rect.photo.t === 56, m.problems.length ? m.problems : m.rect.photo);
    await shot(p, '揭曉影片_問答題E_影片結束後');
    await ctx.close();
  }

  // ---------- 7. 其他尺寸視窗（縮放後仍成立）----------
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
    await ctx.route('**/assets/img/__t/*', serveImg);
    await ctx.addInitScript((d) => { localStorage.setItem('chill-editor-draft-v2', JSON.stringify(d)); }, { 'anime-330': { question: { image: IMG('p34'), text: '《火影》第四次忍界大戰的起因是什麼？' } } });
    const p = await ctx.newPage(); await p.goto(BASE + 'index.html?preview=anime-330'); await sleep(2600); await key(p, 'ArrowRight', 1500);
    const m = await p.evaluate(measure);
    ok('視窗 1280×720（舞台縮放 2/3）：照片 3:4 且左側不壓到照片', m.hasPt && !m.problems.filter((x) => !/留邊/.test(x)).length, m.problems);
    await ctx.close();
  }

  ok('console 沒有錯誤', !errors.length, errors);
  console.log(`\n${pass} 通過，${fail} 失敗；截圖：${SHOT}`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
