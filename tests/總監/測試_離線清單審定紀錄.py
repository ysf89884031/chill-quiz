# 測試：離線清單（asset_list）有 bank/review.json；檔案不存在時不列（浮誇舞台師 2026-12-31 提）
# 用法：python3 -I tests/總監/測試_離線清單審定紀錄.py（在儲存庫根目錄跑；不改真題庫，只在暫存資料夾造檔）
import os, sys, tempfile
root = os.getcwd()
sys.path.insert(0, os.path.join(root, 'tools'))
import build
ok = 0; bad = 0
def check(name, cond):
    global ok, bad
    if cond: ok += 1; print('通過', name)
    else: bad += 1; print('失敗', name)

# 1. 真儲存庫：檔案存在就要列進清單
lst = build.asset_list()
check('真儲存庫有 bank/review.json 時列入清單', ('bank/review.json' in lst) == os.path.isfile('bank/review.json'))
check('清單沒有重複', len(lst) == len(set(lst)))
# 2. 暫存資料夾：沒有檔案不列、有檔案才列
with tempfile.TemporaryDirectory() as d:
    os.chdir(d); os.makedirs('bank')
    check('沒有 review.json 時不列', 'bank/review.json' not in build.asset_list())
    open('bank/review.json', 'w').write('{}')
    check('有 review.json 時列入', 'bank/review.json' in build.asset_list())
    check('不會把 bank 底下其他 json 也帶進來', {f for f in build.asset_list() if f.startswith('bank/') and f.endswith('.json')} <= {'bank/review.json', 'bank/tags.json', 'bank/rounds.json', build.MATERIALS_PATH})
    os.chdir(root)
print(f'合計 {ok + bad} 項，失敗 {bad} 項')
sys.exit(1 if bad else 0)
