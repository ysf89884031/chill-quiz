// 補測：6 組都答對時，畫面下方的加分卡會不會一直蓋住公布後的說明文字（T18 截圖看到蓋住）。
// 用法：NODE_PATH=/opt/node-tools/node_modules PORT=<自己的連線程式埠> node 20_六組加分卡蓋說明.js
const T = require('./20_共用');
const fs = require('fs'), path = require('path');
const { sleep, until } = T;
const out = []; const log = (...a) => { console.log(...a); out.push(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ')); };
const measure = (p) => p.evaluate(() => {
  const R = (e) => e.getBoundingClientRect(), note = document.querySelector('#qbody .q-note');
  const cards = [...document.querySelectorAll('#stage *')].filter((e) => /^\d\s*\S+.*\+\d$/.test(e.innerText ? e.innerText.replace(/\s+/g, ' ').trim() : '') && R(e).width > 100 && R(e).width < 600 && R(e).top > 700 && +getComputedStyle(e).opacity > 0.3);
  const top = cards.length ? Math.min(...cards.map((e) => R(e).top)) : null, nr = note ? R(note) : null;
  return { 加分卡數: new Set(cards.map((e) => Math.round(R(e).left))).size, 加分卡上緣: top && Math.round(top), 加分卡類別: [...new Set(cards.map((e) => e.className))].slice(0, 3), 說明下緣: nr && Math.round(nr.bottom), 說明上緣: nr && Math.round(nr.top), 蓋住說明: !!(top && nr && top < nr.bottom - 2) };
});
(async () => {
  for (const n of [4, 5, 6]) {
    const s = await T.session(n + '組', n);
    await s.toGroup(0); await s.round('anime1');
    await s.countdown(); await s.phones[0].waitForSelector('.s4 [data-k]:not([disabled])', { timeout: 7000 });
    const k = await s.ansIdx();
    await Promise.all(s.phones.map((p) => p.locator(`[data-k="${k}"]`).dispatchEvent('pointerdown')));
    await until(s.revealed, 12000);
    for (const t of [1, 4, 8, 15]) { await sleep(t === 1 ? 1000 : (t - [1, 1, 4, 8][[1, 4, 8, 15].indexOf(t)]) * 1000); log(`${n} 組全部答對，公布後 ${t} 秒：`, await measure(s.proj)); if (n === 6 && t === 8) { await s.shot('六組加分卡_公布後8秒'); await s.keep('T23_6組都答對_公布8秒後加分卡仍蓋住說明'); } if (n === 4 && t === 8) await s.shot('四組加分卡_公布後8秒'); }
    await s.close();
  }
  fs.writeFileSync(path.join(__dirname, '..', '資料', '六組加分卡蓋說明_實測紀錄.txt'), out.join('\n'));
  await T.close();
})().catch((e) => { console.error(e); process.exit(2); });
