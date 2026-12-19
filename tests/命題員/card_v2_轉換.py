# 素材卡改版（12-23 上線）：把 bank/pic.js、brand.js、who.js 的卡轉成「出題卡」，anime.js 的圖改用素材編號。
# 依據 inbox/產出/2026-12-19_中二命題員_出題資料格式/方案.md。只在分支 card-v2-quiz 跑一次。
import json, re, sys
DROP = ['image', 'answerImage', 'imgType', 'regions', 'fxBoxes', 'repair', 'name', 'hideWork', 'answerTextBox']
SHOW = {'放大拉遠': '放大縮小', '滑動': '放大縮小', '遮罩': '馬賽克', '轉向': '馬賽克', '馬賽克': '馬賽克', '放大縮小': '放大縮小', '全圖': '全圖'}
LEAK = {'pic-007': '台標', 'pic-008': '字幕', 'pic-019': '作品名', 'pic-061': '浮水印'}

def load(f):
    s = open(f).read(); a = s.index('[', s.index('/*BANK*/')); b = s.rindex(']') + 1
    return s, a, b, json.loads(s[a:b])

def dump(f, s, a, b, items):
    body = '[\n' + ',\n'.join('  ' + json.dumps(x, ensure_ascii=False) for x in items) + '\n]'
    open(f, 'w').write(s[:a] + body + s[b:])

image2mid = {}
for f in ['bank/pic.js', 'bank/brand.js', 'bank/who.js']:
    s, a, b, items = load(f)
    out = []
    for c in items:
        image2mid[c['image']] = c['mid']
        c = {k: v for k, v in c.items() if k not in DROP}
        for p in c.get('people', []):
            p.pop('region', None); p.pop('pos', None)
        sh = {}
        for ask, lst in (c.get('shows') or {}).items():
            new = []
            for x in lst:
                y = '全圖' if (ask == '猜台詞' and x == '遮罩') else SHOW[x]
                if y not in new: new.append(y)
            sh[ask] = new
        if 'shows' in c: c['shows'] = sh
        if c['id'] in LEAK:
            c['status'] = 'off'
            c['note'] = (c.get('note', '') + '；' if c.get('note') else '') + f"2026-12-23 素材卡改版：圖上{LEAK[c['id']]}會洩題、還沒修好，素材標不採用，出題卡先停用（修好後由老大決定恢復）"
        if c['id'] == 'pic-008' and len(c.get('people', [])) > 1:
            c['people'] = c['people'][:1]  # 主體＝大師兄（第 1 位），題號 pic-008-person1 不變
        c = {'id': c['id'], 'mid': c['mid'], **{k: v for k, v in c.items() if k not in ('id', 'mid')}}
        out.append(c)
    dump(f, s, a, b, out)

def fix_media(o):
    if isinstance(o, dict) and 'image' in o and isinstance(o['image'], str) and o['image'] in image2mid:
        m = image2mid[o.pop('image')]; o.pop('imageMid', None)
        return {'mid': m, **o}
    return o

s, a, b, items = load('bank/anime.js')
n = 0
for q in items:
    for k in ('question', 'answer'):
        if isinstance(q.get(k), dict) and 'image' in q[k]:
            q[k] = fix_media(q[k]); n += 1
    if isinstance(q.get('wrong'), list):
        new = []
        for w in q['wrong']:
            if isinstance(w, dict) and 'image' in w: n += 1
            new.append(fix_media(w))
        q['wrong'] = new
left = [q['id'] for q in items if '"image"' in json.dumps(q)]
dump('bank/anime.js', s, a, b, items)
print('anime.js 換成 mid：', n, '處；還有 image 的題目：', left)

# rounds.json 只換題號字串，不重排檔案（三個題號只出現在 who1、free-who1、free-who4）
t = open('bank/rounds.json').read()
REP = {'"pic-061-person1"': ('"pic-060-person1"', 2), '"pic-019-person1"': ('"pic-065-person1"', 2), '"pic-008-person1"': ('"pic-060-person1"', 1)}
for old, (new, cnt) in REP.items():
    assert t.count(old) == cnt, old
    t = t.replace(old, new)
open('bank/rounds.json', 'w').write(t)
R = json.loads(t)
for sec in ('rounds', 'freeRounds'):
    for r in R[sec]:
        assert len(set(r['ids'])) == len(r['ids']), r['key']
print('rounds.json 替補完成')
