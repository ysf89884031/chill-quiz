"""有台詞原音（quote.audio）卻沒寫 hint／hintBefore 的猜台詞題：一律走兩階段，提示 2 自動露開頭字
（老大 2026-12-29「猜台詞是先放圖片，提示放文字，解答撥音檔」「3件都照建議」；浮誇舞台師提）。
檢查兩件事：tools/build.py 的 auto_hint 和 js/core.js 的 Q.autoHint 結果一樣；展開時有原音才自動走兩階段。
做法：複製題庫裡一張會出猜台詞題的素材卡改 quote，直接呼叫 check_element，不動真題庫。
用法：python3 -I tests/總監/測試_台詞原音自動提示.py"""
import copy, glob, importlib.util, json, os, subprocess
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
os.chdir(ROOT)
spec = importlib.util.spec_from_file_location('build', 'tools/build.py')
B = importlib.util.module_from_spec(spec); spec.loader.exec_module(B)
cases = []
# 1. 和畫面程式逐句比對
samples = ['', '好', '好啊', '我要驗牌', '娘子，跟牛魔王出來看上帝', '實在是居家旅行，殺人滅口，必備良藥。', '……啊？', '，，好！',
           'I can do this all day.', '9527', '我是超級貝吉塔', '還有球證、旁證，加上主辦協辦所有單位，全部都是我的人，怎麼和我鬥？',
           '「跟著我說一次」', 'A1', '😀哈哈哈', '臣妾做不到啊']
js = open('js/core.js', encoding='utf-8').read().split('Q.autoHint = ')[1].split('\n  };')[0]
js = "const autoHint = " + js + "\n  };\nconst xs = JSON.parse(process.argv[1]); console.log(JSON.stringify(xs.map(autoHint)));"
r = subprocess.run(['node', '-e', js, json.dumps(samples, ensure_ascii=False)], capture_output=True, text=True)
jsout = json.loads(r.stdout) if r.returncode == 0 else None
pyout = [B.auto_hint(x) for x in samples]
cases.append(('畫面程式 Q.autoHint 讀得到、跑得動', jsout is not None))
for x, a, b in zip(samples, pyout, jsout or [None] * len(samples)):
    cases.append((f'「{x}」→ {a} 和畫面一樣', a == b))
cases.append(('「我要驗牌」→ 露「我」', B.auto_hint('我要驗牌') == {'stageHint': '我'}))
cases.append(('長台詞最多 4 字（標點不算）', B.auto_hint('還有球證、旁證，加上主辦協辦所有單位') == {'stageHint': '還有球證'}))
cases.append(('1 個字 → 不給', B.auto_hint('好') is None))
# 2. 展開
B.load_all()
base = None
for p in sorted(glob.glob('bank/*.js')):
    if 'QUIZ.addElements(' not in B.read(p):
        continue
    for el in B.extract(p, '/*BANK*/') or []:
        if isinstance(el.get('quote'), dict) and el['quote'].get('text') and el.get('status', 'on') != 'off' \
                and any(q.get('play') == '猜台詞' for q in B.expand_element(el)):
            base = el; break
    if base:
        break
assert base, '題庫裡找不到會出猜台詞題的素材卡'
mp3 = sorted(glob.glob('assets/**/*.mp3', recursive=True))[0]
def run(**kw):
    el = copy.deepcopy(base)
    for k in ('audio', 'hint', 'hintBefore', 'blanks', 'fill'):
        el['quote'].pop(k, None)
    el['quote'].update(kw)
    B.errors.clear(); B.warnings.clear()
    return [q for q in B.check_element('測試卡', el) if q.get('play') == '猜台詞']
text = base['quote']['text']
want = B.auto_hint(text)
qs = run(audio={'audio': mp3, 'start': 1, 'end': 3})
cases.append(('有原音、沒寫提示 → 走兩階段（全空格、hints 0、stageHint＝自動開頭字）',
              bool(qs) and want is not None and all(q.get('mode') == 'all' and q.get('hints') == 0 and q.get('stageHint') == want['stageHint'] for q in qs)))
qs = run()
cases.append(('沒有原音、沒寫提示、沒挖空 → 一律三下，也自動露開頭字（老大 2026-12-30）', bool(qs) and want is not None and all(q.get('stageHint') == want['stageHint'] for q in qs)))
qs = run(blanks='［' + text + '］') if text else []
cases.append(('沒有原音、有 blanks 挖空 → 照舊走挖空，不加 stageHint', bool(qs) and all('stageHint' not in q for q in qs)))
qs = run(fill=True)
cases.append(('沒有原音、fill 挖空 → 照舊變台詞填空（不出兩階段猜台詞）', qs == []))
qs = run(audio={'audio': mp3, 'start': 1, 'end': 3}, blanks='［' + text + '］') if text else []
cases.append(('有原音、也有 blanks 指定空格 → 照空格出題、不加 stageHint、保留原音（舞台師 12-30）', bool(qs) and all('stageHint' not in q and q.get('revealAudio') for q in qs)))
qs = run(audio={'audio': mp3, 'start': 1, 'end': 3}, fill=True)
cases.append(('有原音、也有 fill → 有原音優先，走兩階段', bool(qs) and all(q.get('stageHint') == want['stageHint'] for q in qs)))
h = text[:1]
qs = run(audio={'audio': mp3, 'start': 1, 'end': 3}, hint=h) if h != text else []
cases.append(('有原音、自己寫了 hint → 用自己寫的', h == text or (bool(qs) and all(q.get('stageHint') == h for q in qs))))
qs = run(audio={'audio': mp3, 'start': 1, 'end': 3}, hintBefore='前一句')
cases.append(('有原音、寫了 hintBefore → 用前一句，不加 stageHint', bool(qs) and all(q.get('stageBefore') == '前一句' and 'stageHint' not in q for q in qs)))
bad = 0
for n, ok in cases:
    bad += not ok
    print('通過' if ok else '失敗', n)
print(f'共 {len(cases)} 項，失敗 {bad} 項')
raise SystemExit(1 if bad else 0)
