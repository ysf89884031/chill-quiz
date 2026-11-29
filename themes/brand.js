// 經典品牌 主題設定：同主題的題目都套用這份設定（色彩、裝飾、音效、隨機組名）。
// /*THEME*/ 與 /*END*/ 之間必須是合法 JSON。
QUIZ.registerTheme(/*THEME*/{
  "key": "brand",
  "name": "經典品牌",
  "tagline": "看一眼就知道是哪一家",
  "order": 2,
  "colors": {
    "bg1": "#240C0C",
    "bg2": "#5C1A14",
    "glow": "#E0452B",
    "accent": "#FFB27A",
    "ice": "#FFD84D",
    "text": "#FFF5EE",
    "muted": "#E0B8A6",
    "card": "rgba(255,255,255,0.07)",
    "cardLine": "rgba(255,178,122,0.30)",
    "correct": "#7CFFB2",
    "wrong": "#FF7D8C"
  },
  "light": {
    "bg1": "#FFF6F0",
    "bg2": "#FAD9C8",
    "glow": "#F29A7A",
    "accent": "#B3361F",
    "ice": "#8A5D00",
    "text": "#2E0F0A",
    "muted": "#7A4C40",
    "card": "rgba(255,255,255,0.82)",
    "cardLine": "rgba(179,54,31,0.25)",
    "correct": "#0B8A4C",
    "wrong": "#C42C4E"
  },
  "decor": "",
  "sound": { "voice": "bright", "root": 523.25 },
  "teamNames": ["LOGO 獵人", "一眼認牌隊", "品牌雷達", "購物狂聯盟", "精品鑑定師", "眼尖消費者", "廣告看太多", "認標誌專家", "全聯福利中心常客", "開箱達人"]
}/*END*/);
