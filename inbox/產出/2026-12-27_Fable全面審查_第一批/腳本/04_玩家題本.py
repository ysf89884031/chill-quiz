# 產生模擬玩家題本：只含公布前畫面，不含答案。聲音題聽不到，另附「這題播的是什麼」讓玩家依角色估計認不認得（估計）。
import json,os,re,sys
from PIL import Image
D="/home/user/chill-quiz/inbox/產出/2026-12-27_Fable全面審查_第一批"
S="/tmp/claude-0/s/534220451700/scratchpad"
bank=json.load(open(D+'/資料/題組題目.json'))['rounds']
QI={q['id']:q for r in bank.values() for q in r['qs']}
def small(src,dst,w=896):
    im=Image.open(src); im=im.resize((w,int(im.height*w/im.width))) if im.width>w else im; im.save(dst,quality=72)
def txt(v): return (v.get('text','') or '') if isinstance(v,dict) else (v or '')
SEC={1:15,2:20,3:25}
for g,skip in (('g01',[]),('g03',[1])):
    d=json.load(open(f'{D}/資料/跑題組_{g}.json')); out=f'{S}/玩家包/{g}'; os.makedirs(out,exist_ok=True)
    o=[f"# 題本：題組「{d['題組名']}」\n","圖片都在這個資料夾，檔名寫在每題下面。每一題依序看圖（有好幾張時是主持人一步一步給的畫面，先看第 1 張再看下一張）。\n"]
    key=[]
    for extra,cap in (('投影_00_開始頁.jpg','投影：開始頁'),('投影_00_分組頁.jpg','投影：分組頁'),('組1_00_選組別.jpg','手機：選組別'),('組1_r01_q01_中.jpg','手機：選擇題作答中的樣子'),('組1_r02_q05_開放中.jpg','手機：搶答題的樣子')):
        p=f'{S}/shots/{g}/{extra}'
        if os.path.exists(p): small(p,f'{out}/開場_{extra}',600 if extra.startswith('組') else 896); o.append(f"- {cap}：開場_{extra}")
    for r in d['rounds']:
        ri=r['關序']
        if ri==0 and g!='g01': continue
        if ri in skip: o.append(f"\n## 第 {ri} 關（跟另一個題組同一關，這次跳過不用答）"); continue
        o.append(f"\n## {'示範關' if ri==0 else '第 %d 關'%ri}")
        tp=f'{S}/shots/{g}/投影_r{ri:02d}_關卡標題頁.jpg'
        if os.path.exists(tp): small(tp,f'{out}/R{ri:02d}_標題頁.jpg'); o.append(f"關卡標題頁（主持人會念）：R{ri:02d}_標題頁.jpg")
        for q in [x for x in d['題目'] if x['關序']==ri]:
            qi=q['題序']; b=QI[q['id']]; steps=[s for s in q['步驟'] if s['公布前']]
            if q['題型']=='choice': pick=[s for s in steps if s['說明']=='作答中'][:1]; how='選擇題：全部組一起在手機上選，作答時間 8 秒'
            elif q['素材種類']=='圖片':
                seen={}; 
                for s in steps:
                    m=re.search(r'第 (\d+) 個畫面',s['說明'])
                    if m and m.group(1) not in seen: seen[m.group(1)]=s
                pick=list(seen.values()); how='看圖搶答：畫面一出來就可以搶，主持人會一步一步讓圖更清楚；先搶到的組回答，答錯換別組（太早亂搶答錯會扣 1 分）'
            elif q['素材種類'] in('聲音','影片'):
                pick=[s for s in steps if '開放搶答' in s['說明'] or '開始倒數' in s['說明']][-1:]; how='聽歌／看影片搶答：先搶到的組回答，答錯換別組'
            else: pick=steps[:1]; how=f"文字搶答：主持人念完題目按倒數 3、2、1 後才能搶，搶到後 {SEC.get(q['難度'],15)} 秒內回答，答錯換別組"
            names=[]
            for j,s in enumerate(pick,1):
                n=f'R{ri:02d}_Q{qi:02d}_{j}.jpg'; small(f"{S}/shots/{g}/{s['截圖']}",f'{out}/{n}'); names.append(n)
            o.append(f"\n### R{ri:02d}-Q{qi:02d}\n- 作答方式：{how}\n- 畫面：{'、'.join(names)}")
            if q['素材種類'] in('聲音','影片'):
                qq=b['question']; dur=(qq.get('end',0)-qq.get('start',0)) if isinstance(qq,dict) else 0
                o.append(f"- 【你聽不到聲音，所以告訴你現場會播什麼】{b.get('note','')}｜答案資料：{txt(b['answer'])}｜播放約 {dur:.0f} 秒｜這題問的是：{txt(qq)}（{q['玩法']}）。請依你的角色誠實估計：現場聽到這一段，你認不認得、答不答得出來。")
            key.append(dict(g=g,r=ri,q=qi,id=q['id'],type=q['題型'],play=q['玩法'],media=q['素材種類'],level=q['難度'],answer=txt(b['answer']),wrong=[txt(w) for w in b.get('wrong',[])],note=b.get('note',''),question=txt(b['question'])))
    open(f'{out}/題本.md','w').write('\n'.join(o)); json.dump(key,open(f'{D}/資料/玩家試玩_答案對照_{g}.json','w'),ensure_ascii=False,indent=1)
    print(g,len(key),len(os.listdir(out)))
