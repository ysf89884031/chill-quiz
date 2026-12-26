"""bank/review.json 的 approvedRounds（老大核准的關卡，2026-12-26 編輯頁狂人提出）。
格式：{"approvedRounds": {"<關卡 key>": {"date": "YYYY-MM-DD", "ids": ["<題號>", …]}}}
- 格式問題（不是物件、date 缺或格式錯、ids 不是文字清單、多餘欄位）一律擋（check_review_format，不受題組重整暫停影響）。
- 關卡 key 不在 rounds.json（含示範關 demo）→ 錯誤（check_review）。
- ids 跟 rounds.json 現在不同 → 只提醒，不擋；不要求 ids 裡的題目已核准。
做法：暫時改寫 bank/review.json，直接呼叫兩個檢查函式，只看提到 approvedRounds 的訊息，跑完還原。
用法：python3 -I tests/總監/測試_關卡核准檢查.py"""
import importlib.util, json, os, shutil
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
os.chdir(ROOT)
spec = importlib.util.spec_from_file_location('build', 'tools/build.py')
B = importlib.util.module_from_spec(spec); spec.loader.exec_module(B)
P = 'bank/review.json'; BAK = P + '.測試備份'
had = os.path.isfile(P)
src = open(P, encoding='utf-8').read() if had else None
base = json.loads(src) if had else {}
themes, banks = B.load_all()
rd = json.load(open('bank/rounds.json', encoding='utf-8'))
R0 = rd['rounds'][0]; K, IDS = R0['key'], list(R0['ids'])
DK, DIDS = rd['demo']['key'], list(rd['demo']['ids'])

def run(ar, raw=None):
    d = dict(base)
    if raw is not None:
        d['approvedRounds'] = raw
    else:
        d['approvedRounds'] = ar
    open(P, 'w', encoding='utf-8').write(json.dumps(d, ensure_ascii=False, indent=1))
    B.errors.clear(); B.warnings.clear()
    B.check_review_format()
    B.check_review(banks)
    e = [x for x in B.errors if 'approvedRounds' in x]
    w = [x for x in B.warnings if 'approvedRounds' in x]
    return e, w

OK = '2026-12-26'
cases = [
 # (名稱, approvedRounds 內容, 預期有錯誤, 預期有提醒)
 ('一般關卡、ids 相同 → 通過', {K: {'date': OK, 'ids': IDS}}, False, False),
 ('示範關 demo、ids 相同 → 通過', {DK: {'date': OK, 'ids': DIDS}}, False, False),
 ('空物件 → 通過', {}, False, False),
 ('ids 少一題 → 只提醒', {K: {'date': OK, 'ids': IDS[:-1]}}, False, True),
 ('ids 換順序 → 只提醒', {K: {'date': OK, 'ids': IDS[::-1]}}, False, True),
 ('ids 有題庫沒有的題號 → 只提醒（不要求題目已核准）', {K: {'date': OK, 'ids': IDS[:-1] + ['zzz-999']}}, False, True),
 ('關卡 key 不存在 → 擋', {'沒有這關': {'date': OK, 'ids': IDS}}, True, False),
 ('沒有 date → 擋', {K: {'ids': IDS}}, True, False),
 ('date 格式錯 2026/12/26 → 擋', {K: {'date': '2026/12/26', 'ids': IDS}}, True, False),
 ('date 不存在的日期 2026-02-30 → 擋', {K: {'date': '2026-02-30', 'ids': IDS}}, True, False),
 ('ids 不是清單 → 擋', {K: {'date': OK, 'ids': 'anime-001'}}, True, False),
 ('ids 有數字 → 擋', {K: {'date': OK, 'ids': IDS[:-1] + [1]}}, True, False),
 ('值不是物件 → 擋', {K: OK}, True, False),
 ('多餘欄位 → 擋', {K: {'date': OK, 'ids': IDS, 'who': '老大'}}, True, False),
 ('approvedRounds 不是物件 → 擋', [K], True, False),
]
bad = 0
shutil.copy(P, BAK) if had else None
try:
    for name, ar, ee, ew in cases:
        e, w = run(ar)
        good = bool(e) == ee and bool(w) == ew
        bad += not good
        print(('通過' if good else '失敗'), name, e, w)
    # 題組重整暫停期間（ROUNDS_PAUSED）格式錯誤也要擋：check_review_format 不在暫停範圍內
    d = dict(base); d['approvedRounds'] = {K: {'date': 'x', 'ids': IDS}}
    open(P, 'w', encoding='utf-8').write(json.dumps(d, ensure_ascii=False))
    B.errors.clear(); B.warnings.clear(); B.check_review_format()
    good = any('approvedRounds' in x for x in B.errors)
    bad += not good
    print(('通過' if good else '失敗'), '格式錯誤由不受暫停影響的 check_review_format 擋下')
finally:
    if had:
        shutil.move(BAK, P)
    else:
        os.remove(P)
if had:
    assert open(P, encoding='utf-8').read() == src, 'review.json 沒有還原'
print(f'共 {len(cases) + 1} 項，失敗 {bad} 項')
raise SystemExit(1 if bad else 0)
