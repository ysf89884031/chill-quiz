/* 搶答原型共用：連到連線程式的 /ws，斷線自動重連。
   訊息格式（JSON）：{ app:'buzz', from:'screen'|'team'|'host', type, team, ts, ... }
   app:'buzz' 是獨立欄位；現有投影／手機主持人頁只認 from:'main'／'presenter'，收到這種訊息會直接略過。
   用法：const net = BuzzNet({ role, onMsg(m), onStatus('on'|'off'), onOpen() }); net.send({...}); */
(function () {
  const qs = new URLSearchParams(location.search);
  window.BuzzNet = function (o) {
    let ws = null, timer = 0, lastRx = Date.now(), fails = 0, stopped = false;
    const api = { status: 'off', fails: 0 };
    const set = (s) => { api.status = s; if (o.onStatus) o.onStatus(s); };
    const connect = () => {
      clearTimeout(timer);
      if (stopped) return;
      let s;
      try { s = new WebSocket(`ws://${location.host}/ws?k=${encodeURIComponent(qs.get('k') || '')}&role=${o.role}`); } catch (e) { timer = setTimeout(connect, 1500); return; }
      ws = s;
      s.onopen = () => { if (ws !== s) return; fails = 0; api.fails = 0; lastRx = Date.now(); set('on'); if (o.onOpen) o.onOpen(); };
      s.onmessage = (e) => {
        lastRx = Date.now();
        let m; try { m = JSON.parse(e.data); } catch (err) { return; }
        if (m && m.app === 'buzz' && o.onMsg) o.onMsg(m);
      };
      s.onclose = () => { if (ws !== s) return; ws = null; fails++; api.fails = fails; set('off'); timer = setTimeout(connect, Math.min(1000 + fails * 500, 3000)); };
      s.onerror = () => {};
    };
    api.send = (m) => {
      m = Object.assign({ app: 'buzz', ts: Date.now() }, m);
      if (ws && ws.readyState === 1) { try { ws.send(JSON.stringify(m)); return true; } catch (e) {} }
      return false;
    };
    api.reconnect = () => { if (ws) { const s = ws; ws = null; try { s.close(); } catch (e) {} } fails++; api.fails = fails; set('off'); clearTimeout(timer); timer = setTimeout(connect, 300); };
    api.close = () => { stopped = true; clearTimeout(timer); if (ws) { const s = ws; ws = null; try { s.close(); } catch (e) {} } };
    api.silent = () => Date.now() - lastRx;   // 多久沒收到任何訊息（偵測「看起來連著其實已斷」）
    // 手機回到前景、網路恢復時立刻重連（背景分頁會被系統暫停計時器）
    const nudge = () => { if (!stopped && (!ws || ws.readyState !== 1 || api.silent() > 8000)) api.reconnect(); };
    document.addEventListener('visibilitychange', () => { if (!document.hidden) nudge(); });
    window.addEventListener('online', nudge);
    window.addEventListener('pageshow', nudge);
    connect();
    return api;
  };
})();
