/* 手機搶答（F-12）：排名規則、時間顯示、QR code。投影（js/app.js）使用；各組手機 team.html 不需要這支。
   d＝按下時間與「倒數結束」的差（秒）：≥ 0 是倒數結束後才按（越小越前面），< 0 是太早按（越接近 0 越前面）。
   差不到 0.03 秒算同時按：分數低的組先答，分數也一樣就比隨機數 r（開始倒數時每組各抽一個，同一題不變）。 */
(function () {
  const Q = window.QUIZ;
  const SAME = 0.03;
  // items：[{ team, d, score, r }] → { order：回答順序（倒數結束後按的在前、太早按的在後）, list：實際按下時間由早到晚（名次畫面由上往下） }
  function rank(items) {
    const cmp = (a, b) => a.score - b.score || a.r - b.r;
    const groups = (arr) => {
      const out = [];
      arr.forEach((x) => { const g = out[out.length - 1]; if (g && Math.abs(x.d - g[0].d) < SAME) g.push(x); else out.push([x]); });
      return out.map((g) => g.slice().sort(cmp));
    };
    const late = groups(items.filter((x) => x.d >= 0).sort((a, b) => a.d - b.d)).flat();
    const earlyG = groups(items.filter((x) => x.d < 0).sort((a, b) => b.d - a.d));   // 越接近 0 越前面
    return { order: late.concat(earlyG.flat()), list: earlyG.slice().reverse().flat().concat(late) };
  }
  const fmt = (d) => (d < 0 ? '−' : '＋') + Math.abs(d).toFixed(2) + ' 秒';
  const qr = (url) => {
    if (!url || !window.qrcode) return '';
    const g = window.qrcode(0, 'M'); g.addData(url); g.make();
    return g.createSvgTag({ cellSize: 10, margin: 2, scalable: true });
  };
  Q.buzz = { SAME, rank, fmt, qr };
})();
