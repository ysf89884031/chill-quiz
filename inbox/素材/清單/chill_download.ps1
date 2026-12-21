# CHILL 下載工具（偏執素材控，2026-12-21）：影片下載 mp4、音樂下載 mp3，都用最高品質（老大 12-21）。
# 由 chill_download.bat 啟動；兩個檔要放在同一個資料夾。本檔要保持 UTF-8 BOM 編碼。
# 需要電腦已安裝 yt-dlp 與 ffmpeg（跟 12-18 下載歌曲時一樣）。
$out = Join-Path $env:USERPROFILE "Documents\GitHub\chill-quiz\inbox\素材\待處理"  # 老大 12-21 指定：C:\Users\user\Documents\GitHub\chill-quiz\inbox\素材\待處理
New-Item -ItemType Directory -Force -Path $out | Out-Null
Write-Host "CHILL 下載工具：影片＝最高畫質 mp4，音樂＝最高音質 mp3"
Write-Host "檔案會存到：$out"
Write-Host ""
while ($true) {
  $mode = Read-Host "要下載什麼？ 1＝影片 mp4、2＝音樂 mp3、直接按 Enter＝結束"
  if ([string]::IsNullOrWhiteSpace($mode)) { break }
  if ($mode -ne "1" -and $mode -ne "2") { Write-Host "請輸入 1 或 2"; continue }
  $url = Read-Host "貼上網址（單支影片或整份播放清單都可以）"
  if ([string]::IsNullOrWhiteSpace($url)) { continue }
  $name = "%(playlist_index|)s%(playlist_index& |)s%(title)s.%(ext)s"
  if ($mode -eq "1") {
    & yt-dlp -f "bv*+ba/b" -S "res,fps,vcodec:h264,acodec:m4a" --merge-output-format mp4 --yes-playlist --windows-filenames -P $out -o $name $url
  } else {
    & yt-dlp -f "ba/b" -x --audio-format mp3 --audio-quality 0 --yes-playlist --windows-filenames -P $out -o $name $url
  }
  Write-Host ""
  Write-Host "這一筆下載完了。可以再貼下一個網址，或直接按 Enter 結束。"
  Write-Host ""
}
Write-Host "全部結束。檔案在：$out"
Write-Host "已經直接存在 chill-quiz 的 inbox/素材/待處理/，請用 GitHub Desktop 按 Commit、Push，再跟偏執素材控說「已上傳」。"
Read-Host "按 Enter 關閉"
