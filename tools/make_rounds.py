import json, random, sys
d = json.load(open(sys.argv[1]))
random.seed(20261206)
def lv(q): return q.get('level', 1)
def pick_one_per(qs, keyf, n, prefer=None):
    seen, out = set(), []
    pool = sorted(qs, key=lambda q: (prefer(q) if prefer else 0, random.random()))
    for q in pool:
        k = keyf(q)
        if k in seen: continue
        seen.add(k); out.append(q)
        if len(out) >= n: break
    return out
def spread(qs, n):
    # 依難度比例取 n 題：簡單 8、中等 7、困難 5（不足時用其他難度補）
    want = {1: round(n*0.4), 2: round(n*0.35)}; want[3] = n - want[1] - want[2]
    out = []
    for L in (1, 2, 3):
        out += [q for q in qs if lv(q) == L][:want[L]]
    rest = [q for q in qs if q not in out]
    out += rest[:n-len(out)]
    return out
def order(qs): return sorted(qs, key=lambda q: (lv(q), random.random()))
ids = lambda qs: [q['id'] for q in order(qs)]
R = []
# 看圖類
brand = d['brand']
R.append(('logo', '猜 LOGO', '看標誌猜品牌', '全員作答', '各組把答案寫在紙上，主持人喊「亮」一起公布', {'fixed': 1}, False, brand[:20]))
who = d['who']
R.append(('who', '我是誰', '看圖猜人物', '搶答', '先舉手的組先答，答錯換其他組', {'fixed': 1}, False, spread(pick_one_per(who, lambda q: q.get('element') or q['id'], 40), 20)))
pic = [q for q in d['pic'] if q['play'] in ('猜作品', '猜台詞', '台詞填空')]
R.append(('pic', '看圖猜作品', '看劇照猜作品或台詞', '搶答', '先舉手的組先答，答錯換其他組', {'fixed': 1}, False, spread(pick_one_per(pic, lambda q: q.get('element') or q['id'], 40), 20)))
# 知識類
cold = d['cold']
R.append(('cold', '冷知識', '生活與科學冷知識', '全員作答', '各組同時比出 A／B／C／D（或寫答案），答對的組都加分', {'fixed': 1}, False, spread(cold, 20)))
anime = d['anime'] + [q for q in d['pic'] if q['play'] == '猜招式']
R.append(('anime', '動漫知識王', '動漫角色、招式、惡魔果實', '搶答', '先舉手的組先答，答錯換其他組', {'level': {'1': 1, '2': 1, '3': 2}}, False, anime[:20]))
film = [q for k in d for q in d[k] if k != 'ksong' if set(q['tags']) & {'#周星馳', '#后宮甄嬛傳', '#哈利波特', '#漫威'}]
film = pick_one_per(film, lambda q: q['id'], 40)
R.append(('film', '影視作品', '周星馳、哈利波特、甄嬛傳、漫威', '搶答', '先舉手的組先答，答錯換其他組', {'fixed': 1}, False, film))
# 音樂類：題型打散、同首歌不跨題組
ks = [q for q in d['ksong'] if q['play'] != '倒放猜歌']
jay = [q for q in ks if '#周杰倫' in q['tags']]
other = [q for q in ks if '#周杰倫' not in q['tags']]
songs = {}
for q in other: songs.setdefault(q['group'], []).append(q)
gl = list(songs); random.shuffle(gl)
def music_group(groups, n=20):
    pool = [q for g in groups for q in songs[g]]
    plays = ['猜歌名', '猜歌手', '歌詞填空', '猜主題曲', '空耳猜歌']
    out, used = [], set()
    i = 0
    while len(out) < n and i < 400:
        pl = plays[i % len(plays)]; i += 1
        c = [q for q in pool if q['play'] == pl and q['group'] not in used]
        if not c: continue
        q = random.choice(c); out.append(q); used.add(q['group'])
    for q in pool:
        if len(out) >= n: break
        if q not in out and q['group'] not in used: out.append(q); used.add(q['group'])
    return out
third = len(gl) // 3
M = [music_group(gl[:third]), music_group(gl[third:2*third]), music_group(gl[2*third:])]
names = ['音樂 A', '音樂 B', '音樂 C']
for k, (nm, qs) in enumerate(zip(names, M)):
    R.append((f'music{k+1}', nm, '前奏、歌手、歌詞填空、主題曲、空耳混合', '搶答', '音樂一停就可以舉手搶答；歌詞填空輪流答，答錯其他組可以搶', {'fixed': 1}, True, qs))
jay_out = []
plays = ['猜歌名', '歌詞填空', '空耳猜歌', '猜歌名', '猜主題曲']
pool = jay[:]; random.shuffle(pool)
for pl in plays * 10:
    if len(jay_out) >= 20: break
    c = [q for q in pool if q['play'] == pl and q not in jay_out]
    if c: jay_out.append(c[0])
R.append(('jay', '周杰倫專場', '周杰倫的歌：前奏、歌詞填空、空耳混合', '搶答', '音樂一停就可以舉手搶答；歌詞填空輪流答，答錯其他組可以搶', {'fixed': 1}, True, jay_out))
out = {'說明': '活動題組（2026-12 週末活動）。每組固定題目、依難度由簡單到困難；music: true 的題組排在最後。scoring：fixed＝每題固定分數，level＝依難度給分；penalty＝答錯扣分。由總監維護，tools/build.py 檢查。',
       'rounds': [{'key': k, 'name': n, 'desc': ds, 'mode': m, 'modeText': mt, 'scoring': dict(sc, penalty=0), 'music': mu, 'ids': ids(qs)} for k, n, ds, m, mt, sc, mu, qs in R]}
json.dump(out, open(sys.argv[2], 'w'), ensure_ascii=False, indent=1)
for r in out['rounds']: print(r['key'], r['name'], len(r['ids']))
