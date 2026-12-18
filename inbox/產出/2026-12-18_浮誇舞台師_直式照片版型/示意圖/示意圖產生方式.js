const { chromium } = require('playwright');
const BASE = `
#qbody.pt{display:block!important}
#qbody.pt>.q-text{text-align:left!important}
#qbody.pt .pt-left{display:flex;flex-direction:column;justify-content:center;gap:20px;margin-top:24px}
#qbody.pt .opts{display:grid!important;grid-template-columns:1fr!important;gap:14px}
#qbody.pt .opt{padding-top:10px!important;padding-bottom:10px!important;min-height:0!important}
#qbody.pt .q-note{margin:0}
.hints{display:none!important}
.pt-fig{position:absolute;z-index:3;overflow:hidden;border-radius:26px;box-shadow:0 18px 50px rgba(0,0,0,.45);outline:4px solid rgba(255,255,255,.14)}
.pt-fig img{width:100%;height:100%;object-fit:cover;display:block}
.pt-ans{border-radius:22px;padding:28px 34px;background:rgba(255,255,255,.08);border:3px solid #ffd54a}
.pt-ans small{display:block;font-size:30px;opacity:.75;margin-bottom:8px}
.pt-ans b{display:block;font-size:72px;line-height:1.15;color:#ffd54a}
.pt-ans span{display:block;font-size:30px;line-height:1.5;opacity:.85;margin-top:14px}
`;
const V = {
  // 甲：題目整行在上，照片寬 1/3（640），從題目下方到畫面底
  A: { css: `.pt-fig{right:56px;bottom:56px;width:620px;top:var(--ft)}
#qbody.pt .pt-left{margin-right:640px;padding-right:56px}
.q-progress{margin-right:700px}`, top: true },
  // 乙：照片從頂到底、寬 810（約 42%，剛好 3:4），題目與選項在左側
  B: { css: `.pt-fig{right:56px;top:56px;bottom:56px;width:726px}
#screen .qs{padding-right:830px!important}
#qbody.pt .pt-left{padding-right:40px}
#qbody.pt .q-text{padding-right:40px}
#qbody.pt .opts{gap:10px}
#qbody.pt .opt{padding-top:4px!important;padding-bottom:4px!important}
#qbody.pt .pt-left{margin-top:12px;gap:14px}
#qbody.pt .q-note{font-size:28px}`, top: false },
};
async function shot(p, v, id, name, mode, reveal) {
  await p.goto(`http://localhost:8790/index.html?preview=${id}`); await p.waitForTimeout(2200);
  if (!reveal && mode === 'choice') { await p.keyboard.press('ArrowRight'); await p.waitForTimeout(1500); }
  if (reveal) { for (let i=0;i<6;i++){ if (await p.$('#stage.is-revealed')) break; await p.keyboard.press('ArrowRight'); await p.waitForTimeout(900);} }
  await p.addStyleTag({ content: BASE + V[v].css });
  await p.evaluate(({ mode, reveal, top }) => {
    const b = document.querySelector('#qbody'); b.classList.add('pt');
    const left = document.createElement('div'); left.className = 'pt-left';
    if (mode === 'choice') { const o = b.querySelector('.opts'), n = b.querySelector('.q-note'); left.append(o); if (n) left.append(n); }
    else { const ban = b.querySelector('.e-banner'); const st = b.querySelector('.e-stage'); if (st) st.remove();
      if (reveal && ban) left.innerHTML = `<div class="pt-ans"><small>答案</small><b>${ban.querySelector('b').textContent}</b><span>${ban.querySelector('span').textContent}</span></div>`; }
    b.append(left);
    const st = document.querySelector('#stage');
    const f = document.createElement('div'); f.className = 'pt-fig'; f.innerHTML = '<img src="portrait_demo.jpg">';
    if (top) { const q = b.querySelector('.q-text').getBoundingClientRect(), s = st.getBoundingClientRect(); const k = 1080 / s.height; f.style.setProperty('--ft', Math.round((q.bottom - s.top) * k + 24) + 'px'); }
    st.append(f);
  }, { mode, reveal, top: V[v].top });
  await p.waitForTimeout(2500);
  await p.screenshot({ path: `out2/${v === 'A' ? '甲' : '乙'}_${name}.png` });
}
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  for (const v of ['A', 'B']) {
    await shot(p, v, 'anime-330', '1_選擇題_出選項', 'choice', false);
    await shot(p, v, 'anime-330', '2_選擇題_公布', 'choice', true);
    await shot(p, v, 'anime-309', '3_問答題_公布', 'open', true);
  }
  await b.close();
})();
