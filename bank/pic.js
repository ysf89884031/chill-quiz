// 看圖說故事 題庫
// 格式說明：docs/題庫格式.md
// 注意：/*BANK*/ 與 /*END*/ 之間必須是合法 JSON（雙引號、最後一筆後面不加逗號），tools/build.py 會讀取並檢查。
// pic-012～016 是推測的題目，先設成 "status": "off"，確認答案後改成 "on"。
QUIZ.addQuestions("pic", /*BANK*/[
  {"id": "pic-001", "type": "open", "level": 2, "domain": "影視動漫", "tags": ["#咒術迴戰", "#日本"], "question": {"image": "assets/img/pic/pic-001.jpg", "text": "他是誰？"}, "answer": "五條悟", "note": "咒術迴戰", "effect": "zoom", "focus": [50, 38]},
  {"id": "pic-002", "type": "open", "level": 2, "domain": "影視動漫", "tags": ["#神隱少女", "#日本", "#經典台詞"], "question": {"image": "assets/img/pic/pic-002q.jpg", "text": "她說了什麼？"}, "answer": {"image": "assets/img/pic/pic-002.jpg", "text": "不能吃太胖喔，會被殺掉的"}, "note": "神隱少女", "effect": "swap"},
  {"id": "pic-003", "type": "open", "level": 2, "domain": "影視動漫", "tags": ["#航海王", "#日本"], "question": {"image": "assets/img/pic/pic-003.jpg", "text": "他是誰？"}, "answer": "哥爾・D・羅傑", "note": "航海王", "effect": "mosaic"},
  {"id": "pic-004", "type": "open", "level": 2, "domain": "影視動漫", "tags": ["#經典台詞"], "question": {"image": "assets/img/pic/pic-004q.jpg", "text": "他說了什麼？"}, "answer": {"image": "assets/img/pic/pic-004.jpg", "text": "我是說在座的各位都是垃圾"}, "note": "出處待確認", "effect": "swap"},
  {"id": "pic-005", "type": "open", "level": 2, "domain": "影視動漫", "tags": ["#經典台詞"], "question": {"image": "assets/img/pic/pic-005q.jpg", "text": "他說了什麼？"}, "answer": {"image": "assets/img/pic/pic-005.jpg", "text": "我天生神力啊！"}, "note": "出處待確認", "effect": "swap"},
  {"id": "pic-006", "type": "open", "level": 2, "domain": "影視動漫", "tags": ["#經典台詞"], "question": {"image": "assets/img/pic/pic-006q.jpg", "text": "他說了什麼？"}, "answer": {"image": "assets/img/pic/pic-006.jpg", "text": "我的 Armani…"}, "note": "出處待確認", "effect": "swap"},
  {"id": "pic-007", "type": "open", "level": 2, "domain": "影視動漫", "tags": ["#經典台詞"], "question": {"image": "assets/img/pic/pic-007q.jpg", "text": "她說了什麼？"}, "answer": {"image": "assets/img/pic/pic-007.jpg", "text": "是這樣嗎"}, "note": "出處待確認", "effect": "swap"},
  {"id": "pic-008", "type": "open", "level": 2, "domain": "影視動漫", "tags": ["#少林足球", "#周星馳", "#經典台詞"], "question": {"image": "assets/img/pic/pic-008q.jpg", "text": "他們說了什麼？"}, "answer": {"image": "assets/img/pic/pic-008.jpg", "text": "少林功夫棒"}, "note": "少林足球", "effect": "swap"},
  {"id": "pic-009", "type": "open", "level": 2, "domain": "影視動漫", "tags": ["#甄嬛傳", "#經典台詞"], "question": {"image": "assets/img/pic/pic-009q.jpg", "text": "她說了什麼？"}, "answer": {"image": "assets/img/pic/pic-009.jpg", "text": "臣妾要告發熹貴妃私通…"}, "note": "甄嬛傳", "effect": "swap"},
  {"id": "pic-010", "type": "open", "level": 2, "domain": "影視動漫", "tags": ["#甄嬛傳"], "question": {"image": "assets/img/pic/pic-010q.jpg", "text": "她是誰？"}, "answer": {"image": "assets/img/pic/pic-010.jpg", "text": "瓜爾佳氏"}, "note": "甄嬛傳", "effect": "swap"},
  {"id": "pic-011", "type": "open", "level": 2, "domain": "影視動漫", "tags": ["#還珠格格"], "question": {"image": "assets/img/pic/pic-011.jpg", "text": "她是誰？"}, "answer": "容嬤嬤", "note": "還珠格格", "effect": "mosaic"},
  {"id": "pic-012", "type": "open", "level": 2, "domain": "影視動漫", "tags": ["#名偵探柯南", "#日本", "#經典台詞"], "question": {"image": "assets/img/pic/pic-012.jpg", "text": "他想說什麼？"}, "answer": "真相永遠只有一個！", "note": "名偵探柯南（待確認）", "effect": "swap", "status": "off"},
  {"id": "pic-013", "type": "open", "level": 2, "domain": "影視動漫", "tags": ["#小魔女DoReMi", "#日本"], "question": {"image": "assets/img/pic/pic-013.jpg", "text": "開始念咒語吧"}, "answer": "霹靂卡霹靂拉拉 波波立那貝貝魯多", "note": "小魔女DoReMi（待確認）", "effect": "swap", "status": "off"},
  {"id": "pic-014", "type": "open", "level": 2, "domain": "影視動漫", "tags": ["#灌籃高手", "#日本", "#經典台詞"], "question": {"image": "assets/img/pic/pic-014.jpg", "text": "他想說什麼？"}, "answer": "教練，我想打籃球", "note": "灌籃高手（待確認）", "effect": "swap", "status": "off"},
  {"id": "pic-015", "type": "open", "level": 2, "domain": "影視動漫", "tags": ["#美少女戰士", "#日本", "#經典台詞"], "question": {"image": "assets/img/pic/pic-015.jpg", "text": "她想說什麼？"}, "answer": "我要代替月亮懲罰你", "note": "美少女戰士（待確認）", "effect": "swap", "status": "off"},
  {"id": "pic-016", "type": "open", "level": 2, "domain": "影視動漫", "tags": ["#經典台詞"], "question": {"image": "assets/img/pic/pic-016.jpg", "text": "他想說什麼？"}, "answer": "大哥哥？", "note": "出處待確認", "effect": "swap", "status": "off"}
]/*END*/);
