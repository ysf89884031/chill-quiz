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


def say(msg):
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
        say('✓ 已套用新版本：' + read_version(site))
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
    return ver, sw, assets


def fetch_assets(dest, ver, sw, assets, quiet):
    tmp = dest + '.part'
    shutil.rmtree(tmp, ignore_errors=True)
    try:
        for i, a in enumerate(assets, 1):
            p = os.path.join(tmp, *a.split('/'))
            os.makedirs(os.path.dirname(p), exist_ok=True)
            with open(p, 'wb') as f:
                f.write(fetch(SOURCE['url'] + urllib.parse.quote(a), timeout=60))
            if not quiet and (i % 10 == 0 or i == len(assets)):
                say('  %d / %d' % (i, len(assets)))
        with open(os.path.join(tmp, 'sw.js'), 'w', encoding='utf-8') as f:
            f.write(sw)
    except Exception as e:
        shutil.rmtree(tmp, ignore_errors=True)
        return str(e)
    shutil.rmtree(dest, ignore_errors=True)
    os.replace(tmp, dest)
    return ''


def first_download(site):
    """第一次使用：電腦裡還沒有網頁，要先下載才能開始"""
    say('第一次使用，下載網頁中…')
    info = check_remote()
    if not info:
        say('✗ 第一次使用需要連上網路，才能下載網頁。請連網後重新執行。')
        return False
    ver, sw, assets = info
    say('下載版本 %s（%d 個檔案）…' % (ver, len(assets)))
    err = fetch_assets(site, ver, sw, assets, quiet=False)
    if err:
        say('✗ 下載中斷（%s），請確認網路後重新執行。' % err)
        return False
    say('✓ 下載完成')
    return True


def background_update(site):
    """背景檢查更新：不影響現在的使用，下載好的新版本下次啟動才套用"""
    info = check_remote()
    if not info:
        say('（背景更新）目前連不到網路，這次使用電腦裡的版本。')
        return
    ver, sw, assets = info
    if ver == read_version(site):
        say('（背景更新）已經是最新版本。')
        return
    nxt = site + '.next'
    if os.path.isfile(os.path.join(nxt, '.complete')) and read_version(nxt) == ver:
        say('（背景更新）新版本 %s 已經下載好，下次啟動時套用。' % ver)
        return
    say('（背景更新）發現新版本 %s，背景下載中，不影響現在的使用…' % ver)
    err = fetch_assets(nxt, ver, sw, assets, quiet=True)
    if err:
        shutil.rmtree(nxt, ignore_errors=True)
        say('（背景更新）下載中斷，下次有網路時會再試一次。')
        return
    open(os.path.join(nxt, '.complete'), 'w').close()
    say('（背景更新）✓ 新版本 %s 已下載完成，下次啟動連線程式時套用。' % ver)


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

    def do_GET(self):
        url = urllib.parse.urlparse(self.path)
        q = urllib.parse.parse_qs(url.query)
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
    site = None
    if '--site' in sys.argv:
        site = os.path.abspath(sys.argv[sys.argv.index('--site') + 1])
    elif find_repo_site() and '--online' not in sys.argv:
        site = find_repo_site()
        say('使用儲存庫裡的網頁：' + site)
    else:
        if '--source' in sys.argv:                    # 測試用：改從其他網址下載
            SOURCE['url'] = sys.argv[sys.argv.index('--source') + 1]
        site = cache_dir()
        apply_pending(site)
        if not has_site(site):
            if not first_download(site):
                input('按 Enter 結束…')
                return
        else:
            say('使用電腦裡的版本：' + read_version(site))
            threading.Thread(target=background_update, args=(site,), daemon=True).start()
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
    say(' 題目評價紀錄：' + feedback_path())
    say('==============================================')
    if '--no-browser' not in sys.argv:
        threading.Timer(0.8, lambda: webbrowser.open('http://localhost:%d/' % PORT['n'])).start()
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == '__main__':
    main()
