"""退休門檻提醒（430,000 問、460,000 自動；系統壓縮點 500,000）：用假的對話紀錄各跑一次。用法：python3 -I tests/總監/測試_退休門檻提醒.py"""
import json, os, subprocess, sys, tempfile
root = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
hook = os.path.join(root, 'tools', '用量', '門檻提醒.py')
sys.path.insert(0, os.path.join(root, 'tools', '用量'))
import 用量共用
assert (用量共用.詢問門檻, 用量共用.自動退休門檻) == (430_000, 460_000), '門檻數字不對'
def run(n_tokens, 先已提醒=None):
    with tempfile.TemporaryDirectory() as d:
        tp = os.path.join(d, 't.jsonl')
        open(tp, 'w').write(json.dumps({'message': {'usage': {'input_tokens': n_tokens - 100, 'output_tokens': 100}}}) + '\n')
        if 先已提醒 is not None:
            os.makedirs(os.path.join(d, '.claude', '用量', '提醒紀錄'))
            open(os.path.join(d, '.claude', '用量', '提醒紀錄', 's.json'), 'w').write(json.dumps(先已提醒))
        r = subprocess.run([sys.executable, hook], input=json.dumps({'session_id': 's', 'transcript_path': tp, 'cwd': d}), capture_output=True, text=True)
        return r.stdout
bad = 0
for name, n, pre, expect in [
    ('42.9 萬不提醒', 429_000, None, ''),
    ('43.1 萬問老大', 431_000, None, '43 萬'),
    ('45.9 萬同一門檻只提醒一次', 459_000, [430000], ''),
    ('46.2 萬自動退休', 462_000, [430000], '46 萬'),
    ('30 萬以上不再提醒（舊門檻）', 310_000, None, ''),
]:
    out = run(n, pre)
    ok = (expect in out) if expect else (out.strip() == '')
    bad += not ok
    print(('通過 ' if ok else '失敗 ') + name, '' if ok else out)
sys.exit(1 if bad else 0)
