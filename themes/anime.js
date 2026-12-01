// 動漫影視 主題設定：同主題的題目都套用這份設定（色彩、裝飾、音效、隨機組名）。
// /*THEME*/ 與 /*END*/ 之間必須是合法 JSON。
QUIZ.registerTheme(/*THEME*/{
  "key": "anime",
  "name": "動漫影視",
  "tagline": "熱血開航！你是真正的動漫迷嗎？",
  "order": 5,
  "colors": {
    "bg1": "#061631",
    "bg2": "#0B3C7A",
    "glow": "#1E8BFF",
    "accent": "#FF9E3D",
    "ice": "#7FDBFF",
    "text": "#F3F8FF",
    "muted": "#A9C1E6",
    "card": "rgba(255,255,255,0.07)",
    "cardLine": "rgba(127,219,255,0.30)",
    "correct": "#4FE3A6",
    "wrong": "#FF6F8A"
  },
  "light": {
    "bg1": "#EFF6FF",
    "bg2": "#CFE3FF",
    "glow": "#86BBFF",
    "accent": "#C24E00",
    "ice": "#0B5FA8",
    "text": "#0A1A36",
    "muted": "#46597A",
    "card": "rgba(255,255,255,0.82)",
    "cardLine": "rgba(11,95,168,0.25)",
    "correct": "#0D8A57",
    "wrong": "#C42C4E"
  },
  "decor": "",
  "sound": { "voice": "warm", "root": 698.46 },
  "teamNames": ["草帽海賊團", "熱血少年隊", "必殺技研究社", "元氣彈小隊", "主角光環隊", "變身完成隊", "動畫追番團", "爆米花影迷社", "下集待續隊", "最強夥伴團"]
}/*END*/);
