// 冷知識 題庫
// 格式說明：docs/題庫格式.md
// 注意：/*BANK*/ 與 /*END*/ 之間必須是合法 JSON（雙引號、最後一筆後面不加逗號），tools/build.py 會讀取並檢查。
QUIZ.addQuestions("cold", /*BANK*/[
  {"id": "cold-001", "type": "choice", "level": 1, "domain": "生活", "play": "冷知識", "tags": ["#居家", "#用電安全"], "question": "3 Pin 插頭中，圓形（最粗）的端子是什麼？", "answer": "接地", "wrong": ["火線", "零線", "過載保護"]},
  {"id": "cold-002", "type": "choice", "level": 1, "domain": "生活", "play": "冷知識", "tags": ["#居家", "#家電"], "question": "冰箱門內側為何要加裝橡膠條？", "answer": "氣密隔熱防漏氣", "wrong": ["防止門板變形", "減少噪音", "美觀裝飾"]},
  {"id": "cold-003", "type": "choice", "level": 1, "domain": "科學自然", "play": "冷知識", "tags": ["#化學", "#生活科學"], "question": "感熱紙收據為什麼不能用螢光筆畫線？", "answer": "螢光筆溶劑使字跡褪色", "wrong": ["墨水太厚蓋住字", "感熱紙防水", "螢光顏料有毒"]},
  {"id": "cold-004", "type": "choice", "level": 1, "domain": "生活", "play": "冷知識", "tags": ["#無障礙"], "question": "電梯裡為什麼通常會有鏡子？", "answer": "輪椅使用者看後方出口", "wrong": ["方便乘客整理儀容", "增加視覺空間感", "減少監視器死角"]},
  {"id": "cold-005", "type": "choice", "level": 1, "domain": "社會財經", "play": "冷知識", "tags": ["#貨幣", "#防偽"], "question": "下列何者不是鈔票的防偽機制？", "answer": "特殊防腐處理", "wrong": ["凹版印刷", "變色油墨", "迎光透視浮水印"]},
  {"id": "cold-006", "type": "choice", "level": 1, "domain": "社會財經", "play": "冷知識", "tags": ["#行銷心理", "#便利商店"], "question": "超商商品陳列，熱門商品通常在哪個位置？", "answer": "中右層", "wrong": ["左下層", "最頂層", "任意擺放"]},
  {"id": "cold-007", "type": "choice", "level": 1, "domain": "科學自然", "play": "冷知識", "tags": ["#食物", "#化學"], "question": "洋芋片袋裡充滿的氣體是什麼？", "answer": "氮氣", "wrong": ["二氧化碳", "氧氣", "氦氣"]},
  {"id": "cold-008", "type": "choice", "level": 1, "domain": "生活", "play": "冷知識", "tags": ["#食物", "#超市"], "question": "超市蔬果區常噴水，主要目的是什麼？", "answer": "維持細胞膨壓保鮮外觀", "wrong": ["清洗農藥", "降溫延緩腐爛", "增加重量提高售價"]},
  {"id": "cold-009", "type": "choice", "level": 1, "domain": "社會財經", "play": "冷知識", "tags": ["#貨幣"], "question": "硬幣邊緣有鋸齒紋路，原因是什麼？", "answer": "防止刮邊牟利", "wrong": ["防滑方便拿取", "美觀裝飾", "機器分類辨識"]},
  {"id": "cold-010", "type": "choice", "level": 1, "domain": "科學自然", "play": "冷知識", "tags": ["#動物", "#貓"], "question": "貓咪舌頭的鉤狀倒刺，主要用途是什麼？", "answer": "梳毛刮肉", "wrong": ["感知溫度", "幫助飲水", "辨別氣味"]},
  {"id": "cold-011", "type": "choice", "level": 2, "domain": "科學自然", "play": "冷知識", "tags": ["#食物", "#化學"], "question": "切洋蔥會流眼淚，切大蒜卻不會，原因是什麼？", "answer": "洋蔥釋放含硫氣體", "wrong": ["大蒜細胞較硬", "洋蔥汁液含酸", "大蒜味道蓋過刺激物"]},
  {"id": "cold-012", "type": "choice", "level": 2, "domain": "科學自然", "play": "冷知識", "tags": ["#人體", "#食物"], "question": "飛機餐為什麼常常吃起來沒什麼味道？", "answer": "高空低壓低濕使味覺下降", "wrong": ["廚師技術差", "餐盒密封改變氣味", "引擎噪音影響感受"]},
  {"id": "cold-013", "type": "choice", "level": 2, "domain": "科學自然", "play": "冷知識", "tags": ["#物理", "#科學迷思"], "question": "馬桶沖水的螺旋方向，受什麼因素影響？", "answer": "由馬桶設計決定", "wrong": ["地球磁場影響水流", "南半球重力方向不同", "受出水壓力影響"]},
  {"id": "cold-014", "type": "choice", "level": 2, "domain": "生活", "play": "冷知識", "tags": ["#安全", "#廚房"], "question": "油鍋失火時，正確的處理方式是？", "answer": "蓋上鍋蓋隔絕氧氣", "wrong": ["立刻淋水", "用嘴吹熄", "搬到戶外等它燒完"]},
  {"id": "cold-015", "type": "choice", "level": 2, "domain": "科學自然", "play": "冷知識", "tags": ["#人體", "#化學"], "question": "喝完碳酸飲料打嗝，排出的主要是什麼氣體？", "answer": "二氧化碳", "wrong": ["氫氣", "氮氣", "甲烷"]},
  {"id": "cold-016", "type": "choice", "level": 2, "domain": "科學自然", "play": "冷知識", "tags": ["#物理", "#光學"], "question": "照鏡子左右相反、上下不相反，真正的原因是什麼？", "answer": "鏡子反轉前後", "wrong": ["鏡子材質折射方向", "眼睛水平排列造成", "光的偏振現象"]},
  {"id": "cold-017", "type": "choice", "level": 2, "domain": "科學自然", "play": "冷知識", "tags": ["#人體"], "question": "蚊子叮完後越抓越癢，原因是什麼？", "answer": "釋放更多組織胺", "wrong": ["蚊子毒素擴散", "皮膚角質層被破壞", "神經末梢記憶刺激"]},
  {"id": "cold-018", "type": "choice", "level": 2, "domain": "科學自然", "play": "冷知識", "tags": ["#物理", "#光學"], "question": "筷子插入水中，看起來為何像是彎折了？", "answer": "光線折射改變視角", "wrong": ["水有放大效果", "水的浮力推動筷子", "眼睛視差造成"]},
  {"id": "cold-019", "type": "choice", "level": 3, "domain": "科學自然", "play": "冷知識", "tags": ["#人體", "#骨骼"], "question": "人體的骨骼在幾歲左右停止生長並完全鈣化定型？", "answer": "25 歲", "wrong": ["18 歲", "30 歲", "35 歲"]},
  {"id": "cold-020", "type": "choice", "level": 3, "domain": "科學自然", "play": "冷知識", "tags": ["#物理", "#梁靜茹", "#華語流行"], "question": "梁靜茹〈慢冷〉唱「先炙熱的卻先變冷了」，物體放熱的快慢受何種性質影響？", "answer": "比熱", "wrong": ["重量", "密度", "濃度"]}
]/*END*/);
