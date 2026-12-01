"""產生審查卡網頁：python3 -I tools/review_page.py <審查頁資料.json> <輸出.html>
資料格式見 docs/審查頁範本.html 與 inbox/產出/*/審查頁資料.json（batch、title、sub、items[]）。
輸出的 html 用 Artifact 工具發布到同一個網址（https://claude.ai/artifact/UYzhBacXGoZnjkeyHZYKvL），需要 db capability。"""
import json, sys

data = json.load(open(sys.argv[1], encoding='utf-8'))
tpl = open('docs/審查頁範本.html', encoding='utf-8').read()
html = tpl.replace('__DATA__', json.dumps(data, ensure_ascii=False).replace('<', '\\u003c'))
open(sys.argv[2], 'w', encoding='utf-8').write(html)
print(f"{data.get('title')}：{len(data.get('items', []))} 題 → {sys.argv[2]}")
