// 猜人物 題庫（真人、藝人照片；看圖說故事素材卡的猜人物題也會歸到這個題組）
// 格式說明：docs/題庫格式.md（素材卡：圖片題的提問方式 × 展示方式）。/*BANK*/ 與 /*END*/ 之間必須是合法 JSON。
QUIZ.addElements("who", /*BANK*/[
  {"id": "who-001", "domain": "影視動漫", "tags": ["#許光漢", "#台劇", "#台灣"], "image": "assets/img/who/who-001.jpg", "regions": [{"name": "許光漢", "kind": "人物", "box": [0, 0, 52, 100]}, {"kind": "字幕", "box": [55, 20, 38, 38]}, {"kind": "浮水印", "box": [77, 1, 15, 13], "hide": "blur"}], "people": [{"name": "許光漢", "note": "台灣演員，代表作《想見你》", "ask": "這個人是誰？"}]},
  {"id": "who-002", "domain": "音樂運動", "tags": ["#李多慧", "#韓國", "#啦啦隊"], "image": "assets/img/who/who-002.jpg", "regions": [{"name": "李多慧", "kind": "人物", "box": [30, 0, 40, 100]}, {"kind": "字幕", "box": [12, 55, 56, 35]}], "people": [{"name": "李多慧", "note": "韓國啦啦隊員，在台灣職棒擔任啦啦隊", "ask": "這個人是誰？"}]}
]/*END*/);
