# 2026-12-19：出題卡 shows → asks（方案.md 第八節）。asks＝有資料的提問中 shows 沒寫空清單的那些；shows 拿掉。
import json
F = {'猜人物': lambda e: len(e.get('people', [])) > 0, '猜作品': lambda e: bool(e.get('work')), '猜台詞': lambda e: bool(e.get('quote')),
     '猜招式': lambda e: bool(e.get('move')), '猜品牌': lambda e: bool(e.get('brand')), '猜物品': lambda e: bool(e.get('item')), '猜地點': lambda e: bool(e.get('place'))}
total = 0
for f in ['bank/pic.js', 'bank/brand.js', 'bank/who.js']:
    s = open(f).read(); a = s.index('[', s.index('/*BANK*/')); b = s.rindex(']') + 1
    out = []
    for c in json.loads(s[a:b]):
        if 'asks' in c:
            out.append(c); continue
        sh = c.get('shows') or {}
        names = [k for k, fn in F.items() if fn(c)] + [x['name'] for x in c.get('asksCustom', [])]
        asks = [k for k in names if sh.get(k) != []]
        total += len(asks)
        new = {}
        for k, v in c.items():
            if k == 'shows': new['asks'] = asks
            else: new[k] = v
        if 'asks' not in new: new['asks'] = asks
        out.append(new)
    open(f, 'w').write(s[:a] + '[\n' + ',\n'.join('  ' + json.dumps(x, ensure_ascii=False) for x in out) + '\n]' + s[b:])
print('asks 共', total, '個提問')
