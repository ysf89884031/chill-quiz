"""bank/rounds.json 題組的 chase（F-20 第幾關啟動追分，示範關不算）。
老大 2026-12-26 改：追分關不用系列關卡，只能放所有人一起回答的題型（choice、truefalse、order）。
做法：暫時在 rounds.json 加一個測試關卡、把第 1 個題組的 chase 指過去，直接跑 check_rounds、讀它記下的錯誤（不受 ROUNDS_PAUSED 影響），
只看「chase」那類錯誤有沒有出現（真題庫其他關卡的錯誤不影響判定），跑完還原。
用法：python3 -I tests/總監/測試_追分chase檢查.py"""
import importlib.util, json, os, shutil, sys
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
os.chdir(ROOT)
spec = importlib.util.spec_from_file_location('build', 'tools/build.py')
B = importlib.util.module_from_spec(spec); spec.loader.exec_module(B)
P = 'bank/rounds.json'; BAK = P + '.測試備份'
src = open(P, encoding='utf-8').read()
themes, banks = B.load_all()
allq = [q for v in banks.values() for q in v]
by = lambda t: [q['id'] for q in allq if q.get('type') == t]
CH, TF, OP = by('choice'), by('truefalse'), by('open')
assert len(CH) >= 10 and len(TF) >= 1 and OP, '題庫題型不夠，無法測試'

def run(mutate):
    d = json.loads(src)
    mutate(d)
    open(P, 'w', encoding='utf-8').write(json.dumps(d, ensure_ascii=False, indent=1))
    B.errors.clear(); B.warnings.clear()
    B.check_rounds(banks)
    g0 = json.loads(src)['groups'][0]
    gname = f"題組「{g0.get('name', g0.get('key'))}」"
    return [e for e in B.errors if 'chase' in e and gname in e]   # 只看第 1 個題組，別的題組現況不影響

def put(ids, chase=6, override=None):
    def m(d):
        g = d['groups'][0]
        r = {'key': '測試追分關', 'name': '測試追分關', 'mode': '所有人答', 'ids': ids}
        if override: r['override'] = override
        d['rounds'].append(r)
        if chase is None:
            g.pop('chase', None)
        else:
            g['chase'] = chase
            if isinstance(chase, int) and not isinstance(chase, bool) and 1 <= chase < len(g['rounds']):
                g['rounds'][chase] = '測試追分關'
    return m

cases = [
 ('全是選擇題 → 通過', put(CH[:10]), False),
 ('選擇＋是非 → 通過', put(CH[:9] + TF[:1]), False),
 ('混一題問答 → 擋', put(CH[:9] + OP[:1]), True),
 ('override 把選擇改成問答 → 擋', put(CH[:10], override={CH[0]: {'type': 'open'}}), True),
 ('沒寫 chase → 不檢查', put(CH[:9] + OP[:1], chase=None), False),
 ('0（示範關）→ 擋', put(CH[:10], chase=0), True),
 ('11 超過範圍 → 擋', put(CH[:10], chase=11), True),
 ('文字 "6" → 擋', put(CH[:10], chase='6'), True),
 ('布林 true → 擋', put(CH[:10], chase=True), True),
]
bad = 0
shutil.copy(P, BAK)
try:
    for name, m, expect in cases:
        hit = run(m)
        good = bool(hit) == expect
        bad += not good
        print(('通過 ' if good else '失敗 ') + name, '' if good else hit[:2])
    # 系列關卡不再被要求：指到真題庫的系列關卡時，錯誤訊息不能再出現「不是系列關卡」
    hit = run(lambda d: None)
    good = not any('系列關卡（series' in e for e in B.errors)
    bad += not good
    print(('通過 ' if good else '失敗 ') + '不再要求追分關是系列關卡', '' if good else hit[:2])
finally:
    shutil.move(BAK, P)
print(f'共 {len(cases) + 1} 項，失敗 {bad} 項')
sys.exit(1 if bad else 0)
