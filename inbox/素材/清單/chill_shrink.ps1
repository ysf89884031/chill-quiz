# CHILL 影片壓縮工具（偏執素材控，2026-12-21）：把 inbox/素材/待處理/ 裡超過 95MB 的 mp4 壓到 90MB 左右，才能推上 GitHub（單檔上限 100MB）。
# 由 chill_shrink.bat 啟動；兩個檔放同一個資料夾。本檔要保持 UTF-8 BOM 編碼。需要 ffmpeg（含 ffprobe）。
# 做法：依影片長度算出位元率（目標 90MB），兩段式 H.264 重新編碼，高度最多 1080，聲音 AAC 128k；原檔改名加「_原檔」留著，壓好的檔用原本的名字。
$dir = Join-Path $env:USERPROFILE "Documents\GitHub\chill-quiz\inbox\素材\待處理"
$targetMB = 90
$files = Get-ChildItem -Path $dir -Filter *.mp4 -File | Where-Object { $_.Length -gt 95MB -and $_.BaseName -notlike "*_原檔" }
if ($files.Count -eq 0) { Write-Host "沒有超過 95MB 的 mp4。"; Read-Host "按 Enter 關閉"; exit }
foreach ($f in $files) {
  $sec = [double](& ffprobe -v error -show_entries format=duration -of csv=p=0 $f.FullName)
  $total = [math]::Floor($targetMB * 8192 / $sec)
  $vk = $total - 128
  Write-Host ("{0}：{1:N0} MB，長 {2:N0} 秒，影片位元率 {3} kbps" -f $f.Name, ($f.Length/1MB), $sec, $vk)
  if ($vk -lt 300) { Write-Host "  影片太長，壓到 90MB 畫質會太差，先跳過。請跟偏執素材控說要剪哪一段。"; continue }
  $src = Join-Path $dir ($f.BaseName + "_原檔.mp4")
  Rename-Item $f.FullName $src
  $tmp = Join-Path $env:TEMP "chill_shrink"
  & ffmpeg -y -hide_banner -loglevel error -i $src -c:v libx264 -preset medium -b:v ($vk.ToString() + "k") -vf "scale=-2:'min(1080,ih)'" -pass 1 -passlogfile $tmp -an -f mp4 NUL
  & ffmpeg -y -hide_banner -loglevel error -i $src -c:v libx264 -preset medium -b:v ($vk.ToString() + "k") -vf "scale=-2:'min(1080,ih)'" -pass 2 -passlogfile $tmp -c:a aac -b:a 128k -movflags +faststart $f.FullName
  $new = Get-Item $f.FullName
  Write-Host ("  壓好了：{0:N0} MB" -f ($new.Length/1MB))
}
Write-Host ""
Write-Host "全部結束。原檔改名成「…_原檔.mp4」留在同一個資料夾：提交時請不要勾原檔（超過 100MB 推不上去），確認新檔可以播後再刪原檔。"
Write-Host "提交新檔、Push 後，跟偏執素材控說「已上傳」。"
Read-Host "按 Enter 關閉"
