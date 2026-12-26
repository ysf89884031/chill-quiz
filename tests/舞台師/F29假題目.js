// F29小修正.js 用的假題目：不改 bank/，用測試瀏覽器攔截 bank/cold.js（尾端加假題目）與 bank/rounds.json（加假關卡）
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const svg = (w, h, c) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="${c}"/><circle cx="${w / 2}" cy="${h / 2}" r="${Math.min(w, h) / 3}" fill="#fff" opacity=".5"/></svg>`;
const base = (id, o) => Object.assign({ id, type: 'choice', level: 1, domain: '生活常識', play: '知識問答', tags: ['#生活'] }, o);
const TEXT = '這個故事發生在清朝末年的一座小鎮上，主角是一位開藥鋪的年輕人，請問他後來成為哪一位名醫？';
const NOTE = '這是公布後的說明文字，故意寫得長一點，用來看說明會不會跑到計分板後面，或是被計分板蓋住看不清楚。';
const img = (n) => ({ image: `f29img/o${n}.svg`, text: `選項名稱${n}` });
const QS = [
  base('cold-901', { question: TEXT, answer: '黃飛鴻', wrong: ['方世玉', '霍元甲', '葉問'], note: NOTE }),                      // S-11
  base('cold-902', { question: TEXT, answer: '北極熊小隊的家', wrong: ['台北一零一大樓', '阿里山森林鐵路', '日月潭纜車站', '墾丁國家公園'], note: NOTE }),   // 5 個
  base('cold-903', { question: TEXT, answer: '北極熊小隊的家', wrong: ['台北一零一大樓', '阿里山森林鐵路', '日月潭纜車站', '墾丁國家公園', '高雄愛河遊船'], note: NOTE }),   // 6 個
  base('cold-904', { type: 'truefalse', question: '企鵝住在北極，北極熊住在南極。', answer: false, wrong: undefined, note: NOTE }),
  base('cold-905', { question: '下面哪一張是正確的圖？', answer: img(1), wrong: [img(2), img(3), img(4), img(5)], note: NOTE }),            // 5 個圖片
  base('cold-906', { question: '下面哪一張是正確的圖？', answer: img(1), wrong: [img(2), img(3), img(4), img(5), img(6)] }),           // 6 個圖片
  base('cold-907', { question: { text: TEXT, image: 'f29img/tall.svg' }, answer: '黃飛鴻', wrong: ['方世玉', '霍元甲', '葉問'], note: NOTE }),   // 直式照片
  base('cold-908', { type: 'fill', question: '{我對你的景仰之情}，有如滔滔江水\n連綿不絕，又有如黃河氾濫一發不可收拾！', image: 'f29img/wide.svg' }),   // 字數標籤
  base('cold-909', { type: 'open', question: '世界上最高的山是哪一座？', answer: '聖母峰', wrong: undefined }),
  base('cold-910', { question: { text: '請看圖片，這是什麼地方？', image: 'f29img/wide.svg' }, answer: '黃飛鴻', wrong: ['方世玉', '霍元甲', '葉問', '蘇乞兒', '梁贊'], note: NOTE }),   // 圖片題 6 選項
  base('cold-911', { type: 'open', question: { text: '這首歌是誰唱的？', audio: 'f29img/song.wav' }, answer: '測試歌手', wrong: undefined }),   // S-7 聽歌題（4 秒）
  base('cold-922', { question: { text: TEXT, image: 'f29img/tall.svg' }, answer: '黃飛鴻', wrong: ['方世玉', '霍元甲', '葉問', '蘇乞兒', '梁贊'], note: NOTE }),   // 直式照片 6 選項
];
for (let i = 912; i <= 921; i++) QS.push(base('cold-' + i, { question: `第 ${i - 911} 題的測試題目`, answer: '甲', wrong: ['乙', '丙', '丁'] }));
const PAD = ['cold-912', 'cold-913', 'cold-914', 'cold-915', 'cold-916', 'cold-917', 'cold-918', 'cold-919', 'cold-920'];
const free = (key, name, first, extra) => Object.assign({ key, name, category: '知識題', topic: '冷知識', ids: first.concat(PAD) }, extra);
const FREE = QS.filter((q) => +q.id.slice(5) < 912 || +q.id.slice(5) > 921).map((q) => free('f29-' + q.id.slice(5), '假題 ' + q.id.slice(5), [q.id]));
// S-13：系列關卡三種（正常、只有 1 題、第 1 題沒素材）
const SERIES = [
  { key: 'F29OK', name: '系列關卡：正常', series: true, ids: ['cold-911'].concat(PAD) },
  { key: 'F29ONE', name: '系列關卡：只有一題', series: true, ids: ['cold-911'] },
  { key: 'F29NOMAT', name: '系列關卡：第一題沒素材', series: true, ids: ['cold-912', 'cold-913', 'cold-914', 'cold-915', 'cold-916', 'cold-917', 'cold-918', 'cold-919', 'cold-920'] },
];
// 4 秒單音 WAV
function wav(sec) {
  const rate = 8000, n = rate * sec, b = Buffer.alloc(44 + n);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate, 28); b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34); b.write('data', 36); b.writeUInt32LE(n, 40);
  for (let i = 0; i < n; i++) b[44 + i] = 128 + Math.round(20 * Math.sin(i / 3));
  return b;
}
const COL = ['#e53950', '#2f8fff', '#1fae6a', '#f39c12', '#d6489a', '#12a5b8'];
async function install(ctx) {
  await ctx.route('**/bank/rounds.json*', (r) => {
    const d = JSON.parse(fs.readFileSync(path.join(ROOT, 'bank/rounds.json'), 'utf8'));
    d.freeRounds = FREE.concat(d.freeRounds || []); d.rounds = d.rounds.concat(SERIES);
    r.fulfill({ contentType: 'application/json', body: JSON.stringify(d) });
  });
  await ctx.route(/\/bank\/cold\.js(\?|$)/, (r) => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(ROOT, 'bank/cold.js'), 'utf8') + `\n;window.QUIZ.addQuestions('cold', ${JSON.stringify(QS)});` }));
  await ctx.route('**/f29img/*', (r) => {
    const u = r.request().url();
    if (/song\.wav/.test(u)) return r.fulfill({ contentType: 'audio/wav', body: wav(4) });
    const m = /o(\d)\.svg/.exec(u);
    r.fulfill({ contentType: 'image/svg+xml', body: m ? svg(600, 600, COL[m[1] - 1]) : /tall/.test(u) ? svg(900, 1200, '#35507a') : svg(1600, 900, '#35507a') });
  });
}
module.exports = { install };
