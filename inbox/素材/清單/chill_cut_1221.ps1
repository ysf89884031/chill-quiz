# CHILL 剪片段工具（偏執素材控，2026-12-21）：從周星馳 4 支大影片剪出老大指定的片段與截圖，小檔才推得上 GitHub。
# 由 chill_cut_1221.bat 啟動；兩個檔放同一個資料夾。本檔要保持 UTF-8 BOM 編碼。需要 ffmpeg。
# 片段前後各多留 1 秒（素材控剪輯規則）；老大給的開始、暫停、結束秒數記在素材卡，之後由素材控換算。
$dir = Join-Path $env:USERPROFILE "Documents\GitHub\chill-quiz\inbox\素材\待處理"
function Find-Video($pattern) {
  $f = Get-ChildItem -Path $dir -Filter *.mp4 -File | Where-Object { $_.Name -like $pattern } | Select-Object -First 1
  if (-not $f) { Write-Host "找不到影片：$pattern" }
  return $f
}
function Cut($pattern, $from, $to, $out) {
  $f = Find-Video $pattern; if (-not $f) { return }
  $dst = Join-Path $dir $out
  if (Test-Path $dst) { Write-Host "已經有了，跳過：$out"; return }
  Write-Host "剪片段：$out（$from～$to 秒）"
  & ffmpeg -hide_banner -loglevel error -ss $from -to $to -i $f.FullName -c:v libx264 -preset medium -crf 18 -vf "scale=-2:'min(1080,ih)'" -c:a aac -b:a 192k -movflags +faststart $dst
}
function Shot($pattern, $at, $out) {
  $f = Find-Video $pattern; if (-not $f) { return }
  $dst = Join-Path $dir $out
  if (Test-Path $dst) { Write-Host "已經有了，跳過：$out"; return }
  Write-Host "截圖：$out（$at 秒）"
  & ffmpeg -hide_banner -loglevel error -ss $at -i $f.FullName -frames:v 1 -q:v 2 $dst
}
# 六 台詞篇：片段1 2:52 開始、3:00 暫停、3:05 結束〈我是說在座的各位都是垃圾〉
Cut "*台*篇*" 171 186 "周星馳_台詞篇_片段1_在座的各位都是垃圾.mp4"
# 搞笑片段（一）：片段1 1:07 開始、1:28 暫停、1:32 結束〈像這種要求我這輩子沒見過〉；截圖 2:47、3:55（倚天屠龍記、金瓶梅）
Cut "*片段（一）*" 66 93 "周星馳_搞笑一_片段1_像這種要求我這輩子沒見過.mp4"
Shot "*片段（一）*" 167 "周星馳_搞笑一_截圖_2分47秒.jpg"
Shot "*片段（一）*" 235 "周星馳_搞笑一_截圖_3分55秒.jpg"
# 搞笑片段（二）：片段1 14:29 開始、14:36 暫停、14:51 結束〈得罪了方丈，還想走？沒那麼容易！〉
Cut "*片段（二）*" 868 892 "周星馳_搞笑二_片段1_得罪了方丈.mp4"
# 唐伯虎點秋香：9527：片段1 0:14 開始、0:20 結束
Cut "*9527*" 13 21 "唐伯虎點秋香_9527_片段1.mp4"
Write-Host ""
Write-Host "全部結束。新檔都在 inbox/素材/待處理/，名稱開頭是「周星馳_」「唐伯虎點秋香_」。"
Write-Host "提交時只勾這 6 個新檔，4 支大影片不要勾（超過 100MB 推不上去），Push 後跟偏執素材控說「已上傳」。"
Read-Host "按 Enter 關閉"
