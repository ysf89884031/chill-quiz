// 匯出 5 個舊題組實際會出的題目（含關卡覆寫、圖片題展開後的樣子）。用法：python3 -m http.server 8765 & 後 node 00_匯出題目.js
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
(async () => {
  const b = await chromium.launch(); const c = await b.newContext({ serviceWorkers: 'block' }); const p = await c.newPage();
  await p.goto(`http://localhost:${process.env.PORT || 8765}/index.html`); await p.waitForSelector('[data-act="start"]'); await p.waitForTimeout(3000);
  const d = await p.evaluate(() => {
    const Q = window.QUIZ, out = { groups: [], rounds: {} };
    const one = (r) => ({ key: r.key, name: r.name, desc: r.desc, type: r.type, topic: r.topic, series: !!r.series, mode: r.mode, modeText: r.modeText, scoring: r.scoring, song: r.song || null, n: r.ids.length, ids: r.ids, qs: Q.roundQs(r).map((q) => JSON.parse(JSON.stringify(q))) });
    for (const g of Q.groups) { out.groups.push({ key: g.key, name: g.name, desc: g.desc, chase: g.chase, rounds: g.rounds }); for (const k of g.rounds) { const r = Q.findRound(k); if (r && !out.rounds[k]) out.rounds[k] = one(r); } }
    return out;
  });
  fs.writeFileSync(path.join(__dirname, '..', '資料', '題組題目.json'), JSON.stringify(d, null, 1)); console.log(Object.keys(d.rounds).length, '關'); await b.close();
})();
