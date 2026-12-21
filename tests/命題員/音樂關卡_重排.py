"""音樂關卡重排（中二命題員 V10，2026-12-21 老大定案）：移除舊音樂關卡，依歌名排新關卡，每關固定 10 題、不抽題。
用法：python3 -I tests/命題員/音樂關卡_重排.py
"""
import json, re
src = open('bank/ksong.js', encoding='utf-8').read()
qs = json.loads(src.rsplit('/*BANK*/', 1)[1].split('/*END*/', 1)[0])
music = {m['mid']: m for m in json.load(open('bank/music.json', encoding='utf-8'))}
by_title = {}
for q in qs:
    if q.get('status') != 'off' and q.get('mid'):
        by_title[music[q['mid']]['title']] = q
def dec(t):
    m = re.match(r'(\d{4})', music[by_title[t]['mid']]['year'] or '')
    return int(m.group(1)) // 10 * 10 if m else 0
def mix(*decades):  # 年代輪流排，再依難度（穩定排序）
    out, ls = [], [list(d) for d in decades]
    while any(ls):
        for l in ls:
            if l: out.append(l.pop(0))
    return sorted(out, key=lambda t: by_title[t]['level'])
TOPIC = {'猜歌手': '猜歌手', '猜歌名': '猜歌名', '歌詞填空': '歌詞填空', '空耳': '空耳'}
R = [
 ('zhSinger1', '華語猜歌手 1', '聽歌猜歌手（90、2000、2010 年後華語）', '猜歌手', mix(['挪威的森林','後來','吻別','朋友'], ['痴心絕對','洋蔥','我相信'], ['那些你很冒險的夢','因為愛','起風了'])),
 ('zhSinger2', '華語猜歌手 2', '聽歌猜歌手（90、2000、2010 年後華語）', '猜歌手', mix(['心太軟','愛如潮水','紅蜻蜓','冰雨'], ['沒有如果','曖昧','死了都要愛'], ['從前說','醜八怪','倒數'])),
 ('zhSinger3', '華語猜歌手 3', '聽歌猜歌手（90、2000、2010 年後華語）', '猜歌手', mix(['我是一隻小小鳥','大海','鴨子'], ['說謊','Super Star','如果你也聽說'], ['星空','太陽與地球','是什麼讓我遇見這樣的你','青春修煉手冊'])),
 ('zhSongName1', '華語猜歌名 1', '聽歌猜歌名（90、2000、2010 年後華語）', '猜歌名', mix(['特別的愛給特別的你','忘情水'], ['童話','心願便利貼','小酒窩','流星雨','曲終人散'], ['聽見下雨的聲音','愛情的大壞蛋','給我一個理由忘記'])),
 ('zhSongName2', '華語猜歌名 2', '聽歌猜歌名（90、2000、2010 年後華語）', '猜歌名', mix(['把悲傷留給自己','月亮惹的禍'], ['小情歌','突然好想你','遇見','練習','妳是我的花朵'], ['手心的薔薇','愛人錯過','如願'])),
 ('zhLyrics1', '華語歌詞填空 1', '聽歌填出空格的歌詞（90、2000、2010 年後華語）', '歌詞填空', mix(['聽海','一千個傷心的理由','傷心太平洋'], ['無樂不作','不想懂得','Lydia','淚橋'], ['離開我的依賴','派對動物','有點甜'])),
 ('zhMondegreen1', '華語空耳 1', '看空耳歌詞猜歌（2000、2010 年後華語）', '空耳', mix(['下一個天亮','眼底星空','黑色柳丁','大眠','騎士精神','小宇','唯一'], ['入陣曲','慢慢喜歡你','浪漫血液'])),
 ('classic1', '經典老歌', '台語金曲與 80 年代經典（先猜歌手、再猜歌名）', '經典老歌', ['一場遊戲一場夢','大約在冬季','酒後的心聲','Billie Jean'] + sorted(['愛拚才會贏','青蘋果樂園','歡喜就好','家後','愛情恰恰','明天會更好'], key=dec)),
 ('western1', '西洋流行', '聽歌猜歌名或歌手（英文歌）', '西洋流行', mix(['I Want It That Way','Love Story','Beauty and a Beat','Let It Go'], ['Shape of You','Believer','Perfect'], ['Soda Pop','Die With A Smile','Beautiful Things'])),
 ('zhTheme1', '華語影視主題曲', '聽主題曲猜作品（年代打亂）', '主題曲', ['那些年','當','小幸運','我難過','想見你想見你想見你','彩虹的微笑','如果可以','缺口','還是會','幸福在歌唱']),
]
r = json.load(open('bank/rounds.json', encoding='utf-8'))
old_music = [x['key'] for x in r['rounds'] if x.get('music') and not x.get('series')]
r['rounds'] = [x for x in r['rounds'] if x['key'] not in old_music]
r['freeRounds'] = [x for x in r['freeRounds'] if not x.get('music')]
used = set()
for key, name, desc, topic, titles in R:
    assert len(titles) == 10, (key, len(titles))
    ids = [by_title[t]['id'] for t in titles]
    assert not used & set(ids), key
    used |= set(ids)
    r['rounds'].append({'key': key, 'family': key, 'name': name, 'desc': desc, 'mode': '搶答', 'modeText': '問答題搶答：先舉手的組先答，答錯換其他組',
                        'scoring': {'fixed': 1, 'penalty': 0}, 'music': True, 'type': 'open', 'topic': topic, 'slot': 'music', 'ids': ids})
SLOT = {'g01': ['zhLyrics1', 'zhSongName1'], 'g02': ['zhTheme1', 'zhSinger1'], 'g03': ['zhMondegreen1', 'zhSongName2'],
        'g04': ['zhSinger2', 'classic1'], 'g05': ['western1', 'zhSinger3']}
for g in r['groups']:
    g['rounds'] = [k for k in g['rounds'] if k not in old_music] + SLOT[g['key']]
json.dump(r, open('bank/rounds.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('移除', old_music, '新增', [x[0] for x in R])
