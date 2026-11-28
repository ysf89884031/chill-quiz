// 冷知識 題庫
// 格式說明：docs/題庫格式.md
// 注意：/*BANK*/ 與 /*END*/ 之間必須是合法 JSON（雙引號、最後一筆後面不加逗號），tools/build.py 會讀取並檢查。
QUIZ.addQuestions("cold", /*BANK*/[
  {"id": "cold-001", "type": "mcq", "level": 1, "category": "生活常識", "question": "3 Pin 插頭中，圓形（最粗）的端子是什麼？", "options": ["火線", "零線", "過載保護", "接地"], "answer": 3},
  {"id": "cold-002", "type": "mcq", "level": 1, "category": "生活常識", "question": "冰箱門內側為何要加裝橡膠條？", "options": ["防止門板變形", "減少噪音", "氣密隔熱防漏氣", "美觀裝飾"], "answer": 2},
  {"id": "cold-003", "type": "mcq", "level": 1, "category": "生活常識", "question": "感熱紙收據為什麼不能用螢光筆畫線？", "options": ["墨水太厚蓋住字", "螢光筆溶劑使字跡褪色", "感熱紙防水", "螢光顏料有毒"], "answer": 1},
  {"id": "cold-004", "type": "mcq", "level": 1, "category": "無障礙設計", "question": "電梯裡為什麼通常會有鏡子？", "options": ["方便乘客整理儀容", "輪椅使用者看後方出口", "增加視覺空間感", "減少監視器死角"], "answer": 1},
  {"id": "cold-005", "type": "mcq", "level": 1, "category": "材料科學", "question": "下列何者不是鈔票的防偽機制？", "options": ["凹版印刷", "變色油墨", "迎光透視浮水印", "特殊防腐處理"], "answer": 3},
  {"id": "cold-006", "type": "mcq", "level": 1, "category": "行銷心理", "question": "超商商品陳列，熱門商品通常在哪個位置？", "options": ["中右層", "左下層", "最頂層", "任意擺放"], "answer": 0},
  {"id": "cold-007", "type": "mcq", "level": 1, "category": "食品科學", "question": "洋芋片袋裡充滿的氣體是什麼？", "options": ["氮氣", "二氧化碳", "氧氣", "氦氣"], "answer": 0},
  {"id": "cold-008", "type": "mcq", "level": 1, "category": "食品知識", "question": "超市蔬果區常噴水，主要目的是什麼？", "options": ["維持細胞膨壓保鮮外觀", "清洗農藥", "降溫延緩腐爛", "增加重量提高售價"], "answer": 0},
  {"id": "cold-009", "type": "mcq", "level": 1, "category": "生活常識", "question": "硬幣邊緣有鋸齒紋路，原因是什麼？", "options": ["防滑方便拿取", "防止刮邊牟利", "美觀裝飾", "機器分類辨識"], "answer": 1},
  {"id": "cold-010", "type": "mcq", "level": 1, "category": "動物冷知識", "question": "貓咪舌頭的鉤狀倒刺，主要用途是什麼？", "options": ["梳毛刮肉", "感知溫度", "幫助飲水", "辨別氣味"], "answer": 0},
  {"id": "cold-011", "type": "mcq", "level": 2, "category": "食品科學", "question": "切洋蔥會流眼淚，切大蒜卻不會，原因是什麼？", "options": ["大蒜細胞較硬", "洋蔥汁液含酸", "洋蔥釋放含硫氣體", "大蒜味道蓋過刺激物"], "answer": 2},
  {"id": "cold-012", "type": "mcq", "level": 2, "category": "生理科學", "question": "飛機餐為什麼常常吃起來沒什麼味道？", "options": ["廚師技術差", "高空低壓低濕使味覺下降", "餐盒密封改變氣味", "引擎噪音影響感受"], "answer": 1},
  {"id": "cold-013", "type": "mcq", "level": 2, "category": "科學迷思", "question": "馬桶沖水的螺旋方向，受什麼因素影響？", "options": ["地球磁場影響水流", "南半球重力方向不同", "由馬桶設計決定", "受出水壓力影響"], "answer": 2},
  {"id": "cold-014", "type": "mcq", "level": 2, "category": "安全常識", "question": "油鍋失火時，正確的處理方式是？", "options": ["立刻淋水", "蓋上鍋蓋隔絕氧氣", "用嘴吹熄", "搬到戶外等它燒完"], "answer": 1},
  {"id": "cold-015", "type": "mcq", "level": 2, "category": "生理常識", "question": "喝完碳酸飲料打嗝，排出的主要是什麼氣體？", "options": ["氫氣", "氮氣", "甲烷", "二氧化碳"], "answer": 3},
  {"id": "cold-016", "type": "mcq", "level": 2, "category": "物理視覺", "question": "照鏡子左右相反、上下不相反，真正的原因是什麼？", "options": ["鏡子材質折射方向", "眼睛水平排列造成", "鏡子反轉前後", "光的偏振現象"], "answer": 2},
  {"id": "cold-017", "type": "mcq", "level": 2, "category": "生理常識", "question": "蚊子叮完後越抓越癢，原因是什麼？", "options": ["蚊子毒素擴散", "釋放更多組織胺", "皮膚角質層被破壞", "神經末梢記憶刺激"], "answer": 1},
  {"id": "cold-018", "type": "mcq", "level": 2, "category": "物理視覺", "question": "筷子插入水中，看起來為何像是彎折了？", "options": ["水有放大效果", "光線折射改變視角", "水的浮力推動筷子", "眼睛視差造成"], "answer": 1},
  {"id": "cold-019", "type": "mcq", "level": 3, "category": "生物冷知識", "question": "人體的骨骼在幾歲左右停止生長並完全鈣化定型？", "options": ["18 歲", "25 歲", "30 歲", "35 歲"], "answer": 1},
  {"id": "cold-020", "type": "mcq", "level": 3, "category": "物理", "question": "梁靜茹〈慢冷〉唱「先炙熱的卻先變冷了」，物體放熱的快慢受何種性質影響？", "options": ["重量", "比熱", "密度", "濃度"], "answer": 1}
]/*END*/);
