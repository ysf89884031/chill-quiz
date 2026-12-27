"""追分關已取消（老大 2026-12-27：「我想要把追分关卡的模式拿掉」）：題組還有 chase 欄位時只提醒拿掉，不擋。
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
cases = [('有 chase 6 → 只提醒拿掉、不擋', 6, False, True),
         ('chase 是亂寫的值 → 一樣只提醒', 'x', False, True),
         ('沒有 chase → 不提醒', None, False, False)]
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
