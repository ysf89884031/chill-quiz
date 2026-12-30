# 用法：python3 -I tests/素材控/素材缺漏檢查.py（在專案根目錄）
# 掃所有啟用題目：引用的檔案在不在、圖片素材卡是否已核准、引用的影片／音樂片段 sid 是否存在且已核准；另列未審查素材。
import json,re,os,glob,collections
mat={x['mid']:x for x in json.load(open('bank/materials.json',encoding='utf-8'))}
vid={x['mid']:x for x in json.load(open('bank/videos.json',encoding='utf-8'))}
mu=json.load(open('bank/music.json',encoding='utf-8')); mu=mu if isinstance(mu,list) else mu.get('items',[])
allm={**mat,**vid,**{x['mid']:x for x in mu}}
sids={s['sid']:s.get('state') for x in list(vid.values())+mu for s in x.get('segments',[])}
mf,bm,bs=[],[],[]
for f in sorted(glob.glob('bank/*.js')):
  for line in open(f,encoding='utf-8'):
    m=re.search(r'"id": "([^"]+)"',line)
    if not m or '"status": "off"' in line: continue
    q=m.group(1)
    for p in re.findall(r'"((?:assets|media)/[^"]+\.(?:jpg|jpeg|png|webp|mp3|mp4|m4a|webm))"',line):
      if not os.path.exists(p): mf.append((q,p))
    for mid in set(re.findall(r'"(M-\d{4})"',line)):
      x=allm.get(mid)
      if not x: bm.append((q,mid,'不存在'))
      elif mid in mat and x['state']!='已核准': bm.append((q,mid,x['state']))
    for sid in re.findall(r'"(M-\d{4}-\d{2})"',line):
      if sids.get(sid)!='已核准': bs.append((q,sid,sids.get(sid)))
un=[x['mid'] for x in mat.values() if x['state']=='未審查']+[x['mid'] for x in list(vid.values())+mu if x.get('state')=='未審查' or any(s.get('state')=='未審查' for s in x.get('segments',[]))]
print('檔案不存在：',mf or '無')
print('圖片素材沒核准（不採用的題目投影會自動跳過）：',len(bm)); [print('  ',*b) for b in bm]
print('片段不存在或沒核准：',bs or '無')
print('未審查素材：',un or '無')
