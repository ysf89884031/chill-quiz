"""2026-12-30 V25：組「主題曲・華語影視 2」（老大：「已排進其他華語歌曲關卡的抽出來」）＋周杰倫專場恢復原本 10 題（老大：「也要保持原本的10題，從其他關卡抽出來」）。
用法：python3 -I tests/命題員/華語影視2與周杰倫_1230.py [--write]"""
import json, sys
W = '--write' in sys.argv
KP = 'bank/ksong.js'; s = open(KP, encoding='utf-8').read()
Q = {}
for l in s.split('\n'):
    t = l.strip().rstrip(',')
    if t.startswith('{"id"'): q = json.loads(t); Q[q['id']] = q
r = json.load(open('bank/rounds.json', encoding='utf-8')); R = {x['key']: x for x in r['rounds']}
TY = {'truefalse': 0, 'choice': 1, 'order': 2, 'open': 3}
def tsort(ids): return sorted(ids, key=lambda i: (TY[Q[i]['type']], Q[i].get('level', 1), ids.index(i)))
# 新題：猜主題曲（原題保留在題庫，只是不再排關卡）
SRC = [('ksong-608', 'ksong-151', 'answer', '《命中注定我愛你》', '元若藍、吳忠明〈心願便利貼〉副歌', 1, '#命中注定我愛你'),
       ('ksong-609', 'ksong-191', 'question', '《加油，你是最棒的》', '吳青峰〈起風了〉副歌・中文版原唱是買辣椒也用券，吳青峰翻唱版是《加油，你是最棒的》主題曲', 2, '#加油你是最棒的'),
       ('ksong-610', 'ksong-254', 'answer', '《蘭陵王》', '五月天〈入陣曲〉副歌', 1, '#蘭陵王'),
       ('ksong-611', 'ksong-302', 'answer', '《流星花園》', 'F4〈流星雨〉副歌', 1, '#流星花園'),
       ('ksong-612', 'ksong-098', 'question', '《步步驚情》', '五月天〈步步〉副歌', 2, '#步步驚情'),
       ('ksong-613', 'ksong-586', 'answer', '《向左走向右走》', '孫燕姿〈遇見〉副歌', 1, '#向左走向右走')]
new = []
for nid, sid, part, ans, note, lv, wt in SRC:
    o = Q[sid]; a = dict(o[part]); a['text'] = '這是哪部作品的主題曲？'
    tags = list(dict.fromkeys(o['tags'] + [wt, '#主題曲']))
    q = {"id": nid, "type": "open", "level": lv, "domain": "音樂", "play": "猜主題曲", "group": o['group'], "mid": o['mid'], "tags": tags, "question": a, "answer": ans, "note": note}
    new.append(q); Q[nid] = q
log = []
def move(key, rm=(), add=()):
    ids = [i for i in R[key]['ids'] if i not in rm] + list(add)
    R[key]['ids'] = tsort(ids); log.append(f'{key} {R[key]["name"]}：拿掉 {list(rm)} 加入 {list(add)} → {len(ids)} 題')
JAY = ['ksong-004', 'ksong-198', 'ksong-563', 'ksong-360', 'ksong-369', 'ksong-459', 'ksong-458', 'ksong-519', 'ksong-560', 'ksong-564']
move('m2000s3', ['ksong-151', 'ksong-198', 'ksong-519'], ['ksong-518', 'ksong-531', 'ksong-317'])
move('m2000s2', ['ksong-563', 'ksong-564'], ['ksong-532', 'ksong-540'])
move('m2000sMix1', ['ksong-586', 'ksong-004', 'ksong-560'], ['ksong-522'])
move('m2010s2', ['ksong-191', 'ksong-098'], ['ksong-527', 'ksong-533'])
move('zhMondegreen1', ['ksong-254'])
R['jay1']['ids'] = JAY; R['jay1'].pop('hidden', None); log.append('jay1 周杰倫專場：恢復原本 10 題、拿掉 hidden')
r['rounds'] = [x for x in r['rounds'] if x['key'] != 'm2000s1']; log.append('m2000s1 華語歌曲・2000 年代 1：題目全部移出，刪掉這關（原本就隱藏）')
z = dict(R['zhTheme1']); z.update(key='zhTheme2', family='zhTheme2', name='主題曲・華語影視 2', desc='追劇的回憶來了',
     ids=['ksong-608', 'ksong-610', 'ksong-611', 'ksong-613', 'ksong-481', 'ksong-497', 'ksong-609', 'ksong-612'])
R['zhTheme1']['name'] = '主題曲・華語影視 1'
idx = [x['key'] for x in r['rounds']].index('zhTheme1'); r['rounds'].insert(idx + 1, z); log.append(f'新 zhTheme2：{z["ids"]}（{len(z["ids"])} 題）；zhTheme1 改名「主題曲・華語影視 1」')
assert z['desc'] not in {x.get('desc') for x in r['rounds'] if x['key'] != 'zhTheme2'}
where = {}
for x in r['rounds'] + r['freeRounds'] + [r['demo']]:
    for i in x['ids']: where.setdefault(i, []).append(x['key'])
mids = {}
for x in r['rounds'] + r['freeRounds'] + [r['demo']]:
    for i in x['ids']:
        m = Q.get(i, {}).get('mid')
        if m: mids.setdefault(m, set()).add(x['key'])
log.append('題目重複：' + str({i: w for i, w in where.items() if len(w) > 1}))
log.append('歌曲素材重複（ksong）：' + str({m: k for m, k in mids.items() if len(k) > 1}))
print('\n'.join(log))
for q in new: print(json.dumps(q, ensure_ascii=False))
if W:
    json.dump(r, open('bank/rounds.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1); open('bank/rounds.json', 'a').write('\n')
    end = '\n]/*END*/);'; assert s.rstrip().endswith(']/*END*/);')
    i = s.rindex('\n]/*END*/);')
    s = s[:i] + ',\n' + ',\n'.join('  ' + json.dumps(q, ensure_ascii=False) for q in new) + s[i:]
    open(KP, 'w', encoding='utf-8').write(s); print('已寫入')
