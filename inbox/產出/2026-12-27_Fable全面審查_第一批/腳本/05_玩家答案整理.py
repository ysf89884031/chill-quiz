# 讀 10 位模擬玩家的答案檔，選擇題自動對答案；搶答題列成待判清單（交給判題幫手照「答案＋也接受」判）
import json,re,glob,os
D="/home/user/chill-quiz/inbox/產出/2026-12-27_Fable全面審查_第一批"; S="/tmp/claude-0/s/534220451700/scratchpad"
out={}; todo=[]
for g in('g01','g03'):
    key={f"R{k['r']:02d}-Q{k['q']:02d}":k for k in json.load(open(f'{D}/資料/玩家試玩_答案對照_{g}.json'))}
    for f in sorted(glob.glob(f'{S}/玩家答案/{g}_*.md')):
        who=os.path.basename(f)[4:-3]; t=open(f).read()
        m=re.search(r'```json\s*(\[.*?\])\s*```',t,re.S)
        try: arr=json.loads(m.group(1))
        except Exception as e: print('解析失敗',f,e); continue
        fb=t[m.end():].strip()
        os.makedirs(f'{D}/資料/模擬玩家原始回饋',exist_ok=True); open(f'{D}/資料/模擬玩家原始回饋/{g}_{who}.md','w').write(f'# {who}｜{g} 整體回饋（模擬玩家原文）\n\n'+fb)
        for a in arr:
            k=key.get(a.get('題'))
            if not k: print('多出題號',f,a.get('題')); continue
            a['id']=k['id']; a['type']=k['type']
            ans=str(a.get('答',''))
            if k['type']=='choice':
                a['對']= k['answer'] in ans or ans.strip()==k['answer']
            elif '不知道' in ans or not ans.strip(): a['對']=False
            else: a['對']=None; todo.append(dict(g=g,who=who,題=a['題'],id=k['id'],題目=k['question'],正解=k['answer'],說明=k['note'],玩家答=ans))
        out[f'{g}_{who}']=arr; print(g,who,len(arr),'缺',len(key)-len(arr))
json.dump(out,open(f'{S}/玩家答案_整理.json','w'),ensure_ascii=False)
json.dump(todo,open(f'{S}/待判.json','w'),ensure_ascii=False,indent=0); print('待判',len(todo))
