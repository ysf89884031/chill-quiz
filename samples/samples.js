// 版型展示頁的範例題目（不會出現在正式關卡）
// 圖片取自 Canva 簡報；影片、旋律、動畫由程式產生（旋律〈小星星〉為公有領域）。
QUIZ.addQuestions("sample", /*BANK*/[
  {"id": "sample-001", "type": "choice", "level": 1, "domain": "生活", "play": "冷知識", "tags": ["#居家"], "question": "3 Pin 插頭中，圓形（最粗）的端子是什麼？", "answer": "接地", "wrong": ["火線", "零線", "過載保護"]},
  {"id": "sample-002", "type": "choice", "level": 1, "domain": "科學自然", "play": "冷知識", "tags": ["#食物"], "question": "洋芋片袋裡充滿的氣體是什麼？", "answer": "氮氣", "wrong": ["二氧化碳", "氧氣", "氦氣", "氫氣", "氬氣", "一般空氣"], "note": "錯誤選項寫了 6 個，每次隨機抽 3 個顯示"},
  {"id": "sample-003", "type": "choice", "level": 1, "domain": "品牌", "play": "猜LOGO", "tags": ["#台灣"], "question": {"image": "samples/media/logo-giant.jpg", "text": "這個標誌是哪個品牌？"}, "answer": "捷安特 GIANT", "wrong": ["美利達", "光陽機車", "宏碁", "中華電信", "台灣大哥大"]},
  {"id": "sample-004", "type": "choice", "level": 2, "domain": "影視動漫", "play": "看片猜作品", "tags": ["#火影忍者"], "question": {"video": "samples/media/h-naruto.mp4", "start": 0, "end": 4, "text": "畫面中的角色出自哪部作品？"}, "answer": "火影忍者", "wrong": ["航海王", "鬼滅之刃", "七龍珠", "死神"]},
  {"id": "sample-005", "type": "choice", "level": 1, "domain": "品牌", "play": "真假LOGO", "tags": ["#汽車"], "question": "哪一個是法拉利的標誌？", "answer": {"image": "samples/media/logo-ferrari.jpg"}, "wrong": [{"image": "samples/media/logo-porsche.jpg"}, {"image": "samples/media/logo-lambo.jpg"}, {"image": "samples/media/logo-mazda.jpg"}, {"image": "samples/media/logo-kfc.jpg"}], "note": "法拉利的標誌是黃底躍馬"},
  {"id": "sample-006", "type": "open", "level": 1, "domain": "科學自然", "play": "知識問答", "tags": ["#物理"], "question": "「慣性定律」是由哪位科學家提出的？", "answer": "牛頓", "note": "也就是牛頓第一運動定律"},
  {"id": "sample-007", "type": "open", "level": 2, "domain": "音樂", "play": "空耳猜歌", "tags": ["#五月天", "#華語流行"], "title": "空耳猜歌", "question": "為什麼死去了\n還要背乘法呢", "answer": "五月天〈你不是真正的快樂〉", "note": "原詞：為什麼失去了 還要被懲罰呢"},
  {"id": "sample-008", "type": "open", "level": 3, "domain": "科學自然", "play": "知識問答", "tags": ["#數學"], "question": "這種會自己演變的格子圖案，是哪一種數學遊戲？", "answer": {"anim": "samples/media/anim-life.webm", "text": "康威生命遊戲"}},
  {"id": "sample-009", "type": "open", "level": 2, "domain": "影視動漫", "play": "猜人物", "tags": ["#名偵探柯南"], "question": {"image": "samples/media/el-conan.jpg", "text": "這個角色是誰？"}, "answer": "江戶川柯南", "note": "名偵探柯南", "effect": "zoom", "focusBox": [36, 18, 30, 42]},
  {"id": "sample-010", "type": "open", "level": 2, "domain": "影視動漫", "play": "猜人物", "tags": ["#名偵探柯南"], "question": {"image": "samples/media/el-conan.jpg", "text": "這個角色是誰？"}, "answer": "江戶川柯南", "note": "名偵探柯南", "effect": "mosaic"},
  {"id": "sample-011", "type": "open", "level": 1, "domain": "品牌", "play": "猜LOGO", "tags": ["#汽車"], "question": {"image": "samples/media/logo-ferrari.png", "text": "看剪影，猜品牌"}, "answer": {"image": "samples/media/b13a.jpg", "text": "法拉利 Ferrari"}, "effect": "silhouette"},
  {"id": "sample-012", "type": "open", "level": 2, "domain": "影視動漫", "play": "猜人物", "tags": ["#名偵探柯南"], "question": {"image": "samples/media/el-conan.jpg", "text": "這個角色是誰？"}, "answer": "江戶川柯南", "note": "名偵探柯南", "effect": "swap"},
  {"id": "sample-013", "type": "fill", "level": 1, "domain": "音樂", "play": "歌詞填空", "tags": ["#周杰倫", "#華語流行"], "title": "周杰倫〈稻香〉", "question": "所謂的那快樂\n{赤腳在田裡追蜻蜓追到}累了"},
  {"id": "sample-014", "type": "fill", "level": 1, "domain": "音樂", "play": "歌詞填空", "tags": ["#王心凌", "#華語流行"], "title": "王心凌〈心電心〉", "question": "手心貼手心 一起心電心\n高矮不在意 {也不管你幾公斤}"},
  {"id": "sample-015", "type": "open", "level": 1, "domain": "音樂", "play": "猜歌名", "tags": ["#童謠"], "question": {"audio": "samples/media/g-twinkle.mp3", "text": "聽旋律，猜歌名"}, "answer": "小星星", "note": "旋律來自法國民謠，莫札特曾為它寫過變奏曲"},
  {"id": "sample-016", "type": "open", "level": 2, "domain": "影視動漫", "play": "看片猜作品", "tags": ["#火影忍者"], "question": {"video": "samples/media/h-naruto.mp4", "start": 0, "end": 4, "text": "這是什麼招式？"}, "answer": {"video": "samples/media/h-naruto.mp4", "start": 4, "end": 7, "text": "千年殺"}, "note": "火影忍者"},
  {"id": "sample-017", "type": "truefalse", "level": 1, "domain": "科學自然", "play": "是非快問", "tags": ["#食物"], "question": "洋芋片袋裡充滿的是氮氣。", "answer": true, "note": "氮氣不會讓油脂氧化，還能保護洋芋片不被壓碎"},
  {"id": "sample-018", "type": "truefalse", "level": 2, "domain": "科學自然", "play": "是非快問", "tags": ["#科學迷思"], "question": "馬桶沖水的螺旋方向，是由地球自轉決定的。", "answer": false, "note": "其實是由馬桶出水口的設計決定"},
  {"id": "sample-019", "type": "open", "template": "J", "level": 1, "domain": "音樂", "play": "歌詞填空", "tags": ["#童謠"], "question": {"audio": "samples/media/g-twinkle.mp3", "start": 0, "end": 6.7, "text": "空格裡唱的是什麼？"}, "lyrics": "一閃一閃亮晶晶\n滿天都是［小星星］", "pause": 4.9, "answer": "小星星", "note": "〈小星星〉"},
  {"id": "sample-020", "set": "sample-set", "setIndex": 1, "material": {"audio": "samples/media/g-twinkle.mp3", "start": 0, "end": 6.7, "caption": "一段熟悉的旋律"}, "type": "open", "level": 1, "domain": "音樂", "play": "猜歌名", "tags": ["#童謠"], "question": "剛剛那段旋律是哪一首兒歌？", "answer": "小星星", "tip": "晚上抬頭看得到"},
  {"id": "sample-021", "set": "sample-set", "setIndex": 2, "type": "choice", "level": 2, "domain": "音樂", "play": "知識問答", "tags": ["#童謠"], "question": "這段旋律最早來自哪一國的民謠？", "answer": "法國", "wrong": ["德國", "英國", "義大利"], "note": "法國民謠〈媽媽，我要告訴你〉"},
  {"id": "sample-022", "set": "sample-set", "setIndex": 3, "type": "truefalse", "level": 2, "domain": "音樂", "play": "是非快問", "tags": ["#童謠"], "question": "莫札特曾用這段旋律寫過一組鋼琴變奏曲。", "answer": true, "note": "〈小星星變奏曲〉K.265"},
  {"id": "sample-023", "set": "sample-set", "setIndex": 4, "type": "fill", "level": 1, "domain": "音樂", "play": "歌詞填空", "tags": ["#童謠"], "title": "〈小星星〉", "question": "一閃一閃{亮晶晶}\n滿天都是小星星"},
  {"id": "sample-024", "set": "sample-set", "setIndex": 5, "type": "choice", "level": 3, "domain": "音樂", "play": "知識問答", "tags": ["#童謠"], "question": "下列哪一首歌，和這首用的是同一段旋律？", "answer": "ABC 字母歌", "wrong": ["生日快樂", "兩隻老虎", "倫敦鐵橋垮下來"], "note": "英文的〈ABC 字母歌〉也是這段旋律"},
  {"id": "sample-025", "set": "sample-series", "setIndex": 1, "material": {"audio": "assets/audio/ksong/s35-2.mp3", "caption": "小阿七〈從前說〉", "loop": true, "bgm": true}, "type": "open", "level": 1, "domain": "音樂", "play": "猜歌名", "tags": ["#小阿七", "#華語流行"], "question": "正在播的這首歌叫什麼？", "answer": "從前說", "note": "小阿七〈從前說〉；公布後這首歌會繼續小聲播放，當這一組的背景音樂"},
  {"id": "sample-026", "set": "sample-series", "setIndex": 2, "type": "open", "level": 1, "domain": "音樂", "play": "猜歌手", "tags": ["#小阿七", "#華語流行"], "question": "這首歌是誰唱的？", "answer": "小阿七"},
  {"id": "sample-027", "set": "sample-series", "setIndex": 3, "type": "choice", "level": 1, "domain": "音樂", "play": "知識問答", "question": "流行歌裡的「副歌」通常是哪一段？", "answer": "重複最多次的高潮", "wrong": ["開頭的純音樂", "結尾的淡出", "主歌前的念白"]},
  {"id": "sample-028", "set": "sample-series", "setIndex": 4, "type": "open", "level": 1, "domain": "音樂", "play": "猜歌名", "tags": ["#童謠"], "question": {"audio": "samples/media/g-twinkle.mp3", "start": 0, "end": 6.7, "text": "換一段旋律：這是哪首兒歌？"}, "answer": "小星星", "note": "題目自己有聲音時，背景音樂會先淡出，播完再接回"},
  {"id": "sample-029", "set": "sample-series", "setIndex": 5, "type": "truefalse", "level": 1, "domain": "音樂", "play": "是非快問", "question": "標準鋼琴的白鍵比黑鍵多。", "answer": true, "note": "白鍵 52 個、黑鍵 36 個"},
  {"id": "sample-030", "set": "sample-series", "setIndex": 6, "type": "choice", "level": 2, "domain": "音樂", "play": "知識問答", "question": "標準鋼琴一共有幾個琴鍵？", "answer": "88 個", "wrong": ["76 個", "61 個", "100 個"]},
  {"id": "sample-031", "set": "sample-series", "setIndex": 7, "type": "fill", "level": 1, "domain": "音樂", "play": "知識問答", "title": "唱名", "question": "Do Re Mi Fa {Sol} La Si"},
  {"id": "sample-032", "set": "sample-series", "setIndex": 8, "type": "choice", "level": 2, "domain": "音樂", "play": "知識問答", "question": "下列哪一種樂器屬於打擊樂器？", "answer": "木琴", "wrong": ["長笛", "小提琴", "小號"]},
  {"id": "sample-033", "set": "sample-series", "setIndex": 9, "type": "truefalse", "level": 2, "domain": "音樂", "play": "是非快問", "question": "一般的古典吉他有 6 條弦。", "answer": true},
  {"id": "sample-034", "set": "sample-series", "setIndex": 10, "type": "open", "level": 3, "domain": "音樂", "play": "知識問答", "question": "表示「每分鐘幾拍」的英文縮寫是什麼？", "answer": "BPM", "note": "Beats Per Minute"},
  {"id": "sample-035", "type": "open", "level": 1, "domain": "影視動漫", "play": "錯棚現場", "tags": ["#鬼滅之刃"], "question": {"image": "samples/media/el-inosuke.jpg", "text": "伊之助戴著［草帽|野豬頭套|航海王］衝進森林，揮舞雙刀使出［螺旋丸|獸之呼吸|火影忍者］！"}, "note": "伊之助自創的劍技是獸之呼吸"},
  {"id": "sample-036", "type": "open", "level": 3, "domain": "影視動漫", "play": "錯棚現場", "tags": ["#火影忍者"], "question": {"image": "samples/media/el-naruto.jpg", "text": "鳴人在［霍格華茲|木葉村|哈利波特］吃完［銅鑼燒|一樂拉麵|哆啦A夢］，結印變出一堆［替身|影分身|JOJO的奇妙冒險］。他召喚［皮卡丘|蛤蟆文太|精靈寶可夢］，再用［龜派氣功|螺旋丸|七龍珠］打倒敵人！"}},
  {"id": "sample-037", "type": "open", "level": 1, "domain": "影視動漫", "play": "猜作品", "tags": ["#火影忍者"], "question": {"image": "samples/media/el-naruto.jpg", "text": "這是哪一部動畫？"}, "answer": "火影忍者", "reveal": {"video": "samples/media/h-naruto.mp4", "start": 0, "end": 7, "text": "火影忍者 片頭"}, "note": "看片猜作品：公布後約 1 秒放大播放答案頁片段（正式題目放 OP 10～15 秒）"},
  {"id": "sample-038", "type": "open", "level": 1, "domain": "影視動漫", "play": "看片猜作品", "tags": ["#火影忍者"], "question": {"video": "samples/media/h-naruto.mp4", "start": 0, "end": 4, "text": "這是哪一部動畫？"}, "regions": [{"name": "片名", "kind": "作品名", "box": [64, 6, 32, 14]}], "answer": "火影忍者", "reveal": {"video": "samples/media/h-naruto.mp4", "start": 0, "end": 7, "text": "火影忍者 片頭"}, "note": "影片上的作品名用遮罩蓋住，公布時露出"},
  {"id": "sample-039", "type": "open", "level": 1, "domain": "音樂", "play": "猜歌名", "tags": ["#童謠"], "question": {"audio": "samples/media/g-twinkle.mp3", "start": 0, "end": 3.3, "text": "聽前半段，猜歌名"}, "answer": {"audio": "samples/media/g-twinkle.mp3", "start": 3.3, "end": 6.7, "text": "小星星"}, "note": "題目／答案成對：公布時播答案片段"}
]/*END*/);

QUIZ.GALLERY_LIST = [
  { tpl: 'A', name: '文字選擇', desc: '題目與選項都是文字（冷知識）', ids: ['sample-001', 'sample-002'] },
  { tpl: 'B', name: '圖片／影片題目＋文字選項', desc: '左邊圖片或影片，右邊選項', ids: ['sample-003', 'sample-004'] },
  { tpl: 'C', name: '圖片選項', desc: '選項是圖片，例如「哪一個才是正確的 LOGO」', ids: ['sample-005'] },
  { tpl: 'D', name: '問答揭曉', desc: '答案卡片翻轉，可放文字、圖片或動畫（金頭腦、空耳）', ids: ['sample-006', 'sample-007', 'sample-008'] },
  { tpl: 'E', name: '看圖揭曉', desc: '一般題目的圖（同一題、同一張圖）：全圖、馬賽克、放大縮小三種展示方式', ids: ['sample-012', 'sample-010', 'sample-009'] },
  { tpl: 'P', name: '圖片題（素材卡）', desc: '同一種提問的畫面都一樣，只換素材：猜人物×全圖／馬賽克／放大縮小、猜台詞×全圖／馬賽克、猜品牌（展示台）', ids: ['sample-e01-person1', 'sample-e02-person1', 'sample-e03-person1', 'sample-e04-quote', 'sample-e05-quote', 'sample-e06-brand'] },
  { tpl: 'F', name: '歌詞填空', desc: '公布時空格逐字補上（K哥之王）', ids: ['sample-013', 'sample-014'] },
  { tpl: 'G', name: '聽音猜題', desc: '播放聲音片段，公布歌名或答案；題目／答案成對時公布播答案片段', ids: ['sample-015', 'sample-039'] },
  { tpl: 'J', name: '聽歌填空', desc: '播到空格前停下顯示歌詞；公布不重播，答案直接填入（按 L 從頭播）', ids: ['sample-019'] },
  { tpl: 'H', name: '影片題', desc: '播放片段後暫停出題，公布時接著播答案片段', ids: ['sample-016'] },
  { tpl: 'I', name: '是非題', desc: '大型 ○／✕，快問快答', ids: ['sample-017', 'sample-018'] },
  { tpl: 'S', name: '素材題組', desc: '先播素材，同一個素材出 5 題（角落可重播），最後是小結過場', ids: ['sample-020', 'sample-021', 'sample-022', 'sample-023', 'sample-024'] },
  { tpl: 'K', name: '錯棚現場', desc: '作品圖＋一句話，句子裡混進其他作品的詞；每按一下由左到右揭開一個錯詞（劃掉、換正確詞、標出處）', ids: ['sample-035', 'sample-036'] },
  { tpl: 'V', name: '看片猜作品', desc: '截圖／音檔／靜音影片出題，搶答作品名稱；公布後播片頭片段', ids: ['sample-037', 'sample-038'] },
  { tpl: 'T', name: '系列專題', desc: '第 1 題聽主題曲猜作品，公布後主題曲轉小聲當背景音樂、換題不中斷，共 10 題，小結循環播放', ids: ['sample-025', 'sample-026', 'sample-027', 'sample-028', 'sample-029', 'sample-030', 'sample-031', 'sample-032', 'sample-033', 'sample-034'] }
];

// 圖片題（素材卡）樣本：同一種提問方式的畫面一模一樣，只換素材（老大 2026-12-19）。
// 照素材卡改版的新格式：素材卡（下面 MATS，編號 S- 開頭，只給樣本頁用）決定圖與特效，一張一種（effect：無特效／馬賽克／放大縮小＋zoom 起點框）；
// 出題卡（ELS）用 mid 指向素材卡，asks 只列要出的提問（只開這頁要的那一種）。圖片放 samples/media/（題庫素材搬家也不影響這頁）。
(function () {
  const Q = window.QUIZ;
  const ok = { solo: true, illus: false, state: '已核准', date: '2026-12-19' };
  const MATS = [
    Object.assign({ mid: 'S-0001', image: 'samples/media/el-naruto.jpg', subject: '漩渦鳴人', effect: '無特效' }, ok),
    Object.assign({ mid: 'S-0002', image: 'samples/media/el-naruto.jpg', subject: '漩渦鳴人', effect: '馬賽克' }, ok),
    Object.assign({ mid: 'S-0003', image: 'samples/media/el-naruto.jpg', subject: '漩渦鳴人', effect: '放大縮小', zoom: [40, 4, 18, 36] }, ok),
    Object.assign({ mid: 'S-0004', image: 'samples/media/el-conan.jpg', subject: '江戶川柯南', effect: '無特效' }, ok),
    Object.assign({ mid: 'S-0005', image: 'samples/media/el-conan.jpg', subject: '江戶川柯南', effect: '馬賽克' }, ok),
    Object.assign({ mid: 'S-0006', image: 'samples/media/el-puma-logo.webp', image2: 'samples/media/el-puma-cut.webp', subject: 'PUMA', effect: '馬賽克' }, ok)
  ];
  MATS.forEach((m) => { Q.materials[m.mid] = m; });
  const naruto = { domain: '影視動漫', tags: ['#火影忍者'], work: '火影忍者', hideWork: true, people: [{ name: '漩渦鳴人', note: '立志成為火影的木葉忍者' }], asks: ['猜人物'] };
  const conan = { domain: '影視動漫', tags: ['#名偵探柯南'], work: '名偵探柯南', hideWork: true, quote: { text: '真相永遠只有一個！', original: '真実はいつもひとつ！' }, asks: ['猜台詞'] };
  const ELS = [
    Object.assign({ id: 'sample-e01', mid: 'S-0001' }, naruto),
    Object.assign({ id: 'sample-e02', mid: 'S-0002' }, naruto),
    Object.assign({ id: 'sample-e03', mid: 'S-0003' }, naruto),
    Object.assign({ id: 'sample-e04', mid: 'S-0004' }, conan),
    Object.assign({ id: 'sample-e05', mid: 'S-0005' }, conan),
    { id: 'sample-e06', mid: 'S-0006', domain: '品牌', tags: ['#PUMA'], logo: true, brand: 'PUMA', brandAsk: '這是哪個品牌的標誌？', cutout: true, asks: ['猜品牌'] }
  ];
  Q.elements.sample = ELS;
  Q.addQuestions('sample', ELS.flatMap(Q.expandElement));
})();
