// 冷知識 主題設定：同主題的題目都套用這份設定（色彩、裝飾、音效、隨機組名）。
// /*THEME*/ 與 /*END*/ 之間必須是合法 JSON。
QUIZ.registerTheme(/*THEME*/{
  "key": "cold",
  "name": "冷知識",
  "tagline": "你知道這些日常小秘密嗎？",
  "order": 1,
  "colors": {
    "bg1": "#08192F",
    "bg2": "#10447C",
    "glow": "#4FC3FF",
    "accent": "#A8DCFF",
    "ice": "#8FE6FF",
    "text": "#F2F8FF",
    "muted": "#A9C4E0",
    "card": "rgba(255,255,255,0.07)",
    "cardLine": "rgba(165,215,255,0.28)",
    "correct": "#4FE3A6",
    "wrong": "#FF7D93"
  },
  "light": {
    "bg1": "#F2F7FF",
    "bg2": "#DCEBFF",
    "glow": "#9CC4FF",
    "accent": "#0B5CAD",
    "ice": "#0A6E99",
    "text": "#0A1A36",
    "muted": "#425578",
    "card": "rgba(255,255,255,0.80)",
    "cardLine": "rgba(11,92,173,0.25)",
    "correct": "#0D8A57",
    "wrong": "#C42C4E"
  },
  "decor": "snow",
  "sound": { "voice": "glass", "root": 659.25 },
  "teamNames": ["冷知識研究所", "冰雪聰明隊", "零下三十度", "雪花特攻隊", "急凍腦細胞", "冷場製造機", "北極熊小隊", "冰塊加點檸檬", "冷靜一下隊", "寒流來襲"]
}/*END*/);
