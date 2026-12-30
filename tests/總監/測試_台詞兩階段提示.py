"""猜台詞兩階段提示（老大 2026-12-24，浮誇舞台師轉）build.py 檢查：出題卡 quote.hint／quote.hintBefore。
用法：python3 -I tests/總監/測試_台詞兩階段提示.py（直接載入 tools/build.py 呼叫 expand_element，不動專案檔案）"""
import importlib.util, os, sys
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
spec = importlib.util.spec_from_file_location('build', os.path.join(ROOT, 'tools', 'build.py'))
B = importlib.util.module_from_spec(spec); spec.loader.exec_module(B)
B.MATERIALS['M-0001'] = {'mid': 'M-0001', 'image': 'assets/img/素材/M-0001.jpg', 'effect': '無特效', 'solo': True, 'illus': True}


def card(**quote):
    return {'id': 'pic-001', 'mid': 'M-0001', 'domain': '影視動漫', 'tags': [], 'work': '甄嬛傳',
            'quote': dict({'text': '皇上萬福金安'}, **quote), 'asks': ['猜台詞']}


def run(el):
    B.errors.clear(); B.warnings.clear()
    qs = {q['id']: q for q in B.expand_element(el)}
    return qs.get('pic-001-quote'), list(B.errors)


cases = [
    ('沒寫提示、沒挖空 → 一律三下：自動露開頭字（老大 2026-12-30「一律三下」）', card(), lambda q, e: q['mode'] == 'all' and q.get('stageHint') == B.auto_hint(q['quote'])['stageHint'] and 'stageBefore' not in q and not e),
    ('hint 是開頭：mode all、stageHint、hints 0', card(hint='皇上'), lambda q, e: q['mode'] == 'all' and q['stageHint'] == '皇上' and q['hints'] == 0 and not e),
    ('hint 不是開頭要擋', card(hint='萬福'), lambda q, e: any('quote.hint 要是台詞開頭' in x for x in e)),
    ('hint 等於整句要擋', card(hint='皇上萬福金安'), lambda q, e: any('quote.hint 要是台詞開頭' in x for x in e)),
    ('hint 不是文字要擋', card(hint=3), lambda q, e: any('quote.hint 要是台詞開頭' in x for x in e)),
    ('hintBefore：stageBefore、hints 0', card(hintBefore='今年的楓葉好像不夠紅啊'), lambda q, e: q['mode'] == 'all' and q['stageBefore'] == '今年的楓葉好像不夠紅啊' and q['hints'] == 0 and not e),
    ('hint 和 hintBefore 都寫要擋', card(hint='皇上', hintBefore='前一句'), lambda q, e: any('只能二選一' in x for x in e)),
    ('有 hint 時不走 fill', card(hint='皇上', fill=True), lambda q, e: q['mode'] == 'all' and q['play'] == '猜台詞' and not e),
    ('有 hint 時不走 blanks', card(hint='皇上', blanks='皇上［萬福金安］'), lambda q, e: q['mode'] == 'all' and q['stageHint'] == '皇上' and q['quote'] == '皇上萬福金安' and not e),
    ('長台詞有 hint 時 hints 也是 0', card(text='臣妾做不到啊臣妾真的做不到', hint='臣妾'), lambda q, e: q['hints'] == 0 and q['stageHint'] == '臣妾' and not e),
    ('題號不變', card(hint='皇上'), lambda q, e: q['id'] == 'pic-001-quote'),
    ('hint 空字串當沒寫 → 同上自動露開頭字', card(hint=''), lambda q, e: q.get('stageHint') == B.auto_hint(q['quote'])['stageHint'] and not e),
]
bad = 0
for name, el, chk in cases:
    q, e = run(el)
    try:
        good = bool(chk(q, e))
    except Exception:
        good = False
    bad += not good
    print(('通過 ' if good else '失敗 ') + name, '' if good else (q, e))
print(f'\n共 {len(cases)} 項，失敗 {bad} 項')
sys.exit(1 if bad else 0)
