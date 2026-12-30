"""2026-12-30 V26：①anime-725《少林足球》猜台詞（M-0396，老大：「M-0361(猜台詞)…加入出題」「M0361我補影片素材」，老大編輯頁核准 M-0396-01／02）匯入，放 free-stephen2 第 9 題；
題幹依獨立審查改成「台上的師兄弟」（第二句是阿星唱的）。②m2010s1 猜歌手兩題對調，避免鄧紫棋（ksong-409、ksong-114）相鄰。
用法：python3 -I tests/命題員/少林功夫好與鄧紫棋_1230.py [--write]"""
import json, sys
W = '--write' in sys.argv
d = json.load(open('inbox/產出/2026-12-30_中二命題員_周星馳補題/M-0396題目.json', encoding='utf-8'))
q = d[0] if isinstance(d, list) else d
q = {k: v for k, v in q.items() if k not in ('source', 'memo', 'batch')}
t = open('bank/anime.js', encoding='utf-8').read()
assert '"id": "%s"' % q['id'] not in t
b = t.rfind(']/*END*/'); head = t[:b].rstrip(); assert head.endswith('}')
t2 = head + ',\n  ' + json.dumps(q, ensure_ascii=False) + '\n' + t[b:]
r = json.load(open('bank/rounds.json', encoding='utf-8'))
f = [x for x in r['freeRounds'] if x['key'] == 'free-stephen2'][0]
i = f['ids'].index('pic-111-quote'); f['ids'].insert(i, q['id'])
m = [x for x in r['rounds'] if x['key'] == 'm2010s1'][0]
assert m['ids'][:2] == ['ksong-182', 'ksong-409']; m['ids'][:2] = ['ksong-409', 'ksong-182']
print(json.dumps(q, ensure_ascii=False)); print(f['key'], len(f['ids']), f['ids']); print(m['key'], m['ids'])
if W:
    open('bank/anime.js', 'w', encoding='utf-8').write(t2)
    json.dump(r, open('bank/rounds.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1); open('bank/rounds.json', 'a').write('\n'); print('已寫入')
