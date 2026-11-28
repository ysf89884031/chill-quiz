/* CHILL 益智問答：投影調整（背景模式、亮度、文字大小、畫面邊界、裝飾）
   調整值只存在這台電腦的瀏覽器，現場依投影效果調整。 */
(function () {
  const Q = window.QUIZ;

  Q.DISPLAY_DEFAULT = { mode: 'dark', bright: 0, fs: 100, margin: 0, decor: true, custom: '#1E2A4A' };
  Q.getDisplay = () => Object.assign({}, Q.DISPLAY_DEFAULT, Q.load('display', {}) || {});
  Q.setDisplay = (patch) => { const d = Object.assign(Q.getDisplay(), patch); Q.save('display', d); return d; };

  // 共用外框（標題、分組、選單、排名）的配色
  const SHELL = {
    dark: { bg1: '#110E24', bg2: '#2A2160', glow: '#5B4BD6', accent: '#C9BFFF', ice: '#8FE6FF', text: '#F6F4FF', muted: '#ABA5CC', card: 'rgba(255,255,255,0.06)', cardLine: 'rgba(200,190,255,0.22)', correct: '#4FE3A6', wrong: '#FF7D93' },
    light: { bg1: '#F4F2FB', bg2: '#DCD6F5', glow: '#B9ADF2', accent: '#4E3BC2', ice: '#0B6F96', text: '#17132E', muted: '#5B5578', card: 'rgba(255,255,255,0.78)', cardLine: 'rgba(80,60,180,0.22)', correct: '#0E8F5A', wrong: '#C8324F' }
  };
  // 依明暗模式補上的顏色（難度標籤、雪花、標題漸層）
  const EXTRA = {
    dark: { l1: '#7BE8B2', l2: '#FFC46B', l3: '#FF8BA0', snow: '#FFFFFF', logo1: '#A993FF', logo2: '#8FE6FF', logo3: '#FF9EC4', logo4: '#FFC46B' },
    light: { l1: '#0E7F4E', l2: '#A65E00', l3: '#BF2846', snow: '#7A6BD9', logo1: '#5A3FD6', logo2: '#0B7FA8', logo3: '#D2397A', logo4: '#C77700' }
  };
  const CONTRAST = { bg1: '#000000', bg2: '#000000', glow: '#000000', accent: '#FFFFFF', ice: '#FFE14D', text: '#FFFFFF', muted: '#E6E6E6', card: 'rgba(255,255,255,0.10)', cardLine: '#FFFFFF', correct: '#39FF88', wrong: '#FF5C7A',
    l1: '#39FF88', l2: '#FFE14D', l3: '#FF5C7A', snow: '#FFFFFF', logo1: '#FFFFFF', logo2: '#FFE14D', logo3: '#FFFFFF', logo4: '#FFE14D' };

  const hex = (h) => { h = h.replace('#', ''); if (h.length === 3) h = h.split('').map((c) => c + c).join(''); const n = parseInt(h, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const toHex = (rgb) => '#' + rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  const mix = (a, b, t) => toHex(hex(a).map((v, i) => v + (hex(b)[i] - v) * t));
  const lum = (h) => { const [r, g, b] = hex(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };

  // 回傳這個主題在目前投影模式下的完整配色
  Q.palette = (theme, d) => {
    d = d || Q.getDisplay();
    if (d.mode === 'contrast') return Object.assign({}, CONTRAST);
    let base = 'dark';
    if (d.mode === 'light') base = 'light';
    if (d.mode === 'custom') base = lum(d.custom) > 0.35 ? 'light' : 'dark';
    const themePal = theme ? (base === 'light' ? theme.light : theme.colors) : null;
    const p = Object.assign({}, EXTRA[base], SHELL[base], themePal || {}, (theme && theme.extra && theme.extra[base]) || {});
    if (d.mode === 'custom') {
      p.bg1 = d.custom;
      p.bg2 = mix(d.custom, base === 'light' ? '#000000' : '#FFFFFF', 0.12);
      p.glow = mix(d.custom, p.accent, 0.35);
    }
    return p;
  };

  Q.PALETTE_VARS = { bg1: '--t-bg1', bg2: '--t-bg2', glow: '--t-glow', accent: '--t-accent', ice: '--t-ice', text: '--t-text', muted: '--t-muted', card: '--t-card', cardLine: '--t-line', correct: '--t-ok', wrong: '--t-bad', l1: '--t-l1', l2: '--t-l2', l3: '--t-l3', snow: '--t-snow', logo1: '--t-logo1', logo2: '--t-logo2', logo3: '--t-logo3', logo4: '--t-logo4' };
  Q.MODES = [['dark', '深色'], ['light', '淺色'], ['contrast', '高對比'], ['custom', '自訂顏色']];
})();
