# 讀 5 個題組的跑題組結果，輸出 ../資料/跑題組彙總.md 與 ../資料/跑題組_問題清單.json。用法：python3 -I 03_彙總.py
import json, os, re, collections
HERE = os.path.dirname(os.path.abspath(__file__)); DATA = os.path.join(HERE, '..', '資料')
out = ['# 5 個舊題組完整跑一輪：每關彙總（2026-12-27 全面審查第一批）', '',
       '> 投影頁 1920×1080＋主持人手機頁 390×844＋各組手機頁 390×844，透過連線程式真的互傳；主持人全部用主持人手機頁的按鈕操作。',
       '> 「機器操作」＝測試程式照正常流程按的時間（實測），沒有念題、討論、歡呼；5 個題組同時跑，電腦很忙，時間比單獨跑慢約三成。',
       '> 「主持人按幾下」含每題的「下一題」與關卡標題頁、結算頁的按鍵（實測）。看圖題為了把起點、拉遠、原圖三個畫面都截到，測試固定讓會的組等到原圖才搶，所以多按了「步驟鍵」；括號內是扣掉步驟鍵後的數字。',
       '> 各組答對率是測試設定的（4 組：85%、60%、40%、12%；6 組：85%、72%、60%、45%、30%、12%）。', '']
issues = collections.defaultdict(list)
typeStat = collections.defaultdict(lambda: [0, 0, 0, 0.0, 0])   # 題數、按鍵、步驟鍵、秒、判斷
allq = 0
def kind(q):
    t = '選擇題' if q['題型'] in ('choice', 'truefalse') else '問答題'
    p = q.get('玩法') or ''
    if t == '選擇題': return '選擇題' + ('（追分關）' if q.get('追分題') else '') + ('・有圖' if q['素材種類'] == '圖片' else '')
    if p == '歌詞填空': return '歌詞填空（倒數搶答）'
    if q['素材種類'] == '聲音': return '聽歌／聽音（開放搶答）'
    if q['素材種類'] == '影片': return '影片（開放搶答）'
    if q['素材種類'] == '圖片': return '看圖（開放搶答）'
    return '文字問答（倒數搶答）'
for g in ['g01', 'g02', 'g03', 'g04', 'g05']:
    f = os.path.join(DATA, '跑題組_%s.json' % g)
    if not os.path.exists(f): out += ['## %s：沒有結果檔' % g, '']; continue
    d = json.load(open(f, encoding='utf-8'))
    names = d['組名']
    rounds = [r for r in d['rounds']]
    tot_press = sum(r['主持人總按鍵數'] for r in rounds if r['關序'] > 0)
    tot_step = sum(r['步驟按鍵數'] for r in rounds if r['關序'] > 0)
    tot_min = sum(r['機器秒'] for r in rounds if r['關序'] > 0) / 60
    fin = d.get('最終排名')
    out += ['## %s %s（%d 組手機）' % (g, d['題組名'], d['組數']), '',
            '- 有沒有走到最終排名：%s；整輪（含開場、示範關）機器操作 %s 分；10 關合計 %.1f 分、主持人手機共按 %d 下（扣掉步驟鍵 %d 下）——都是實測。' % ('有' if fin else '沒有（%s）' % (d.get('中斷') or '還在跑')[:120], d.get('總機器分鐘', '?'), tot_min, tot_press, tot_press - tot_step),
            '- 組名：%s' % '、'.join(names), '',
            '| 關 | 關卡 | 題數 | 各題型題數 | 機器操作 | 主持人按幾下 | 平均每題 | 主持人判斷次數 | 本關後各組分數 |', '|---|---|---|---|---|---|---|---|---|']
    for r in rounds:
        kinds = collections.Counter(kind(q) for q in d['題目'] if q['關序'] == r['關序'] and q['關卡'] == r['關卡'])
        out.append('| %s | %s | %d | %s | %.1f 分 | %d（%d） | %.1f（%.1f） | %d | %s |' % ('示範' if r['關序'] == 0 else r['關序'], r['關卡名'] + ('｜追分' if any(q.get('追分題') for q in d['題目'] if q['關序'] == r['關序'] and q['關卡'] == r['關卡']) else ''), r['題數'], '、'.join('%s %d' % kv for kv in kinds.items()), r['機器秒'] / 60, r['主持人總按鍵數'], r['主持人總按鍵數'] - r['步驟按鍵數'], r['平均每題按鍵'], (r['主持人總按鍵數'] - r['步驟按鍵數']) / max(1, r['題數']), r['判斷次數'], '、'.join(map(str, r['本關後分數'] or []))))
    out.append('')
    if fin:
        out += ['最終排名（實測）：' + '、'.join('%s %s' % (x['組'], x['分數']) for x in fin['排名']), '', '最終排名畫面文字（最後一步，投影）：' + fin['畫面步驟'][-1]['投影文字'], '', '最終排名畫面文字（主持人手機）：' + fin['畫面步驟'][-1]['主持人文字'], '']
    c = d.get('追分')
    if c:
        out += ['追分關（第 %s 關 %s）：開場分數 %s。' % (c.get('關序'), c.get('關卡'), '、'.join(map(str, c.get('開場分數', []))))]
        if c.get('我算') and c.get('結算投影文字'):
            my = c['我算']
            out += ['- 我手算：目標 %s 分，上場 %s，旁觀 %s；網站：目標 %s 分，上場 %s → %s。' % (my['目標'], '、'.join(names[i] for i in my['上場']), '、'.join(names[i] for i in my['旁觀']), c['網站'].get('目標'), '、'.join(names[i] for i in c['網站'].get('上場', [])), '一致' if c.get('公布一致') else '不一致'),
                    '- 每題約加幾分（手算）：' + '；'.join('%s 開場 %s 分、全對 +%s、每題約 %s 分' % (names[x['組'] - 1], x['開場'], x['全對加'], x['每題約']) for x in c.get('每題約加幾分', [])),
                    '- 結算：我記的答對題數 %s → 我算加分 %s；網站答對題數 %s、公式 %s；確認後實際加分 %s → %s。' % (c.get('我記答對題數'), c.get('我算加分'), c['網站'].get('答對題數'), c['網站'].get('公式算'), c.get('實際加分'), '一致' if c.get('結算一致') else '不一致'),
                    '- 公布畫面文字（投影）：' + (c.get('公布後投影文字') or '')[:400], '- 結算畫面文字（投影）：' + (c.get('結算投影文字') or '')[:400], '']
        else:
            out += ['- ' + (c.get('說明') or '沒有跑到結算') + '；我手算：' + json.dumps(c.get('我算'), ensure_ascii=False), '']
    # 問題
    for q in d['題目']:
        tagq = '%s 第 %s 關第 %d 題 %s' % (g, '示範' if q['關序'] == 0 else q['關序'], q['題序'], q['id'])
        k = kind(q); allq += 1
        st = typeStat[k]; st[0] += 1; st[1] += q['按鍵數']; st[2] += len([p for p in q['按鍵'] if p['類別'] == '步驟']); st[3] += q['機器秒']; st[4] += q['判斷次數']
        if not q.get('分數一致'):
            late = [a for a in q['作答'] if a.get('備註') == '改選']
            issues['分數不一致'].append({'題': tagq, '實際': q['實際變化'], '我算': q['我算變化'], '原因': '有組在全部選完後才改選，網站已提早公布、沒收到改選（手機上亮的是新選項）' if late and q['題型'] == 'choice' else '待確認', '作答': [(a['組'], a['動作'], a.get('備註', '')) for a in q['作答']]})
        if q.get('追分題') and q.get('追分一致') is False: issues['追分記錄不一致'].append({'題': tagq, **q.get('追分記錄', {})})
        if q.get('卡住'): issues['卡住'].append({'題': tagq, **q['卡住']})
        if q.get('異常'): issues['異常'].append({'題': tagq, '事': q['異常']})
        if q.get('下一題按不動'): issues['下一題按不動'].append({'題': tagq, '畫面': q['下一題按不動']})
        if q.get('沒人搶'): issues['沒人搶時手機沒有公布鈕'].append({'題': tagq, **q['沒人搶']})
        if q.get('手機沒收到點擊'): issues['手機選項與安排不同'].append({'題': tagq, '事': q['手機沒收到點擊']})
        if q.get('主持人頁沒跟上'): issues['主持人頁沒跟上'].append({'題': tagq, '位置': q['主持人頁沒跟上']})
        if q.get('公布後素材自己停') is False: issues['公布後素材 40 秒內沒停'].append({'題': tagq})
        if q['錯誤']: issues['console 錯誤或讀取失敗'].append({'題': tagq, '錯誤': q['錯誤'][:4]})
        choice = q['題型'] in ('choice', 'truefalse')
        for s in q['步驟']:
            if not s.get('公布前'): continue
            c2 = s['檢查']
            for a in c2.get('答案', []):
                hit = a['選項外看得見'] if choice else a['看得見']
                if hit: issues['公布前投影看得見答案' + ('（答案很短，待人工看圖）' if a['短'] else '')].append({'題': tagq, '答案': a['答案'], '步驟': s['說明'], '截圖': s['截圖']})
                if a['屬性裡有']: issues['答案在 DOM 屬性裡（看不見）'].append({'題': tagq, '答案': a['答案'], '步驟': s['說明']})
                if a['DOM看不見處有'] and not hit: issues['_答案在 DOM 但看不見（統計）'].append({'題': tagq, '原因': a.get('看不見的原因', '')})
            if choice and c2.get('選項類別') and any(re.search(r'right|correct|answer', x) for x in c2['選項類別']): issues['公布前選項有正解記號'].append({'題': tagq, '類別': c2['選項類別'], '步驟': s['說明']})
            if s.get('組手機看得見答案'): issues['公布前組手機看得見答案'].append({'題': tagq, '誰': s['組手機看得見答案'], '步驟': s['說明']})
            for x in c2.get('被切', []): issues['文字被切'].append({'題': tagq, '步驟': s['說明'], **x})
            for x in c2.get('超出畫面', []): issues['超出畫面'].append({'題': tagq, '步驟': s['說明'], **x})
            for x in c2.get('小於24', []): issues['_小於24'].append({'題': tagq, **x})
            m = s.get('素材') or {}
            if m.get('圖片失敗'): issues['圖片載入失敗'].append({'題': tagq, '圖': m['圖片失敗'], '步驟': s['說明']})
        post = q.get('公布後') or {}
        c3 = post.get('檢查') or {}
        for x in c3.get('被切', []): issues['文字被切'].append({'題': tagq, '步驟': '公布後', **x})
        for x in c3.get('超出畫面', []): issues['超出畫面'].append({'題': tagq, '步驟': '公布後', **x})
        for x in c3.get('小於24', []): issues['_小於24'].append({'題': tagq, **x})
        m = post.get('素材') or {}
        if m.get('圖片失敗'): issues['圖片載入失敗'].append({'題': tagq, '圖': m['圖片失敗'], '步驟': '公布後'})
        meds = [x for x in m.get('媒體', []) if not x['循環']]
        if q['素材種類'] in ('聲音', '影片') or q.get('玩法') == '歌詞填空':
            if not meds: issues['聲音影片題沒有偵測到播放'].append({'題': tagq, '素材檔': q.get('素材檔')})
            for x in meds:
                ev = [e[0] for e in x['事件']]
                if x['錯誤碼'] or 'error' in ev: issues['聲音影片錯誤'].append({'題': tagq, **{k2: x[k2] for k2 in ('種類', '錯誤碼', '事件', '長度')}})
                elif 'playing' not in ev and x['實際播放秒'] < 0.3: issues['聲音影片沒有前進'].append({'題': tagq, '種類': x['種類'], '事件': ev, '位置': x['位置'], 'readyState': x['readyState']})
    for r in rounds:
        for key in ('片頭版面', '結算版面'):
            c4 = r.get(key) or {}
            for x in c4.get('被切', []): issues['文字被切'].append({'題': '%s 第 %s 關 %s' % (g, r['關序'], key[:2]), **x})
            for x in c4.get('超出畫面', []): issues['超出畫面'].append({'題': '%s 第 %s 關 %s' % (g, r['關序'], key[:2]), **x})
            for x in c4.get('小於24', []): issues['_小於24'].append({'題': '%s 第 %s 關 %s' % (g, r['關序'], key[:2]), **x})
    for e in d.get('錯誤', []): issues['console 錯誤或讀取失敗'].append({'題': g + ' 過場', '錯誤': [e]})
    for e in d.get('卡住', []):
        if '畫面' in e: issues['卡住'].append({'題': g, **e})
    if d.get('中斷'): issues['腳本中斷'].append({'題組': g, '訊息': d['中斷'][:300]})
out += ['## 各種題目主持人平均按幾下（5 個題組合計，實測）', '', '| 題目種類 | 題數 | 平均每題按幾下（含下一題） | 扣掉測試多按的步驟鍵 | 平均判斷次數 | 平均機器秒 |', '|---|---|---|---|---|---|']
for k, v in sorted(typeStat.items(), key=lambda kv: -kv[1][1] / max(1, kv[1][0])):
    out.append('| %s | %d | %.2f | %.2f | %.2f | %.1f |' % (k, v[0], v[1] / v[0], (v[1] - v[2]) / v[0], v[4] / v[0], v[3] / v[0]))
out += ['', '## 自動檢查抓到的項目數（明細在 跑題組_問題清單.json）', '']
small = collections.Counter(); smallEx = {}
for x in issues.pop('_小於24', []):
    key = (re.sub(r'div#stage[^ ]* > ', 'div#stage > ', x['選擇器']), x['字級']); small[key] += 1; smallEx.setdefault(key, x['例'])
hid = collections.Counter(x['原因'] for x in issues.pop('_答案在 DOM 但看不見（統計）', []))
for k, v in sorted(issues.items()): out.append('- %s：%d 筆' % (k, len(v)))
out += ['- 答案在 DOM 裡但畫面上看不見（正常做法，僅統計）：' + '、'.join('%s %d 次' % kv for kv in hid.most_common()), '', '## 投影頁字級小於 24px 的可見文字（出現次數＝幾個畫面量到）', '', '| 選擇器 | 字級 | 例 | 次數 |', '|---|---|---|---|']
for (s, fs), n in small.most_common(40): out.append('| `%s` | %s | %s | %d |' % (s, fs, smallEx[(s, fs)].replace('|', '｜'), n))
open(os.path.join(DATA, '跑題組彙總.md'), 'w', encoding='utf-8').write('\n'.join(out) + '\n')
json.dump(issues, open(os.path.join(DATA, '跑題組_問題清單.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('題數', allq); [print(k, len(v)) for k, v in sorted(issues.items())]
