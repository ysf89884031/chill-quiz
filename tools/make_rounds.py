"""依題庫產生 bank/rounds.json（週末活動題組）。用法：python3 -I tools/make_rounds.py <bank.json> bank/rounds.json
bank.json 是從 index.html 匯出的展開後題目（id、play、level、tags、group、element、type）。"""
import json, random, sys
d = json.load(open(sys.argv[1]))
# 老大 2026-12-01：不出是非題（遊戲效果不佳），題組一律排除 truefalse
d = {k: [q for q in v if q.get('type') != 'truefalse' and not q.get('set')] for k, v in d.items()}  # 素材題組／系列專題另外排
random.seed(20261206)
lv = lambda q: q.get('level', 1)
def order(qs):
    by = {}
    music = all(q.get('group', '').startswith('ksong') for q in qs)
    for q in qs: by.setdefault(('set', q['set']) if q.get('set') else (q.get('play') if music else q.get('type')), []).append(q)
    avg = {k: sum(lv(q) for q in v) / len(v) for k, v in by.items()}
    seq = sorted(by, key=lambda k: (avg[k], -len(by[k])))
    return [q['id'] for k in seq for q in sorted(by[k], key=lambda q: (q.get('setIndex', 0), lv(q), random.random()))]
def one_per(qs, keyf):
    seen, out = set(), []
    for q in sorted(qs, key=lambda q: random.random()):
        k = keyf(q)
        if k not in seen: seen.add(k); out.append(q)
    return out
def spread(qs, n=20):
    want = {1: 8, 2: 7, 3: 5}; out = []
    for L in (1, 2, 3): out += [q for q in qs if lv(q) == L][:want[L]]
    out += [q for q in qs if q not in out][:n - len(out)]
    return out[:n]
el = lambda q: q.get('element') or q['id']
HARD = '#數理考驗'
R = []
FAM = {'animeA': 'anime', 'animeB': 'anime', 'musicA': 'music', 'musicB': 'music', 'theme': 'music', 'jay': 'music'}
def add(key, name, desc, mode, modeText, scoring, music, qs):
    R.append({'key': key, 'family': FAM.get(key, key), 'name': name, 'desc': desc, 'mode': mode, 'modeText': modeText, 'scoring': dict(scoring, penalty=0), 'music': music, 'ids': order(qs)})
GRAB = '先舉手的組先答，答錯換其他組'
ALL = '各組同時寫下答案（或比出 A／B／C／D），主持人喊「亮」一起公布，答對的組都加分'
ALL_OPEN = '各組同時寫下答案，主持人喊「亮」一起公布，答對的組都加分'
MUS = '音樂一停就可以舉手搶答；歌詞填空輪流答，答錯其他組可以搶'
# 圖片
add('logo', '猜 LOGO', '看標誌猜品牌', '全員作答', ALL_OPEN, {'fixed': 1}, False, d['brand'][:20])
who_pick = spread(one_per(d['who'], el))
add('who', '我是誰', '看圖猜人物（真人與動畫角色）', '搶答', GRAB, {'fixed': 1}, False, who_pick)
# 同一張素材卡（同一張圖）只出現在一個題組
USED_EL = {el(q) for q in who_pick}
# 動漫 A／B
anime_img = [q for q in d['pic'] if '#動漫' in q['tags'] and q['play'] in ('猜作品', '猜台詞', '猜招式', '台詞填空')]
anime_img = one_per([q for q in anime_img if el(q) not in USED_EL], el)
anime_all = [q for q in d['anime'] if q.get('play') != '猜動畫'] + anime_img
anime_all = [q for q in anime_all if not (set(q['tags']) & {'#哈利波特', '#漫威', '#后宮甄嬛傳', '#周星馳'})]
A = [q for q in anime_all if '#航海王' in q['tags'] or q['play'] == '猜招式' or '#動漫必殺技大考驗' in q['tags']]
B = [q for q in anime_all if q not in A]
while len(A) > 20 and len(B) < 20:
    B.append(A.pop())
# 同一場不要同時出的題目（前一題會洩漏答案）
APART = [('anime-015', 'anime-042'), ('anime-023', 'anime-045'), ('anime-103', 'anime-173'), ('anime-254', 'anime-189'), ('anime-257', 'anime-191'), ('anime-245', 'anime-168'), ('anime-246', 'anime-169'), ('anime-265', 'anime-223'), ('anime-267', 'anime-218'), ('anime-230', 'anime-134'), ('anime-230', 'anime-136'), ('anime-236', 'anime-143'), ('anime-237', 'anime-143'), ('anime-235', 'anime-146'), ('anime-263', 'anime-204'), ('anime-268', 'anime-225'), ('anime-266', 'anime-218'), ('anime-249', 'anime-159'), ('anime-250', 'anime-159'), ('anime-249', 'anime-250'), ('anime-272', 'anime-274')]
for x, y in APART:
    for L1, L2 in ((A, B), (B, A)):
        ids = [q['id'] for q in L1]
        if x in ids and y in ids:
            q = next(q for q in L1 if q['id'] == y); L1.remove(q); L2.append(q)
add('animeA', '動漫 A', '熱血動漫：能力與招式', '搶答', GRAB, {'level': {'1': 1, '2': 1, '3': 2}}, False, spread(A))
add('animeB', '動漫 B', '熱門動漫作品：角色、台詞、劇情', '搶答', GRAB, {'level': {'1': 1, '2': 1, '3': 2}}, False, spread(B))
# 知識
HARDS = {'#數理考驗', '#硬知識'}
cold = [q for q in d['cold'] if not HARDS & set(q['tags'])]
hard = [q for q in d['cold'] if HARDS & set(q['tags'])]
add('cold', '冷知識', '生活裡的「原來如此」', '全員作答', ALL, {'fixed': 1}, False, spread(cold))
add('hard', '硬知識', '數學、物理、地理、歷史的真本事', '搶答', GRAB, {'level': {'1': 1, '2': 1, '3': 2}}, False, spread(hard))
# 影視（備用）
USED_EL |= {el(q) for r in R for i in r['ids'] for k in d for q in d[k] if q['id'] == i and q.get('element')}
film = [q for k in d if k != 'ksong' for q in d[k] if set(q['tags']) & {'#周星馳', '#后宮甄嬛傳', '#哈利波特', '#漫威'} and el(q) not in USED_EL]
add('film', '影視作品', '周星馳、哈利波特、甄嬛傳、漫威', '搶答', GRAB, {'fixed': 1}, False, spread(one_per(film, el), 40))
# 猜動畫（docs/猜動畫.md）：全部搶答、同作品（group）一場一題、每次抽 10 題；有題目才產生
guess = [q for k in d for q in d[k] if q.get('play') == '猜動畫']
if guess:
    add('guessAnime', '猜動畫', '看截圖、聽旁白或 OP，搶答動畫名稱', '搶答', GRAB, {'fixed': 1}, False, one_per(guess, lambda q: q.get('group') or q['id']))
    R[-1]['pick'] = 10
# 音樂
ks = [q for q in d['ksong'] if q['play'] != '倒放猜歌']
songs = {}
for q in ks: songs.setdefault(q['group'], []).append(q)
theme_groups = [g for g, qs in songs.items() if any('#主題曲' in q['tags'] for q in qs)]
theme = []
for g in theme_groups:
    qs = songs[g]
    t = [q for q in qs if q['play'] == '猜主題曲'] or [q for q in qs if q['play'] == '猜歌名']
    if t: theme.append(random.choice(t))
# 同一首歌在一個題組只出 1 題
add('theme', '主題曲', '聽前奏猜歌名或作品：華語、英文、動漫影視', '搶答', MUS, {'fixed': 1}, True, theme[:20])
jay = [q for q in ks if '#周杰倫' in q['tags'] and q['play'] in ('猜歌名', '歌詞填空', '空耳猜歌')]
jay_groups = {q['group'] for q in jay}
jay_pick = []
for i, g in enumerate(sorted(jay_groups)):
    pl = ['猜歌名', '歌詞填空', '空耳猜歌'][i % 3]
    c = [q for q in jay if q['group'] == g and q['play'] == pl] or [q for q in jay if q['group'] == g]
    jay_pick.append(random.choice(c))
add('jay', '周杰倫專場', '周杰倫的歌：前奏、歌詞填空、空耳', '搶答', MUS, {'fixed': 1}, True, jay_pick[:20])
used = set(theme_groups) | jay_groups
rest = {g: qs for g, qs in songs.items() if g not in used}
mond = [q for g, qs in rest.items() for q in qs if q['play'] == '空耳猜歌']
mond = one_per(mond, lambda q: q['group'])
random.shuffle(mond)
others = [g for g in rest if g not in {q['group'] for q in mond}]
random.shuffle(others)
def music(mq, gs):
    out = list(mq); plays = ['猜歌名', '猜歌手', '歌詞填空']; i = 0
    for g in gs:
        if len(out) >= 20: break
        pl = plays[i % 3]; i += 1
        c = [q for q in rest[g] if q['play'] == pl] or [q for q in rest[g] if q['play'] in plays]
        if c: out.append(random.choice(c))
    return out
half = len(mond) // 2
add('musicA', '音樂 A', '空耳＋前奏、歌手、歌詞填空混合', '搶答', MUS, {'fixed': 1}, True, music(mond[:half], others[::2]))
add('musicB', '音樂 B', '空耳＋前奏、歌手、歌詞填空混合', '搶答', MUS, {'fixed': 1}, True, music(mond[half:], others[1::2]))
used_ids = {i for r in R for i in r['ids']}
Q_ALL = {q['id']: q for k in d for q in d[k]}
gk = lambda q: q.get('group') or el(q)
used_els = {gk(Q_ALL[i]) for i in used_ids if i in Q_ALL}
def demo_pick(cond):
    c = [q for k in d for q in d[k] if q['id'] not in used_ids and gk(q) not in used_els and cond(q)]
    c.sort(key=lambda q: (lv(q), random.random()))
    if c: used_els.add(gk(c[0]))
    return c[0] if c else None
demo = [demo_pick(lambda q: q['type'] == 'choice' and q.get('play') == '冷知識'),
        demo_pick(lambda q: q['type'] == 'open' and q.get('play') == '知識問答'),
        demo_pick(lambda q: q['type'] == 'fill' and q.get('play') != '歌詞填空'),
        demo_pick(lambda q: q.get('play') == '歌詞填空'),
        demo_pick(lambda q: q.get('play') == '猜歌名')]
demo = [q for q in demo if q]
DEMO = {'key': 'demo', 'family': 'demo', 'name': '示範題', 'desc': '先熟悉各種答題方式，不計分', 'mode': '搶答', 'modeText': '示範用，不計分', 'scoring': {'fixed': 0, 'penalty': 0}, 'music': False, 'demo': True, 'ids': [q['id'] for q in demo]}
out = {'說明': '活動題組。同一題組內同一種答題方式（type）排在一起、段內由易到難；family 相同的題組隨機選擇時只會抽一個；demo 是開場示範題（不計分）。每組固定題目、依難度由簡單到困難；music: true 的排在最後（壓軸）。scoring：fixed＝每題固定分數，level＝依難度給分；penalty＝答錯扣分。由 tools/make_rounds.py 產生，總監維護，tools/build.py 檢查。', 'demo': DEMO, 'rounds': R}
json.dump(out, open(sys.argv[2], 'w'), ensure_ascii=False, indent=1)
for r in R: print(r['key'], r['family'], r['name'], len(r['ids']))
print('demo', [(q['id'], q['type'], q.get('play')) for q in demo])
