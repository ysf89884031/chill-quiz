"""追分改成 ⚙ 設定開關（老大 2026-12-27 更正）：chase 保留，只檢查是 1～10 整數且不超過關卡數，不限制作答方式。
做法：暫時改 rounds.json 第 1 個題組的 chase，直接跑 check_rounds，只看提到 chase 的訊息，跑完還原。
用法：python3 -I tests/總監/測試_追分chase檢查.py"""
import importlib.util, json, os, shutil
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
os.chdir(ROOT)
spec = importlib.util.spec_from_file_location('build', 'tools/build.py')
B = importlib.util.module_from_spec(spec); spec.loader.exec_module(B)
P = 'bank/rounds.json'; BAK = P + '.測試備份'
src = open(P, encoding='utf-8').read()
themes, banks = B.load_all()
g0 = json.loads(src)['groups'][0]
gname = f"題組「{g0.get('name', g0.get('key'))}」"
def run(ch):
    d = json.loads(src)
    if ch is None:
        d['groups'][0].pop('chase', None)
    else:
        d['groups'][0]['chase'] = ch
    open(P, 'w', encoding='utf-8').write(json.dumps(d, ensure_ascii=False, indent=1))
    B.errors.clear(); B.warnings.clear()
    B.check_rounds(banks)
    e = [x for x in B.errors if 'chase' in x and gname in x]
    w = [x for x in B.warnings if 'chase' in x and gname in x]
    return e, w
cases = [('chase 6 → 通過、不提醒', 6, False, False),
         ('chase 亂寫的值 → 擋', 'x', True, False),
         ('chase 0 → 擋', 0, True, False),
         ('chase 11 → 擋', 11, True, False),
         ('沒有 chase → 不檢查', None, False, False)]
bad = 0
shutil.copy(P, BAK)
try:
    for name, ch, ee, ew in cases:
        e, w = run(ch)
        ok = bool(e) == ee and bool(w) == ew
        bad += not ok
        print('通過' if ok else '失敗', name, e, w)
finally:
    shutil.move(BAK, P)
assert open(P, encoding='utf-8').read() == src, 'rounds.json 沒有還原'
print(f'共 {len(cases)} 項，失敗 {bad} 項')
raise SystemExit(1 if bad else 0)
