"""每關四種作答方式提醒（老大 2026-12-27：只提醒不擋；提醒過一次就不再提醒，關卡拆掉重組才再提醒）。
做法：用假的 rounds 資料與假題目直接呼叫 check_answer_mix，紀錄檔暫時指到暫存位置，不動真題庫與真紀錄檔。
用法：python3 -I tests/總監/測試_作答方式提醒.py"""
import importlib.util, os, tempfile
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
os.chdir(ROOT)
spec = importlib.util.spec_from_file_location('build', 'tools/build.py')
B = importlib.util.module_from_spec(spec); spec.loader.exec_module(B)
tmp = tempfile.mkdtemp()
B.ANSWER_MIX_LOG = os.path.join(tmp, '紀錄.json')
real = 'tools/作答方式提醒紀錄.json'
before = open(real, encoding='utf-8').read() if os.path.isfile(real) else None
Q = {'t1': {'type': 'truefalse'}, 'c1': {'type': 'choice'}, 'o1': {'type': 'open'}, 'f1': {'type': 'fill'}, 'r1': {'type': 'order'}, 'c2': {'type': 'choice'}}
def run(rounds, write=True):
    B.warnings.clear(); B.errors.clear()
    B.check_answer_mix({'rounds': rounds}, Q)
    if write:
        B.write_answer_mix_log()
    return [w for w in B.warnings if '缺' in w]
full = {'key': 'A', 'ids': ['t1', 'c1', 'o1', 'r1']}
fillok = {'key': 'F', 'ids': ['t1', 'c1', 'f1', 'r1']}
lack = {'key': 'B', 'ids': ['c1', 'o1', 'c2']}
cases = []
cases.append(('四種齊全 → 不提醒', run([full]) == []))
cases.append(('填空算問答 → 不提醒', run([fillok]) == []))
w = run([lack]); cases.append(('缺是非、排順序 → 提醒一次，寫出缺哪些', len(w) == 1 and '是非' in w[0] and '排順序' in w[0] and '問答' not in w[0]))
cases.append(('同一關沒重組 → 第二次不提醒', run([lack]) == []))
lack1 = {'key': 'B', 'ids': ['c2', 'o1', 'c1']}
cases.append(('只換題目順序 → 不算重組、不再提醒', run([lack1]) == []))
lack2 = {'key': 'B', 'ids': ['c2', 'o1', 't1']}
cases.append(('關卡重組（換了題目）→ 再提醒', len(run([lack2])) == 1))
cases.append(('重組後再跑 → 不提醒', run([lack2]) == []))
ov = {'key': 'C', 'ids': ['t1', 'c1', 'o1', 'c2'], 'override': {'c2': {'type': 'order'}}}
cases.append(('override 改成排順序 → 算齊全', run([ov]) == []))
B.ANSWER_MIX_LOG = os.path.join(tmp, '紀錄2.json')
run([lack], write=False)
cases.append(('檢查沒通過（沒寫紀錄）→ 下次還會提醒', len(run([lack])) == 1))
after = open(real, encoding='utf-8').read() if os.path.isfile(real) else None
cases.append(('真紀錄檔沒被動到', before == after))
bad = 0
for n, ok in cases:
    bad += not ok
    print('通過' if ok else '失敗', n)
print(f'共 {len(cases)} 項，失敗 {bad} 項')
raise SystemExit(1 if bad else 0)
