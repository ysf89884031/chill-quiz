# 把投影頁「公布前」各步驟的截圖縮成 1024×576，放到 <截圖資料夾>/<題組>/玩家/（給模擬玩家看）。
# 只收跑題組結果裡標記「公布前」的步驟，檔名同原圖；公布後的畫面一律不放。用法：python3 -I 02_縮圖.py
import json, os, re, sys
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, '..', '資料')
SHOTS = os.environ.get('SHOTROOT', '/tmp/claude-0/s/534220451700/scratchpad/shots')
for g in ['g01', 'g02', 'g03', 'g04', 'g05']:
    f = os.path.join(DATA, '跑題組_%s.json' % g)
    if not os.path.exists(f):
        print(g, '沒有結果檔'); continue
    d = json.load(open(f, encoding='utf-8'))
    src = os.path.join(SHOTS, g); dst = os.path.join(src, '玩家'); os.makedirs(dst, exist_ok=True)
    for old in os.listdir(dst):
        os.remove(os.path.join(dst, old))
    n = 0; skip = 0
    for q in d['題目']:
        for s in q['步驟']:
            name = s['截圖']
            if not s.get('公布前') or not re.match(r'^投影_r\d\d_q\d\d_s\d+\.jpg$', name):
                skip += 1; continue
            p = os.path.join(src, name)
            if not os.path.exists(p):
                skip += 1; continue
            im = Image.open(p).convert('RGB').resize((1024, 576), Image.LANCZOS)
            im.save(os.path.join(dst, name), 'JPEG', quality=70); n += 1
    bad = [x for x in os.listdir(dst) if '公布' in x]
    print(g, '縮圖', n, '張；略過', skip, '；玩家資料夾裡含「公布」的檔案', len(bad))
