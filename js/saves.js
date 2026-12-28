/* CHILL 益智問答：團存檔（F-09，2026-12-25 老大「像玩遊戲，從記錄檔開始」）
   一個存檔＝一群人。記這群人玩過（公布過答案）的關卡、題目、素材，每筆附時間。
   資料放在 localStorage 'chillquiz.saves'；用連線程式開時另外寫一份檔案（GET／POST api/saves，
   電腦上的 ~/CHILL-quiz/團存檔.json），開頁時把檔案和 localStorage 合併（換埠 localStorage 會不同，檔案是共同的那一份）。
   這裡只管資料；哪一關算玩過、畫面怎麼排在 js/app.js。
   結構：{ v:1, saves:[{ id, name, nameAt, gen, created, last, rounds:{關卡key: 時間}, qs:{題號: 時間}, assets:{素材鍵: 時間}, aud?, audAt? }],
           aud＝對象（''＝一般、'kids'＝有小朋友、'elder'＝有長輩），audAt＝改的時間；沒改過就沒有這兩欄。合併時取改得晚的。
           tomb:{ 已刪除的 id: gen }, undo:{ type:'clear'|'delete'|'done', save, at }, last: 上次選的 id }
   gen（世代）：清紀錄、重置、刪除、復原都會加 1；合併時世代大的整份取代世代小的，清掉的紀錄才不會被舊副本救回來。
   同世代合併＝紀錄聯集。 */
(function () {
  const Q = window.QUIZ;
  const KEY = 'chillquiz.saves';
  const OLD = '2000-01-01T00:00:00.000Z';   // 舊版「已玩過」沒有日期：當最舊
  const now = () => new Date().toISOString();
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const obj = (o) => (o && typeof o === 'object' && !Array.isArray(o) ? o : {});
  const cleanName = (n) => String(n == null ? '' : n).replace(/[\u0000-\u001f]/g, '').trim().slice(0, 16);
  const newId = () => 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const times = (o) => { const out = {}; Object.keys(obj(o)).forEach((k) => { if (typeof o[k] === 'string' && o[k] && k !== '__proto__') out[k] = o[k]; }); return out; };
  const normSave = (s) => {
    s = obj(s);
    const name = cleanName(s.name); if (!name || !s.id) return null;
    const out = { id: String(s.id), name, nameAt: String(s.nameAt || ''), gen: +s.gen || 0, created: String(s.created || ''), last: String(s.last || ''), rounds: times(s.rounds), qs: times(s.qs), assets: times(s.assets) };
    if (s.audAt) { out.aud = cleanAud(s.aud); out.audAt = String(s.audAt); }
    return out;
  };
  const cleanAud = (v) => (v === 'kids' || v === 'elder' ? v : '');
  const takeAud = (to, from) => { if (from.audAt && from.audAt > (to.audAt || '')) { to.aud = from.aud; to.audAt = from.audAt; } };
  const norm = (d) => {
    d = obj(d);
    const u = obj(d.undo), us = u.save ? normSave(u.save) : null, tomb = {};
    Object.keys(obj(d.tomb)).forEach((k) => { tomb[k] = +d.tomb[k] || 0; });
    return { v: 1, saves: (Array.isArray(d.saves) ? d.saves : []).map(normSave).filter(Boolean), tomb, undo: u.at ? { type: String(u.type || 'done'), save: us, at: String(u.at) } : null, last: String(d.last || '') };
  };

  /* ---------- 讀寫 ---------- */
  let cache = null, raw, rev = 0;
  function read() {
    let r = null;
    try { r = localStorage.getItem(KEY); } catch (e) { r = raw === undefined ? null : raw; }
    if (cache && r === raw) return cache;
    let d = null; try { d = r ? JSON.parse(r) : null; } catch (e) { d = null; }
    raw = r; cache = norm(d); rev++;
    return cache;
  }
  function write(d) {
    const s = JSON.stringify(d);
    try { localStorage.setItem(KEY, s); raw = s; } catch (e) { /* 存不了：這一頁先留在記憶體 */ }
    cache = d; rev++;
  }
  function mutate(fn) {
    const d = clone(read());
    const out = fn(d);
    write(d); sync();
    return out;
  }

  /* ---------- 合併 ---------- */
  const later = (a, b) => (a > b ? a : b);
  const union = (a, b) => { const out = Object.assign({}, a); Object.keys(b).forEach((k) => { out[k] = out[k] ? later(out[k], b[k]) : b[k]; }); return out; };
  function mergeSave(a, b) {
    const named = b.nameAt > a.nameAt ? b : a;
    const base = a.gen === b.gen ? Object.assign({}, a, { rounds: union(a.rounds, b.rounds), qs: union(a.qs, b.qs), assets: union(a.assets, b.assets), last: later(a.last, b.last) }) : Object.assign({}, a.gen > b.gen ? a : b);
    base.name = named.name; base.nameAt = named.nameAt;
    takeAud(base, a); takeAud(base, b);
    base.created = a.created && b.created ? (a.created < b.created ? a.created : b.created) : a.created || b.created;
    return base;
  }
  // a＝檔案、b＝這個瀏覽器
  function merge(a, b) {
    const tomb = Object.assign({}, a.tomb);
    Object.keys(b.tomb).forEach((k) => { tomb[k] = Math.max(tomb[k] || 0, b.tomb[k]); });
    const by = new Map();
    a.saves.concat(b.saves).forEach((s) => by.set(s.id, by.has(s.id) ? mergeSave(by.get(s.id), s) : s));
    const saves = [...by.values()].filter((s) => !(s.id in tomb) || s.gen > tomb[s.id]).sort((x, y) => (x.created < y.created ? -1 : x.created > y.created ? 1 : x.id < y.id ? -1 : 1));
    const undo = !a.undo ? b.undo : !b.undo ? a.undo : b.undo.at >= a.undo.at ? b.undo : a.undo;
    return { v: 1, saves, tomb, undo, last: b.last || a.last };
  }
  const stable = (v) => (v && typeof v === 'object' ? (Array.isArray(v) ? '[' + v.map(stable).join() + ']' : '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + stable(v[k])).join() + '}') : JSON.stringify(v));

  /* ---------- 連線程式的檔案 ---------- */
  const file = { on: false, path: '', error: false };
  let chain = Promise.resolve(), queued = false;
  const relayKnown = () => new Promise((res) => {
    const t0 = Date.now();
    (function wait() { if (Q.relayKnown || Date.now() - t0 > 4000) return res(); setTimeout(wait, 50); })();
  });
  async function doSync() {
    queued = false;
    if (!/^http:$/.test(location.protocol)) return;
    await relayKnown();
    if (!Q.relay) return;   // 不是連線程式提供的網頁：只用 localStorage
    try {
      const r = await fetch('api/saves', { cache: 'no-store' });
      if (!r.ok) return;   // 舊版連線程式，或不是這台電腦
      const j = await r.json();
      if (!j || !j.ok) return;
      file.on = true; file.path = j.path || '';
      const disk = norm(j.data), mine = read(), m = merge(disk, mine);
      if (stable(m) !== stable(mine)) { write(m); if (api.onChange) api.onChange(); }
      if (api.writable() && stable(m) !== stable(disk)) {
        const w = await fetch('api/saves', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(m) });
        file.error = !w.ok;
        if (!w.ok && api.onError) api.onError();
      }
    } catch (e) { file.error = true; }
  }
  function sync() {
    if (!queued) { queued = true; chain = chain.then(doSync); }
    return chain;
  }

  /* ---------- 操作 ---------- */
  const find = (d, id) => d.saves.find((s) => s.id === id) || null;
  const empty = (name, id) => ({ id: id || newId(), name, nameAt: now(), gen: 0, created: now(), last: '', rounds: {}, qs: {}, assets: {} });
  const api = {
    OLD, file, sync,
    writable: () => true,   // app.js：只有主控的投影頁能寫檔
    onChange: null, onError: null,
    rev: () => { read(); return rev; },
    list: () => read().saves,
    get: (id) => (id ? find(read(), id) : null),
    last: () => read().last,
    undoInfo: () => { const u = read().undo; return u && u.save && u.type !== 'done' ? { type: u.type, name: u.save.name } : null; },
    byName: (name) => read().saves.find((s) => s.name === cleanName(name)) || null,
    cleanName,
    create(name) {
      name = cleanName(name); if (!name) return null;
      const had = api.byName(name); if (had) return had.id;
      return mutate((d) => { const s = empty(name); d.saves.push(s); return s.id; });
    },
    rename(id, name) {
      name = cleanName(name); const had = api.byName(name);
      if (!name || (had && had.id !== id)) return false;
      return mutate((d) => { const s = find(d, id); if (!s) return false; s.name = name; s.nameAt = now(); return true; });
    },
    // 對象（一般／有小朋友／有長輩）：清紀錄、重置不影響
    setAud(id, v) {
      mutate((d) => { const s = find(d, id); if (s) { s.aud = cleanAud(v); s.audAt = now(); } });
    },
    select(id) { if (read().last !== id) mutate((d) => { d.last = id; }); },
    // 清紀錄、刪除前先備份一份（只留最近一次）
    clear(id) {
      mutate((d) => { const s = find(d, id); if (!s) return; d.undo = { type: 'clear', save: clone(s), at: now() }; s.gen++; s.rounds = {}; s.qs = {}; s.assets = {}; s.last = ''; });
    },
    remove(id) {
      mutate((d) => { const s = find(d, id); if (!s) return; d.undo = { type: 'delete', save: clone(s), at: now() }; d.tomb[id] = s.gen; d.saves = d.saves.filter((x) => x.id !== id); });
    },
    undo() {
      return mutate((d) => {
        const u = d.undo; if (!u || !u.save || u.type === 'done') return null;
        const cur = find(d, u.save.id), s = clone(u.save);
        s.gen = Math.max(s.gen, cur ? cur.gen : 0, d.tomb[s.id] || 0) + 1;
        if (cur) {   // 清紀錄之後又玩過的也留著
          s.rounds = union(s.rounds, cur.rounds); s.qs = union(s.qs, cur.qs); s.assets = union(s.assets, cur.assets); s.last = later(s.last, cur.last);
          if (cur.nameAt > s.nameAt) { s.name = cur.name; s.nameAt = cur.nameAt; }
          takeAud(s, cur);
          d.saves[d.saves.indexOf(cur)] = s;
        } else d.saves.push(s);
        d.undo = { type: 'done', save: null, at: now() };
        return s.id;
      });
    },
    // 重置部分關卡：拿掉這些關卡、題目、素材的紀錄
    reset(id, rounds, qids, assets) {
      mutate((d) => {
        const s = find(d, id); if (!s) return;
        s.gen++;
        rounds.forEach((k) => delete s.rounds[k]); qids.forEach((k) => delete s.qs[k]); assets.forEach((k) => delete s.assets[k]);
      });
    },
    // 公布一題：記題目和它用到的素材
    record(id, qid, assets) {
      const s = api.get(id); if (!s) return;
      const fresh = (t) => t && Date.now() - Date.parse(t) < 60000;   // 同一題重畫、按上一步再公布：不重寫
      if (fresh(s.qs[qid]) && assets.every((k) => fresh(s.assets[k]))) return;
      mutate((d) => { const x = find(d, id), t = now(); x.qs[qid] = t; assets.forEach((k) => { x.assets[k] = t; }); x.last = t; });
    },
    markRound(id, key, since) {
      const s = api.get(id); if (!s) return;
      const had = s.rounds[key];
      if (had && !(since && had < since) && Date.now() - Date.parse(had) < 60000) return;
      mutate((d) => { const x = find(d, id), t = now(); x.rounds[key] = t; x.last = t; });
    },
    // 舊版「已玩過的關卡」轉進「預設」存檔（日期不明）
    legacy(rounds, qids, assets) {
      return mutate((d) => {
        let s = find(d, 'legacy') || d.saves.find((x) => x.name === '預設');
        if (!s) {
          if ('legacy' in d.tomb) return null;   // 轉過又刪掉了：不再生出來
          s = empty('預設', 'legacy'); s.created = OLD; d.saves.push(s);
        }
        const put = (o, keys) => keys.forEach((k) => { o[k] = o[k] || OLD; });
        put(s.rounds, rounds); put(s.qs, qids); put(s.assets, assets); s.last = s.last || OLD;
        d.last = d.last || s.id;
        return s.id;
      });
    },
    exportData: () => ({ type: 'chill-saves', v: 1, exported: now(), saves: clone(read().saves) }),
    // 匯入：同一個存檔（id 相同）或同名的合併紀錄，其他新增。回傳 { added, merged }；格式不對回傳 null
    importData(data) {
      if (!data || data.type !== 'chill-saves' || !Array.isArray(data.saves)) return null;
      const list = data.saves.map(normSave).filter(Boolean);
      return mutate((d) => {
        let added = 0, merged = 0;
        list.forEach((s) => {
          const t = find(d, s.id) || d.saves.find((x) => x.name === s.name);
          if (t) { takeAud(t, s); t.rounds = union(t.rounds, s.rounds); t.qs = union(t.qs, s.qs); t.assets = union(t.assets, s.assets); t.last = later(t.last, s.last); merged++; }
          else { if (s.id in d.tomb) s.gen = Math.max(s.gen, d.tomb[s.id] + 1); d.saves.push(s); added++; }
        });
        return { added, merged };
      });
    }
  };
  Q.saves = api;
})();
