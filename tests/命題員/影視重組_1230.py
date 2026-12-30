"""2026-12-30 V25：影視題依主題重組（老大：「影視題依照主題重新組 甄還傳、周星馳、復仇者、哈利波特。題目之間不連貫所以不適系列關卡」；卡片「保留系列」「哈利波特＋周星馳」「照清單做」）。
用法：python3 -I tests/命題員/影視重組_1230.py <匯出題庫.json> [--write]"""
import json, sys
B = json.load(open(sys.argv[1])); W = '--write' in sys.argv
Q = {q['id']: q for v in B.values() for q in v}
r = json.load(open('bank/rounds.json', encoding='utf-8')); R = {x['key']: x for x in r['rounds']}
TY = {'truefalse': 0, 'choice': 1, 'order': 2, 'open': 3, 'fill': 3}
def tsort(ids): return sorted(ids, key=lambda i: (TY[Q[i]['type']], Q[i].get('level', 1), ids.index(i)))
A = lambda s: [i if i.startswith('pic') else 'anime-' + i for i in s.split()]
NEW = [('filmHP1', '影視・哈利波特 1', '魔法世界報到', A('019 567 571 639 568 569 570 018 044 566')),
       ('filmHP2', '影視・哈利波特 2', '霍格華茲開學了', A('023 045 113 572 573 575 698 574 576 578')),
       ('filmHP3', '影視・哈利波特 3', '巫師也要考試', A('374 378 021 580 581 583 584 586 022 585')),
       ('filmHP4', '影視・哈利波特 4', '你是麻瓜嗎', A('020 124 626 582 627 640 641 636 588')),
       ('filmStephen1', '影視・周星馳電影', '無厘頭也有學問', A('097 098 111 pic-067-item pic-072-work pic-075-work pic-081-work pic-028-quote pic-127-quote pic-128-quote')),
       ('filmMarvel1', '影視・漫威電影', '英雄集合！', A('048 116 117 118 024 025 026 046 096 115'))]
base = R['filmMix2']
olddesc = {x.get('desc') for x in r['rounds'] + r['freeRounds']}
pos = [x['key'] for x in r['rounds']].index('filmChoice1')
rounds = [x for x in r['rounds'] if x['key'] not in ('filmChoice1', 'filmMix2')]
for k, n, dsc, ids in NEW:
    assert dsc not in olddesc, dsc
    x = {kk: vv for kk, vv in base.items() if kk not in ('ids', 'hidden')}
    x.update(key=k, family=k, name=n, desc=dsc, type='mixed', ids=tsort(ids))
    rounds.insert(pos, x); pos += 1
    print(k, n, len(ids), [f"{i}:{Q[i]['type'][:2]}{Q[i]['level']}" for i in x['ids']])
r['rounds'] = rounds
for g in r['groups']:
    g['rounds'] = [{'filmChoice1': 'filmHP1', 'filmMix2': 'filmStephen1'}.get(k, k) for k in g['rounds']]
r['freeRounds'] = [f for f in r['freeRounds'] if f['key'] != 'free-filmchoice1']
for f in r['freeRounds']:
    if f['key'] == 'free-avengers5': f['ids'] = [i for i in f['ids'] if i != 'anime-117']
where = {}
for x in r['rounds'] + r['freeRounds'] + [r['demo']]:
    for i in x['ids']: where.setdefault(i, []).append(x['key'])
new = {k for k, *_ in NEW}
print('新關卡題目重複：', {i: w for i, w in where.items() if len(w) > 1 and set(w) & new})
print('題組：', [(g['name'], [k for k in g['rounds'] if k in new]) for g in r['groups']])
if W:
    json.dump(r, open('bank/rounds.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1); open('bank/rounds.json', 'a').write('\n'); print('已寫入')
