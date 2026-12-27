"""音樂素材卡加專輯與發行時間 6 欄（老大 2026-12-27，偏執素材控提欄位）：album、albumType、release、tieIn、tieInNote、src，都可省略。
做法：暫時改 bank/music.json 第 1 筆，直接跑 load_music，只看該筆的訊息，跑完還原。
用法：python3 -I tests/總監/測試_音樂專輯欄位.py"""
import importlib.util, json, os, shutil, sys
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
os.chdir(ROOT)
spec = importlib.util.spec_from_file_location('build', 'tools/build.py')
B = importlib.util.module_from_spec(spec); spec.loader.exec_module(B)
P = 'bank/music.json'; BAK = P + '.測試備份'
src = open(P, encoding='utf-8').read()
base = json.loads(src)
mid = base[0]['mid']
def run(extra):
    d = json.loads(src)
    d[0].update(extra)
    open(P, 'w', encoding='utf-8').write(json.dumps(d, ensure_ascii=False, indent=1))
    B.errors.clear(); B.warnings.clear(); B.SEEN_MID.clear()
    B.load_music()
    return [x for x in B.errors if f'{P} {mid}' in x]
ok_all = {'album': '范特西', 'albumType': '專輯', 'release': '2001-09-14', 'tieIn': '', 'tieInNote': '',
          'src': ['https://example.com/a', 'https://example.com/b']}
cases = [('不寫新欄位 → 通過', {}, False),
         ('6 欄都正確 → 通過', ok_all, False),
         ('release 只寫年 → 通過', {'release': '2001'}, False),
         ('release 年月 → 通過', {'release': '2001-09'}, False),
         ('release 查無資料 → 通過', {'release': '查無資料'}, False),
         ('tieIn 有日期 → 通過', {'tieIn': '2004-10-04', 'tieInNote': '動畫首播'}, False),
         ('albumType 原聲帶 → 通過', {'albumType': '原聲帶'}, False),
         ('albumType 亂寫 → 擋', {'albumType': '合輯'}, True),
         ('release 斜線格式 → 擋', {'release': '2001/09/14'}, True),
         ('release 月份 13 → 擋', {'release': '2001-13'}, True),
         ('release 數字 → 擋', {'release': 2001}, True),
         ('tieIn 亂寫 → 擋', {'tieIn': '去年'}, True),
         ('album 數字 → 擋', {'album': 1}, True),
         ('src 是字串 → 擋', {'src': 'https://example.com'}, True),
         ('src 有空白項 → 擋', {'src': ['https://example.com', ' ']}, True),
         ('拼錯欄位 albumtype → 擋', {'albumtype': '專輯'}, True)]
bad = 0
shutil.copy(P, BAK)
try:
    for name, extra, ee in cases:
        e = run(extra)
        ok = bool(e) == ee
        bad += not ok
        print('通過' if ok else '失敗', name, e if not ok or ee else '')
finally:
    shutil.move(BAK, P)
print(f'共 {len(cases)} 項，失敗 {bad} 項')
sys.exit(1 if bad else 0)
