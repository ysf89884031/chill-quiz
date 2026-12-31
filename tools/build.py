#!/usr/bin/env python3
"""CHILL 益智問答：檢查與打包工具

用法（在儲存庫根目錄執行）：
  python3 tools/build.py            檢查題庫 → 更新字型 → 更新版本號與離線清單
  python3 tools/build.py --check    只檢查題庫，不修改任何檔案
  python3 tools/build.py --no-fonts 不更新字型（沒有網路時使用）

每次修改題庫、主題或程式後都要執行一次，再 commit。
"""
import unicodedata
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
PLAYS = {'圖片': ['猜人物', '猜作品', '猜台詞', '台詞填空', '猜招式', '猜品牌', '猜物品', '猜地點', '自訂提問', '猜LOGO', '真假LOGO', '局部特寫', '童年照', '觀察題', '找不同'], '歌曲／聲音': ['猜歌名', '猜歌手', '歌詞填空', '空耳猜歌', '倒放猜歌', '猜主題曲', '聽音效', '兩首歌一起播'], '影片': ['看片猜作品', '猜劇情', '靜音猜台詞', '廣告猜品牌'], '文字': ['錯棚現場', '冷知識', '是非快問', '知識問答', '成語填空', '腦筋急轉彎', '猜燈謎', '數字估算', '排序'], '動畫': ['猜梗出處', '猜情境']}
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
    kinds = [k for k in MEDIA_KEYS + ('mid', 'mids') if k in b]
    if not kinds and not str(b.get('text', '')).strip():
        errors.append(f'{where}：{label} 沒有內容（需要 text 或 image／video／audio／anim／mid）')
    if len(kinds) > 1:
        errors.append(f'{where}：{label} 一個區塊只能放一種媒體（目前有 {"、".join(kinds)}）')
    for k in kinds:
        if k == 'mid':      # 素材卡改版（2026-12-19）：插圖用素材編號，圖檔由 bank/materials.json 決定，一律全圖顯示
            want_mid(where, b['mid'], label)
        elif k == 'mids':   # 一題多圖
            if not (isinstance(b['mids'], list) and b['mids']):
                errors.append(f'{where}：{label} 的 mids 要是素材編號清單 ["M-0001", …]')
            else:
                for m in b['mids']:
                    want_mid(where, m, label)
        else:
            check_media(where, b[k])
    for k in ('start', 'end'):
        if k in b and not isinstance(b[k], (int, float)):
            errors.append(f'{where}：{label} 的 {k} 要是秒數')
    if 'muted' in b and not isinstance(b['muted'], bool):
        errors.append(f'{where}：{label} 的 muted 只能是 true 或 false')
    if 'imageMid' in b:
        errors.append(f'{where}：{label} 的 imageMid 已在 2026-12-19 拿掉，改寫 "mid": "M-0001"（不用再寫 image）')
    unknown = set(b) - set(MEDIA_KEYS) - {'text', 'start', 'end', 'muted', 'mid', 'mids', 'imageMid'}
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



def check_order(where, q):
    """排順序（浮誇舞台師 12-26，老大 12-25 核准開工）：order 照正確順序寫 4 個不重複文字；只支援文字題"""
    od = q.get('order')
    if not (isinstance(od, list) and len(od) == 4 and all(isinstance(x, str) and x.strip() for x in od)):
        errors.append(f'{where}：排順序的 order 要剛好 4 個非空白的文字（照正確順序寫）')
    elif len({x.strip() for x in od}) != 4:
        errors.append(f'{where}：排順序的 order 4 個選項不能重複')
    lb = q.get('orderLabel')
    if lb is not None and not (isinstance(lb, list) and len(lb) == 4 and all(isinstance(x, str) for x in lb)):
        errors.append(f'{where}：orderLabel 有寫的話要剛好 4 個文字，和 order 一一對應')
    if 'hint' in q and not isinstance(q['hint'], str):
        errors.append(f'{where}：hint 要是文字')
    for k in ('answer', 'wrong'):
        if k in q:
            errors.append(f'{where}：排順序題不寫 {k}（正確順序就是 order 的順序）')
    qb = q.get('question')
    if isinstance(qb, dict):
        if [k for k in MEDIA_KEYS + ('mid', 'mids') if k in qb]:
            errors.append(f'{where}：排順序題的題目只能是文字，不能放圖片、影片、聲音、動畫')
        elif not str(qb.get('text', '')).strip():
            errors.append(f'{where}：排順序題的題目要有文字')
    elif not (isinstance(qb, str) and qb.strip()):
        errors.append(f'{where}：排順序題的題目要有文字')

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


CHECKERS = {'choice': check_choice, 'truefalse': check_truefalse, 'open': check_open, 'fill': check_fill, 'order': check_order}
TEMPLATES = {'choice': 'ABC', 'open': 'DEGHJ', 'fill': 'F', 'truefalse': 'I', 'order': 'A'}


# 圖片題規格：提問方式 × 展示方式（和 js/core.js 的 Q.ASKS、Q.SHOWS 相同）
# 素材卡改版（老大 2026-12-19）：展示方式只留三種；全圖＝沒有效果（插圖、猜台詞），馬賽克＝全圖＋馬賽克，放大縮小＝從特效框放大再拉遠
SHOWS = {'全圖': 'swap', '馬賽克': 'mosaic', '放大縮小': 'zoom'}   # 效果代號和 js/core.js（浮誇舞台師 main 8a1f46b）相同
ASKS = {'猜人物': (2, ['放大縮小', '馬賽克'], None), '猜作品': (1, ['馬賽克'], None),
        '猜台詞': (2, ['全圖'], ['全圖', '馬賽克']), '猜招式': (2, ['放大縮小', '馬賽克'], None),
        '猜品牌': (1, ['馬賽克'], None), '猜物品': (2, ['放大縮小', '馬賽克'], None), '猜地點': (2, ['馬賽克'], None)}
# 出題卡（bank/pic.js、brand.js、who.js 的 QUIZ.addElements）：圖與特效框都在素材卡，出題卡用 mid 指過去
ELEMENT_KEYS = {'bleed', 'cutout', 'tips', 'id', 'mid', 'domain', 'tags', 'work', 'workNote', 'people', 'quote', 'move', 'levels', 'status', 'note',
                'asks', 'brand', 'brandAsk', 'brandNote', 'logo', 'item', 'itemAsk', 'itemNote', 'place', 'placeAsk', 'placeNote', 'asksCustom'}
REMOVED_KEYS = {'image', 'answerImage', 'imgType', 'regions', 'fxBoxes', 'repair', 'name', 'hideWork', 'answerTextBox'}
PEOPLE_KEYS = {'name', 'note', 'ask'}
# 素材卡（bank/materials.json，偏執素材控 2026-12-19 格式）
MATERIALS_PATH = 'bank/materials.json'
MAT_KEYS = {'mid', 'image', 'image2', 'domain', 'imgType', 'kind', 'work', 'subject', 'effect', 'zoom', 'solo', 'illus', 'state', 'date', 'note', 'sent'}
# 一張圖只有一種特效（老大 2026-12-19 定案，取代出題卡 shows 的展示方式）；放大縮小時 zoom＝起點框
MAT_EFFECTS = {'無特效': 'swap', '馬賽克': 'mosaic', '放大縮小': 'zoom'}
MAT_EFFECT_NAMES = {'無特效': '全圖', '馬賽克': '馬賽克', '放大縮小': '放大縮小'}   # 素材卡 effect → SHOWS 名稱
MAT_IMG_TYPES = ['實拍', '影視', '動畫', 'logo']
MAT_KINDS = ['人物', '場景', '商標', '招式', '物品', '台詞']   # 物品：老大 2026-12-21「天候棒就直接用，看图片猜物品」；台詞：老大 2026-12-24「圖片種類加一個【台詞】」
MAT_STATES = ['未審查', '已核准', '不採用']
MAT_DIR = 'assets/img/素材/'
MATERIALS = {}     # mid → 素材卡
# 素材全面重審期間（待辦 F-19，老大 2026-12-17）素材與題目的衝突先忽略：關卡引用未核准素材只警告。
# 老大說「素材確定」後改成 True，排進關卡的才擋（中二命題員方案第五節）。
STRICT_ROUNDS = False
# 素材重整期間（待辦 F-24，老大 2026-12-19）：之前排的題組與關卡全部先忽略，素材確定後重排。
# 這段期間 bank/rounds.json 與 review.json locked 的問題只彙總成一則提醒、不擋推送；重排完改成 False。
ROUNDS_PAUSED = True
PUNCT = r'[，。！？、；：…—\s,.!?「」『』（）()]'


def auto_hint(text):
    """有原音的猜台詞題自動提示（與 js/core.js 的 Q.autoHint 相同）：開頭 k 個字，k＝字數÷3 取整、1～4；
    標點不算字（只算字母、數字）；整句不到 2 字或開頭字就是整句時不給"""
    t = str(text or '')
    is_ch = lambda c: unicodedata.category(c)[0] in 'LN'
    n = sum(1 for c in t if is_ch(c))
    if n < 2:
        return None
    k = min(4, max(1, n // 3))
    cnt, out = 0, ''
    for c in t:
        if cnt >= k:
            break
        out += c
        cnt += is_ch(c)
    return {'stageHint': out} if out and out != t else None


def split_quote(text):
    return [{'t': m.group(1), 'p': m.group(2)} for m in re.finditer(r'([^，。！？、；：…—\s,.!?]+)([，。！？、；：…—\s,.!?]*)', text)]


def quote_len(t):
    return len(re.sub(PUNCT, '', t or ''))


def is_box(b):
    return isinstance(b, list) and len(b) == 4 and all(isinstance(v, (int, float)) and not isinstance(v, bool) for v in b) \
        and b[0] >= 0 and b[1] >= 0 and b[2] > 0 and b[3] > 0 and b[0] + b[2] <= 100.5 and b[1] + b[3] <= 100.5


def load_materials():
    """bank/materials.json：一個陣列，一張素材卡一筆（格式見 inbox/產出/2026-12-19_偏執素材控_素材卡格式/格式.md）"""
    if not os.path.isfile(MATERIALS_PATH):
        errors.append(f'{MATERIALS_PATH}：找不到素材卡檔')
        return
    try:
        data = json.loads(read(MATERIALS_PATH))
    except Exception as e:
        errors.append(f'{MATERIALS_PATH}：JSON 格式錯誤（{e}）')
        return
    if not isinstance(data, list):
        errors.append(f'{MATERIALS_PATH}：最外層要是陣列（一張素材卡一筆）')
        return
    for i, m in enumerate(data):
        w = f'{MATERIALS_PATH} 第 {i + 1} 筆'
        if not isinstance(m, dict):
            errors.append(f'{w}：要是物件'); continue
        mid = m.get('mid')
        if not (isinstance(mid, str) and re.fullmatch(r'M-[0-9]{4}', mid)):
            errors.append(f'{w}：mid 要是 M-四位數字（例：M-0001），目前是 {mid!r}'); continue
        w = f'{MATERIALS_PATH} {mid}'
        if mid in MATERIALS:
            errors.append(f'{w}：mid 重複'); continue
        MATERIALS[mid] = m
        SEEN_MID[mid] = w
        unknown = set(m) - MAT_KEYS
        if unknown:
            errors.append(f'{w}：不認得的欄位 {", ".join(sorted(unknown))}')
        img, img2 = m.get('image'), m.get('image2')
        if not (isinstance(img, str) and img):
            errors.append(f'{w}：要有 image（圖檔完整路徑）')
        else:
            stem = os.path.splitext(img)[0]
            want = MAT_DIR + mid + ('-1' if img2 is not None else '')
            if stem != want:
                errors.append(f'{w}：image 要是 {want}.<副檔名>（目前是 {img}）')
            check_media(w, img)
        if img2 is not None:
            if not (isinstance(img2, str) and os.path.splitext(img2)[0] == MAT_DIR + mid + '-2'):
                errors.append(f'{w}：image2 要是 {MAT_DIR}{mid}-2.<副檔名>（目前是 {img2!r}）')
            else:
                check_media(w, img2)
            if m.get('imgType') not in (None, '', 'logo'):
                warnings.append(f'{w}：有 image2（答案產品圖）的通常是 logo，目前 imgType 是 {m.get("imgType")}')
        for k, allow in (('domain', DOMAINS), ('imgType', MAT_IMG_TYPES), ('kind', MAT_KINDS)):
            if m.get(k) not in (None, '') and m.get(k) not in allow:
                errors.append(f'{w}：{k} 只能是 {"、".join(allow)}（新收圖可以不寫），目前是 {m.get(k)!r}')
        if 'work' in m and not isinstance(m['work'], str):
            errors.append(f'{w}：work（作品）要是文字，沒有作品就不寫')   # 老大 2026-12-19：新照片先判斷作品與主體
        if not (isinstance(m.get('subject'), str) and m['subject'].strip()):
            errors.append(f'{w}：要有 subject（主體，新收圖由偏執素材控先判斷）')
        if 'fx' in m:
            errors.append(f'{w}：fx 已在 2026-12-19 拿掉，改寫 effect（無特效／馬賽克／放大縮小）與 zoom（放大縮小的起點框）')
        ef = m.get('effect')
        if ef not in MAT_EFFECTS:
            errors.append(f'{w}：effect（特效）要寫，只能是 {"、".join(MAT_EFFECTS)}，目前是 {ef!r}')
        if ef == '放大縮小':
            if not is_box(m.get('zoom')):
                errors.append(f'{w}：effect 是放大縮小時要有 zoom（起點框 [左, 上, 寬, 高]，0～100 的百分比且不能超出畫面），目前是 {m.get("zoom")!r}')
        elif 'zoom' in m:
            errors.append(f'{w}：只有 effect 是放大縮小時才寫 zoom')
        if 'sent' in m and m['sent'] is not True:
            errors.append(f'{w}：sent（已送審查）只能寫 true，沒送就不寫')
        for k in ('solo', 'illus'):
            if not isinstance(m.get(k), bool):
                errors.append(f'{w}：{k} 要是 true 或 false（新收圖寫 false）')
        st = m.get('state')
        if st not in MAT_STATES:
            errors.append(f'{w}：state 只能是 {"、".join(MAT_STATES)}，目前是 {st!r}')
        elif st != '未審查':
            d = m.get('date')
            if not (isinstance(d, str) and re.fullmatch(r'\d{4}-\d{2}-\d{2}', d)):
                errors.append(f'{w}：state 是「{st}」時要有 date（YYYY-MM-DD）')
        if st == '已核准' and m.get('solo') is not True and m.get('illus') is not True:
            errors.append(f'{w}：已核准時 solo（允許單獨出題）、illus（允許作為插圖）至少一個要是 true；兩個都不允許請標「不採用」')
        if 'note' in m and not isinstance(m['note'], str):
            errors.append(f'{w}：note 要是文字')


MUSIC_PATH = 'bank/music.json'
MUSIC_KEYS = {'mid', 'audio', 'year', 'singer', 'title', 'work', 'play', 'state', 'date', 'segments', 'note', 'sent',
              'album', 'albumType', 'release', 'tieIn', 'tieInNote', 'src'}
# 專輯與發行時間（老大 2026-12-27：「我需要知道每一首歌的所屬專輯，還有出場年份」；偏執素材控提欄位），都可省略
MUSIC_ALBUM_TYPES = ['專輯', '單曲', '原聲帶', 'EP', '查無資料']
MUSIC_DATE_RE = r'\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?'
MUSIC_PLAYS = ['空耳', '猜作品', '猜歌手', '猜歌名', '歌詞填空', '系列背景']
SEG_KEYS = {'sid', 'start', 'end', 'part', 'role', 'mode', 'lyrics', 'pause', 'original', 'mondegreen'}
SEG_MODES = ['空耳', '歌詞填空', '倒放']   # 片段玩法膠囊（老大 2026-12-19），一般片段不寫
SEG_ROLES = ['題目', '答案', '素材']   # 片段性質（老大 2026-12-19：「題目、答案、素材三個就好」）
SEG_PARTS = ['前奏', '主歌', '副歌', '中間', '整首']   # 整首：老大 2026-12-19 加的第五種


def load_music():
    """bank/music.json：音樂素材卡（偏執素材控 2026-12-19，格式見 inbox/產出/2026-12-19_偏執素材控_素材卡格式/音樂格式.md）；
    mid 跟圖片素材卡共用一組號碼，不可重複。檔案可以不存在。"""
    if not os.path.isfile(MUSIC_PATH):
        return
    try:
        data = json.loads(read(MUSIC_PATH))
    except Exception as e:
        errors.append(f'{MUSIC_PATH}：JSON 格式錯誤（{e}）')
        return
    if not isinstance(data, list):
        errors.append(f'{MUSIC_PATH}：最外層要是陣列（一首歌一筆）')
        return
    for i, m in enumerate(data):
        w = f'{MUSIC_PATH} 第 {i + 1} 筆'
        if not isinstance(m, dict):
            errors.append(f'{w}：要是物件'); continue
        mid = m.get('mid')
        if not (isinstance(mid, str) and re.fullmatch(r'M-[0-9]{4}', mid)):
            errors.append(f'{w}：mid 要是 M-四位數字（例：M-0119），目前是 {mid!r}'); continue
        w = f'{MUSIC_PATH} {mid}'
        if mid in SEEN_MID:
            errors.append(f'{w}：mid 重複（已在 {SEEN_MID[mid]} 出現；圖片與音樂共用一組號碼）'); continue
        SEEN_MID[mid] = w
        unknown = set(m) - MUSIC_KEYS
        if unknown:
            errors.append(f'{w}：不認得的欄位 {", ".join(sorted(unknown))}')
        if not (isinstance(m.get('audio'), str) and m['audio']):
            errors.append(f'{w}：要有 audio（音檔完整路徑）')
        else:
            check_media(w, m['audio'])
        if not (isinstance(m.get('title'), str) and m['title'].strip()):
            errors.append(f'{w}：要有 title（歌名）')
        for k in ('year', 'singer', 'work', 'note'):
            if k in m and not isinstance(m[k], str):
                errors.append(f'{w}：{k} 要是文字')
        for k in ('album', 'tieInNote'):
            if k in m and not isinstance(m[k], str):
                errors.append(f'{w}：{k} 要是文字')
        if 'albumType' in m and m['albumType'] not in MUSIC_ALBUM_TYPES:
            errors.append(f'{w}：albumType 只能是 {"、".join(MUSIC_ALBUM_TYPES)}，目前是 {m["albumType"]!r}')
        if 'release' in m and not (isinstance(m['release'], str) and (m['release'] == '查無資料' or re.fullmatch(MUSIC_DATE_RE, m['release']))):
            errors.append(f'{w}：release（最早發行時間）要寫 YYYY、YYYY-MM、YYYY-MM-DD 或「查無資料」，目前是 {m["release"]!r}')
        if 'tieIn' in m and not (isinstance(m['tieIn'], str) and (m['tieIn'] in ('', '查無資料') or re.fullmatch(MUSIC_DATE_RE, m['tieIn']))):
            errors.append(f'{w}：tieIn（作品首播或上映時間）要寫 YYYY、YYYY-MM、YYYY-MM-DD、「查無資料」或空字串，目前是 {m["tieIn"]!r}')
        if 'src' in m and not (isinstance(m['src'], list) and all(isinstance(u, str) and u.strip() for u in m['src'])):
            errors.append(f'{w}：src（資料來源）要是文字清單（純資料，不是素材引用）')
        if 'sent' in m and m['sent'] is not True:
            errors.append(f'{w}：sent（已送審查）只能寫 true，沒送就不寫')
        if m.get('play') not in (None, '') and m.get('play') not in MUSIC_PLAYS:
            errors.append(f'{w}：play 只能是 {"、".join(MUSIC_PLAYS)}（新歌可以不寫），目前是 {m.get("play")!r}')
        st = m.get('state')
        if st not in MAT_STATES:
            errors.append(f'{w}：state 只能是 {"、".join(MAT_STATES)}，目前是 {st!r}')
        elif st != '未審查' and not (isinstance(m.get('date'), str) and re.fullmatch(r'\d{4}-\d{2}-\d{2}', m['date'])):
            errors.append(f'{w}：state 是「{st}」時要有 date（YYYY-MM-DD）')
        segs = m.get('segments', [])
        if not isinstance(segs, list):
            errors.append(f'{w}：segments 要是清單'); continue
        sids = set()
        for g in segs:
            if not isinstance(g, dict):
                errors.append(f'{w}：segments 每一段要是物件'); continue
            sid = g.get('sid')
            gw = f'{w} 片段 {sid}'
            if not (isinstance(sid, str) and re.fullmatch(re.escape(mid) + r'-[0-9]{2}', sid)):
                errors.append(f'{w}：片段編號 sid 要是 {mid}-01 這種（目前是 {sid!r}）')
            elif sid in sids:
                errors.append(f'{gw}：sid 重複')
            else:
                sids.add(sid)
            extra = set(g) - SEG_KEYS
            if extra:
                errors.append(f'{gw}：不認得的欄位 {", ".join(sorted(extra))}')
            st_, en = g.get('start'), g.get('end')
            num = lambda v: isinstance(v, (int, float)) and not isinstance(v, bool)
            if not (num(st_) and num(en) and 0 <= st_ < en):
                errors.append(f'{gw}：start、end 要是秒數，而且 end 大於 start')
            if g.get('role') not in SEG_ROLES:
                errors.append(f'{gw}：role（片段性質）要寫，只能是 {"、".join(SEG_ROLES)}，目前是 {g.get("role")!r}')
            mode = g.get('mode')
            if 'mode' in g and mode not in SEG_MODES:
                errors.append(f'{gw}：mode（片段玩法）只能是 {"、".join(SEG_MODES)}，一般片段不寫；目前是 {mode!r}')
            fill_keys = [k for k in ('lyrics', 'pause') if k in g]   # 老大 2026-12-19：空耳題不應該有暫停點
            if fill_keys and mode != '歌詞填空':
                errors.append(f'{gw}：{"、".join(fill_keys)} 只有 mode 是歌詞填空的片段才寫（空耳不設暫停點）')
            text_keys = [k for k in ('original', 'mondegreen') if k in g]
            if text_keys and mode not in ('空耳', '歌詞填空'):
                errors.append(f'{gw}：{"、".join(text_keys)} 只有 mode 是空耳或歌詞填空的片段才寫')
            # 老大 2026-12-21：外文歌空耳猜作品、不用原文 → 整首 play 是猜作品時，空耳片段可以不寫 original
            need = ('mondegreen',) if m.get('play') == '猜作品' else ('original', 'mondegreen')
            if mode == '空耳' and not all(isinstance(g.get(k), str) and g[k].strip() for k in need):
                if m.get('play') == '猜作品':
                    errors.append(f'{gw}：空耳片段要有 mondegreen（空耳歌詞）')
                else:
                    errors.append(f'{gw}：空耳片段要有 original（原歌詞）和 mondegreen（空耳歌詞）（整首 play 是猜作品時 original 可以不寫）')
            # 老大 2026-12-21：「一首歌當中，只有1個片段時，限定只能是【素材】」「空耳/填空片段固定為【素材】」
            if g.get('role') in SEG_ROLES and g.get('role') != '素材':
                if len(segs) == 1:
                    errors.append(f'{gw}：一首歌只有 1 個片段時，role 只能是素材（2 個片段以上才能選題目、答案）')
                elif mode in ('空耳', '歌詞填空'):
                    errors.append(f'{gw}：mode 是{mode}的片段，role 只能是素材')
            if g.get('part') not in SEG_PARTS:
                errors.append(f'{gw}：part 只能是 {"、".join(SEG_PARTS)}，目前是 {g.get("part")!r}')
            if 'pause' in g and not (num(g['pause']) and num(st_) and num(en) and st_ < g['pause'] < en):
                errors.append(f'{gw}：pause（暫停秒數）要在 start 和 end 之間')
            for k in ('lyrics', 'original', 'mondegreen'):
                if k in g and not isinstance(g[k], str):
                    errors.append(f'{gw}：{k} 要是文字')



VIDEO_PATH = 'bank/videos.json'
VIDEO_KEYS = {'mid', 'video', 'work', 'subject', 'segments', 'note'}
VSEG_KEYS = {'sid', 'start', 'end', 'role', 'subject', 'state', 'date', 'sent', 'pause'}


def load_videos():
    """bank/videos.json：影片素材卡（偏執素材控 2026-12-21，格式見 inbox/產出/2026-12-19_偏執素材控_素材卡格式/影片格式.md）；
    mid 跟圖片、音樂素材卡共用一組號碼，不可重複。檔案可以不存在。
    2026-12-21 晚上改版（老大指示影片每一段獨立審查）：審查狀態 state、date、sent 移到片段；影片層拿掉 domain、masks；片段 role 一律「素材」。"""
    if not os.path.isfile(VIDEO_PATH):
        return
    try:
        data = json.loads(read(VIDEO_PATH))
    except Exception as e:
        errors.append(f'{VIDEO_PATH}：JSON 格式錯誤（{e}）')
        return
    if not isinstance(data, list):
        errors.append(f'{VIDEO_PATH}：最外層要是陣列（一支影片一筆）')
        return
    num = lambda v: isinstance(v, (int, float)) and not isinstance(v, bool)
    for i, m in enumerate(data):
        w = f'{VIDEO_PATH} 第 {i + 1} 筆'
        if not isinstance(m, dict):
            errors.append(f'{w}：要是物件'); continue
        mid = m.get('mid')
        if not (isinstance(mid, str) and re.fullmatch(r'M-[0-9]{4}', mid)):
            errors.append(f'{w}：mid 要是 M-四位數字（例：M-0315），目前是 {mid!r}'); continue
        w = f'{VIDEO_PATH} {mid}'
        if mid in SEEN_MID:
            errors.append(f'{w}：mid 重複（已在 {SEEN_MID[mid]} 出現；圖片、音樂、影片共用一組號碼）'); continue
        SEEN_MID[mid] = w
        unknown = set(m) - VIDEO_KEYS
        if unknown:
            errors.append(f'{w}：不認得的欄位 {", ".join(sorted(unknown))}')
        if not (isinstance(m.get('video'), str) and m['video']):
            errors.append(f'{w}：要有 video（影片完整路徑）')
        else:
            check_media(w, m['video'])
        if not (isinstance(m.get('subject'), str) and m['subject'].strip()):
            errors.append(f'{w}：要有 subject（主體）')
        for k in ('work', 'note'):
            if k in m and not isinstance(m[k], str):
                errors.append(f'{w}：{k} 要是文字')
        segs = m.get('segments', [])
        if not isinstance(segs, list):
            errors.append(f'{w}：segments 要是清單')
            segs = []
        sids = set()
        for g in segs:
            if not isinstance(g, dict):
                errors.append(f'{w}：segments 每一段要是物件'); continue
            sid = g.get('sid')
            gw = f'{w} 片段 {sid}'
            if not (isinstance(sid, str) and re.fullmatch(re.escape(mid) + r'-[0-9]{2}', sid)):
                errors.append(f'{w}：片段編號 sid 要是 {mid}-01 這種（目前是 {sid!r}）')
            elif sid in sids:
                errors.append(f'{gw}：sid 重複')
            else:
                sids.add(sid)
            extra = set(g) - VSEG_KEYS
            if extra:
                errors.append(f'{gw}：不認得的欄位 {", ".join(sorted(extra))}')
            st_, en = g.get('start'), g.get('end')
            if not (num(st_) and num(en) and 0 <= st_ < en):
                errors.append(f'{gw}：start、end 要是秒數，而且 end 大於 start')
            if 'pause' in g and not (num(g['pause']) and num(st_) and num(en) and st_ < g['pause'] < en):
                errors.append(f'{gw}：pause（暫停秒數）要是數字，而且在 start 和 end 之間')
            if g.get('role') != '素材':
                errors.append(f'{gw}：role（片段性質）一律寫「素材」（每一段獨立審查，老大 2026-12-21），目前是 {g.get("role")!r}')
            if 'subject' in g and not isinstance(g['subject'], str):
                errors.append(f'{gw}：subject（主體）要是文字，可以空白')
            if 'sent' in g and g['sent'] is not True:
                errors.append(f'{gw}：sent（已送審查）只能寫 true，沒送就不寫')
            gst = g.get('state')
            if gst not in MAT_STATES:
                errors.append(f'{gw}：state 只能是 {"、".join(MAT_STATES)}，目前是 {gst!r}')
            elif gst != '未審查' and not (isinstance(g.get('date'), str) and re.fullmatch(r'\d{4}-\d{2}-\d{2}', g['date'])):
                errors.append(f'{gw}：state 是「{gst}」時要有 date（YYYY-MM-DD）')


def mat_usable(mid, use):
    """素材能不能用：use＝'solo'（出題卡單獨出題）或 'illus'（當插圖）"""
    m = MATERIALS.get(mid)
    return bool(m) and m.get('state') == '已核准' and m.get(use) is True


def want_mid(where, m, label):
    if not (isinstance(m, str) and re.fullmatch(r'M-[0-9]{4}', m)):
        errors.append(f'{where}：{label} 的 mid 格式要是 M-0001 這種（四位半形數字），目前是 {m!r}')
    else:
        PENDING_MID.append((where, m, label))   # 素材卡全部載完再確認存在、能不能當插圖


def asks_of(el):
    """這張出題卡要出的內建提問（asks，中二命題員 2026-12-19 方案第八節）：只出列出的，沒寫或空清單＝不出"""
    lst = el.get('asks') if isinstance(el.get('asks'), list) else []
    return [a for a in ASKS if a in lst and has_data(el, a)]


def has_data(el, a):
    has = {'猜人物': bool(el.get('people')), '猜作品': bool(el.get('work')), '猜台詞': bool(el.get('quote')),
           '猜招式': bool(el.get('move')), '猜品牌': bool(el.get('brand')), '猜物品': bool(el.get('item')), '猜地點': bool(el.get('place'))}
    return has[a]


def expand_element(el):
    """出題卡依提問方式展開成題目；圖、特效、放大縮小起點都來自素材卡（2026-12-19 一張圖一種特效）。
    和投影 js/core.js 的 Q.expandElement 相同（浮誇舞台師 2026-12-19 改成讀素材卡 effect／zoom 與出題卡 asks）。
    素材未核准或不允許單獨出題時照樣展開（題號要給關卡檢查用），投影不出這些題，由 main() 統一警告。"""
    out = []
    mat = MATERIALS.get(el.get('mid')) or {}
    focus = mat.get('zoom') if mat.get('effect') == '放大縮小' else None
    work = f"《{el['work']}》" if el.get('work') else ''
    join = lambda *a: '　'.join(x for x in a if x)
    img = lambda text: {'image': mat.get('image', ''), 'text': text} if mat.get('image') else text

    def fx(ask):
        # 特效由素材卡決定（一張圖一種）；要出哪些提問看 asks（內建提問已由 asks_of 篩過，自訂提問也要列在 asks 才出）
        if ask not in ASKS and ask not in (el.get('asks') if isinstance(el.get('asks'), list) else []):
            return []
        name = MAT_EFFECT_NAMES.get(mat.get('effect'))
        if not name:
            return []
        only = ASKS[ask][2] if ask in ASKS else None
        if only and name not in only:      # 這種提問不允許的特效（例：猜台詞不能放大縮小）改用該提問的預設
            name = ASKS[ask][1][0]
        return [SHOWS[name]] if name != '放大縮小' or focus else []

    def base(suffix, play, ask=None):
        return {'id': f"{el['id']}-{suffix}", 'group': el['id'], 'generated': True, 'play': play, 'mid': el.get('mid'),
                'level': (el.get('levels') or {}).get(play) or ASKS[ask or play][0], 'domain': el.get('domain'),
                'tags': el.get('tags', []), 'status': el.get('status', 'on')}

    def opn(suffix, ask, text, answer, **extra):
        effects = fx(ask)
        if effects:
            out.append(dict(base(suffix, ask), type='open', question=img(text), answer=answer, effects=effects, focusBox=focus, **extra))
    asks = asks_of(el)
    if '猜作品' in asks:
        opn('work', '猜作品', '這是哪部作品？', el['work'], note=el.get('workNote', ''))
    if '猜人物' in asks:
        for i, pp in enumerate(el.get('people', [])):
            opn(f'person{i + 1}', '猜人物', pp.get('ask') or '這個角色是誰？', pp.get('name', ''), note=join(work, pp.get('note')))
    if '猜台詞' in asks:
        qt = el['quote']
        effects = fx('猜台詞')
        if effects:
            common = dict(type='fill', image=mat.get('image', ''), quote=qt['text'], segments=split_quote(qt['text']), before=qt.get('before', ''), after=qt.get('after', ''), effects=effects, focusBox=focus)
            if (qt.get('audio') or {}).get('audio') if isinstance(qt.get('audio'), dict) else False:
                common['revealAudio'] = qt['audio']   # 台詞原音：公布答案時播一次（浮誇舞台師 2026-12-28，與 js/core.js 同步）
            long = quote_len(qt['text']) > 10
            # 兩階段提示（老大 2026-12-24，舞台師轉）：hint＝第二階段露出的開頭字、hintBefore＝第二階段顯示的前一句，二選一；
            # 有其中一個時整句全空格（mode 'all'），不走 fill、blanks，hints 設 0
            stage = {}
            qwhere = f"出題卡 {el.get('id')} quote"
            has_h, has_hb = bool(str(qt.get('hint') or '').strip()), bool(str(qt.get('hintBefore') or '').strip())
            if has_h and has_hb:
                errors.append(f'{qwhere}：hint 和 hintBefore 只能二選一')
            elif has_h:
                if not isinstance(qt['hint'], str) or not str(qt['text']).startswith(qt['hint']) or qt['hint'] == qt['text']:
                    errors.append(f'{qwhere}：quote.hint 要是台詞開頭')
                else:
                    stage = {'stageHint': qt['hint']}
            elif has_hb:
                if not isinstance(qt['hintBefore'], str):
                    errors.append(f'{qwhere}：quote.hintBefore 要是文字')
                else:
                    stage = {'stageBefore': qt['hintBefore']}
            elif not (isinstance(qt.get('blanks'), str) and re.search(r'［[^］]+］', qt['blanks'])) and (common.get('revealAudio') or not qt.get('fill')):
                # 猜台詞一律三下（老大 2026-12-30 舞台師卡片「一律三下（建議）」：「[按一下]後照片和圖片字卡同時出來，[第二下]短提示提示，
                # [第三下]解答+播原音」）：沒寫 hint／hintBefore 時，有原音、或沒有挖空（fill、blanks）的整句猜台詞，都走兩階段、自動露開頭字；
                # 與 js/core.js expandElement 同步（bl 的判斷照 js 的 /［[^］]+］/，這裡 bl 還沒算，直接看 qt['blanks']）；
                # 有指定空格（blanks 含［…］）時一律照空格出題、不自動露開頭字，有原音照樣公布時播（老大在編輯頁用 [ ] 指定挖空，舞台師 2026-12-30 轉）
                stage = auto_hint(qt['text']) or {}
            bl = qt.get('blanks') if isinstance(qt.get('blanks'), str) else ''
            if 'blanks' in qt and qt['blanks'] is not None:
                where = f"出題卡 {el.get('id')} quote.blanks"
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
            if stage:
                out.append(dict(base('quote', '猜台詞'), **common, mode='all', hints=0, **stage,
                                ask=qt.get('ask') or ('全文背誦：這一幕的經典台詞是？' if long else '這一幕的經典台詞是？'), note=join(work, qt.get('original'), qt.get('note'))))
            elif bl:
                plain = re.sub(r'[［］]', '', bl)
                out.append(dict(base('quote', '猜台詞'), **dict(common, quote=plain, segments=split_quote(plain)),
                                question=re.sub(r'［([^］]+)］', r'{\1}', bl), ask=qt.get('ask') or '空格裡的台詞是什麼？', title=el.get('work', ''), note=join(work, qt.get('original'), qt.get('note'))))
            elif qt.get('fill'):
                out.append(dict(base('quote', '台詞填空', '猜台詞'), **common, mode='pick', ask=qt.get('ask') or '台詞填空', title=el.get('work', ''), note=join(qt.get('original'), qt.get('note'))))
            else:
                out.append(dict(base('quote', '猜台詞'), **common, mode='all', hints=2 if long else 0,
                                ask=qt.get('ask') or ('全文背誦：這一幕的經典台詞是？' if long else '這一幕的經典台詞是？'), note=join(work, qt.get('original'), qt.get('note'))))
    if '猜招式' in asks:
        opn('move', '猜招式', '這是什麼招式？', el['move'], note=work)
    if '猜品牌' in asks:
        ans = {'image': mat['image2'], 'text': el['brand']} if mat.get('image2') else el['brand']
        opn('brand', '猜品牌', el.get('brandAsk') or '這是哪個品牌？', ans, note=el.get('brandNote', ''))
    if '猜物品' in asks:
        opn('item', '猜物品', el.get('itemAsk') or '放大的是什麼東西？', el['item'], note=el.get('itemNote', ''))
    for i, c in enumerate(el.get('asksCustom') or []):  # 自訂提問：id「出題卡-c1」、play「自訂提問」、問答題（js/core.js 同步）
        effects = fx(c.get('name'))
        if effects and c.get('ask') and c.get('answer'):
            out.append(dict(base(f'c{i + 1}', '自訂提問', '猜人物'), level=(el.get('levels') or {}).get(c['name']) or 2, type='open', question=img(c['ask']),
                            answer=c['answer'], note=join(work, c.get('note')), effects=effects, focusBox=focus))
    if '猜地點' in asks:
        opn('place', '猜地點', el.get('placeAsk') or '這是哪裡？', el['place'], note=el.get('placeNote', ''))
    for q in out:
        for k in [k for k, v in q.items() if v is None]:
            q.pop(k)
    return out


SEEN_MID = {}
PENDING_MID = []   # 一般題目 question／answer／wrong 的 mid（插圖），載完全部素材卡後檢查
CARD_MID = {}      # 出題卡 id → mid（給 check_review、關卡檢查判斷素材是否已核准）


def check_element(where, el):
    if 'shows' in el:
        errors.append(f'{where}：shows 已在 2026-12-19 改成 asks，請改寫 "asks": ["猜人物", …]（只列要出的提問；特效看素材卡 effect）')
    old = set(el) & REMOVED_KEYS
    if old:
        errors.append(f'{where}：出題卡不能再有 {", ".join(sorted(old))}（2026-12-19 素材卡改版：圖、範圍與特效框、圖片類型、待修都搬到 bank/materials.json）')
    unknown = set(el) - ELEMENT_KEYS - REMOVED_KEYS - {'shows'}
    if unknown:
        errors.append(f'{where}：出題卡有不認得的欄位 {", ".join(sorted(unknown))}')
    m = el.get('mid')
    if not (isinstance(m, str) and re.fullmatch(r'M-[0-9]{4}', m)):
        errors.append(f'{where}：出題卡要有 mid（素材編號，例：M-0001），目前是 {m!r}')
    elif m not in MATERIALS:
        errors.append(f'{where}：mid {m} 不在 {MATERIALS_PATH}')
    names = set()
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
    if 'asks' in el:
        al = el['asks']
        if not isinstance(al, list) or any(not isinstance(x, str) for x in al):
            errors.append(f'{where}：asks 要是提問清單，例如 ["猜人物", "猜作品"]')
        else:
            for x in al:
                if x in ASKS:
                    if not has_data(el, x):
                        errors.append(f'{where}：asks 有「{x}」，但出題卡沒有對應的資料欄位')
                elif x not in cnames:
                    errors.append(f'{where}：asks 的「{x}」不是 {"、".join(ASKS)}，也不是 asksCustom 的 name')
            if len(set(al)) != len(al):
                errors.append(f'{where}：asks 有重複的提問')
    for pp in el.get('people', []):
        if not isinstance(pp, dict) or not str(pp.get('name', '')).strip():
            errors.append(f'{where}：people 每個人物都要有 name'); continue
        extra = set(pp) - PEOPLE_KEYS
        if extra:
            errors.append(f'{where}：people「{pp["name"]}」不能有 {", ".join(sorted(extra))}（region、pos 已拿掉，範圍改用素材卡特效框）')
    if el.get('quote') and not str(el['quote'].get('text', '')).strip():
        errors.append(f'{where}：quote 需要 text')
    qa = el['quote'].get('audio') if isinstance(el.get('quote'), dict) else None
    if qa is not None:   # 台詞原音（老大 2026-12-28：「上傳的是音檔，當作猜台詞的答案」）
        num = lambda v: isinstance(v, (int, float)) and not isinstance(v, bool)
        if not isinstance(qa, dict):
            errors.append(f'{where}：quote.audio 要是 {{"audio": 路徑, "start": 秒, "end": 秒}}')
        else:
            extra = set(qa) - {'audio', 'start', 'end'}
            if extra:
                errors.append(f'{where}：quote.audio 只能有 audio、start、end（目前多了 {", ".join(sorted(extra))}）')
            ap = qa.get('audio')
            if not (isinstance(ap, str) and ap.lower().endswith(('.mp3', '.mp4'))):
                errors.append(f'{where}：quote.audio 的 audio 要是 mp3 或 mp4 檔案路徑，目前是 {ap!r}')
            else:
                check_media(where, ap)
            for k in ('start', 'end'):
                if k in qa and not (num(qa[k]) and qa[k] >= 0):
                    errors.append(f'{where}：quote.audio 的 {k} 要是 0 以上的秒數')
            if num(qa.get('start')) and num(qa.get('end')) and qa['end'] <= qa['start']:
                errors.append(f'{where}：quote.audio 的 end 要大於 start')
    qs = expand_element(el)
    if not qs:
        warnings.append(f'{where}：出題卡所有組合都關閉了，不會出題')
    return qs


def check_mid_use(banks):
    """一般題目的插圖 mid 要存在；素材能不能用（出題卡要允許單獨出題、插圖要允許作為插圖），
    不能用的題目投影不出：只警告；排進關卡的，STRICT_ROUNDS 打開後才擋（中二命題員方案第五節）"""
    in_round = set()
    if os.path.isfile('bank/rounds.json'):
        try:
            rd = json.loads(read('bank/rounds.json'))
            for r in rd.get('rounds', []) + rd.get('freeRounds', []) + ([rd['demo']] if rd.get('demo') else []):
                in_round.update(i for i in r.get('ids', []) if isinstance(i, str))
        except Exception:
            pass        # rounds.json 的格式問題由 check_rounds 回報
    bad = {'solo': {}, 'illus': {}}
    for where, m, label in PENDING_MID:
        if m not in MATERIALS:
            errors.append(f'{where}：{label} 的 mid {m} 不在 {MATERIALS_PATH}')
        elif not mat_usable(m, 'illus'):
            bad['illus'].setdefault(m, []).append(where.split(' ')[-1])
    for qs in banks.values():
        for q in qs:
            if q.get('generated') and q.get('mid') in MATERIALS and not mat_usable(q['mid'], 'solo'):
                bad['solo'].setdefault(q['mid'], []).append(q['id'])
    why = {'solo': '允許單獨出題', 'illus': '允許作為插圖'}
    for use, mids in bad.items():
        for m, ids in sorted(mids.items()):
            st = MATERIALS[m].get('state')
            msg = f'素材 {m}（{st}）還不能{why[use]}，引用它的題目投影不會出：{"、".join(ids[:6])}{"…" if len(ids) > 6 else ""}'
            hit = [i for i in ids if i in in_round]
            if hit and STRICT_ROUNDS:
                errors.append(msg + f'；排進關卡的有 {"、".join(hit[:6])}')
            else:
                warnings.append(msg + (f'；其中排進關卡的有 {len(hit)} 題（素材重審期間先不擋）' if hit else ''))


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
    load_materials()
    load_music()
    load_videos()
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
                    errors.append(f'{ew}：出題卡 id 格式要是 {key}-001 這種形式')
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
    files = ['index.html', 'presenter.html', 'templates.html', 'manifest.webmanifest', 'bank/tags.json', 'bank/rounds.json'] + ([MATERIALS_PATH] if os.path.isfile(MATERIALS_PATH) else [])
    # 各組手機頁（F-12 手機搶答，浮誇舞台師 2026-12-21）：檔案存在才加，避免還沒推送前離線清單列到不存在的檔案
    files += [f for f in ['team.html'] if os.path.isfile(f)]
    # 老大的審定紀錄（只顯示已核准關卡，浮誇舞台師 2026-12-31 提）：投影端離線也要讀得到；檔案可以不存在，存在才加
    files += [f for f in ['bank/review.json'] if os.path.isfile(f)]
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



# 每關四種作答方式（老大 2026-12-27）：是非、選擇、問答（含填空）、排順序各至少 1 題；只提醒不擋。
# 同一關（ids 不變）提醒過一次就不再提醒，關卡拆掉重組（ids 改變）才再提醒；紀錄檔由 main() 寫入（衍生檔）。
ANSWER_KINDS = (('是非', ('truefalse',)), ('選擇', ('choice',)), ('問答', ('open', 'fill')), ('排順序', ('order',)))
# 哪種關卡要哪些作答方式，寫在規則表 tools/作答方式規則.json（老大 2026-12-29：規則做成一張表、檢查程式照表讀，表由甩鍋總監維護）；
# 新增關卡種類（例：日文、韓文流行）只要改表，不用改程式。
ANSWER_RULES = 'tools/作答方式規則.json'
ANSWER_MIX_LOG = 'tools/作答方式提醒紀錄.json'
answer_mix_now = None   # check_answer_mix 算出的 {關卡 key: ids 指紋}；None＝這次沒有檢查，不寫紀錄
ROUND_TYPES = {'choice': ('choice', 'order'), 'open': ('open', 'fill'), 'mixed': None}   # 選擇關卡可放排順序題（所有人一起答）
ROUND_SLOTS = ('demo', 'warmup', 'main', 'music')
# 老大 2026-12-27 指定整組同類：中二之魂（全動漫）、音樂派對（全音樂）、知識王（全知識）；不提醒第 2 關暖場、第 9～10 關音樂（中二命題員提）
THEMED_GROUPS = {'g02', 'g04', 'g05'}
# 老大 2026-12-31 指定 1/1 活動 3 組排法（第 1 關最簡單、音樂放最後、中間打散）：闔家歡樂 g03 也不提醒第 2 關暖場（第 9～10 關音樂照常提醒）
NO_WARMUP_GROUPS = THEMED_GROUPS | {'g03'}


def check_free_rounds(data, banks):
    """bank/rounds.json 的 freeRounds（各類型關卡；make_free_rounds.py 2026-12-30 停用，改成手動維護）：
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


def song_keys(path=None):
    """音樂素材卡的「同一首歌」比對鍵：{素材編號: (歌名, 歌手)}，去掉空白、標點、大小寫（老大 2026-12-31 卡片「加（建議）」：
    同歌名同歌手、素材編號不同也提醒；例：Butter-Fly 有 M-0306、M-0370 兩張）。檔案不存在或讀不到就回空的。"""
    path = path or MUSIC_PATH
    try:
        items = json.loads(read(path)) if os.path.isfile(path) else []
    except Exception:
        return {}
    n = lambda x: re.sub(r'[\s〈〉《》「」（）()\[\]【】\-－‐・·.,，、!！?？\'’"“”~～:：/]', '', str(x or '')).lower()
    return {x['mid']: (n(x.get('title')), n(x.get('singer'))) for x in items
            if isinstance(x, dict) and x.get('mid') and n(x.get('title'))}


def check_unique(data, qall, songs=None):
    """唯一原則（老大 2026-12-30，中二命題員轉：「所有題目(出題素材)具備唯一性，依照規則分類組成關卡，再依照活動要求組成題組，
    所以不應該有重複出現」；卡片「寫進規則＋加檢查」「照計畫全部做」）：
    ① rounds、freeRounds、示範關全部算，同一題號只能在一關 ② 同一關卡只能排進一個題組（示範關除外）——這兩項是錯誤，
    重整期間（ROUNDS_PAUSED）由 main() 彙總成一則提醒 ③ 同一素材（素材編號 mid；歌曲題的 mid 就是那首歌）只在一關——只提醒不擋。
    記憶考驗（玩法含「記憶」）同一張圖可以重複（老大 2026-12-26），三項都不算。"""
    rs = [r for r in data.get('rounds', []) + data.get('freeRounds', []) if isinstance(r, dict)]
    if isinstance(data.get('demo'), dict):
        rs.append(data['demo'])
    mem = lambda q: '記憶' in str(q.get('play', ''))
    where_q, where_m = {}, {}
    for r in rs:
        k = r.get('key')
        ids = r.get('ids') or []
        if not isinstance(ids, list):
            continue
        for i in dict.fromkeys(ids):
            q = qall.get(i, {})
            if mem(q):
                continue
            where_q.setdefault(i, []).append(k)
            m = q.get('mid')   # 只看素材編號：動漫題的 group 是作品名，同作品不同題不算重複
            if m:
                where_m.setdefault(m, [])
                if k not in where_m[m]:
                    where_m[m].append(k)
    for i, ks in where_q.items():
        if len(ks) > 1:
            errors.append(f'bank/rounds.json：題目 {i} 出現在 {len(ks)} 關（{"、".join(map(str, ks))}），唯一原則一題只能在一關')
    in_g = {}
    for g in data.get('groups', []):
        if isinstance(g, dict) and isinstance(g.get('rounds'), list):
            for k in dict.fromkeys(g['rounds']):
                if k != 'demo':
                    in_g.setdefault(k, []).append(g.get('name') or g.get('key'))
    for k, gs in in_g.items():
        if len(gs) > 1:
            errors.append(f'bank/rounds.json：關卡 {k} 排進 {len(gs)} 個題組（{"、".join(map(str, gs))}），唯一原則一關只能在一個題組（示範關除外）')
    dup = {m: ks for m, ks in where_m.items() if len(ks) > 1}
    if dup:
        ex = '；'.join(f'{m}（{"、".join(map(str, ks))}）' for m, ks in list(dup.items())[:8])
        warnings.append(f'bank/rounds.json：{len(dup)} 份素材出現在不只一關（唯一原則：同一素材只在一關，只提醒不擋），例如 {ex}')
    # 同一首歌有兩張以上素材卡（編號不同、同歌名同歌手），排在關卡裡就提醒（只提醒不擋；老大 2026-12-31）
    songs = song_keys() if songs is None else songs
    same = {}
    for m, ks in where_m.items():
        if m in songs:
            same.setdefault(songs[m], []).append((m, ks))
    same = [v for v in same.values() if len(v) > 1]
    if same:
        ex = '；'.join('、'.join(f'{m}：{"、".join(map(str, ks))}' for m, ks in v) for v in same[:8])
        warnings.append(f'bank/rounds.json：{len(same)} 首歌有兩張以上素材卡（編號不同、同歌名同歌手）排在關卡裡（唯一原則：同一首歌只在一關，只提醒不擋），例如 {ex}')


def check_answer_mix(data, qall):
    """排進題組的關卡，作答方式各至少 1 題；提醒過的關卡（ids 指紋相同）不再提醒。
    老大 2026-12-27 晚上：一般關卡四種；系列關卡與音樂關卡只要選擇、排順序、問答（「不用是非題，選擇排序問答，用這三種」
    「音乐题的话就不要用是非题了」）；只排在「音樂派對」題組（g04）的關卡不提醒（「音乐派对的话……不需要照每个答题方式都有的去组关卡。
    其他四关就好了」）；沒排進題組的關卡不提醒（中二命題員轉）。"""
    global answer_mix_now
    rules = load_answer_rules()
    if rules is None:
        return
    skip, table = rules
    try:
        done = json.loads(read(ANSWER_MIX_LOG)) if os.path.isfile(ANSWER_MIX_LOG) else {}
        if not isinstance(done, dict):
            done = {}
    except Exception:
        done = {}
    now = {}
    in_group = set()   # 排在「不檢查的題組」以外題組的關卡
    for g in data.get('groups', []):
        if isinstance(g, dict) and g.get('key') not in skip and isinstance(g.get('rounds'), list):
            in_group.update(x for x in g['rounds'] if isinstance(x, str))
    for r in data.get('rounds', []) + ([data['demo']] if isinstance(data.get('demo'), dict) else []):
        k, ids = r.get('key'), r.get('ids') or []
        if not k or not isinstance(ids, list) or k not in in_group:
            continue
        rule = next(x for x in table if answer_rule_match(x, r))   # 由上往下第一列符合的（最後一列一定符合）
        kinds = [x for x in ANSWER_KINDS if x[0] in rule['要有']]
        ov = r.get('override') or {}
        have = set()
        for i in ids:
            o = ov.get(i) if isinstance(ov.get(i), dict) else {}
            have.add(o.get('type') or qall.get(i, {}).get('type'))
        miss = [n for n, ts in kinds if not have & set(ts)]
        if rule.get('關卡') and not rule['要有']:
            # 單一題材例外列：不要求種類，但同一關只能有一種作答方式（老大 2026-12-31；問答含填空算同一種）
            used = [n for n, ts in ANSWER_KINDS if have & set(ts)]
            miss = [f'只能一種作答方式，目前混了 {"、".join(used)}'] if len(used) > 1 else []
        if not miss:
            continue
        fp = hashlib.sha1(json.dumps(sorted(ids), ensure_ascii=False).encode('utf-8')).hexdigest()[:12]   # 只換順序不算重組
        now[k] = fp
        if done.get(k) != fp:
            warnings.append(f"bank/rounds.json「{r.get('name', k)}」：{'' if miss[0].startswith('只能') else '缺 '}{'、'.join(miss)}（{rule['名稱']}；這關沒重組前只提醒這一次）")
    answer_mix_now = now


ANSWER_RULE_FLAGS = {'系列': lambda r: r.get('series') is True, '音樂': lambda r: r.get('music') is True or r.get('domain') == '音樂'}


def answer_rule_match(rule, r):
    """規則表的一列符不符合這一關：關卡（關卡 key）、主題（關卡 topic）或條件（系列、音樂）任一個符合就算；三個都沒寫的是預設列
    （「關卡」欄：老大 2026-12-31 卡片「主題關可以例外（建議）」，單一題材知識關只列指定的關卡）"""
    keys, topics, flags = rule.get('關卡') or [], rule.get('主題') or [], rule.get('條件') or []
    if not keys and not topics and not flags:
        return True
    return r.get('key') in keys or r.get('topic') in topics or any(ANSWER_RULE_FLAGS[f](r) for f in flags)


def load_answer_rules():
    """讀作答方式規則表；格式錯就記錯誤（擋下），回傳 None 表示這次不檢查作答方式"""
    where = ANSWER_RULES
    try:
        d = json.loads(read(ANSWER_RULES))
    except Exception as e:
        errors.append(f'{where}：讀不到或不是正確的 JSON（{e}）')
        return None
    if not isinstance(d, dict):
        errors.append(f'{where}：最外層要是 {{…}}（含「不檢查的題組」「規則」）')
        return None
    names = [n for n, _ in ANSWER_KINDS]
    skip, table = d.get('不檢查的題組', []), d.get('規則')
    bad = []
    if not isinstance(skip, list) or not all(isinstance(x, str) for x in skip):
        bad.append('「不檢查的題組」要是題組 key 的清單')
    if not isinstance(table, list) or not table:
        bad.append('「規則」要是至少一列的清單')
        table = []
    for n, x in enumerate(table, 1):
        if not isinstance(x, dict):
            bad.append(f'第 {n} 列格式不對')
            continue
        extra = set(x) - {'名稱', '關卡', '主題', '條件', '要有', '來源'}
        if extra:
            bad.append(f'第 {n} 列有不認得的欄位：{"、".join(sorted(extra))}（只能寫 名稱、關卡、主題、條件、要有、來源）')
        if n < len(table) and not (x.get('關卡') or x.get('主題') or x.get('條件')):
            bad.append(f'第 {n} 列沒寫關卡、主題或條件：只有最後一列可以是預設列，不然下面的規則都不會用到')
        if not isinstance(x.get('名稱'), str) or not x['名稱'].strip():
            bad.append(f'第 {n} 列要有「名稱」')
        need = x.get('要有')
        if not isinstance(need, list) or any(k not in names for k in need) or (not need and not x.get('關卡')):
            bad.append(f'第 {n} 列「要有」只能寫 {"、".join(names)}，至少一種（只有寫了「關卡」的例外列可以空著，表示同一關只能有一種作答方式）')
        elif not need and (x.get('主題') or x.get('條件')):
            bad.append(f'第 {n} 列「要有」空著的例外列只能寫「關卡」，不能寫主題或條件（例外只限指定的關卡，老大 2026-12-31）')
        for key in ('關卡', '主題', '條件'):
            v = x.get(key, [])
            if not isinstance(v, list) or not all(isinstance(t, str) for t in v):
                bad.append(f'第 {n} 列「{key}」要是文字清單')
        if any(f not in ANSWER_RULE_FLAGS for f in x.get('條件') or [] if isinstance(f, str)):
            bad.append(f'第 {n} 列「條件」只能寫 {"、".join(ANSWER_RULE_FLAGS)}')
    if table and isinstance(table[-1], dict) and (table[-1].get('關卡') or table[-1].get('主題') or table[-1].get('條件')):
        bad.append('最後一列要是預設列（不寫關卡、主題、條件），其他關卡都照它')
    if bad:
        errors.extend(f'{where}：{m}' for m in bad)
        return None
    return set(skip), table


def write_answer_mix_log():
    """把這次缺作答方式的關卡記下來（已補齊或刪掉的關卡會從紀錄移除）"""
    if answer_mix_now is None:
        return
    text = json.dumps(answer_mix_now, ensure_ascii=False, indent=1, sort_keys=True) + '\n'
    if not os.path.isfile(ANSWER_MIX_LOG) or read(ANSWER_MIX_LOG) != text:
        with open(ANSWER_MIX_LOG, 'w', encoding='utf-8') as f:
            f.write(text)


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
    check_answer_mix(data, qall)
    check_unique(data, qall)
    for g in data.get('groups', []):
        gw = f"bank/rounds.json 題組「{g.get('name', g.get('key'))}」"
        keys = g.get('rounds', [])
        miss = [k for k in keys if k not in rmap]
        if miss:
            errors.append(f'{gw}：找不到關卡 {"、".join(miss)}')
            continue
        if 'chase' in g:   # 追分改成 ⚙ 設定開關（老大 2026-12-27），chase 標出第幾關（示範關不算）；不再限制作答方式
            ch = g['chase']
            if type(ch) is not int or not 1 <= ch <= 10:
                errors.append(f'{gw}：chase 要是 1～10 的整數（第幾關啟動追分，示範關不算），目前是 {ch!r}')
            elif ch >= len(keys):
                errors.append(f'{gw}：chase {ch} 超過題組的關卡數')
        if len(keys) != 11:   # 2026-12-03 老大定案：示範關＋10 個正式關卡（示範關不佔名額）
            warnings.append(f'{gw}：題組應為示範關＋10 個正式關卡（共 11 個），目前 {len(keys)} 個')
        if keys and keys[0] != 'demo':
            warnings.append(f'{gw}：第 1 關應為示範關')
        themed = g.get('key') in THEMED_GROUPS   # 整組同類的題組不照一般排法提醒
        if g.get('key') not in NO_WARMUP_GROUPS and len(keys) > 1 and rmap[keys[1]].get('slot') != 'warmup':
            warnings.append(f'{gw}：第 2 關應為暖場知識關（warmup）')
        if not themed and len(keys) >= 11 and any(rmap[k].get('slot') != 'music' for k in keys[9:11]):
            warnings.append(f'{gw}：正式第 9～10 關（清單第 10～11 個）應為音樂關卡')
        for n, (a, b) in enumerate(zip(keys[1:], keys[2:]), start=1):
            ra, rb = rmap[a], rmap[b]
            if ra.get('slot') == rb.get('slot') == 'music':
                continue
            if n == 1:   # 第 1 關冷知識選擇 → 第 2 關硬知識選擇：老大指定的固定順序，不比相鄰
                continue
            # 兩關都是混合作答（mixed）就不比作答方式，只比主題（中二命題員 2026-12-26 提出：關卡打散重組後大多是 mixed）
            fields = (('主題', 'topic'),) if ra.get('type') == rb.get('type') == 'mixed' else (('主題', 'topic'), ('作答方式', 'type'))
            same = [w for w, f in fields if ra.get(f) and ra.get(f) == rb.get(f)]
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


def check_review_format():
    """review.json 檔案本身的格式問題（跟題組無關，題組重整期間也要擋）：JSON 壞掉、最外層不是物件、多餘欄位、還有 materials"""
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
        if k == 'materials':
            # 過渡期（編輯頁改版前編輯頁還會寫這欄）：只提醒，核准以 bank/materials.json 為準；編輯頁狂人改版時拿掉
            warnings.append(f'{path}：materials 已在 2026-12-19 搬進 {MATERIALS_PATH}，這裡的資料不再使用（以素材卡的 state、solo、illus 為準），編輯頁改版時拿掉')
        elif k not in ('approved', 'locked', 'approvedRounds'):
            errors.append(f'{path}：不能有「{k}」欄位（只允許 approved、locked、approvedRounds）')
    # approvedRounds（老大核准的關卡，2026-12-26 編輯頁狂人提出）：格式問題不受題組重整暫停影響，一律擋
    ar = data.get('approvedRounds', {})
    if not isinstance(ar, dict):
        errors.append(f'{path} approvedRounds：要是物件（key 是關卡 key）')
        return
    for k, v in ar.items():
        where = f'{path} approvedRounds「{k}」'
        if not isinstance(v, dict):
            errors.append(f'{where}：要是物件（date、ids）')
            continue
        d = v.get('date')
        ok = isinstance(d, str) and re.fullmatch(r'\d{4}-\d{2}-\d{2}', d)
        if ok:
            try:
                datetime.strptime(d, '%Y-%m-%d')
            except ValueError:
                ok = False
        if not ok:
            errors.append(f'{where}：date 必填，格式 YYYY-MM-DD（目前是 {d!r}）')
        ids = v.get('ids')
        if not isinstance(ids, list) or not all(isinstance(i, str) for i in ids):
            errors.append(f'{where}：ids 要是題號（文字）清單')
        extra = set(v) - {'date', 'ids'}
        if extra:
            errors.append(f'{where}：只能有 date、ids，多了 {"、".join(sorted(extra))}')


def check_review(banks):
    """bank/review.json（老大的審定紀錄，F-13）：檔案可以不存在；存在時
    只能有 approved、locked、approvedRounds 三個欄位（素材核准 2026-12-19 搬進 bank/materials.json）。
    approvedRounds（老大核准的關卡，2026-12-26）：key 要是 bank/rounds.json 存在的關卡 key（含示範關），ids 跟現在不同只提醒。approved 的 key 要是題庫存在的題號；
    locked 的 key 要是 bank/rounds.json 存在的關卡 key，其 ids 都要在 approved 內，或所屬素材已核准且允許單獨出題。"""
    path = 'bank/review.json'
    if not os.path.isfile(path):
        return
    try:
        data = json.loads(read(path))
    except Exception:
        return          # 檔案格式問題由 check_review_format 回報
    if not isinstance(data, dict):
        return
    approved = data.get('approved', {})
    locked = data.get('locked', {})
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
    rids = {}       # 關卡 key → 現在的 ids（含示範關 demo），給 approvedRounds 比對
    if os.path.isfile('bank/rounds.json'):
        try:
            rd = json.loads(read('bank/rounds.json'))
            rkeys = {r.get('key') for r in rd.get('rounds', []) + rd.get('freeRounds', [])}
            for r in rd.get('rounds', []) + rd.get('freeRounds', []) + ([rd['demo']] if isinstance(rd.get('demo'), dict) else []):
                if isinstance(r, dict) and r.get('key'):
                    rids[r['key']] = r.get('ids')
        except Exception:
            pass        # rounds.json 的格式問題由 check_rounds 回報
    ar = data.get('approvedRounds', {})
    for k, v in (ar.items() if isinstance(ar, dict) else []):
        if k not in rids:
            errors.append(f'{path} approvedRounds：關卡 {k} 不在 bank/rounds.json')
        elif isinstance(v, dict) and isinstance(v.get('ids'), list) and all(isinstance(i, str) for i in v['ids']) and v['ids'] != rids[k]:
            # 關卡改過 → 已自動變回未核准（投影端不顯示），只提醒不擋
            warnings.append(f'{path} approvedRounds「{k}」：核准時的題目和 bank/rounds.json 現在不一樣，這關已變回未核准，要老大在整關試播重新核准')
    def mat_ok(qid):
        if qid not in every:
            return False
        m = re.match(r'^([a-z]+-\d{3,})-', qid)
        mid = CARD_MID.get(m.group(1)) if m else None
        return bool(mid) and mat_usable(mid, 'solo')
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


# 說明欄內部備註提醒（老大 2026-12-28 語音「全部都採用」，Fable 三批審查建議）：note 公布時會投影，給自己人看的字不要寫進去；只提醒不擋
NOTE_INTERNAL_RE = re.compile(r'(改寫自|取代)\s*[a-z]+-\d+|ChatGPT|初稿|查證於|時效題|單一研究|排關時|中二命題員改|命題幫手|補資料幫手|待查核')


def check_note_internal(banks):
    hits = []
    def look(where, note):
        if isinstance(note, str) and NOTE_INTERNAL_RE.search(note):
            hits.append(f'{where}（{NOTE_INTERNAL_RE.search(note).group(0)}）')
    for k, qs in banks.items():
        if k == 'sample':
            continue
        for q in qs:
            if q.get('status', 'on') != 'off':   # 停用的題不會投影
                look(q.get('id', '?'), q.get('note'))
    try:
        rd = json.loads(read('bank/rounds.json')) if os.path.isfile('bank/rounds.json') else {}
        for r in rd.get('rounds', []) + ([rd['demo']] if isinstance(rd.get('demo'), dict) else []):
            for qid, o in (r.get('override') or {}).items():
                if isinstance(o, dict):
                    look(f"rounds.json {r.get('key')} {qid}", o.get('note'))
    except Exception:
        pass   # 格式錯誤由 check_rounds 回報
    try:
        pd = json.loads(read('bank/pending.json')) if os.path.isfile('bank/pending.json') else {}
        for it in (pd.get('items', []) if isinstance(pd, dict) else []):
            if isinstance(it, dict):
                look(f"pending.json {it.get('id', '?')}", it.get('note'))
    except Exception:
        pass
    if hits:
        warnings.append(f'說明（note）裡有 {len(hits)} 題像是內部備註，公布時會投影給全場看，請刪掉：' + '、'.join(hits[:8]) + ('…' if len(hits) > 8 else ''))


CONFLICT_SCAN_ROOT = '.'
CONFLICT_SCAN_EXT = ('.js', '.json', '.html', '.css', '.md', '.py', '.txt', '.csv')


def check_conflict_markers():
    """合併沒清乾淨的記號（行首「<<<<<<< 」或「>>>>>>> 」）一律擋下：2026-12-29 早上這種記號留在 js/app.js，投影頁會壞（中二命題員提，老大卡片同意）"""
    for dp, dns, fns in os.walk(CONFLICT_SCAN_ROOT):
        dns[:] = [d for d in dns if d not in ('.git', 'node_modules', 'assets')]
        for fn in fns:
            if not fn.endswith(CONFLICT_SCAN_EXT):
                continue
            p = os.path.join(dp, fn)
            try:
                with open(p, encoding='utf-8', errors='replace') as f:
                    hit = [n for n, line in enumerate(f, 1) if line.startswith(('<<<<<<< ', '>>>>>>> '))]
            except OSError:
                continue
            if hit:
                rel = os.path.relpath(p, CONFLICT_SCAN_ROOT)
                errors.append(f'{rel}：第 {"、".join(map(str, hit[:5]))} 行有合併沒清掉的記號（<<<<<<< 或 >>>>>>>），清掉再推送')


def main():
    args = sys.argv[1:]
    themes, banks = load_all()
    check_conflict_markers()
    check_mid_use(banks)
    check_review_format()
    n0 = len(errors)
    check_rounds(banks)
    check_review(banks)
    if ROUNDS_PAUSED and len(errors) > n0:
        held = errors[n0:]
        del errors[n0:]
        warnings.append(f'題組與關卡重整中（待辦 F-24），bank/rounds.json 與 review.json 有 {len(held)} 個問題先不擋，例如：' + '；'.join(held[:3]))
    check_sets(banks)
    check_note_internal(banks)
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
    write_answer_mix_log()   # 完整打包（推送前）才記「已提醒過」；--check 與檢查失敗都不記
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
