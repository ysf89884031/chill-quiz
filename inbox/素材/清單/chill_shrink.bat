@echo off
rem CHILL shrink tool: re-encode mp4 files over 95MB in inbox\(pending) to under 100MB. Needs ffmpeg.
rem Keep chill_shrink.ps1 in the same folder as this file.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0chill_shrink.ps1"
