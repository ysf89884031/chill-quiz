#!/usr/bin/env python3
"""CHILL 益智問答：手機主持人連線程式

在投影用的電腦上執行。它會：
1. 有網路時，從 GitHub Pages 下載最新版網頁到這台電腦（沒網路就用上次下載的版本）
2. 在這台電腦開一個小型網站，並自動用瀏覽器打開投影畫面
3. 轉傳投影畫面與手機之間的訊息，讓手機成為主持人畫面

手機要連到同一個 Wi-Fi（或這台電腦開的熱點），掃描投影畫面上的 QR code 即可。
只使用 Python 標準函式庫。
"""
import base64
import csv
import hashlib
import io
import json
import os
import random
import re
import shutil
import socket
import struct
import sys
import threading
import time
import urllib.parse
import urllib.request
import webbrowser
from concurrent.futures import ThreadPoolExecutor, as_completed
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

SITE_URL = 'https://ysf89884031.github.io/chill-quiz/'
SOURCE = {'url': SITE_URL}
GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11'
KEY = '%04d' % random.randint(0, 9999)
VERSION = {'site': '?'}
PORT = {'n': 8800}

if os.name == 'nt':
    os.system('chcp 65001 >nul')
try:
    sys.stdout.reconfigure(encoding='utf-8')
except Exception:
    pass


# 下載進度用「同一行一直更新」（\r）；輸出不是黑色視窗（例如存成檔案）時改成一行一行印
INLINE = {'on': False}
PRINT_LOCK = threading.Lock()


def _tty():
    try:
        return sys.stdout.isatty()
    except Exception:
        return False


def say(msg):
    with PRINT_LOCK:
        if INLINE['on']:
            sys.stdout.write('\n')
            INLINE['on'] = False
        print(msg, flush=True)


def say_progress(msg):
    """下載進度：黑色視窗裡在同一行更新，其他情況一行一行印"""
    with PRINT_LOCK:
        if _tty():
            sys.stdout.write('\r' + msg + ' ' * 8)
            sys.stdout.flush()
            INLINE['on'] = True
        else:
            print(msg, flush=True)


# ------------------------------------------------------------------ 網頁檔案
def here():
    return os.path.dirname(os.path.abspath(sys.executable if getattr(sys, 'frozen', False) else __file__))


def find_repo_site():
    """從儲存庫執行時，直接使用儲存庫裡的網頁（方便測試）"""
    d = os.path.dirname(here())
    return d if os.path.isfile(os.path.join(d, 'index.html')) and os.path.isfile(os.path.join(d, 'sw.js')) else None


def cache_dir():
    return os.path.join(os.path.expanduser('~'), 'CHILL-quiz', 'site')


def fetch(url, timeout=20):
    req = urllib.request.Request(url, headers={'User-Agent': 'CHILL-quiz-server', 'Cache-Control': 'no-cache'})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


def friendly_version(ver, built=''):
    """'2026.12.03-115299' + '2026-12-03 23:51' → '12/03 23:51'；沒有建置時間 → '12/03 版（115299）'
    （js/core.js 的 Q.friendlyVersion 寫法相同，兩邊要同步）"""
    b = re.match(r'\d{4}-(\d\d)-(\d\d)[ T](\d\d:\d\d)', built or '')
    if b:
        return '%s/%s %s' % b.groups()
    m = re.match(r'(\d{4})[.-](\d\d)[.-](\d\d)(?:-(\w+))?', ver or '')
    if m:
        return '%s/%s 版%s' % (m.group(2), m.group(3), '（%s）' % m.group(4) if m.group(4) else '')
    return ver or '?'


def parse_built(text):
    m = re.search(r'"built":\s*"([^"]+)"', text or '')
    return m.group(1) if m else ''


def read_built(site):
    try:
        return parse_built(open(os.path.join(site, 'js', 'version.js'), encoding='utf-8').read())
    except OSError:
        return ''


def site_label(site):
    return friendly_version(read_version(site), read_built(site))


def read_version(site):
    try:
        m = re.search(r"const VERSION = '([^']+)'", open(os.path.join(site, 'sw.js'), encoding='utf-8').read())
        return m.group(1) if m else '?'
    except OSError:
        return '?'


def has_site(d):
    return os.path.isfile(os.path.join(d, 'index.html'))


def apply_pending(site):
    """上次在背景下載好的新版本，在這次啟動時套用"""
    nxt = site + '.next'
    if os.path.isfile(os.path.join(nxt, '.complete')):
        old = site + '.old'
        shutil.rmtree(old, ignore_errors=True)
        if os.path.isdir(site):
            os.replace(site, old)
        os.replace(nxt, site)
        os.remove(os.path.join(site, '.complete'))
        shutil.rmtree(old, ignore_errors=True)
        say('✓ 已換上新版本 ' + site_label(site))
    else:
        shutil.rmtree(nxt, ignore_errors=True)


def check_remote():
    """讀取網站最新版的版本號與檔案清單；連不到網路時回傳 None"""
    try:
        sw = fetch(SOURCE['url'] + 'sw.js?t=%d' % time.time()).decode('utf-8')
        ver = re.search(r"const VERSION = '([^']+)'", sw).group(1)
        assets = [a for a in json.loads(re.search(r'const ASSETS = (\[.*?\]);', sw, re.S).group(1)) if a != './']
    except Exception:
        return None
    try:                                              # 建置時間（只用來顯示「12/03 23:51」這種好讀的版本）
        REMOTE['built'] = parse_built(fetch(SOURCE['url'] + 'js/version.js?t=%d' % time.time(), timeout=10).decode('utf-8'))
    except Exception:
        REMOTE['built'] = ''
    return ver, sw, assets


# ---- 只下載有變的檔案 ----
# GitHub Pages 的 ETag 是「這次發布的時間＋檔案大小」，每次發布全部檔案都會變，不能拿來判斷內容有沒有改。
# 改用 GitHub 儲存庫的檔案清單（git/trees API，一次取得所有檔案的 git 內容雜湊），
# 和電腦裡現有網頁的檔案算出來的雜湊比對：一樣就直接從電腦裡複製，不一樣才下載。
# 安全檢查：清單裡 sw.js 的雜湊必須和剛下載的 sw.js 完全相同（代表清單和網站是同一版）；
# 不同（剛推送、網站還在發布）或查不到清單（沒網路、被限制次數、測試用 --source）時，就全部重新下載（原本的做法）。
DL_WORKERS = 6


def git_blob_sha(data):
    return hashlib.sha1(b'blob %d\0' % len(data) + data).hexdigest()


def repo_tree_url():
    m = re.match(r'https://([^./]+)\.github\.io/([^/]+)/?$', SOURCE['url'])
    return 'https://api.github.com/repos/%s/%s/git/trees/main?recursive=1' % m.groups() if m else None


def remote_hashes(sw):
    """回傳 {檔案路徑: git 雜湊}；清單和網站不是同一版或查不到時回傳 None"""
    url = repo_tree_url()
    if not url:
        return None
    try:
        req = urllib.request.Request(url, headers={'User-Agent': 'CHILL-quiz-server', 'Accept': 'application/vnd.github+json'})
        with urllib.request.urlopen(req, timeout=20) as r:
            tree = json.loads(r.read().decode('utf-8'))
        hashes = {t['path']: t['sha'] for t in tree.get('tree', []) if t.get('type') == 'blob'}
    except Exception:
        return None
    if tree.get('truncated') or hashes.get('sw.js') != git_blob_sha(sw.encode('utf-8')):
        return None
    return hashes


def reusable(site, assets, hashes):
    """電腦裡現有網頁中，內容和新版本完全相同的檔案"""
    same = set()
    if not hashes or not site or not os.path.isdir(site):
        return same
    for a in assets:
        p = os.path.join(site, *a.split('/'))
        if a in hashes and os.path.isfile(p):
            try:
                with open(p, 'rb') as f:
                    if git_blob_sha(f.read()) == hashes[a]:
                        same.add(a)
            except OSError:
                pass
    return same


# ---- 更新狀態（給投影畫面標題頁、選擇題組頁與手機 ⚙ 設定選單顯示，GET /api/update）----
# state：idle 還沒開始｜checking 檢查中｜downloading 下載中（done／total）｜ready 新版本已下載好（下次啟動套用）
#        uptodate 已是最新｜offline 連不到網路｜error 下載中斷｜off 不使用下載（從儲存庫或 --site 執行）
UPDATE = {'state': 'idle', 'version': '', 'done': 0, 'total': 0, 'copied': 0}
UPDATE_LOCK = threading.Lock()
REMOTE = {'built': ''}


def set_update(**kw):
    with UPDATE_LOCK:
        UPDATE.update(kw)


def update_info():
    with UPDATE_LOCK:
        return dict(UPDATE, current=VERSION['site'], built=REMOTE['built'])


def fetch_assets(dest, ver, sw, assets, label, base=None):
    """下載到 dest.part，全部成功才換成 dest（中途失敗就整個丟掉，不會留下半套網頁）。
    base：電腦裡現有的網頁，內容沒變的檔案直接從這裡複製。同時下載 DL_WORKERS 個檔案。
    label：黑色視窗進度的開頭文字，例如「⬇ 新版本下載中」。"""
    tmp = dest + '.part'
    shutil.rmtree(tmp, ignore_errors=True)
    same = reusable(base, assets, remote_hashes(sw)) if base else set()
    todo = [a for a in assets if a not in same]
    set_update(state='downloading', version=ver, done=0, total=len(todo), copied=len(same))
    target = lambda a: os.path.join(tmp, *a.split('/'))
    count = {'n': 0, 'shown': -1, 't': 0.0}
    lock = threading.Lock()
    kept = '（沿用 %d 個）' % len(same) if same else ''

    def progress(n, force=False):
        """大約每 10 個檔案或每 2 秒更新一次黑色視窗裡的進度"""
        now = time.time()
        if force or n - count['shown'] >= 10 or (n != count['shown'] and now - count['t'] >= 2):
            count['shown'], count['t'] = n, now
            say_progress('%s %d／%d%s' % (label, n, len(todo), kept))

    def one(a):
        data = fetch(SOURCE['url'] + urllib.parse.quote(a), timeout=60)
        p = target(a)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, 'wb') as f:
            f.write(data)
        with lock:
            count['n'] += 1
            n = count['n']
            set_update(done=n)
            progress(n, n == len(todo))

    progress(0, True)
    try:
        for a in same:
            p = target(a)
            os.makedirs(os.path.dirname(p), exist_ok=True)
            shutil.copyfile(os.path.join(base, *a.split('/')), p)
        with ThreadPoolExecutor(max_workers=DL_WORKERS) as pool:
            futs = [pool.submit(one, a) for a in todo]
            for fu in as_completed(futs):
                err = fu.exception()
                if err:
                    for f2 in futs:
                        f2.cancel()
                    raise err
        with open(os.path.join(tmp, 'sw.js'), 'w', encoding='utf-8', newline='') as f:
            f.write(sw)
    except Exception as e:
        shutil.rmtree(tmp, ignore_errors=True)
        return str(e) or e.__class__.__name__
    shutil.rmtree(dest, ignore_errors=True)
    os.replace(tmp, dest)
    return ''


def status_block(*lines):
    """黑色視窗裡框起來的版本狀態"""
    say('----------------------------------------------')
    for x in lines:
        say(' ' + x)
    say('----------------------------------------------')


def first_download(site):
    """第一次使用：電腦裡還沒有網頁，要先下載才能開始"""
    say('第一次使用，下載網頁中…')
    info = check_remote()
    if not info:
        say('✗ 第一次使用需要連上網路，才能下載網頁。請連網後重新執行。')
        return False
    ver, sw, assets = info
    say('下載版本 %s（%d 個檔案，同時下載 %d 個）…' % (friendly_version(ver, REMOTE['built']), len(assets), DL_WORKERS))
    t0 = time.time()
    err = fetch_assets(site, ver, sw, assets, '⬇ 網頁下載中')
    if err:
        say('✗ 下載中斷（%s），請確認網路後重新執行。' % err)
        return False
    say('✓ 下載完成（%d 秒）' % round(time.time() - t0))
    set_update(state='uptodate', version=ver)
    status_block('目前版本 %s　✓ 已是最新版本' % site_label(site))
    return True


def background_update(site):
    """背景檢查更新：不影響現在的使用，下載好的新版本下次啟動才套用"""
    set_update(state='checking')
    cur = site_label(site)
    info = check_remote()
    if not info:
        set_update(state='offline')
        status_block('目前版本 %s，連不到網路，無法確認是否最新' % cur, '（這次使用電腦裡的版本，可以正常使用）')
        return
    ver, sw, assets = info
    new = friendly_version(ver, REMOTE['built'])
    if ver == read_version(site):
        set_update(state='uptodate', version=ver)
        status_block('目前版本 %s　✓ 已是最新版本' % cur)
        return
    nxt = site + '.next'
    if os.path.isfile(os.path.join(nxt, '.complete')) and read_version(nxt) == ver:
        set_update(state='ready', version=ver)
        status_block('目前版本 %s，網站上有新版本 %s' % (cur, new), '✓ 新版本已經下載好，關掉這個視窗再重開就會換上')
        return
    status_block('目前版本 %s，網站上有新版本 %s，背景下載中' % (cur, new), '（不影響現在的使用，可以照常開始活動）')
    t0 = time.time()
    err = fetch_assets(nxt, ver, sw, assets, '⬇ 新版本下載中', base=site)
    if err:
        shutil.rmtree(nxt, ignore_errors=True)
        set_update(state='error')
        say('✗ 新版本下載中斷（%s），這次繼續使用目前版本 %s；下次有網路時會再試一次。' % (err, cur))
        return
    open(os.path.join(nxt, '.complete'), 'w').close()
    set_update(state='ready', version=ver)
    with UPDATE_LOCK:
        got, kept = UPDATE['total'], UPDATE['copied']
    say('✓ 新版本 %s 已下載完成（下載 %d 個、沿用 %d 個，%d 秒），關掉這個視窗再重開就會換上' % (new, got, kept, round(time.time() - t0)))


# ------------------------------------------------------------------ 題目評價紀錄
FEEDBACK_LOCK = threading.Lock()
FEEDBACK_HEAD = ['時間', '題號', '題目', '題組', '主題', '星數', '備註']


def feedback_path():
    return os.path.join(os.path.expanduser('~'), 'CHILL-quiz', '回饋紀錄.csv')


def save_feedback(rec):
    """投影畫面送來的一筆評價，附加寫進 ~/CHILL-quiz/回饋紀錄.csv（UTF-8 with BOM，Excel 可直接開）。
    同一題改評就多寫一行，備註欄標「改評」（以最後一行為準）。"""
    try:
        stars = int(rec.get('stars'))
    except (TypeError, ValueError):
        return False
    if not 1 <= stars <= 5:
        return False
    cell = lambda k, n=200: str(rec.get(k) or '').replace('\r', ' ').replace('\n', ' ')[:n]
    row = [cell('time', 30), cell('id', 60), cell('q', 60), cell('set', 60), cell('theme', 60), stars, '改評' if rec.get('edit') else '']
    p = feedback_path()
    with FEEDBACK_LOCK:
        os.makedirs(os.path.dirname(p), exist_ok=True)
        new = not os.path.isfile(p) or os.path.getsize(p) == 0
        buf = io.StringIO()
        w = csv.writer(buf, lineterminator='\r\n')
        if new:
            w.writerow(FEEDBACK_HEAD)
        w.writerow(row)
        with open(p, 'a', encoding='utf-8-sig' if new else 'utf-8', newline='') as f:
            f.write(buf.getvalue())
    return True


# ------------------------------------------------------------------ 團存檔
# 投影畫面的團存檔（js/saves.js）同時寫一份在電腦上：~/CHILL-quiz/團存檔.json。開頁時以這個檔案為準和瀏覽器裡的合併
# （換連接埠時瀏覽器的儲存是分開的，檔案是共同的那一份）。合併規則在網頁端，這裡只負責安全地讀寫。
SAVES_LOCK = threading.Lock()
SAVES_MAX = 5 * 1024 * 1024


def saves_path():
    return os.path.join(os.path.expanduser('~'), 'CHILL-quiz', '團存檔.json')


def load_saves():
    """回傳檔案內容；還沒有檔案＝None。檔案壞掉：改名留底後當作沒有（不直接蓋掉）"""
    p = saves_path()
    with SAVES_LOCK:
        try:
            with open(p, encoding='utf-8-sig') as f:
                data = json.load(f)
            if not isinstance(data, dict) or not isinstance(data.get('saves'), list):
                raise ValueError('不是團存檔')
            return data
        except FileNotFoundError:
            return None
        except ValueError as e:
            bad = p[:-5] + '.壞掉-%s.json' % time.strftime('%Y%m%d-%H%M%S')
            os.replace(p, bad)
            say('（團存檔）讀不懂原本的檔案（%s），已改名保留：%s' % (e, bad))
            return None


def save_saves(data):
    """先寫暫存檔再換上（寫到一半斷電不會壞掉），換上前把前一版留成 團存檔.bak.json"""
    if not isinstance(data, dict) or not isinstance(data.get('saves'), list):
        return False
    p = saves_path()
    with SAVES_LOCK:
        os.makedirs(os.path.dirname(p), exist_ok=True)
        tmp = p + '.tmp'
        with open(tmp, 'w', encoding='utf-8') as f:
            json.dump(data, f, ensure_ascii=False, indent=1)
        if os.path.isfile(p):
            shutil.copyfile(p, p[:-5] + '.bak.json')
        os.replace(tmp, p)
    return True


# ------------------------------------------------------------------ 網路位址
def lan_ips():
    ips = []
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(('10.255.255.255', 1))
        ips.append(s.getsockname()[0])
        s.close()
    except OSError:
        pass
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            ips.append(info[4][0])
    except OSError:
        pass
    priv = lambda ip: ip.startswith(('192.168.', '10.')) or re.match(r'172\.(1[6-9]|2\d|3[01])\.', ip)
    out = []
    for ip in ips:
        if priv(ip) and ip not in out:
            out.append(ip)
    out.sort(key=lambda ip: (ip == '192.168.137.1', ip))   # Windows 熱點放最後當備用
    if '--ip' in sys.argv:                                     # 手動指定網路位址
        out.insert(0, sys.argv[sys.argv.index('--ip') + 1])
    return out


# ------------------------------------------------------------------ WebSocket 轉傳
class Client:
    def __init__(self, sock, local, role):
        self.sock, self.local, self.role, self.lock = sock, local, role, threading.Lock()


clients = set()
clients_lock = threading.Lock()


def ws_send(c, text):
    data = text.encode('utf-8')
    n = len(data)
    head = b'\x81' + (bytes([n]) if n < 126 else b'\x7e' + struct.pack('!H', n) if n < 65536 else b'\x7f' + struct.pack('!Q', n))
    with c.lock:
        c.sock.sendall(head + data)


def broadcast(text, sender=None):
    with clients_lock:
        targets = [c for c in clients if c is not sender]
    if '"from":"main"' in text:   # 投影畫面給主持人手機的完整狀態很大，各組手機（role=team）用不到（它們只看 from:"buzz" 的小訊息）
        targets = [c for c in targets if c.role != 'team']
    for c in targets:
        try:
            ws_send(c, text)
        except OSError:
            pass


def peers_message():
    with clients_lock:
        phones = sum(1 for c in clients if c.role == 'presenter')
    return json.dumps({'from': 'server', 'type': 'peers', 'phones': phones})


def recv_exact(sock, n):
    buf = b''
    while len(buf) < n:
        part = sock.recv(n - len(buf))
        if not part:
            raise ConnectionError
        buf += part
    return buf


def ws_loop(handler, local, role):
    sock = handler.connection
    c = Client(sock, local, role)
    with clients_lock:
        clients.add(c)
    broadcast(peers_message())
    try:
        frag = b''
        while True:
            b1, b2 = recv_exact(sock, 2)
            op, masked, n = b1 & 0x0F, b2 & 0x80, b2 & 0x7F
            if n == 126:
                n = struct.unpack('!H', recv_exact(sock, 2))[0]
            elif n == 127:
                n = struct.unpack('!Q', recv_exact(sock, 8))[0]
            mask = recv_exact(sock, 4) if masked else b'\0\0\0\0'
            data = bytes(x ^ mask[i % 4] for i, x in enumerate(recv_exact(sock, n)))
            if op == 8:
                break
            if op == 9:
                with c.lock:
                    sock.sendall(b'\x8a' + bytes([len(data)]) + data)
                continue
            if op in (0, 1):
                frag += data
                if b1 & 0x80:
                    broadcast(frag.decode('utf-8', 'replace'), sender=c)
                    frag = b''
    except (ConnectionError, OSError, ValueError):
        pass
    finally:
        with clients_lock:
            clients.discard(c)
        broadcast(peers_message())


class Handler(SimpleHTTPRequestHandler):
    extensions_map = dict(SimpleHTTPRequestHandler.extensions_map, **{
        '.js': 'text/javascript', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2',
        '.webm': 'video/webm', '.mp4': 'video/mp4', '.mp3': 'audio/mpeg', '.svg': 'image/svg+xml', '.json': 'application/json'})

    def log_message(self, *a):
        pass

    def is_local(self):
        return self.client_address[0] in ('127.0.0.1', '::1')

    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()

    def send_json(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode('utf-8')
        self.send_response(code)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        url = urllib.parse.urlparse(self.path)
        q = urllib.parse.parse_qs(url.query)
        if url.path == '/api/saves':
            if not self.is_local():   # 團存檔只給這台電腦的投影畫面
                self.send_error(404)
                return
            try:
                self.send_json(200, {'ok': True, 'data': load_saves(), 'path': saves_path()})
            except OSError as e:
                say('（團存檔）讀取失敗：%s' % e)
                self.send_json(500, {'ok': False})
            return
        if url.path == '/api/info':
            ips = lan_ips()
            info = {'ok': True, 'port': PORT['n'], 'ips': ips, 'version': VERSION['site'], 'local': self.is_local()}
            if self.is_local():
                info['key'] = KEY
                info['phone'] = ['http://%s:%d/presenter.html?k=%s' % (ip, PORT['n'], KEY) for ip in ips]
            body = json.dumps(info, ensure_ascii=False).encode('utf-8')
            self.send_response(200)
            self.send_header('Content-Type', 'application/json; charset=utf-8')
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        if url.path == '/api/update':
            body = json.dumps(update_info(), ensure_ascii=False).encode('utf-8')
            self.send_response(200)
            self.send_header('Content-Type', 'application/json; charset=utf-8')
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        if url.path == '/ws':
            if not self.is_local() and q.get('k', [''])[0] != KEY:
                self.send_error(403, 'wrong key')
                return
            k = self.headers.get('Sec-WebSocket-Key')
            if not k or 'websocket' not in self.headers.get('Upgrade', '').lower():
                self.send_error(400)
                return
            acc = base64.b64encode(hashlib.sha1((k + GUID).encode()).digest()).decode()
            self.send_response_only(101)
            self.send_header('Upgrade', 'websocket')
            self.send_header('Connection', 'Upgrade')
            self.send_header('Sec-WebSocket-Accept', acc)
            super(SimpleHTTPRequestHandler, self).end_headers()
            self.close_connection = True
            ws_loop(self, self.is_local(), q.get('role', ['main'])[0])
            return
        super().do_GET()

    def do_POST(self):
        url = urllib.parse.urlparse(self.path)
        if url.path == '/api/saves' and self.is_local():
            # 只收 application/json（別的網站的網頁不能不經詢問就送這種請求）
            if not (self.headers.get('Content-Type') or '').startswith('application/json'):
                self.send_error(415)
                return
            try:
                n = int(self.headers.get('Content-Length') or 0)
                ok = 0 < n <= SAVES_MAX and save_saves(json.loads(self.rfile.read(n).decode('utf-8')))
            except (ValueError, OSError) as e:
                say('（團存檔）寫入失敗：%s' % e)
                ok = False
            self.send_json(200 if ok else 400, {'ok': bool(ok)})
            return
        if url.path != '/api/feedback' or not self.is_local():   # 只收這台電腦的投影畫面送來的評價
            self.send_error(404)
            return
        try:
            n = int(self.headers.get('Content-Length') or 0)
            rec = json.loads(self.rfile.read(min(n, 20000)).decode('utf-8')) if n else {}
            ok = isinstance(rec, dict) and save_feedback(rec)
        except (ValueError, OSError) as e:
            say('（回饋紀錄）寫入失敗：%s' % e)
            ok = False
        body = json.dumps({'ok': bool(ok)}).encode('utf-8')
        self.send_response(200 if ok else 400)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)


def main():
    site = bg = None
    set_update(state='off')
    if '--site' in sys.argv:
        site = os.path.abspath(sys.argv[sys.argv.index('--site') + 1])
    elif find_repo_site() and '--online' not in sys.argv:
        site = find_repo_site()
        say('使用儲存庫裡的網頁：' + site)
    else:
        if '--source' in sys.argv:                    # 測試用：改從其他網址下載
            SOURCE['url'] = sys.argv[sys.argv.index('--source') + 1]
        site = cache_dir()
        set_update(state='idle')
        apply_pending(site)
        if not has_site(site):
            if not first_download(site):
                input('按 Enter 結束…')
                return
        else:
            bg = threading.Thread(target=background_update, args=(site,), daemon=True)
    VERSION['site'] = read_version(site)
    httpd = None
    for port in range(8800, 8811):
        try:
            httpd = ThreadingHTTPServer(('0.0.0.0', port), lambda *a, **kw: Handler(*a, directory=site, **kw))
            PORT['n'] = port
            break
        except OSError:
            continue
    if not httpd:
        say('✗ 找不到可以使用的連接埠（8800～8810 都被占用）。')
        input('按 Enter 結束…')
        return
    httpd.daemon_threads = True
    ips = lan_ips()
    say('')
    say('==============================================')
    say(' CHILL 益智問答　手機主持人連線程式')
    say('==============================================')
    say(' 目前版本：%s%s' % (site_label(site), '（檢查有沒有新版本中…）' if bg else '（不檢查更新）' if UPDATE['state'] == 'off' else '　✓ 已是最新版本'))
    say(' 投影畫面：http://localhost:%d/' % PORT['n'])
    say(' 連線密碼：%s' % KEY)
    if ips:
        for ip in ips:
            say(' 手機網址：http://%s:%d/presenter.html?k=%s' % (ip, PORT['n'], KEY))
    else:
        say(' 找不到區域網路：請先連上 Wi-Fi，或開啟這台電腦的行動熱點。')
    say('')
    say(' 手機連到同一個 Wi-Fi，掃描投影畫面上的 QR code 即可。')
    say(' 活動結束前請不要關閉這個視窗。')
    say(' 團存檔：' + saves_path())
    say(' 題目評價紀錄：' + feedback_path())
    say('==============================================')
    if bg:
        bg.start()
    if '--no-browser' not in sys.argv:
        threading.Timer(0.8, lambda: webbrowser.open('http://localhost:%d/' % PORT['n'])).start()
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == '__main__':
    main()
