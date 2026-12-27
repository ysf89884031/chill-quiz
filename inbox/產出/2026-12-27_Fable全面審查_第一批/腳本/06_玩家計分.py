# 模擬玩家分 4 隊計分（估計）：選擇題取隊內把握最高的人的答案（要在 8 秒內）；搶答取各隊最快按的人，依時間排序，先答對的得分；
# 看圖題時間＝（第幾張−1）×8 秒＋幾秒；開放搶答 1 秒內按又答錯扣 1 分；第 6 關照追分規則。系列關卡第 1 題（題本缺聲音說明）不計。
import json,collections,math
D="/home/user/chill-quiz/inbox/產出/2026-12-27_Fable全面審查_第一批"; S="/tmp/claude-0/s/534220451700/scratchpad"
A=json.load(open(S+'/玩家答案_整理.json')); T=json.load(open(S+'/待判.json')); J=json.load(open(S+'/判題結果.json'))
bank=json.load(open(D+'/資料/題組題目.json'))
ver={}; hard=[]
for x in T:
    if x.get('判'): v=True
    else:
        j=J[str(x['n'])]; v= j['判']=='對' or (j['判']=='難判' and j['傾向']=='對')
        if j['判']=='難判': hard.append(dict(x,**j))
    ver[(x['g'],x['who'],x['題'])]=v
TEAMS={'第1隊（阿哲、美玲、小宇）':['01阿哲','03美玲','05小宇'],'第2隊（小薇、阿伯）':['02小薇','04阿伯'],'第3隊（欣怡、志明、雅婷）':['06欣怡','07志明','10雅婷'],'第4隊（佩君、建國）':['08佩君','09建國']}
P=[p for t in TEAMS.values() for p in t]
def chase(sc):
    o=sorted(sc,reverse=True); T_=(o[0]+o[1])/2 if o[0]-o[1]>5 else o[1]
    up=[i for i,s in enumerate(sc) if o[0]-s>5]; return (T_,up) if up else None
res={}; md=['# 模擬玩家試玩計分（估計：玩家是語言模型扮演，聲音題是依角色估計認不認得）\n']
for g in('g01','g03'):
    grp=[x for x in bank['groups'] if x['key']==g][0]; key=json.load(open(f'{D}/資料/玩家試玩_答案對照_{g}.json'))
    ans={p:{a['題']:a for a in A[f'{g}_{p}']} for p in P}
    if g=='g03':
        for p in P:
            for k,a in {a['題']:a for a in A[f'g01_{p}']}.items():
                if k.startswith('R01-'): ans[p][k]=a
        key=[dict(k,g='g03') for k in json.load(open(f'{D}/資料/玩家試玩_答案對照_g01.json')) if k['r']==1]+key
    def ok(p,k,a):
        if a.get('對') is not None: return bool(a['對'])
        return ver.get((g if not (g=='g03' and k.startswith('R01-')) else 'g01',p,k),False)
    sc=[0,0,0,0]; pl={p:collections.Counter() for p in P}; rows=[]; qstat=[]; buzzwin=collections.Counter(); tags=collections.defaultdict(collections.Counter)
    for r in range(0,11):
        ks=[k for k in key if k['r']==r]
        if not ks: continue
        rk=grp['rounds'][r]; scoring=bank['rounds'][rk]['scoring']; start=sc[:]
        ch=chase(sc) if r==6 else None; cnt=[0,0,0,0]
        for k in ks:
            qk=f"R{k['r']:02d}-Q{k['q']:02d}"
            if r==8 and k['q']==1: continue
            pts=scoring.get('fixed') if 'fixed' in scoring else scoring['level'][str(k['level'])]
            right=[p for p in P if ok(p,qk,ans[p][qk])]
            for p in P:
                a=ans[p][qk]; pl[p]['題']+=1; pl[p][f'r{r}題']+=1
                if p in right: pl[p]['對']+=1; pl[p][f'r{r}對']+=1
                if k['type']=='choice' and a.get('來得及') is False: pl[p]['選擇來不及']+=1
                if k['type']=='choice': pl[p]['選擇題']+=1
                for t in a.get('標籤') or []: tags[r][t]+=1; pl[p]['標:'+t]+=1
            qstat.append((qk,k['id'],k['type'],k['play'],k['level'],len(right),k['question'][:30],k['answer'][:20]))
            if r==0: continue
            if k['type']=='choice':
                for ti,(tn,ms) in enumerate(TEAMS.items()):
                    best=max(ms,key=lambda p:(ans[p][qk].get('把握') or 0)); a=ans[best][qk]
                    if (a.get('幾秒') or 0)>8 and a.get('來得及') is False: continue
                    if best in right:
                        if ch: 
                            if ti in ch[1]: cnt[ti]+=1
                        else: sc[ti]+=pts
            else:
                order=[]
                for ti,(tn,ms) in enumerate(TEAMS.items()):
                    bz=[p for p in ms if ans[p][qk].get('搶')]
                    if not bz: continue
                    tm=lambda p:((ans[p][qk].get('第幾張') or 1)-1)*8+(ans[p][qk].get('幾秒') or 5)
                    f=min(bz,key=tm); order.append((tm(f),ti,f))
                for tm_,ti,f in sorted(order):
                    if f in right: sc[ti]+=pts; buzzwin[f]+=1; pl[f]['搶到得分']+=1; break
                    elif tm_<1 and k['media'] in('圖片','聲音','影片'): sc[ti]-=1
        if ch:
            for ti in ch[1]: sc[ti]+=math.floor((ch[0]-start[ti])*cnt[ti]/10)
        if r>0: rows.append((r,bank['rounds'][rk]['name'],[sc[i]-start[i] for i in range(4)],sc[:],('追分：目標 %s，上場第 %s 隊，答對 %s'%(ch[0],'、'.join(str(i+1) for i in ch[1]),cnt)) if ch else ''))
    md.append(f"\n## {grp['name']}\n\n| 關 | 關卡 | 本關得分（第1～4隊） | 累計 | 備註 |\n|---|---|---|---|---|")
    for r,n,dlt,cum,note in rows: md.append(f"| {r} | {n} | {'、'.join(map(str,dlt))} | {'、'.join(map(str,cum))} | {note} |")
    md.append('\n最終：'+'；'.join(f'{tn} {sc[i]} 分' for i,tn in enumerate(TEAMS)))
    md.append("\n| 玩家 | 個人答對率 | 選擇題來不及 | 搶到並得分 | 各關答對題數（示範,1…10） | 最常貼的標籤 |\n|---|---|---|---|---|---|")
    for p in P:
        c=pl[p]; tg=sorted(((v,k[2:]) for k,v in c.items() if k.startswith('標:')),reverse=True)[:4]
        md.append(f"| {p[2:]} | {c['對']}／{c['題']}（{100*c['對']//max(1,c['題'])}%） | {c['選擇來不及']}／{c['選擇題']} | {c['搶到得分']} | {'、'.join(str(c.get(f'r{r}對',0)) for r in range(0,11) if c.get(f'r{r}題'))} | {'、'.join(f'{k}{v}' for v,k in tg)} |")
    md.append("\n各關 10 人平均答對率與標籤：\n\n| 關 | 關卡 | 平均答對率 | 沒人會的題 | 9 人以上會的題 | 標籤（次數） |\n|---|---|---|---|---|---|")
    for r in range(0,11):
        qs=[q for q in qstat if q[0].startswith(f'R{r:02d}')]
        if not qs: continue
        rk=grp['rounds'][r]
        md.append(f"| {r} | {bank['rounds'][rk]['name']} | {100*sum(q[5] for q in qs)//(10*len(qs))}% | {sum(1 for q in qs if q[5]==0)} | {sum(1 for q in qs if q[5]>=9)} | {'、'.join(f'{k}{v}' for k,v in tags[r].most_common(5))} |")
    md.append("\n沒人答對的題：\n")
    for q in qstat:
        if q[5]==0: md.append(f"- {q[0]} {q[1]}（{q[3]}，難度 {q[4]}）{q[6]}… 答案：{q[7]}")
    md.append("\n只有 1～2 人答對的題：\n")
    for q in qstat:
        if 0<q[5]<=2: md.append(f"- {q[0]} {q[1]}（{q[3]}，難度 {q[4]}，{q[5]} 人）{q[6]}… 答案：{q[7]}")
    res[g]=dict(scores=sc)
md.append("\n## 判題時「難判」的答案（主持人當場會猶豫）\n\n| 題目 | 正解 | 玩家答 | 傾向 | 原因 |\n|---|---|---|---|---|")
for h in hard: md.append(f"| {h['id']} {h['題目'][:30]} | {h['正解']} | {h['who'][2:]}：{h['玩家答'][:40]} | {h['傾向']} | {h['因']} |")
open(D+'/資料/模擬玩家計分.md','w').write('\n'.join(md)); print('\n'.join(md))
