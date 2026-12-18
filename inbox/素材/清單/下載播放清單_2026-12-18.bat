@echo off
chcp 65001 >nul
rem CHILL 下載播放清單 MP3（偏執素材控，2026-12-18）
rem 用法：按兩下執行，貼上 YouTube 播放清單網址後按 Enter。檔案存到 桌面\CHILL素材\播放清單\
set OUT=%USERPROFILE%\Desktop\CHILL素材\播放清單
set /p URL=請貼上播放清單網址後按 Enter：
yt-dlp -x --audio-format mp3 --audio-quality 0 --yes-playlist --ignore-errors --match-filter "duration < 900" --download-archive "%OUT%\已下載紀錄.txt" -P "%OUT%" -o "%%(playlist_index)03d_%%(title)s.%%(ext)s" "%URL%"
echo.
echo 跑完了。請檢查 %OUT% 裡的檔案，再上傳到 inbox/素材/待處理/。
pause
