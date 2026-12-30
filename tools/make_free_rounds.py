"""產生「各類型關卡」用的獨立關卡，寫進 bank/rounds.json 的 freeRounds（不動 rounds、groups、demo）。
用法：python3 -I tools/make_free_rounds.py <bank.json> bank/rounds.json
bank.json 的匯出方式同 tools/make_rounds.py（node tools/dump_bank.js）。
規則（2026-12-04 老大定案）：
- 獨立關卡與題組完全分開；每關固定 10 題（2026-12-09 老大定案，原本 10～15 題）。一個系列的題數不是 10 的倍數時，多出來的題目不編入獨立關卡（仍在題庫裡，之後補題可湊成新關）。
- 同一個系列（family，例如「猜歌名」）的所有關卡，每個素材（題目、同一張圖、同一首歌的片段）只出現一次；不同系列之間可以重複。
- K 歌之王：去重單位是「片段」（題目）；同一關內盡量不放同一首歌的兩個片段；周杰倫專場（猜歌名、歌詞填空、空耳，不含猜歌手）用到的片段，其他 K 歌系列也可以再用。
- 畫面：「各類型關卡」按類型（topic）列出，按下後隨機玩一個還沒玩過的關卡（浮誇舞台師負責）。
"""
import json, os, random, sys

# 2026-12-30 停用（老大卡片「照計畫全部做（建議）」，去重複計畫第 12 項）：獨立關卡改成手動維護，重跑會產生和一般關卡重複的題目，違反唯一原則（名詞定義）。
if "--force" not in sys.argv:
    sys.exit("make_free_rounds.py 已停用（2026-12-30 唯一原則）：獨立關卡請直接改 bank/rounds.json 的 freeRounds")
sys.argv = [a for a in sys.argv if a != "--force"]

d = json.load(open(sys.argv[1]))
d = {k: [q for q in v if q.get('type') != 'truefalse'] for k, v in d.items()}
RJ = sys.argv[2]
data = json.load(open(RJ, encoding='utf-8'))
random.seed(20261204)
MIN, MAX = 10, 10
lv = lambda q: q.get('level', 1)
kind = lambda q: 'choice' if q['type'] == 'choice' else 'open'
el = lambda q: q.get('element') or q.get('group') or q['id']
has = lambda q, s: bool(set(q.get('tags', [])) & s)
ALLQ = [q for k in d for q in d[k]]
QID = {q['id']: q for q in ALLQ}

# 系列關卡（bank/rounds.json 裡 series: true 的段落，唯一來源）專用的題目不放進一般關卡
SERIES_IDS = set()
if os.path.isfile(RJ):
    for _r in json.load(open(RJ, encoding='utf-8')).get('rounds', []):
        if isinstance(_r, dict) and _r.get('series'):
            SERIES_IDS.update(_r.get('ids', []))

# 同一場不要同時出的題目（前一題會洩漏答案）→ 同一關內不放在一起（與 make_rounds.py 同步）
APART = [('anime-015', 'anime-042'), ('anime-023', 'anime-045'), ('anime-103', 'anime-173'), ('anime-254', 'anime-189'), ('anime-257', 'anime-191'), ('anime-245', 'anime-168'), ('anime-246', 'anime-169'), ('anime-265', 'anime-223'), ('anime-267', 'anime-218'), ('anime-230', 'anime-134'), ('anime-230', 'anime-136'), ('anime-236', 'anime-143'), ('anime-237', 'anime-143'), ('anime-235', 'anime-146'), ('anime-263', 'anime-204'), ('anime-268', 'anime-225'), ('anime-266', 'anime-218'), ('anime-249', 'anime-159'), ('anime-250', 'anime-159'), ('anime-249', 'anime-250'), ('anime-272', 'anime-274'), ('anime-302', 'anime-076')]
BAD = {}
for x, y in APART:
    BAD.setdefault(x, set()).add(y); BAD.setdefault(y, set()).add(x)

MODE = {'choice': ('所有人答', '選擇題所有人答：各組同時寫下答案（或比出 A／B／C／D），主持人喊「亮」一起公布，答對的組都加分'),
        'open': ('搶答', '問答題搶答：先舉手的組先答，答錯換其他組')}
LVS = {'level': {'1': 1, '2': 1, '3': 2}}
HARDS = {'#數理考驗', '#硬知識'}
FILM = {'#哈利波特', '#漫威', '#後宮甄嬛傳', '#周星馳'}

FREE = []


def dedupe(qs):
    """同一系列內，同一素材（圖／歌的片段以題目為單位）只留一題；K 歌之王以片段（題目）為單位，不去重"""
    seen, out = set(), []
    for q in sorted(qs, key=lambda q: random.random()):
        e = q['id'] if q['id'].startswith('ksong') else el(q)
        if e in seen: continue
        seen.add(e); out.append(q)
    return out


def split(qs):
    """切成每關 10～15 題；多出來的平均分給各關；同一關內避開同一首歌（group）與 APART"""
    n = len(qs)
    r = n // MIN
    if not r: return []
    if n > r * MAX:                       # 固定 10 題：多出來的題目不編入獨立關卡
        qs = sorted(qs, key=lambda q: random.random())[:r * MAX]; n = r * MAX
    caps = [n // r + (1 if i < n % r else 0) for i in range(r)]
    rounds = [[] for _ in range(r)]
    for q in sorted(qs, key=lambda q: (lv(q), random.random())):
        g = q.get('group') if q['id'].startswith('ksong') else None
        cand = [i for i in range(r) if len(rounds[i]) < caps[i]
                and not any(x['id'] in BAD.get(q['id'], ()) or (g and x.get('group') == g) for x in rounds[i])]
        if not cand:
            cand = [i for i in range(r) if len(rounds[i]) < caps[i]]   # 實在避不開就放寬（同一首歌的兩個片段）
        i = min(cand, key=lambda i: (len(rounds[i]) / caps[i], random.random()))
        rounds[i].append(q)
    return rounds


def family(base, name, typ, topic, qs, desc, scoring=None, music=False, dd=True):
    qs = dedupe(qs) if dd else list(qs)
    for i, g in enumerate(split(qs), 1):
        m, mt = MODE[typ]
        FREE.append({'key': f'free-{base}{i}', 'family': f'free-{base}', 'name': f'{name} {i}', 'desc': desc, 'mode': m, 'modeText': mt,
                     'scoring': dict(scoring or {'fixed': 1}, penalty=0), 'music': music, 'type': typ, 'topic': topic, 'free': True,
                     'ids': [q['id'] for q in sorted(g, key=lambda q: (lv(q), random.random()))]})


# ── K 歌之王
ks = [q for q in d['ksong'] if q.get('play') != '倒放猜歌']
JAY_PLAYS = ('猜歌名', '歌詞填空', '空耳猜歌')
family('jay', '周杰倫專場', 'open', '周杰倫', [q for q in ks if has(q, {'#周杰倫'}) and q['play'] in JAY_PLAYS], '周杰倫的歌：前奏、歌詞填空、空耳', music=True, dd=False)
family('songName', '猜歌名', 'open', '猜歌名', [q for q in ks if q['play'] == '猜歌名'], '聽前奏或片段猜歌名', music=True, dd=False)
family('singer', '猜歌手', 'open', '猜歌手', [q for q in ks if q['play'] == '猜歌手'], '聽歌猜歌手', music=True, dd=False)
family('lyrics', '歌詞填空', 'open', '歌詞填空', [q for q in ks if q['play'] == '歌詞填空'], '歌唱到一半停住，接下一句', music=True, dd=False)
family('theme', '猜主題曲', 'open', '主題曲', [q for q in ks if q['play'] == '猜主題曲'], '聽前奏猜作品', music=True, dd=False)
family('mondegreen', '空耳猜歌', 'open', '空耳', [q for q in ks if q['play'] == '空耳猜歌'], '聽空耳歌詞猜原曲', music=True, dd=False)

# ── 冷知識、硬知識
cold = [q for q in d['cold'] if not has(q, HARDS)]
hard = [q for q in d['cold'] if has(q, HARDS)]
for typ, tn in (('choice', '選擇題'), ('open', '問答')):
    family(f'coldC{typ}', f'冷知識{tn}', typ, '冷知識', [q for q in cold if kind(q) == typ], '生活裡的「原來如此」')
    family(f'hardC{typ}', f'硬知識{tn}', typ, '硬知識', [q for q in hard if kind(q) == typ], '數學、物理、地理、歷史的真本事', scoring=LVS)

# ── 圖片題
family('logo', '猜 LOGO', 'open', '品牌', d['brand'], '看標誌猜品牌')
family('who', '我是誰', 'open', '猜人物', [q for q in d['who'] if q.get('play') == '猜人物'], '看圖猜人物（真人與動畫角色）')
family('pic', '看圖猜作品', 'open', '看圖', [q for q in d['pic'] if q.get('play') in ('猜作品', '猜地點', '猜台詞', '台詞填空')], '看劇照猜作品、接台詞')

# ── 動漫、影視（不含系列關卡與主題曲／片頭題）
pool = [q for q in d['anime'] if not q.get('set') and q['id'] not in SERIES_IDS and q.get('play') not in ('看片猜作品', '聽片頭曲猜作品', '猜主題曲')]
film = [q for q in pool if has(q, FILM)]
anime = [q for q in pool if q not in film]
for typ, tn in (('choice', '選擇題'), ('open', '問答')):
    p = [q for q in anime if kind(q) == typ]
    works = {}
    for q in p:
        w = next((x for x in q.get('tags', []) if x not in ('#動漫', '#日本', '#電影', '#歐美')), None)
        works.setdefault(w, []).append(q)
    taken = set()
    for w, qs in sorted(works.items(), key=lambda x: -len(x[1])):
        if w and len(qs) >= MIN:
            family(f'work{w[1:]}{typ}', f'{w[1:]}（{tn}）', typ, w[1:], qs, f'{w[1:]}：角色、招式、劇情', scoring=LVS)
            taken.update(q['id'] for q in qs)
    family(f'anime{typ}', f'動漫{tn}', typ, '動漫', [q for q in p if q['id'] not in taken], '熱門動漫作品：角色、台詞、劇情、招式', scoring=LVS)
    family(f'film{typ}', f'影視作品{tn}', typ, '影視', [q for q in film if kind(q) == typ], '周星馳、哈利波特、甄嬛傳、漫威')

# ── 自查：題號存在、同系列不重複、每關固定 10 題
fam = {}
for r in FREE:
    assert MIN <= len(r['ids']) <= MAX, (r['key'], len(r['ids']))
    for i in r['ids']:
        assert i in QID, i
        e = i if i.startswith('ksong') else el(QID[i])
        assert (r['family'], e) not in fam, (r['family'], e)
        fam[(r['family'], e)] = r['key']
data['freeRounds'] = FREE
data['說明'] = data['說明'].split(' freeRounds：')[0] + ' freeRounds：各類型關卡用的獨立關卡（與題組分開，每關固定 10 題，同一系列內素材不重複，由 tools/make_free_rounds.py 產生）。'
json.dump(data, open(RJ, 'w'), ensure_ascii=False, indent=1)
cnt = {}
for r in FREE:
    cnt.setdefault(r['family'], []).append(len(r['ids']))
for f, v in cnt.items(): print(f, len(v), '關', v)
print('合計', len(FREE), '關')
