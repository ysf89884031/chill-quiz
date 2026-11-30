"""K 歌之王：每次更新歌曲後執行，自動整理歌詞填空並依規則重算難度。

用法：python3 -I tools/song_rules.py        （改寫 bank/ksong.js、bank/songs.json，印出變更）

1. 歌詞填空的空格（［ ］）裡有標點時拆出來：［甲，乙］→［甲］，［乙］；空格前後的標點移到空格外。
   答案＝各空格用「、」串起來。songs.json 片段裡的歌詞（[ ]）也一起整理。
2. 難度（level 1 簡單／2 中等／3 困難），熱門程度看 songs.json 的 pop（熱門／冷門，沒有寫＝熱門）：
   - 起點：熱門 1、普通 1、冷門 2
   - 段落：中間片段 +1（前奏、副歌不加）；普通的前奏也 +1
   - 歌詞填空：依空格總字數 1～3 字＝1、4～5 字＝2、6 字以上＝3（英文看單字數 1～2／3～4／5 以上）；冷門再 +1
   - 最高 3
"""
import json
import re

PUNCT = '，、。！？；：,.!?;:…「」『』（）()—～~ 　'
CH = re.compile(r'[\w]')


def split_blanks(text, open_='［', close='］'):
    """把空格裡的標點拆出來，回傳整理後的文字與各空格內容"""
    o, c = re.escape(open_), re.escape(close)

    def fix(m):
        inner = m.group(1)
        # 英文空格：保留字與字之間的空白和撇號（I'm），只拆中文標點與逗號句號
        pu = PUNCT.replace(' ', '') if re.search('[A-Za-z]', inner) else PUNCT
        lead = re.match('^[' + re.escape(pu + ' ') + ']*', inner).group(0)
        tail = re.search('[' + re.escape(pu + ' ') + ']*$', inner).group(0)
        core = inner[len(lead):len(inner) - len(tail)] if tail else inner[len(lead):]
        parts = [lead.strip()] + re.split('([' + re.escape(pu) + ']+)', core) + [tail.strip()]
        out = []
        for p in parts:
            if not p:
                continue
            out.append(p if re.fullmatch('[' + re.escape(pu) + ']+', p) else open_ + p.strip() + close)
        return ''.join(out)
    text = re.sub(o + '([^' + c + ']+)' + c, fix, text)
    return text, re.findall(o + '([^' + c + ']+)' + c, text)


def level_of(q, pop):
    note = q.get('note', '')
    base = 2 if pop == '冷門' else 1
    if q.get('template') == 'J':
        if re.search('[A-Za-z]', q['answer']):  # 英文：看單字數 1～2／3～4／5 以上
            n = len(re.findall(r"[A-Za-z0-9']+", q['answer']))
            lv = 1 if n <= 2 else 2 if n <= 4 else 3
        else:
            n = len(CH.findall(q['answer']))
            lv = 1 if n <= 3 else 2 if n <= 5 else 3
        if pop == '冷門':
            lv += 1
    else:
        # 熱門：中間片段 +1；普通：前奏、中間片段都 +1；冷門：中間片段 +1
        part = q.get('part') or ('中間' if '中間片段' in note else '前奏' if '前奏' in note else '副歌')
        lv = base + (1 if part == '中間' or (pop == '普通' and part == '前奏') else 0)
    return min(3, lv)


def main():
    p = 'bank/ksong.js'
    src = open(p, encoding='utf-8').read()
    head, rest = src.rsplit('/*BANK*/', 1)
    body, tail = rest.split('/*END*/', 1)
    qs = json.loads(body)
    sj = json.load(open('bank/songs.json', encoding='utf-8'))
    pop = {v['group']: v.get('pop') or '熱門' for v in sj['items'].values()}
    changes = []
    for q in qs:
        if q.get('template') == 'J':
            ly, blanks = split_blanks(q['lyrics'])
            ans = '、'.join(blanks)
            if ly != q['lyrics'] or ans != q['answer']:
                changes.append(f"{q['id']} 拆標點：{q['lyrics']} → {ly}")
                q['lyrics'], q['answer'] = ly, ans
        lv = level_of(q, pop.get(q.get('group'), '熱門'))
        if lv != q.get('level'):
            changes.append(f"{q['id']} 難度 {q.get('level')} → {lv}（{q['play']}）")
            q['level'] = lv
    for v in sj['items'].values():
        for s in v.get('segments', []):
            if s.get('lyrics'):
                s['lyrics'] = split_blanks(s['lyrics'], '[', ']')[0]
    open(p, 'w', encoding='utf-8').write(head + '/*BANK*/[\n' + ',\n'.join('  ' + json.dumps(q, ensure_ascii=False) for q in qs) + '\n]/*END*/' + tail)
    json.dump(sj, open('bank/songs.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('\n'.join(changes) or '沒有變更')
    print(f'共 {len(changes)} 項變更')


if __name__ == '__main__':
    main()
