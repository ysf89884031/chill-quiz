"""2026-12-30 V26：一般空耳 7 題拆進三個年代關（每關維持 10 題），拿掉 zhMondegreen1；神奇寶貝、Butter-Fly 空耳加入兒童不宜空耳關。
老大：「空耳歌曲7題不組關拆成223放在其他關卡中」「D2 神奇寶貝、D3 Butter-Fly加入兒童不宜關」；
卡片：「照表拆（建議）」「換掉原題保持 10 題（建議）」「照表換（建議）」「例外出題（建議）」（Butter-Fly 與 ksong-593 同作品，老大同意例外）。
用法：python3 -I tests/命題員/空耳拆關_1230.py [--write]"""
import json, sys
W = '--write' in sys.argv
NEWQ = json.load(open('inbox/產出/2026-12-30_中二命題員_日文空耳/題目.json', encoding='utf-8'))
PLAN = {
    'm2000sMix1': ['ksong-582', 'ksong-522', 'ksong-584', 'ksong-557', 'ksong-068', 'ksong-583', 'ksong-472', 'ksong-491', 'ksong-614', 'ksong-525'],
    'm2010s1': ['ksong-182', 'ksong-409', 'ksong-114', 'ksong-186', 'ksong-520', 'ksong-466', 'ksong-479', 'ksong-494', 'ksong-080', 'ksong-180'],
    'm2010s2': ['ksong-228', 'ksong-527', 'ksong-533', 'ksong-135', 'ksong-496', 'ksong-523', 'ksong-456', 'ksong-254', 'ksong-058', 'ksong-264'],
}
t = open('bank/ksong.js', encoding='utf-8').read()
b = t.rfind(']/*END*/'); head = t[:b].rstrip(); assert head.endswith('}')
add = ''
for q in NEWQ:
    q = {k: v for k, v in q.items() if k not in ('source', 'memo', 'batch')}
    assert f'"id": "{q["id"]}"' not in t, q['id']
    add += ',\n  ' + json.dumps(q, ensure_ascii=False)
t2 = head + add + '\n' + t[b:]
r = json.load(open('bank/rounds.json', encoding='utf-8')); R = {x['key']: x for x in r['rounds']}
before = {k: list(R[k]['ids']) for k in PLAN}
for k, ids in PLAN.items():
    assert len(ids) == 10
    R[k]['ids'] = ids
    print(k, R[k]['name'], '拿掉', sorted(set(before[k]) - set(ids)), '加入', [i for i in ids if i not in before[k]])
gone = R['zhMondegreen1']['ids']
r['rounds'] = [x for x in r['rounds'] if x['key'] != 'zhMondegreen1']
assert not any('zhMondegreen1' in g['rounds'] for g in r['groups'])
R['zhMondegreen2']['ids'] += [q['id'] for q in NEWQ]
print('拿掉關卡 zhMondegreen1，原題', gone); print('zhMondegreen2', len(R['zhMondegreen2']['ids']), R['zhMondegreen2']['ids'])
where = {}
for x in r['rounds'] + r['freeRounds'] + [r['demo']]:
    for i in x['ids']: where.setdefault(i, []).append(x['key'])
print('重複：', {i: w for i, w in where.items() if len(w) > 1})
print('7 題都有排：', all(i in where for i in gone))
if W:
    open('bank/ksong.js', 'w', encoding='utf-8').write(t2)
    json.dump(r, open('bank/rounds.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1); open('bank/rounds.json', 'a').write('\n'); print('已寫入')
