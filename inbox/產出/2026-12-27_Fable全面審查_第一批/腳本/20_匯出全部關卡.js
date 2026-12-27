// 匯出全部關卡（題組關卡、單獨關卡、示範關）實際會出的題目，給複查用。用法：node 20_匯出全部關卡.js（先開 python3 -m http.server 8765）
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
(async () => {
  const b = await chromium.launch(); const c = await b.newContext({ serviceWorkers: 'block' }); const p = await c.newPage();
  await p.goto(`http://localhost:${process.env.PORT || 8765}/index.html`); await p.waitForSelector('[data-act="start"]'); await p.waitForTimeout(3000);
  const d = await p.evaluate(() => {
    const Q = window.QUIZ;
    const one = (r) => ({ key: r.key, name: r.name, desc: r.desc, type: r.type, topic: r.topic, category: r.category, hidden: !!r.hidden, series: !!Q.isSeries(r), music: !!r.music, mode: r.mode, song: r.song || null, theme: !!Q.roundTheme(r), n: Q.roundN(r), ids: r.ids, qs: Q.roundQs(r).map((q) => JSON.parse(JSON.stringify(q))) });
    return { rounds: Q.rounds.map(one), free: Q.freeRounds.map(one), groups: Q.groups };
  });
  fs.writeFileSync(path.join(__dirname, '..', '資料', '全部關卡.json'), JSON.stringify(d, null, 1)); console.log(d.rounds.length, d.free.length); await b.close();
})();
