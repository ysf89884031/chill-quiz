// 版型展示頁的範例題目（不會出現在正式關卡）
// 圖片取自 Canva 簡報；影片、旋律、動畫由程式產生（旋律〈小星星〉為公有領域）。
QUIZ.addQuestions("sample", /*BANK*/[
  {"id": "sample-001", "type": "choice", "level": 1, "domain": "生活", "play": "冷知識", "tags": ["#居家"], "question": "3 Pin 插頭中，圓形（最粗）的端子是什麼？", "answer": "接地", "wrong": ["火線", "零線", "過載保護"]},
  {"id": "sample-002", "type": "choice", "level": 1, "domain": "科學自然", "play": "冷知識", "tags": ["#食物"], "question": "洋芋片袋裡充滿的氣體是什麼？", "answer": "氮氣", "wrong": ["二氧化碳", "氧氣", "氦氣", "氫氣", "氬氣", "一般空氣"], "note": "錯誤選項寫了 6 個，每次隨機抽 3 個顯示"},
  {"id": "sample-003", "type": "choice", "level": 1, "domain": "品牌", "play": "猜LOGO", "tags": ["#台灣"], "question": {"image": "samples/media/logo-giant.jpg", "text": "這個標誌是哪個品牌？"}, "answer": "捷安特 GIANT", "wrong": ["美利達", "光陽機車", "宏碁", "中華電信", "台灣大哥大"]},
  {"id": "sample-004", "type": "choice", "level": 2, "domain": "影視動漫", "play": "看片猜作品", "tags": ["#火影忍者"], "question": {"video": "samples/media/h-naruto.mp4", "start": 0, "end": 4, "text": "畫面中的角色出自哪部作品？"}, "answer": "火影忍者", "wrong": ["航海王", "鬼滅之刃", "七龍珠", "死神"]},
  {"id": "sample-005", "type": "choice", "level": 1, "domain": "品牌", "play": "真假LOGO", "tags": ["#汽車"], "question": "哪一個是法拉利的標誌？", "answer": {"image": "samples/media/logo-ferrari.jpg"}, "wrong": [{"image": "samples/media/logo-porsche.jpg"}, {"image": "samples/media/logo-lambo.jpg"}, {"image": "samples/media/logo-mazda.jpg"}, {"image": "samples/media/logo-kfc.jpg"}], "note": "法拉利的標誌是黃底躍馬"},
  {"id": "sample-006", "type": "open", "level": 1, "domain": "科學自然", "play": "知識問答", "tags": ["#物理"], "question": "「慣性定律」是由哪位科學家提出的？", "answer": "牛頓", "note": "也就是牛頓第一運動定律"},
  {"id": "sample-007", "type": "open", "level": 2, "domain": "音樂運動", "play": "空耳猜歌", "tags": ["#五月天", "#華語流行"], "title": "空耳猜歌", "question": "為什麼死去了\n還要背乘法呢", "answer": "五月天〈你不是真正的快樂〉", "note": "原詞：為什麼失去了 還要被懲罰呢"},
  {"id": "sample-008", "type": "open", "level": 3, "domain": "科學自然", "play": "知識問答", "tags": ["#數學"], "question": "這種會自己演變的格子圖案，是哪一種數學遊戲？", "answer": {"anim": "samples/media/anim-life.webm", "text": "康威生命遊戲"}},
  {"id": "sample-009", "type": "open", "level": 2, "domain": "影視動漫", "play": "猜人物", "tags": ["#鬼滅之刃"], "question": {"image": "samples/media/p03a.jpg", "text": "他是誰？"}, "answer": "嘴平伊之助", "note": "鬼滅之刃", "effect": "zoom", "focus": [74, 42], "hints": 2},
  {"id": "sample-010", "type": "open", "level": 2, "domain": "品牌", "play": "猜LOGO", "tags": ["#精品"], "question": {"image": "samples/media/logo-hermes.jpg", "text": "這是哪個品牌的標誌？"}, "answer": {"image": "samples/media/b09a.jpg", "text": "愛馬仕 Hermès"}, "effect": "mosaic", "hints": 3},
  {"id": "sample-011", "type": "open", "level": 1, "domain": "品牌", "play": "猜LOGO", "tags": ["#汽車"], "question": {"image": "samples/media/logo-ferrari.png", "text": "看剪影，猜品牌"}, "answer": {"image": "samples/media/b13a.jpg", "text": "法拉利 Ferrari"}, "effect": "silhouette"},
  {"id": "sample-012", "type": "open", "level": 1, "domain": "品牌", "play": "猜LOGO", "tags": ["#台灣", "#飲料"], "question": {"image": "samples/media/b04q.jpg", "text": "這是哪個品牌？"}, "answer": {"image": "samples/media/b04a.jpg", "text": "得正"}, "effect": "swap"},
  {"id": "sample-013", "type": "fill", "level": 1, "domain": "音樂運動", "play": "歌詞填空", "tags": ["#周杰倫", "#華語流行"], "title": "周杰倫〈稻香〉", "question": "所謂的那快樂\n{赤腳在田裡追蜻蜓追到}累了"},
  {"id": "sample-014", "type": "fill", "level": 1, "domain": "音樂運動", "play": "歌詞填空", "tags": ["#王心凌", "#華語流行"], "title": "王心凌〈心電心〉", "question": "手心貼手心 一起心電心\n高矮不在意 {也不管你幾公斤}"},
  {"id": "sample-015", "type": "open", "level": 1, "domain": "音樂運動", "play": "猜歌名", "tags": ["#童謠"], "question": {"audio": "samples/media/g-twinkle.mp3", "text": "聽旋律，猜歌名"}, "answer": "小星星", "note": "旋律來自法國民謠，莫札特曾為它寫過變奏曲"},
  {"id": "sample-016", "type": "open", "level": 2, "domain": "影視動漫", "play": "看片猜作品", "tags": ["#火影忍者"], "question": {"video": "samples/media/h-naruto.mp4", "start": 0, "end": 4, "text": "這是什麼招式？"}, "answer": {"video": "samples/media/h-naruto.mp4", "start": 4, "end": 7, "text": "千年殺"}, "note": "火影忍者"},
  {"id": "sample-017", "type": "truefalse", "level": 1, "domain": "科學自然", "play": "是非快問", "tags": ["#食物"], "question": "洋芋片袋裡充滿的是氮氣。", "answer": true, "note": "氮氣不會讓油脂氧化，還能保護洋芋片不被壓碎"},
  {"id": "sample-018", "type": "truefalse", "level": 2, "domain": "科學自然", "play": "是非快問", "tags": ["#科學迷思"], "question": "馬桶沖水的螺旋方向，是由地球自轉決定的。", "answer": false, "note": "其實是由馬桶出水口的設計決定"},
  {"id": "sample-019", "type": "open", "template": "J", "level": 1, "domain": "音樂運動", "play": "歌詞填空", "tags": ["#童謠"], "question": {"audio": "samples/media/g-twinkle.mp3", "start": 0, "end": 6.7, "text": "空格裡唱的是什麼？"}, "lyrics": "一閃一閃亮晶晶\n滿天都是［小星星］", "pause": 4.9, "answer": "小星星", "note": "〈小星星〉"},
  {"id": "sample-020", "set": "sample-set", "setIndex": 1, "material": {"audio": "samples/media/g-twinkle.mp3", "start": 0, "end": 6.7, "caption": "一段熟悉的旋律"}, "type": "open", "level": 1, "domain": "音樂運動", "play": "猜歌名", "tags": ["#童謠"], "question": "剛剛那段旋律是哪一首兒歌？", "answer": "小星星", "tip": "晚上抬頭看得到"},
  {"id": "sample-021", "set": "sample-set", "setIndex": 2, "type": "choice", "level": 2, "domain": "音樂運動", "play": "知識問答", "tags": ["#童謠"], "question": "這段旋律最早來自哪一國的民謠？", "answer": "法國", "wrong": ["德國", "英國", "義大利"], "note": "法國民謠〈媽媽，我要告訴你〉"},
  {"id": "sample-022", "set": "sample-set", "setIndex": 3, "type": "truefalse", "level": 2, "domain": "音樂運動", "play": "是非快問", "tags": ["#童謠"], "question": "莫札特曾用這段旋律寫過一組鋼琴變奏曲。", "answer": true, "note": "〈小星星變奏曲〉K.265"},
  {"id": "sample-023", "set": "sample-set", "setIndex": 4, "type": "fill", "level": 1, "domain": "音樂運動", "play": "歌詞填空", "tags": ["#童謠"], "title": "〈小星星〉", "question": "一閃一閃{亮晶晶}\n滿天都是小星星"},
  {"id": "sample-024", "set": "sample-set", "setIndex": 5, "type": "choice", "level": 3, "domain": "音樂運動", "play": "知識問答", "tags": ["#童謠"], "question": "下列哪一首歌，和這首用的是同一段旋律？", "answer": "ABC 字母歌", "wrong": ["生日快樂", "兩隻老虎", "倫敦鐵橋垮下來"], "note": "英文的〈ABC 字母歌〉也是這段旋律"}
]/*END*/);

QUIZ.GALLERY_LIST = [
  { tpl: 'A', name: '文字選擇', desc: '題目與選項都是文字（冷知識）', ids: ['sample-001', 'sample-002'] },
  { tpl: 'B', name: '圖片／影片題目＋文字選項', desc: '左邊圖片或影片，右邊選項', ids: ['sample-003', 'sample-004'] },
  { tpl: 'C', name: '圖片選項', desc: '選項是圖片，例如「哪一個才是正確的 LOGO」', ids: ['sample-005'] },
  { tpl: 'D', name: '問答揭曉', desc: '答案卡片翻轉，可放文字、圖片或動畫（金頭腦、空耳）', ids: ['sample-006', 'sample-007', 'sample-008'] },
  { tpl: 'E', name: '看圖揭曉', desc: '局部放大、馬賽克、剪影、換圖四種揭曉效果', ids: ['sample-009', 'sample-010', 'sample-011', 'sample-012'] },
  { tpl: 'F', name: '歌詞填空', desc: '公布時空格逐字補上（K哥之王）', ids: ['sample-013', 'sample-014'] },
  { tpl: 'G', name: '聽音猜題', desc: '播放聲音片段，公布歌名或答案', ids: ['sample-015'] },
  { tpl: 'H', name: '影片題', desc: '播放片段後暫停出題，公布時接著播答案片段', ids: ['sample-016'] },
  { tpl: 'I', name: '是非題', desc: '大型 ○／✕，快問快答', ids: ['sample-017', 'sample-018'] },
  { tpl: 'S', name: '素材題組', desc: '先播素材，同一個素材出 5 題（角落可重播），最後小結全對獎勵', ids: ['sample-020', 'sample-021', 'sample-022', 'sample-023', 'sample-024'] }
];
