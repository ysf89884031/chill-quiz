"""bank/review.json 檢查：不存在、正確、各種錯誤各跑一次（跑完還原）。用法：python3 -I tests/總監/測試_review檢查.py"""
import json, os, subprocess, sys
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
P = 'bank/review.json'
import shutil
BAK = P + '.測試備份'
had = os.path.exists(P)
if had:
    shutil.move(P, BAK)
rd = json.load(open('bank/rounds.json', encoding='utf-8'))
rk = rd['rounds'][0]['key']; rid = rd['rounds'][0]['ids'][0] if isinstance(rd['rounds'][0]['ids'][0], str) else None
qid = rid or 'pic-004'
cases = [
 ('不存在', None, True),
 ('正確', {'approved': {qid: {}}, 'locked': {rk: {'ids': [qid]}}}, True),
 ('空物件', {}, True),
 ('多餘欄位 played', {'approved': {}, 'played': {}}, False),
 ('題號不存在', {'approved': {'zzz-999': {}}}, False),
 ('關卡不存在', {'approved': {qid: {}}, 'locked': {'no-such': {'ids': [qid]}}}, False),
 ('locked 的題沒確認', {'approved': {}, 'locked': {rk: {'ids': [qid]}}}, False),
 ('最外層是陣列', [], False),
 ('ids 裡是物件', {'approved': {}, 'locked': {rk: {'ids': [{}]}}}, False),
 ('ids 裡是陣列', {'approved': {}, 'locked': {rk: {'ids': [['x']]}}}, False),
 ('ids 裡是 null', {'approved': {}, 'locked': {rk: {'ids': [None]}}}, False),
 ('locked 的值是數字', {'approved': {}, 'locked': {rk: 1}}, False),
 ('approved 是陣列', {'approved': []}, False),
]
bad = 0
try:
    for name, data, ok in cases:
        if data is not None:
            json.dump(data, open(P, 'w', encoding='utf-8'))
        r = subprocess.run([sys.executable, '-I', 'tools/build.py', '--check'], capture_output=True, text=True)
        good = (r.returncode == 0) == ok
        bad += not good
        print(('通過 ' if good else '失敗 ') + name, '' if good else r.stdout[-300:])
        if os.path.exists(P): os.remove(P)
finally:
    if os.path.exists(P): os.remove(P)
    if had: shutil.move(BAK, P)
sys.exit(1 if bad else 0)
