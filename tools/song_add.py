"""K 歌之王：把編輯頁貼回的歌曲（有 file 的行）做成題目。

用法：python3 -I tools/song_add.py <編輯結果.jsonl>
- 每行一首歌：file、answer（歌手〈歌名〉（《作品》））、tags、reject、segments。
- 片段用 tools/cut.py 剪到 assets/audio/ksong/s<歌曲編號>-<片段編號>.mp3（已出題的歌依段落對應原本的片段，重剪並更新）。
- 玩法：猜歌名、猜歌手、猜主題曲（版型 G）、歌詞填空（版型 J，要有 lyrics 的［ ］和 pause）、
  空耳（答案播放）（版型 D，要有 mondegreen；original 是原歌詞，公布時播放片段）。
- 不改題目的 status（啟用停用由老大決定，2026-12-21）：片段不再有的玩法只列在回報的 off_suggest，沿用的舊題保留原本的 status；bank/songs.json 會更新（含 updated）。
- 整首是素材（wholeMat，2026-12-18）：行裡有 "wholeMat":true 就在 songs.json 該首歌寫 "wholeMat": true，null 就移除。
  只有標記、沒有片段（segments 沒寫或是空的）時只改標記，不剪片段、不動題目。
  還在 inbox/素材/待處理/ 的新歌勾 true 時順便入庫：檔案移到 inbox/素材/已採用/音樂/（檔名不改），songs.json 新增一筆（沒有片段、沒有題目）。
- 名稱（2026-12-18）：name（"歌手/歌名/類型"，null＝移除）、nameTitle（歌名）、nameType（出題類型，老大選的）照寫進 songs.json 該首歌；
  有 nameTitle／nameType 時，舊的開頭「/」的 name 丟掉。只有這些欄位的行同上：只改資料、待處理的新歌順便入庫。
- 重建歌曲資料時保留 role、name、wholeMat、nameTitle、nameType（song_add 本身不產生它們；role 跟著這次出的玩法）。
做完一定要接著執行 tools/song_rules.py（拆標點、重算難度）和 build.py。
"""
import json, os, re, subprocess, sys
edits=[json.loads(l) for l in open(sys.argv[1]) if l.strip()]
p='bank/ksong.js'; src=open(p).read()
head,rest=src.rsplit('/*BANK*/',1); body,tail=rest.split('/*END*/',1)
qs=json.loads(body); byid={q['id']:q for q in qs}
sj=json.load(open('bank/songs.json'))
import datetime
ASK={"猜歌名":"這是哪一首歌？","猜歌手":"這首歌是誰唱的？","猜主題曲":"這是哪部戲的主題曲？"}
PN={"前奏":"前奏","副歌":"副歌","中間":"中間片段","主歌":"主歌"}
WORK={"當":"還珠格格"}
n=max(int(q['id'].split('-')[1]) for q in qs)
groups=sorted({v['group'] for v in sj['items'].values()})
nextg=max(int(g[-2:]) for g in groups)+1
report={'new':[],'off_suggest':[],'recut':0,'whole':[]}
def norm(t): return re.sub(r'\[([^\]]+)\]', r'［\1］', t.strip().lstrip('「').rstrip('」'))
KEEP=('role','name','wholeMat','nameTitle','nameType')
META=('wholeMat','name','nameTitle','nameType')  # 只改這些欄位的行：不剪片段、不動題目
def has_val(ed):  # 要寫入的值：wholeMat 只有 true 算，名稱要是非空字串；null、空字串、false 都只算「移除」
    return ed.get('wholeMat') is True or any(isinstance(ed.get(k),str) and ed[k].strip() for k in ('name','nameTitle','nameType'))
# 先檢查全部的行，有問題就整批不做（避免檔案搬了一半、資料沒寫）
errs=[]; dsts=set()
for i,ed in enumerate(edits,1):
    f=ed.get('file') or ''
    if ed.get('segments') and not ed.get('answer') and f not in sj['items']: errs.append(f'第 {i} 行 {f}：有片段但沒有 answer（歌手〈歌名〉），新歌要先在編輯頁填答案')
    if ed.get('segments') and not re.match(r'(.*?)〈(.*?)〉',ed.get('answer') or (sj['items'].get(f) or {}).get('answer') or ''): errs.append(f'第 {i} 行 {f}：answer 格式要是 歌手〈歌名〉')
    if has_val(ed) and f not in sj['items']:
        if not os.path.exists(f): errs.append(f'第 {i} 行：找不到檔案 {f}')
        elif f.startswith('inbox/素材/待處理/'):
            d='inbox/素材/已採用/音樂/'+f.rsplit('/',1)[1]
            if d in dsts: errs.append(f'第 {i} 行：同一首待處理的歌 {f} 寫了兩行以上，請合併成一行')
            elif os.path.exists(d): errs.append(f'第 {i} 行：已採用/音樂 已有同名檔 {d}，請先處理')
            dsts.add(d)
if errs: sys.exit('沒有做任何修改，請先處理：\n'+'\n'.join(errs))
qchanged=False
def set_whole(f,v,ed):
    """整首是素材與名稱欄位（wholeMat、name、nameTitle、nameType）；回傳（可能已移動的）檔案路徑"""
    global nextg
    add=has_val(ed)  # 有要寫入的值（不是只有取消）
    if add and f not in sj['items'] and f.startswith('inbox/素材/待處理/'):
        dst='inbox/素材/已採用/音樂/'+f.rsplit('/',1)[1]
        os.rename(f,dst); report['whole'].append(f'入庫 {f} → {dst}'); f=dst
    if f not in sj['items']:
        if not add: return f
        sj['items'][f]={"answer":ed.get('answer') or "","tags":ed.get('tags') or [],"group":f'ksong-s{nextg:02d}',"segments":[],"questions":[],"pop":ed.get('pop') or "熱門"}
        nextg+=1
    it=sj['items'][f]
    if 'wholeMat' in ed:
        if v is True: it['wholeMat']=True
        else: it.pop('wholeMat',None)
        report['whole'].append(f'{f}：整首是素材 {"勾" if v is True else "取消"}')
    if 'name' in ed:
        if ed['name']: it['name']=ed['name']
        else: it.pop('name',None)
    for k in ('nameTitle','nameType'):
        if k in ed:
            if ed[k]: it[k]=ed[k]
            else: it.pop(k,None)
    if ('nameTitle' in ed or 'nameType' in ed) and str(it.get('name','')).startswith('/'): it.pop('name',None)  # 舊的開頭斜線名稱丟掉
    if any(k in ed for k in ('name','nameTitle','nameType')): report['whole'].append(f'{f}：名稱 '+'、'.join(f'{k}={ed[k]}' for k in ('name','nameTitle','nameType') if k in ed))
    it['updated']=datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    return f
for ed in edits:
    if any(k in ed for k in META):
        ed['file']=set_whole(ed['file'],ed.get('wholeMat'),ed)
        if not ed.get('segments'): continue  # 只有標記或名稱：不剪片段、不動題目
    f=ed['file']; ans=ed.get('answer') or sj['items'][f]['answer']; qchanged=True
    m=re.match(r'(.*?)〈(.*?)〉',ans); singer,title=m.group(1).strip(),m.group(2)
    mw=re.search(r'（《(.+?)》',ans); work=WORK.get(title) or (mw.group(1) if mw else None)
    old=sj['items'].get(f)
    if old: g=old['group']; oldsegs=old['segments']
    else: g=f'ksong-s{nextg:02d}'; nextg+=1; oldsegs=[]
    si=g[-2:]
    rej={x.split(':',1)[1] for x in ed.get('reject',[]) if x.startswith('tags:')}
    tags=[t for t in dict.fromkeys((old['tags'] if old else [])+ed['tags']) if t not in rej]
    if singer=='范逸臣' and '#范逸臣' not in tags: tags.append('#范逸臣')
    # 新片段對應舊片段：同一種段落依出現順序對應
    oldk={}; cnt={}
    for k,s in enumerate(oldsegs,1): cnt[s['part']]=cnt.get(s['part'],0)+1; oldk[(s['part'],cnt[s['part']])]=k
    used=set(oldk.values()); nk=len(oldsegs); cnt={}
    groupq=[q for q in qs if q.get('group')==g]
    keep=set()
    duet=bool(re.search(r'、|&|＆|／| x | X |feat\.?',singer))
    # 1. 剪片段（每段都剪；素材片段剪了但不出題）
    for s in ed['segments']:
        s.setdefault('part','副歌'); s.setdefault('level',1 if s['part']=='副歌' else 2)
        s.setdefault('plays',[])
        if duet and '猜歌手' in s['plays']:
            # 合唱（多位歌手）不出猜歌手；這段只剩猜歌手時改成猜歌名
            s['plays']=[x for x in s['plays'] if x!='猜歌手']
            if not [x for x in s['plays'] if x in ('猜歌名','猜主題曲','倒放猜歌','空耳（答案播放）','歌詞填空')]: s['plays']=['猜歌名']+s['plays']
        cnt[s['part']]=cnt.get(s['part'],0)+1
        k=oldk.get((s['part'],cnt[s['part']]))
        if k is None: nk+=1; k=nk
        s['_k']=k
        out=f'assets/audio/ksong/s{si}-{k}.mp3'
        r=subprocess.run(['python3','-I','tools/cut.py',f,str(s['start']),str(s['end']),out],capture_output=True,text=True,check=True)
        s['_se']=json.loads(r.stdout.strip().splitlines()[-1]); s['_out']=out; report['recut']+=1
    # 2. 決定要出的題（2026-12-18 新規則：題目／答案成對）
    #    猜歌名、猜歌手、猜主題曲：題目片段＝性質「題目」那段（沒有標性質時＝寫了這個玩法的那段），
    #    答案片段＝性質「答案」那段或寫了「X（答案播放）」的那段，公布答案時播；只有答案片段、沒有題目片段的不出題。
    #    2026-12-26 老大：猜歌手只播一段副歌、猜主題曲只播一段片段（不限副歌），公布都不另播，所以這兩種不放答案片段；只有猜歌名公布時播答案片段（副歌）。
    #    空耳、歌詞填空、倒放猜歌：照舊，每段各一題。
    segs_=[s_ for s_ in ed['segments'] if s_.get('nature')!='素材']  # 素材片段：剪了但不出題、也不當答案
    def blk(s): return {"audio":s['_out'],"start":s['_se']['start'],"end":s['_se']['end']}
    jobs=[]  # (玩法, 題目片段, 答案片段)
    # 片段都沒寫玩法、只標了題目＋答案時，照自動分配表：題目是前奏或中間＋答案是副歌＝猜歌名（2026-12-26 老大：猜歌手只用一段副歌、猜主題曲只用一段片段（不限副歌），公布不另播，不再自動分配成猜歌手）
    auto={}  # 自動分配的玩法只用來出題，不寫回片段資料
    if not any(x for s_ in segs_ for x in s_['plays']):
        t0=next((s_ for s_ in segs_ if s_.get('nature')=='題目'),None); a0=next((s_ for s_ in segs_ if s_.get('nature')=='答案'),None)
        if t0 and a0 and a0['part']=='副歌':
            X0={'中間':'猜歌名','前奏':'猜歌名','主歌':'猜歌名'}.get(t0['part'])
            if X0: auto={id(t0):[X0]}
    P=lambda s_: auto.get(id(s_),s_['plays'])
    for X in ('猜歌名','猜歌手','猜主題曲'):
        inv=[s for s in segs_ if X in P(s) or X+'（答案播放）' in P(s)]
        if not inv: continue
        aseg=[s for s in segs_ if s.get('nature')=='答案' or X+'（答案播放）' in P(s)]
        tseg=[s for s in segs_ if s.get('nature')=='題目']
        q_=tseg[0] if tseg else next((s for s in inv if X in P(s) and s not in aseg),None)
        if q_ is None: continue
        a_=next((s for s in aseg if s is not q_),None) if X=='猜歌名' else None
        jobs.append((X,q_,a_))
    for s in segs_:
        for pl in ('空耳（答案播放）','歌詞填空','倒放猜歌'):
            if pl in P(s): jobs.append((pl,s,None))
    extra=f"・《{work}》主題曲" if work else ""
    aud=lambda q: (q['question'] if isinstance(q['question'],dict) else {}).get('audio') or (q['answer'] if isinstance(q['answer'],dict) else {}).get('audio')
    for pl,s,a_ in jobs:
        out=s['_out']; se=s['_se']
        if pl in ASK:
            if pl=='猜主題曲' and not work: continue
            atext={"猜歌名":f"{singer}〈{title}〉","猜歌手":singer,"猜主題曲":f"《{work}》"}[pl]
            note={"猜歌名":PN[s['part']]+extra,"猜歌手":f"〈{title}〉{PN[s['part']]}{extra}","猜主題曲":f"{singer}〈{title}〉{PN[s['part']]}"}[pl]
            if a_: note+=f"；公布播{PN[a_['part']]}"
            fields={"question":dict(blk(s),text=ASK[pl]),"answer":dict(blk(a_),text=atext) if a_ else atext,"note":note}
        elif pl=='倒放猜歌':
            rev=out.replace('.mp3','-rev.mp3')
            subprocess.run(['ffmpeg','-v','error','-y','-i',out,'-af','areverse','-c:a','libmp3lame','-b:a','160k',rev],check=True)
            dur=float(subprocess.run(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',rev],capture_output=True,text=True).stdout.strip())
            fields={"question":{"audio":rev,"start":round(max(0,dur-se['end']),2),"end":round(dur-se['start'],2),"text":"倒著播放，這是哪一首歌？"},
                    "answer":{"audio":out,"start":se['start'],"end":se['end'],"text":f"{singer}〈{title}〉"},"note":"倒放・"+PN[s['part']]+extra}
        elif pl=='空耳（答案播放）' and (s.get('mondegreen') or '').strip():
            fields={"template":"D","title":"這是哪一首歌的空耳？","question":s['mondegreen'].strip(),
                    "answer":{"audio":out,"start":se['start'],"end":se['end'],"text":f"{singer}〈{title}〉"},
                    "note":("原詞："+s['original'].strip()) if (s.get('original') or '').strip() else "","part":s['part']}
        elif pl=='歌詞填空' and s.get('lyrics') and re.search(r'\[|［',s['lyrics']) and s.get('pause') is not None:
            ly=norm(s['lyrics']); blanks=[b.strip('。，、 ') for b in re.findall(r'［([^］]+)］',ly)]
            pz=round(se['start']+s['pause']-s['start'],2)
            fields={"template":"J","question":{"audio":out,"start":se['start'],"end":se['end'],"text":"空格裡唱的是什麼？"},"lyrics":ly,"pause":pz,"answer":"、".join(blanks),"note":f"{singer}〈{title}〉{PN[s['part']]}"}
        else: continue
        key=aud(fields)
        qpl={'空耳（答案播放）':'空耳猜歌'}.get(pl,pl)  # 題庫裡的玩法名稱
        # 沿用同一首歌、同玩法的舊題號（先找同音檔，再找還在用的，最後找停用的），避免關卡引用的題號失效
        cand=[q for q in groupq if q['play']==qpl and q['id'] not in keep]
        ex=[q for q in cand if aud(q)==key] or [q for q in cand if q.get('status')!='off'] or cand
        if ex:
            q=ex[0]
            for dk in ('question','answer','note','lyrics','pause','title','template','part'):
                if dk not in fields: q.pop(dk,None)
            q.update(fields); q['level']=s['level']; q['tags']=tags  # status 不動（老大 2026-12-21）
        else:
            n+=1; q={"id":f"ksong-{n:03d}","type":"open"}
            if 'template' in fields: q['template']='J'
            q.update({"level":s['level'],"domain":"音樂","play":qpl,"group":g,"tags":tags}); q.update(fields)
            qs.append(q); groupq.append(q); report['new'].append(q['id'])
        keep.add(q['id'])
    for q in groupq:
        if q['id'] not in keep and q.get('status')!='off': report.setdefault('off_suggest',[]).append(q['id'])  # 只建議，不改 status
    for q in groupq: q['tags']=tags
    segs=[{k:v for k,v in s.items() if k not in ('_k','_se','_out')} for s in ed['segments']]
    kept={k:old[k] for k in KEEP if old and k in old}
    ROLE={'空耳（答案播放）':'空耳','猜主題曲':'猜作品','歌詞填空':'歌詞填空','猜歌手':'猜歌手','猜歌名':'猜歌名'}
    if jobs and jobs[0][0] in ROLE: kept['role']=ROLE[jobs[0][0]]  # 分類跟著這次出的玩法
    kept.update({k:v for k,v in sj['items'].get(f,{}).items() if k in KEEP and k!='role'})  # set_whole 剛寫入的值
    sj['items'][f]={"answer":ans.strip(),"tags":tags,"group":g,"segments":segs,"questions":[q['id'] for q in qs if q.get('group')==g],"pop":ed.get("pop") or (old or {}).get("pop") or "熱門","updated":datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),**kept}
# 欄位順序整理
order=["id","type","template","level","domain","play","group","status","part","tags","title","question","lyrics","pause","answer","note","tip"]
qs=[{k:q[k] for k in order if k in q} for q in qs]
if qchanged: open(p,'w').write(head+'/*BANK*/[\n'+",\n".join("  "+json.dumps(q,ensure_ascii=False) for q in qs)+'\n]/*END*/'+tail)  # 只有標記時不重寫題庫
json.dump(sj,open('bank/songs.json','w'),ensure_ascii=False,indent=1)
print(json.dumps(report,ensure_ascii=False), len(qs))
