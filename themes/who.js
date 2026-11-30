// 猜人物 主題設定（片頭影片標題叫「我是誰」，不是分類名稱）：同主題的題目都套用這份設定（色彩、裝飾、音效、隨機組名）。
// THEME 與 END 標記之間必須是合法 JSON。
QUIZ.registerTheme(/*THEME*/{
  "key": "who",
  "name": "猜人物",
  "tagline": "看一眼就叫得出名字嗎？",
  "order": 3,
  "colors": {
    "bg1": "#1E1608",
    "bg2": "#4A3410",
    "glow": "#E0A92B",
    "accent": "#FFD98A",
    "ice": "#FFF1C2",
    "text": "#FFF8EA",
    "muted": "#D8C49A",
    "card": "rgba(255,255,255,0.07)",
    "cardLine": "rgba(255,217,138,0.30)",
    "correct": "#7CFFB2",
    "wrong": "#FF7D8C"
  },
  "light": {
    "bg1": "#FFF8EA",
    "bg2": "#F6E2B4",
    "glow": "#EBC56A",
    "accent": "#8A5A00",
    "ice": "#6B4500",
    "text": "#2A1C04",
    "muted": "#7A6236",
    "card": "rgba(255,255,255,0.82)",
    "cardLine": "rgba(138,90,0,0.25)",
    "correct": "#0B8A4C",
    "wrong": "#C42C4E"
  },
  "decor": "",
  "sound": {
    "voice": "bright",
    "root": 493.88
  },
  "teamNames": [
    "認臉高手",
    "追星族",
    "一眼認出隊",
    "演藝圈百科",
    "八卦雷達",
    "粉絲後援會",
    "鏡頭前的你",
    "臉盲救星",
    "明星臉",
    "星探小隊"
  ]
}/*END*/);
