"""音樂一歌一題轉換（中二命題員 V10，2026-12-21，老大 12-21 定案「一歌一題、舊題多的刪除、題號不重用」）。

用法：python3 -I tests/命題員/一歌一題_轉換.py [--dry]
- 來源：bank/music.json（已核准、不是系列背景的歌；M-0211 紅蓮華已是 anime-343，不出）。
- 每首歌照 play 出 1 題；片段秒數照 music.json，從 inbox 原檔用 tools/cut.py 剪到 assets/audio/ksong/<sid>.mp3。
- 舊題（bank/ksong.js，用 bank/songs.json 的 group 對應）：同一首歌、同玩法的舊題留 1 題沿用題號（內容重做）；
  未審查的歌各留 1 題改 status off（等素材控核准後重做）；其他舊題刪除（題號不重用）。
- 印出：新題號與歌曲對照（給 rounds.json 用）、刪除題號數、沒人引用的舊音檔。
"""
import json
import os
import re
import subprocess
import sys

DRY = '--dry' in sys.argv
PLAY = {'猜歌名': '猜歌名', '猜歌手': '猜歌手', '猜作品': '猜主題曲', '歌詞填空': '歌詞填空', '空耳': '空耳猜歌'}
ASK = {'猜歌名': '這是哪一首歌？', '猜歌手': '這首歌是誰唱的？', '猜主題曲': '這是哪部作品的主題曲？', '歌詞填空': '空格裡唱的是什麼？'}
PARTNAME = {'前奏': '前奏', '副歌': '副歌', '中間': '中間片段', '主歌': '主歌', '整首': '整首'}
TAI = {'愛拚才會贏', '酒後的心聲', '歡喜就好', '男人情女人心', '家後', '愛情恰恰', '追追追', '我問天', '落雨聲'}
JP_WORK = {'哆啦A夢', '龍貓', '鬼滅之刃', '咒術迴戰', '鏈鋸人', '一拳超人', '忍者哈特利'}
ZH_LATIN = {'5566', '5566 & K ONE', 'F4', 'A-Lin', 'S.H.E', 'TFBOYS', 'en', 'F.I.R.飛兒樂團'}
SKIP = {'M-0211'}


def load_bank(path):
    src = open(path, encoding='utf-8').read()
    head, rest = src.rsplit('/*BANK*/', 1)
    body, tail = rest.split('/*END*/', 1)
    return head, json.loads(body), tail


def decade(year):
    m = re.match(r'(\d{4})', year or '')
    if not m:
        return None
    y = int(m.group(1)) // 10 * 10
    return f'#{y % 100}年代' if y < 2000 else f'#{y}年代'


def lang(m):
    if m['title'] in TAI:
        return '#台語'
    if m['work'] in JP_WORK:
        return '#日文'
    if m['singer'] not in ZH_LATIN and not re.search(r'[\u4e00-\u9fff]', m['singer'] or ''):
        return '#英文'
    return '#華語'


def singers(s):
    return [x.strip() for x in re.split(r' & |、', s or '') if x.strip()]


def blanks(lyrics):
    """[ ] 換成全形，空格內有逗號頓號就拆成兩格；回傳（歌詞, 各空格）"""
    def fix(mt):
        parts = [p.strip() for p in re.split(r'[，、,]', mt.group(1)) if p.strip()]
        return '，'.join(f'［{p}］' for p in parts)
    t = re.sub(r'[\[［]([^\]］]+)[\]］]', fix, lyrics)
    return t, re.findall(r'［([^］]+)］', t)


def fill_level(bs):
    n = sum(len(re.findall(r'[A-Za-z]+', b)) if re.search('[A-Za-z]', b) else len(re.sub(r'\W', '', b)) for b in bs)
    if any(re.search('[A-Za-z]', b) for b in bs):
        return 1 if n <= 2 else 2 if n <= 4 else 3
    return 1 if n <= 3 else 2 if n <= 5 else 3


def cut(m, seg):
    out = f"assets/audio/ksong/{seg['sid']}.mp3"
    if DRY:
        pad = min(1.0, seg['start'])
        return out, {'start': round(pad, 2), 'end': round(pad + seg['end'] - seg['start'], 2)}
    r = subprocess.run([sys.executable, '-I', 'tools/cut.py', m['audio'], str(seg['start']), str(seg['end']), out],
                       capture_output=True, text=True, check=True)
    return out, json.loads(r.stdout.strip().splitlines()[-1])


def main():
    music = json.load(open('bank/music.json', encoding='utf-8'))
    songs = json.load(open('bank/songs.json', encoding='utf-8'))['items']
    head, old, tail = load_bank('bank/ksong.js')
    by_group = {}
    for q in old:
        by_group.setdefault(q['group'], []).append(q)
    next_n = max(int(q['id'].split('-')[1]) for q in old) + 1
    keep, made, report, used_old = [], [], [], set()

    for m in music:
        if m['play'] in ('', None, '系列背景') or m['mid'] in SKIP or m['state'] == '不採用':
            continue
        g = (songs.get(m['audio']) or {}).get('group')
        olds = sorted(by_group.get(g, []), key=lambda q: (q.get('status') == 'off', q['id']))
        play = PLAY[m['play']]
        if m['state'] != '已核准':   # 未審查：留 1 題舊題停用，等核准再重做
            same = [q for q in olds if q['play'] == play] or olds
            if same:
                q = dict(same[0]); q['status'] = 'off'
                q['note'] = (q.get('note') or '') + '（2026-12-21 一歌一題：素材未審查，先停用）'
                keep.append(q); used_old.add(q['id'])
            continue
        segs = m['segments']
        if play == '空耳猜歌':
            qs = next(s for s in segs if s.get('mondegreen'))
        elif play == '歌詞填空':
            qs = next(s for s in segs if s.get('lyrics') and s.get('pause'))
        else:
            qs = next((s for s in segs if s['role'] == '題目'), None) or next(s for s in segs if s['role'] == '素材')
        ans = next((s for s in segs if s['role'] == '答案'), None) if play in ('猜歌名', '猜歌手', '猜主題曲') else None
        same = [q for q in olds if q['play'] == play and q['id'] not in used_old]
        qid = same[0]['id'] if same else f'ksong-{next_n:03d}'
        if not same:
            next_n += 1
        used_old.add(qid)
        old_tags = same[0]['tags'] if same else []
        dec = decade(m['year'])
        tags = [dec] if dec else []
        tags += [lang(m)] + ['#' + s for s in singers(m['singer'])]
        if m['work']:
            tags += ['#' + m['work']]
        if play == '猜主題曲':
            tags += ['#主題曲']
        tags += [t for t in old_tags if not re.match(r'#\d+年代$', t) or not dec]
        tags = list(dict.fromkeys(tags))
        song = f"{m['singer']}〈{m['title']}〉" if m['singer'] else f"〈{m['title']}〉"
        part = PARTNAME.get(qs['part'], qs['part'])
        audio, t = cut(m, qs)
        q = {'id': qid, 'type': 'open', 'level': 1 if qs['part'] in ('前奏', '副歌') else 2, 'domain': '音樂', 'play': play,
             'group': g or f"ksong-{m['mid']}", 'mid': m['mid'], 'tags': tags}
        if play == '空耳猜歌':
            q.update({'template': 'D', 'part': qs['part'], 'title': '這是哪一首歌的空耳？', 'question': qs['mondegreen'],
                      'answer': {'audio': audio, 'start': t['start'], 'end': t['end'], 'text': song},
                      'note': f"原詞：{qs['original']}" if qs.get('original') else part})
            q['level'] = 2
        elif play == '歌詞填空':
            lyr, bs = blanks(qs['lyrics'])
            pause = round(qs['pause'] - qs['start'] + t['start'], 2)
            q.update({'template': 'J', 'question': {'audio': audio, 'start': t['start'], 'end': t['end'], 'text': ASK[play]},
                      'lyrics': lyr, 'pause': pause, 'answer': '、'.join(bs), 'note': f'{song}{part}'})
            q['level'] = fill_level(bs)
        else:
            q['question'] = {'audio': audio, 'start': t['start'], 'end': t['end'], 'text': ASK[play]}
            text = {'猜歌名': song, '猜歌手': m['singer'], '猜主題曲': f"《{m['work']}》"}[play]
            if ans:
                a_audio, at = cut(m, ans)
                q['answer'] = {'audio': a_audio, 'start': at['start'], 'end': at['end'], 'text': text}
            else:
                q['answer'] = text
            q['note'] = part if play == '猜歌名' else f'{song}{part}' if play == '猜主題曲' else f"〈{m['title']}〉{part}"
        made.append(q)
        report.append((m['mid'], qid, m['title'], play, '沿用' if same else '新'))

    new = sorted(keep + made, key=lambda q: int(q['id'].split('-')[1]))
    deleted = [q['id'] for q in old if q['id'] not in used_old]
    referenced = set()
    for q in new:
        for k in ('question', 'answer'):
            v = q.get(k)
            if isinstance(v, dict) and v.get('audio'):
                referenced.add(v['audio'])
    other = ''
    for root in ('bank', 'js'):
        for fn in os.listdir(root):
            if fn != 'ksong.js' and fn.endswith(('.js', '.json')) and fn != 'songs.json':
                other += open(os.path.join(root, fn), encoding='utf-8').read()
    stale = [f'assets/audio/ksong/{f}' for f in sorted(os.listdir('assets/audio/ksong'))
             if f'assets/audio/ksong/{f}' not in referenced and f not in other]
    json.dump({'map': report, 'deleted': deleted, 'stale_audio': stale}, open('/tmp/claude-0/s/789359191029/scratchpad/convert_report.json', 'w'), ensure_ascii=False, indent=1)
    print(f'新題 {sum(1 for r in report if r[4] == "新")}、沿用 {sum(1 for r in report if r[4] == "沿用")}、未審停用 {len(keep)}、刪除 {len(deleted)}、沒人用的舊音檔 {len(stale)}')
    if DRY:
        return
    body = ',\n'.join('  ' + json.dumps(q, ensure_ascii=False) for q in new)
    open('bank/ksong.js', 'w', encoding='utf-8').write(head + '/*BANK*/[\n' + body + '\n]/*END*/' + tail)
    for f in stale:
        os.remove(f)


if __name__ == '__main__':
    main()
