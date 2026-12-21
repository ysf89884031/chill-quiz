"""測 tools/song_add.py 的「整首是素材」（wholeMat）處理。在暫存資料夾複製一份，不動正式資料。
用法：python3 -I tests/素材控/test_song_whole.py （在專案根目錄執行）
"""
import json, os, shutil, subprocess, sys, tempfile
ROOT = os.getcwd()
tmp = tempfile.mkdtemp()
for d in ('bank', 'tools'): shutil.copytree(os.path.join(ROOT, d), os.path.join(tmp, d))
os.makedirs(os.path.join(tmp, 'inbox/素材/已採用/音樂')); os.makedirs(os.path.join(tmp, 'inbox/素材/待處理/第二批_1218')); os.makedirs(os.path.join(tmp, 'assets/audio/ksong'))
sj0 = json.load(open('bank/songs.json', encoding='utf-8'))
# 找一首有 role 的已出題歌，原始檔也複製過去
song = next(k for k, v in sj0['items'].items() if v.get('role') and v['segments'] and os.path.exists(k))
shutil.copy(song, os.path.join(tmp, song))
open(os.path.join(tmp, 'inbox/素材/待處理/第二批_1218/999_測試.mp3'), 'wb').write(b'x')
def qs(src):  # 題目內容（不看欄位順序）
    body = src.rsplit('/*BANK*/', 1)[1].split('/*END*/', 1)[0]
    return sorted(json.dumps(q, ensure_ascii=False, sort_keys=True) for q in json.loads(body))
ks0 = qs(open('bank/ksong.js', encoding='utf-8').read())
ok = True
KS = lambda: open(os.path.join(tmp, 'bank/ksong.js'), encoding='utf-8').read()
raw0 = None
def run(lines, fail=False):
    p = os.path.join(tmp, 'e.jsonl'); open(p, 'w', encoding='utf-8').write('\n'.join(json.dumps(l, ensure_ascii=False) for l in lines) + '\n')
    r = subprocess.run(['python3', '-I', 'tools/song_add.py', p], cwd=tmp, capture_output=True, text=True)
    if fail: return r
    if r.returncode: print(r.stderr); sys.exit('song_add 失敗')
    return json.load(open(os.path.join(tmp, 'bank/songs.json'), encoding='utf-8'))['items'], qs(open(os.path.join(tmp, 'bank/ksong.js'), encoding='utf-8').read())
def check(name, cond):
    global ok; print(('通過' if cond else '失敗') + '：' + name); ok &= bool(cond)
raw0 = KS()
# 1 已入庫的歌只勾標記
it, ks = run([{"file": song, "type": "audio", "tags": [], "segments": [], "wholeMat": True}])
check('已入庫歌曲勾整首是素材 → songs.json 寫 wholeMat', it[song].get('wholeMat') is True)
check('只有標記時題目不變、題庫檔一個字都沒改', ks == ks0 and KS() == raw0)
check('只有標記時片段與 role 不變', it[song]['segments'] == sj0['items'][song]['segments'] and it[song].get('role') == sj0['items'][song].get('role'))
# 2 取消
it, ks = run([{"file": song, "type": "audio", "wholeMat": None}])
check('取消（null）→ 移除 wholeMat', 'wholeMat' not in it[song] and ks == ks0)
# 3 新上傳勾整首是素材
new = 'inbox/素材/待處理/第二批_1218/999_測試.mp3'
it, ks = run([{"file": new, "type": "audio", "tags": [], "segments": [], "wholeMat": True}])
dst = 'inbox/素材/已採用/音樂/999_測試.mp3'
check('新上傳 → 移到已採用/音樂', os.path.exists(os.path.join(tmp, dst)) and not os.path.exists(os.path.join(tmp, new)))
check('新上傳 → songs.json 新增一筆、沒有片段與題目', dst in it and it[dst]['segments'] == [] and it[dst]['questions'] == [] and it[dst].get('wholeMat') is True and ks == ks0)
# 3b 錯誤的行整批不做
open(os.path.join(tmp, 'inbox/素材/待處理/第二批_1218/998_測試.mp3'), 'wb').write(b'x')
sj_before = open(os.path.join(tmp, 'bank/songs.json'), encoding='utf-8').read()
r = run([{"file": 'inbox/素材/待處理/第二批_1218/998_測試.mp3', "type": "audio", "wholeMat": True},
         {"file": 'inbox/素材/待處理/第二批_1218/997_不存在.mp3', "type": "audio", "wholeMat": True},
         {"file": 'inbox/素材/待處理/第二批_1218/998_測試.mp3', "type": "audio", "segments": [{"start": 1, "end": 5}]}], fail=True)
check('有錯誤時中止、說明原因（找不到檔案、缺 answer）', r.returncode != 0 and '找不到檔案' in r.stderr and 'answer' in r.stderr and 'Traceback' not in r.stderr)
check('有錯誤時一個檔都沒搬、資料沒改', os.path.exists(os.path.join(tmp, 'inbox/素材/待處理/第二批_1218/998_測試.mp3')) and open(os.path.join(tmp, 'bank/songs.json'), encoding='utf-8').read() == sj_before and KS() == raw0)
# 4 有片段重建時保留 role 與 wholeMat
run([{"file": song, "type": "audio", "wholeMat": True}])
old = sj0['items'][song]
it, ks = run([{"file": song, "type": "audio", "answer": old['answer'], "tags": [], "segments": old['segments']}])
check('重建歌曲資料時保留 role、wholeMat', it[song].get('role') == old.get('role') and it[song].get('wholeMat') is True)
# 4b 名稱欄位（name、nameTitle、nameType）
open(os.path.join(tmp, 'inbox/素材/待處理/第二批_1218/996_我問天.mp3'), 'wb').write(b'x')
raw1 = KS()
it, _ = run([{"file": 'inbox/素材/待處理/第二批_1218/996_我問天.mp3', "type": "audio", "tags": [], "segments": [], "nameType": "猜歌名", "nameTitle": "我問天"}])
d4 = 'inbox/素材/已採用/音樂/996_我問天.mp3'
check('新上傳只有 nameTitle／nameType → 入庫並寫入，題庫檔不動', d4 in it and it[d4].get('nameTitle') == '我問天' and it[d4].get('nameType') == '猜歌名' and KS() == raw1)
it, _ = run([{"file": song, "type": "audio", "name": "/舊名稱/猜歌名"}])
it, _ = run([{"file": song, "type": "audio", "nameType": "猜歌手"}])
check('有 nameType 時丟掉開頭斜線的舊 name', 'name' not in it[song] and it[song].get('nameType') == '猜歌手' and KS() == raw1)
it, _ = run([{"file": song, "type": "audio", "name": "歌手/歌名/猜歌手"}])
it2, _ = run([{"file": song, "type": "audio", "name": None}])
check('name 寫入與 null 移除', it[song].get('name') == '歌手/歌名/猜歌手' and 'name' not in it2[song])
open(os.path.join(tmp, 'inbox/素材/待處理/第二批_1218/995_空.mp3'), 'wb').write(b'x')
it, _ = run([{"file": 'inbox/素材/待處理/第二批_1218/995_空.mp3', "type": "audio", "nameTitle": "", "wholeMat": False}])
check('空字串或 wholeMat:false 不入庫、不新增資料', os.path.exists(os.path.join(tmp, 'inbox/素材/待處理/第二批_1218/995_空.mp3')) and not any('995_空' in k for k in it))
r = run([{"file": 'inbox/素材/待處理/第二批_1218/995_空.mp3', "type": "audio", "nameType": "猜歌名"}, {"file": 'inbox/素材/待處理/第二批_1218/995_空.mp3', "type": "audio", "nameTitle": "空"}], fail=True)
check('同一首待處理的歌寫兩行 → 整批不做並說明', r.returncode != 0 and '寫了兩行' in r.stderr)
# 5 新規則：素材片段不出題；題目＋答案成對時答案音檔放進 answer
def active(it, ks_raw):
    Q = {q['id']: q for q in json.loads(ks_raw.rsplit('/*BANK*/', 1)[1].split('/*END*/', 1)[0])}
    return [Q[i] for i in it[song]['questions'] if Q[i].get('status') != 'off']
seg = old['segments'][0]
def allq(it, ks_raw):
    Q = {q['id']: q for q in json.loads(ks_raw.rsplit('/*BANK*/', 1)[1].split('/*END*/', 1)[0])}
    return [Q[i] for i in it[song]['questions']]
st0 = {q['id']: q.get('status') for q in allq(json.load(open(os.path.join(tmp, 'bank/songs.json'), encoding='utf-8'))['items'], KS())}
it, _ = run([{"file": song, "type": "audio", "answer": old['answer'], "tags": [], "segments": [dict(seg, nature="素材", plays=["猜歌手"])]}])
check('素材片段（就算還留著玩法）不出題：沒有新題號', set(q['id'] for q in allq(it, KS())) <= set(st0))
check('不改題目的 status（老大 12-21：啟用停用由老大決定）', {q['id']: q.get('status') for q in allq(it, KS())} == st0)
s1 = dict(seg, start=seg['start'], end=seg['start'] + 5, part="前奏", plays=[], nature="題目")
s2 = dict(seg, part="副歌", plays=[], nature="答案")
it, _ = run([{"file": song, "type": "audio", "answer": old['answer'], "tags": [], "segments": [s1, s2]}])
a = [q for q in allq(it, KS()) if q['play'] == '猜歌名']
check('只標題目（前奏）＋答案（副歌）→ 自動出猜歌名，答案音檔放進 answer、不寫回片段玩法', len(a) == 1 and isinstance(a[0]['answer'], dict) and a[0]['answer']['audio'] != a[0]['question']['audio'] and all(x['plays'] == [] for x in it[song]['segments']) and it[song].get('role') == '猜歌名')
shutil.rmtree(tmp)
print('全部通過' if ok else '有失敗'); sys.exit(0 if ok else 1)
