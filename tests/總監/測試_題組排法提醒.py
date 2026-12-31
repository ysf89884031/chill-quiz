"""題組排法提醒（2026-12-27）：第 2 關提醒文字改「暖場知識關」；中二之魂 g02、音樂派對 g04、知識王 g05 整組同類，不提醒第 2 關暖場、第 9～10 關音樂。
2026-12-31：闔家歡樂 g03 只不提醒第 2 關暖場，第 9～10 關音樂照常提醒。
做法：暫時改 bank/rounds.json，直接跑 check_rounds，只看提到該題組的排法提醒，跑完還原。
用法：python3 -I tests/總監/測試_題組排法提醒.py"""
import importlib.util, json, os, shutil, sys
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
os.chdir(ROOT)
spec = importlib.util.spec_from_file_location('build', 'tools/build.py')
B = importlib.util.module_from_spec(spec); spec.loader.exec_module(B)
P = 'bank/rounds.json'; BAK = P + '.測試備份'
src = open(P, encoding='utf-8').read()
themes, banks = B.load_all()
d0 = json.loads(src)
main_keys = [r['key'] for r in d0['rounds'] if r.get('slot') == 'main']
def run(key):
    d = json.loads(src)
    g = d['groups'][0]
    g['key'] = key; g['name'] = '測試題組'
    g['rounds'] = ['demo'] + main_keys[:10]   # 第 2 關不是暖場、第 9～10 關不是音樂
    open(P, 'w', encoding='utf-8').write(json.dumps(d, ensure_ascii=False, indent=1))
    B.errors.clear(); B.warnings.clear()
    B.check_rounds(banks)
    w = [x for x in B.warnings if '測試題組' in x]
    return [x for x in w if '第 2 關' in x], [x for x in w if '第 9～10 關' in x]
cases = []
shutil.copy(P, BAK)
try:
    a, b = run('g01')
    cases.append(('一般題組 → 提醒第 2 關，文字是暖場知識關', len(a) == 1 and '暖場知識關' in a[0] and '冷知識選擇題' not in a[0]))
    cases.append(('一般題組 → 提醒第 9～10 關音樂', len(b) == 1))
    for k in ('g02', 'g04', 'g05'):
        a, b = run(k)
        cases.append((f'{k} 整組同類 → 不提醒第 2 關、第 9～10 關', a == [] and b == []))
    a, b = run('g03')
    cases.append(('g03 闔家歡樂 → 不提醒第 2 關，第 9～10 關音樂照常提醒', a == [] and len(b) == 1))
finally:
    shutil.move(BAK, P)
bad = 0
for n, ok in cases:
    bad += not ok
    print('通過' if ok else '失敗', n)
print(f'共 {len(cases)} 項，失敗 {bad} 項')
sys.exit(1 if bad else 0)
