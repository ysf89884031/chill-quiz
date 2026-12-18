#!/usr/bin/env python3
"""CHILL 益智問答：檢查與打包工具

用法（在儲存庫根目錄執行）：
  python3 tools/build.py            檢查題庫 → 更新字型 → 更新版本號與離線清單
  python3 tools/build.py --check    只檢查題庫，不修改任何檔案
  python3 tools/build.py --no-fonts 不更新字型（沒有網路時使用）

每次修改題庫、主題或程式後都要執行一次，再 commit。
"""
import glob
import subprocess
import hashlib
import json
import os
import re
import sys
import urllib.parse
import urllib.request
try:
    from PIL import Image
except ImportError:
    Image = None
from datetime import datetime, timezone, timedelta

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROOT)
TW = timezone(timedelta(hours=8))
UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36'

errors, warnings = [], []


def read(p):
    with open(p, encoding='utf-8') as f:
        return f.read()


def write(p, s):
    os.makedirs(os.path.dirname(p) or '.', exist_ok=True)
    with open(p, 'w', encoding='utf-8', newline='\n') as f:
        f.write(s)


def extract(path, start, end='/*END*/'):
    s = read(path)
    m = re.search(re.escape(start) + r'(\s*[\[{].*?)' + re.escape(end), s, re.S)
    if not m:
        errors.append(f'{path}：找不到 {start} … {end} 標記')
        return None
    try:
        return json.loads(m.group(1))
    except json.JSONDecodeError as e:
        errors.append(f'{path}：JSON 格式錯誤（第 {e.lineno} 行附近：{e.msg}）。常見原因：最後一筆後面多了逗號、用了單引號。')
        return None


# ---------------------------------------------------------------- 檢查
TYPES = sorted(os.path.splitext(os.path.basename(p))[0] for p in glob.glob('js/types/*.js'))
COLOR_KEYS = ['bg1', 'bg2', 'glow', 'accent', 'ice', 'text', 'muted', 'card', 'cardLine', 'correct', 'wrong']


def check_media(where, path):
    if path and not os.path.isfile(path):
        errors.append(f'{where}：找不到檔案 {path}')


DOMAINS = ['生活', '科學自然', '人文歷史', '語文', '社會財經', '品牌', '影視動漫', '音樂', '運動']
PLAYS = {'圖片': ['猜人物', '猜作品', '猜台詞', '台詞填空', '猜招式', '猜品牌', '猜物品', '猜地點', '自訂提問', '猜LOGO', '真假LOGO', '局部特寫', '童年照', '觀察題', '找不同'], '歌曲／聲音': ['猜歌名', '猜歌手', '歌詞填空', '空耳猜歌', '倒放猜歌', '猜主題曲', '聽音效'], '影片': ['看片猜作品', '猜劇情', '靜音猜台詞', '廣告猜品牌'], '文字': ['錯棚現場', '冷知識', '是非快問', '知識問答', '成語填空', '腦筋急轉彎', '猜燈謎', '數字估算', '排序'], '動畫': ['猜梗出處', '猜情境']}
PLAY_LIST = [x for v in PLAYS.values() for x in v]
MEDIA_KEYS = ('image', 'video', 'audio', 'anim')


def check_block(where, b, label):
    """內容區塊：文字，或 {"image"/"video"/"audio"/"anim": 路徑, "text": …, "start": 秒, "end": 秒}"""
    if isinstance(b, str):
        if not b.strip():
            errors.append(f'{where}：{label} 不能是空白')
        return
    if not isinstance(b, dict):
        errors.append(f'{where}：{label} 要是文字或 {{"image": …}} 這類區塊')
        return
    kinds = [k for k in MEDIA_KEYS if k in b]
    if not kinds and not str(b.get('text', '')).strip():
        errors.append(f'{where}：{label} 沒有內容（需要 text 或 image／video／audio／anim）')
    if len(kinds) > 1:
        errors.append(f'{where}：{label} 一個區塊只能放一種媒體（目前有 {"、".join(kinds)}）')
    for k in kinds:
        check_media(where, b[k])
    for k in ('start', 'end'):
        if k in b and not isinstance(b[k], (int, float)):
            errors.append(f'{where}：{label} 的 {k} 要是秒數')
    if 'muted' in b and not isinstance(b['muted'], bool):
        errors.append(f'{where}：{label} 的 muted 只能是 true 或 false')
    extra = set()
    if label == 'question' and 'imageMid' in b:
        # 過渡寫法（2026-12-17）：題目插圖來自哪張素材卡；F-15 長期寫法是 question.images:[{mid,…}]
        extra.add('imageMid')
        m = b['imageMid']
        if 'image' not in b:
            errors.append(f'{where}：question 有 imageMid 時要同時有 image')
        if not (isinstance(m, str) and re.fullmatch(r'M-[0-9]{4}', m)):
            errors.append(f'{where}：question 的 imageMid 格式要是 M-0001 這種（四位半形數字）')
        else:
            PENDING_MID.append((where, m))   # 素材卡可能還沒載入，全部載完再確認存在
    unknown = set(b) - set(MEDIA_KEYS) - {'text', 'start', 'end', 'muted'} - extra
    if unknown:
        errors.append(f'{where}：{label} 有不認得的欄位 {", ".join(sorted(unknown))}')


def check_reveal(where, q):
    """公布時播的揭曉影片：選擇／是非題用 reveal，問答題的 answer 是另一支影片（浮誇舞台師 2026-12-02）"""
    r = q.get('reveal')
    if r is not None:
        if not isinstance(r, dict) or not r.get('video'):
            errors.append(f'{where}：reveal 要是 {{"video": 路徑, "start": 秒, "end": 秒}}，video 必填'); return
        unknown = set(r) - {'video', 'start', 'end', 'text'}
        if unknown:
            errors.append(f'{where}：reveal 有不認得的欄位 {", ".join(sorted(unknown))}')
        check_media(where, r['video'])
        seg_check(where, r, 'reveal')
    a, qb = q.get('answer'), q.get('question')
    if isinstance(a, dict) and a.get('video'):
        qv = qb.get('video') if isinstance(qb, dict) else None
        if a['video'] != qv:
            if not str(a.get('text', '')).strip():
                errors.append(f'{where}：answer 是另一支影片時要有 text（公布時顯示的答案文字）')
            seg_check(where, a, 'answer')


def seg_check(where, b, label):
    st, en = b.get('start', 0), b.get('end')
    if en is not None:
        if not (isinstance(st, (int, float)) and isinstance(en, (int, float)) and en > st):
            errors.append(f'{where}：{label} 的 end 要大於 start')
        elif en - st > 30:
            warnings.append(f'{where}：{label} 影片片段 {en - st:.0f} 秒，建議 30 秒內')


def check_choice(where, q):
    check_block(where, q.get('answer'), 'answer')
    wrong = q.get('wrong')
    if not isinstance(wrong, list) or not wrong:
        errors.append(f'{where}：wrong 需要至少 1 個錯誤選項')
        return
    for i, w in enumerate(wrong):
        check_block(where, w, f'wrong 第 {i + 1} 個')
    texts = [json.dumps(x, ensure_ascii=False, sort_keys=True) for x in [q.get('answer')] + wrong]
    if len(set(texts)) != len(texts):
        errors.append(f'{where}：正解和錯誤選項有重複')


def check_truefalse(where, q):
    if not isinstance(q.get('answer'), bool):
        errors.append(f'{where}：是非題的 answer 要填 true（對）或 false（錯）')


EFFECTS = ('zoom', 'pan', 'mosaic', 'silhouette', 'swap', 'rotate', 'mosaic-rotate', 'tiles')


def check_mixup(where, q):
    """錯棚現場：question.text 裡錯詞寫成［錯詞|正確詞|出處作品］（docs/錯棚現場.md）"""
    b = q.get('question') if isinstance(q.get('question'), dict) else {}
    if not b.get('image'):
        errors.append(f'{where}：錯棚現場的 question 一定要有 image（主角作品圖）')
    text = str(b.get('text', '') if b else q.get('question', ''))
    if text.count('［') != text.count('］') or re.search(r'［[^］]*［|］[^［]*］', text):
        errors.append(f'{where}：錯棚現場的［ ］沒有成對'); return
    groups = re.findall(r'［([^］]*)］', text)
    if not groups:
        errors.append(f'{where}：錯棚現場至少要有 1 組［錯詞|正確詞|出處作品］'); return
    for g in groups:
        parts = g.split('|')
        if len(parts) != 3 or not all(x.strip() for x in parts):
            errors.append(f'{where}：錯棚現場「［{g}］」要剛好 3 段：錯詞|正確詞|出處作品')
        elif parts[0].strip() == parts[1].strip():
            errors.append(f'{where}：錯棚現場「［{g}］」錯詞不能等於正確詞')
    plain = re.sub(r'［([^|］]*)\|[^］]*］', r'\1', text)
    if len(re.sub(r'\s', '', plain)) > 55:
        warnings.append(f'{where}：錯棚現場句子 {len(re.sub(r"\s", "", plain))} 字，建議 50 字內（超過 55 字投影會太擠）')
    n = len(groups)
    want = 1 if n <= 2 else 2 if n <= 4 else 3  # 老大：簡單換 2、普通換 3、困難換 5
    if q.get('level') not in (None, want):
        warnings.append(f'{where}：錯棚現場換了 {n} 個詞，建議難度 {want}（現在 {q.get("level")}）')


def check_open(where, q):
    if q.get('play') == '錯棚現場':
        check_mixup(where, q)
        if q.get('answer') is None:
            return
    check_block(where, q.get('answer'), 'answer')
    if q.get('effect') not in (None,) + EFFECTS:
        errors.append(f'{where}：effect 只能是 {"、".join(EFFECTS)}')
    tb = q.get('answerTextBox')
    if tb is not None and not (isinstance(tb, list) and len(tb) == 4 and all(isinstance(v, (int, float)) and 0 <= v <= 100 for v in tb)):
        errors.append(f'{where}：answerTextBox 要是 [左, 上, 寬, 高]，數字 0～100')
    es = q.get('effects')
    if es is not None and not (isinstance(es, list) and es and all(e in EFFECTS for e in es)):
        errors.append(f'{where}：effects 要是效果清單，例如 ["mosaic", "rotate"]，可用 {"、".join(EFFECTS)}')
    if q.get('template') == 'J':
        b = q.get('question') if isinstance(q.get('question'), dict) else {}
        if not b.get('audio'):
            errors.append(f'{where}：歌詞填空（版型 J）的 question 要有 audio')
        if not re.search(r'［[^］]+］', str(q.get('lyrics', ''))):
            errors.append(f'{where}：歌詞填空要有 lyrics，要考的字用［ ］框起來')
        for blank in re.findall(r'［([^］]+)］', str(q.get('lyrics', ''))):
            if re.search(r'[，、。！？；：,.!?;:…「」『』（）()]', blank):
                errors.append(f'{where}：歌詞填空的空格「{blank}」裡有標點，請先執行 python3 -I tools/song_rules.py')
        pz = q.get('pause')
        if not isinstance(pz, (int, float)) or not (float(b.get('start', 0)) < pz < float(b.get('end', 1e9))):
            errors.append(f'{where}：歌詞填空要有 pause（暫停點秒數），要在 start 和 end 之間')
    f = q.get('focus')
    if f is not None and not (isinstance(f, list) and len(f) == 2 and all(isinstance(v, (int, float)) and 0 <= v <= 100 for v in f)):
        errors.append(f'{where}：focus 要是 [x, y]，數字 0～100')


def check_fill(where, q):
    if q.get('segments'):
        return
    text = q.get('question') if isinstance(q.get('question'), str) else (q.get('question') or {}).get('text', '')
    if not re.search(r'\{[^}]+\}', str(text)):
        errors.append(f'{where}：填空題要用 {{大括號}} 標出空格')


CHECKERS = {'choice': check_choice, 'truefalse': check_truefalse, 'open': check_open, 'fill': check_fill}
TEMPLATES = {'choice': 'ABC', 'open': 'DEGHJ', 'fill': 'F', 'truefalse': 'I'}


# 圖片題規格：提問方式 × 展示方式（和 js/core.js 的 Q.ASKS、Q.SHOWS 相同）
SHOWS = {'馬賽克': 'mosaic', '滑動': 'pan', '遮罩': 'tiles', '放大拉遠': 'zoom', '轉向': 'rotate'}
ASKS = {'猜人物': (2, ['放大拉遠', '馬賽克', '遮罩'], None), '猜作品': (1, ['滑動', '馬賽克'], None),
        '猜台詞': (2, ['遮罩'], ['遮罩', '馬賽克', '滑動']), '猜招式': (2, ['放大拉遠', '馬賽克'], None),
        '猜品牌': (1, ['馬賽克', '轉向'], None), '猜物品': (2, ['放大拉遠'], None), '猜地點': (2, ['滑動', '馬賽克'], None)}
ELEMENT_KEYS = {'bleed', 'cutout', 'tips', 'id', 'domain', 'tags', 'image', 'regions', 'work', 'workNote', 'people', 'quote', 'move', 'hideWork', 'levels', 'status', 'note',
                'shows', 'brand', 'brandAsk', 'brandNote', 'logo', 'answerImage', 'answerTextBox', 'item', 'itemAsk', 'itemNote', 'place', 'placeAsk', 'placeNote', 'imgType', 'fxBoxes', 'asksCustom', 'repair', 'mid', 'name'}
IMG_TYPES = ['標誌', '真人', '動畫人物', '動畫場景']  # 前三種是照片類（單一提問方式），動畫場景可以多種
REGION_KINDS = ['人物', '主體', '字幕', '作品名', '浮水印', '台標', '標誌', '文字區']
HIDE_KINDS = ['字幕', '作品名', '浮水印', '台標', '標誌']
PUNCT = r'[，。！？、；：…—\s,.!?「」『』（）()]'


def split_quote(text):
    return [{'t': m.group(1), 'p': m.group(2)} for m in re.finditer(r'([^，。！？、；：…—\s,.!?]+)([，。！？、；：…—\s,.!?]*)', text)]


def quote_len(t):
    return len(re.sub(PUNCT, '', t or ''))


def union_box(boxes):
    if not boxes:
        return None
    x1, y1 = min(b[0] for b in boxes), min(b[1] for b in boxes)
    x2, y2 = max(b[0] + b[2] for b in boxes), max(b[1] + b[3] for b in boxes)
    return [x1, y1, x2 - x1, y2 - y1]


def subject_box(regions):
    main = [r for r in regions if r.get('kind') == '主體']
    return main[0]['box'] if main else union_box([r['box'] for r in regions if r.get('kind') == '人物'])


def asks_of(el):
    has = {'猜人物': bool(el.get('people')), '猜作品': bool(el.get('work')) and not el.get('hideWork'), '猜台詞': bool(el.get('quote')),
           '猜招式': bool(el.get('move')), '猜品牌': bool(el.get('brand')), '猜物品': bool(el.get('item')), '猜地點': bool(el.get('place'))}
    return [a for a in ASKS if has[a]]


CUSTOM_SHOWS = ['馬賽克', '遮罩']  # 自訂提問預設展示方式（js/core.js 同步）


def shows_of(el, ask):
    s = (el.get('shows') or {}).get(ask)
    if ask not in ASKS:  # 自訂提問（asksCustom 的 name）
        return [x for x in (s if isinstance(s, list) else CUSTOM_SHOWS) if x in SHOWS]
    s = ASKS[ask][1] if not isinstance(s, list) else s
    only = ASKS[ask][2] or list(SHOWS)
    return [x for x in s if x in only]


def expand_element(el):
    """和 js/core.js 的 Q.expandElement 相同：素材卡依「提問方式 × 展示方式」展開成題目"""
    out = []
    regions = el.get('regions', [])
    box_of = lambda name: next((r['box'] for r in regions if r.get('name') == name), None)
    subject = subject_box(regions)
    work = f"《{el['work']}》" if el.get('work') else ''
    join = lambda *a: '　'.join(x for x in a if x)
    img = lambda text: {'image': el['image'], 'text': text}
    fx = lambda ask: [SHOWS[x] for x in shows_of(el, ask)]

    def base(suffix, play, ask=None):
        return {'id': f"{el['id']}-{suffix}", 'group': el['id'], 'generated': True, 'play': play,
                'level': (el.get('levels') or {}).get(play) or ASKS[ask or play][0], 'domain': el.get('domain'),
                'tags': el.get('tags', []), 'status': el.get('status', 'on'), 'regions': regions}

    def opn(suffix, ask, text, answer, **extra):
        effects = fx(ask)
        if effects:
            out.append(dict(base(suffix, ask), type='open', question=img(text), answer=answer, effects=effects, **extra))
    asks = asks_of(el)
    if '猜作品' in asks:
        opn('work', '猜作品', '這是哪部作品？', el['work'], note=el.get('workNote', ''), focusBox=subject)
    if '猜人物' in asks:
        for i, pp in enumerate(el.get('people', [])):
            ask = pp.get('ask') or (f"畫面{pp['pos']}的角色是誰？" if pp.get('pos') else '這個角色是誰？')
            opn(f'person{i + 1}', '猜人物', ask, pp.get('name', ''), note=join(work, pp.get('note')), focusBox=box_of(pp.get('region') or pp.get('name')) or subject,
                **({'fxAsk': {'zoom': '這個角色是誰？', 'pan': '這個角色是誰？', 'rotate': f"畫面轉正後，{pp['pos']}的角色是誰？"}} if pp.get('pos') and not pp.get('ask') else {}))
    if '猜台詞' in asks:
        qt = el['quote']
        effects = ['mask' if e == 'tiles' else e for e in fx('猜台詞')]
        if effects:
            common = dict(type='fill', image=el['image'], quote=qt['text'], segments=split_quote(qt['text']), before=qt.get('before', ''), after=qt.get('after', ''), effects=effects, focusBox=subject)
            long = quote_len(qt['text']) > 10
            bl = qt.get('blanks') if isinstance(qt.get('blanks'), str) else ''
            if 'blanks' in qt and qt['blanks'] is not None:
                where = f"素材卡 {el.get('id')} quote.blanks"
                if not isinstance(qt['blanks'], str) or not re.search(r'［[^［］]+］', qt['blanks']):
                    errors.append(f'{where}：至少要有一組［ ］框起來的空格'); bl = ''
                else:
                    depth = 0
                    for ch in bl:
                        depth += (ch == '［') - (ch == '］')
                        if depth not in (0, 1): break
                    if depth != 0 or bl.count('［') != bl.count('］'):
                        errors.append(f'{where}：［ ］沒有成對'); bl = ''
                    elif re.sub(r'[［］]', '', bl) != qt['text']:
                        warnings.append(f'{where}：拿掉［ ］後跟 quote.text 不一樣（畫面以 blanks 為準），檢查有沒有打錯字')
            if bl:
                plain = re.sub(r'[［］]', '', bl)
                out.append(dict(base('quote', '猜台詞'), **dict(common, quote=plain, segments=split_quote(plain)),
                                question=re.sub(r'［([^］]+)］', r'{\1}', bl), ask=qt.get('ask') or '空格裡的台詞是什麼？', title=el.get('work', ''), note=join(work, qt.get('original'), qt.get('note'))))
            elif qt.get('fill'):
                out.append(dict(base('quote', '台詞填空', '猜台詞'), **common, mode='pick', ask=qt.get('ask') or '台詞填空', title=el.get('work', ''), note=join(qt.get('original'), qt.get('note'))))
            else:
                out.append(dict(base('quote', '猜台詞'), **common, mode='all', hints=2 if long else 0,
                                ask=qt.get('ask') or ('全文背誦：這一幕的經典台詞是？' if long else '這一幕的經典台詞是？'), note=join(work, qt.get('original'), qt.get('note'))))
    if '猜招式' in asks:
        opn('move', '猜招式', '這是什麼招式？', el['move'], note=work, focusBox=subject)
    if '猜品牌' in asks:
        ans = {'image': el['answerImage'], 'text': el['brand']} if el.get('answerImage') else el['brand']
        opn('brand', '猜品牌', el.get('brandAsk') or '這是哪個品牌？', ans, note=el.get('brandNote', ''), focusBox=subject, answerTextBox=el.get('answerTextBox'))
    if '猜物品' in asks:
        opn('item', '猜物品', el.get('itemAsk') or '放大的是什麼東西？', el['item'], note=el.get('itemNote', ''), focusBox=subject)
    for i, c in enumerate(el.get('asksCustom') or []):  # 自訂提問：id「素材卡-c1」、play「自訂提問」、問答題（js/core.js 同步）
        effects = fx(c.get('name'))
        if effects and c.get('ask') and c.get('answer'):
            out.append(dict(base(f'c{i + 1}', '自訂提問', '猜人物'), level=(el.get('levels') or {}).get(c['name']) or 2, type='open', question=img(c['ask']),
                            answer=c['answer'], note=join(work, c.get('note')), effects=effects, focusBox=box_of(c['name']) or subject))
    if '猜地點' in asks:
        opn('place', '猜地點', el.get('placeAsk') or '這是哪裡？', el['place'], note=el.get('placeNote', ''), focusBox=subject)
    for q in out:
        for k in [k for k, v in q.items() if v is None]:
            q.pop(k)
    return out


def overlap(a, b):
    w = min(a[0] + a[2], b[0] + b[2]) - max(a[0], b[0])
    h = min(a[1] + a[3], b[1] + b[3]) - max(a[1], b[1])
    return max(0, w) * max(0, h)


def element_advice(el):
    """效果可能不好的地方（提醒使用者換圖）"""
    tips = []
    regions = el.get('regions', [])
    hide = [r['box'] for r in regions if r.get('kind') in HIDE_KINDS]
    area = sum(b[2] * b[3] for b in hide) / 100
    if area > 33:
        tips.append(f'需要遮蓋的範圍約占畫面 {area:.0f}%，超過三分之一，建議換圖')
    for r in regions:
        if r.get('kind') in ('人物', '主體'):
            pa = r['box'][2] * r['box'][3]
            cov = sum(overlap(r['box'], h) for h in hide)
            if pa and cov / pa > 0.25:
                tips.append(f"「{r.get('name', r['kind'])}」有 {cov / pa * 100:.0f}% 被字幕或標誌遮住，建議換圖")
    if el.get('quote') and any(r.get('kind') == '字幕' for r in regions) is False and el.get('quote', {}).get('text'):
        pass
    if el.get('quote') and not (el['quote'].get('before') or el['quote'].get('after')):
        tips.append('猜台詞需要前後文：請提供這句台詞的前一句或後一句')
    try:
        w = Image.open(el['image']).size[0] if Image else None
    except Exception:
        w = None
    if w and w < 480:
        tips.append(f'原圖只有 {w}px 寬，投影會模糊，建議換清楚的版本')
    return tips


SEEN_MID = {}
PENDING_MID = []   # 題目 question.imageMid 引用的素材編號，載完全部素材卡後檢查
CARD_MID = {}      # 素材卡 id → mid（給 check_review 判斷展開題的素材是否已核准）


def check_element(where, el):
    unknown = set(el) - ELEMENT_KEYS
    if unknown:
        errors.append(f'{where}：素材卡有不認得的欄位 {", ".join(sorted(unknown))}')
    # mid（素材編號 M-0001）與 name（名稱）：還沒回填時沒有這兩欄不算失敗
    if 'mid' in el:
        m = el['mid']
        if not isinstance(m, str) or not re.fullmatch(r'M-[0-9]{4}', m):
            errors.append(f'{where}：mid 要是 M-四位數字（例：M-0001），目前是 {m!r}')
        elif m in SEEN_MID and SEEN_MID[m] != where:
            errors.append(f'{where}：mid {m} 重複（已在 {SEEN_MID[m]} 出現）')
        else:
            SEEN_MID[m] = where
    if 'name' in el and (not isinstance(el['name'], str) or not el['name'].strip()):
        errors.append(f'{where}：name 要是不空白的文字，目前是 {el["name"]!r}')
    fb = el.get('fxBoxes')
    if fb is not None:
        if not isinstance(fb, dict):
            errors.append(f'{where}：fxBoxes 要是 {{特效: {{對象: [左, 上, 寬, 高]}}}}')
        else:
            for fxn, tg in fb.items():
                if not isinstance(tg, dict):
                    errors.append(f'{where}：fxBoxes.{fxn} 要是 {{對象: [左, 上, 寬, 高]}}'); continue
                for who, bx in tg.items():
                    if not (isinstance(bx, list) and len(bx) == 4 and all(isinstance(v, (int, float)) and 0 <= v <= 100 for v in bx)):
                        errors.append(f'{where}：fxBoxes.{fxn}.{who} 要是 [左, 上, 寬, 高]，數字 0～100')
    if not el.get('image'):
        errors.append(f'{where}：素材卡需要 image')
    check_media(where, el.get('image'))
    if el.get('imgType') not in IMG_TYPES:
        errors.append(f"{where}：imgType（圖片類型）要是 {'、'.join(IMG_TYPES)}")
    for r in el.get('regions', []):
        b = r.get('box')
        if r.get('kind') not in REGION_KINDS:
            errors.append(f"{where}：區域 kind 只能是 {'、'.join(REGION_KINDS)}")
        if not (isinstance(b, list) and len(b) == 4 and all(isinstance(v, (int, float)) for v in b) and b[0] >= 0 and b[1] >= 0 and b[2] > 0 and b[3] > 0 and b[0] + b[2] <= 100.5 and b[1] + b[3] <= 100.5):
            errors.append(f'{where}：區域 box 要是 [左, 上, 寬, 高]，都是 0～100 的百分比且不能超出畫面（{b}）')
        if r.get('hide') not in (None, 'mask', 'mosaic', 'blur'):
            errors.append(f'{where}：區域 hide 只能是 mask、mosaic 或 blur')
    names = {r.get('name') for r in el.get('regions', [])}
    customs = el.get('asksCustom')
    cnames = set()
    if customs is not None:
        if not isinstance(customs, list):
            errors.append(f'{where}：asksCustom 要是清單 [{{name, ask, answer, note}}]'); customs = []
        for c in customs:
            if not isinstance(c, dict) or not all(str(c.get(k, '')).strip() for k in ('name', 'ask', 'answer')):
                errors.append(f'{where}：asksCustom 每一項都要有 name、ask、answer'); continue
            if c['name'] in ASKS or c['name'] in cnames:
                errors.append(f'{where}：asksCustom 的 name「{c["name"]}」和內建提問方式或其他自訂提問重複')
            cnames.add(c['name'])
    for ask, lst in (el.get('shows') or {}).items():
        if ask in cnames:
            if not isinstance(lst, list) or any(x not in SHOWS for x in lst):
                errors.append(f'{where}：shows「{ask}」的展示方式只能是 {"、".join(SHOWS)}')
        elif ask not in ASKS:
            errors.append(f'{where}：shows 的提問方式只能是 {"、".join(ASKS)}')
        elif not isinstance(lst, list) or any(x not in SHOWS for x in lst):
            errors.append(f'{where}：shows「{ask}」的展示方式只能是 {"、".join(SHOWS)}')
    check_media(where, el.get('answerImage'))
    for pp in el.get('people', []):
        if not str(pp.get('name', '')).strip():
            errors.append(f'{where}：people 每個人物都要有 name')
        elif (pp.get('region') or pp['name']) not in names:
            warnings.append(f"{where}：人物「{pp['name']}」沒有對應的區域，猜人物不會從人物範圍開始放大")
    if el.get('quote') and not str(el['quote'].get('text', '')).strip():
        errors.append(f'{where}：quote 需要 text')
    qs = expand_element(el)
    if not qs:
        warnings.append(f'{where}：素材卡所有組合都關閉了，不會出題')
    return qs


def load_all():
    themes, banks = {}, {}
    for p in sorted(glob.glob('themes/*.js')):
        t = extract(p, '/*THEME*/')
        if not t:
            continue
        key = t.get('key')
        if key != os.path.splitext(os.path.basename(p))[0]:
            errors.append(f'{p}：key（{key}）要和檔名相同')
        for k in ['key', 'name', 'colors']:
            if k not in t:
                errors.append(f'{p}：缺少 {k}')
        for c in COLOR_KEYS:
            if c not in t.get('colors', {}):
                errors.append(f'{p}：colors 缺少 {c}')
        if 'light' in t:
            for c in COLOR_KEYS:
                if c not in t['light']:
                    errors.append(f'{p}：light 缺少 {c}')
        else:
            warnings.append(f'{p}：沒有 light（淺色配色），淺色模式會改用共用配色')
        check_media(p, t.get('cover'))
        themes[key] = t
    ids = {}
    tagdict = json.loads(read('bank/tags.json')) if os.path.isfile('bank/tags.json') else {'tags': [], 'aliases': {}}
    known = set(tagdict.get('tags', [])) | {t for v in tagdict.get('groups', {}).values() for t in v}
    aliases = tagdict.get('aliases', {})
    for p in sorted(glob.glob('bank/*.js')) + sorted(glob.glob('samples/*.js')):
        sample = p.startswith('samples/')
        key = 'sample' if sample else os.path.splitext(os.path.basename(p))[0]
        src = read(p)
        is_el = 'QUIZ.addElements(' in src
        fn = 'addElements' if is_el else 'addQuestions'
        if not re.search(r'QUIZ\.' + fn + r'\("' + re.escape(key) + r'"', src):
            errors.append(f'{p}：第一個參數要是 "{key}"' + ('' if sample else '（和檔名相同）'))
        qs = extract(p, '/*BANK*/')
        if qs is None:
            continue
        if is_el:
            els, qs = qs, []
            for e in els:
                ew = f"{p} {e.get('id', '?')}"
                if isinstance(e.get('mid'), str):
                    CARD_MID[str(e.get('id'))] = e['mid']
                if not re.fullmatch(re.escape(key) + r'-\d{3,}', str(e.get('id', ''))):
                    errors.append(f'{ew}：素材卡 id 格式要是 {key}-001 這種形式')
                qs.extend(check_element(ew, e))
        if not sample and key not in themes:
            errors.append(f'{p}：沒有對應的主題設定 themes/{key}.js')
        for i, q in enumerate(qs):
            qid = q.get('id', f'第 {i + 1} 筆')
            where = f'{p} {qid}'
            if not q.get('generated') and not re.fullmatch(re.escape(key) + r'-\d{3,}', str(q.get('id', ''))):
                errors.append(f'{where}：id 格式要是 {key}-001 這種形式')
            if qid in ids:
                errors.append(f'{where}：id 和 {ids[qid]} 重複')
            ids[qid] = p
            t = q.get('type')
            if t not in TYPES:
                errors.append(f'{where}：未知的題型 {t!r}（目前有：{", ".join(TYPES)}）')
            if q.get('level') not in (1, 2, 3):
                errors.append(f'{where}：level 要是 1、2 或 3')
            if not q.get('segments'):
                check_block(where, q.get('question'), 'question')
            if q.get('template') and q.get('template') not in TEMPLATES.get(t, ''):
                errors.append(f'{where}：{t} 題型不能用版型 {q.get("template")}（可用：{"、".join(TEMPLATES.get(t, ""))}）')
            dom = q.get('domain')
            if dom is None and not sample:
                warnings.append(f'{where}：沒有 domain（領域）')
            elif dom is not None and dom not in DOMAINS:
                errors.append(f'{where}：domain「{dom}」不在領域清單（{"、".join(DOMAINS)}）')
            pl = q.get('play')
            if pl is None and not sample:
                warnings.append(f'{where}：沒有 play（玩法）')
            elif pl is not None and pl not in PLAY_LIST:
                errors.append(f'{where}：play「{pl}」不在玩法清單（見 docs/玩法對照.md）')
            tg = q.get('tags', [])
            if not isinstance(tg, list) or any(not isinstance(x, str) or not x.startswith('#') for x in tg):
                errors.append(f'{where}：tags 要是 ["#標籤", …] 的清單，每個以 # 開頭')
            else:
                for x in tg:
                    if x in aliases:
                        errors.append(f'{where}：標籤 {x} 請改成正式寫法 {aliases[x]}')
                    elif x not in known:
                        warnings.append(f'{where}：新標籤 {x}，確認沒問題後請加進 bank/tags.json')
            if q.get('status', 'on') not in ('on', 'off'):
                errors.append(f'{where}：status 只能是 "on" 或 "off"')
            if t in CHECKERS:
                CHECKERS[t](where, q)
            check_reveal(where, q)
        if is_el and not sample:
            # 題組依標籤歸類：素材卡的猜人物題一律歸到「猜人物」題組（key: who）（和 js/core.js 的 Q.ROUTE 相同）
            for q in qs:
                dest = ROUTE.get(q.get('play')) if key != ROUTE.get(q.get('play')) else None
                if dest:
                    banks.setdefault(dest, []).append(q)
            qs = [q for q in qs if not (ROUTE.get(q.get('play')) and ROUTE.get(q.get('play')) != key)]
        banks.setdefault(key, []).extend(qs)
    return themes, banks


# ---------------------------------------------------------------- 程式載入清單
def inject_scripts():
    tag = lambda ps: [f'<script src="{p}"></script>' for p in ps]
    themes, types = sorted(glob.glob('themes/*.js')), sorted(glob.glob('js/types/*.js'))
    pages = {'index.html': themes + sorted(glob.glob('bank/*.js')) + types,
             'templates.html': themes + sorted(glob.glob('samples/*.js')) + types}
    for page, files in pages.items():
        s = read(page)
        new = re.sub(r'(<!-- CONTENT:START[^>]*-->\n).*?(<!-- CONTENT:END -->)', lambda m: m.group(1) + '\n'.join(tag(files)) + '\n' + m.group(2), s, flags=re.S)
        if new != s:
            write(page, new)


# ---------------------------------------------------------------- 字型（只下載用得到的字）
BASE_TEXT = ''.join(chr(c) for c in range(0x20, 0x7F)) + '，。、；：？！「」『』（）〈〉《》【】…—～・｜／＋－×÷％＃＠＆＝０１２３４５６７８９✓→←'


def collect_text():
    s = BASE_TEXT
    for pat in ['*.html', 'js/**/*.js', 'themes/*.js', 'bank/*.js', 'samples/*.js']:
        for p in glob.glob(pat, recursive=True):
            s += read(p)
    # 表情符號（U+10000 以上，例 📱🔊）不在 Noto Sans TC 裡，由系統表情字型顯示；放進子集會讓 Google 回 HTTP 400
    return ''.join(sorted(set(ch for ch in s if ch.isprintable() and ch not in '\t\r\n' and ord(ch) <= 0xFFFF)))


def fetch(url):
    req = urllib.request.Request(url, headers={'User-Agent': UA})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read()


def google_subset(family_spec, text):
    css = fetch('https://fonts.googleapis.com/css2?family=' + family_spec + '&text=' + urllib.parse.quote(text) + '&display=swap').decode('utf-8')
    out = []
    for block in re.findall(r'@font-face\s*{(.*?)}', css, re.S):
        url = re.search(r'url\((.*?)\)', block).group(1)
        rng = re.search(r'unicode-range:\s*([^;]+);', block)
        out.append((fetch(url), rng.group(1).strip() if rng else None))
    return out


def build_fonts():
    text = collect_text()
    cjk = ''.join(ch for ch in text if ord(ch) > 0x7E)
    sig = hashlib.sha1(text.encode('utf-8')).hexdigest()
    meta_p = 'assets/fonts/fonts.json'
    meta = json.loads(read(meta_p)) if os.path.isfile(meta_p) else {}
    if meta.get('sig') == sig and os.path.isfile('css/fonts.css'):
        print('字型：用字沒有變動，不需要更新')
        return
    print(f'字型：下載子集（中文 {len(cjk)} 字）…')
    faces, files, blobs = [], [], []
    jobs = [('Noto Sans TC', 'Noto+Sans+TC:wght@{w}', w, text) for w in (500, 700, 900)]
    jobs.append(('CQ Display', 'Bricolage+Grotesque:opsz,wght@12..96,{w}', 800, ''.join(chr(c) for c in range(0x20, 0x7F))))
    for fam, spec, w, txt in jobs:
        chunks = [txt[i:i + 400] for i in range(0, len(txt), 400)]
        for ci, chunk in enumerate(chunks):
            for k, (data, rng) in enumerate(google_subset(spec.format(w=w), chunk)):
                name = f'assets/fonts/{"tc" if fam != "CQ Display" else "display"}-{w}-{ci}{"-" + str(k) if k else ""}.woff2'
                files.append(name)
                blobs.append((name, data))
                faces.append(f"@font-face {{ font-family: '{fam}'; font-style: normal; font-weight: {w}; font-display: swap; src: url(../{name}) format('woff2');{' unicode-range: ' + rng + ';' if rng else ''} }}")
    # 全部下載成功才寫檔：中途失敗時（例外交給呼叫端）不會留下一半新、一半舊的字型檔
    os.makedirs('assets/fonts', exist_ok=True)
    for name, data in blobs:
        with open(name, 'wb') as f:
            f.write(data)
    for old in glob.glob('assets/fonts/*.woff2'):
        if old not in files:
            os.remove(old)
    write('css/fonts.css', '/* 由 tools/build.py 自動產生：只包含題庫與介面用到的字，離線可用。請勿手動修改。 */\n' + '\n'.join(faces) + '\n')
    write(meta_p, json.dumps({'sig': sig, 'chars': len(text)}, ensure_ascii=False) + '\n')
    print(f'字型：完成，共 {len(files)} 個檔案')


# ---------------------------------------------------------------- 版本與離線清單
def asset_list():
    files = ['index.html', 'presenter.html', 'templates.html', 'manifest.webmanifest', 'bank/tags.json', 'bank/rounds.json']
    for pat in ['css/*.css', 'js/**/*.js', 'themes/*.js', 'bank/*.js', 'samples/**/*', 'assets/**/*']:
        files += [p for p in glob.glob(pat, recursive=True) if os.path.isfile(p)]
    files = [f for f in files if not f.endswith('fonts.json') and f != 'js/version.js']
    return sorted(set(files))


ROUTE = {'猜人物': 'who'}   # 題組歸類：這些玩法的素材卡題目歸到指定題組
TOPIC_GROUPS = ('人物', '作品')   # 這兩組標籤可以當專題
TOPIC_MIN = 3                           # 至少要有幾首歌／幾張素材卡（同一個 group 算一個）


def build_topics(banks):
    """專題：跨主題依標籤收集題目。只收人物／作品類標籤，而且來源夠多（至少 TOPIC_MIN 個 group）"""
    tagdict = json.loads(read('bank/tags.json')) if os.path.isfile('bank/tags.json') else {}
    ok = {t for g in TOPIC_GROUPS for t in tagdict.get('groups', {}).get(g, [])}
    stat = {}
    for k, qs in banks.items():
        if k == 'sample':
            continue
        for q in qs:
            if q.get('status', 'on') == 'off':
                continue
            for t in q.get('tags', []):
                ans = q.get('answer') if isinstance(q.get('answer'), str) else (q.get('answer') or {}).get('text', '') if isinstance(q.get('answer'), dict) else ''
                if t in ok and not (q.get('play') in ('猜歌手', '猜人物') and t[1:] in str(ans)):
                    s = stat.setdefault(t, {'n': 0, 'groups': set(), 'themes': set()})
                    s['n'] += 1; s['groups'].add(q.get('group') or q.get('id')); s['themes'].add(k)
    out = [{'tag': t, 'n': s['n'], 'groups': len(s['groups']), 'themes': sorted(s['themes'])} for t, s in stat.items() if len(s['groups']) >= TOPIC_MIN]
    return sorted(out, key=lambda x: (-x['groups'], -x['n']))


def check_sets(banks):
    """素材題組：set／setIndex／material（docs/素材題組.md）"""
    sets = {}
    for k, v in banks.items():
        for q in v:
            if 'set' in q or 'setIndex' in q:
                where = f"bank/{k}.js {q.get('id')}"
                if not isinstance(q.get('set'), str) or not q.get('set'):
                    errors.append(f'{where}：set 要是組號字串'); continue
                if q.get('setIndex') not in range(1, 11):
                    errors.append(f'{where}：setIndex 要是 1～10')
                sets.setdefault(q['set'], []).append((where, q))
            elif 'material' in q:
                errors.append(f"bank/{k}.js {q.get('id')}：只有素材題組（有 set）的題目才能有 material")
    for s, qs in sets.items():
        idx = [q.get('setIndex') for _, q in qs]
        if len(idx) != len(set(idx)):
            errors.append(f'素材題組 {s}：setIndex 重複')
        if sorted(idx) != list(range(1, len(idx) + 1)) or len(idx) not in (5, 10):
            warnings.append(f'素材題組 {s}：建議 5 題（素材題組）或 10 題（系列專題）、setIndex 連續（現在 {sorted(i for i in idx if isinstance(i, int))}）')
        mats = [(w, q) for w, q in qs if 'material' in q]
        if len(mats) != 1 or mats[0][1].get('setIndex') != 1:
            errors.append(f'素材題組 {s}：要剛好一題有 material，而且放在 setIndex 1')
            continue
        w, q = mats[0]; m = q['material']
        kinds = [x for x in ('video', 'audio', 'image', 'text') if x in m]
        if len(kinds) != 1:
            errors.append(f'{w}：material 只能有 video、audio、image、text 其中一種'); continue
        if not str(m.get('caption', '')).strip():
            errors.append(f'{w}：material 要有 caption（素材標題）')
        if kinds[0] == 'text':
            if len(m['text']) > 100:
                warnings.append(f'{w}：素材文字超過 100 字')
        else:
            check_media(w, m[kinds[0]])
            if kinds[0] in ('video', 'audio') and not m.get('loop'):
                st, en = m.get('start'), m.get('end')
                if not (isinstance(st, (int, float)) and isinstance(en, (int, float)) and st < en):
                    errors.append(f'{w}：影音素材要有 start < end')
                elif not 8 <= en - st <= 22:
                    warnings.append(f'{w}：影音素材建議 10～20 秒（現在 {en - st:.1f} 秒）')


ROUND_TYPES = {'choice': ('choice',), 'open': ('open', 'fill'), 'mixed': None}
ROUND_SLOTS = ('demo', 'warmup', 'main', 'music')


def check_free_rounds(data, banks):
    """bank/rounds.json 的 freeRounds（各類型關卡，由 tools/make_free_rounds.py 產生）：
    題號存在且啟用、每關 10～15 題、同一 family 內同一素材（K 歌之王以題目為單位，其他以 element／group／題號）不重複"""
    free = data.get('freeRounds')
    if free is None:
        return
    if not isinstance(free, list):
        errors.append('bank/rounds.json freeRounds：要是關卡清單')
        return
    qall = {q['id']: q for v in banks.values() for q in v}
    keys, fam = set(), {}
    for r in free:
        k = r.get('key')
        where = f"bank/rounds.json freeRounds「{r.get('name', k)}」"
        if not k or not r.get('family'):
            errors.append(f'{where}：要有 key 和 family')
            continue
        if k in keys:
            errors.append(f'{where}：key {k} 重複')
        keys.add(k)
        ids = r.get('ids', [])
        if not 10 <= len(ids) <= 15:
            errors.append(f'{where}：每關要 10～15 題（目前 {len(ids)} 題）')
        for i in ids:
            q = qall.get(i)
            if q is None:
                errors.append(f'{where}：找不到題目 {i}')
                continue
            if q.get('status', 'on') == 'off':
                errors.append(f'{where}：題目 {i} 已停用')
            e = i if i.startswith('ksong') else (q.get('element') or q.get('group') or i)
            prev = fam.setdefault((r['family'], e), k)
            if prev != k or ids.count(i) > 1:
                errors.append(f'{where}：{r["family"]} 內素材重複（{i}，已在 {prev} 出現）')


def check_rounds(banks):
    """bank/rounds.json：活動題組，題號要存在而且啟用"""
    if not os.path.isfile('bank/rounds.json'):
        return
    try:
        data = json.loads(read('bank/rounds.json'))
        rounds = data.get('rounds', []) + ([data['demo']] if data.get('demo') else [])
    except Exception as e:
        errors.append(f'bank/rounds.json：JSON 格式錯誤（{e}）')
        return
    check_free_rounds(data, banks)
    on = {q['id'] for v in banks.values() for q in v if q.get('status', 'on') != 'off'}
    every = {q['id'] for v in banks.values() for q in v}
    prog = data.get('program')
    if prog is not None:
        sl = prog.get('slots', [])
        if not sl or any(x not in ROUND_SLOTS for x in sl):
            errors.append(f'bank/rounds.json program：slots 只能用 {"、".join(ROUND_SLOTS)}')
        if any(x not in ('topic', 'type') for x in prog.get('adjacentDiff', [])):
            errors.append('bank/rounds.json program：adjacentDiff 只能是 topic、type')
        have = {x.get('slot') for x in data.get('rounds', [])}
        for x in set(sl) - {'demo'}:
            if x not in have:
                errors.append(f'bank/rounds.json program：沒有任何關卡的 slot 是 {x}')
    rmap = {r.get('key'): r for r in data.get('rounds', [])}
    if data.get('demo'):
        rmap['demo'] = data['demo']
    qall = {q['id']: q for v in banks.values() for q in v}
    for g in data.get('groups', []):
        gw = f"bank/rounds.json 題組「{g.get('name', g.get('key'))}」"
        keys = g.get('rounds', [])
        miss = [k for k in keys if k not in rmap]
        if miss:
            errors.append(f'{gw}：找不到關卡 {"、".join(miss)}')
            continue
        if 'chase' in g:   # F-20（老大 2026-12-18）：第幾關啟動追分，示範關不算，即 rounds[chase]，必須是系列關卡
            ch = g['chase']
            if type(ch) is not int or not 1 <= ch <= 10:
                errors.append(f'{gw}：chase 要是 1～10 的整數（第幾關啟動追分，示範關不算），目前是 {ch!r}')
            elif ch >= len(keys):
                errors.append(f'{gw}：chase {ch} 超過題組的關卡數')
            elif not rmap[keys[ch]].get('series'):
                errors.append(f'{gw}：chase {ch} 指到的第 {ch} 關「{keys[ch]}」不是系列關卡（series: true）')
        if len(keys) != 11:   # 2026-12-03 老大定案：示範關＋10 個正式關卡（示範關不佔名額）
            warnings.append(f'{gw}：題組應為示範關＋10 個正式關卡（共 11 個），目前 {len(keys)} 個')
        if keys and keys[0] != 'demo':
            warnings.append(f'{gw}：第 1 關應為示範關')
        if len(keys) > 1 and rmap[keys[1]].get('slot') != 'warmup':
            warnings.append(f'{gw}：第 2 關應為冷知識選擇題（warmup）')
        if len(keys) >= 11 and any(rmap[k].get('slot') != 'music' for k in keys[9:11]):
            warnings.append(f'{gw}：正式第 9～10 關（清單第 10～11 個）應為音樂關卡')
        for n, (a, b) in enumerate(zip(keys[1:], keys[2:]), start=1):
            ra, rb = rmap[a], rmap[b]
            if ra.get('slot') == rb.get('slot') == 'music':
                continue
            if n == 1:   # 第 1 關冷知識選擇 → 第 2 關硬知識選擇：老大指定的固定順序，不比相鄰
                continue
            same = [w for w, f in (('主題', 'topic'), ('作答方式', 'type')) if ra.get(f) and ra.get(f) == rb.get(f)]
            if same:
                warnings.append(f'{gw}：相鄰的 {a}、{b} {"、".join(same)}相同')
        seen = {}
        for k in keys[1:]:
            r = rmap[k]
            for i in r.get('ids', []):
                q = qall.get(i, {})
                if q.get('from') in qall:          # 系列題沿用既有題目：視為同一題
                    q = qall[q['from']]
                    i = q['id']
                gk = q.get('group') or i
                if gk in seen and seen[gk] != k:
                    warnings.append(f'{gw}：同一張圖／同一首歌（{gk}）在 {seen[gk]}、{k} 重複出現')
                seen.setdefault(gk, k)
    for r in rounds:
        where = f"bank/rounds.json「{r.get('name', r.get('key'))}」"
        if r.get('mode') not in ('搶答', '所有人答', '全員作答'):
            errors.append(f'{where}：mode 只能是 搶答（問答）或 所有人答（選擇）')
        ids = r.get('ids', [])
        is_demo = r is data.get('demo')
        rt = r.get('type')
        if rt is not None and rt not in ROUND_TYPES:
            errors.append(f'{where}：type 只能是 choice（選擇）、open（問答）、mixed（系列關卡）')
        if r.get('slot') is not None and r['slot'] not in ROUND_SLOTS:
            errors.append(f'{where}：slot 只能是 {"、".join(ROUND_SLOTS)}')
        if not is_demo and rt in ('choice', 'open'):
            qmap0 = {q['id']: q for v in banks.values() for q in v}
            bad = [i for i in ids if i in qmap0 and ROUND_TYPES[rt] and qmap0[i].get('type') not in ROUND_TYPES[rt]]
            if bad:
                warnings.append(f'{where}：關卡是{"選擇" if rt == "choice" else "問答"}，但 {"、".join(bad[:5])} 的作答方式不同')
        if r.get('series'):
            song = r.get('song')
            if song is not None:
                sa = song.get('audio') if isinstance(song, dict) else None
                if not sa:
                    errors.append(f'{where}：song 要有 audio（主題曲檔案）')
                elif not os.path.isfile(sa):
                    errors.append(f'{where}：找不到主題曲 {sa}')
            if not ids:
                errors.append(f'{where}：系列關卡至少要有 1 題')
            elif len(ids) != 10:
                warnings.append(f'{where}：系列關卡通常 10 題（目前 {len(ids)} 題），示範關或特殊系列可不同')
            qmap1 = {q['id']: q for v in banks.values() for q in v}
            if ids:
                ov1 = (r.get('override') or {}).get(ids[0])
                t1 = (ov1.get('type') if isinstance(ov1, dict) else None) or qmap1.get(ids[0], {}).get('type')
                if t1 != 'open':
                    errors.append(f'{where}：系列第 1 題（{ids[0]}）作答方式只能是問答（open），目前是 {t1}')
            for oid, ov in (r.get('override') or {}).items():
                if oid not in ids:
                    errors.append(f'{where}：override 的 {oid} 不在這一關的題目裡')
                    continue
                if not isinstance(ov, dict):
                    errors.append(f'{where}：override 的 {oid} 格式要是物件')
                    continue
                if 'type' in ov and ov['type'] not in ('choice', 'open', 'fill'):
                    errors.append(f'{where}：override 的 {oid} type 只能是 choice、open、fill')
                if 'level' in ov and ov['level'] not in (1, 2, 3):
                    errors.append(f'{where}：override 的 {oid} level 只能是 1～3')
                if 'link' in ov:
                    pos = ids.index(oid) + 1
                    lk = ov['link']
                    if not (isinstance(lk, int) and not isinstance(lk, bool) and 1 <= lk < pos):
                        errors.append(f'{where}：override 的 {oid} link 要是 1～{max(pos - 1, 1)} 的整數（接前面第幾題，第 1 題不能寫）')
                if 'music' in ov:
                    mu = ov['music']
                    if not isinstance(mu, dict) or set(mu) - {'q', 'a'} or any(v not in ('play', 'low', 'mute') for v in mu.values()):
                        errors.append(f'{where}：override 的 {oid} music 只能寫 q／a，值是 play、low、mute')
                orig = qmap1.get(oid, {})
                if (ov.get('type') or orig.get('type')) == 'choice':
                    wr = ov['wrong'] if 'wrong' in ov else orig.get('wrong', [])
                    if not isinstance(wr, list) or len(wr) < 3:
                        errors.append(f'{where}：{oid} 在系列中是選擇題，錯誤選項（override.wrong 或原題 wrong）至少要 3 個')
                if (ov.get('type') or orig.get('type')) == 'fill' and not orig.get('segments'):
                    qq = ov['question'] if 'question' in ov else orig.get('question')
                    qt = qq if isinstance(qq, str) else (qq or {}).get('text', '')
                    if not re.search(r'\{[^}]+\}', str(qt)):
                        errors.append(f'{where}：{oid} 在系列中是填空題，問法（override.question 或原題）要用 {{大括號}} 標出空格')
                base = (ov.get('base') or {}).get('answer')
                if base is None:
                    warnings.append(f'{where}：override 的 {oid} 沒有記 base.answer（原題更新時無法提醒）')
                elif oid in qmap1 and qmap1[oid].get('answer') != base:
                    warnings.append(f'{where}：{oid} 原題答案已更新，請檢查系列問法')
        elif r.get('override'):
            errors.append(f'{where}：只有系列關卡（series: true）可以寫 override')
        if not is_demo and 'pick' not in r and rt != 'mixed' and not r.get('series') and len(ids) != 10:
            warnings.append(f'{where}：一關應為 10 題，目前 {len(ids)} 題')
        if len(ids) != len(set(ids)):
            errors.append(f'{where}：有重複的題號')
        for i in ids:
            if i not in every:
                errors.append(f'{where}：找不到題號 {i}')
            elif i not in on:
                errors.append(f'{where}：題號 {i} 已停用')
        if 'pick' in r:
            pk = r['pick']
            if not (isinstance(pk, int) and not isinstance(pk, bool) and pk > 0):
                errors.append(f'{where}：pick 要是正整數（每次從題組抽幾題／幾部作品）')
            else:
                qmap = {q['id']: q for v in banks.values() for q in v}
                groups = {(qmap[i].get('set') or qmap[i].get('group') or i) for i in ids if i in qmap}
                if pk > len(groups):
                    warnings.append(f'{where}：pick {pk} 大於可出的作品／題目數 {len(groups)}')


def build_version(themes, banks):
    files = asset_list()
    h = hashlib.sha1()
    for f in files:
        h.update(f.encode())
        with open(f, 'rb') as fh:
            h.update(fh.read())
    h.update(read('sw.js').split('/* BUILD:END */')[1].encode())
    version = datetime.now(TW).strftime('%Y.%m.%d') + '-' + h.hexdigest()[:6]
    old = read('js/version.js') if os.path.isfile('js/version.js') else ''
    m = re.search(r'"version": "([^"]+)"', old)
    if m and m.group(1).split('-')[-1] == version.split('-')[-1]:
        version = m.group(1)            # 內容沒變就保留原本的版本號
    counts = {k: len([q for q in v if q.get('status', 'on') != 'off']) for k, v in banks.items() if k != 'sample'}
    info = {'version': version, 'built': datetime.now(TW).strftime('%Y-%m-%d %H:%M'), 'counts': counts, 'topics': build_topics(banks)}
    if m and m.group(1) == version:
        info['built'] = json.loads(re.search(r'=\s*(\{.*\});', old, re.S).group(1)).get('built', info['built'])
    write('js/version.js', '/* 由 tools/build.py 自動產生，請勿手動修改 */\nwindow.QUIZ = window.QUIZ || {};\nQUIZ.BUILD = ' + json.dumps(info, ensure_ascii=False) + ';\n')
    assets = ['./', 'js/version.js'] + files
    sw = read('sw.js')
    block = "/* BUILD:START */\nconst VERSION = '%s';\nconst ASSETS = %s;\n/* BUILD:END */" % (version, json.dumps(assets, ensure_ascii=False, indent=2))
    write('sw.js', re.sub(r'/\* BUILD:START \*/.*?/\* BUILD:END \*/', lambda _: block, sw, flags=re.S))
    return version, counts


INBOX_TYPES = {'.jpg': 'image', '.jpeg': 'image', '.jfif': 'image', '.png': 'image', '.webp': 'image', '.gif': 'image',
               '.mp3': 'audio', '.m4a': 'audio', '.wav': 'audio', '.ogg': 'audio', '.aac': 'audio',
               '.mp4': 'video', '.webm': 'video', '.mov': 'video', '.m4v': 'video'}


def build_inbox_index():
    """inbox/index.json：列出還沒做成題目的檔案，給範圍調整頁（editor.html）的「新上傳」使用"""
    out = []   # 排除 /已採用/：已入庫素材的原檔（偏執素材控 2026-12-18 inbox 整理）
    for p in sorted(glob.glob('inbox/**/*', recursive=True)):
        kind = INBOX_TYPES.get(os.path.splitext(p)[1].lower())
        if not kind or not os.path.isfile(p) or any(x in p.replace(os.sep, '/') for x in ('/原圖/', '/待修復/', '/封存/', '/產出/', '/未採用/', '/已採用/')):
            continue
        item = {'file': p.replace(os.sep, '/'), 'type': kind, 'size': os.path.getsize(p)}
        # 檔名格式 主題_類型_名稱（見 docs/圖片修復prompt.md），整理時依主題與類型分類
        parts = os.path.splitext(os.path.basename(p))[0].split('_')
        if len(parts) >= 3 and parts[1] in ('劇照', '標誌', '產品', '人物'):
            item.update({'theme': parts[0], 'kind': parts[1], 'name': '_'.join(parts[2:])})
        try:
            if kind == 'image':
                from PIL import Image
                with Image.open(p) as im:
                    item['width'], item['height'] = im.size
            else:
                r = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', p],
                                   capture_output=True, text=True, timeout=30)
                item['duration'] = round(float(r.stdout.strip()), 2)
        except Exception:
            pass
        out.append(item)
    write('inbox/index.json', json.dumps(out, ensure_ascii=False, indent=1) + '\n')
    return len(out)


def build_reminders():
    """docs/提醒.md：由 bank/reminders.json 產生，方便直接閱讀"""
    if not os.path.isfile('bank/reminders.json'):
        return 0
    items = json.loads(read('bank/reminders.json')).get('items', [])
    lines = ['# 提醒（之後要補的內容）', '', '由 `bank/reminders.json` 自動產生，請勿手動修改。在題庫編輯頁按「📝 提醒」新增或勾選完成。', '']
    lines += [f"- {('**' + x['id'] + '**：') if x.get('id') else ''}{x['text']}（{x.get('date', '')}）" for x in items] or ['目前沒有提醒。']
    write('docs/提醒.md', '\n'.join(lines) + '\n')
    return len(items)


def check_review(banks):
    """bank/review.json（老大的審定紀錄，F-13）：檔案可以不存在；存在時
    只能有 approved、locked 兩個欄位。approved 的 key 要是題庫存在的題號；
    locked 的 key 要是 bank/rounds.json 存在的關卡 key，其 ids 都要在 approved 內。"""
    path = 'bank/review.json'
    if not os.path.isfile(path):
        return
    try:
        data = json.loads(read(path))
    except Exception as e:
        errors.append(f'{path}：JSON 格式錯誤（{e}）')
        return
    if not isinstance(data, dict):
        errors.append(f'{path}：最外層要是 JSON 物件')
        return
    for k in data:
        if k not in ('approved', 'locked', 'materials'):
            errors.append(f'{path}：不能有「{k}」欄位（只允許 approved、locked、materials）')
    approved = data.get('approved', {})
    locked = data.get('locked', {})
    materials = data.get('materials', {})
    if not isinstance(materials, dict):
        errors.append(f'{path} materials：要是物件')
        materials = {}
    for m, v in materials.items():
        if m not in SEEN_MID:
            errors.append(f'{path} materials：素材編號 {m} 不在任何素材卡')
        if not isinstance(v, dict):
            errors.append(f'{path} materials「{m}」：要是物件（date、solo、illus）')
            continue
        for kk in v:
            if kk not in ('date', 'solo', 'illus'):
                errors.append(f'{path} materials「{m}」：不能有「{kk}」欄位（只允許 date、solo、illus；multi 已在 2026-12-17 拿掉）')
        if not (isinstance(v.get('date'), str) and v['date'].strip()):
            errors.append(f'{path} materials「{m}」：要有 date（核准日期，不空白的文字）')
        for kk in ('solo', 'illus'):
            if kk in v and not isinstance(v[kk], bool):
                errors.append(f'{path} materials「{m}」：{kk} 要是 true 或 false')
        if v.get('solo') is not True and v.get('illus') is not True:
            errors.append(f'{path} materials「{m}」：solo（允許單獨出題）與 illus（允許作為插圖）至少一個要是 true；都不允許就把這筆刪掉')
    if not isinstance(approved, dict):
        errors.append(f'{path} approved：要是物件')
        approved = {}
    if not isinstance(locked, dict):
        errors.append(f'{path} locked：要是物件')
        locked = {}
    every = {q['id'] for v in banks.values() for q in v}
    for i in approved:
        if i not in every:
            errors.append(f'{path} approved：題號 {i} 不在題庫裡')
    rkeys = set()
    if os.path.isfile('bank/rounds.json'):
        try:
            rd = json.loads(read('bank/rounds.json'))
            rkeys = {r.get('key') for r in rd.get('rounds', []) + rd.get('freeRounds', [])}
        except Exception:
            pass        # rounds.json 的格式問題由 check_rounds 回報
    def mat_ok(qid):
        if qid not in every:
            return False
        m = re.match(r'^([a-z]+-\d{3,})-', qid)
        mid = CARD_MID.get(m.group(1)) if m else None
        info = materials.get(mid) if mid else None
        return isinstance(info, dict) and (info.get('solo') is True or info.get('illus') is True)
    for k, v in locked.items():
        if k not in rkeys:
            errors.append(f'{path} locked：關卡 {k} 不在 bank/rounds.json')
        ids = v.get('ids') if isinstance(v, dict) else None
        if not isinstance(ids, list):
            errors.append(f'{path} locked「{k}」：要有 ids 清單')
            continue
        for i in ids:
            if not isinstance(i, str):
                errors.append(f'{path} locked「{k}」：ids 裡的題號要是文字（{i!r}）')
            elif i not in approved and not mat_ok(i):
                errors.append(f'{path} locked「{k}」：題號 {i} 還沒確認（不在 approved，所屬素材卡也還沒核准）')


def main():
    args = sys.argv[1:]
    themes, banks = load_all()
    for where, m in PENDING_MID:
        if m not in SEEN_MID:
            errors.append(f'{where}：question 的 imageMid {m} 不在任何素材卡')
    check_rounds(banks)
    check_review(banks)
    check_sets(banks)
    for w in warnings:
        print('注意：' + w)
    if errors:
        print(f'\n檢查失敗，共 {len(errors)} 個問題：')
        for e in errors:
            print('  ✗ ' + e)
        sys.exit(1)
    total = sum(len(v) for k, v in banks.items() if k != 'sample')
    print(f'檢查通過：{len(themes)} 個主題、{total} 題（題型：{", ".join(TYPES)}）')
    if '--check' in args:
        return
    inject_scripts()
    if '--no-fonts' not in args:
        try:
            build_fonts()
        except Exception as e:      # 沒有網路時保留舊字型
            print(f'注意：字型更新失敗（{e}），沿用現有字型。新加入的字可能會用系統字型顯示。')
    n = build_inbox_index()
    print(f'提醒：{build_reminders()} 項')
    print(f'inbox：{n} 個待處理檔案')
    version, counts = build_version(themes, banks)
    print(f'版本：{version}　題數：{counts}')


if __name__ == '__main__':
    main()
