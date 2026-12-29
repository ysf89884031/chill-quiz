"""素材卡改版（2026-12-19）build.py 檢查：bank/materials.json、出題卡 mid、展示方式三種、一般題目 mid、review.json 拿掉 materials。
用法：python3 -I tests/總監/測試_素材卡改版.py（在暫存資料夾組一份小題庫來跑，不動專案檔案）"""
import json, os, shutil, subprocess, sys, tempfile, copy, glob
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
JPG = sorted(glob.glob(os.path.join(ROOT, 'assets', '**', '*.jpg'), recursive=True))[0]

MAT = [
    {"mid": "M-0001", "image": "assets/img/素材/M-0001.jpg", "domain": "影視動漫", "imgType": "動畫", "kind": "人物", "subject": "五條悟",
     "effect": "放大縮小", "zoom": [10, 10, 20, 20], "solo": True, "illus": True, "state": "已核准", "date": "2026-12-18"},
    {"mid": "M-0002", "image": "assets/img/素材/M-0002-1.jpg", "image2": "assets/img/素材/M-0002-2.jpg", "imgType": "logo", "kind": "商標",
     "subject": "某品牌", "effect": "馬賽克", "solo": True, "illus": False, "state": "已核准", "date": "2026-12-18"},
    {"mid": "M-0003", "image": "assets/img/素材/M-0003.jpg", "subject": "魯夫", "effect": "無特效", "solo": False, "illus": False, "state": "未審查"},
]
CARD = {"id": "pic-001", "mid": "M-0001", "domain": "影視動漫", "tags": [], "work": "咒術迴戰", "people": [{"name": "五條悟"}],
        "asks": ["猜人物", "猜作品"]}
CARD2 = {"id": "pic-002", "mid": "M-0002", "domain": "品牌", "tags": [], "brand": "某品牌", "asks": ["猜品牌"]}
SEG = {"sid": "M-0010-01", "start": 10, "end": 20, "part": "副歌", "role": "素材", "mode": "歌詞填空", "lyrics": "x[y]", "pause": 15}
VSEG = {"sid": "M-0020-01", "start": 1, "end": 10, "role": "素材", "subject": "", "state": "未審查"}
VID = {"mid": "M-0020", "video": "assets/video/v.mp4", "work": "哈利波特", "subject": "漂浮咒", "segments": [VSEG], "note": "x"}
SONG = {"mid": "M-0010", "audio": "inbox/音樂/a.mp3", "year": "2000年代", "singer": "周杰倫", "title": "龍捲風", "work": "",
        "play": "猜歌手", "state": "未審查", "segments": [SEG]}
QS = [{"id": "anime-001", "type": "choice", "level": 1, "domain": "影視動漫", "play": "知識問答", "tags": [],
       "question": {"mid": "M-0001", "text": "這是誰？"}, "answer": "五條悟", "wrong": ["虎杖悠仁"]}]


def run(mat=MAT, cards=(CARD, CARD2), qs=QS, review=None, rounds=None, strict=False, paused=False, music=None, videos=None):
    d = tempfile.mkdtemp(prefix='素材卡改版_')
    try:
        os.makedirs(f'{d}/tools'); os.makedirs(f'{d}/bank'); os.makedirs(f'{d}/themes'); os.makedirs(f'{d}/assets/img/素材')
        src = open(f'{ROOT}/tools/build.py', encoding='utf-8').read()
        src = src.replace('STRICT_ROUNDS = False', f'STRICT_ROUNDS = {strict}').replace('ROUNDS_PAUSED = True', f'ROUNDS_PAUSED = {paused}')
        open(f'{d}/tools/build.py', 'w', encoding='utf-8').write(src)
        shutil.copytree(f'{ROOT}/js/types', f'{d}/js/types')
        shutil.copy(f'{ROOT}/tools/作答方式規則.json', f'{d}/tools/')   # 作答方式規則表（2026-12-29 起檢查程式照表讀）
        shutil.copy(f'{ROOT}/bank/tags.json', f'{d}/bank/')
        for k in ('pic', 'anime', 'who'):
            shutil.copy(f'{ROOT}/themes/{k}.js', f'{d}/themes/')
        for n in ('M-0001', 'M-0002-1', 'M-0002-2', 'M-0003'):
            shutil.copy(JPG, f'{d}/assets/img/素材/{n}.jpg')
        if mat is not None:
            open(f'{d}/bank/materials.json', 'w', encoding='utf-8').write(mat if isinstance(mat, str) else json.dumps(mat, ensure_ascii=False))
        open(f'{d}/bank/pic.js', 'w', encoding='utf-8').write('QUIZ.addElements("pic", /*BANK*/' + json.dumps(list(cards), ensure_ascii=False) + '/*END*/);\n')
        open(f'{d}/bank/anime.js', 'w', encoding='utf-8').write('QUIZ.addQuestions("anime", /*BANK*/' + json.dumps(qs, ensure_ascii=False) + '/*END*/);\n')
        if music is not None:
            os.makedirs(f'{d}/inbox/音樂', exist_ok=True)
            open(f'{d}/inbox/音樂/a.mp3', 'wb').write(b'x')
            open(f'{d}/bank/music.json', 'w', encoding='utf-8').write(music if isinstance(music, str) else json.dumps(music, ensure_ascii=False))
        if videos is not None:
            os.makedirs(f'{d}/assets/video', exist_ok=True)
            open(f'{d}/assets/video/v.mp4', 'wb').write(b'x')
            open(f'{d}/bank/videos.json', 'w', encoding='utf-8').write(videos if isinstance(videos, str) else json.dumps(videos, ensure_ascii=False))
        if review is not None:
            open(f'{d}/bank/review.json', 'w', encoding='utf-8').write(review if isinstance(review, str) else json.dumps(review, ensure_ascii=False))
        if rounds is not None:
            json.dump(rounds, open(f'{d}/bank/rounds.json', 'w', encoding='utf-8'), ensure_ascii=False)
        r = subprocess.run([sys.executable, '-I', 'tools/build.py', '--check'], cwd=d, capture_output=True, text=True)
        return r.returncode == 0, r.stdout + r.stderr
    finally:
        shutil.rmtree(d, ignore_errors=True)


EXPAND = r'''
import sys, json
sys.path.insert(0, 'tools')
import build
build.load_materials()
out = {}
for e in json.loads(open('cards.json', encoding='utf-8').read()):
    for q in build.expand_element(e):
        out[q['id']] = {'effects': q.get('effects'), 'focus': q.get('focusBox')}
print(json.dumps(out, ensure_ascii=False))
'''


def expand(mat, cards):
    """在暫存資料夾直接呼叫 build.expand_element，回傳 {題號: {effects, focus}}"""
    d = tempfile.mkdtemp(prefix='素材卡展開_')
    try:
        os.makedirs(f'{d}/tools'); os.makedirs(f'{d}/bank'); os.makedirs(f'{d}/assets/img/素材')
        shutil.copy(f'{ROOT}/tools/build.py', f'{d}/tools/')
        for n in ('M-0001', 'M-0002-1', 'M-0002-2', 'M-0003'):
            shutil.copy(JPG, f'{d}/assets/img/素材/{n}.jpg')
        open(f'{d}/bank/materials.json', 'w', encoding='utf-8').write(json.dumps(mat, ensure_ascii=False))
        open(f'{d}/cards.json', 'w', encoding='utf-8').write(json.dumps(cards, ensure_ascii=False))
        r = subprocess.run([sys.executable, '-I', '-c', EXPAND], cwd=d, capture_output=True, text=True)
        return json.loads(r.stdout.strip().splitlines()[-1]) if r.returncode == 0 else {'錯誤': r.stderr[-500:]}
    finally:
        shutil.rmtree(d, ignore_errors=True)


def m(i, **kw):
    x = copy.deepcopy(MAT); x[i].update(kw); [x[i].pop(k) for k, v in kw.items() if v is None]; return x


def c(**kw):
    x = copy.deepcopy(CARD); x.update(kw); [x.pop(k) for k, v in kw.items() if v is None]; return (x, CARD2)


def q(**kw):
    x = copy.deepcopy(QS); x[0]['question'] = kw; return x


cases = [
    ('正常資料', {}, True, None),
    # 素材卡
    ('沒有 materials.json', dict(mat=None), False, '找不到素材卡檔'),
    ('materials.json 不是陣列', dict(mat='{}'), False, '最外層要是陣列'),
    ('JSON 壞掉', dict(mat='[{'), False, 'JSON 格式錯誤'),
    ('mid 格式錯', dict(mat=m(0, mid='M-1')), False, 'mid 要是 M-四位數字'),
    ('mid 重複', dict(mat=MAT + [dict(MAT[2])]), False, 'mid 重複'),
    ('不認得的欄位 name', dict(mat=m(0, name='x')), False, '不認得的欄位 name'),
    ('image 路徑不是素材編號', dict(mat=m(0, image='assets/img/素材/abc.jpg')), False, 'image 要是 assets/img/素材/M-0001'),
    ('image 檔案不存在', dict(mat=m(2, image='assets/img/素材/M-0003.png')), False, '找不到檔案'),
    ('有 image2 時 image 要是 -1', dict(mat=m(1, image='assets/img/素材/M-0002.jpg')), False, 'M-0002-1'),
    ('image2 檔名錯', dict(mat=m(1, image2='assets/img/素材/M-0002-3.jpg')), False, 'image2 要是'),
    ('imgType 舊寫法 真人', dict(mat=m(0, imgType='真人')), False, 'imgType 只能是'),
    ('kind 錯', dict(mat=m(0, kind='動物')), False, 'kind 只能是'),
    ('kind 物品可以（老大 12-21 看圖猜物品）', dict(mat=m(0, kind='物品')), True, None),
    ('kind 台詞可以（老大 12-24）', dict(mat=m(0, kind='台詞')), True, None),
    ('domain 錯', dict(mat=m(0, domain='動漫')), False, 'domain 只能是'),
    ('有 work（作品）可以', dict(mat=m(0, work='咒術迴戰')), True, None),
    ('work 不是文字', dict(mat=m(0, work=['咒術迴戰'])), False, 'work（作品）要是文字'),
    ('沒有 subject', dict(mat=m(0, subject=None)), False, 'subject'),
    ('還有舊的 fx 要擋', dict(mat=m(0, fx={'zoom': [1, 1, 5, 5]})), False, 'fx 已在 2026-12-19 拿掉'),
    ('沒有 effect', dict(mat=m(0, effect=None, zoom=None)), False, 'effect（特效）要寫'),
    ('effect 寫舊名稱 遮罩', dict(mat=m(1, effect='遮罩')), False, 'effect（特效）要寫'),
    ('放大縮小沒有 zoom', dict(mat=m(0, zoom=None)), False, '要有 zoom'),
    ('zoom 框超出畫面', dict(mat=m(0, zoom=[90, 10, 20, 20])), False, '要有 zoom'),
    ('馬賽克卻有 zoom', dict(mat=m(1, zoom=[1, 1, 5, 5])), False, '只有 effect 是放大縮小時才寫 zoom'),
    ('sent true 可以', dict(mat=m(0, sent=True)), True, None),
    ('sent false 要擋', dict(mat=m(0, sent=False)), False, 'sent（已送審查）只能寫 true'),
    ('音樂 sent true 可以', dict(music=[dict(SONG, sent=True)]), True, None),
    ('音樂 sent 寫文字要擋', dict(music=[dict(SONG, sent='yes')]), False, 'sent（已送審查）只能寫 true'),
    ('solo 不是布林', dict(mat=m(0, solo='yes')), False, 'solo 要是 true 或 false'),
    ('state 錯', dict(mat=m(0, state='待審')), False, 'state 只能是'),
    ('已核准沒有 date', dict(mat=m(0, date=None)), False, '要有 date'),
    ('不採用 date 格式錯', dict(mat=m(2, state='不採用', date='12/18')), False, '要有 date'),
    ('已核准兩個都 false', dict(mat=m(0, solo=False, illus=False)), False, '至少一個要是 true'),
    ('新收圖最少欄位可以', dict(mat=MAT[:2] + [{"mid": "M-0003", "image": "assets/img/素材/M-0003.jpg", "subject": "魯夫", "effect": "無特效", "solo": False, "illus": False, "state": "未審查"}]), True, None),
    # 出題卡
    ('出題卡沒有 mid', dict(cards=c(mid=None)), False, '出題卡要有 mid'),
    ('出題卡 mid 不存在', dict(cards=c(mid='M-0099')), False, '不在 bank/materials.json'),
    ('出題卡還有 image', dict(cards=c(image='x.jpg')), False, '出題卡不能再有 image'),
    ('出題卡還有 regions', dict(cards=c(regions=[])), False, '出題卡不能再有 regions'),
    ('出題卡還有 fxBoxes、name、imgType', dict(cards=c(fxBoxes={}, name='x', imgType='真人')), False, 'fxBoxes, imgType, name'),
    ('出題卡還有 answerImage、answerTextBox、hideWork、repair', dict(cards=c(answerImage='a', answerTextBox=[1, 1, 1, 1], hideWork=True, repair='x')), False, 'answerImage, answerTextBox, hideWork, repair'),
    ('people 還有 region', dict(cards=c(people=[{"name": "五條悟", "region": "五條悟"}])), False, 'region、pos 已拿掉'),
    ('出題卡還有 shows 要擋並說改成 asks', dict(cards=c(shows={"猜人物": ["馬賽克"]})), False, 'shows 已在 2026-12-19 改成 asks'),
    ('素材未審查，出題卡只警告', dict(cards=(dict(CARD, mid='M-0003'), CARD2)), True, '還不能允許單獨出題'),
    ('只允許插圖的素材，出題卡只警告', dict(mat=m(0, solo=False)), True, '還不能允許單獨出題'),
    # 出題卡 asks（2026-12-19 方案第八節）
    ('asks 正常', dict(cards=c(asks=['猜人物', '猜作品'])), True, None),
    ('沒寫 asks 不出題只提醒', dict(cards=c(asks=None)), True, '所有組合都關閉了'),
    ('asks 不是清單', dict(cards=c(asks='猜人物')), False, 'asks 要是提問清單'),
    ('asks 提問沒有資料', dict(cards=c(asks=['猜招式'])), False, '沒有對應的資料欄位'),
    ('asks 提問名稱錯', dict(cards=c(asks=['猜老師'])), False, '也不是 asksCustom 的 name'),
    ('asks 重複', dict(cards=c(asks=['猜人物', '猜人物'])), False, 'asks 有重複的提問'),
    ('asks 空清單只提醒不出題', dict(cards=c(asks=[])), True, '所有組合都關閉了'),
    # 一般題目
    ('一般題目 mid 不存在', dict(qs=q(mid='M-0099', text='x')), False, 'mid M-0099 不在'),
    ('一般題目 mid 格式錯', dict(qs=q(mid='0001', text='x')), False, 'mid 格式要是'),
    ('一般題目 imageMid 舊寫法', dict(qs=q(image=os.path.relpath(JPG, ROOT), imageMid='M-0001', text='x')), False, 'imageMid 已在 2026-12-19 拿掉'),
    ('一般題目 mid 和 image 同時寫', dict(qs=q(image=os.path.relpath(JPG, ROOT), mid='M-0001', text='x')), False, '一個區塊只能放一種媒體'),
    ('一般題目 mids 多圖', dict(qs=q(mids=['M-0001', 'M-0001'], text='x')), True, None),
    ('一般題目 mids 空清單', dict(qs=q(mids=[], text='x')), False, 'mids 要是素材編號清單'),
    ('插圖用不允許插圖的素材只警告', dict(qs=q(mid='M-0002', text='x')), True, '還不能允許作為插圖'),
    ('答案用 mid', dict(qs=[dict(QS[0], answer={'mid': 'M-0001', 'text': '五條悟'})]), True, None),
    # review.json
    ('review.json 還有 materials 只提醒（過渡期）', dict(review={'materials': {}}), True, '這裡的資料不再使用'),
    ('review.json locked 靠素材已核准通過', dict(review={'locked': {'r1': {'ids': ['pic-001-person1']}}},
                                         rounds={'rounds': [{'key': 'r1', 'name': 'r1', 'mode': '搶答', 'ids': ['pic-001-person1']}]}), True, None),
    ('review.json locked 素材未審查要退回', dict(cards=(dict(CARD, mid='M-0003'), CARD2), review={'locked': {'r1': {'ids': ['pic-001-person1']}}},
                                          rounds={'rounds': [{'key': 'r1', 'name': 'r1', 'mode': '搶答', 'ids': ['pic-001-person1']}]}), False, '還沒確認'),
    ('關卡引用未審查素材，重審期間只警告', dict(cards=(dict(CARD, mid='M-0003'), CARD2), rounds={'rounds': [{'key': 'r1', 'name': 'r1', 'mode': '搶答', 'ids': ['pic-001-person1']}]}), True, '素材重審期間先不擋'),
    # STRICT_ROUNDS 打開後（老大說素材確定後）
    ('開關打開：排進關卡的出題卡素材未審查要擋', dict(strict=True, cards=(dict(CARD, mid='M-0003'), CARD2), rounds={'rounds': [{'key': 'r1', 'name': 'r1', 'mode': '搶答', 'ids': ['pic-001-person1']}]}), False, '排進關卡的有 pic-001-person1'),
    ('開關打開：沒排進關卡的只警告', dict(strict=True, cards=(dict(CARD, mid='M-0003'), CARD2)), True, '還不能允許單獨出題'),
    ('開關打開：排進關卡的一般題目插圖不允許要擋', dict(strict=True, qs=q(mid='M-0002', text='x'), rounds={'rounds': [{'key': 'r1', 'name': 'r1', 'mode': '所有人答', 'ids': ['anime-001']}]}), False, '排進關卡的有 anime-001'),
    # 題組重整期間（F-24）
    ('重整期間：關卡題號找不到只彙總提醒', dict(paused=True, rounds={'rounds': [{'key': 'r1', 'name': 'r1', 'mode': '搶答', 'ids': ['pic-099-person1']}]}), True, '題組與關卡重整中'),
    ('重整期間：review.json 壞掉仍然要擋', dict(paused=True, review='{'), False, 'JSON 格式錯誤'),
    ('重整期間：review.json 多餘欄位仍然要擋', dict(paused=True, review={'foo': 1}), False, '不能有「foo」欄位'),
    ('重整期間：review.json 是陣列仍然要擋', dict(paused=True, review=[]), False, '最外層要是 JSON 物件'),
    ('重整期間：review.json 還有 materials 只提醒', dict(paused=True, review={'materials': {}}), True, '這裡的資料不再使用'),
    # 音樂素材卡 bank/music.json
    ('音樂正常', dict(music=[SONG]), True, None),
    ('音樂 mid 和圖片重複', dict(music=[dict(SONG, mid='M-0001')]), False, '圖片與音樂共用一組號碼'),
    ('音樂不是陣列', dict(music='{}'), False, '最外層要是陣列'),
    ('音樂沒有 title', dict(music=[dict(SONG, title='')]), False, '要有 title'),
    ('音樂檔不存在', dict(music=[dict(SONG, audio='inbox/音樂/b.mp3')]), False, '找不到檔案'),
    ('音樂 play 錯', dict(music=[dict(SONG, play='猜年代')]), False, 'play 只能是'),
    ('音樂 play 空白可以', dict(music=[dict(SONG, play='')]), True, None),
    ('音樂已核准沒有 date', dict(music=[dict(SONG, state='已核准')]), False, '要有 date'),
    ('音樂多餘欄位 tags', dict(music=[dict(SONG, tags=[])]), False, '不認得的欄位 tags'),
    ('片段 sid 不對', dict(music=[dict(SONG, segments=[dict(SEG, sid='M-0010-1')])]), False, '片段編號 sid'),
    ('片段 role 答案、素材可以', dict(music=[dict(SONG, segments=[{'sid': 'M-0010-01', 'start': 1, 'end': 5, 'part': '前奏', 'role': '答案'}, {'sid': 'M-0010-02', 'start': 30, 'end': 40, 'part': '副歌', 'role': '素材'}])]), True, None),
    ('片段沒有 role', dict(music=[dict(SONG, segments=[{k: v for k, v in SEG.items() if k != 'role'}])]), False, 'role（片段性質）要寫'),
    ('片段 role 錯', dict(music=[dict(SONG, segments=[dict(SEG, role='副歌')])]), False, 'role（片段性質）要寫'),
    ('片段 part 整首可以', dict(music=[dict(SONG, segments=[{'sid': 'M-0010-01', 'start': 0, 'end': 200, 'part': '整首', 'role': '素材'}])]), True, None),
    ('歌的 whole 欄位不收', dict(music=[dict(SONG, whole=True)]), False, '不認得的欄位 whole'),
    ('片段玩法 倒放可以（題目＋素材兩段）', dict(music=[dict(SONG, segments=[{'sid': 'M-0010-01', 'start': 1, 'end': 5, 'part': '副歌', 'role': '題目', 'mode': '倒放'}, {'sid': 'M-0010-02', 'start': 30, 'end': 40, 'part': '副歌', 'role': '素材'}])]), True, None),
    ('一般片段不寫 mode 可以（題目＋素材兩段）', dict(music=[dict(SONG, segments=[{'sid': 'M-0010-01', 'start': 1, 'end': 5, 'part': '前奏', 'role': '題目'}, {'sid': 'M-0010-02', 'start': 30, 'end': 40, 'part': '副歌', 'role': '素材'}])]), True, None),
    ('只有 1 段 role 題目要擋', dict(music=[dict(SONG, segments=[{'sid': 'M-0010-01', 'start': 1, 'end': 5, 'part': '前奏', 'role': '題目'}])]), False, '只有 1 個片段時，role 只能是素材'),
    ('只有 1 段 role 答案要擋', dict(music=[dict(SONG, segments=[{'sid': 'M-0010-01', 'start': 1, 'end': 5, 'part': '前奏', 'role': '答案'}])]), False, '只有 1 個片段時，role 只能是素材'),
    ('只有 1 段 role 素材可以', dict(music=[dict(SONG, segments=[{'sid': 'M-0010-01', 'start': 1, 'end': 5, 'part': '前奏', 'role': '素材'}])]), True, None),
    ('兩段中空耳片段 role 題目要擋', dict(music=[dict(SONG, segments=[{'sid': 'M-0010-01', 'start': 1, 'end': 5, 'part': '副歌', 'role': '題目', 'mode': '空耳', 'original': '原', 'mondegreen': '空'}, {'sid': 'M-0010-02', 'start': 30, 'end': 40, 'part': '副歌', 'role': '素材'}])]), False, 'mode 是空耳的片段，role 只能是素材'),
    ('兩段中歌詞填空片段 role 答案要擋', dict(music=[dict(SONG, segments=[dict(SEG, role='答案'), {'sid': 'M-0010-02', 'start': 30, 'end': 40, 'part': '副歌', 'role': '素材'}])]), False, 'mode 是歌詞填空的片段，role 只能是素材'),
    ('兩段中歌詞填空片段 role 素材可以', dict(music=[dict(SONG, segments=[SEG, {'sid': 'M-0010-02', 'start': 30, 'end': 40, 'part': '副歌', 'role': '素材'}])]), True, None),
    ('mode 錯', dict(music=[dict(SONG, segments=[dict(SEG, mode='猜歌名')])]), False, 'mode（片段玩法）只能是'),
    ('沒有 mode 卻有 lyrics', dict(music=[dict(SONG, segments=[{k: v for k, v in SEG.items() if k != 'mode'}])]), False, '只有 mode 是歌詞填空的片段才寫'),
    ('倒放片段有 pause', dict(music=[dict(SONG, segments=[dict(SEG, mode='倒放')])]), False, '只有 mode 是歌詞填空的片段才寫'),
    ('空耳片段有 pause、lyrics 要擋', dict(music=[dict(SONG, segments=[dict(SEG, mode='空耳', original='原', mondegreen='空')])]), False, '空耳不設暫停點'),
    ('沒有 mode 卻有 original', dict(music=[dict(SONG, segments=[{'sid': 'M-0010-01', 'start': 1, 'end': 5, 'part': '副歌', 'role': '素材', 'original': '原'}])]), False, '只有 mode 是空耳或歌詞填空的片段才寫'),
    ('空耳缺 mondegreen', dict(music=[dict(SONG, segments=[{'sid': 'M-0010-01', 'start': 1, 'end': 5, 'part': '副歌', 'role': '素材', 'mode': '空耳', 'original': '原'}])]), False, '空耳片段要有 original'),
    ('空耳完整可以', dict(music=[dict(SONG, segments=[{'sid': 'M-0010-01', 'start': 1, 'end': 5, 'part': '副歌', 'role': '素材', 'mode': '空耳', 'original': '原', 'mondegreen': '空'}])]), True, None),
    ('猜作品的空耳片段只有 mondegreen 可以', dict(music=[dict(SONG, play='猜作品', segments=[{'sid': 'M-0010-01', 'start': 1, 'end': 5, 'part': '副歌', 'role': '素材', 'mode': '空耳', 'mondegreen': '空'}])]), True, None),
    ('猜作品的空耳片段缺 mondegreen 要擋', dict(music=[dict(SONG, play='猜作品', segments=[{'sid': 'M-0010-01', 'start': 1, 'end': 5, 'part': '副歌', 'role': '素材', 'mode': '空耳', 'original': '原'}])]), False, '空耳片段要有 mondegreen'),
    ('猜歌名的空耳片段缺 original 要擋', dict(music=[dict(SONG, play='猜歌名', segments=[{'sid': 'M-0010-01', 'start': 1, 'end': 5, 'part': '副歌', 'role': '素材', 'mode': '空耳', 'mondegreen': '空'}])]), False, '空耳片段要有 original'),
    ('片段 sid 是清單不當掉', dict(music=[dict(SONG, segments=[dict(SEG, sid=['x'])])]), False, '片段編號 sid'),
    ('片段 sid 是物件不當掉', dict(music=[dict(SONG, segments=[dict(SEG, sid={})])]), False, '片段編號 sid'),
    ('片段 sid 重複', dict(music=[dict(SONG, segments=[SEG, SEG])]), False, 'sid 重複'),
    ('片段 end 小於 start', dict(music=[dict(SONG, segments=[dict(SEG, end=1)])]), False, 'end 大於 start'),
    ('片段 part 錯', dict(music=[dict(SONG, segments=[dict(SEG, part='尾奏')])]), False, 'part 只能是'),
    ('片段 pause 超出', dict(music=[dict(SONG, segments=[dict(SEG, pause=99)])]), False, 'pause'),
    ('片段多餘欄位 level', dict(music=[dict(SONG, segments=[dict(SEG, level=2)])]), False, '不認得的欄位 level'),
    # 影片素材卡 bank/videos.json（偏執素材控 2026-12-21）
    ('影片 正常可以', dict(videos=[VID]), True, None),
    ('影片 檔案不存在可以（不寫 videos）', dict(), True, None),
    ('影片 JSON 壞掉', dict(videos='[{'), False, 'JSON 格式錯誤'),
    ('影片 最外層不是陣列', dict(videos={}), False, '最外層要是陣列'),
    ('影片 mid 格式錯', dict(videos=[dict(VID, mid='M-20')]), False, 'mid 要是 M-四位數字'),
    ('影片 mid 和音樂重複', dict(music=[dict(SONG, mid='M-0020', segments=[dict(SEG, sid='M-0020-01')])], videos=[VID]), False, 'mid 重複'),
    ('影片 mid 和圖片重複', dict(videos=[dict(VID, mid='M-0001', segments=[dict(VSEG, sid='M-0001-01')])]), False, 'mid 重複'),
    ('影片 多餘欄位', dict(videos=[dict(VID, title='x')]), False, '不認得的欄位 title'),
    ('影片 影片層 state 已拿掉要擋', dict(videos=[dict(VID, state='未審查')]), False, '不認得的欄位 state'),
    ('影片 影片層 domain 已拿掉要擋', dict(videos=[dict(VID, domain='影視動漫')]), False, '不認得的欄位 domain'),
    ('影片 影片層 masks 已拿掉要擋', dict(videos=[dict(VID, masks=[])]), False, '不認得的欄位 masks'),
    ('影片 影片層 date、sent 已拿掉要擋', dict(videos=[dict(VID, date='2026-12-21', sent=True)]), False, '不認得的欄位 date, sent'),
    ('影片 沒有 video', dict(videos=[{k: v for k, v in VID.items() if k != 'video'}]), False, '要有 video'),
    ('影片 檔案找不到', dict(videos=[dict(VID, video='assets/video/none.mp4')]), False, '找不到檔案'),
    ('影片 沒有 subject', dict(videos=[dict(VID, subject='')]), False, '要有 subject'),
    ('影片 work 寫 null 要擋', dict(videos=[dict(VID, work=None)]), False, 'work 要是文字'),
    ('影片 note 寫 null 要擋', dict(videos=[dict(VID, note=None)]), False, 'note 要是文字'),
    ('影片 片段 sid 錯', dict(videos=[dict(VID, segments=[dict(VSEG, sid='M-0020-1')])]), False, '片段編號 sid'),
    ('影片 片段多餘欄位 part', dict(videos=[dict(VID, segments=[dict(VSEG, part='副歌')])]), False, '不認得的欄位 part'),
    ('影片 片段 end 小於 start', dict(videos=[dict(VID, segments=[dict(VSEG, end=0)])]), False, 'end 大於 start'),
    ('影片 片段 role 題目要擋', dict(videos=[dict(VID, segments=[dict(VSEG, role='題目')])]), False, 'role（片段性質）一律寫「素材」'),
    ('影片 片段 role 沒寫要擋', dict(videos=[dict(VID, segments=[{k: v for k, v in VSEG.items() if k != 'role'}])]), False, 'role（片段性質）一律寫「素材」'),
    ('影片 兩段都素材可以', dict(videos=[dict(VID, segments=[VSEG, dict(VSEG, sid='M-0020-02')])]), True, None),
    ('影片 片段 sid 重複', dict(videos=[dict(VID, segments=[VSEG, VSEG])]), False, 'sid 重複'),
    ('影片 segments 不是清單不當掉', dict(videos=[dict(VID, segments={})]), False, 'segments 要是清單'),
    ('影片 片段 state 沒寫要擋', dict(videos=[dict(VID, segments=[{k: v for k, v in VSEG.items() if k != 'state'}])]), False, 'state 只能是'),
    ('影片 片段 state 錯', dict(videos=[dict(VID, segments=[dict(VSEG, state='審查中')])]), False, 'state 只能是'),
    ('影片 片段 已核准沒 date', dict(videos=[dict(VID, segments=[dict(VSEG, state='已核准')])]), False, '要有 date'),
    ('影片 片段 不採用沒 date', dict(videos=[dict(VID, segments=[dict(VSEG, state='不採用')])]), False, '要有 date'),
    ('影片 片段 已核准有 date 可以', dict(videos=[dict(VID, segments=[dict(VSEG, state='已核准', date='2026-12-21')])]), True, None),
    ('影片 片段 date 格式錯', dict(videos=[dict(VID, segments=[dict(VSEG, state='已核准', date='12/21')])]), False, '要有 date'),
    ('影片 片段 sent true 可以', dict(videos=[dict(VID, segments=[dict(VSEG, sent=True)])]), True, None),
    ('影片 片段 sent 不是 true', dict(videos=[dict(VID, segments=[dict(VSEG, sent=False)])]), False, 'sent（已送審查）只能寫 true'),
    ('影片 片段 subject 空白可以', dict(videos=[dict(VID, segments=[dict(VSEG, subject='')])]), True, None),
    ('影片 片段 subject 省略可以', dict(videos=[dict(VID, segments=[{k: v for k, v in VSEG.items() if k != 'subject'}])]), True, None),
    ('影片 片段 pause 在中間可以', dict(videos=[dict(VID, segments=[dict(VSEG, pause=5)])]), True, None),
    ('影片 片段 pause 小數可以', dict(videos=[dict(VID, segments=[dict(VSEG, pause=9.5)])]), True, None),
    ('影片 片段 pause 等於 start 要擋', dict(videos=[dict(VID, segments=[dict(VSEG, pause=1)])]), False, 'pause（暫停秒數）要是數字'),
    ('影片 片段 pause 超過 end 要擋', dict(videos=[dict(VID, segments=[dict(VSEG, pause=11)])]), False, 'pause（暫停秒數）要是數字'),
    ('影片 片段 pause 不是數字要擋', dict(videos=[dict(VID, segments=[dict(VSEG, pause='5')])]), False, 'pause（暫停秒數）要是數字'),
    ('影片 片段 pause 寫 true 要擋', dict(videos=[dict(VID, segments=[dict(VSEG, pause=True)])]), False, 'pause（暫停秒數）要是數字'),
    ('影片 片段 subject 不是文字', dict(videos=[dict(VID, segments=[dict(VSEG, subject=None)])]), False, 'subject（主體）要是文字'),
    ('影片 某一筆不是物件', dict(videos=[VID, 3]), False, '要是物件'),
    ('影片 masks 寫壞也只報不認得、不當掉', dict(videos=[dict(VID, masks='x')]), False, '不認得的欄位 masks'),
    ('影片 片段不是物件', dict(videos=[dict(VID, segments=[3])]), False, 'segments 每一段要是物件'),
]
QUOTE = {"id": "pic-001", "mid": "M-0001", "domain": "影視動漫", "tags": [], "work": "咒術迴戰", "people": [{"name": "五條悟"}],
         "quote": {"text": "沒問題", "before": "前", "after": "後"}, "asks": ["猜人物", "猜台詞"]}
exp_cases = [
    ('放大縮小素材：效果 zoom、起點是素材卡 zoom', MAT, [CARD], lambda r: r['pic-001-person1'] == {'effects': ['zoom'], 'focus': [10, 10, 20, 20]}),
    ('馬賽克素材不產生 zoom', m(0, effect='馬賽克', zoom=None), [CARD], lambda r: r['pic-001-person1']['effects'] == ['mosaic'] and r['pic-001-person1']['focus'] is None),
    ('無特效素材產生 swap', m(0, effect='無特效', zoom=None), [CARD], lambda r: r['pic-001-person1']['effects'] == ['swap']),
    ('沒寫 asks 不出題', MAT, [{k: v for k, v in CARD.items() if k != 'asks'}], lambda r: r == {}),
    ('猜台詞遇到放大縮小素材改用全圖', MAT, [QUOTE], lambda r: r['pic-001-quote']['effects'] == ['swap'] and r['pic-001-person1']['effects'] == ['zoom']),
    ('asks 只列猜人物，猜作品不出', MAT, [dict(CARD, asks=['猜人物'])], lambda r: list(r) == ['pic-001-person1']),
    ('asks 空清單不出題', MAT, [dict(CARD, asks=[])], lambda r: r == {}),
    ('asks 自訂提問要列才出', MAT, [dict(CARD, asks=['猜武器'], asksCustom=[{'name': '猜武器', 'ask': '這是？', 'answer': '刀'}])], lambda r: list(r) == ['pic-001-c1']),
    ('asks 沒列自訂提問就不出', MAT, [dict(CARD, asks=['猜人物'], asksCustom=[{'name': '猜武器', 'ask': '這是？', 'answer': '刀'}])], lambda r: list(r) == ['pic-001-person1']),
    ('猜台詞遇到馬賽克素材用馬賽克', m(0, effect='馬賽克', zoom=None), [QUOTE], lambda r: r['pic-001-quote']['effects'] == ['mosaic']),
]
bad = 0
for name, mat, cards, chk in exp_cases:
    r = expand(mat, cards)
    try:
        good = chk(r)
    except Exception:
        good = False
    bad += not good
    print(('通過 ' if good else '失敗 ') + name, '' if good else r)
for name, kw, ok, text in cases:
    good_rc, out = run(**kw)
    good = good_rc == ok and (text is None or text in out)
    bad += not good
    print(('通過 ' if good else '失敗 ') + name, '' if good else '\n' + out[-800:])
print(f'\n共 {len(cases) + len(exp_cases)} 項，失敗 {bad} 項')
sys.exit(1 if bad else 0)
