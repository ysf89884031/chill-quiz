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
import hashlib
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


def update_site(site):
    """有網路就下載最新版；失敗時保留舊版"""
    say('檢查網頁版本…')
    try:
        sw = fetch(SITE_URL + 'sw.js?t=%d' % time.time()).decode('utf-8')
    except Exception:
        if os.path.isfile(os.path.join(site, 'index.html')):
            say('目前沒有網路，使用上次下載的版本：' + read_version(site))
            return True
        say('✗ 第一次使用需要連上網路，才能下載網頁。請連網後重新執行。')
        return False
    ver = re.search(r"const VERSION = '([^']+)'", sw).group(1)
    if ver == read_version(site) and os.path.isfile(os.path.join(site, 'index.html')):
        say('已經是最新版本：' + ver)
        return True
    assets = [a for a in json.loads(re.search(r'const ASSETS = (\[.*?\]);', sw, re.S).group(1)) if a != './']
    say('下載新版本 %s（%d 個檔案）…' % (ver, len(assets)))
    tmp = site + '.new'
    shutil.rmtree(tmp, ignore_errors=True)
    try:
        for i, a in enumerate(assets, 1):
            p = os.path.join(tmp, *a.split('/'))
            os.makedirs(os.path.dirname(p), exist_ok=True)
            with open(p, 'wb') as f:
                f.write(fetch(SITE_URL + urllib.parse.quote(a)))
            if i % 10 == 0 or i == len(assets):
                say('  %d / %d' % (i, len(assets)))
        with open(os.path.join(tmp, 'sw.js'), 'w', encoding='utf-8') as f:
            f.write(sw)
    except Exception as e:
        shutil.rmtree(tmp, ignore_errors=True)
        say('下載中斷（%s），繼續使用舊版本。' % e)
        return os.path.isfile(os.path.join(site, 'index.html'))
    shutil.rmtree(site, ignore_errors=True)
    os.makedirs(os.path.dirname(site), exist_ok=True)
    os.replace(tmp, site)
    say('✓ 已更新到 ' + ver)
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


def main():
    site = None
    if '--site' in sys.argv:
        site = os.path.abspath(sys.argv[sys.argv.index('--site') + 1])
    elif find_repo_site() and '--online' not in sys.argv:
        site = find_repo_site()
        say('使用儲存庫裡的網頁：' + site)
    else:
        site = cache_dir()
        if not update_site(site):
            input('按 Enter 結束…')
            return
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
    say('==============================================')
    if '--no-browser' not in sys.argv:
        threading.Timer(0.8, lambda: webbrowser.open('http://localhost:%d/' % PORT['n'])).start()
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == '__main__':
    main()
