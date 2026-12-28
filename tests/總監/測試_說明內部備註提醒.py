"""說明欄內部備註提醒（老大 2026-12-28 語音「全部都採用」，Fable 三批審查建議）：note 有內部字樣就提醒，只提醒不擋；停用的題不提醒。
做法：直接呼叫 check_note_internal，用假題庫；rounds.json、pending.json 用真檔只讀不改。
用法：python3 -I tests/總監/測試_說明內部備註提醒.py"""
import importlib.util, os, sys
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
os.chdir(ROOT)
spec = importlib.util.spec_from_file_location('build', 'tools/build.py')
B = importlib.util.module_from_spec(spec); spec.loader.exec_module(B)
def run(qs):
    B.warnings.clear(); B.errors.clear()
    B.check_note_internal({'t': qs})
    w = [x for x in B.warnings if '內部備註' in x]
    return ' '.join(w), B.errors[:]
cases = []
bad_notes = ['改寫自 cold-123，加上新數據', '〔取代 cold-154〕生肖屬羊', 'ChatGPT 初稿，中二命題員改', '資料查證於 2026-12', '2027 年時效題',
             '（單一研究結果）', '排關時不要放同一關', '補資料幫手查的', '待查核']
for i, n in enumerate(bad_notes):
    w, e = run([{'id': f'x-{i}', 'note': n}])
    cases.append((f'「{n}」→ 提醒', f'x-{i}' in w and e == []))
good = ['氮氣不會讓油脂氧化', '2027 年春節連假共 9 天（人事行政總處公告）', '也接受：羊年', '這首歌是 2003 年發行']
for i, n in enumerate(good):
    w, e = run([{'id': f'g-{i}', 'note': n}])
    cases.append((f'「{n}」→ 不提醒', f'g-{i}' not in w))
w, e = run([{'id': 'off-1', 'note': '2027 年時效題', 'status': 'off'}])
cases.append(('停用的題 → 不提醒', 'off-1' not in w))
w, e = run([{'id': 'no-note'}, {'id': 'num', 'note': 3}])
cases.append(('沒有說明或說明不是文字 → 不出錯', e == []))
bad = 0
for n, ok in cases:
    bad += not ok
    print('通過' if ok else '失敗', n)
print(f'共 {len(cases)} 項，失敗 {bad} 項')
sys.exit(1 if bad else 0)
