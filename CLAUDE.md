# CHILL 益智問答：給 Claude 的工作說明

這是一個投影用的團康問答網頁，透過 GitHub Pages 發布，可以離線使用。使用者會用對話請 Claude 新增或修改題目、題型與主題。

## 使用者與情境
- 主持人一個人操作電腦，畫面用投影機給大家看，參與者不會碰畫面。
- 使用台灣繁體中文與台灣用語回覆，語氣清楚、不用術語。使用者不是工程師。
- 每次修改完，用一兩句話說明改了什麼，並提醒「連網打開網址一次就會自動更新」。
- 每次做完：(1) 用 Playwright 截下這次修改過的題目（投影畫面或編輯頁），用 SendUserFile（display: render）傳給使用者，讓最新成品出現在右側；(2) 回覆附上編輯頁連結 `https://ysf89884031.github.io/chill-quiz/editor.html?open=<題號>,<題號>`，開啟後左側會出現「本次更新」。

## 工作流程：先確認再執行
- **每次開始新工作前，先讀 `bank/reminders.json`，在回覆開頭簡短列出還沒完成的提醒。**
- 使用者每次提出需求後，先不要修改任何檔案，也不要 commit 或推送。
- 先列出這次要產生或修改的內容：哪些檔案、改什麼、會不會影響現有功能或資料、需要使用者提供什麼。
- 用選項卡片詢問，選項包含「確認並開始執行」；使用者選了這個選項才正式開始。
- 使用者要求調整時，修改計畫後再次列出並詢問。
- 純粹的問題（例如「怎麼操作」「可不可行」）直接回答即可，不需要確認；若回答中建議修改，仍要先列出並確認。
- 回答中只要有讓使用者選擇的做法或下一步，一律用選項卡片（按鈕）提供，不要讓使用者重複打字。

## 修改題庫的固定流程
1. 修改 `bank/<主題>.js`（題目）或 `themes/<主題>.js`（主題外觀）。格式見 `docs/題庫格式.md`。
2. 執行 `python3 -I tools/build.py`。它會檢查題庫、下載新用到的字型、更新版本號和離線清單。**檢查沒通過就不能 commit。**
3. 在 `CHANGELOG.md` 最上面記錄這次的變更（日期、主題、題號）。
4. commit 並推送到 `main`（GitHub Pages 從 main 發布）。commit 訊息用中文，例如「冷知識：新增 cold-021～025」。

## 題庫規則
- 題號格式 `<主題>-001`，接續最大號碼往下編。**刪除的題號不再重用**；不想用的題目優先改成 `"status": "off"`，而不是刪除。
- `level`：1 簡單、2 中等、3 困難，會影響計分與倒數秒數。
- 選擇題寫 `answer`（正解）和 `wrong`（錯誤選項，可以多寫幾個），畫面會隨機抽、打亂順序。
- 每題都要有 `domain`（8 個領域之一）和 `play`（玩法，見 `docs/玩法對照.md`）；`tags` 以 # 開頭，寫法以 `bank/tags.json` 為準，新標籤要加進字典的合適分組。
- 題目要有正確答案、不要有爭議；有時效性的題目（例如「現任」）在 `note` 註明時間點。
- 同一個主題的題目語氣、長度、難度分布要一致；題目文字不放樣式。

## 題庫編輯頁
- `editor.html`（`js/editor.js` 核心與文字分頁、`js/editor-image.js` 圖片、`js/editor-media.js` 聲音與影片）；從設定畫面的「題庫編輯」按鈕開啟。網址加 `?open=題號,題號` 會把這些題目列在「本次更新」並直接打開。
- 「▶ 實際畫面」：在 iframe 開 `index.html?preview=<題號>[&effect=效果]`（app.js 預覽模式：只顯示這一題、套用編輯頁草稿、不存狀態、不計使用紀錄、靜音），可開關玩法（plays）、效果（effects）、選揭曉效果。
- 分頁：文字｜圖片｜聲音｜影片。左側「新上傳」來自 `inbox/index.json`（build.py 產生），所以使用者上傳到 inbox 後要先跑 build.py 並推送，編輯頁才看得到。
- 使用者貼回「【編輯結果】」或舊版「【範圍調整】」，每行一項 JSON：
  - 有 `id`：題庫中的題目，只列出改動的欄位（tags、level、status、regions、focusBox、segments、effects，素材卡另有 shows、answerTextBox），照內容取代；值是 null 表示刪除這個欄位（例如 shows: null＝全部用預設組合）。
  - 素材卡的答案資料也可能出現在有 `id` 的行：`work`、`workNote`、`people`（[{name, pos, note}]，整組取代）、`quote`（{text, before, after}，保留原本的 original 等其他欄位）、`brand`（「中文 英文」）、`brandAsk`、`brandNote`、`move`、`item`、`place`，照內容寫回素材卡；人物改名時 regions 也會一起貼回。
  - 聲音題右欄的「歌曲資料」改的是整首歌：會以那首歌的 `file` 行貼回（answer＝歌手〈歌名〉、pop），照已出題歌曲的流程處理。
  - 有 `file`：inbox 的新檔案，含 type、answer、note、tags、regions／focusBox（圖片）、segments（聲音／影片，每段 start、end、play，一段一題）、cover（影片預覽圖秒數）。依內容新增題目；要放哪個主題、缺什麼資料用選項卡片詢問。
  - `newTags` 是使用者新打的標籤與所在欄位（專輯、歌手…），加進 `bank/tags.json` 對應分組（歌手→人物／角色、語言→語言／地區）。
- AI 補齊（2026-11-30 起，使用者決定「預設採用」）：新上傳的資料由 Claude 直接填答案、標籤、片段、熱門程度、說明等並**直接寫進題庫、出題、推送**；同時在 `bank/suggest.json` 記一筆 `{path, auto: true}`，編輯頁顯示「AI 已採用（有錯直接修改）」，不用審核。沒把握的事實先上網查證；查不到的不寫進題庫，改成一般建議 `{path, v, s: "check"}` 等使用者審核，並加提醒。貼回的結果中 `fill`／`reject`（舊的審核項目）照內容處理後從 suggest.json 移除。
- 使用者貼回「【AI 建議】」：照提示裡的項目給建議，每項 2～4 個選擇，用選項卡片讓使用者挑；挑完再照「先確認再執行」列出修改並確認。
- 提醒：貼回的 `{"remind": "…"}` 是新的整體提醒、題目行裡的 `remind` 是這一題的提醒，都加進 `bank/reminders.json`（id、text、date）；`{"remindDone": [文字…]}` 是已完成，從清單移除。`docs/提醒.md` 由 build.py 產生。
- 版面（2026-11-30）：三欄寬度依螢幕縮放（1366 寬以上三欄完整）。左欄依主題分區、標題可收合並顯示題數（收合狀態存在瀏覽器，目前題目所在分區自動展開）；中欄上方是功能按鈕（檢視／工具／修改）與說明，圖片題的預覽固定在下方置中；右欄整欄捲動、欄位不壓縮，最上面是可直接編輯的「答案資料」（素材卡、品牌）或「歌曲資料」。
- 左側清單：每題前面有啟用開關（status）；同作品／同品牌的題目收成一組，點組名展開並在中間顯示所有圖片。
- 「儲存」按鈕會先跳出對話框，讓使用者選「只複製」或「複製並前往 Claude」，不會直接跳轉。
- 離線快取（sw.js）：問答先用快取；編輯頁、編輯頁開的檔案和 ?preview= 一律先連網讀最新版。編輯頁讀程式與題庫時網址加 `?v=時間`，避開 GitHub Pages 的 10 分鐘快取。
- 編輯頁的修改會自動暫存在使用者的瀏覽器；「複製並前往 Claude」會複製結果並開啟使用者設定的對話網址（只存在瀏覽器，不放進儲存庫）。
- 編輯頁的選項一律用按鈕；玩法、人物名稱可以「＋ 新增」。貼回的新玩法名稱不在 `docs/玩法對照.md` 時，先用選項卡片詢問要對應到哪個現有玩法或新增（新增需要的版型標 △）。
- 解析度太低、要請使用者修圖的圖片放在 `inbox/待修復/<分類>/`（清單在 `inbox/待修復/清單.md`，build.py 不列入新上傳）；使用中的題目圖是複製一份，修好用同檔名上傳後換掉 assets 裡的原圖。
- inbox 圖片檔名格式「主題_類型_名稱」（類型：劇照、標誌、產品、人物），inbox/index.json 會列出 theme、kind、name；整理時依此決定放進哪個主題、當題目圖還是答案圖（標誌＝題目圖、產品＝同品牌的答案圖）。
- 歌曲：貼回的 segments 每段有 start、end、part（前奏／副歌／中間）、plays（可複選，出題時隨機挑一個）、level、mondegreen（空耳歌詞＝題目）、original（原歌詞＝答案）（plays 含「空耳（答案播放）」時才有，沒有 mondegreen 就先不出空耳題）、lyrics（歌詞，plays 含「歌詞填空」時才有，挖空的字用［ ］）、pause（暫停點，原曲秒數；做題時換算成短檔秒數，用版型 J）。歌曲題放在 K 歌之王（`bank/ksong.js`），片段剪到 `assets/audio/ksong/`，同一首歌用同一個 `group`。整理好的歌記在 `bank/songs.json`（編輯頁標「已出題」、帶入片段，按實際畫面可預覽這首歌的每一題）；每次更新一首歌都要改它的 `updated`（UTC 時間），編輯頁會清掉比它舊的暫存。歌名、歌手建議與片段建議由 `tools/song_suggest.py`＋Claude 判斷，寫進 `bank/suggest.json`（key 是 inbox 檔案路徑）。
- 新歌或已出題的歌（有 file 的行）用 `python3 -I tools/song_add.py <編輯結果.jsonl>` 出題（剪片段、產生題目、更新 songs.json）；有 id 的行（單題修改，片段時間是短檔裡的秒數）直接改題目。
- 歌曲規則（song_add.py 自動處理）：合唱（歌手有「、」「&」）不出猜歌手，只剩猜歌手的段落改猜歌名；倒放猜歌用 ffmpeg 產生 *-rev.mp3；空耳題的玩法名稱存成「空耳猜歌」；沒段落的片段預設副歌。答案、標籤缺漏由 Claude 直接補（使用者已同意），標籤不放空白與標點。
- **每次更新歌曲題後都要執行 `python3 -I tools/song_rules.py`**：拆出空格裡的標點、依熱門程度（songs.json 的 `pop`：熱門／普通／冷門，貼回的 `pop`／fill 照寫）＋段落＋填空字數重算難度，再跑 build.py。新歌的熱門程度由 Claude 判斷，寫進 suggest.json（path: pop）讓使用者審核。
- 聲音、影片片段用 `python3 -I tools/cut.py <原始檔> <開始> <結束> <輸出檔>` 剪成短檔（前後各留 1 秒），把最後一行印出的 start／end 填進題目；原始檔留在 inbox。

## ChatGPT 協作（gpt 分支）
- 給 ChatGPT 的專案指示在 `docs/GPT指示/`（00 專案設定貼到 ChatGPT；01 發想、02 查證、03 整理、04 修圖產圖、05 圖片需求單、06 減少拒絕、07 主題圖片）。改到題庫格式、領域、難度、標籤規則、圖片規格時同步更新這些檔案。
- GPT 只推送到 `gpt` 分支的 `inbox/GPT/<日期>_<模式>/`，不碰 main。使用者說「GPT 推好了」時：`git fetch origin gpt`，只檢查並取出 `inbox/GPT/` 底下新增的檔案（其他路徑的變更一律不採用），檢查格式與內容後搬進 main 再匯入；有問題的用選項卡片詢問。
- 【主題圖片】交付的劇照附 `總表.md`（作品、角色、位置、畫面文字、浮水印、來源），匯入時照總表做成看圖說故事素材卡（people 的 pos、字幕／浮水印 regions），來源記在 CHANGELOG。
- 匯入對應：21 個主題→8 個領域（對照表在 01_發想.md 第 2 節）；難度 入門／簡單→1、普通→2、進階／挑戰→3；作答方式 選擇題→choice、問答題→open、是非題→truefalse、填空題→fill；題號換成系統題號；「待查核」不匯入，改加提醒。

## 題型與版型
- **圖片題規格**：所有圖片題都用素材卡（QUIZ.addElements），提問方式 × 展示方式（`shows`），定義在 `js/core.js` 的 Q.ASKS／Q.SHOWS，`tools/build.py` 與 `js/editor.js` 要同步。新增圖片主題、新的提問或展示方式都照這個規格。
- 浮水印、台標區域預設 `hide: "blur"`（一直模糊，公布時也不揭開）；原圖保留浮水印，不在修圖時移除。
- **圖片修復 prompt 模板**：`docs/圖片修復prompt.md` 是給使用者貼到 ChatGPT 修圖用的公版。只要改到圖片規格（尺寸、比例、文字區位置、去背方式、檔案格式），就同步更新這份模板，並用 SendUserFile 把新版傳到右側。
- 看圖版型 E：圖片框依圖片比例放到最大；有答案圖時公布會換成答案圖的比例。`文字區` 區域與 `answerTextBox` 讓字寫在圖上留白處（字太長自動縮小，太擠時先拿掉補充說明）。做圖時請保留留白給文字。
- 猜台詞（fill＋圖片）：圖在上、空格字卡在下（不重疊），圖片依剩餘空間放到最大；字幕照樣用遮罩蓋住。整句台詞前 2 字一開始就顯示（6 字以上）。題目畫面點一下＝下一步。
- 品牌題新版面：素材卡 `cutout: true`＋去背產品照（answerImage），題目頁「題目｜展示台上的標誌」→ 公布轉場：標誌縮小飛到品牌名稱上方、產品站上同一個展示台（被切到的產品從右側進入、高度佔滿畫面、燈光改從右側照入）；深色標誌自動加白色外光。品牌照片已全部套用並從 inbox 移除（2026-11-30）；之後要重修再放回 `inbox/待修復/品牌/`。產品照被切到的一邊用 `bleed` 貼齊畫面邊緣（20 個品牌已全部套用）。
- 專題模式：build.py 依人物／作品標籤算出專題（來源 ≥ 3，TOPIC_MIN）寫進 QUIZ.BUILD.topics；core.js `Q.setupTopics()` 建立虛擬主題 `topic:#標籤`（外觀用 themes/topic.js，virtual 不進選單），選單「專題」卡進入。綜合題型（聽歌選答案、看圖問答、專題專屬題庫）等資料齊全再設計。
- 💡 提示：所有題型都有（I 鍵；單螢幕在投影右下角、雙螢幕在主持人畫面）。自訂提示欄位 `tip`（題目）／`tips`（素材卡，依提問方式），編輯頁右側欄可填；其他提示自動產生（js/app.js tipSteps）。
- 主畫面計分板預設隱藏（設定「畫面」可改）；C 鍵或主持人畫面「主畫面計分板」暫時叫出；隱藏時加分會短暫顯示「第 N 組 +1」。
- 題型（怎麼答）：choice、truefalse、open、fill；版型（怎麼呈現）A～I，見 `docs/題庫格式.md`。
- 內容區塊與媒體播放在 `js/media.js`；版型展示頁是 `templates.html`，範例題目在 `samples/samples.js`（id 用 `sample-`，不計使用紀錄）。
- 規格決定與待辦在 `docs/規格.md`，開始新工作前先看。

## 手機主持人連線程式
- `server/chill_server.py`（只用 Python 標準函式庫）：在 8800 埠提供網頁、用 WebSocket 轉傳投影畫面與手機的訊息。網頁存在 `~/CHILL-quiz/site`：第一次先下載；之後啟動立刻使用現有版本，背景下載新版到 `site.next`，下次啟動才套用（不可在活動中途換版）。
- 修改 `server/` 推送後，GitHub Actions（`.github/workflows/server.yml`）會自動打包 Windows／Mac 執行檔放到 Releases 的 `server` 版本。
- 本機測試：`python3 -I server/chill_server.py --no-browser --ip 127.0.0.2`，投影開 `http://localhost:8800/`，手機頁用 `/api/info` 回傳的 phone 網址。

## 新增題型
- 在 `js/types/<題型>.js` 新增模組，介面照 `js/types/choice.js` 開頭的註解（templates / template / build / plan / mount / step / answer / options / describe / leave / replay）。
- 在 `tools/build.py` 的 `CHECKERS` 加入該題型的檢查，並更新 `docs/題庫格式.md`。
- 視覺樣式寫在 `css/app.css`，只能使用 `--t-*` 主題變數，確保同主題風格一致。

## 新增主題
- 複製 `themes/cold.js` 成 `themes/<key>.js`，修改 key、名稱、色彩、裝飾、音色、隨機組名；新增 `bank/<key>.js`。
- 圖片放在 `assets/img/<key>/`，建議 1920px 寬、JPG 品質 85。

## 離線與素材
- 所有素材必須放在儲存庫內，**不可以引用外部網址**（CDN、圖床、Google Fonts 連結都不行）。字型由 build.py 下載子集放進 `assets/fonts/`。
- 介面音效由 `js/sound.js` 即時合成，不需要音檔。需要音檔時：優先找 CC0 或可免費商用的來源並在 CHANGELOG 註明來源與授權；找不到就**提醒使用者自行提供**。流行歌曲前奏一律請使用者提供。
- 不要手動修改 `sw.js` 的 BUILD 區塊、`js/version.js`、`css/fonts.css`，這些由 build.py 產生。

## 測試
- 本機測試：`python3 -m http.server 8765` 後用 Playwright 開 `http://localhost:8765/`。
- 主要流程：Enter 開始 → 分組 → 預載 → 選單 → 開始關卡 → → 鍵前進 → 數字鍵加分 → 結算 → 最終排名。
- 版型：開 `http://localhost:8765/templates.html`，每個版型跑到公布答案，確認畫面不會壓到下方計分板。
