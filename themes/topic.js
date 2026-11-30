// 專題 主題（依標籤跨主題收題目；這份只提供外觀，不會出現在選單）設定：同主題的題目都套用這份設定（色彩、裝飾、音效、隨機組名）。
// THEME 與 END 標記之間必須是合法 JSON。
QUIZ.registerTheme(/*THEME*/{
  "key": "topic",
  "name": "專題",
  "tagline": "一個主角，各種玩法",
  "order": 90,
  "virtual": true,
  "colors": {
    "bg1": "#071A1E",
    "bg2": "#0E3A40",
    "glow": "#2EC4B6",
    "accent": "#7FF0E3",
    "ice": "#FFE08A",
    "text": "#F2FFFD",
    "muted": "#9FD3CC",
    "card": "rgba(255,255,255,0.07)",
    "cardLine": "rgba(127,240,227,0.30)",
    "correct": "#7CFFB2",
    "wrong": "#FF7D8C"
  },
  "light": {
    "bg1": "#F2FFFD",
    "bg2": "#CFF3EE",
    "glow": "#6FD9CD",
    "accent": "#0B7A70",
    "ice": "#8A5A00",
    "text": "#06302C",
    "muted": "#3E6E68",
    "card": "rgba(255,255,255,0.82)",
    "cardLine": "rgba(11,122,112,0.25)",
    "correct": "#0B8A4C",
    "wrong": "#C42C4E"
  },
  "decor": "",
  "sound": {
    "voice": "bright",
    "root": 440
  },
  "teamNames": ["鐵粉一隊", "考古小組", "資深粉絲", "應援團", "百科全書", "專題研究社", "骨灰級玩家", "細節控", "彩蛋獵人", "一題不漏"]
}/*END*/);
