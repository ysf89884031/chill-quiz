# 用法：python3 -I tests/素材控/套用音樂編輯結果.py <貼回檔.jsonl> bank/music.json [--write]（不加 --write 只試跑）
# 套用音樂【編輯結果】：用法 python3 -I apply.py <貼回檔> <music.json> [--write]
import json, sys
P, M = sys.argv[1], sys.argv[2]; WRITE = '--write' in sys.argv
TODAY = "2026-12-25"
rows = [json.loads(l) for l in open(P, encoding='utf-8') if l.strip()]
d = json.load(open(M, encoding='utf-8')); by = {m['mid']: m for m in d}
def norm_singer(s):
    s = (s or '').strip()
    for sep in [', ', ',', '、']: s = s.replace(sep, ' & ')
    return s
def fix_roles(segs):
    for s in segs:
        if len(segs) == 1 or s.get('mode') in ('空耳', '歌詞填空'): s['role'] = '素材'
def note_add(m, text):
    n = m.get('note') or ''
    parts = [p for p in n.split('；') if p and not p.startswith('缺片段或設定：')]
    if text: parts.append('缺片段或設定：' + text)
    if parts: m['note'] = '；'.join(parts)
    else: m.pop('note', None)
report = []
# 1. 寫入欄位
explicit = set()
for r in rows:
    m = by[r['mid']]
    for k in ('singer', 'title', 'year', 'note'):
        if k in r: m[k] = norm_singer(r[k]) if k == 'singer' else (r[k] or '').strip()
    if 'work' in r: m['work'] = (r['work'] or '').strip()
    if 'play' in r: m['play'] = r['play']; explicit.add(r['mid'])
    if 'segments' in r: m['segments'] = r['segments']
    fix_roles(m.get('segments', []))
    if r['action'] == '不採用':
        m['state'] = '不採用'; m['date'] = TODAY; m.pop('sent', None); note_add(m, ''); report.append((m['mid'], '不採用', ''))
    elif r['action'] == '回未審':
        m['state'] = '未審查'; m.pop('date', None); m.pop('sent', None); report.append((m['mid'], '回未審', ''))
    else:
        # 依片段判斷玩法（老大沒指定玩法、片段有空耳或歌詞填空時）
        modes = [s.get('mode') for s in m.get('segments', [])]
        if r['mid'] not in explicit:
            if '空耳' in modes and m.get('play') != '空耳': report.append((m['mid'], 'note', f"玩法 {m.get('play')}→空耳（片段是空耳）")); m['play'] = '空耳'
            elif '歌詞填空' in modes and m.get('play') != '歌詞填空': report.append((m['mid'], 'note', f"玩法 {m.get('play')}→歌詞填空（片段有填空歌詞）")); m['play'] = '歌詞填空'
# 2. 審查送審的歌（老大明確指定玩法的先排）
sent = [r['mid'] for r in rows if r['action'] == '送審查']
sent.sort(key=lambda x: 0 if x in explicit else 1)
taken_s = {norm_singer(m['singer']): m['mid'] for m in d if m['state'] == '已核准' and m.get('play') == '猜歌手' and m['mid'] not in sent}
taken_w = {m['work']: m['mid'] for m in d if m['state'] == '已核准' and m.get('play') == '猜作品' and m['mid'] not in sent}
for mid in sent:
    m = by[mid]; segs = m.get('segments', []); play = m.get('play') or ''; miss = ''
    if not segs: miss = '沒有片段'
    elif play == '空耳':
        if not any(s.get('mode') == '空耳' and s.get('original') and s.get('mondegreen') for s in segs): miss = '空耳片段要有原歌詞和空耳歌詞（目前缺原歌詞）'
    elif play == '歌詞填空':
        f = [s for s in segs if s.get('mode') == '歌詞填空']
        if not f: miss = '待填詞：還沒有歌詞填空片段（歌詞與暫停點）'
        elif not any(s.get('lyrics') and '[' in s['lyrics'] and s.get('pause') is not None for s in f): miss = '歌詞填空片段缺暫停點或挖空'
    elif play == '猜作品':
        if not m.get('work'): miss = '猜作品要填作品'
        elif m['work'] in taken_w: miss = f"《{m['work']}》已有 {taken_w[m['work']]} 當猜作品，猜作品不能重複，請老大選一首或改玩法"
    elif play == '猜歌手':
        sg = norm_singer(m.get('singer'))
        if not sg: miss = '猜歌手要填歌手'
        elif sg in taken_s: miss = f"{sg} 已有 {taken_s[sg]} 當猜歌手，每位歌手一首，請老大選一首或改玩法"
    elif play == '猜歌名':
        pass
    elif play == '系列背景':
        if not any(s.get('part') == '整首' for s in segs): miss = '系列背景要有整首片段'
    else: miss = '還沒有玩法'
    m.pop('sent', None)
    if miss:
        m['state'] = '未審查'; m.pop('date', None); note_add(m, miss); report.append((mid, '留未審查', miss))
    else:
        m['state'] = '已核准'; m['date'] = TODAY; note_add(m, ''); report.append((mid, '已核准', play))
        if play == '猜歌手': taken_s[norm_singer(m['singer'])] = mid
        if play == '猜作品': taken_w[m['work']] = mid
for x in report:
    if x[1] != '已核准' and x[1] != '不採用': print(*x)
import collections; print(collections.Counter(x[1] for x in report))
print('核准玩法', collections.Counter(x[2] for x in report if x[1] == '已核准'))
if WRITE:
    open(M, 'w', encoding='utf-8').write('[\n' + ',\n'.join('  ' + json.dumps(m, ensure_ascii=False) for m in d) + '\n]\n')
