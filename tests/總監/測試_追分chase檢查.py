"""bank/rounds.json 題組的 chase（F-20 第幾關啟動追分，示範關不算，該關要是系列關卡）。暫改 rounds.json，跑完還原。用法：python3 -I tests/總監/測試_追分chase檢查.py"""
import json, os, shutil, subprocess, sys
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
P = 'bank/rounds.json'; BAK = P + '.測試備份'
src = open(P, encoding='utf-8').read()
base = json.loads(src)
g0 = base['groups'][0]
series_at = next(i for i, k in enumerate(g0['rounds']) if i >= 1 and next(r for r in base['rounds'] if r['key'] == k).get('series'))
normal_at = next(i for i, k in enumerate(g0['rounds']) if i >= 1 and not next(r for r in base['rounds'] if r['key'] == k).get('series'))
cases = [
 ('正確：指到系列關卡', series_at, True),
 ('沒寫 chase', None, True),
 ('指到一般關卡', normal_at, False),
 ('0（示範關）', 0, False),
 ('11 超過範圍', 11, False),
 ('文字 "6"', '6', False),
 ('小數 6.0', 6.0, False),
 ('布林 true', True, False),
]
bad = 0
shutil.copy(P, BAK)
try:
    for name, val, ok in cases:
        d = json.loads(src)
        if val is None:
            d['groups'][0].pop('chase', None)
        else:
            d['groups'][0]['chase'] = val
        open(P, 'w', encoding='utf-8').write(json.dumps(d, ensure_ascii=False, indent=1))
        r = subprocess.run([sys.executable, '-I', 'tools/build.py', '--check'], capture_output=True, text=True)
        good = (r.returncode == 0) == ok and (ok or 'chase' in r.stdout)
        bad += not good
        print(('通過 ' if good else '失敗 ') + name, '' if good else r.stdout[-300:])
finally:
    shutil.move(BAK, P)
sys.exit(1 if bad else 0)
