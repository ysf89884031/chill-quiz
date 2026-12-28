"""作答方式提醒（老大 2026-12-27：只提醒不擋；提醒過一次就不再提醒，關卡拆掉重組才再提醒；
同日晚上：只提醒排進題組的關卡，系列與音樂關卡只要選擇、排順序、問答，音樂派對題組 g04 不提醒）。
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
def run(rounds, write=True, groups=None):
    B.warnings.clear(); B.errors.clear()
    if groups is None:   # 預設全部排進一般題組
        groups = [{'key': 'g01', 'rounds': [r['key'] for r in rounds]}]
    B.check_answer_mix({'rounds': rounds, 'groups': groups}, Q)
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
B.ANSWER_MIX_LOG = os.path.join(tmp, '紀錄3.json')
three = ['c1', 'o1', 'r1']
cases.append(('系列關卡沒有是非 → 不提醒', run([{'key': 'S', 'series': True, 'ids': three}]) == []))
cases.append(('音樂關卡（music）沒有是非 → 不提醒', run([{'key': 'M', 'music': True, 'ids': three}]) == []))
cases.append(('音樂關卡（domain 音樂）沒有是非 → 不提醒', run([{'key': 'M2', 'domain': '音樂', 'ids': three}]) == []))
w = run([{'key': 'S2', 'series': True, 'ids': ['t1', 'c1', 'o1']}])
cases.append(('系列關卡缺排順序 → 提醒，寫三種規則、不提是非', len(w) == 1 and '排順序' in w[0] and '是非' not in w[0] and '選擇、排順序、問答' in w[0]))
cases.append(('一般關卡沒有是非 → 照舊提醒', len(run([{'key': 'N', 'ids': three}])) == 1))
cases.append(('沒排進題組的關卡 → 不提醒', run([{'key': 'X', 'ids': ['c1']}], groups=[]) == []))
cases.append(('只排在音樂派對 g04 → 不提醒', run([{'key': 'Y', 'ids': ['c1']}], groups=[{'key': 'g04', 'rounds': ['Y']}]) == []))
cases.append(('同時排在 g04 和其他題組 → 提醒', len(run([{'key': 'Z', 'ids': ['c1']}], groups=[{'key': 'g04', 'rounds': ['Z']}, {'key': 'g02', 'rounds': ['Z']}])) == 1))
B.warnings.clear(); B.check_answer_mix({'rounds': [], 'demo': {'key': 'demo', 'ids': three}, 'groups': [{'key': 'g01', 'rounds': ['demo']}]}, Q)
cases.append(('示範關排進題組 → 照四種檢查（缺是非要提醒）', len([w for w in B.warnings if '缺 是非' in w]) == 1))
B.ANSWER_MIX_LOG = os.path.join(tmp, '紀錄4.json')
for tp in ('動漫主題曲', '動畫片頭', '西洋流行', '電影主題曲'):
    cases.append((f'{tp} 關只有選擇、問答 → 不提醒', run([{'key': 'T' + tp, 'music': True, 'topic': tp, 'ids': ['c1', 'o1']}]) == []))
w = run([{'key': 'Tfilm', 'music': True, 'topic': '電影主題曲', 'ids': ['o1']}])
cases.append(('外語歌曲關缺選擇 → 提醒，寫只出選擇題、不提問答與排順序', len(w) == 1 and '缺 選擇（' in w[0] and '排順序' not in w[0] and '只出選擇題' in w[0]))
for tp in ('西洋流行', '電影主題曲'):
    cases.append((f'{tp} 關只有選擇題 → 不提醒', run([{'key': 'C' + tp, 'music': True, 'topic': tp, 'ids': ['c1', 'c2']}]) == []))
w = run([{'key': 'Tani', 'music': True, 'topic': '動漫主題曲', 'ids': ['c1']}])
cases.append(('動漫歌曲關只有選擇 → 提醒缺問答、不提排順序', len(w) == 1 and '問答' in w[0] and '排順序' not in w[0] and '動漫歌曲關卡要有選擇、問答' in w[0]))
cases.append(('動畫片頭關（music 不是 true）也不要是非 → 不提醒', run([{'key': 'Top', 'topic': '動畫片頭', 'ids': ['c1', 'o1']}]) == []))
cases.append(('華語音樂關沒有排順序 → 照舊提醒', len(run([{'key': 'Tzh', 'music': True, 'topic': '華語2000', 'ids': ['c1', 'o1']}])) == 1))
after = open(real, encoding='utf-8').read() if os.path.isfile(real) else None
cases.append(('真紀錄檔沒被動到', before == after))
bad = 0
for n, ok in cases:
    bad += not ok
    print('通過' if ok else '失敗', n)
print(f'共 {len(cases)} 項，失敗 {bad} 項')
raise SystemExit(1 if bad else 0)
