// 素材卡改版（投影端）實測：出題卡用 mid 指向 bank/materials.json 的素材卡、一般題目用 {"mid"} 當插圖。
// 不動題庫：攔截網路請求，在真的 bank/materials.json 後面加幾張假素材卡，並在 bank/pic.js、bank/anime.js 後面加幾張測試用的卡與題目。
// 檢查：①真實資料：每張出題卡都找得到素材卡、展開的題目都有圖、沒有已取消的展示方式；加測試卡後真實題目一題不少 ②新出題卡讀素材卡的圖與特效框 ③不採用／未核准／只允許插圖的素材不出題
// ④一張照片一種特效（老大 2026-12-19）：素材卡有 zoom＝放大縮小、有 mosaic＝馬賽克（3 張）、都沒有＝全圖；出題卡 shows 只決定出不出 ⑤一般題目 {"mid"} 顯示素材卡的圖 ⑥單題預覽能開新卡的題目。截圖預設存系統暫存資料夾（OUT=資料夾 可改）
// 用法：python3 -m http.server 8765 &；NODE_PATH=$(npm root -g) node tests/編輯頁/素材卡改版.js（測的是投影端 index.html；2026-12-24 由 tests/舞台師/ 移來）
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const SHOT = process.env.OUT || path.join(require('os').tmpdir(), '素材卡改版截圖');
fs.mkdirSync(SHOT, { recursive: true });
const BASE = `http://localhost:${process.env.PORT || 8765}/`;   // PORT 可換埠（同時有別的測試在跑時）
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (n, c, x) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined ? '  ' + JSON.stringify(x) : '')); };
const errors = [];
const MATS = [
  { mid: 'M-9990', image: 'samples/media/el-naruto.jpg', subject: '漩渦鳴人', fx: { zoom: [40, 4, 18, 36], mosaic: [30, 0, 40, 60] }, solo: true, illus: false, state: '已核准', date: '2026-12-19' },
  { mid: 'M-9991', image: 'samples/media/el-conan.jpg', subject: '江戶川柯南', solo: false, illus: true, state: '已核准', date: '2026-12-19' },
  { mid: 'M-9992', image: 'samples/media/el-naruto.jpg', subject: '不採用的', solo: false, illus: false, state: '不採用', date: '2026-12-19' },
  { mid: 'M-9993', image: 'samples/media/el-conan.jpg', subject: '沒有框', solo: true, illus: true, state: '已核准', date: '2026-12-19' },
  { mid: 'M-9994', image: 'samples/media/el-puma-logo.webp', image2: 'samples/media/el-puma-cut.webp', subject: 'PUMA', solo: true, illus: false, state: '已核准', date: '2026-12-19' },
  { mid: 'M-9995', image: 'samples/media/el-naruto.jpg', subject: '未審查', solo: false, illus: false, state: '未審查' },
  { mid: 'M-9996', image: 'samples/media/el-conan.jpg', subject: '整張馬賽克', fx: { mosaic: [0, 0, 100, 100] }, solo: true, illus: false, state: '已核准', date: '2026-12-19' },
  // 新格式（effect 欄位，2026-12-19 總監轉老大指示）
  { mid: 'M-9997', image: 'samples/media/el-naruto.jpg', subject: '漩渦鳴人', effect: '放大縮小', zoom: [40, 4, 18, 36], solo: true, illus: false, state: '已核准', date: '2026-12-19' },
  { mid: 'M-9998', image: 'samples/media/el-conan.jpg', subject: '江戶川柯南', effect: '馬賽克', solo: true, illus: false, state: '已核准', date: '2026-12-19' },
  { mid: 'M-9999', image: 'samples/media/el-conan.jpg', subject: '放大縮小沒框', effect: '放大縮小', solo: true, illus: false, state: '已核准', date: '2026-12-19' },
  { mid: 'M-9989', image: 'samples/media/el-naruto.jpg', subject: '無特效', effect: '無特效', fx: { zoom: [40, 4, 18, 36] }, solo: true, illus: false, state: '已核准', date: '2026-12-19' },
];
const OFF = { 猜作品: [], 猜台詞: [], 猜招式: [], 猜地點: [], 猜物品: [], 猜品牌: [] };
const CARDS = [
  { id: 'pic-990', mid: 'M-9990', domain: '影視動漫', tags: ['#火影忍者'], work: '火影忍者', people: [{ name: '漩渦鳴人', note: '測試' }], shows: Object.assign({}, OFF, { 猜人物: ['放大縮小', '馬賽克'] }) },
  { id: 'pic-991', mid: 'M-9991', domain: '影視動漫', tags: ['#名偵探柯南'], work: '名偵探柯南', people: [{ name: '江戶川柯南' }], shows: Object.assign({}, OFF, { 猜人物: ['全圖'] }) },
  { id: 'pic-992', mid: 'M-9992', domain: '影視動漫', tags: ['#火影忍者'], people: [{ name: '漩渦鳴人' }], shows: Object.assign({}, OFF, { 猜人物: ['全圖'] }) },
  { id: 'pic-993', mid: 'M-9993', domain: '影視動漫', tags: ['#名偵探柯南'], people: [{ name: '江戶川柯南' }], shows: Object.assign({}, OFF, { 猜人物: ['放大縮小', '馬賽克'] }) },
  { id: 'pic-994', mid: 'M-9994', domain: '品牌', tags: ['#PUMA'], brand: 'PUMA', logo: true, cutout: true, shows: Object.assign({}, OFF, { 猜品牌: ['馬賽克'] }) },
  { id: 'pic-996', mid: 'M-9996', domain: '影視動漫', tags: ['#名偵探柯南'], people: [{ name: '江戶川柯南' }], quote: { text: '真相永遠只有一個！' }, shows: Object.assign({}, OFF, { 猜人物: ['放大縮小'], 猜台詞: ['全圖'] }) },
  { id: 'pic-997', mid: 'M-9997', domain: '影視動漫', tags: ['#火影忍者'], people: [{ name: '漩渦鳴人' }], shows: Object.assign({}, OFF, { 猜人物: ['馬賽克'] }) },
  { id: 'pic-998', mid: 'M-9998', domain: '影視動漫', tags: ['#名偵探柯南'], people: [{ name: '江戶川柯南' }], quote: { text: '真相永遠只有一個！' }, shows: Object.assign({}, OFF, { 猜人物: ['全圖'], 猜台詞: [] }) },
  { id: 'pic-999', mid: 'M-9999', domain: '影視動漫', tags: ['#名偵探柯南'], people: [{ name: '江戶川柯南' }], shows: Object.assign({}, OFF, { 猜人物: ['放大縮小'] }) },
  { id: 'pic-989', mid: 'M-9989', domain: '影視動漫', tags: ['#火影忍者'], people: [{ name: '漩渦鳴人' }], shows: Object.assign({}, OFF, { 猜人物: ['放大縮小'] }) },
  { id: 'pic-988', mid: 'M-9998', domain: '影視動漫', tags: ['#名偵探柯南'], people: [{ name: '江戶川柯南' }], quote: { text: '真相永遠只有一個！' }, work: '名偵探柯南', asks: ['猜台詞', '猜作品'], shows: Object.assign({}, OFF, { 猜人物: ['全圖'] }) },
  { id: 'pic-987', mid: 'M-9998', domain: '影視動漫', tags: ['#名偵探柯南'], people: [{ name: '江戶川柯南' }], asks: [] },
  { id: 'pic-995', mid: 'M-9995', domain: '影視動漫', tags: ['#火影忍者'], people: [{ name: '漩渦鳴人' }], shows: Object.assign({}, OFF, { 猜人物: ['全圖'] }) },
];
const QS = [{ id: 'anime-990', type: 'open', level: 1, domain: '影視動漫', play: '知識問答', tags: ['#名偵探柯南'], question: { mid: 'M-9991', text: '（測試）插圖題：這是誰？' }, answer: '江戶川柯南' },
  { id: 'anime-991', type: 'open', level: 1, domain: '影視動漫', play: '知識問答', tags: ['#火影忍者'], question: { mid: 'M-9990', text: '（測試）只允許單獨出題的素材當插圖' }, answer: '不該出' },
  { id: 'anime-992', type: 'choice', level: 1, domain: '影視動漫', play: '知識問答', tags: ['#火影忍者'], question: '（測試）錯誤選項用未審查素材', answer: { mid: 'M-9991' }, wrong: [{ mid: 'M-9995' }, { mid: 'M-9991' }] }];
async function open(browser, withMats, url) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
  if (withMats) {
    await ctx.route('**/bank/materials.json', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(JSON.parse(fs.readFileSync(path.join(ROOT, 'bank/materials.json'), 'utf8')).concat(MATS)) }));
    await ctx.route('**/bank/pic.js', (r) => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(ROOT, 'bank/pic.js'), 'utf8') + `\nQUIZ.addElements("pic", ${JSON.stringify(CARDS)});\n` }));
    await ctx.route('**/bank/anime.js', (r) => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(ROOT, 'bank/anime.js'), 'utf8') + `\nQUIZ.addQuestions("anime", ${JSON.stringify(QS)});\n` }));
  }
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(BASE + (url || 'index.html')); await sleep(2500);
  return { ctx, p };
}
const ids = () => window.QUIZ.loadRounds().then(() => [...new Set(Object.values(window.QUIZ.bank).flat().map((q) => q.id))].sort());   // 同一題可能也在專題題庫裡，去掉重複
(async () => {
  const browser = await chromium.launch();
  // 一、真實資料
  let { ctx, p } = await open(browser, false);
  const base = await p.evaluate(ids);
  const real = await p.evaluate(() => {
    const Q = window.QUIZ, els = Object.values(Q.elements).flat(), fs0 = new Set();
    const qs = [...new Map(Object.values(Q.bank).flat().filter((q) => q.element).map((q) => [q.id, q])).values()];
    qs.forEach((q) => (q.effects || []).forEach((e) => fs0.add(e)));
    return { cards: els.length, noMat: els.filter((e) => e.mid && !Q.matOf(e.mid)).map((e) => e.id), qs: qs.length,
      noImg: qs.filter((q) => !(q.type === 'fill' ? q.image : Q.blk(q.question).image)).map((q) => q.id),
      fillId: (qs.find((q) => q.type === 'fill' && q.image) || {}).id, fx: [...fs0],
      badIllus: [...new Set(Object.values(Q.bank).flat().filter((q) => !q.element && [q.question, q.answer].concat(q.wrong || []).some((b) => b && b.mid && !((Q.matOf(b.mid) || {}).state === '已核准' && (Q.matOf(b.mid) || {}).illus))).map((q) => q.id))] };
  });
  ok('真實資料：每張出題卡都找得到素材卡', real.cards > 0 && real.noMat.length === 0, { cards: real.cards, noMat: real.noMat.slice(0, 5) });
  ok('真實資料：展開的題目都有圖', real.qs > 0 && real.noImg.length === 0, { qs: real.qs, noImg: real.noImg.slice(0, 5) });
  ok('真實資料：題庫裡沒有引用不能當插圖素材的一般題目', real.badIllus.length === 0, real.badIllus);
  ok('真實資料：只有全圖（swap／猜台詞 mask）、馬賽克、放大縮小', real.fx.every((e) => ['swap', 'mask', 'mosaic', 'zoom'].includes(e)), real.fx);
  await ctx.close();
  if (real.fillId) { // 台詞題實際開單題預覽，確認圖片真的載入並顯示
    ({ ctx, p } = await open(browser, false, `index.html?preview=${real.fillId}`));
    const im = await p.evaluate(() => [...document.querySelectorAll('#qbody img')].map((i) => [i.naturalWidth, i.getBoundingClientRect().width]));
    ok(`真實資料：台詞題 ${real.fillId} 畫面上有圖`, im.some(([n, w]) => n > 0 && w > 100), im);
    await ctx.close();
  }
  ({ ctx, p } = await open(browser, true));
  const withM = await p.evaluate(ids);
  const added = withM.filter((x) => !base.includes(x)), lost = base.filter((x) => !withM.includes(x));
  ok('加了測試卡後，真實題目一題都沒少', lost.length === 0, lost.slice(0, 5));
  ok('新增的題目只有測試卡與測試一般題目', added.join() === ['anime-990', 'pic-988-quote', 'pic-988-work', 'pic-989-person1', 'pic-990-person1', 'pic-993-person1', 'pic-994-brand', 'pic-996-person1', 'pic-996-quote', 'pic-997-person1', 'pic-998-person1', 'pic-999-person1'].join(), added);
  const r = await p.evaluate(() => {
    const Q = window.QUIZ, f = (id) => Object.values(Q.bank).flat().find((q) => q.id === id) || null;
    const a = f('pic-990-person1'), b = f('pic-993-person1'), c = f('pic-994-brand'), d = f('anime-990'), e = f('pic-996-person1'), g = f('pic-996-quote');
    const plan = (q) => Q.types[q.type].plan(q, { opts: { effect: (q.effects || [])[0] } }).reveal;
    return { a: a && { img: a.question.image, eff: a.effects, box: a.fxBox, focus: a.focusBox }, b: b && { eff: b.effects, box: b.fxBox || null },
      c: c && { img: c.question.image, ans: Q.blk(c.answer).image, layout: c.layout, eff: c.effects }, d: d && Q.blk(d.question).image,
      e: e && { eff: e.effects, box: e.fxBox, reveal: plan(e) }, g: g && g.effects, zoomReveal: a && plan(a),
      n7: (() => { const q = f('pic-997-person1'); return q && { eff: q.effects, box: q.fxBox, focus: q.focusBox }; })(),
      n8: (() => { const q = f('pic-998-person1'); return q && { eff: q.effects, box: q.fxBox || null, quote: !!f('pic-998-quote') }; })(),
      n9: (() => { const q = f('pic-999-person1'); return q && q.effects; })(), n89: (() => { const q = f('pic-989-person1'); return q && q.effects; })() };
  });
  ok('新出題卡讀素材卡的圖', r.a && r.a.img === 'samples/media/el-naruto.jpg', r.a);
  ok('新出題卡讀素材卡的放大縮小起點（fx.zoom＝focusBox）', r.a && r.a.box && r.a.box.zoom.join() === '40,4,18,36' && r.a.focus.join() === '40,4,18,36', r.a);
  ok('素材有 zoom＋mosaic → 一張一種：只出放大縮小（出題卡勾兩種也一樣）', r.a && r.a.eff.join() === 'zoom' && !r.a.box.mosaic, r.a);
  ok('素材沒有特效框 → 全圖（出題卡勾放大縮小、馬賽克也一樣）', r.b && r.b.eff.join() === 'swap', r.b);
  ok('素材只有 mosaic → 馬賽克（整張框照用）', r.e && r.e.eff.join() === 'mosaic' && r.e.box.mosaic.join() === '0,0,100,100', r.e);
  ok('馬賽克：只有題目 → 最模糊 → 清楚一點 → 原圖 → 解答（第 4 步公布；12-26 起第 0 步只出題目）', r.e && r.e.reveal === 4, r.e);
  ok('放大縮小：只有題目 → 起點 → 縮小一段 → 原圖 → 解答（第 4 步公布；12-26 起第 0 步只出題目）', r.zoomReveal === 4, r.zoomReveal);
  ok('猜台詞跟著素材卡的馬賽克', r.g && r.g.join() === 'mosaic', r.g);
  ok('新格式 effect 放大縮小＋zoom：放大縮小，起點＝zoom（出題卡勾馬賽克也一樣）', r.n7 && r.n7.eff.join() === 'zoom' && r.n7.box.zoom.join() === '40,4,18,36' && r.n7.focus.join() === '40,4,18,36', r.n7);
  ok('新格式 effect 馬賽克：整張馬賽克（沒有範圍框）；shows 空陣列的提問不出', r.n8 && r.n8.eff.join() === 'mosaic' && !r.n8.box && !r.n8.quote, r.n8);
  ok('出題卡 asks：只出列出的提問（pic-988 出猜台詞、猜作品，不看 shows 的猜人物）；空清單整張不出（pic-987）', added.includes('pic-988-quote') && added.includes('pic-988-work') && !added.includes('pic-988-person1') && !added.some((x) => x.startsWith('pic-987')), added);
  ok('新格式 effect 放大縮小但沒有 zoom 框：當全圖', r.n9 && r.n9.join() === 'swap', r.n9);
  ok('有 effect 時不看舊 fx（effect 無特效＋舊 fx.zoom → 全圖）', r.n89 && r.n89.join() === 'swap', r.n89);
  ok('品牌卡：題目圖＝image、答案產品圖＝image2、展示台照舊；沒有特效框＝全圖', r.c && r.c.img === 'samples/media/el-puma-logo.webp' && r.c.ans === 'samples/media/el-puma-cut.webp' && r.c.layout === 'brand' && r.c.eff.join() === 'swap', r.c);
  ok('只允許插圖、不採用、未審查的素材不出看圖題（pic-991、992、995）', !added.some((x) => /pic-99[125]/.test(x)), added);
  ok('一般題目 {"mid"} 換成素材卡的圖', r.d === 'samples/media/el-conan.jpg', r.d);
  ok('一般題目引用不能當插圖的素材（只允許單獨出題、未審查）整題不出', !added.includes('anime-991') && !added.includes('anime-992'), added);
  await ctx.close();
  // 二、單題預覽新卡題目與插圖題
  for (const [id, fx] of [['pic-997-person1', ''], ['pic-998-person1', ''], ['pic-994-brand', ''], ['anime-990', '']]) {
    ({ ctx, p } = await open(browser, true, `index.html?preview=${id}${fx ? '&effect=' + fx : ''}`));
    await sleep(800);
    const s = await p.evaluate(() => ({ img: [...document.querySelectorAll('#qbody img')].map((i) => i.getAttribute('src').split('/').pop()), miss: !!document.querySelector('.preview-miss, .ps-head h1') && /沒有開啟/.test(document.body.textContent) }));
    ok(`單題預覽 ${id}${fx ? ' ' + fx : ''}：有題目、圖片是素材卡的圖`, !s.miss && s.img.some((x) => /^el-/.test(x)), s);
    await p.screenshot({ path: path.join(SHOT, `${id}${fx ? '_' + fx : ''}_題目.png`) });
    for (let i = 0; i < 4; i++) { if (await p.evaluate(() => document.getElementById('stage').classList.contains('is-revealed'))) break; await p.keyboard.press('ArrowRight'); await sleep(900); }
    await sleep(1500);
    await p.screenshot({ path: path.join(SHOT, `${id}${fx ? '_' + fx : ''}_公布.png`) });
    await ctx.close();
  }
  await browser.close();
  ok('頁面沒有程式錯誤', !errors.length, errors.slice(0, 5));
  console.log(`\n通過 ${pass}，失敗 ${fail}`);
  process.exit(fail ? 1 : 0);
})();
