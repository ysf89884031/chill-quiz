// 素材卡改版（投影端）實測：出題卡用 mid 指向 bank/materials.json 的素材卡、一般題目用 {"mid"} 當插圖。
// 不動題庫：攔截網路請求，在真的 bank/materials.json 後面加幾張假素材卡，並在 bank/pic.js、bank/anime.js 後面加幾張測試用的卡與題目。
// 檢查：①真實資料：每張出題卡都找得到素材卡、展開的題目都有圖、沒有已取消的展示方式；加測試卡後真實題目一題不少 ②新出題卡讀素材卡的圖與特效框 ③不採用／未核准／只允許插圖的素材不出題
// ④沒有 fx.zoom 的素材拿掉放大縮小 ⑤一般題目 {"mid"} 顯示素材卡的圖 ⑥單題預覽能開新卡的題目。截圖存 inbox/產出/2026-12-19_浮誇舞台師_素材卡改版/截圖/
// 用法：python3 -m http.server 8765 &；NODE_PATH=$(npm root -g) node tests/舞台師/素材卡改版.js
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const SHOT = path.join(ROOT, 'inbox', '產出', '2026-12-19_浮誇舞台師_素材卡改版', '截圖');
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
];
const OFF = { 猜作品: [], 猜台詞: [], 猜招式: [], 猜地點: [], 猜物品: [], 猜品牌: [] };
const CARDS = [
  { id: 'pic-990', mid: 'M-9990', domain: '影視動漫', tags: ['#火影忍者'], work: '火影忍者', people: [{ name: '漩渦鳴人', note: '測試' }], shows: Object.assign({}, OFF, { 猜人物: ['放大縮小', '馬賽克'] }) },
  { id: 'pic-991', mid: 'M-9991', domain: '影視動漫', tags: ['#名偵探柯南'], work: '名偵探柯南', people: [{ name: '江戶川柯南' }], shows: Object.assign({}, OFF, { 猜人物: ['全圖'] }) },
  { id: 'pic-992', mid: 'M-9992', domain: '影視動漫', tags: ['#火影忍者'], people: [{ name: '漩渦鳴人' }], shows: Object.assign({}, OFF, { 猜人物: ['全圖'] }) },
  { id: 'pic-993', mid: 'M-9993', domain: '影視動漫', tags: ['#名偵探柯南'], people: [{ name: '江戶川柯南' }], shows: Object.assign({}, OFF, { 猜人物: ['放大縮小', '馬賽克'] }) },
  { id: 'pic-994', mid: 'M-9994', domain: '品牌', tags: ['#PUMA'], brand: 'PUMA', logo: true, cutout: true, shows: Object.assign({}, OFF, { 猜品牌: ['馬賽克'] }) },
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
      noImg: qs.filter((q) => !Q.blk(q.question).image).map((q) => q.id), fx: [...fs0],
      badIllus: [...new Set(Object.values(Q.bank).flat().filter((q) => !q.element && [q.question, q.answer].concat(q.wrong || []).some((b) => b && b.mid && !((Q.matOf(b.mid) || {}).state === '已核准' && (Q.matOf(b.mid) || {}).illus))).map((q) => q.id))] };
  });
  ok('真實資料：每張出題卡都找得到素材卡', real.cards > 0 && real.noMat.length === 0, { cards: real.cards, noMat: real.noMat.slice(0, 5) });
  ok('真實資料：展開的題目都有圖', real.qs > 0 && real.noImg.length === 0, { qs: real.qs, noImg: real.noImg.slice(0, 5) });
  ok('真實資料：題庫裡沒有引用不能當插圖素材的一般題目', real.badIllus.length === 0, real.badIllus);
  ok('真實資料：只有全圖（swap／猜台詞 mask）、馬賽克、放大縮小', real.fx.every((e) => ['swap', 'mask', 'mosaic', 'zoom'].includes(e)), real.fx);
  await ctx.close();
  ({ ctx, p } = await open(browser, true));
  const withM = await p.evaluate(ids);
  const added = withM.filter((x) => !base.includes(x)), lost = base.filter((x) => !withM.includes(x));
  ok('加了測試卡後，真實題目一題都沒少', lost.length === 0, lost.slice(0, 5));
  ok('新增的題目只有測試卡與測試一般題目', added.join() === ['anime-990', 'pic-990-person1', 'pic-993-person1', 'pic-994-brand'].join(), added);
  const r = await p.evaluate(() => {
    const Q = window.QUIZ, f = (id) => Object.values(Q.bank).flat().find((q) => q.id === id) || null;
    const a = f('pic-990-person1'), b = f('pic-993-person1'), c = f('pic-994-brand'), d = f('anime-990');
    return { a: a && { img: a.question.image, eff: a.effects, box: a.fxBox, focus: a.focusBox }, b: b && { eff: b.effects, box: b.fxBox || null },
      c: c && { img: c.question.image, ans: Q.blk(c.answer).image, layout: c.layout }, d: d && Q.blk(d.question).image };
  });
  ok('新出題卡讀素材卡的圖', r.a && r.a.img === 'samples/media/el-naruto.jpg', r.a);
  ok('新出題卡讀素材卡的特效框（放大縮小起點＝fx.zoom、馬賽克範圍＝fx.mosaic）', r.a && r.a.box && r.a.box.zoom.join() === '40,4,18,36' && r.a.box.mosaic.join() === '30,0,40,60' && r.a.focus.join() === '40,4,18,36', r.a);
  ok('勾了放大縮小＋馬賽克 → 兩種都出', r.a && r.a.eff.join() === 'zoom,mosaic', r.a && r.a.eff);
  ok('素材沒有 fx.zoom → 拿掉放大縮小，只剩馬賽克', r.b && r.b.eff.join() === 'mosaic', r.b);
  ok('品牌卡：題目圖＝image、答案產品圖＝image2、展示台照舊', r.c && r.c.img === 'samples/media/el-puma-logo.webp' && r.c.ans === 'samples/media/el-puma-cut.webp' && r.c.layout === 'brand', r.c);
  ok('只允許插圖、不採用、未審查的素材不出看圖題（pic-991、992、995）', !added.some((x) => /pic-99[125]/.test(x)), added);
  ok('一般題目 {"mid"} 換成素材卡的圖', r.d === 'samples/media/el-conan.jpg', r.d);
  ok('一般題目引用不能當插圖的素材（只允許單獨出題、未審查）整題不出', !added.includes('anime-991') && !added.includes('anime-992'), added);
  await ctx.close();
  // 二、單題預覽新卡題目與插圖題
  for (const [id, fx] of [['pic-990-person1', 'zoom'], ['pic-990-person1', 'mosaic'], ['pic-994-brand', ''], ['anime-990', '']]) {
    ({ ctx, p } = await open(browser, true, `index.html?preview=${id}${fx ? '&effect=' + fx : ''}`));
    await sleep(800);
    const s = await p.evaluate(() => ({ img: [...document.querySelectorAll('#qbody img')].map((i) => i.getAttribute('src').split('/').pop()), miss: !!document.querySelector('.preview-miss, .ps-head h1') && /沒有開啟/.test(document.body.textContent) }));
    ok(`單題預覽 ${id}${fx ? ' ' + fx : ''}：有題目、圖片是素材卡的圖`, !s.miss && s.img.some((x) => /^el-/.test(x)), s);
    await p.screenshot({ path: path.join(SHOT, `${id}${fx ? '_' + fx : ''}_題目.png`) });
    for (let i = 0; i < 3; i++) { await p.keyboard.press('ArrowRight'); await sleep(900); }
    await sleep(1500);
    await p.screenshot({ path: path.join(SHOT, `${id}${fx ? '_' + fx : ''}_公布.png`) });
    await ctx.close();
  }
  await browser.close();
  ok('頁面沒有程式錯誤', !errors.length, errors.slice(0, 5));
  console.log(`\n通過 ${pass}，失敗 ${fail}`);
  process.exit(fail ? 1 : 0);
})();
