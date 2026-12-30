"""2026-12-30 V25：老大「歌曲題中猜歌手/猜歌名集中排題不要打亂，猜歌手擺前面。外語猜歌手指定用選擇題」。
排法：猜歌手 → 猜歌名 → 其他（填空、空耳、主題曲、知識）；同一組內照 是非>選擇>排順序>問答、同種由易到難。
用法：python3 -I tests/命題員/歌曲排序與外語猜歌手_1230.py [--write]"""
import json, sys
W = '--write' in sys.argv
KP = 'bank/ksong.js'; s = open(KP, encoding='utf-8').read()
Q = {}
for l in s.split('\n'):
    t = l.strip().rstrip(',')
    if t.startswith('{"id"'): q = json.loads(t); Q[q['id']] = q
WRONG = {'ksong-298': ['Avril Lavigne', 'Katy Perry', 'Miley Cyrus'],
         'ksong-330': ['Prince', 'Stevie Wonder', 'Lionel Richie'],
         'ksong-338': ['Shawn Mendes', 'Charlie Puth', 'Harry Styles']}
for i, w in WRONG.items():
    q = Q[i]; assert q['play'] == '猜歌手' and q['type'] == 'open'
    q['type'] = 'choice'; q['wrong'] = w
r = json.load(open('bank/rounds.json', encoding='utf-8'))
TY = {'truefalse': 0, 'choice': 1, 'order': 2, 'open': 3}
PG = {'猜歌手': 0, '猜歌名': 1}
def key(ids, i):
    q = Q[i]; return (PG.get(q['play'], 2), TY[q['type']], q.get('level', 1), ids.index(i))
n = 0
for x in r['rounds']:
    if x.get('series') or not all(i in Q for i in x['ids']): continue
    if not any(Q[i]['play'] in PG for i in x['ids']): continue
    new = sorted(x['ids'], key=lambda i: key(x['ids'], i))
    if any(Q[i]['type'] == 'choice' for i in new) and x.get('type') == 'open':
        x['type'] = 'mixed'; x['modeText'] = '選擇、排順序所有人一起答；問答題搶答'; print(x['key'], '改 mixed')
    if new != x['ids']:
        n += 1; print(x['key'], x['name'], [f"{Q[i]['play'][:3]}{Q[i]['type'][:2]}" for i in new])
    x['ids'] = new
print('重排', n, '關')
if W:
    json.dump(r, open('bank/rounds.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1); open('bank/rounds.json', 'a').write('\n')
    for i, w in WRONG.items():
        a = f'{{"id": "{i}", "type": "open",'; assert s.count(a) == 1; s = s.replace(a, f'{{"id": "{i}", "type": "choice",')
        j = s.index(f'{{"id": "{i}"'); k = s.index('"note"', j)
        s = s[:k] + '"wrong": ' + json.dumps(w, ensure_ascii=False) + ', ' + s[k:]
    open(KP, 'w', encoding='utf-8').write(s); print('已寫入')
