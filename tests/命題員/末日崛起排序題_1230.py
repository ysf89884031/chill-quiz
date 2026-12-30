"""2026-12-30 V26：末日崛起關補排順序題（老大：「末日關卡補一個排序題:英雄陣亡順序:蟻人>X教授>索爾>尚氣」；卡片「維持『陣亡』」「只寫索爾（建議）」；獨立審查通過）。
匯入成 anime-722，放進 free-avengers5 最後一題；關卡改成混合（type mixed），所有人一起答不變。
用法：python3 -I tests/命題員/末日崛起排序題_1230.py [--write]"""
import json, sys
W = '--write' in sys.argv
NEW = 'anime-722'
src = json.load(open('inbox/產出/2026-12-30_中二命題員_末日崛起補題/排序題.json', encoding='utf-8'))
q = src[0] if isinstance(src, list) else src
q = {k: v for k, v in q.items() if k not in ('source', 'memo', 'batch', 'slot', 'from')}
q['id'] = NEW
t = open('bank/anime.js', encoding='utf-8').read()
assert f'"id": "{NEW}"' not in t
b = t.rfind(']/*END*/'); head = t[:b].rstrip()
assert head.endswith('}'), head[-50:]
line = '  ' + json.dumps(q, ensure_ascii=False)
t2 = head + ',\n' + line + '\n' + t[b:]
r = json.load(open('bank/rounds.json', encoding='utf-8'))
f = [x for x in r['freeRounds'] if x['key'] == 'free-avengers5'][0]
f['ids'].append(NEW); f['type'] = 'mixed'
f['modeText'] = '選擇、排順序所有人答：各組同時寫下答案，主持人喊「亮」一起公布，答對的組都加分'
print(line); print(f['key'], len(f['ids']), f['ids'], f['type'], f['modeText'])
if W:
    open('bank/anime.js', 'w', encoding='utf-8').write(t2)
    json.dump(r, open('bank/rounds.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1); open('bank/rounds.json', 'a').write('\n'); print('已寫入')
