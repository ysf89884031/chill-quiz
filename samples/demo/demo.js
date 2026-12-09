// 示範關（新規格預覽）的假題目與關卡設定。只有網址 index.html?preview=round:DEMO 才會載入（js/app.js startRoundPreview 動態載入），
// 一般流程、版型展示頁都不會載入。題號一律 demo- 開頭（不計使用紀錄）；圖片、影片、音檔全部借用儲存庫內現有檔案，借用的題目標「（示意）」。
// 這一關用系列關卡的做法（主題曲循環當背景音樂、題目接力、結尾小結、不計分），並套用新規格（#stage 加 class spec2，樣式在 css/app.css 的 .spec2 底下）。
(function () {
  const Q = window.QUIZ;

  // 外觀借用「看圖說故事」，另外登記成隱藏主題（不出現在選單）
  Q.registerTheme(Object.assign({}, Q.themes.pic, { key: 'demo', name: '示範關', virtual: true, order: 99 }));

  /* ---------- 素材卡（圖片題）：每張只開一種提問方式 × 一種展示方式 ---------- */
  const ELEMENTS = [
    { id: 'demo-e03', domain: '影視動漫', tags: ['#火影忍者'], image: 'assets/img/pic/pic-030.jpg',
      regions: [{ name: '主體', kind: '主體', box: [32, 0, 36, 60] }],
      work: '火影忍者', workNote: '（示意）滑動：鏡頭在主角範圍內移動，公布時拉遠', shows: { 猜作品: ['滑動'] } },
    { id: 'demo-e05', domain: '影視動漫', tags: ['#名偵探柯南'], image: 'assets/img/pic/pic-012.jpg',
      regions: [{ name: '江戶川柯南', kind: '人物', box: [32, 2, 42, 72] }],
      work: '名偵探柯南', hideWork: true, people: [{ name: '江戶川柯南', note: '（示意）遮罩：色塊逐步掀開' }], shows: { 猜人物: ['遮罩'] } },
    { id: 'demo-e07', domain: '影視動漫', tags: ['#九品芝麻官', '#周星馳'], image: 'assets/img/pic/pic-005.jpg',
      regions: [{ kind: '浮水印', box: [80, 86, 19, 14], hide: 'blur' }],
      work: '九品芝麻官', hideWork: true, quote: { text: '我天生神力啊！', original: '（示意）猜台詞用填空版型 F，字幕用遮罩蓋住' }, shows: { 猜台詞: ['遮罩'] } },
    { id: 'demo-e08', domain: '影視動漫', tags: ['#鬼滅之刃'], image: 'assets/img/pic/pic-023.jpg',
      regions: [{ name: '主體', kind: '主體', box: [28, 4, 72, 90] }],
      work: '鬼滅之刃', hideWork: true, move: '獸之呼吸', shows: { 猜招式: ['馬賽克'] } },
    { id: 'demo-e10', domain: '品牌', tags: ['#台灣', '#腳踏車'], image: 'samples/media/logo-giant.jpg',
      brand: '捷安特 GIANT', logo: true, brandNote: '（示意）轉向：顛倒翻轉後逐步轉正', shows: { 猜品牌: ['轉向'] } },
    { id: 'demo-e11', domain: '影視動漫', tags: ['#示意'], image: 'assets/img/pic/pic-040.jpg',
      regions: [{ name: '主體', kind: '主體', box: [39, 3, 13, 22] }],
      item: '長槍（槍頭）', itemNote: '（示意）放大拉遠：從局部放大，逐步拉遠', shows: { 猜物品: ['放大拉遠'] } },
    { id: 'demo-e12', domain: '影視動漫', tags: ['#神隱少女', '#示意'], image: 'assets/img/pic/pic-002.jpg',
      regions: [{ name: '主體', kind: '主體', box: [0, 0, 100, 100] }],
      place: '湯屋', placeNote: '（示意）借用《神隱少女》的畫面，馬賽克逐步變清楚', shows: { 猜地點: ['馬賽克'] } }
  ];
  Q.elements.demo = ELEMENTS;
  const fromEl = ELEMENTS.flatMap(Q.expandElement);

  /* ---------- 一般題目（選擇題 A／B／C、問答 D、聽音 G、影片 H、聽歌填空 J、錯棚現場 K） ---------- */
  const QS = [
    { id: 'demo-q01', type: 'open', template: 'G', level: 1, domain: '音樂', play: '猜主題曲', tags: ['#童謠'],
      question: { audio: 'samples/media/g-twinkle.mp3', start: 0, end: 6.7, text: '聽主題曲，猜是哪一首歌？' }, answer: '小星星',
      note: '（示意）主題曲公布後，從第 2 題起小聲循環播放當背景音樂' },
    { id: 'demo-q02', type: 'choice', level: 1, domain: '生活', play: '知識問答', tags: ['#示意'],
      question: '彩虹的第一種顏色是哪一個？', answer: '紅色', wrong: ['橙色', '黃色', '綠色'], note: '（示意）純文字選擇題' },
    { id: 'demo-q04', type: 'choice', level: 1, domain: '品牌', play: '猜LOGO', tags: ['#示意'],
      question: { image: 'samples/media/logo-puma.jpg', text: '這個標誌是哪個品牌？' }, answer: 'PUMA', wrong: ['愛迪達', '耐吉', '美津濃', '亞瑟士'], note: '（示意）題目有圖片的選擇題' },
    { id: 'demo-q06', type: 'choice', level: 2, domain: '品牌', play: '真假LOGO', tags: ['#示意'],
      question: '哪一個是法拉利的標誌？', answer: { image: 'samples/media/logo-ferrari.jpg' },
      wrong: [{ image: 'samples/media/logo-porsche.jpg' }, { image: 'samples/media/logo-lambo.jpg' }, { image: 'samples/media/logo-mazda.jpg' }, { image: 'samples/media/logo-kfc.jpg' }], note: '法拉利的標誌是黃底躍馬' },
    { id: 'demo-q09', type: 'open', level: 1, domain: '生活', play: '知識問答', tags: ['#示意'],
      question: '台灣最高的山是哪一座？', answer: '玉山', note: '標高 3,952 公尺（示意：問答揭曉版型 D）' },
    { id: 'demo-q13', type: 'open', level: 2, domain: '影視動漫', play: '看片猜作品', tags: ['#火影忍者'],
      question: { video: 'samples/media/h-naruto.mp4', start: 0, end: 4, text: '這是什麼招式？' },
      answer: { video: 'samples/media/h-naruto.mp4', start: 4, end: 7, text: '千年殺' }, note: '（示意）火影忍者：影片題 H，公布時接著播答案片段' },
    { id: 'demo-q14', type: 'open', template: 'J', level: 1, domain: '音樂', play: '歌詞填空', tags: ['#童謠'],
      question: { audio: 'samples/media/g-twinkle.mp3', start: 0, end: 6.7, text: '空格裡唱的是什麼？' },
      lyrics: '一閃一閃亮晶晶\n滿天都是［小星星］', pause: 4.9, answer: '小星星', note: '〈小星星〉（示意：聽歌填空版型 J）' },
    { id: 'demo-q15', type: 'open', level: 1, domain: '影視動漫', play: '錯棚現場', tags: ['#鬼滅之刃'],
      question: { image: 'assets/img/pic/pic-023.jpg', text: '伊之助戴著［草帽|野豬頭套|航海王］衝進森林，揮舞雙刀使出［螺旋丸|獸之呼吸|火影忍者］！' },
      note: '伊之助自創的劍技是獸之呼吸（示意：錯棚現場版型 K）' }
  ];
  Q.addQuestions('demo', fromEl.concat(QS));

  /* ---------- 關卡（照 bank/rounds.json 系列關卡的格式；spec2＝這一關套用新規格） ---------- */
  Q.DEMO_ROUND = {
    key: 'DEMO', family: 'DEMO', name: '示範關', desc: '用系列關卡的做法，檢查過場動畫與新規格排版，不計分',
    mode: '搶答', modeText: '選擇題所有人一起答；問答題搶答', scoring: { fixed: 0, penalty: 0 }, music: true,
    type: 'mixed', topic: '示範', slot: 'main', series: true, spec2: true,
    song: { audio: 'samples/media/g-twinkle.mp3', caption: '〈小星星〉', loop: true, bgm: true },
    ids: ['demo-q01', 'demo-q02', 'demo-e03-work', 'demo-q04', 'demo-e05-person1', 'demo-q06', 'demo-e07-quote', 'demo-e08-move',
      'demo-q09', 'demo-e10-brand', 'demo-e11-item', 'demo-e12-place', 'demo-q13', 'demo-q14', 'demo-q15'],
    override: {
      'demo-q02': { link: 1 }, 'demo-e03-work': { link: 2 }, 'demo-q04': { link: 3 }, 'demo-e05-person1': { link: 4 }, 'demo-q06': { link: 5 },
      'demo-e07-quote': { link: 6 }, 'demo-e08-move': { link: 7 }, 'demo-q09': { link: 8 }, 'demo-e10-brand': { link: 9 }, 'demo-e11-item': { link: 10 },
      'demo-e12-place': { link: 11 }, 'demo-q13': { link: 12, music: { q: 'mute', a: 'mute' } }, 'demo-q14': { link: 13 }, 'demo-q15': { link: 14 }
    }
  };
})();
