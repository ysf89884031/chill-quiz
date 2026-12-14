// F-14 圖片素材核准與使用狀態：實測
// 用法：python3 -m http.server 8765 &  然後  NODE_PATH=$(npm root -g) node tests/舞台師/素材狀態.js
// 輸出（截圖與報告）：inbox/產出/2026-12-14_浮誇舞台師_F14修正/
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const BASE = process.env.BASE || 'http://localhost:8765/';
const ROOT = path.join(__dirname, '..', '..');
const OUT = path.join(ROOT, 'inbox', '產出', '2026-12-14_浮誇舞台師_F14修正');
fs.mkdirSync(OUT, { recursive: true });
const REPORT = []; let fails = 0;
const say = (s) => { console.log(s); REPORT.push(s); };
const ok = (name, cond, extra) => { say(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra !== undefined ? '  → ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)) : ''}`); if (!cond) fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ROUNDS = JSON.parse(fs.readFileSync(path.join(ROOT, 'bank', 'rounds.json'), 'utf8'));

async function newPage(browser, o) {
  o = o || {};
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1, permissions: ['clipboard-read', 'clipboard-write'] });
  const p = await ctx.newPage(); const errs = [];
  p.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  if (o.review) await p.route('**/bank/review.json*', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(o.review) }));
  await p.goto(BASE + 'editor.html');
  await p.waitForFunction(() => window.ED && ED.items && ED.items.length > 100 && ED.rounds && ED.rounds.length && ED.cur && ED.mr, null, { timeout: 60000 });
  await sleep(800);
  return { p, ctx, errs };
}
const state = (p) => p.evaluate(() => ({ n: document.querySelector('#copy').textContent, keys: Object.keys(ED.draft), extra: ED.extraPending(), lines: ED.mr.pendingLines() }));
const exportText = (p) => p.evaluate(() => { document.querySelector('#copy').click(); const t = document.querySelector('#out').value; document.querySelector('#close').click(); return t; });
const ready = (p) => p.waitForFunction(() => { const c = document.querySelector('#cv'); return c && c.dataset.ready; }, null, { timeout: 10000 });

// ---- 獨立用資料算：每張素材卡的使用處（rounds.json 與 groups）----
function expectedUsage(cards) {
  // 示範關（rounds.json 的 demo）不算使用處（老大 12-14）
  const rl = [].concat(ROUNDS.rounds || [], ROUNDS.freeRounds || []);
  const out = {};
  cards.forEach((c) => { out[c.id] = []; });
  rl.forEach((r) => {
    const gs = (ROUNDS.groups || []).filter((g) => g.rounds.includes(r.key));
    const places = gs.length ? gs.map((g) => g.name) : ['獨立關卡'];
    cards.forEach((c) => {
      const ids = r.ids.filter((id) => id.startsWith(c.id + '-') || id === c.id);
      if (ids.length) places.forEach((pl) => out[c.id].push(`${pl}・${r.name}`));
    });
  });
  return out;
}

(async () => {
  const browser = await chromium.launch();
  const t0 = Date.now();
  const allErrs = [];
  try {
    // ================= 1. 使用處數字 =================
    const A = await newPage(browser);
    const cards = await A.p.evaluate(() => ED.items.filter((x) => x.tab === 'image' && x.element && x.raw.mid).map((x) => ({ uid: x.uid, id: x.id, mid: x.raw.mid, ids: ED_Q.expandElement(Object.assign({}, x.raw)).map((q) => q.id) })));
    ok('圖片素材卡 86 張、都有 mid', cards.length === 86 && new Set(cards.map((c) => c.mid)).size === 86, cards.length);
    const noMid = await A.p.evaluate(() => ED.items.filter((x) => x.tab === 'image' && !(x.element && x.raw.mid)).length);
    say(`（圖片分頁沒有 mid 的卡：${noMid} 張，維持舊的題號核准）`);
    const exp = expectedUsage(cards);
    const cnt = { none: 0, one: 0, multi: 0 }; cards.forEach((c) => { const n = exp[c.id].length; if (n === 0) cnt.none++; else if (n === 1) cnt.one++; else cnt.multi++; });
    say(`資料另外算（rounds.json＋groups）：未使用 ${cnt.none} 張、單處 ${cnt.one} 張、多處(≥2) ${cnt.multi} 張；合計 ${cnt.none + cnt.one + cnt.multi}`);
    // 資料驗證：rounds 的題號都對得到素材卡的展開題號（unitOf／unitsAll）
    const val = await A.p.evaluate(() => { let tot = 0, bad = []; const all = ED.rounds.concat(ED.freeRounds); all.forEach((r) => r.ids.forEach((id) => { const u = ED.mr.unitOf(id); const card = ED.items.find((x) => x.element && x.raw.mid && id.startsWith(x.id + '-')); if (card) { tot++; if (!u || u.it !== card) bad.push(id); } })); return { tot, bad }; });
    ok('rounds.json 裡的素材卡題號都能對到 unitOf（題號、素材卡一致）', val.bad.length === 0 && val.tot > 0, `${val.tot} 個題號，對不上 ${val.bad.length}`);
    // 畫面：逐張開啟，讀右欄「已使用：N 處」與處所；左欄標籤（用核准篩選讓全部摺疊區展開）
    const dom = await A.p.evaluate(() => {
      const res = {};
      ED.items.filter((x) => x.element && x.raw.mid).forEach((x) => {
        ED.open(x.uid);
        const t = document.querySelector('#i2-usage');
        res[x.id] = { head: t.querySelector('.i2use').textContent, places: [...t.querySelectorAll('li b')].map((b) => b.textContent), warn: !!t.querySelector('.i2warn'), multiCb: t.querySelector('[data-multi]').checked, ids: [...t.querySelectorAll('li small')].map((s) => s.textContent) };
      });
      return res;
    });
    let badN = 0, badP = 0, badIds = 0;
    cards.forEach((c) => {
      const e = exp[c.id], d = dom[c.id], n = e.length;
      const head = n ? `已使用：${n} 處` : '未使用';
      if (d.head !== head) { badN++; say(`  FAIL ${c.id} 畫面「${d.head}」 資料 ${n}`); }
      if (JSON.stringify(d.places.slice().sort()) !== JSON.stringify(e.slice().sort())) { badP++; say(`  FAIL ${c.id} 處所 ${JSON.stringify(d.places)} vs ${JSON.stringify(e)}`); }
      if (d.warn !== (n >= 2)) badN++;
      // 每個處所的題號：必須都以這張卡的 id 開頭
      if (!d.ids.every((s) => s.split('、').every((q) => q.startsWith(c.id + '-')))) badIds++;
    });
    ok('86 張卡右欄「已使用 N 處」與資料一致', badN === 0, `不一致 ${badN}`);
    ok('86 張卡的使用處（題組・關卡／獨立關卡・關卡）與資料一致', badP === 0, `不一致 ${badP}`);
    ok('使用處列出的題號都屬於這張卡', badIds === 0);
    const dcnt = { none: 0, one: 0, multi: 0 }; Object.values(dom).forEach((d) => { const m = /已使用：(\d+)/.exec(d.head); const n = m ? +m[1] : 0; if (n === 0) dcnt.none++; else if (n === 1) dcnt.one++; else dcnt.multi++; });
    ok('畫面數字：未使用／單處／多處與資料相同', JSON.stringify(dcnt) === JSON.stringify(cnt), `畫面 ${JSON.stringify(dcnt)}；資料 ${JSON.stringify(cnt)}`);
    // 示範關不算使用處（老大 12-14）：三張只出現在示範關＋少數關卡的卡
    const demoIds = new Set(ROUNDS.demo.ids);
    const dm = ['pic-005', 'pic-038', 'brand-017'].map((id) => [id, exp[id].length, dom[id].head, dom[id].places.some((x) => /示範關/.test(x))]);
    ok('三張曾因示範關多算的卡（pic-005、pic-038 剩 1 處；brand-017 未使用）', dm.every((r) => r[1] === (r[0] === 'brand-017' ? 0 : 1) && r[2] === (r[1] ? '已使用：1 處' : '未使用')) && dm.every((r) => !r[3]), dm);
    ok('任何一張卡的右欄處所清單都沒有「示範關」', Object.values(dom).every((d) => !d.places.some((x) => /示範關/.test(x))) && demoIds.size > 0);
    // logo1 規則
    const logo1 = ROUNDS.rounds.find((r) => r.key === 'logo1');
    const gOf = (k) => ROUNDS.groups.filter((g) => g.rounds.includes(k)).map((g) => g.key);
    const other = ROUNDS.rounds.concat(ROUNDS.freeRounds).filter((r) => r.key !== 'logo1' && r.key.startsWith('logo'));
    say(`（logo1 在題組 ${gOf('logo1').join('、')}；其他 logo 關卡：${other.map((r) => r.key + '〔' + (gOf(r.key).join('、') || '獨立') + '〕').join('、') || '無'}）`);
    const lc = cards.filter((c) => logo1.ids.some((id) => id.startsWith(c.id + '-')));
    const lcSole = lc.filter((c) => exp[c.id].length === gOf('logo1').length);
    const lcStand = lc.filter((c) => other.some((r) => r.ids.some((id) => id.startsWith(c.id + '-'))));
    ok('logo1 的卡：題組 2～5 各算 1 處（4 處）', lc.length > 0 && lc.every((c) => exp[c.id].filter((x) => /題組/.test(x) && /猜 LOGO 1/.test(x)).length === gOf('logo1').length && dom[c.id].places.filter((x) => /題組/.test(x) && /猜 LOGO 1/.test(x)).length === gOf('logo1').length), `logo1 的卡 ${lc.length} 張；關聯題組數 ${gOf('logo1').length}`);
    if (lcStand.length) { const c = lcStand[0]; ok(`logo1 且在獨立關卡的卡 ${c.id}：題組處 ${gOf('logo1').length} ＋ 獨立關卡 1 = ${gOf('logo1').length + 1} 處`, dom[c.id].head === `已使用：${gOf('logo1').length + 1} 處` && dom[c.id].places.some((x) => /^獨立關卡・/.test(x)), dom[c.id].head); }
    else say('（沒有同時在 logo1 與獨立關卡的卡）');
    // 左欄標籤：用「待審」篩選讓全部展開，逐列讀
    await A.p.evaluate(() => document.querySelector('[data-i2a="wait"]').click()); await sleep(300);
    const left = await A.p.evaluate(() => { const o = {}; document.querySelectorAll('#list [data-uid]').forEach((b) => { if (!b.querySelector('.i2tgs')) return; const t = [...b.querySelectorAll('.i2tgs em')].map((e) => e.textContent); o[b.dataset.uid] = t; }); return { o, n: document.querySelectorAll('#list [data-uid]').length }; });
    let badL = 0;
    cards.forEach((c) => {
      const n = exp[c.id].length, t = (left.o[c.uid] || []).join('|');
      const want = n === 0 ? '未使用' : n >= 2 ? `多處使用 ${n}` : '已使用 1';
      if (!t.includes(want) || !t.includes('待審')) { badL++; say(`  FAIL 左欄 ${c.id}: ${t} 要有 ${want}`); }
    });
    ok('左欄 86 列：待審標記＋未使用／已使用 N／多處使用 N 與資料一致', badL === 0 && left.n === 89, `列數（含 3 張沒有 mid 的新上傳／舊格式卡） ${left.n}、不一致 ${badL}`);
    ok('console 沒有錯誤（使用處檢查）', A.errs.length === 0, A.errs.slice(0, 3));
    allErrs.push(...A.errs);
    await A.p.evaluate(() => document.querySelector('[data-i2f="all"]').click()); await sleep(200);

    // ================= 2. 全卡掃描：核准開關 × 允許多題 =================
    const scan = await A.p.evaluate(() => {
      const fails = [], seqLog = {}; let steps = 0;
      const S = () => ({ n: document.querySelector('#copy').textContent, keys: Object.keys(ED.draft).length, lines: ED.mr.pendingLines() });
      const ap = (mid, uid) => { ED.open(uid); const b = document.querySelector('#i2-approve [data-ap]'); if (b && !b.disabled) b.click(); return b ? b.dataset.ap : ''; };
      const mu = (uid) => { ED.open(uid); const c = document.querySelector('#i2-usage [data-multi]'); c.checked = !c.checked; c.dispatchEvent(new Event('change')); };
      const cards = ED.items.filter((x) => x.element && x.raw.mid);
      const approvedUnits = () => ED.mr.unitsAll().filter((u) => ED.mr.isApproved(u.id)).map((u) => u.id);
      cards.forEach((x) => {
        const mid = x.raw.mid, uid = x.uid, myIds = ED.mr.unitsAll().filter((u) => u.it === x).map((u) => u.id);
        const chk = (label, expN, expLines, expApproved) => {
          steps++;
          const s = S(), au = approvedUnits(), want = expApproved ? myIds.slice().sort().join() : '';
          const wantN = `儲存（${expN} 項）`;
          if (s.n !== wantN || JSON.stringify(s.lines) !== JSON.stringify(expLines) || s.keys !== 0 || au.slice().sort().join() !== want) fails.push({ x: x.id, label, got: [s.n, s.lines, s.keys, au.length], want: [wantN, expLines, expApproved ? myIds.length : 0] });
        };
        const L = (a) => JSON.stringify(a);
        const A_ = L({ approveMat: { mid } }), U_ = L({ unapproveMat: { mid } }), M1 = L({ multi: { mid, on: true } });
        chk('起點', 0, [], false);
        // S1 核准、取消
        ap(mid, uid); chk('核准', 1, [A_], true); ap(mid, uid); chk('取消核准', 0, [], false);
        // S2 核准、取消、核准、取消
        ap(mid, uid); ap(mid, uid); ap(mid, uid); chk('核准取消核准', 1, [A_], true); ap(mid, uid); chk('再取消', 0, [], false);
        // S3 允許多題開關
        mu(uid); chk('勾多題', 1, [M1], false); mu(uid); chk('取消多題', 0, [], false);
        // S4 核准＋多題穿插
        ap(mid, uid); mu(uid); chk('核准＋多題', 2, [A_, M1], true); ap(mid, uid); chk('取消核准留多題', 1, [M1], false); mu(uid); chk('多題關', 0, [], false);
        // S5 多題先、核准、多題關、取消
        mu(uid); ap(mid, uid); chk('多題先再核准', 2, [A_, M1], true); mu(uid); chk('關多題留核准', 1, [A_], true); ap(mid, uid); chk('取消核准', 0, [], false);
        // S6 穿插：核准、多題、多題、取消
        ap(mid, uid); mu(uid); mu(uid); chk('多題開關後', 1, [A_], true); ap(mid, uid); chk('回到0', 0, [], false);
        // 右欄顯示
        ED.open(uid);
        const side = document.querySelector('#i2-approve').textContent;
        if (!/還沒核准（待審）/.test(side) || !/核准這張素材/.test(side)) fails.push({ x: x.id, label: '右欄文字', side });
        seqLog[x.id] = 1;
      });
      return { fails, steps, n: cards.length };
    });
    ok(`全卡掃描：${scan.n} 張卡 × 核准／取消／多題 15 個檢查點（共 ${scan.steps} 次）輸出行與「儲存（N 項）」正確、無假改動、題號核准連動`, scan.fails.length === 0 && scan.n === 86 && scan.steps === 86 * 15, scan.fails.slice(0, 3));
    const fin = await state(A.p); const out0 = await exportText(A.p);
    ok('掃描完回到儲存（0 項）、匯出空', fin.n === '儲存（0 項）' && !fin.keys.length && !fin.extra && /還沒有修改任何項目/.test(out0), [fin.n, out0.slice(0, 40)]);

    // ================= 3. 真實匯出文字與送出流程 =================
    const c0 = cards[0], c1 = cards[1];
    await A.p.evaluate(({ a, b }) => { ED.open(a.uid); document.querySelector('#i2-approve [data-ap="on"]').click(); ED.open(b.uid); document.querySelector('#i2-usage [data-multi]').click(); }, { a: c0, b: c1 });
    const t1 = await exportText(A.p);
    ok('【編輯結果】含 approveMat 與 multi 兩行', t1.includes(JSON.stringify({ approveMat: { mid: c0.mid } })) && t1.includes(JSON.stringify({ multi: { mid: c1.mid, on: true } })) && /共 2 項/.test(t1), t1.split('\n').slice(0, 3));
    // 送出（只複製）
    await A.p.click('#copy'); await sleep(300);
    if (!(await A.p.$eval('#m-copy', (b) => b.hidden))) { await A.p.click('#m-copy'); await sleep(900); }
    await A.p.click('#close');
    const after = await state(A.p);
    ok('送出後不再重複輸出（待送出 0 行）', after.lines.length === 0, [after.n, after.lines]);
    // 送出後又改：取消核准 → 輸出 unapproveMat
    await A.p.evaluate((a) => { ED.open(a.uid); document.querySelector('#i2-approve [data-ap="off"]').click(); }, c0);
    const s2 = await state(A.p);
    ok('送出後又改（取消核准）會再輸出一行 unapproveMat', s2.lines.length === 1 && s2.lines[0] === JSON.stringify({ unapproveMat: { mid: c0.mid } }), s2.lines);
    // 重新整理：檔案已跟上（用 route 模擬 review.json 有 c0 核准、c1 multi）→ 草稿自動清掉
    await A.p.evaluate((a) => { ED.open(a.uid); document.querySelector('#i2-approve [data-ap="on"]').click(); }, c0);
    const s3 = await state(A.p);
    ok('再核准回到送出時的值 → 沒有待送出行', s3.lines.length === 0, s3.lines);
    await A.p.close(); await A.ctx.close();
    // 檔案跟上的草稿清掉：新頁面載入 review.json 已含 materials
    {
      const B = await newPage(browser, { review: { approved: {}, locked: {}, materials: { [c0.mid]: { date: '2026-12-13' }, [c1.mid]: { multi: true } } } });
      const st = await state(B.p);
      const info = await B.p.evaluate(({ a, b }) => ({ a: ED.mr.matApproved(a), x: ED.mr.isMulti(b), b: ED.mr.matApproved(b), ids: ED.mr.unitsAll().filter((u) => u.it.raw.mid === a).every((u) => ED.mr.isApproved(u.id)) }), { a: c0.mid, b: c1.mid });
      ok('檔案已跟上：核准讀到、只有 multi 的素材算未核准、待送出 0', info.a && info.x && !info.b && info.ids && st.n === '儲存（0 項）', [info, st.n]);
      allErrs.push(...B.errs); await B.ctx.close();
    }
    // review.json 沒有 materials 欄位（現況）
    {
      const B = await newPage(browser, { review: { approved: {}, locked: {} } });
      const st = await state(B.p); ok('review.json 沒有 materials 欄位也能讀（0 張核准）', st.n === '儲存（0 項）' && (await B.p.evaluate(() => ED.mr.approvedCount())) === 0);
      allErrs.push(...B.errs); await B.ctx.close();
    }
    {
      const B = await newPage(browser, { review: {} });
      ok('review.json 是空物件也能讀', (await state(B.p)).n === '儲存（0 項）');
      allErrs.push(...B.errs); await B.ctx.close();
    }

    // ================= 4. 狀態組合：核准 × 使用 × 允許多題 × 鎖定 =================
    const pick = { none: cards.find((c) => exp[c.id].length === 0), one: cards.find((c) => exp[c.id].length === 1), multi: cards.filter((c) => exp[c.id].length >= 2).sort((a, b) => exp[b.id].length - exp[a.id].length)[0] };
    say(`組合用卡：未使用 ${pick.none.id}（${pick.none.mid}）、單處 ${pick.one.id}（${pick.one.mid}）、多處 ${pick.multi.id}（${pick.multi.mid}，${exp[pick.multi.id].length} 處）`);
    const rows = [];
    for (const ap of [false, true]) for (const use of ['none', 'one', 'multi']) for (const mu of [false, true]) for (const lk of [false, true]) {
      const c = pick[use], n = exp[c.id].length;
      const mats = {}; if (ap || mu) { mats[c.mid] = {}; if (ap) mats[c.mid].date = '2026-12-13'; if (mu) mats[c.mid].multi = true; }
      const review = { approved: {}, locked: lk ? { tstlock: { ids: [c.ids[0]], date: '2026-12-13' } } : {}, materials: mats };
      const B = await newPage(browser, { review });
      const r = await B.p.evaluate(({ c, n }) => {
        ED.open(c.uid);
        const q = (s) => document.querySelector(s);
        const row = document.querySelector(`#list [data-uid="${c.uid}"]`);
        const res = {
          rowTags: row ? [...row.querySelectorAll('.i2tgs em')].map((e) => e.textContent).join('|') : '(摺疊中)',
          apText: q('#i2-approve .i2ap span').textContent, apBtn: q('#i2-approve [data-ap]').textContent, apDis: q('#i2-approve [data-ap]').disabled,
          head: q('#i2-usage .i2use').textContent, warn: !!q('#i2-usage .i2warn'), multiChecked: q('#i2-usage [data-multi]').checked,
          lockHint: /已綁定的關卡/.test(q('#i2-approve').textContent),
          unitsOk: ED.mr.unitsAll().filter((u) => u.it.raw.mid === c.mid).every((u) => ED.mr.isApproved(u.id)),
          unitsAny: ED.mr.unitsAll().filter((u) => u.it.raw.mid === c.mid).some((u) => ED.mr.isApproved(u.id)),
        };
        // 操作 1：點核准／取消核准按鈕
        const b = q('#i2-approve [data-ap]'); const was = b.dataset.ap; if (!b.disabled) b.click();
        res.afterBtn = { lines: ED.mr.pendingLines(), n: document.querySelector('#copy').textContent };
        // 直接呼叫 setMat(false)（鎖定時要被擋）
        res.directOff = ED.mr.setMat(c.mid, false); res.afterDirect = ED.mr.pendingLines();
        return res;
      }, { c, n });
      // 再點一次回到原狀（若可以）
      const back = await B.p.evaluate((c) => { ED.open(c.uid); const b = document.querySelector('#i2-approve [data-ap]'); if (b && !b.disabled) b.click(); const m = document.querySelector('#i2-usage [data-multi]'); m.click(); const l1 = ED.mr.pendingLines(); m.click(); return { l1, l2: ED.mr.pendingLines(), n: document.querySelector('#copy').textContent }; }, c);
      const warnWant = n >= 2 && !mu, label = `核准${ap ? '已' : '未'}／${{ none: '未使用', one: '單處', multi: '多處' }[use]}／多題${mu ? '開' : '關'}／鎖定${lk ? '內' : '外'}`;
      const good = r.apText.includes(ap ? '已核准' : '還沒核准') && r.apBtn === (ap ? '取消核准' : '核准這張素材') && r.head === (n ? `已使用：${n} 處` : '未使用') && r.warn === warnWant && r.multiChecked === mu
        && r.unitsOk === ap && r.unitsAny === ap && r.apDis === (ap && lk) && r.lockHint === (ap && lk)
        && (!lk || !ap ? true : r.afterBtn.lines.length === 0 && r.directOff === false && r.afterDirect.length === 0);
      // 點按鈕後行為：已核准且未鎖 → unapproveMat；未核准 → approveMat；已核准且鎖 → 無
      const wantLine = ap ? (lk ? null : JSON.stringify({ unapproveMat: { mid: c.mid } })) : JSON.stringify({ approveMat: { mid: c.mid } });
      const lineOk = wantLine === null ? r.afterBtn.lines.length === 0 : r.afterBtn.lines.includes(wantLine) && r.afterBtn.lines.length === 1;
      rows.push({ label, good: good && lineOk, tag: r.rowTags, head: r.head, warn: r.warn, btn: r.apBtn + (r.apDis ? '（停用）' : ''), line: r.afterBtn.lines.join(''), directOff: r.directOff });
      ok(`組合 ${label}`, good && lineOk, { 左欄標籤: r.rowTags, 右欄: r.head, 警告: r.warn, 按鈕: r.apBtn + (r.apDis ? '(停用)' : ''), 點按後: r.afterBtn.lines });
      allErrs.push(...B.errs); await B.ctx.close();
    }
    say('組合表（核准／使用／多題／鎖定 → 左欄標籤｜右欄｜警告｜按鈕｜點按鈕後輸出）：');
    rows.forEach((r) => say(`  ${r.good ? 'OK ' : 'NG '} ${r.label} → ${r.tag}｜${r.head}｜${r.warn ? '橘色警告' : '無警告'}｜${r.btn}｜${r.line || '（無輸出）'}`));

    // ================= 5. 鎖定關卡檢查與綁定 =================
    {
      const c = pick.one;
      const B = await newPage(browser, { review: { approved: {}, locked: {}, materials: { [c.mid]: { date: '2026-12-13' } } } });
      const r = await B.p.evaluate((c) => {
        const ids = ED.mr.unitsAll().filter((u) => u.it.raw.mid === c.mid).map((u) => u.id);
        const bad = ED.mr.unitsAll().find((u) => u.it.raw.mid !== c.mid && u.it.src === 'bank' && !ED.mr.isApproved(u.id));
        const okBind = ED.mr.bind('tst-f14', ids);
        const noBind = ED.mr.bind('tst-f14b', [bad.id]);
        return { ids, okBind, noBind, lockedNow: ED.mr.isLocked('tst-f14'), off: ED.mr.setMat(c.mid, false), lines: ED.mr.pendingLines() };
      }, c);
      ok('素材已核准 → 它的題目可綁定成關卡；別的未核准題不能', r.okBind.ok === true && r.noBind.ok === false, [r.okBind.msg, r.noBind.msg.slice(0, 30)]);
      ok('已綁定關卡使用的素材不能取消核准（setMat 回 false，沒有 unapproveMat）', r.off === false && !r.lines.some((l) => /unapproveMat/.test(l)) && r.lines.some((l) => /"lock"/.test(l)), r.lines.map((l) => l.slice(0, 60)));
      // 素材分組審查：已確認勾選框對素材核准的題目停用
      const live = await B.p.evaluate((c) => { const id = ED.mr.unitsAll().find((u) => u.it.raw.mid === c.mid).id; return ED.mr.cardHTML(id, 'x', 0, 1).includes('disabled'); }, c);
      ok('素材分組審查的題目勾選框：屬於已核准素材時停用（要到圖片分頁取消）', live === true);
      allErrs.push(...B.errs); await B.ctx.close();
    }

    // ================= 6. 篩選與截圖 =================
    const S = await newPage(browser, { review: { approved: {}, locked: {}, materials: Object.fromEntries(cards.slice(0, 30).map((c) => [c.mid, { date: '2026-12-13' }])) } });
    await S.p.evaluate(() => localStorage.removeItem('chill-editor-sections'));
    const click = async (sel) => { await S.p.evaluate((s) => document.querySelector(s).click(), sel); await sleep(250); };
    const listUids = () => S.p.evaluate(() => [...document.querySelectorAll('#list [data-uid]')].map((b) => b.dataset.uid));
    const uidsOf = (f) => cards.filter(f).map((c) => c.uid);
    const same = (a, b) => JSON.stringify(a.slice().sort()) === JSON.stringify(b.slice().sort());
    const apd = new Set(cards.slice(0, 30).map((c) => c.uid));
    // 4-1 預設：全部摺疊、只有分組標題
    const closed = await S.p.evaluate(() => ({ rows: document.querySelectorAll('#list [data-uid]').length, heads: [...document.querySelectorAll('#list .sec-h')].map((h) => h.textContent) }));
    ok('預設：兩層摺疊、一開始只看到分組標題（含張數）', closed.heads.length > 3 && closed.heads.every((h) => /\d+$/.test(h)), closed.heads.slice(0, 5));
    // 展開第 1 個分組（再展開其下第 1 個種類）
    const gsel = '#list .sec-h.i2g:not([data-sec="img2:g:（未分組）"])';
    await S.p.evaluate((g) => { document.querySelector(g).click(); }, gsel);
    await sleep(200);
    const kinds = await S.p.evaluate(() => [...document.querySelectorAll('#list .sec-h.i2k')].map((h) => h.textContent));
    ok('展開分組後出現第 2 層（種類）標題，帶張數', kinds.length >= 1 && kinds.every((h) => /\d+$/.test(h)), kinds);
    await S.p.evaluate(() => { document.querySelector('#list .sec-h.i2k').click(); }); await sleep(200);
    // 再展開其他 2 個分組（含 logo），截圖
    await S.p.evaluate(() => { const gs = [...document.querySelectorAll('#list .sec-h.i2g')].filter((g) => !/未分組/.test(g.dataset.sec)); [gs[1], gs.find((g) => /logo/.test(g.dataset.sec))].forEach((g) => g && g.click()); }); await sleep(200);
    await S.p.evaluate(() => { const ks = [...document.querySelectorAll('#list .sec-h.i2k')]; ks.slice(1, 3).forEach((k) => k.click()); }); await sleep(200);
    await S.p.screenshot({ path: path.join(OUT, '1_左欄兩層摺疊展開.png') });
    // 摺疊記憶：重新整理後仍展開
    const memBefore = await S.p.evaluate(() => [...document.querySelectorAll('#list .sec-h')].map((h) => h.textContent).join('|') + JSON.stringify(ED.store.get('chill-editor-sections', {})));
    await S.p.reload(); await S.p.waitForFunction(() => window.ED && ED.mr && ED.items.length > 100 && ED.rounds.length && ED.cur, null, { timeout: 40000 }); await sleep(800);
    const norm = (t) => t.replace(/[▸▾]（未分組）3/, '').replace(',"img2:g:（未分組）":true', ''); // 開頁會自動展開「目前這張卡」所在的分組（既有機制），不算記憶
    const memAfter = await S.p.evaluate(() => [...document.querySelectorAll('#list .sec-h')].map((h) => h.textContent).join('|') + JSON.stringify(ED.store.get('chill-editor-sections', {})));
    ok('摺疊記憶（沿用 chill-editor-sections）：重整後展開狀態相同', norm(memBefore) === norm(memAfter) && memAfter.length > 0, [memBefore, memAfter]);
    const _x = 0;
    // 篩選
    const baseUids = await listUids();
    await click('[data-i2u="multi"]');
    const multiWarn = uidsOf((c) => exp[c.id].length >= 2);
    let got = await listUids();
    ok(`篩選「多處使用」＝使用處≥2 且沒勾允許（現況全部 ${multiWarn.length} 張）`, same(got, multiWarn), [got.length, multiWarn.length]);
    const btnTxt = await S.p.evaluate(() => document.querySelector('[data-i2u="multi"]').textContent);
    ok('「多處使用」按鈕帶張數並有橘色醒目樣式', btnTxt === `多處使用${multiWarn.length}` && (await S.p.evaluate(() => getComputedStyle(document.querySelector('[data-i2u="multi"]')).borderColor)) !== '', btnTxt);
    await S.p.screenshot({ path: path.join(OUT, '4_篩選多處使用.png') });
    await click('[data-i2u="multi"]'); got = await listUids(); ok('再點一次取消篩選（清單回到篩選前、不再是篩選結果）', same(got, baseUids) && !same(got, multiWarn), [got.length, baseUids.length, multiWarn.length]);
    await click('[data-i2u="none"]'); got = await listUids(); ok('篩選「未使用」', same(got, uidsOf((c) => exp[c.id].length === 0)), [got.length, cnt.none]);
    await click('[data-i2u="used"]'); got = await listUids(); ok('篩選「已使用」（切換使用篩選，不疊加）', same(got, uidsOf((c) => exp[c.id].length >= 1)), [got.length, cnt.one + cnt.multi]);
    await click('[data-i2a="ok"]'); got = await listUids(); ok('組合：已使用 ＋ 已核准', same(got, uidsOf((c) => exp[c.id].length >= 1 && apd.has(c.uid))), got.length);
    await click('[data-i2u="used"]'); got = await listUids(); ok('組合：只剩「已核准」', same(got, [...apd]) && got.length === 30, got.length);
    await click('[data-i2a="ok"]'); await click('[data-i2a="wait"]'); got = await listUids(); const cu = new Set(cards.map((c) => c.uid)); ok('核准篩選「待審」（另有 3 張沒 mid 的卡也算待審）', same(got.filter((u) => cu.has(u)), uidsOf((c) => !apd.has(c.uid))) && got.length === 59, got.length);
    await click('[data-i2u="multi"]'); got = await listUids(); ok('組合：待審 ＋ 多處使用', same(got, uidsOf((c) => !apd.has(c.uid) && exp[c.id].length >= 2)), got.length);
    await click('[data-i2f="all"]'); got = await S.p.evaluate(() => ({ on: [...document.querySelectorAll('#lbar .on')].map((b) => b.textContent), rows: document.querySelectorAll('#list [data-uid]').length }));
    ok('按「全部」會清掉核准與使用篩選', got.on.length === 1 && /^全部/.test(got.on[0]), got.on);
    // 勾允許多題後，多處使用篩選少一張
    await click('[data-i2f="all"]');
    const mc = pick.multi;
    await S.p.evaluate((c) => { ED.open(c.uid); document.querySelector('#i2-usage [data-multi]').click(); }, mc);
    await click('[data-i2u="multi"]'); got = await listUids();
    ok('勾「允許用在多題」後該卡不再算警告、從「多處使用」篩選消失', !got.includes(mc.uid) && got.length === multiWarn.length - 1, [got.length, multiWarn.length]);
    await click('[data-i2u="used"]'); got = await listUids(); ok('允許多題的卡仍算「已使用」', got.includes(mc.uid));
    await click('[data-i2u="used"]');
    await S.p.evaluate((c) => document.querySelector('[data-i2u="multi"]') && 0, mc);
    await click('[data-i2f="all"]');
    await S.p.evaluate((c) => { ED.open(c.uid); document.querySelector('#i2-usage [data-multi]').click(); }, mc); // 還原：取消勾選
    ok('取消勾選後儲存回到 0', (await state(S.p)).n === '儲存（0 項）');
    // 2 多處使用警告（左欄標籤＋右欄）
    await click('[data-i2u="multi"]');
    await S.p.evaluate((c) => { document.querySelector(`#list [data-uid="${c.uid}"]`).click(); }, mc); await ready(S.p); await sleep(300);
    await S.p.screenshot({ path: path.join(OUT, '2_多處使用警告.png') });
    // 3 右欄使用狀態與核准小節（已核准卡、使用中）
    await click('[data-i2f="all"]');
    const apc = cards.find((c) => apd.has(c.uid) && exp[c.id].length >= 2) || cards[0];
    await S.p.evaluate((c) => { ED.open(c.uid); }, apc); await ready(S.p); await sleep(300);
    await S.p.evaluate(() => { document.querySelector('#side').scrollTop = 0; });
    await S.p.screenshot({ path: path.join(OUT, '3_右欄使用狀態與核准.png') });
    await S.p.evaluate(() => document.querySelector('#i2-usage [data-multi]').click()); await sleep(200);
    await S.p.screenshot({ path: path.join(OUT, '5_勾選允許多題後.png') });
    await S.p.evaluate(() => document.querySelector('#i2-usage [data-multi]').click());
    ok('截圖流程結束後儲存回 0', (await state(S.p)).n === '儲存（0 項）');
    ok('console 沒有錯誤（篩選與截圖）', S.errs.length === 0, S.errs.slice(0, 3)); allErrs.push(...S.errs); await S.ctx.close();
    ok('全部頁面 console 沒有錯誤', allErrs.length === 0, allErrs.slice(0, 5));
  } catch (e) { say('ERROR ' + (e && e.stack || e)); fails++; }
  await browser.close();
  say(`\n結果：${fails === 0 ? '全部通過' : fails + ' 項失敗'}（${Math.round((Date.now() - t0) / 1000)} 秒）`);
  fs.writeFileSync(path.join(OUT, '測試報告.txt'), REPORT.join('\n') + '\n');
  process.exit(fails ? 1 : 0);
})();
