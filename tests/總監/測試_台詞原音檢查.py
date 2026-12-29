"""猜台詞原音 quote.audio（浮誇舞台師 2026-12-28，老大：「上傳的是音檔，當作猜台詞的答案」）：
build.py 展開時帶 revealAudio，並檢查 quote.audio 格式（只允許 audio、start、end；mp3 或 mp4 要存在；end 大於 start）。
做法：拿題庫裡第一張有 quote 的素材卡複製一份改 quote.audio，直接呼叫 check_element，不動真題庫。
用法：python3 -I tests/總監/測試_台詞原音檢查.py"""
import copy, glob, importlib.util, os, sys
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
os.chdir(ROOT)
spec = importlib.util.spec_from_file_location('build', 'tools/build.py')
B = importlib.util.module_from_spec(spec); spec.loader.exec_module(B)
B.load_all()   # 先載入素材卡（MATERIALS）
base = None
for p in sorted(glob.glob('bank/*.js')):
    if 'QUIZ.addElements(' not in B.read(p):
        continue
    for el in B.extract(p, '/*BANK*/') or []:
        if isinstance(el.get('quote'), dict) and el['quote'].get('text') and el.get('status', 'on') != 'off' \
                and any(q.get('play') in ('猜台詞', '台詞填空') for q in B.expand_element(el)):   # 要真的會出猜台詞題
            base = el; break
    if base:
        break
assert base, '題庫裡找不到有 quote 的素材卡'
mp3 = sorted(glob.glob('assets/**/*.mp3', recursive=True))[0]
mp4 = (sorted(glob.glob('assets/**/*.mp4', recursive=True)) or [mp3])[0]
def run(audio, drop=False):
    el = copy.deepcopy(base)
    if drop:
        el['quote'].pop('audio', None)
    else:
        el['quote']['audio'] = audio
    B.errors.clear(); B.warnings.clear()
    qs = B.check_element('測試卡', el)
    errs = [e for e in B.errors if '測試卡' in e and 'quote.audio' in e]
    rv = [q.get('revealAudio') for q in qs if q.get('play') in ('猜台詞', '台詞填空')]
    return errs, rv
cases = []
e, rv = run(None, drop=True)
cases.append(('沒寫 quote.audio → 不檢查、不帶 revealAudio', e == [] and all(x is None for x in rv)))
good = {'audio': mp3, 'start': 1, 'end': 4.5}
e, rv = run(good)
cases.append(('正確（mp3＋start＋end）→ 通過，猜台詞題帶 revealAudio', e == [] and rv and all(x == good for x in rv)))
e, rv = run({'audio': mp4})
cases.append(('mp4 只寫 audio → 通過', e == []))
cases.append(('不是物件 → 擋', bool(run(mp3)[0])))
cases.append(('多了別的欄位 → 擋', bool(run({'audio': mp3, 'volume': 1})[0])))
cases.append(('不是 mp3／mp4 → 擋', bool(run({'audio': 'assets/x.wav'})[0])))
cases.append(('檔案不存在 → 擋', bool([x for x in (B.errors if run({'audio': 'assets/沒有這個檔.mp3'}) else []) if '找不到檔案' in x])))
cases.append(('end 小於 start → 擋', bool(run({'audio': mp3, 'start': 5, 'end': 3})[0])))
cases.append(('start 是負數 → 擋', bool(run({'audio': mp3, 'start': -1})[0])))
bad = 0
for n, ok in cases:
    bad += not ok
    print('通過' if ok else '失敗', n)
print(f'共 {len(cases)} 項，失敗 {bad} 項')
sys.exit(1 if bad else 0)
