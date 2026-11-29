#!/usr/bin/env python3
"""CHILL 益智問答：檢查與打包工具

用法（在儲存庫根目錄執行）：
  python3 tools/build.py            檢查題庫 → 更新字型 → 更新版本號與離線清單
  python3 tools/build.py --check    只檢查題庫，不修改任何檔案
  python3 tools/build.py --no-fonts 不更新字型（沒有網路時使用）

每次修改題庫、主題或程式後都要執行一次，再 commit。
"""
import glob
import hashlib
import json
import os
import re
import sys
import urllib.parse
import urllib.request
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


DOMAINS = ['生活', '科學自然', '人文歷史', '語文', '社會財經', '品牌', '影視動漫', '音樂運動']
PLAYS = {'圖片': ['猜人物', '猜作品', '猜台詞', '台詞填空', '猜招式', '猜LOGO', '真假LOGO', '局部特寫', '童年照', '觀察題', '找不同'], '歌曲／聲音': ['猜歌名', '猜歌手', '歌詞填空', '空耳猜歌', '倒放猜歌', '猜主題曲', '聽音效'], '影片': ['看片猜作品', '猜劇情', '靜音猜台詞', '廣告猜品牌'], '文字': ['冷知識', '是非快問', '知識問答', '成語填空', '腦筋急轉彎', '猜燈謎', '數字估算', '排序'], '動畫': ['猜梗出處', '猜情境']}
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
    unknown = set(b) - set(MEDIA_KEYS) - {'text', 'start', 'end'}
    if unknown:
        errors.append(f'{where}：{label} 有不認得的欄位 {", ".join(sorted(unknown))}')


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


def check_open(where, q):
    check_block(where, q.get('answer'), 'answer')
    if q.get('effect') not in (None, 'zoom', 'mosaic', 'silhouette', 'swap'):
        errors.append(f'{where}：effect 只能是 zoom、mosaic、silhouette、swap')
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
TEMPLATES = {'choice': 'ABC', 'open': 'DEGH', 'fill': 'F', 'truefalse': 'I'}


ELEMENT_PLAYS = ['猜作品', '猜人物', '猜台詞', '台詞填空', '猜招式']
PLAY_LEVEL = {'猜作品': 1, '猜人物': 2, '猜台詞': 2, '台詞填空': 3, '猜招式': 2}
ELEMENT_KEYS = {'id', 'domain', 'tags', 'image', 'qimage', 'work', 'workNote', 'people', 'quote', 'move', 'plays', 'hideWork', 'effect', 'focus', 'levels', 'status', 'note'}


def split_quote(text):
    return [{'t': m.group(1), 'p': m.group(2)} for m in re.finditer(r'([^，。！？、；：…—\s,.!?]+)([，。！？、；：…—\s,.!?]*)', text)]


def expand_element(el):
    """和 js/core.js 的 Q.expandElement 相同：素材卡展開成各種玩法的題目"""
    out, plays = [], el.get('plays')
    ok = lambda p: not plays or p in plays
    qimg = el.get('qimage') or el.get('image')
    work = f"《{el['work']}》" if el.get('work') else ''
    join = lambda *a: '　'.join(x for x in a if x)

    def base(suffix, play):
        return {'id': f"{el['id']}-{suffix}", 'group': el['id'], 'generated': True, 'play': play,
                'level': (el.get('levels') or {}).get(play) or PLAY_LEVEL.get(play, 2), 'domain': el.get('domain'),
                'tags': el.get('tags', []), 'status': el.get('status', 'on')}
    if el.get('work') and ok('猜作品') and not el.get('hideWork'):
        out.append(dict(base('work', '猜作品'), type='open', question={'image': qimg, 'text': '這是哪部作品？'}, answer={'image': el['image'], 'text': el['work']}, note=el.get('workNote', ''), effect=el.get('effect', 'swap')))
    if ok('猜人物'):
        for i, pp in enumerate(el.get('people', [])):
            ask = pp.get('ask') or (f"畫面{pp['pos']}的角色是誰？" if pp.get('pos') else '這個角色是誰？')
            out.append(dict(base(f'person{i + 1}', '猜人物'), type='open', question={'image': qimg, 'text': ask}, answer={'image': el['image'], 'text': pp.get('name', '')}, note=join(work, pp.get('note')), effect=pp.get('effect') or el.get('effect', 'swap')))
    qt = el.get('quote')
    if qt:
        if qt.get('fill') and ok('台詞填空'):
            out.append(dict(base('quote', '台詞填空'), type='fill', image=qimg, title=el.get('work', ''), quote=qt['text'], segments=split_quote(qt['text']), question=qt['text'], note=join(qt.get('original'))))
        elif not qt.get('fill') and ok('猜台詞'):
            out.append(dict(base('quote', '猜台詞'), type='open', question={'image': qimg, 'text': qt.get('ask') or '這一幕的經典台詞是？'}, answer={'image': el['image'], 'text': qt['text']}, note=join(work, qt.get('original'), qt.get('note')), effect='swap'))
    if el.get('move') and ok('猜招式'):
        out.append(dict(base('move', '猜招式'), type='open', question={'image': qimg, 'text': '這是什麼招式？'}, answer={'image': el['image'], 'text': el['move']}, note=work, effect=el.get('effect', 'swap')))
    return out


def check_element(where, el):
    unknown = set(el) - ELEMENT_KEYS
    if unknown:
        errors.append(f'{where}：素材卡有不認得的欄位 {", ".join(sorted(unknown))}')
    if not el.get('image'):
        errors.append(f'{where}：素材卡需要 image')
    for k in ('image', 'qimage'):
        check_media(where, el.get(k))
    for pl in el.get('plays') or []:
        if pl not in ELEMENT_PLAYS:
            errors.append(f'{where}：plays 只能用 {"、".join(ELEMENT_PLAYS)}')
    for pp in el.get('people', []):
        if not str(pp.get('name', '')).strip():
            errors.append(f'{where}：people 每個人物都要有 name')
    if el.get('quote') and not str(el['quote'].get('text', '')).strip():
        errors.append(f'{where}：quote 需要 text')
    qs = expand_element(el)
    if not qs:
        errors.append(f'{where}：素材卡沒有產生任何題目（需要 work、people、quote 或 move）')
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
        banks[key] = qs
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
    return ''.join(sorted(set(ch for ch in s if ch.isprintable() and ch not in '\t\r\n')))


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
    faces, files = [], []
    jobs = [('Noto Sans TC', 'Noto+Sans+TC:wght@{w}', w, text) for w in (500, 700, 900)]
    jobs.append(('CQ Display', 'Bricolage+Grotesque:opsz,wght@12..96,{w}', 800, ''.join(chr(c) for c in range(0x20, 0x7F))))
    for fam, spec, w, txt in jobs:
        chunks = [txt[i:i + 400] for i in range(0, len(txt), 400)]
        for ci, chunk in enumerate(chunks):
            for k, (data, rng) in enumerate(google_subset(spec.format(w=w), chunk)):
                name = f'assets/fonts/{"tc" if fam != "CQ Display" else "display"}-{w}-{ci}{"-" + str(k) if k else ""}.woff2'
                files.append(name)
                os.makedirs('assets/fonts', exist_ok=True)
                with open(name, 'wb') as f:
                    f.write(data)
                faces.append(f"@font-face {{ font-family: '{fam}'; font-style: normal; font-weight: {w}; font-display: swap; src: url(../{name}) format('woff2');{' unicode-range: ' + rng + ';' if rng else ''} }}")
    for old in glob.glob('assets/fonts/*.woff2'):
        if old not in files:
            os.remove(old)
    write('css/fonts.css', '/* 由 tools/build.py 自動產生：只包含題庫與介面用到的字，離線可用。請勿手動修改。 */\n' + '\n'.join(faces) + '\n')
    write(meta_p, json.dumps({'sig': sig, 'chars': len(text)}, ensure_ascii=False) + '\n')
    print(f'字型：完成，共 {len(files)} 個檔案')


# ---------------------------------------------------------------- 版本與離線清單
def asset_list():
    files = ['index.html', 'presenter.html', 'templates.html', 'manifest.webmanifest', 'bank/tags.json']
    for pat in ['css/*.css', 'js/**/*.js', 'themes/*.js', 'bank/*.js', 'samples/**/*', 'assets/**/*']:
        files += [p for p in glob.glob(pat, recursive=True) if os.path.isfile(p)]
    files = [f for f in files if not f.endswith('fonts.json') and f != 'js/version.js']
    return sorted(set(files))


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
    info = {'version': version, 'built': datetime.now(TW).strftime('%Y-%m-%d %H:%M'), 'counts': counts}
    if m and m.group(1) == version:
        info['built'] = json.loads(re.search(r'=\s*(\{.*\});', old, re.S).group(1)).get('built', info['built'])
    write('js/version.js', '/* 由 tools/build.py 自動產生，請勿手動修改 */\nwindow.QUIZ = window.QUIZ || {};\nQUIZ.BUILD = ' + json.dumps(info, ensure_ascii=False) + ';\n')
    assets = ['./', 'js/version.js'] + files
    sw = read('sw.js')
    block = "/* BUILD:START */\nconst VERSION = '%s';\nconst ASSETS = %s;\n/* BUILD:END */" % (version, json.dumps(assets, ensure_ascii=False, indent=2))
    write('sw.js', re.sub(r'/\* BUILD:START \*/.*?/\* BUILD:END \*/', lambda _: block, sw, flags=re.S))
    return version, counts


def main():
    args = sys.argv[1:]
    themes, banks = load_all()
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
    version, counts = build_version(themes, banks)
    print(f'版本：{version}　題數：{counts}')


if __name__ == '__main__':
    main()
