"""唯一原則（老大 2026-12-30，中二命題員轉）：同一題號只能在一關（rounds、freeRounds、示範關都算）、
同一關卡只能排進一個題組（示範關除外）→ 錯誤；同一素材編號只在一關 → 只提醒；記憶考驗不算。
做法：用假資料直接呼叫 check_unique，不動真題庫。用法：python3 -I tests/總監/測試_唯一原則檢查.py"""
import importlib.util, os
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
os.chdir(ROOT)
spec = importlib.util.spec_from_file_location('build', 'tools/build.py')
B = importlib.util.module_from_spec(spec); spec.loader.exec_module(B)
Q = {'a': {'mid': 'M-1'}, 'b': {'mid': 'M-1'}, 'c': {'mid': 'M-2'}, 'd': {}, 'g1': {'group': '哆啦A夢'}, 'g2': {'group': '哆啦A夢'},
     'm1': {'mid': 'M-9', 'play': '記憶考驗'}}
def run(data, songs=None):
    B.errors.clear(); B.warnings.clear(); B.check_unique(data, Q, {} if songs is None else songs)
    return list(B.errors), [w for w in B.warnings if '唯一原則' in w]
cases = []
e, w = run({'rounds': [{'key': 'r1', 'ids': ['a', 'c']}, {'key': 'r2', 'ids': ['d']}], 'groups': [{'key': 'g01', 'rounds': ['demo', 'r1']}, {'key': 'g02', 'rounds': ['demo', 'r2']}]})
cases.append(('沒有重複（示範關在每個題組都可以）→ 不擋不提醒', e == [] and w == []))
e, w = run({'rounds': [{'key': 'r1', 'ids': ['c']}], 'freeRounds': [{'key': 'f1', 'ids': ['c']}]})
cases.append(('同一題在一般關卡和獨立關卡 → 擋，寫出兩關', len(e) == 1 and 'c' in e[0] and 'r1' in e[0] and 'f1' in e[0]))
e, w = run({'rounds': [{'key': 'r1', 'ids': ['c']}], 'demo': {'key': 'demo', 'ids': ['c']}})
cases.append(('同一題在示範關和一般關卡 → 擋', len(e) == 1))
e, w = run({'rounds': [{'key': 'r1', 'ids': ['c', 'c']}]})
cases.append(('同一關內重複列兩次 → 不算跨關（不擋）', e == []))
e, w = run({'rounds': [{'key': 'r1', 'ids': ['d']}], 'groups': [{'key': 'g01', 'name': '一般', 'rounds': ['r1']}, {'key': 'g02', 'name': '中二', 'rounds': ['r1']}]})
cases.append(('同一關排進兩個題組 → 擋，寫出題組名', len(e) == 1 and '一般' in e[0] and '中二' in e[0]))
e, w = run({'rounds': [{'key': 'r1', 'ids': ['a']}, {'key': 'r2', 'ids': ['b']}]})
cases.append(('不同題、同一素材在兩關 → 只提醒不擋', e == [] and len(w) == 1 and 'M-1' in w[0]))
e, w = run({'rounds': [{'key': 'r1', 'ids': ['a', 'b']}]})
cases.append(('同一素材兩題在同一關 → 不提醒', w == []))
e, w = run({'rounds': [{'key': 'r1', 'ids': ['g1']}, {'key': 'r2', 'ids': ['g2']}]})
cases.append(('只有 group（作品名）相同 → 不算同一素材', w == []))
e, w = run({'rounds': [{'key': 'r1', 'ids': ['m1']}, {'key': 'r2', 'ids': ['m1']}]})
cases.append(('記憶考驗同一題、同一張圖在兩關 → 不擋不提醒', e == [] and w == []))
B.errors.clear(); B.warnings.clear(); B.check_unique({}, Q, {})
cases.append(('沒有關卡資料 → 不出錯', B.errors == []))
# 同一首歌、兩張素材卡（老大 2026-12-31「加（建議）」）
Q.update({'s1': {'mid': 'M-31'}, 's2': {'mid': 'M-32'}, 's3': {'mid': 'M-33'}})
SG = {'M-31': ('butterfly', '和田光司'), 'M-32': ('butterfly', '和田光司'), 'M-33': ('butterfly', '別人')}
song_w = lambda w: [x for x in w if '首歌有兩張' in x]
e, w = run({'rounds': [{'key': 'r1', 'ids': ['s1']}, {'key': 'r2', 'ids': ['s2']}]}, SG)
cases.append(('同歌名同歌手、編號不同、在兩關 → 只提醒不擋，寫出兩個編號與關卡', e == [] and len(song_w(w)) == 1 and all(t in song_w(w)[0] for t in ('M-31', 'M-32', 'r1', 'r2'))))
e, w = run({'rounds': [{'key': 'r1', 'ids': ['s1']}, {'key': 'r2', 'ids': ['s3']}]}, SG)
cases.append(('同歌名、歌手不同 → 不提醒', song_w(w) == []))
e, w = run({'rounds': [{'key': 'r1', 'ids': ['s1', 's2']}]}, SG)
cases.append(('同一首歌兩張素材卡在同一關 → 也提醒', len(song_w(w)) == 1))
e, w = run({'rounds': [{'key': 'r1', 'ids': ['s1']}, {'key': 'r2', 'ids': ['c']}]}, SG)
cases.append(('只用到其中一張 → 不提醒', song_w(w) == []))
import tempfile, json as J
with tempfile.TemporaryDirectory() as d:
    f = os.path.join(d, 'music.json')
    open(f, 'w', encoding='utf-8').write(J.dumps([{'mid': 'M-1', 'title': 'Butter-Fly', 'singer': '和田光司'}, {'mid': 'M-2', 'title': ' butter fly！', 'singer': '和田 光司'}, {'mid': 'M-3', 'title': ''}], ensure_ascii=False))
    k = B.song_keys(f)
    cases.append(('比對鍵忽略空白、標點、大小寫；沒有歌名的不列', k.get('M-1') == k.get('M-2') and 'M-3' not in k))
    cases.append(('素材卡檔案不存在 → 回空的', B.song_keys(os.path.join(d, '沒有.json')) == {}))
bad = 0
for n, ok in cases:
    bad += not ok; print('通過' if ok else '失敗', n)
print(f'共 {len(cases)} 項，失敗 {bad} 項')
raise SystemExit(1 if bad else 0)
