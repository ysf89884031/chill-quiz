# 用法：python3 -I tests/素材控/套用圖片編輯結果.py < 貼回檔.jsonl（直接寫入 bank/materials.json；送審查只標 sent，核准另外做）
import json,sys
rows_txt = sys.stdin.read()
rows=[json.loads(l) for l in rows_txt.splitlines() if l.strip()]
p='bank/materials.json'; d=json.load(open(p,encoding='utf-8')); by={m['mid']:m for m in d}
TODAY='2026-12-21'; log=[]
for r in rows:
    m=by[r['mid']]
    for k,v in r.items():
        if k in('mid','action','state'): continue
        if v is None: m.pop(k,None)
        else: m[k]=v
    if m.get('effect')!='放大縮小': m.pop('zoom',None)
    a=r.get('action')
    if a=='不採用': m['state']='不採用'; m['date']=TODAY; m.pop('sent',None)
    elif a=='回未審': m['state']='未審查'; m.pop('date',None); m.pop('sent',None)
    elif a=='送審查':
        if 'state' in r and r['state']=='未審查': m['state']='未審查'; m.pop('date',None)
        m['sent']=True
    log.append((m['mid'],a,m.get('state'),m.get('solo'),m.get('illus')))
open(p,'w',encoding='utf-8').write('[\n'+',\n'.join('  '+json.dumps(x,ensure_ascii=False) for x in d)+'\n]\n')
for x in log: print(*x)
