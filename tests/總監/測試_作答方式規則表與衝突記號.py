"""作答方式規則表（tools/作答方式規則.json，老大 2026-12-29：規則做成一張表、檢查程式照表讀）與
合併沒清掉的記號檢查（2026-12-29 早上 js/app.js 留下 <<<<<<< 記號，中二命題員提、老大卡片同意）。
做法：規則表、紀錄檔、掃描位置都暫時指到暫存資料夾，不動真題庫、真規則表與真紀錄檔。
用法：python3 -I tests/總監/測試_作答方式規則表與衝突記號.py"""
import importlib.util, json, os, tempfile
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
os.chdir(ROOT)
spec = importlib.util.spec_from_file_location('build', 'tools/build.py')
B = importlib.util.module_from_spec(spec); spec.loader.exec_module(B)
tmp = tempfile.mkdtemp()
real = {p: open(p, encoding='utf-8').read() for p in ('tools/作答方式規則.json', 'tools/作答方式提醒紀錄.json') if os.path.isfile(p)}
Q = {'t1': {'type': 'truefalse'}, 'c1': {'type': 'choice'}, 'o1': {'type': 'open'}, 'r1': {'type': 'order'}}
n = [0]
def table(d):
    n[0] += 1
    B.ANSWER_RULES = os.path.join(tmp, f'規則{n[0]}.json')
    B.ANSWER_MIX_LOG = os.path.join(tmp, f'紀錄{n[0]}.json')
    with open(B.ANSWER_RULES, 'w', encoding='utf-8') as f:
        f.write(d if isinstance(d, str) else json.dumps(d, ensure_ascii=False))
def run(rounds, groups=None):
    B.warnings.clear(); B.errors.clear()
    B.check_answer_mix({'rounds': rounds, 'groups': groups or [{'key': 'g01', 'rounds': [r['key'] for r in rounds]}]}, Q)
    return [w for w in B.warnings if '缺' in w], list(B.errors)
cases = []
# 1. 真規則表格式正確
B.errors.clear(); cases.append(('真規則表讀得到、格式正確', B.load_answer_rules() is not None and not B.errors))
# 2. 表上新增一列（日文流行只要選擇、問答），不改程式就生效
base = json.load(open('tools/作答方式規則.json', encoding='utf-8'))
d = json.loads(json.dumps(base)); d['規則'].insert(0, {'名稱': '日文歌曲關卡要有選擇、問答', '主題': ['日文流行'], '要有': ['選擇', '問答']})
table(d)
w, e = run([{'key': 'J', 'music': True, 'topic': '日文流行', 'ids': ['c1', 'o1']}])
cases.append(('表上加日文流行一列 → 只有選擇、問答也不提醒', w == [] and e == []))
w, e = run([{'key': 'J2', 'music': True, 'topic': '日文流行', 'ids': ['c1']}])
cases.append(('日文流行缺問答 → 提醒，用表上的名稱', len(w) == 1 and '日文歌曲關卡要有選擇、問答' in w[0] and '排順序' not in w[0]))
# 3. 由上往下第一列符合的優先（外語主題排在系列／音樂條件前面）
w, e = run([{'key': 'W', 'series': True, 'topic': '西洋流行', 'ids': ['c1']}])
cases.append(('系列關卡但主題是西洋流行 → 照第一列只要選擇', w == []))
# 4. 不檢查的題組從表上讀
d = json.loads(json.dumps(base)); d['不檢查的題組'] = ['g09']
table(d)
w, e = run([{'key': 'P', 'ids': ['c1']}], groups=[{'key': 'g09', 'rounds': ['P']}])
cases.append(('表上改成 g09 不檢查 → g09 的關卡不提醒', w == []))
w, e = run([{'key': 'P2', 'ids': ['c1']}], groups=[{'key': 'g04', 'rounds': ['P2']}])
cases.append(('g04 不在表上 → 照常提醒', len(w) == 1))
# 5. 規則表寫錯要擋下
bads = [
    ('不是 JSON', '{壞掉'),
    ('「要有」寫了不存在的作答方式', dict(base, 規則=[{'名稱': 'x', '要有': ['連連看']}])),
    ('「條件」寫了不存在的條件', dict(base, 規則=[{'名稱': 'x', '條件': ['動漫'], '要有': ['選擇']}, {'名稱': 'y', '要有': ['選擇']}])),
    ('最後一列不是預設列', dict(base, 規則=[{'名稱': 'x', '主題': ['A'], '要有': ['選擇']}])),
    ('列沒有名稱', dict(base, 規則=[{'要有': ['選擇']}])),
    ('規則是空的', dict(base, 規則=[])),
    ('最外層不是物件', '[]'),
    ('欄位名稱打錯（主题）', dict(base, 規則=[{'名稱': 'x', '主体': ['A'], '要有': ['選擇']}, {'名稱': 'y', '要有': ['選擇']}])),
    ('中間多一列預設列', dict(base, 規則=[{'名稱': 'x', '要有': ['選擇']}, {'名稱': 'y', '要有': ['是非']}])),
]
for name, dd in bads:
    table(dd)
    w, e = run([{'key': 'K', 'ids': ['c1']}])
    cases.append((f'規則表{name} → 擋下（記錯誤、不提醒作答方式）', len(e) >= 1 and all(B.ANSWER_RULES in x for x in e) and w == []))
B.ANSWER_RULES = os.path.join(tmp, '沒有這個檔.json'); w, e = run([{'key': 'K', 'ids': ['c1']}])
cases.append(('規則表不見了 → 擋下', len(e) == 1))
# 6. 合併沒清掉的記號
scan = os.path.join(tmp, '掃描'); os.makedirs(os.path.join(scan, 'js')); os.makedirs(os.path.join(scan, 'assets')); os.makedirs(os.path.join(scan, '.git'))
def put(p, t):
    with open(os.path.join(scan, p), 'w', encoding='utf-8') as f: f.write(t)
B.CONFLICT_SCAN_ROOT = scan
put('js/ok.js', 'a\n=======\nb\n')   # 只有 ======= 不算（Markdown 標題底線也會用）
put('assets/x.json', '<<<<<<< Updated upstream\n'); put('.git/y.md', '>>>>>>> z\n'); put('js/bin.png', '<<<<<<< a\n')
B.errors.clear(); B.check_conflict_markers()
cases.append(('沒有記號（只有 =======，素材、.git、圖片檔不掃）→ 不擋', B.errors == []))
put('js/app.js', 'x\n<<<<<<< Updated upstream\ny\n=======\nz\n>>>>>>> Stashed changes\n')
B.errors.clear(); B.check_conflict_markers()
cases.append(('js 有 <<<<<<< 和 >>>>>>> → 擋下一筆，寫出檔名與行號 2、6', len(B.errors) == 1 and 'js/app.js' in B.errors[0].replace(os.sep, '/') and '第 2、6 行' in B.errors[0]))
put('js/app.js', 'ok\n'); put('說明.md', '前文 <<<<<<< 不在行首\n>>>>>>> 在行首\n')
B.errors.clear(); B.check_conflict_markers()
cases.append(('Markdown 行首有 >>>>>>> → 擋下；不在行首的不算', len(B.errors) == 1 and '第 2 行' in B.errors[0]))
# 「關卡」欄與單一題材例外（老大 2026-12-31 卡片「主題關可以例外（建議）」）
table(base)
w, e = run([{'key': 'safety1', 'topic': '生活安全', 'ids': ['c1']}, {'key': 'logo1', 'topic': '品牌', 'ids': ['o1']}])
cases.append(('真規則表：safety1 全選擇、logo1 全問答 → 不提醒', w == [] and e == []))
w, e = run([{'key': 'safety9', 'topic': '生活安全', 'ids': ['c1']}])
cases.append(('同主題但不是列出的關卡 → 照預設列提醒', len(w) == 1))
w, e = run([{'key': 'know1', 'topic': '知識', 'ids': ['c1', 'o1']}])
cases.append(('一般知識關照舊提醒缺是非、排順序', len(w) == 1 and '是非' in w[0] and '排順序' in w[0]))
d = json.loads(json.dumps(base)); d['規則'].insert(0, {'名稱': '空的要有但沒寫關卡', '主題': ['X'], '要有': []})
table(d); B.errors.clear()
cases.append(('「要有」空著但沒寫「關卡」 → 規則表格式錯', B.load_answer_rules() is None and any('要有' in x for x in B.errors)))
table(base)
w, e = run([{'key': 'safety1', 'topic': '生活安全', 'ids': ['c1', 'r1']}])
cases.append(('例外關混進排順序 → 提醒「只能一種作答方式」', len([x for x in B.warnings if '只能一種作答方式' in x]) == 1))
w, e = run([{'key': 'newyear1', 'ids': ['c1', 'o1'], 'override': {'o1': {'type': 'choice'}}}])
cases.append(('例外關的問答題在關卡裡改成選擇 → 不提醒（和種類檢查一樣看關卡裡改過的）', not any('只能一種' in x for x in B.warnings)))
B.ANSWER_MIX_LOG = os.path.join(tmp, '紀錄_例外.json'); json.dump({}, open(B.ANSWER_MIX_LOG, 'w'))
d = json.loads(json.dumps(base)); d['規則'][0]['主題'] = ['生活安全']
table(d); B.errors.clear()
cases.append(('例外列同時寫「關卡」和「主題」 → 規則表格式錯', B.load_answer_rules() is None and any('只能寫「關卡」' in x for x in B.errors)))
d = json.loads(json.dumps(base)); d['規則'].append({'名稱': '預設列寫了關卡', '關卡': ['a'], '要有': ['選擇']})
table(d); B.errors.clear()
cases.append(('最後一列寫了「關卡」 → 規則表格式錯', B.load_answer_rules() is None))
d = json.loads(json.dumps(base)); d['規則'][0]['關卡'] = 'logo1'
table(d); B.errors.clear()
cases.append(('「關卡」不是清單 → 規則表格式錯', B.load_answer_rules() is None))
after = {p: open(p, encoding='utf-8').read() for p in real}
cases.append(('真規則表與真紀錄檔沒被動到', after == real))
bad = 0
for name, ok in cases:
    bad += not ok
    print('通過' if ok else '失敗', name)
print(f'共 {len(cases)} 項，失敗 {bad} 項')
raise SystemExit(1 if bad else 0)
