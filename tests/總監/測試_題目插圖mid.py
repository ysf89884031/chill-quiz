"""question.imageMid（題目插圖來自哪張素材卡，過渡寫法）。暫改 bank/anime.js 的 anime-309，跑完還原。用法：python3 -I tests/總監/測試_題目插圖mid.py"""
import os, shutil, subprocess, sys
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
P = 'bank/anime.js'; BAK = P + '.測試備份'
orig_q = '"question": {"image": "assets/img/series/NA-07_madara_chest.jpg", "text"'
src = open(P, encoding='utf-8').read()
assert src.count(orig_q) == 1, '找不到 anime-309 的 question，測試需更新'
cases = [
 ('正確 M-0088', '"question": {"image": "assets/img/series/NA-07_madara_chest.jpg", "imageMid": "M-0088", "text"', True),
 ('mid 不存在', '"question": {"image": "assets/img/series/NA-07_madara_chest.jpg", "imageMid": "M-9999", "text"', False),
 ('格式錯（全形數字）', '"question": {"image": "assets/img/series/NA-07_madara_chest.jpg", "imageMid": "M-００８８", "text"', False),
 ('不是文字', '"question": {"image": "assets/img/series/NA-07_madara_chest.jpg", "imageMid": 88, "text"', False),
 ('沒有 image', '"question": {"imageMid": "M-0088", "text"', False),
]
bad = 0
shutil.copy(P, BAK)
try:
    for name, rep, ok in cases:
        open(P, 'w', encoding='utf-8').write(src.replace(orig_q, rep))
        r = subprocess.run([sys.executable, '-I', 'tools/build.py', '--check'], capture_output=True, text=True)
        good = (r.returncode == 0) == ok
        bad += not good
        print(('通過 ' if good else '失敗 ') + name, '' if good else r.stdout[-300:])
    # answer 區塊不認 imageMid
    open(P, 'w', encoding='utf-8').write(src.replace('"answer": "移植了柱間的細胞"', '"answer": {"text": "移植了柱間的細胞", "imageMid": "M-0088"}'))
    r = subprocess.run([sys.executable, '-I', 'tools/build.py', '--check'], capture_output=True, text=True)
    good = r.returncode != 0; bad += not good
    print(('通過 ' if good else '失敗 ') + 'answer 放 imageMid 要退回')
finally:
    shutil.move(BAK, P)
sys.exit(1 if bad else 0)
