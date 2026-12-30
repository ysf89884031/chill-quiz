"""2026-12-30 V26：空耳題依兒童不宜分成兩關並上線。
老大：「D2D3也是18禁」「把18禁的題目獨立，再重新分組給我看」「A1也是18禁，A3不是，〈騎士精神〉應該還有一題」；
卡片：「甲：移出（建議）」（〈聽媽媽的話〉移出周杰倫專場）「例外出題」（騎士精神第二段，素材剪好後另補）「現在就開」。
用法：python3 -I tests/命題員/空耳分組_1230.py [--write]"""
import json, sys
W = '--write' in sys.argv
NORMAL = ['ksong-472', 'ksong-466', 'ksong-491', 'ksong-456', 'ksong-479', 'ksong-254']
ADULT = ['ksong-377', 'ksong-473', 'ksong-469', 'ksong-470', 'ksong-253', 'ksong-369']
TAG = '#兒童不宜'
# 題目標籤
t = open('bank/ksong.js', encoding='utf-8').read()
lines = t.split('\n'); changed = []
for n, l in enumerate(lines):
    for qid, add in (('ksong-377', True), ('ksong-466', False)):
        if l.lstrip().startswith('{"id": "%s"' % qid):
            q = json.loads(l.strip().rstrip(','))
            tags = [x for x in q['tags'] if x != TAG] + ([TAG] if add else [])
            q['tags'] = tags
            comma = ',' if l.rstrip().endswith(',') else ''
            lines[n] = '  ' + json.dumps(q, ensure_ascii=False) + comma
            changed.append((qid, tags))
assert len(changed) == 2, changed
print('標籤：', changed)
r = json.load(open('bank/rounds.json', encoding='utf-8'))
R = {x['key']: x for x in r['rounds']}
z1 = R['zhMondegreen1']; z1['ids'] = NORMAL
for k in ('hidden', 'hiddenNote'): z1.pop(k, None)
z2 = {k: v for k, v in z1.items()}
z2.update(key='zhMondegreen2', family='zhMondegreen2', name='華語歌曲・空耳（兒童不宜）', desc='大人才聽得懂的空耳', ids=ADULT)
assert z2['desc'] not in {x.get('desc') for x in r['rounds'] + r['freeRounds']}
pos = [x['key'] for x in r['rounds']].index('zhMondegreen1')
assert 'zhMondegreen2' not in R
r['rounds'].insert(pos + 1, z2)
j = R['jay1']; j['ids'] = [i for i in j['ids'] if i != 'ksong-369']
for x in (z1, z2, j): print(x['key'], x['name'], len(x['ids']), x['ids'], x.get('hidden'))
where = {}
for x in r['rounds'] + r['freeRounds'] + [r['demo']]:
    for i in x['ids']: where.setdefault(i, []).append(x['key'])
print('重複：', {i: w for i, w in where.items() if len(w) > 1})
if W:
    open('bank/ksong.js', 'w', encoding='utf-8').write('\n'.join(lines))
    json.dump(r, open('bank/rounds.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1); open('bank/rounds.json', 'a').write('\n'); print('已寫入')
