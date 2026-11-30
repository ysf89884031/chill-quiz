"""K 歌之王：把編輯頁貼回的歌曲（有 file 的行）做成題目。

用法：python3 -I tools/song_add.py <編輯結果.jsonl>
- 每行一首歌：file、answer（歌手〈歌名〉（《作品》））、tags、reject、segments。
- 片段用 tools/cut.py 剪到 assets/audio/ksong/s<歌曲編號>-<片段編號>.mp3（已出題的歌依段落對應原本的片段，重剪並更新）。
- 玩法：猜歌名、猜歌手、猜主題曲（版型 G）、歌詞填空（版型 J，要有 lyrics 的［ ］和 pause）、
  空耳（答案播放）（版型 D，要有 mondegreen；original 是原歌詞，公布時播放片段）。
- 片段不再有的玩法改成 status: off（題號不重用）；bank/songs.json 會更新（含 updated）。
做完一定要接著執行 tools/song_rules.py（拆標點、重算難度）和 build.py。
"""
import json, re, subprocess, sys
edits=[json.loads(l) for l in open(sys.argv[1]) if l.strip()]
p='bank/ksong.js'; src=open(p).read()
head,rest=src.rsplit('/*BANK*/',1); body,tail=rest.split('/*END*/',1)
qs=json.loads(body); byid={q['id']:q for q in qs}
sj=json.load(open('bank/songs.json'))
import datetime
ASK={"猜歌名":"這是哪一首歌？","猜歌手":"這首歌是誰唱的？","猜主題曲":"這是哪部戲的主題曲？"}
PN={"前奏":"前奏","副歌":"副歌","中間":"中間片段"}
WORK={"當":"還珠格格"}
n=max(int(q['id'].split('-')[1]) for q in qs)
groups=sorted({v['group'] for v in sj['items'].values()})
nextg=max(int(g[-2:]) for g in groups)+1
report={'new':[],'off':[],'recut':0}
def norm(t): return re.sub(r'\[([^\]]+)\]', r'［\1］', t.strip().lstrip('「').rstrip('」'))
for ed in edits:
    f=ed['file']; ans=ed['answer']
    m=re.match(r'(.*?)〈(.*?)〉',ans); singer,title=m.group(1).strip(),m.group(2)
    mw=re.search(r'（《(.+?)》）',ans); work=WORK.get(title) or (mw.group(1) if mw else None)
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
    for s in ed['segments']:
        s.setdefault('part','副歌'); s.setdefault('level',1 if s['part']=='副歌' else 2)
        if duet and '猜歌手' in s.get('plays',[]):
            # 合唱（多位歌手）不出猜歌手；這段只剩猜歌手時改成猜歌名
            s['plays']=[x for x in s['plays'] if x!='猜歌手']
            if not [x for x in s['plays'] if x in ('猜歌名','猜主題曲','倒放猜歌','空耳（答案播放）','歌詞填空')]: s['plays']=['猜歌名']+s['plays']
        cnt[s['part']]=cnt.get(s['part'],0)+1
        k=oldk.get((s['part'],cnt[s['part']]))
        if k is None: nk+=1; k=nk
        s['_k']=k
        out=f'assets/audio/ksong/s{si}-{k}.mp3'
        r=subprocess.run(['python3','-I','tools/cut.py',f,str(s['start']),str(s['end']),out],capture_output=True,text=True,check=True)
        se=json.loads(r.stdout.strip().splitlines()[-1]); report['recut']+=1
        extra=f"・《{work}》主題曲" if work else ""
        for pl in s['plays']:
            if pl in ASK:
                a={"猜歌名":f"{singer}〈{title}〉","猜歌手":singer,"猜主題曲":f"《{work}》"}[pl]
                note={"猜歌名":PN[s['part']]+extra,"猜歌手":f"〈{title}〉{PN[s['part']]}{extra}","猜主題曲":f"{singer}〈{title}〉{PN[s['part']]}"}[pl]
                fields={"question":{"audio":out,"start":se['start'],"end":se['end'],"text":ASK[pl]},"answer":a,"note":note}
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
            aud=lambda q: (q['question'] if isinstance(q['question'],dict) else {}).get('audio') or (q['answer'] if isinstance(q['answer'],dict) else {}).get('audio')
            key=aud(fields)
            qpl={'空耳（答案播放）':'空耳猜歌'}.get(pl,pl)  # 題庫裡的玩法名稱
            ex=[q for q in groupq if q['play']==qpl and aud(q)==key]
            if ex:
                q=ex[0]; q.update(fields); q['level']=s['level']; q['tags']=tags; q.pop('status',None)
            else:
                n+=1; q={"id":f"ksong-{n:03d}","type":"open"}
                if 'template' in fields: q['template']='J'
                q.update({"level":s['level'],"domain":"音樂運動","play":qpl,"group":g,"tags":tags}); q.update(fields)
                qs.append(q); groupq.append(q); report['new'].append(q['id'])
            keep.add(q['id'])
    for q in groupq:
        if q['id'] not in keep and q.get('status')!='off': q['status']='off'; report['off'].append(q['id'])
    for q in groupq: q['tags']=tags
    segs=[{k:v for k,v in s.items() if k!='_k'} for s in ed['segments']]
    sj['items'][f]={"answer":ans if not singer else f"{singer}〈{title}〉"+(f"（《{work}》）" if work else ""),"tags":tags,"group":g,"segments":segs,"questions":[q['id'] for q in qs if q.get('group')==g],"pop":ed.get("pop") or (old or {}).get("pop") or "熱門","updated":datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")}
# 欄位順序整理
order=["id","type","template","level","domain","play","group","status","part","tags","title","question","lyrics","pause","answer","note","tip"]
qs=[{k:q[k] for k in order if k in q} for q in qs]
open(p,'w').write(head+'/*BANK*/[\n'+",\n".join("  "+json.dumps(q,ensure_ascii=False) for q in qs)+'\n]/*END*/'+tail)
json.dump(sj,open('bank/songs.json','w'),ensure_ascii=False,indent=1)
print(json.dumps(report,ensure_ascii=False), len(qs))
