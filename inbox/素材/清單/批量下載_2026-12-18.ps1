# CHILL 批量下載 MP3（偏執素材控，2026-12-18）。由 chill_songs.bat 啟動（下載到電腦時檔名要叫 chill_songs.ps1），不要直接改編碼（要 UTF-8 BOM）。
$out = Join-Path $env:USERPROFILE "Desktop\CHILL\songs"
New-Item -ItemType Directory -Force -Path $out | Out-Null
$list = @(
  @('B-01_還是會', '韋禮安 還是會 official'),
  @('B-02_花香', '許紹洋 花香 薰衣草 主題曲'),
  @('B-03_沒有如果', '梁靜茹 沒有如果 official'),
  @('B-04_哆啦A夢之歌', '哆啦A夢之歌 中文版 主題曲'),
  @('B-05_紅蓮華', 'LiSA 紅蓮華 official'),
  @('B-06_Beauty_and_the_Beast', 'Beauty and the Beast Disney official'),
  @('B-07_Moonlight伝説', '美少女戰士 Moonlight 伝説 主題曲'),
  @('B-08_Youve_Got_a_Friend_in_Me', 'Randy Newman You''ve Got a Friend in Me official'),
  @('B-09_Circle_of_Life', 'The Lion King Circle of Life official'),
  @('B-10_小幸運', '田馥甄 小幸運 official'),
  @('B-14_Under_the_Sea', 'The Little Mermaid Under the Sea official'),
  @('B-15_龍貓', 'となりのトトロ 主題歌 井上あずみ'),
  @('C-01_吻別', '張學友 吻別 official'),
  @('C-02_朋友', '周華健 朋友 official'),
  @('C-03_聽海', '張惠妹 聽海 official'),
  @('C-04_心太軟', '任賢齊 心太軟 official'),
  @('C-05_忘情水', '劉德華 忘情水 official'),
  @('C-06_愛如潮水', '張信哲 愛如潮水 official'),
  @('C-07_一場遊戲一場夢', '王傑 一場遊戲一場夢'),
  @('C-08_大約在冬季', '齊秦 大約在冬季'),
  @('C-09_愛拚才會贏', '葉啟田 愛拚才會贏'),
  @('C-10_小情歌', '蘇打綠 小情歌 official'),
  @('C-11_曖昧', '楊丞琳 曖昧 official'),
  @('C-12_王妃', '蕭敬騰 王妃 official'),
  @('C-13_泡沫', '鄧紫棋 泡沫 official'),
  @('C-14_給我一個理由忘記', 'A-Lin 給我一個理由忘記 official'),
  @('C-15_I_Want_It_That_Way', 'Backstreet Boys I Want It That Way official'),
  @('C-16_I_Gotta_Feeling', 'Black Eyed Peas I Gotta Feeling official'),
  @('C-17_Happy', 'Pharrell Williams Happy official'),
  @('C-18_Dynamite', 'BTS Dynamite official'),
  @('C-19_Flowers', 'Miley Cyrus Flowers official'),
  @('C-20_死了都要愛', '信樂團 死了都要愛 official'),
  @('C-21_愛人錯過', '告五人 愛人錯過 official'),
  @('C-22_突然好想你', '五月天 突然好想你 official'),
  @('C-23_倔強', '五月天 倔強 official'),
  @('C-24_遇見', '孫燕姿 遇見 official'),
  @('C-25_勇氣', '梁靜茹 勇氣 official'),
  @('D-04_One_day', 'The ROOTLESS One day ONE PIECE'),
  @('D-06_遙か彼方', 'ASIAN KUNG-FU GENERATION 遥か彼方 NARUTO'),
  @('D-08_Sign', 'FLOW Sign NARUTO'),
  @('D-12_D-tecnoLife', 'UVERworld D-tecnoLife BLEACH'),
  @('D-13_ALONES', 'Aqua Timez ALONES BLEACH'),
  @('D-15_ゴールデンタイムラバー', 'スキマスイッチ ゴールデンタイムラバー'),
  @('D-16_レイン', 'シド レイン 鋼の錬金術師'),
  @('D-17_Hedwigs_Theme', 'John Williams Hedwig''s Theme'),
  @('D-19_Double_Trouble', 'John Williams Double Trouble Harry Potter'),
  @('D-20_Harry_in_Winter', 'Patrick Doyle Harry in Winter'),
  @('D-21_Lilys_Theme', 'Alexandre Desplat Lily''s Theme'),
  @('D-22_青のすみか', 'キタニタツヤ 青のすみか'),
  @('D-23_SPECIALZ', 'King Gnu SPECIALZ'),
  @('D-25_炎', 'LiSA 炎 homura'),
  @('D-27_Fatal', 'GEMN Fatal'),
  @('D-28_讓子彈飛配樂', '讓子彈飛 配樂 久石讓')
)
$i = 0
foreach ($s in $list) {
  $i++
  Write-Host ("[{0}/{1}] {2}" -f $i, $list.Count, $s[0])
  if (Test-Path (Join-Path $out ($s[0] + ".mp3"))) { Write-Host "  已經有了，跳過"; continue }
  & yt-dlp -x --audio-format mp3 --audio-quality 0 --no-playlist --match-filter "duration < 600" -P $out -o ($s[0] + ".%(ext)s") ("ytsearch1:" + $s[1])
}
Write-Host ""
Write-Host "全部跑完了。檔案在：$out"
Write-Host "請檢查後上傳到 GitHub 的 inbox/素材/待處理/。"
Read-Host "按 Enter 關閉"
