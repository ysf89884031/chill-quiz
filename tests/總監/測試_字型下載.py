"""字型下載：①表情符號不進子集 ②下載中途失敗時不改動任何字型檔。用法：python3 -I tests/總監/測試_字型下載.py（不連網）"""
import hashlib, glob, importlib.util, os, sys, urllib.error
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
spec = importlib.util.spec_from_file_location('b', 'tools/build.py'); b = importlib.util.module_from_spec(spec); spec.loader.exec_module(b)
bad = 0
def check(name, ok):
    global bad
    print(('通過 ' if ok else '失敗 ') + name); bad += not ok
text = b.collect_text()
check('子集不含 U+10000 以上的字（表情符號）', all(ord(c) <= 0xFFFF for c in text))
def snap():
    return {p: hashlib.md5(open(p, 'rb').read()).hexdigest() for p in glob.glob('assets/fonts/*') + ['css/fonts.css']}
before = snap()
calls = {'n': 0}
def fake_subset(spec_, chunk):
    calls['n'] += 1
    if calls['n'] == 5:
        raise urllib.error.HTTPError('x', 400, 'Bad Request', None, None)
    return [(b'FAKE', 'U+0020-007E')]
b.google_subset = fake_subset
b.read = (lambda orig: (lambda p: '{"sig": "強迫重新下載"}' if p.endswith('fonts.json') else orig(p)))(b.read)
try:
    b.build_fonts(); raised = False
except urllib.error.HTTPError:
    raised = True
check('中途失敗會往外丟錯（由 main 印出「沿用現有字型」）', raised)
check('中途失敗時字型檔與 css/fonts.css 都沒被改動', snap() == before)
sys.exit(1 if bad else 0)
