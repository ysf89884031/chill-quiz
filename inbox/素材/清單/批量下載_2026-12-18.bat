@echo off
rem CHILL bulk download launcher (2026-12-18). ASCII only on purpose.
rem Needs chill_songs.ps1 in the same folder.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0chill_songs.ps1"
