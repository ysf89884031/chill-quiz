"""build.py 的 check_order（排順序題型，浮誇舞台師 12-26 提需求）。直接呼叫函式，不動題庫。
用法：python3 -I tests/總監/測試_排順序檢查.py"""
import importlib.util, os, sys
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
spec = importlib.util.spec_from_file_location('build', 'tools/build.py')
B = importlib.util.module_from_spec(spec); spec.loader.exec_module(B)
OK = {'question': '這四部動畫，依開播先後排出順序', 'order': ['原子小金剛', '機動戰士鋼彈', '七龍珠', '鬼滅之刃']}
def v(**kw):
    q = dict(OK); q.update(kw)
    return {k: x for k, x in q.items() if x is not None}
cases = [
 ('正確：最少欄位', v(), False),
 ('正確：含 orderLabel、hint', v(orderLabel=['1963', '1979', '1986', '2019'], hint='最早的先按'), False),
 ('正確：question 是 {text}', v(question={'text': '依開播先後排'}), False),
 ('order 只有 3 個', v(order=['a', 'b', 'c']), True),
 ('order 5 個', v(order=['a', 'b', 'c', 'd', 'e']), True),
 ('order 有空白', v(order=['a', ' ', 'c', 'd']), True),
 ('order 重複', v(order=['a', 'b', 'a', 'd']), True),
 ('order 不是清單', v(order='abcd'), True),
 ('沒有 order', v(order=None), True),
 ('orderLabel 3 個', v(orderLabel=['1', '2', '3']), True),
 ('orderLabel 有數字', v(orderLabel=[1, 2, 3, 4]), True),
 ('hint 不是文字', v(hint=['x']), True),
 ('多寫 answer', v(answer='七龍珠'), True),
 ('多寫 wrong', v(wrong=['x']), True),
 ('題目放圖片', v(question={'image': 'a.jpg', 'text': '排'}), True),
 ('題目放素材卡', v(question={'mid': 'M-0001', 'text': '排'}), True),
 ('題目空白', v(question=' '), True),
 ('題目 {text} 空白', v(question={'text': ''}), True),
]
bad = 0
for name, q, expect in cases:
    B.errors.clear()
    B.check_order('測試', q)
    good = bool(B.errors) == expect
    bad += not good
    print(('通過 ' if good else '失敗 ') + name, '' if good else B.errors)
# 設定檢查
for name, cond in [('CHECKERS 有 order', B.CHECKERS.get('order') is B.check_order),
                   ('排順序可用版型 A', B.TEMPLATES.get('order') == 'A'),
                   ('選擇關卡可放排順序題', 'order' in B.ROUND_TYPES['choice']),
                   ('追分關可用排順序題', 'order' in B.CHASE_TYPES)]:
    bad += not cond
    print(('通過 ' if cond else '失敗 ') + name)
print(f'共 {len(cases) + 4} 項，失敗 {bad} 項')
sys.exit(1 if bad else 0)
