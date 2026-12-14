"""review.json 的 materials 欄位與 locked 認素材核准。用法：python3 -I tests/總監/測試_review素材核准檢查.py（會暫時換掉 bank/review.json，跑完還原）"""
import json, os, shutil, subprocess, sys
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
P = 'bank/review.json'
BAK = P + '.測試備份'
had = os.path.exists(P)
if had:
    shutil.copy(P, BAK)
rd = json.load(open('bank/rounds.json', encoding='utf-8'))
rk = next(r['key'] for r in rd['rounds'] if any(i.startswith('brand-002-') for i in r['ids']))
q = 'brand-002-brand'      # brand-002 的 mid 是 M-0065（以下用實際讀到的）
import re
src = open('bank/brand.js', encoding='utf-8').read()
mid = re.search(r'"id":\s*"brand-002".*?"mid":\s*"(M-\d+)"', src, re.S).group(1)
cases = [
 ('沒有 materials', {'approved': {}}, True),
 ('materials 正確', {'materials': {mid: {'date': '2026-12-14', 'multi': True}}}, True),
 ('只有 multi', {'materials': {mid: {'multi': True}}}, True),
 ('mid 不存在', {'materials': {'M-9999': {'date': 'x'}}}, False),
 ('多餘欄位', {'materials': {mid: {'date': 'x', 'foo': 1}}}, False),
 ('date 空白', {'materials': {mid: {'date': ' '}}}, False),
 ('multi 不是布林', {'materials': {mid: {'multi': 'yes'}}}, False),
 ('materials 是陣列', {'materials': []}, False),
 ('值是數字', {'materials': {mid: 1}}, False),
 ('locked 題靠素材核准通過', {'materials': {mid: {'date': 'x'}}, 'locked': {rk: {'ids': [q]}}}, True),
 ('locked 題素材沒 date 退回', {'materials': {mid: {'multi': True}}, 'locked': {rk: {'ids': [q]}}}, False),
 ('locked 題都沒核准退回', {'locked': {rk: {'ids': [q]}}}, False),
 ('locked 題號打錯但素材已核准要退回', {'materials': {mid: {'date': 'x'}}, 'locked': {rk: {'ids': ['brand-002-typo']}}}, False),
 ('locked 題號後綴空白要退回', {'materials': {mid: {'date': 'x'}}, 'locked': {rk: {'ids': ['brand-002-']}}}, False),
 ('locked 題靠 approved 仍通過', {'approved': {q: {}}, 'locked': {rk: {'ids': [q]}}}, True),
]
bad = 0
try:
    for name, data, ok in cases:
        json.dump(data, open(P, 'w', encoding='utf-8'))
        r = subprocess.run([sys.executable, '-I', 'tools/build.py', '--check'], capture_output=True, text=True)
        good = (r.returncode == 0) == ok
        bad += not good
        print(('通過 ' if good else '失敗 ') + name, '' if good else r.stdout[-300:])
finally:
    if had:
        shutil.move(BAK, P)
    elif os.path.exists(P):
        os.remove(P)
sys.exit(1 if bad else 0)
