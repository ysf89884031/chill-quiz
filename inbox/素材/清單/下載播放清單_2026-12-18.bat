@echo off
setlocal EnableDelayedExpansion
rem CHILL playlist to MP3 (2026-12-18). ASCII only on purpose.
set "OUT=%USERPROFILE%\Desktop\CHILL\playlist"
echo.
echo Paste the YouTube / YouTube Music playlist URL (right click to paste), then press Enter:
set /p "URL=URL> "
yt-dlp -x --audio-format mp3 --audio-quality 0 --yes-playlist --ignore-errors --match-filter "duration < 900" --download-archive "%OUT%\archive.txt" -P "%OUT%" -o "%%(playlist_index)03d_%%(title)s.%%(ext)s" "!URL!"
echo.
echo Done. Files are in: %OUT%
echo Upload the mp3 files to the CHILL inbox folder on GitHub.
pause
