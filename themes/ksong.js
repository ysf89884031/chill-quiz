// K 歌之王 主題設定：同主題的題目都套用這份設定（色彩、裝飾、音效、隨機組名）。
// THEME 與 END 標記之間必須是合法 JSON。
QUIZ.registerTheme(/*THEME*/{
  "key": "ksong",
  "name": "K 歌之王",
  "tagline": "聽幾秒就叫得出歌名嗎？",
  "order": 4,
  "colors": {
    "bg1": "#0E0A24",
    "bg2": "#2A1060",
    "glow": "#FF3FA4",
    "accent": "#FF8AD0",
    "ice": "#B9F3FF",
    "text": "#F7F2FF",
    "muted": "#BBA9E0",
    "card": "rgba(255,255,255,0.07)",
    "cardLine": "rgba(255,138,208,0.30)",
    "correct": "#7CFFB2",
    "wrong": "#FF7D8C"
  },
  "light": {
    "bg1": "#FBF5FF",
    "bg2": "#EEDCFF",
    "glow": "#F59ACB",
    "accent": "#B0156E",
    "ice": "#5A2AA0",
    "text": "#1E0E33",
    "muted": "#6E5A8C",
    "card": "rgba(255,255,255,0.82)",
    "cardLine": "rgba(176,21,110,0.25)",
    "correct": "#0B8A4C",
    "wrong": "#C42C4E"
  },
  "decor": "",
  "sound": {
    "voice": "bright",
    "root": 523.25
  },
  "teamNames": ["麥克風殺手", "KTV 包廂王", "點歌機", "副歌大合唱", "前奏一秒隊", "走音也要唱", "切歌小隊", "練歌坊", "金曲獎評審", "熱歌榜"]
}/*END*/);
