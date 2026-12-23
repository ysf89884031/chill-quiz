/* CHILL 益智問答：投影調整（背景模式、亮度、文字大小、畫面邊界、裝飾）
   調整值只存在這台電腦的瀏覽器，現場依投影效果調整。 */
(function () {
  const Q = window.QUIZ;

  Q.DISPLAY_DEFAULT = { mode: 'dark', bright: 0, fs: 100, margin: 0, decor: true, custom: '#1E2A4A', backdrop: 'navy' };
  // 整場活動的底色（老大 2026-12-23：背景顏色整場一樣，在 ⚙ 設定選）：深色模式下蓋過各主題自己的 bg1／bg2／背景光暈；淺色模式用同色系的 light 組（蓋過主題的背景與文字色，老大 2026-12-23：淺色也不要紫色）；高對比、自訂顏色模式不受影響
  // panel／line／muted 給設定面板與手機主持人頁
  Q.BACKDROPS = {
    navy: { name: '深海藍', bg1: '#061631', bg2: '#0B3C7A', glow: '#1E8BFF', accent: '#9FD0FF', muted: '#A7BCDD', panel: '#10264A', line: '#2A4A7C', cardLine: 'rgba(160,200,255,0.24)',
      light: { bg1: '#F2F7FF', bg2: '#DCEBFF', glow: '#9CC4FF', accent: '#0B5CAD', text: '#0A1A36', muted: '#425578', cardLine: 'rgba(11,92,173,0.24)', logo1: '#1D4ED8', snow: '#5B8FD0', coldGlow: '#2F7BD0' } },
    charcoal: { name: '深夜炭黑', bg1: '#0E1116', bg2: '#252C36', glow: '#4A6A8C', accent: '#A8D4F0', muted: '#AAB4C2', panel: '#1A2029', line: '#3A4453', cardLine: 'rgba(190,210,230,0.22)',
      light: { bg1: '#F6F7F9', bg2: '#E6E9EE', glow: '#B9C4D4', accent: '#2F4A66', text: '#14181F', muted: '#475063', cardLine: 'rgba(47,74,102,0.24)', logo1: '#2F5C8A', snow: '#7C8CA3', coldGlow: '#4A6A8C' } },
    teal: { name: '深青綠', bg1: '#04201F', bg2: '#0B4A47', glow: '#1FB5A8', accent: '#8FF0DF', muted: '#A3C6C2', panel: '#0B302E', line: '#1F5A56', cardLine: 'rgba(160,235,220,0.22)',
      light: { bg1: '#F0FAF8', bg2: '#D6F0EB', glow: '#8FD8CC', accent: '#0B6E66', text: '#06302C', muted: '#355F5A', cardLine: 'rgba(11,110,102,0.24)', logo1: '#0B7A70', snow: '#4FA99D', coldGlow: '#14908A' } },
    // 沙色（老大 2026-12-23：浅咖啡色、沙色卡其色那種）：淺色＝暖淺米，深色＝深咖啡；correct 只在淺色底覆蓋（原本的綠在較深的米色上太淡）
    sand: { name: '沙色', bg1: '#1A120B', bg2: '#3E2C1C', glow: '#B9782F', accent: '#E8CFA6', muted: '#C9B59A', panel: '#2A1E13', line: '#5A432B', cardLine: 'rgba(232,207,166,0.22)',
      light: { bg1: '#F5EEE2', bg2: '#E8DAC1', glow: '#E3C48E', accent: '#6B4A26', text: '#24180C', muted: '#6B553C', cardLine: 'rgba(107,74,38,0.26)', logo1: '#8A5A2B', snow: '#B08F5E', coldGlow: '#A87434', correct: '#0B7A4C' } }
  };
  Q.backdrop = (d) => Q.BACKDROPS[(d || Q.getDisplay()).backdrop] || Q.BACKDROPS.navy;
  // 自訂顏色只能選這幾個（2026-12-02 老大：拿掉任意選色器）。文字用白字或深字，看哪個對比高；
  // 每個顏色在 7 個主題下主要文字 ≥ 4.5:1、次要文字 ≥ 3:1（含亮度滑桿的範圍）
  Q.CUSTOM_COLORS = [['#1E2A4A', '深藍'], ['#123B2E', '深綠'], ['#4A1620', '深紅'], ['#2A2A2E', '深灰'], ['#F5EFE0', '米白'], ['#E8E9ED', '淺灰']];
  // 背景亮度的範圍（2026-12-02 老大）：亮度只在背景疊黑／白遮罩、文字顏色不變，所以深色系不能調太亮、淺色系不能調太暗
  Q.BRIGHT_RANGE = { dark: [-60, 20], light: [-20, 60], contrast: [0, 0] };

  // 共用外框（標題、分組、選單、排名）的配色
  const SHELL = {
    dark: { bg1: '#061631', bg2: '#0B3C7A', glow: '#1E8BFF', accent: '#9FD0FF', ice: '#8FE6FF', text: '#F4F8FF', muted: '#A7BCDD', card: 'rgba(255,255,255,0.06)', cardLine: 'rgba(160,200,255,0.24)', correct: '#4FE3A6', wrong: '#FF7D93' },
    light: { bg1: '#F2F7FF', bg2: '#DCEBFF', glow: '#9CC4FF', accent: '#0B5CAD', ice: '#0B6F96', text: '#0A1A36', muted: '#425578', card: 'rgba(255,255,255,0.78)', cardLine: 'rgba(11,92,173,0.24)', correct: '#0E8F5A', wrong: '#C8324F' }
  };
  // 依深淺系決定、主題不覆蓋的值（2026-12-02 配色檢查）：
  // plate＝品牌標誌底盤（一律白色系）、plateLine＝底盤外圈細框（淺色系用 --t-line）、
  // team＝組別色文字（排名名次、結算得分、加分提示）裡組別色的比例，淺色系混入 --t-text 讓字夠深、
  // hintOp＝底部按鍵提示列的不透明度、glass／lyricShadow＝猜台詞玻璃字卡的底色濃度與字的陰影、champ＝冠軍卡的金色底濃度
  const TONE = {
    dark: { plate: '#F4F8FF', plateLine: 'color-mix(in srgb, var(--t-text) 28%, transparent)', team: '100%', hintOp: '0.7', glass: '60%', lyricShadow: 'rgba(0,0,0,.45)', champ: '35%' },
    light: { plate: '#FFFFFF', plateLine: 'var(--t-line)', team: '45%', hintOp: '1', glass: '84%', lyricShadow: 'color-mix(in srgb, var(--t-bg1) 70%, transparent)', champ: '14%' }
  };
  // 依明暗模式補上的顏色（難度標籤、雪花、標題漸層）
  const EXTRA = {
    dark: { l1: '#7BE8B2', l2: '#FFC46B', l3: '#FF8BA0', snow: '#FFFFFF', logo1: '#5FA8FF', logo2: '#8FE6FF', logo3: '#C4F5D4', logo4: '#FFC46B', ...TONE.dark },
    light: { l1: '#0E7F4E', l2: '#A65E00', l3: '#BF2846', snow: '#5B8FD0', logo1: '#1D4ED8', logo2: '#0B7FA8', logo3: '#0E8F5A', logo4: '#C77700', ...TONE.light }
  };
  const CONTRAST = { bg1: '#000000', bg2: '#000000', glow: '#000000', accent: '#FFFFFF', ice: '#FFE14D', text: '#FFFFFF', muted: '#E6E6E6', card: 'rgba(255,255,255,0.10)', cardLine: '#FFFFFF', correct: '#39FF88', wrong: '#FF5C7A',
    l1: '#39FF88', l2: '#FFE14D', l3: '#FF5C7A', snow: '#FFFFFF', logo1: '#FFFFFF', logo2: '#FFE14D', logo3: '#FFFFFF', logo4: '#FFE14D',
    plate: '#FFFFFF', plateLine: 'color-mix(in srgb, var(--t-text) 28%, transparent)', team: '100%', hintOp: '0.7', glass: '60%', lyricShadow: 'rgba(0,0,0,.45)', champ: '35%' };

  const hex = (h) => { h = h.replace('#', ''); if (h.length === 3) h = h.split('').map((c) => c + c).join(''); const n = parseInt(h, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const toHex = (rgb) => '#' + rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  const mix = (a, b, t) => toHex(hex(a).map((v, i) => v + (hex(b)[i] - v) * t));
  const lum = (h) => { const [r, g, b] = hex(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const okHex = (h) => typeof h === 'string' && /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.test(h.trim());
  // 舊版存的任意顏色：換成最接近的預設色
  const nearest = (c) => {
    if (!okHex(c)) return Q.DISPLAY_DEFAULT.custom;
    const a = hex(c); let best = Q.CUSTOM_COLORS[0][0], bd = Infinity;
    Q.CUSTOM_COLORS.forEach(([h]) => { const b = hex(h), dd = (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2; if (dd < bd) { bd = dd; best = h; } });
    return best;
  };
  // 深淺系：dark／light／contrast（自訂顏色看白字或深字哪個對比高）
  Q.displayTone = (d) => {
    d = d || Q.getDisplay();
    if (d.mode === 'contrast') return 'contrast';
    if (d.mode === 'light') return 'light';
    if (d.mode === 'custom') return ratio(d.custom, SHELL.dark.text) >= ratio(d.custom, SHELL.light.text) ? 'dark' : 'light';
    return 'dark';
  };
  Q.brightRange = (d) => Q.BRIGHT_RANGE[Q.displayTone(d)];
  const clamp = (v, lo, hi, def) => { v = Number(v); if (!isFinite(v)) v = def; return Math.max(lo, Math.min(hi, v)); };
  // 讀出或存入時把設定整理到合法範圍（舊設定超出範圍自動夾回）
  Q.normDisplay = (d) => {
    d = Object.assign({}, Q.DISPLAY_DEFAULT, d || {});
    if (!Q.MODES.some(([k]) => k === d.mode)) d.mode = 'dark';
    const c = okHex(d.custom) ? '#' + d.custom.trim().replace('#', '').toUpperCase() : '';
    d.custom = Q.CUSTOM_COLORS.some(([h]) => h === c) ? c : nearest(d.custom);
    const [lo, hi] = Q.brightRange(d);
    d.bright = clamp(d.bright, lo, hi, 0);
    d.fs = clamp(d.fs, 80, 130, 100);
    d.margin = clamp(d.margin, 0, 12, 0);
    d.decor = d.decor !== false;
    if (!Object.prototype.hasOwnProperty.call(Q.BACKDROPS, d.backdrop)) d.backdrop = 'navy';
    return d;
  };
  Q.getDisplay = () => {
    const raw = Q.load('display', null), d = Q.normDisplay(raw || {});
    if (raw && JSON.stringify(Object.assign({}, Q.DISPLAY_DEFAULT, raw)) !== JSON.stringify(d)) Q.save('display', d);   // 舊設定超出範圍：存回整理後的值
    return d;
  };
  Q.setDisplay = (patch) => { const d = Q.normDisplay(Object.assign(Q.getDisplay(), patch)); Q.save('display', d); return d; };

  // 回傳這個主題在目前投影模式下的完整配色
  Q.palette = (theme, d) => {
    d = d || Q.getDisplay();
    if (d.mode === 'contrast') return Object.assign({ tone: 'contrast', bgGlow: CONTRAST.glow }, CONTRAST, optionColors({ tone: 'contrast' }, d));
    const base = Q.displayTone(d);
    const themePal = theme ? (base === 'light' ? theme.light : theme.colors) : null;
    const p = Object.assign({}, EXTRA[base], SHELL[base], themePal || {}, (theme && theme.extra && theme.extra[base]) || {});
    p.bgGlow = p.glow;
    // 深色模式：背景一律用 ⚙ 設定選的底色（主題的 accent、按鈕光暈等保留）；沒有主題的畫面，強調色也跟著底色
    if (d.mode === 'dark') {
      const bd = Q.backdrop(d);
      p.bg1 = bd.bg1; p.bg2 = bd.bg2; p.bgGlow = bd.glow;
      if (!theme) { p.glow = bd.glow; p.accent = bd.accent; p.muted = bd.muted; p.cardLine = bd.cardLine; }
    }
    // 淺色模式：背景與文字跟著所選底色的淺色版；主題的強調色保留，只有原本偏紫的（冷知識、K 歌之王的次強調色）換成底色的強調色
    if (d.mode === 'light') {
      const l = Q.backdrop(d).light;
      ['bg1', 'bg2', 'glow', 'text', 'muted', 'logo1', 'snow'].forEach((k) => { p[k] = l[k]; });
      p.bgGlow = l.glow;
      if (l.correct) p.correct = l.correct;
      if (!theme || theme.key === 'cold') { p.accent = l.accent; p.cardLine = l.cardLine; }
      if (theme && theme.key === 'ksong') p.ice = l.accent;
    }
    if (d.mode === 'custom') {
      p.bg1 = d.custom;
      p.bg2 = mix(d.custom, base === 'light' ? '#000000' : '#FFFFFF', base === 'light' ? 0.04 : 0.06);
      p.glow = p.bgGlow = mix(d.custom, p.accent, 0.35);
    }
    // 亮度往文字的方向調（深色系調亮、淺色系調暗）時，次要文字跟著往主要文字靠，維持 3:1 以上
    const b = +d.bright || 0, toward = base === 'light' ? -b : b;
    // 題號、難度、對錯色等彩色字也往文字色靠一些（保留原本的色相）
    if (toward > 0) {
      p.muted = mix(p.muted, p.text, Math.min(1, toward / 40));
      ['ice', 'accent', 'correct', 'wrong', 'l1', 'l2', 'l3'].forEach((k) => { p[k] = mix(p[k], p.text, Math.min(0.6, toward / 40)); });
      p.hintOp = '1';
    }
    p.tone = base;
    Object.assign(p, optionColors(p, d));
    return p;
  };
  // 選擇題選項格（老大 2026-12-23：不要各選項各一色，跟底色同一個風格；靠字母與位置分辨）。
  // optBg 格子底、optLine 框、optKey 字母標籤底、optKeyText 標籤字、optMarkText 公布時綠色標籤上的字；顏色只跟底色走，不跟主題
  function optionColors(p, d) {
    if (p.tone === 'contrast') return { optBg: '#000000', optLine: '#FFFFFF', optKey: '#FFFFFF', optKeyText: '#000000', optMarkText: '#000000' };
    if (d.mode === 'custom') {
      const light = p.tone === 'light';
      return { optBg: mix(d.custom, light ? '#FFFFFF' : p.text, light ? 0.6 : 0.1), optLine: mix(d.custom, p.text, 0.45), optKey: mix(d.custom, p.text, 0.85), optKeyText: d.custom, optMarkText: light ? '#FFFFFF' : '#0C2A1D' };
    }
    const bd = Q.backdrop(d);
    if (p.tone === 'light') return { optBg: mix('#FFFFFF', bd.light.glow, 0.16), optLine: mix('#FFFFFF', bd.light.accent, 0.55), optKey: bd.light.accent, optKeyText: '#FFFFFF', optMarkText: '#FFFFFF' };
    return { optBg: mix(bd.bg2, '#FFFFFF', 0.08), optLine: mix(bd.bg2, bd.accent, 0.55), optKey: bd.accent, optKeyText: bd.bg1, optMarkText: '#0C2A1D' };
  }

  Q.PALETTE_VARS = { bg1: '--t-bg1', bg2: '--t-bg2', glow: '--t-glow', bgGlow: '--t-bg-glow', accent: '--t-accent', ice: '--t-ice', text: '--t-text', muted: '--t-muted', card: '--t-card', cardLine: '--t-line', correct: '--t-ok', wrong: '--t-bad', l1: '--t-l1', l2: '--t-l2', l3: '--t-l3', snow: '--t-snow', logo1: '--t-logo1', logo2: '--t-logo2', logo3: '--t-logo3', logo4: '--t-logo4',
    plate: '--t-plate', plateLine: '--t-plate-line', team: '--t-team', hintOp: '--t-hint-op', glass: '--t-glass', lyricShadow: '--t-lyric-shadow', champ: '--t-champ',
    optBg: '--t-opt-bg', optLine: '--t-opt-line', optKey: '--t-opt-key', optKeyText: '--t-opt-key-text', optMarkText: '--t-opt-mark-text' };
  Q.MODES = [['dark', '深色'], ['light', '淺色'], ['contrast', '高對比'], ['custom', '自訂顏色']];
})();
