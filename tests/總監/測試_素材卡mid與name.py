"""素材卡 mid、name 檢查：沒有欄位、套用中二命題員的 patch、各種錯誤各跑一次（跑完用 git checkout 還原 bank/）。
用法：python3 -I tests/總監/測試_素材卡mid與name.py"""
import os, re, subprocess, sys
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
PATCH = os.path.abspath('inbox/產出/2026-12-13_中二命題員_素材卡mid與name/加mid與name.patch')
assert not subprocess.run(['git', 'status', '--porcelain', 'bank'], capture_output=True, text=True).stdout.strip(), 'bank/ 要先是乾淨的'
def run():
    r = subprocess.run([sys.executable, '-I', 'tools/build.py', '--check'], capture_output=True, text=True)
    return r.returncode, r.stdout
def restore(): subprocess.run(['git', 'checkout', '--', 'bank'], check=True)
def edit(f, fn):
    s = open(f, encoding='utf-8').read(); open(f, 'w', encoding='utf-8').write(fn(s))
bad = 0
def case(name, ok, prep=None):
    global bad
    try:
        if prep: prep()
        code, out = run()
        good = (code == 0) == ok
        bad += not good
        print(('通過 ' if good else '失敗 ') + name, '' if good else out[-300:])
    finally:
        restore()
case('沒有 mid、name（現況）', True)
apply = lambda: subprocess.run(['git', 'apply', PATCH], check=True)
case('套用 patch（86 張都有 mid、name）', True, apply)
def dup(): apply(); edit('bank/pic.js', lambda s: s.replace('"mid": "M-0002"', '"mid": "M-0001"', 1))
case('mid 重複', False, dup)
def fmt(): apply(); edit('bank/pic.js', lambda s: s.replace('"mid": "M-0001"', '"mid": "M-1"', 1))
case('mid 格式錯', False, fmt)
def num(): apply(); edit('bank/pic.js', lambda s: s.replace('"name": "', '"name": 5, "x": "', 1))
case('name 不是文字（並含不認得欄位）', False, num)
def blank():
    apply()
    edit('bank/pic.js', lambda s: re.sub(r'"name": "[^"]*"', '"name": " "', s, count=1))
case('name 空白', False, blank)
def wide(): apply(); edit('bank/pic.js', lambda s: s.replace('"mid": "M-0001"', '"mid": "M-０００１"', 1))
case('mid 用全形數字', False, wide)
sys.exit(1 if bad else 0)
