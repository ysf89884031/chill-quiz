"""2026-12-30 V26：〈騎士精神〉第二段空耳例外出題（老大：「〈騎士精神〉應該還有一題」、卡片「例外出題」：同一首歌同時在一般與兒童不宜空耳關）。
新題 ksong-614，放進 zhMondegreen1 最後。用法：python3 -I tests/命題員/騎士精神第二段_1230.py [--write]"""
import json, sys
W = '--write' in sys.argv
NEW = 'ksong-614'
q = {"id": NEW, "type": "open", "level": 2, "domain": "音樂", "play": "空耳猜歌", "group": "ksong-s67", "mid": "M-0185",
     "tags": ["#2000年代", "#華語", "#蔡依林"], "template": "D", "part": "副歌", "title": "這是哪一首歌的空耳？",
     "question": "曾國城一直放在我心裡",
     "answer": {"audio": "assets/audio/ksong/M-0185-02.mp3", "start": 1.0, "end": 10.5, "text": "〈騎士精神〉"},
     "note": "蔡依林〈騎士精神〉｜原詞：這過程 一直放在我心底"}
t = open('bank/ksong.js', encoding='utf-8').read()
assert f'"id": "{NEW}"' not in t
b = t.rfind(']/*END*/'); head = t[:b].rstrip(); assert head.endswith('}')
t2 = head + ',\n  ' + json.dumps(q, ensure_ascii=False) + '\n' + t[b:]
r = json.load(open('bank/rounds.json', encoding='utf-8'))
z = [x for x in r['rounds'] if x['key'] == 'zhMondegreen1'][0]; z['ids'].append(NEW)
print(json.dumps(q, ensure_ascii=False)); print(z['key'], len(z['ids']), z['ids'])
if W:
    open('bank/ksong.js', 'w', encoding='utf-8').write(t2)
    json.dump(r, open('bank/rounds.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1); open('bank/rounds.json', 'a').write('\n'); print('已寫入')
