"""2026-12-30 中二命題員 V25：去重複計畫其餘部分（老大卡片「照計畫全部做（建議）」）。
用法：python3 -I tests/命題員/去重複第二批_1230.py <匯出題庫.json> [--write]
不加 --write 只印清單。"""
import json, sys, re
BANK = json.load(open(sys.argv[1])); WRITE = '--write' in sys.argv
Q = {q['id']: q for v in BANK.values() for q in v}
RJ = 'bank/rounds.json'
r = json.load(open(RJ, encoding='utf-8'))
R = {x['key']: x for x in r['rounds']}
TY = {'truefalse': 0, 'choice': 1, 'order': 2, 'open': 3}
def tsort(ids):
    return sorted(ids, key=lambda i: (TY.get(Q[i]['type'], 3), Q[i].get('level', 1), ids.index(i)))
log = []
# 〇 示範關 5 題（文字是非、文字選擇、聲音選擇、圖片問答、聲音問答）
old = r['demo']['ids']
r['demo']['ids'] = ['cold-368', 'cold-218', 'ksong-495', 'pic-064-person1', 'ksong-547']
log.append(f'示範關：{old} → {r["demo"]["ids"]}')
# 一 獨立關卡
keep = []
for f in r['freeRounds']:
    k = f['key']
    if k in ('free-coldCchoice1', 'free-coldCchoice2', 'free-hardCchoice1', 'free-safety1', 'free-safety2',
             'free-school1', 'free-school2', 'free-newyear1', 'free-logo1',
             'free-coldCopen1', 'free-coldCopen2', 'free-coldCopen3', 'free-filmchoice1'):
        log.append(f'刪獨立關卡 {k} {f["name"]}'); continue
    if k == 'free-logo2':
        f['ids'] = ['brand-014-brand', 'brand-015-brand', 'brand-020-brand', 'brand-008-brand', 'brand-025-brand',
                    'brand-013-brand', 'brand-016-brand', 'brand-010-brand', 'brand-012-brand', 'brand-017-brand']
        log.append(f'{k} 合併品牌 2 關＋brand-017 → {len(f["ids"])} 題')
    if k == 'free-avengers5':
        f['ids'] = [i for i in f['ids'] if i != 'anime-117']
        log.append(f'{k} 拿掉 anime-117（在 filmChoice1），剩 {len(f["ids"])} 題，新題待老大在編輯頁審')
    keep.append(f)
r['freeRounds'] = keep
# 題目換位（舊有重複、獨立關卡與示範關拿出來的題目放回一般關卡）
SWAP = {  # 關卡: [(拿掉, 放入)]
    'anime2': [('anime-100', 'anime-035')],      # 禰豆子竹筒＝KMY anime-461
    'anime4': [('anime-011', 'anime-102')],      # 水之呼吸＝KMY anime-462
    'anime27': [('anime-421', 'anime-036')],     # 銅鑼燒＝anime5 anime-700
    'anime19': [('anime-415', 'anime-504')],     # 神龍＝anime5 anime-699
    'anime13': [('anime-449', 'anime-511')],     # 皮卡丘電屬性＝anime5 anime-704
    'schoolMix3': [('cold-044', 'cold-322')],    # 月球鐵鎚羽毛＝know10 cold-174；cold-322 從示範關拿出
    'coldMix3': [('cold-067', 'cold-058')],      # 公路編號＝know8 cold-390；cold-058 從獨立關卡拿出
    'coldMix2': [(None, 'cold-057')],            # 補滿 10 題
    'school1': [(None, 'cold-080')],             # 補滿 10 題
    'schoolMix2': [(None, 'cold-284')],          # 補滿 10 題；cold-284 從示範關拿出
}
for k, ops in SWAP.items():
    ids = list(R[k]['ids'])
    for a, b in ops:
        if a: ids[ids.index(a)] = b
        else: ids.append(b)
    R[k]['ids'] = tsort(ids)
    log.append(f'{k} {R[k]["name"]}：{ops} → {len(ids)} 題')
# 二 主標題重複
DESC = {'mClassic1': '老歌一響全場合唱', 'm2000s3': '這些歌陪你長大', 'm2010s2': '你的歌單有它嗎',
        'know10': '腦袋動起來', 'know12': '冷知識別小看'}
alld = {x.get('desc') for x in r['rounds']}
for k, v in DESC.items():
    assert v not in alld, v
    log.append(f'{k} 主標題：{R[k]["desc"]} → {v}'); R[k]['desc'] = v
# 檢查：每題只在一關（記憶考驗除外由畫面另算；這裡全查）
where = {}
for x in r['rounds'] + r['freeRounds'] + [r['demo']]:
    for i in x['ids']: where.setdefault(i, []).append(x['key'])
dup = {i: w for i, w in where.items() if len(w) > 1}
log.append(f'重複出現在多關的題目：{len(dup)} 題 {dup if len(dup) < 30 else ""}')
gr = {}
for g in r['groups']:
    for k in g['rounds']:
        if k != 'demo': gr.setdefault(k, []).append(g['name'])
log.append('跨題組共用關卡：' + str({k: v for k, v in gr.items() if len(v) > 1}))
print('\n'.join(log))
if WRITE:
    json.dump(r, open(RJ, 'w', encoding='utf-8'), ensure_ascii=False, indent=1); open(RJ, 'a').write('\n')
    p = 'bank/ksong.js'; s = open(p, encoding='utf-8').read()
    o = '{"id": "ksong-495", "type": "open",'
    assert s.count(o) == 1
    s = s.replace(o, '{"id": "ksong-495", "type": "choice",')
    o2 = '"answer": "盧廣仲", "note": "〈太陽與地球〉副歌"}'
    assert s.count(o2) == 1
    s = s.replace(o2, '"answer": "盧廣仲", "wrong": ["韋禮安", "林宥嘉", "李榮浩"], "note": "〈太陽與地球〉副歌"}')
    open(p, 'w', encoding='utf-8').write(s)
    print('已寫入 bank/rounds.json、bank/ksong.js')
