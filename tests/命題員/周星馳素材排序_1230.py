"""2026-12-30 V26：周星馳 3 關改成「文字 → 圖片 → 聲音 → 影片」，素材題優先、3 關平均；新題 anime-726（M-0392 噹噹噹）、pic-130-quote（M-0397 鹹魚）放進去。
老大：「周星馳關卡出3關優先使用有圖片/聲音/影片的題目，關卡題目排序由後到前分別使用影片/聲音/圖片，3關素材均衡」「剛核准的素材出新題都優先放進去」；卡片「照清單做（建議）」。
用法：python3 -I tests/命題員/周星馳素材排序_1230.py [--write]"""
import json, sys
W = '--write' in sys.argv
PLAN = {
 'filmStephen1': ['anime-713', 'anime-710', 'anime-717', 'pic-077-work', 'pic-072-work', 'pic-068-quote', 'pic-076-quote', 'pic-127-quote', 'anime-345', 'anime-726'],
 'free-stephen1': ['anime-714', 'anime-097', 'anime-718', 'pic-071-work', 'pic-075-work', 'pic-067-item', 'pic-006-quote', 'pic-130-quote', 'anime-110', 'anime-346'],
 'free-stephen2': ['anime-709', 'anime-344', 'anime-715', 'pic-081-work', 'pic-078-work', 'pic-079-work', 'pic-128-quote', 'pic-111-quote', 'anime-725', 'anime-347'],
}
d = json.load(open('inbox/產出/2026-12-30_中二命題員_周星馳補題/M-0392題目.json', encoding='utf-8'))
q = d[0] if isinstance(d, list) else d
q = {k: v for k, v in q.items() if k not in ('source', 'memo', 'batch')}
t = open('bank/anime.js', encoding='utf-8').read()
assert '"id": "%s"' % q['id'] not in t
b = t.rfind(']/*END*/'); head = t[:b].rstrip(); assert head.endswith('}')
t2 = head + ',\n  ' + json.dumps(q, ensure_ascii=False) + '\n' + t[b:]
r = json.load(open('bank/rounds.json', encoding='utf-8')); A = {x['key']: x for x in r['rounds'] + r['freeRounds']}
before = set(); [before.update(A[k]['ids']) for k in PLAN]
for k, ids in PLAN.items():
    assert len(ids) == 10 and len(set(ids)) == 10
    A[k]['ids'] = ids; print(k, A[k]['name'], ids)
after = set(); [after.update(v) for v in PLAN.values()]
print('拿掉：', sorted(before - after), '新加入：', sorted(after - before))
where = {}
for x in r['rounds'] + r['freeRounds'] + [r['demo']]:
    for i in x['ids']: where.setdefault(i, []).append(x['key'])
print('重複：', {i: w for i, w in where.items() if len(w) > 1})
print(json.dumps(q, ensure_ascii=False))
if W:
    open('bank/anime.js', 'w', encoding='utf-8').write(t2)
    json.dump(r, open('bank/rounds.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1); open('bank/rounds.json', 'a').write('\n'); print('已寫入')
