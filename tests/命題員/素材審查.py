# 全部素材審查：素材卡→出題卡→展開題號→關卡，列出不會出現、同作品超過 2 題、真人動漫混關、影視題幹格式、跨關重複。用法：python3 -I tests/命題員/素材審查.py <輸出.json>（V15 2026-12-24）
import json,re,collections,sys
R='/home/user/chill-quiz/'
def bank(f):
    t=open(R+'bank/'+f).read(); return json.loads(t.split('/*BANK*/')[-1].split('/*END*/')[0])
mats={m['mid']:m for m in json.load(open(R+'bank/materials.json'))}
vids={v['mid']:v for v in json.load(open(R+'bank/videos.json'))}
cards={}
for f in ('pic.js','brand.js','who.js'):
    for c in bank(f): cards[c['id']]=dict(c,_f=f)
qs={}
for f in ('anime.js','cold.js'):
    for q in bank(f): qs[q['id']]=dict(q,_f=f)
rd=json.load(open(R+'bank/rounds.json'))
rounds=[('free',x) for x in rd['freeRounds']]+[('round',x) for x in rd['rounds']]+[('demo',rd['demo'])] if isinstance(rd.get('demo'),dict) else [('free',x) for x in rd['freeRounds']]+[('round',x) for x in rd['rounds']]
useIn=collections.defaultdict(list)
for kind,r in rounds:
    for i in r.get('ids',[]): useIn[i].append(r['key'])
ASK_SUF={'猜作品':'work','猜台詞':'quote','猜招式':'move','猜品牌':'brand','猜物品':'item','猜地點':'place'}
def asksOf(c):
    a=[]
    if c.get('work') and not c.get('hideWork'): a.append('猜作品')
    if c.get('people'): a.append('猜人物')
    if c.get('quote'): a.append('猜台詞')
    if c.get('move'): a.append('猜招式')
    if c.get('brand'): a.append('猜品牌')
    if c.get('item'): a.append('猜物品')
    if c.get('place'): a.append('猜地點')
    return a
def expand(c):
    on=c.get('asks')
    out=[]
    for a in asksOf(c):
        if on is not None and a not in on: continue
        if a=='猜人物':
            for i,p in enumerate(c['people']): out.append(f"{c['id']}-person{i+1}")
        else: out.append(f"{c['id']}-{ASK_SUF[a]}")
    for cc in c.get('asksCustom',[]) or []:
        if on is None or cc.get('name') in on: out.append(f"{c['id']}-custom?{cc.get('name')}")
    return out
# 所有題目 → 素材
def mids_in(o):
    s=json.dumps(o,ensure_ascii=False); return set(re.findall(r'M-\d{4}',s))
rep=collections.defaultdict(list)
matCards=collections.defaultdict(list)
for cid,c in cards.items():
    if c.get('mid'): matCards[c['mid']].append(cid)
matQs=collections.defaultdict(list)
for qid,q in qs.items():
    for m in mids_in({k:v for k,v in q.items() if k not in('note','_f')}): matQs[m].append(qid)
# ---- 每張圖片素材
rows=[]
expandable={}
for mid,m in mats.items():
    cs=matCards.get(mid,[]); ql=matQs.get(mid,[])
    prob=[]
    ok=m.get('state')=='已核准'
    for cid in cs:
        c=cards[cid]; ex=expand(c); off=c.get('status')=='off'
        willExpand= ok and m.get('solo') and not off
        for e in ex:
            expandable[e]=dict(mid=mid,card=cid,will=willExpand,off=off,work=c.get('work'),imgType=m.get('imgType'))
        if ex and not ok: prob.append(f'素材不採用但出題卡 {cid} 有開提問 {c.get("asks")}' + ('（卡已停用）' if off else ''))
        elif ex and ok and not m.get('solo'): prob.append(f'素材只允許插圖（solo:false）但出題卡 {cid} 開了 {c.get("asks")}')
        used=[e for e in ex if useIn.get(e)]
        if willExpand and ex and not used: prob.append(f'出題卡 {cid} 的題目 {ex} 沒排進任何關卡')
        if c.get('work') and m.get('work') and c['work']!=m['work']: prob.append(f'作品名不一致：素材「{m["work"]}」／出題卡「{c["work"]}」')
    for qid in ql:
        q=qs[qid]
        if q.get('status')=='off': continue
        if not (ok and m.get('illus')) and not (ok and m.get('solo')): prob.append(f'題目 {qid} 引用此素材，但素材{"不採用" if not ok else "未允許插圖"}，投影會整題拿掉')
        elif not m.get('illus'): prob.append(f'題目 {qid} 把它當插圖，但素材 illus:false（只允許單獨出題）')
    if ok and not cs and not ql: prob.append('已核准但沒有任何出題卡或題目使用')
    if ok and cs and not any(expand(cards[c]) for c in cs) and not ql: prob.append(f'已核准但出題卡 {cs} 沒開任何提問、也沒當插圖')
    if len(cs)>1: prob.append(f'同一素材有多張出題卡 {cs}')
    rows.append((mid,m.get('state'),m.get('solo'),m.get('illus'),m.get('imgType'),m.get('work'),m.get('subject'),cs,ql,prob))
# ---- 影片
vrows=[]
for mid,v in vids.items():
    path=v.get('video','')
    ql=[qid for qid,q in qs.items() if mid in json.dumps(q,ensure_ascii=False) or (path and path in json.dumps(q,ensure_ascii=False))]
    segs=[(s.get('sid'),s.get('state'),s.get('role')) for s in v.get('segments',[])]
    prob=[]
    for qid in ql:
        q=qs[qid]
        if q.get('status')!='off' and not useIn.get(qid): prob.append(f'{qid} 沒排進任何關卡')
        if q.get('status')=='off': prob.append(f'{qid} 已停用')
    if not ql: prob.append('沒有題目使用')
    if any(s[1]!='已核准' for s in segs) and ql: prob.append('有片段未核准：'+str([s for s in segs if s[1]!='已核准']))
    vrows.append((mid,v.get('work'),v.get('subject'),segs,ql,prob))
# ---- 關卡檢查
rprob=[]
allids=set(qs)|set(expandable)
names=collections.Counter(); descs=collections.Counter()
for kind,r in rounds:
    if kind!='free': continue
    names[r.get('name')]+=1; descs[r.get('desc')]+=1
for kind,r in rounds:
    key=r['key']; ser=r.get('series')
    works=collections.Counter(); types=set(); groupsSeen=collections.Counter()
    for i in r.get('ids',[]):
        if i in expandable:
            e=expandable[i]
            if not e['will']: rprob.append((key,f'{i} 不會出現（素材{mats[e["mid"]].get("state")}、solo={mats[e["mid"]].get("solo")}、卡停用={e["off"]}）'))
            works[e['work']]+=1; types.add('真人' if e['imgType'] in('影視','實拍') else e['imgType']); groupsSeen[e['card']]+=1
        elif i in qs:
            q=qs[i]
            if q.get('status')=='off': rprob.append((key,f'{i} 已停用卻在關卡裡'))
            t=q.get('tags',[]); w=[x for x in t if x not in('#動漫','#日本','#電影','#港片','#影集','#經典台詞','#華語','#美國','#韓劇','#陸劇','#台劇') and not re.match(r'#\d',x)]
            works[(w[0] if w else '?')]+=1
            types.add('動漫' if '#動漫' in t else ('真人' if ('#電影' in t or '#影集' in t or '#港片' in t) else '其他'))
            if q.get('domain')=='影視動漫' and '#動漫' not in t and ('#電影' in t or '#影集' in t or '#港片' in t):
                qt=q['question'] if isinstance(q['question'],str) else q['question'].get('text','')
                if not re.match(r'在(電影|影集|電視劇)《',qt) and key.startswith('free'): rprob.append((key,f'{i} 影視題題幹沒用「在電影《》中」開頭：{qt[:30]}'))
        elif i.startswith('pic-') or i.startswith('brand-') or i.startswith('who-'):
            rprob.append((key,f'{i} 找不到對應的出題卡提問（卡沒開這種提問或卡不存在）'))
        else: rprob.append((key,f'{i} 題號不存在'))
    if not ser:
        for w,n in works.items():
            if n>2: rprob.append((key,f'同作品 {w} 有 {n} 題（上限 2）'))
        if '真人' in types and '動漫' in types: rprob.append((key,'真人與動漫混在同一關'))
        for g,n in groupsSeen.items():
            if n>1: rprob.append((key,f'同一張出題卡 {g} 出現 {n} 題'))
    if kind=='free' and len(r.get('ids',[]))!=10: rprob.append((key,f'題數 {len(r.get("ids",[]))}（應為 10）'))
for n,c in names.items():
    if c>1: rprob.append(('名稱',f'副標題重複：{n} ×{c}'))
for n,c in descs.items():
    if c>1: rprob.append(('名稱',f'主標題重複：{n} ×{c}'))
# 重複使用：同題號在多關（free 之間）
freeUse=collections.defaultdict(list)
for kind,r in rounds:
    if kind=='free':
        for i in r.get('ids',[]): freeUse[i].append(r['key'])
dup=[(i,k) for i,k in freeUse.items() if len(k)>1]
json.dump(dict(rows=rows,vrows=vrows,rprob=rprob,dup=dup),open(sys.argv[1],'w'),ensure_ascii=False,indent=1)
print('素材',len(rows),'有問題',sum(1 for r in rows if r[-1]),'影片',len(vrows),'有問題',sum(1 for r in vrows if r[-1]),'關卡問題',len(rprob),'跨關重複',len(dup))
