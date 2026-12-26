"""依題庫產生 bank/rounds.json（關卡與題組）。用法：python3 -I tools/make_rounds.py <bank.json> bank/rounds.json
bank.json 是從 index.html 匯出的展開後題目（id、play、level、tags、group、element、type、set、setIndex）。
用詞見 docs/名詞定義.md（2026-12-02 老大定案）：
- 關卡＝10 題、有一個共同元素（同主題／同素材／同作答方式）；選擇＝所有人答（type choice），問答＝搶答（type open，含填空）。
- 題組＝示範關＋10 個正式關卡（2026-12-03 老大：示範關不佔正式名額）：示範關、第 1 關冷知識選擇題（warmup）、第 2 關硬知識選擇、第 3 關圖片題、第 4～8 關隨機（main）、第 9～10 關音樂（music）；
  相鄰兩關 topic 不同、type 不同（畫面照 program 排）。
- 同一張圖（element）、同一首歌（group）在所有關卡之間全域只出現一次，所以任意組合都不會撞。
- 系列關卡（2026-12-09 老大決定：唯一來源是 bank/rounds.json 裡 series: true 的段落，bank/series.json 不再讀）：
  重跑時先讀出現有 rounds.json 的系列關卡（key、name、series、type: mixed、song、ids、override），原樣放回（缺的預設欄位補上），
  題號與圖／歌先計入 USED，其他關卡與示範關不會再用到。要改系列關卡請改 bank/rounds.json 的系列段落（編輯頁貼回也是），不要手動留一份在別處。
- 動畫片頭大考驗（animeOP）：題池固定為 OP_POOL，pick 10。
- 題組排法見 make_groups 上方說明（2026-12-03：第 2 關硬知識選擇、第 3 關圖片題固定；每組 1 個系列關卡；取消同作品限制）。
"""
import json, os, random, sys
d = json.load(open(sys.argv[1]))
# 不出是非題（2026-12-01 老大）
d = {k: [q for q in v if q.get('type') != 'truefalse'] for k, v in d.items()}
random.seed(20261206)
N = 10
lv = lambda q: q.get('level', 1)
kind = lambda q: 'choice' if q['type'] == 'choice' else 'open'
el = lambda q: q.get('element') or q.get('group') or q['id']
ALLQ = [q for k in d for q in d[k]]
USED = set()   # 已用的圖／歌（全域唯一）
R = []
# mode 值暫用 build.py 認得的舊值（全員作答＝所有人答）；畫面顯示 modeText
MODE = {'choice': ('所有人答', '選擇題所有人答：各組同時寫下答案（或比出 A／B／C／D），主持人喊「亮」一起公布，答對的組都加分'),
        'open': ('搶答', '問答題搶答：先舉手的組先答，答錯換其他組'),
        'mixed': ('搶答', '選擇題所有人一起答；問答題搶答')}
# 同一場不要同時出的題目（前一題會洩漏答案）→ 放到不同關卡
APART = [('anime-015', 'anime-042'), ('anime-023', 'anime-045'), ('anime-103', 'anime-173'), ('anime-254', 'anime-189'), ('anime-257', 'anime-191'), ('anime-245', 'anime-168'), ('anime-246', 'anime-169'), ('anime-265', 'anime-223'), ('anime-267', 'anime-218'), ('anime-230', 'anime-134'), ('anime-230', 'anime-136'), ('anime-236', 'anime-143'), ('anime-237', 'anime-143'), ('anime-235', 'anime-146'), ('anime-263', 'anime-204'), ('anime-268', 'anime-225'), ('anime-266', 'anime-218'), ('anime-249', 'anime-159'), ('anime-250', 'anime-159'), ('anime-249', 'anime-250'), ('anime-272', 'anime-274'), ('anime-302', 'anime-076')]
BAD = {}
for x, y in APART: BAD.setdefault(x, set()).add(y); BAD.setdefault(y, set()).add(x)

def order(qs):
    return [q['id'] for q in sorted(qs, key=lambda q: (q.get('setIndex', 0), lv(q), random.random()))]

def fresh(qs):
    """去掉已用過的圖／歌，同一張圖／歌只留一題"""
    seen, out = set(), []
    for q in sorted(qs, key=lambda q: random.random()):
        e = el(q)
        if e in USED or e in seen: continue
        seen.add(e); out.append(q)
    return out

def chunks(qs, maxn=99):
    """切成每關 10 題（難度平均分散、避開 APART），不足 10 題的捨棄"""
    qs = sorted(qs, key=lambda q: (lv(q), random.random()))
    n = min(len(qs) // N, maxn)
    if not n: return []
    groups = [[] for _ in range(n)]
    for i, q in enumerate(qs[:n * N * 3]):
        cand = [g for g in groups if len(g) < N and not any(x['id'] in BAD.get(q['id'], ()) for x in g)]
        if not cand: continue
        min(cand, key=len).append(q)
    return [g for g in groups if len(g) == N]

def add(key, name, desc, typ, topic, slot, qs, scoring=None, music=False, extra=None):
    m, mt = MODE[typ]
    r = {'key': key, 'family': key, 'name': name, 'desc': desc, 'mode': m, 'modeText': mt,
         'scoring': dict(scoring or {'fixed': 1}, penalty=0), 'music': music,
         'type': typ, 'topic': topic, 'slot': slot, 'ids': order(qs)}
    if extra: r.update(extra)
    R.append(r)
    USED.update(el(q) for q in qs)

def series(name, base, typ, topic, slot, qs, desc, maxn=99, **kw):
    for i, g in enumerate(chunks(fresh(qs), maxn), 1):
        add(f'{base}{i}', f'{name} {i}' if True else name, desc, typ, topic, slot, g, **kw)

LVS = {'level': {'1': 1, '2': 1, '3': 2}}
HARDS = {'#數理考驗', '#硬知識'}
FILM = {'#哈利波特', '#漫威', '#後宮甄嬛傳', '#周星馳'}
has = lambda q, s: bool(set(q.get('tags', [])) & s)

# ── 系列關卡（沿用現有 bank/rounds.json 的系列段落，2026-12-09 老大決定）：最先放，題號與圖／歌全域保留
OUT = os.path.abspath(sys.argv[2])
QID = {q['id']: q for q in ALLQ}
SERIES_IDS = set()
OLD_SERIES = [x for x in (json.load(open(OUT, encoding='utf-8')).get('rounds', []) if os.path.isfile(OUT) else []) if x.get('series')]
for s in OLD_SERIES:
    r = {'key': s['key'], 'family': s['key'], 'name': s['name'], 'desc': '聽主題曲猜作品，接著 9 題環環相扣',
         'mode': MODE['mixed'][0], 'modeText': MODE['mixed'][1], 'scoring': {'level': {'1': 1, '2': 1, '3': 2}, 'penalty': 0},
         'music': bool(s.get('song')), 'type': 'mixed', 'topic': s['name'].split('：')[-1], 'slot': 'main'}
    r.update(s)
    R.append(r)
    for i in r['ids']:
        SERIES_IDS.add(i)
        USED.add(el(QID[i]) if i in QID else i)

# ── 示範關：涵蓋所有作答方式與素材效果（不計分、不受全域唯一限制，但避開已排進關卡的題）
used_ids = set()
def demo_pick(cond):
    c = [q for q in ALLQ if q['id'] not in used_ids and q['id'] not in SERIES_IDS and el(q) not in USED and not q.get('set') and cond(q)]
    c.sort(key=lambda q: (lv(q), random.random()))
    if c: used_ids.add(c[0]['id']); USED.add(el(c[0]))
    return c[0] if c else None
demo = [demo_pick(lambda q: q['type'] == 'choice' and q.get('play') == '冷知識'),          # 選擇（文字）
        demo_pick(lambda q: q['type'] == 'open' and q.get('play') == '知識問答'),          # 問答（文字）
        demo_pick(lambda q: q['type'] == 'choice' and q.get('imgopt')),   # 圖片選項
        demo_pick(lambda q: q['type'] == 'fill' and q.get('play') == '台詞填空'),          # 填空（文字）
        demo_pick(lambda q: q.get('play') == '猜人物'),                                    # 圖片
        demo_pick(lambda q: q.get('play') in ('猜台詞',)),                                 # 圖片＋填空
        demo_pick(lambda q: q.get('play') == '猜品牌'),                                    # 標誌
        demo_pick(lambda q: q.get('play') == '猜歌名'),                                    # 音樂
        demo_pick(lambda q: q.get('play') == '歌詞填空'),                                  # 音樂＋填空
        demo_pick(lambda q: q.get('play') == '錯棚現場')]                                  # 錯棚現場
demo = [q for q in demo if q]
# ── warmup：冷知識選擇題（第 2 關）
cold = [q for q in d['cold'] if not has(q, HARDS)]
series('冷知識選擇題', 'coldChoice', 'choice', '冷知識', 'warmup', [q for q in cold if kind(q) == 'choice'], '生活裡的「原來如此」，所有人一起答')

# ── main
series('冷知識問答', 'coldOpen', 'open', '冷知識', 'main', [q for q in cold if kind(q) == 'open'], '生活常識搶答')
hard = [q for q in d['cold'] if has(q, HARDS)]
series('硬知識選擇題', 'hardChoice', 'choice', '硬知識', 'main', [q for q in hard if kind(q) == 'choice'], '數學、物理、地理、歷史的真本事', scoring=LVS)
series('硬知識問答', 'hardOpen', 'open', '硬知識', 'main', [q for q in hard if kind(q) == 'open'], '數學、物理、地理、歷史的真本事', scoring=LVS)
series('猜 LOGO', 'logo', 'open', '品牌', 'main', d['brand'], '看標誌猜品牌')
series('我是誰', 'who', 'open', '猜人物', 'main', d['who'], '看圖猜人物（真人與動畫角色）', maxn=3)
pic = [q for q in d['pic'] if q.get('play') in ('猜作品', '猜地點', '猜台詞', '台詞填空')]
series('看圖猜作品', 'pic', 'open', '看圖', 'main', pic, '看劇照猜作品、接台詞')
# 系列關卡（主題曲 × 10 題，題目自己決定作答方式）
sets = {}
for q in ALLQ:
    if q.get('set') and q['id'] not in SERIES_IDS: sets.setdefault(q['set'], []).append(q)
for s in sorted(sets):
    qs = sorted(sets[s], key=lambda q: q.get('setIndex', 0))
    t = next((q.get('tags', []) for q in qs if q.get('tags')), [])
    work = next((x[1:] for x in t if x not in ('#動漫', '#日本', '#主題曲', '#陸劇', '#華語')), s)
    add(f'series{s}', f'系列關卡：{work}', '聽主題曲猜作品，接著 9 題環環相扣', 'mixed', work, 'main', qs, music=True)
# 動畫片頭大考驗（聽片頭曲猜動畫；同作品一題、每次抽 10 題）：題池固定
OP_POOL = ['anime-282', 'anime-283', 'anime-284', 'anime-285', 'anime-286', 'anime-051', 'anime-061', 'anime-069', 'anime-076', 'anime-300', 'anime-301']
op = [QID[i] for i in OP_POOL if i in QID and el(QID[i]) not in USED]
if op:
    add('animeOP', '動畫片頭大考驗', '聽片頭曲，搶答動畫名稱', 'open', '動畫片頭', 'main', op, extra={'pick': N})
# 影視動漫：同作品 10 題以上做成作品關卡，其餘依作答方式
anime = [q for q in d['anime'] + d['pic'] if not q.get('set') and q.get('play') not in ('看片猜作品', '聽片頭曲猜作品') and el(q) not in USED and (q in d['anime'] or has(q, {'#動漫'}))]
anime = [q for q in anime if q['id'] not in {i for r in R for i in r['ids']} | used_ids]
film = [q for q in anime if has(q, FILM)]
anime = [q for q in anime if q not in film]
WN = [0]
for typ, tn in (('choice', '選擇題'), ('open', '問答')):
    pool = [q for q in anime if kind(q) == typ]
    works = {}
    for q in pool:
        w = next((x for x in q.get('tags', []) if x not in ('#動漫', '#日本', '#電影', '#歐美')), None)
        works.setdefault(w, []).append(q)
    for w, qs in sorted(works.items(), key=lambda x: -len(x[1])):
        if w and len(fresh(qs)) >= N:
            WN[0] += 1; series(f'{w[1:]}（{tn}）', f'work{WN[0]}_', typ, w[1:], 'main', qs, f'{w[1:]}：角色、招式、劇情', maxn=2, scoring=LVS)
    rest = [q for q in pool if q['id'] not in {i for r in R for i in r['ids']}]
    series(f'動漫{tn}', f'anime{typ.title()}', typ, '動漫', 'main', rest, '熱門動漫作品：角色、台詞、劇情、招式', scoring=LVS)
for typ, tn in (('choice', '選擇題'), ('open', '問答')):
    series(f'影視作品{tn}', f'film{typ.title()}', typ, '影視', 'main', [q for q in film if kind(q) == typ], '周星馳、哈利波特、甄嬛傳、漫威')

# ── music（第 9～10 關）：同一首歌全域只出一題
ks = [q for q in d['ksong'] if q.get('play') != '倒放猜歌']
def songs(cond):
    return [q for q in ks if cond(q)]
series('主題曲', 'theme', 'open', '主題曲', 'music', songs(lambda q: '#主題曲' in q.get('tags', []) and q['play'] in ('猜主題曲', '猜歌名')), '聽前奏猜歌名或作品', music=True, maxn=2)
series('周杰倫專場', 'jay', 'open', '周杰倫', 'music', songs(lambda q: '#周杰倫' in q.get('tags', []) and q['play'] in ('猜歌名', '歌詞填空', '空耳猜歌')), '周杰倫的歌：前奏、歌詞填空、空耳', music=True, maxn=1)
series('空耳猜歌', 'mondegreen', 'open', '空耳', 'music', songs(lambda q: q['play'] == '空耳猜歌'), '聽空耳歌詞猜原曲', music=True, maxn=1)
series('歌詞填空', 'lyrics', 'open', '歌詞填空', 'music', songs(lambda q: q['play'] == '歌詞填空'), '歌唱到一半停住，接下一句', music=True)
series('猜歌名', 'songName', 'open', '猜歌名', 'music', songs(lambda q: q['play'] == '猜歌名'), '聽前奏猜歌名', music=True)
series('猜歌手', 'singer', 'open', '猜歌手', 'music', songs(lambda q: q['play'] == '猜歌手'), '聽歌猜歌手', music=True)

DEMO = {'key': 'demo', 'family': 'demo', 'name': '示範關', 'desc': '先熟悉各種作答方式與畫面，不計分', 'mode': '搶答', 'modeText': '示範用，不計分',
        'scoring': {'fixed': 0, 'penalty': 0}, 'music': False, 'demo': True, 'type': 'mixed', 'topic': '示範', 'slot': 'demo', 'ids': [q['id'] for q in demo]}
# ── 題組（老大 2026-12-02：開場從預先排好的題組中選一個）：依 program 排 5 組，相鄰兩關 topic、type 不同，主要關卡盡量不重複
TAGS = json.load(open(os.path.join(os.path.dirname(os.path.abspath(sys.argv[2])), 'tags.json'), encoding='utf-8'))
WORK_TAGS = set(TAGS['groups'].get('作品', [])) - {'#劇場版'}
WORKS = {r['key']: {t for i in r['ids'] if i in QID for t in QID[i].get('tags', []) if t in WORK_TAGS} for r in R}
# 排法（2026-12-03 老大定案）：示範關 → 第 1 關冷知識選擇（warmup）→ 第 2 關硬知識選擇（固定）→ 第 3 關圖片題（我是誰或猜 LOGO）
# → 第 4～8 關隨機 → 第 9～10 關音樂；每個題組一定有 1 個系列關卡（各系列輪流，不重複）；不再限制同作品同場。
POS = ['warmup', 'hard', 'image'] + ['main'] * 5 + ['music'] * 2
CHASE = 6   # F-20 追分關：題組第 6 關（示範關不算）
ALL_ANSWER = ('choice', 'truefalse', 'order')   # 所有人一起回答的作答方式（老大 12-26：「限定用所有人一起回答的题型」）
def make_groups(n=5):
    by = {k: [r for r in R if r['slot'] == k] for k in ('warmup', 'main', 'music')}
    by['hard'] = [r for r in by['main'] if r['key'].startswith('hardChoice')]
    by['image'] = [r for r in by['main'] if r['key'].startswith(('who', 'logo'))]
    use = {r['key']: 0 for r in R}
    cat = lambda r: '動漫' if r.get('series') or r['key'].startswith(('anime', 'work', 'series')) else r['topic']
    def fits(prev, r, pos):
        if r['topic'] == prev['topic']: return False
        if pos == 'hard': return True                                        # 第 1、2 關都是選擇題：老大指定的固定順序
        if prev['slot'] == 'music' and r['slot'] == 'music': return True   # 音樂關卡都是搶答，最後兩關只要求主題不同
        return r['type'] != prev['type'] or 'mixed' in (r['type'], prev['type'])
    groups = []
    for gi in range(n):
        best, best_got = None, -1
        for _ in range(3000):
            seq = [DEMO]
            for pi, pos in enumerate(POS):
                has_series = any(x.get('series') for x in seq)
                c = [r for r in by[pos] if r not in seq and fits(seq[-1], r, pos)
                     and not (r.get('series') and (has_series or use[r['key']]))]   # 一場剛好 1 個系列關卡，各系列不重複
                if pi + 1 == CHASE:   # 追分關（老大 12-26）：只放所有人一起答的題型，不放系列關卡
                    c = [r for r in c if r['type'] in ALL_ANSWER and not r.get('series')]
                if not c: break
                cats = [cat(x) for x in seq]
                # 系列關卡與動畫片頭大考驗：還沒排進任何題組的優先（每個至少出現一次）
                feat = lambda r: (r.get('series') or r['key'] == 'animeOP') and not use[r['key']]
                score = lambda r: (0 if feat(r) else cats.count(cat(r)), use[r['key']], random.random())
                c.sort(key=score)
                seq.append(c[min(int(random.expovariate(1.5)), len(c) - 1)] if _ else c[0])   # 第一次照分數最好的排，之後偶爾換次佳的，避免卡死
            if len(seq) == len(POS) + 1 and any(x.get('series') for x in seq):
                got = sum(1 for x in seq if (x.get('series') or x['key'] == 'animeOP') and not use[x['key']])
                if best is None or got > best_got: best, best_got = seq, got
                left = sum(1 for r in R if (r.get('series') or r['key'] == 'animeOP') and not use[r['key']])
                if _ > 400 and best_got >= min(2, left): break   # 多試幾次，挑放進最多「還沒排過的系列／片頭大考驗」的排法（一場 1 系列＋片頭大考驗，所以目標 2）
        if not best: continue
        for r in best[1:]: use[r['key']] += 1
        names = [r['name'] for r in best[2:9]]
        groups.append({'key': f'g{len(groups) + 1:02d}', 'name': f'題組 {len(groups) + 1}', 'desc': '、'.join(x.split(' ')[0] for x in names[:4]) + '…',
                       'rounds': [r['key'] for r in best], 'chase': CHASE})   # F-20：第 6 關（示範關不算）啟動追分，老大 12-18；12-26 起只放所有人一起答的關卡
    return groups
GROUPS = make_groups()
out = {'說明': '關卡與題組（docs/名詞定義.md）。每個 round 是一個關卡（10 題，type：choice＝所有人答、open＝搶答、mixed＝系列關卡依題目）；slot 決定能排在題組的哪一段；groups 是預先排好的題組（一場活動＝示範關＋10 個正式關卡，開場選一個）；program 是題組的固定排法（沒有 groups 時當自動排的備援），相鄰兩關 topic、type 不同。同一張圖、同一首歌在所有關卡之間只出現一次。由 tools/make_rounds.py 產生，命題員維護，tools/build.py 檢查。',
       'program': {'slots': ['demo', 'warmup', 'main', 'main', 'main', 'main', 'main', 'main', 'main', 'music', 'music'], 'adjacentDiff': ['topic', 'type']},
       'groups': GROUPS, 'demo': DEMO, 'rounds': R}
json.dump(out, open(sys.argv[2], 'w'), ensure_ascii=False, indent=1)
for r in R: print(r['slot'], r['type'], r['key'], r['name'], len(r['ids']))
for g in GROUPS: print(g['key'], [next((r['name'] for r in R if r['key'] == k), k) for k in g['rounds']])
print('demo', [(q['id'], q['type'], q.get('play')) for q in demo])
