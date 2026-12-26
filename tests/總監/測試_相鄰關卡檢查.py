"""bank/rounds.json 題組「相鄰兩關主題／作答方式相同」提醒。
2026-12-26 中二命題員提出：兩關都是混合作答（type mixed）時不比作答方式，只比主題。
做法：暫時在 rounds.json 加兩個測試關卡，放在第 1 個題組的正式第 3、4 關（清單第 4、5 個），直接跑 check_rounds，
只看提到這兩個測試關卡的提醒（真題庫其他關卡的提醒不影響判定），跑完還原。
用法：python3 -I tests/總監/測試_相鄰關卡檢查.py"""
import importlib.util, json, os, shutil
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
os.chdir(ROOT)
spec = importlib.util.spec_from_file_location('build', 'tools/build.py')
B = importlib.util.module_from_spec(spec); spec.loader.exec_module(B)
P = 'bank/rounds.json'; BAK = P + '.測試備份'
src = open(P, encoding='utf-8').read()
themes, banks = B.load_all()
allq = [q for v in banks.values() for q in v]
CH = [q['id'] for q in allq if q.get('type') == 'choice']
assert len(CH) >= 20, '題庫選擇題不夠，無法測試'
A, Bk = '測試相鄰甲', '測試相鄰乙'

def run(ta, tb, topa, topb):
    d = json.loads(src)
    g = d['groups'][0]
    for key, t, top, ids in ((A, ta, topa, CH[:10]), (Bk, tb, topb, CH[10:20])):
        r = {'key': key, 'name': key, 'type': t, 'ids': ids}
        if top: r['topic'] = top
        d['rounds'].append(r)
    g['rounds'][3], g['rounds'][4] = A, Bk
    open(P, 'w', encoding='utf-8').write(json.dumps(d, ensure_ascii=False, indent=1))
    B.errors.clear(); B.warnings.clear()
    B.check_rounds(banks)
    return [w for w in B.warnings if f'相鄰的 {A}、{Bk}' in w]

cases = [
 ('兩關 mixed、主題不同 → 不提醒', ('mixed', 'mixed', '冷知識', '學校知識'), None),
 ('兩關 mixed、沒寫主題 → 不提醒', ('mixed', 'mixed', None, None), None),
 ('兩關 mixed、主題相同 → 提醒主題', ('mixed', 'mixed', '冷知識', '冷知識'), '主題相同'),
 ('兩關 choice、主題不同 → 提醒作答方式', ('choice', 'choice', '冷知識', '學校知識'), '作答方式相同'),
 ('兩關 choice、主題相同 → 兩個都提醒', ('choice', 'choice', '冷知識', '冷知識'), '主題、作答方式相同'),
 ('mixed 接 choice、主題不同 → 不提醒', ('mixed', 'choice', '冷知識', '學校知識'), None),
 ('兩關 open、主題不同 → 提醒作答方式', ('open', 'open', '冷知識', '學校知識'), '作答方式相同'),
]
bad = 0
shutil.copy(P, BAK)
try:
    for name, args, expect in cases:
        hit = run(*args)
        good = (not hit) if expect is None else (len(hit) == 1 and hit[0].endswith(expect))
        bad += not good
        print(('通過' if good else '失敗'), name, hit)
finally:
    shutil.move(BAK, P)
assert open(P, encoding='utf-8').read() == src, 'rounds.json 沒有還原'
print(f'共 {len(cases)} 項，失敗 {bad} 項')
raise SystemExit(1 if bad else 0)
