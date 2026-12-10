"""搶答原型：一台「卡住的連線」（連著但不讀資料，像手機鎖屏、離開 Wi-Fi 但 TCP 沒斷）會不會拖慢其他連線的廣播。
先啟動連線程式（另開一個，不要用正在量測的）：python3 -I server/chill_server.py --no-browser --ip 127.0.0.2
執行：python3 -I tests/舞台師/搶答卡住連線測試.py [連接埠=8800]
只用標準函式庫；不寫任何檔案，結果印在畫面上。"""
import base64, json, os, socket, struct, sys, threading, time

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8800


def handshake(sock):
    key = base64.b64encode(os.urandom(16)).decode()
    sock.sendall(('GET /ws?role=probe HTTP/1.1\r\nHost: 127.0.0.1\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: %s\r\nSec-WebSocket-Version: 13\r\n\r\n' % key).encode())
    buf = b''
    while b'\r\n\r\n' not in buf:
        buf += sock.recv(4096)
    assert b' 101 ' in buf.split(b'\r\n')[0]
    return buf.split(b'\r\n\r\n', 1)[1]


def frame(text):
    d = text.encode()
    n = len(d)
    mask = os.urandom(4)
    head = b'\x81' + (bytes([0x80 | n]) if n < 126 else b'\xfe' + struct.pack('!H', n) if n < 65536 else b'\xff' + struct.pack('!Q', n))
    return head + mask + bytes(b ^ mask[i % 4] for i, b in enumerate(d))


class Client:
    def __init__(self, read=True, rcvbuf=None):
        self.sock = socket.socket()
        if rcvbuf:
            self.sock.setsockopt(socket.SOL_SOCKET, socket.SO_RCVBUF, rcvbuf)
        self.sock.connect(('127.0.0.1', PORT))
        self.rest = handshake(self.sock)
        self.got = {}
        self.bytes = 0
        if read:
            threading.Thread(target=self.loop, daemon=True).start()

    def loop(self):
        buf = self.rest
        try:
            while True:
                while len(buf) >= 2:
                    n = buf[1] & 0x7F
                    h = 2
                    if n == 126:
                        if len(buf) < 4: break
                        n = struct.unpack('!H', buf[2:4])[0]; h = 4
                    elif n == 127:
                        if len(buf) < 10: break
                        n = struct.unpack('!Q', buf[2:10])[0]; h = 10
                    if len(buf) < h + n: break
                    body = buf[h:h + n]; buf = buf[h + n:]
                    try:
                        m = json.loads(body.decode())
                        if m.get('probe'): self.got[m['probe']] = time.perf_counter()
                    except ValueError:
                        pass
                d = self.sock.recv(65536)
                if not d: return
                buf += d
        except OSError:
            return

    def send(self, obj):
        self.sock.sendall(frame(json.dumps(obj)))


def probe(sender, receivers, tag, wait=1.5):
    t = time.perf_counter()
    sender.send({'app': 'buzz', 'probe': tag})
    end = t + wait
    out = []
    for r in receivers:
        while tag not in r.got and time.perf_counter() < end:
            time.sleep(0.001)
        out.append(round((r.got[tag] - t) * 1000, 1) if tag in r.got else None)
    return out


stuck = Client(read=False, rcvbuf=1024)         # 卡住的：不讀資料，接收緩衝縮到最小
normals = [Client() for _ in range(6)]           # 一般連線
flooder = Client()
time.sleep(0.5)
print('正常時（毫秒）：', probe(normals[0], normals[1:], 'p0'))
pad = 'x' * 900
sent = 0
state = 'ok'
t0 = time.perf_counter()
stall_at = None
while sent < 40000:
    try:
        flooder.sock.settimeout(1.0)
        flooder.send({'app': 'buzz', 'from': 'team', 'type': 'ping', 'pad': pad})
    except (socket.timeout, OSError):
        stall_at = sent; break
    sent += 1
    if sent % 200 == 0:
        lat = probe(normals[0], normals[1:], 'p%d' % sent, wait=0.5)
        if any(x is None or x > 300 for x in lat):
            stall_at = sent; break
print('灌入約 %d 則（每則約 0.95 KB，約 %.1f MB）後，其他連線開始收不到或明顯變慢（花 %.1f 秒）' % (sent, sent * 0.95 / 1024, time.perf_counter() - t0) if stall_at is not None else '灌到 %d 則（%.1f MB）都沒有卡住' % (sent, sent * 0.95 / 1024))
time.sleep(0.5)
lat = probe(normals[0], normals[1:], 'after', wait=3)
print('卡住之後，一般連線互傳的收到時間（毫秒，None＝3 秒內沒收到）：', lat)
stuck.sock.close()                               # 模擬手機斷開：伺服器 sendall 會出錯，應該恢復
time.sleep(1.0)
print('關掉卡住的連線後（毫秒）：', probe(normals[0], normals[1:], 'recover', wait=3))
