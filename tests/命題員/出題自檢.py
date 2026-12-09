"""出題自動自檢（中二命題員）。只讀題庫，不改任何檔案。
用法：python3 -I tests/命題員/出題自檢.py [題庫檔或題號前綴...]
  不給參數＝檢查 bank/*.js 全部（停用題不計）。
規則來源：docs/角色/流程/命題細則.md 第三節、審題細則.md 零之二（2026-12-09 老大定案：《作品名》不計字數）。
輸出：每項違規的題號清單；退出碼 0 永遠成功（只報告，不擋）。
"""
import glob, json, os, re, sys
from collections import defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def load(paths):
    qs = []
    for f in paths:
        for line in open(f, encoding='utf-8'):
            s = line.strip().rstrip(',')
            if s.startswith('{"id"'):
                try:
                    qs.append(json.loads(s))
                except ValueError:
                    pass
    return qs


def sentences(t):
    t = re.sub(r'也接受.*', '', t)
    return len([x for x in re.split(r'[。！？!?]', t) if x.strip()])


ABS = re.compile(r'最(?!後|終|初|近|好)|唯一|每部|一定|所有|都是|第一(?!次|個|集|話|章|首|任|場)')


def check(q):
    out = []
    kn = q['id'].split('-')[0] in ('anime', 'cold')   # 長度、絕對字眼等只查影視動漫與冷知識（歌曲題答案是「歌手〈歌名〉」，不適用）
    qt = q.get('question') if kn else None
    ans = q.get('answer')
    if isinstance(qt, str):
        n = len(re.sub(r'《[^》]*》', '', qt))
        if n > 35:
            out.append(('題幹超過35字', n))
        elif n > 25:
            out.append(('題幹26~35字（需補條件才可）', n))
        if ABS.search(qt):
            out.append(('絕對字眼（要有出處）', ABS.search(qt).group()))
        if not q.get('tip'):
            out.append(('沒有提示', ''))
    if q.get('type') == 'truefalse':
        out.append(('是非題（新題不准）', ''))
    if kn and isinstance(ans, str):
        if q.get('type') == 'open' and len(ans) > 8:
            out.append(('問答答案超過8字', len(ans)))
        if q.get('type') == 'choice':
            ws = q.get('wrong', [])
            if len(ans) > 12 or any(len(w) > 12 for w in ws):
                out.append(('選項超過12字', ''))
            allw = ws + [ans]
            if ws and len(ans) >= max(len(w) for w in ws) and len(ans) > 2.5 * max(1, min(len(w) for w in allw)):
                out.append(('正解最長且明顯長於其他選項', ''))
    if kn and sentences(q.get('note', '')) > 2:
        out.append(('解析超過2句', sentences(q.get('note', ''))))
    if q.get('play') == '歌詞填空':
        m = re.search(r'[［\[](.+?)[］\]]', q.get('lyrics', ''))
        if m:
            b = m.group(1)
            en = len(b.split()) if re.search(r'[A-Za-z]', b) else None
            if en is not None:
                if en > 5:
                    out.append(('歌詞挖空英文超過5字', en))
            elif len(b) > 10:
                out.append(('歌詞挖空超過10字', len(b)))
            elif len(b) > 8:
                out.append(('歌詞挖空9~10字（建議縮短）', len(b)))
    return out


def adjacent(ids, byid):
    """同一關卡相鄰題：問法關鍵詞相同"""
    KEYS = ['代價', '是誰', '是什麼', '叫什麼', '為什麼', '哪一', '幾']
    res = []
    prev = None
    for i in ids:
        q = byid.get(i)
        if not q or not isinstance(q.get('question'), str):
            prev = None
            continue
        k = next((x for x in KEYS if x in q['question']), None)
        if prev and k and prev[1] == k and k in ('代價', '為什麼'):
            res.append((prev[0], i, k))
        prev = (i, k)
    return res


def main():
    args = sys.argv[1:]
    paths = sorted(glob.glob(os.path.join(ROOT, 'bank', '*.js')))
    prefixes = []
    if args:
        sel = []
        for a in args:
            if a.endswith('.js') and os.path.exists(a):
                sel.append(a)
            else:
                prefixes.append(a)
        if sel:
            paths = sel
    qs = [q for q in load(paths) if q.get('status') != 'off']
    if prefixes:
        qs = [q for q in qs if any(q['id'].startswith(p) for p in prefixes)]
    byid = {q['id']: q for q in qs}
    hit = defaultdict(list)
    for q in qs:
        for name, v in check(q):
            hit[name].append(q['id'] + (f'({v})' if v != '' else ''))
    print(f'檢查 {len(qs)} 題（停用題不計）')
    for name in sorted(hit):
        print(f'\n【{name}】{len(hit[name])} 題')
        print('  ' + '、'.join(hit[name][:40]) + ('…' if len(hit[name]) > 40 else ''))
    rp = os.path.join(ROOT, 'bank', 'rounds.json')
    if os.path.exists(rp) and not prefixes:
        r = json.load(open(rp, encoding='utf-8'))
        rows = []
        for x in r.get('rounds', []) + r.get('freeRounds', []):
            for a, b, k in adjacent(x.get('ids', []), byid):
                rows.append(f"{x['key']}:{a}→{b}（都問「{k}」）")
        print(f'\n【關卡內相鄰題都問代價／為什麼】{len(rows)} 處')
        print('  ' + '、'.join(rows[:20]) + ('…' if len(rows) > 20 else ''))
    return 0


if __name__ == '__main__':
    sys.exit(main())
