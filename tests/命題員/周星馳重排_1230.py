"""2026-12-30 V26：周星馳 3 關打散重排＋示範關 Q5 換題。
老大：「影視周星馳系列3關共26題打散重新排列」「【影視・周星馳電影】Q8換到示範關取代Q5」；V26 卡片：「可以換（建議）」「先不排（建議）」「改成 1／2／3（建議）」「照新清單做（建議）」「先寫入已到位的（建議）」；
加入出題：「pic-006、M-0375、anime-097、M-0361(猜台詞)、M-0093(猜劇名)加入出題」。
還沒到位的題號（pic-071-work 要素材改可單獨出題、M-0375、M-0361 要出題）先跳過，到位後加進 LATER 再跑一次。
用法：python3 -I tests/命題員/周星馳重排_1230.py [--write] [--with 題號,題號]"""
import json, sys
W = '--write' in sys.argv
extra = set(sys.argv[sys.argv.index('--with') + 1].split(',')) if '--with' in sys.argv else set()
PLAN = {
    'filmStephen1': ('影視・周星馳電影 1', ['anime-713', 'anime-344', 'anime-710', 'anime-715', 'pic-079-work', 'anime-345', 'pic-077-work', 'pic-071-work', 'pic-068-quote', 'pic-076-quote']),
    'free-stephen1': ('影視・周星馳電影 2', ['anime-717', 'anime-709', 'anime-711', 'pic-072-work', 'anime-110', 'pic-075-work', 'pic-067-item', 'pic-006-quote', 'anime-346', 'M-0375']),
    'free-stephen2': ('影視・周星馳電影 3', ['anime-718', 'anime-714', 'pic-081-work', 'pic-128-quote', 'pic-078-work', 'anime-097', 'anime-347', 'pic-127-quote', 'M-0361', 'pic-111-quote']),
}
LATER = {'pic-071-work', 'M-0375', 'M-0361'} - extra
r = json.load(open('bank/rounds.json', encoding='utf-8'))
allr = {x['key']: x for x in r['rounds'] + r['freeRounds']}
before = set()
for k in PLAN: before |= set(allr[k]['ids'])
for k, (name, ids) in PLAN.items():
    ids = [i for i in ids if i not in LATER]
    allr[k]['name'] = name; allr[k]['ids'] = ids
    print(k, name, len(ids), ids)
d = r['demo']['ids']; assert d[4] == 'ksong-547', d
d[4] = 'pic-028-quote'
print('示範關', d)
after = set(); [after.update(allr[k]['ids']) for k in PLAN]
print('拿掉的題號：', sorted(before - after - {'pic-028-quote'}), '新加入：', sorted(after - before))
where = {}
for x in r['rounds'] + r['freeRounds'] + [r['demo']]:
    for i in x['ids']: where.setdefault(i, []).append(x['key'])
print('重複：', {i: w for i, w in where.items() if len(w) > 1})
if W:
    json.dump(r, open('bank/rounds.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1); open('bank/rounds.json', 'a').write('\n'); print('已寫入')
