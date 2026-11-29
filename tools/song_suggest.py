"""找出歌曲的前奏、副歌、中間片段起點（建議值，給使用者在題庫編輯頁試聽確認）。

用法：python3 -I tools/song_suggest.py <音檔> [<音檔> …]
輸出每首一行 JSON：{"file", "duration", "intro", "chorus", "verse"}，秒數四捨五入到 0.5。

做法（只用 numpy 與 ffmpeg）：
- 前奏：音量第一次超過最大音量 12% 的時間點。
- 副歌：把歌曲切成 0.5 秒一格，算每格的音高分布（12 個半音）；找一段 10 秒、和歌曲中其他地方最常重複、
  而且夠大聲的片段（限定在歌曲 18%～80% 之間），再往前找同一段副歌第一次出現的位置。
- 中間片段：前奏之後、副歌之前，挑和副歌最不像的一段（通常是主歌）。
"""
import json
import subprocess
import sys

import numpy as np

SR = 11025
HOP = 0.5          # 每格秒數
WIN = 10.0         # 片段長度


def load(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 's16le', '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0


def features(x):
    n = int(SR * HOP)
    frames = len(x) // n
    x = x[:frames * n].reshape(frames, n)
    rms = np.sqrt((x ** 2).mean(axis=1))
    spec = np.abs(np.fft.rfft(x * np.hanning(n), axis=1))
    freqs = np.fft.rfftfreq(n, 1 / SR)
    ok = (freqs > 80) & (freqs < 4000)
    pc = (np.round(12 * np.log2(freqs[ok] / 440.0)) % 12).astype(int)
    chroma = np.zeros((frames, 12), dtype=np.float32)
    for k in range(12):
        chroma[:, k] = spec[:, ok][:, pc == k].sum(axis=1)
    chroma /= np.linalg.norm(chroma, axis=1, keepdims=True) + 1e-9
    return rms, chroma


def r05(t):
    return round(t * 2) / 2


def analyse(path):
    x = load(path)
    dur = len(x) / SR
    rms, chroma = features(x)
    n = len(rms)
    w = int(WIN / HOP)
    loud = rms / (rms.max() + 1e-9)
    # 前奏
    intro = int(np.argmax(loud > 0.12))
    # 每格和其他格的相似度（只看相隔 8 秒以上，避免和自己相鄰的部分比）
    sim = chroma @ chroma.T
    lagmask = np.abs(np.subtract.outer(np.arange(n), np.arange(n))) >= int(8 / HOP)
    rep = (np.where(lagmask, sim, 0) > 0.85).sum(axis=1).astype(np.float32)
    rep /= rep.max() + 1e-9
    score = 0.6 * rep + 0.4 * loud
    win_score = np.convolve(score, np.ones(w) / w, mode='valid')
    lo, hi = int(n * 0.18), min(int(n * 0.80), len(win_score) - 1)
    chorus = lo + int(np.argmax(win_score[lo:hi])) if hi > lo else intro
    # 同一段副歌通常會出現好幾次：改用第一次出現的位置（音高分布很像、音量也接近）
    if hi > lo:
        cv = chroma[chorus:chorus + w].mean(axis=0); cv /= np.linalg.norm(cv) + 1e-9
        cl = loud[chorus:chorus + w].mean()
        for i in range(lo, chorus):
            v = chroma[i:i + w].mean(axis=0); v /= np.linalg.norm(v) + 1e-9
            if float(v @ cv) > 0.97 and loud[i:i + w].mean() > 0.85 * cl:
                chorus = i
                break
    # 中間片段：前奏後 12 秒到副歌前，和副歌最不像且有聲音
    c_vec = chroma[chorus:chorus + w].mean(axis=0)
    a, b = intro + int(12 / HOP), chorus - w
    verse = None
    if b > a:
        cand = [(float(chroma[i:i + w].mean(axis=0) @ c_vec) - 0.5 * float(loud[i:i + w].mean()), i) for i in range(a, b)]
        verse = min(cand)[1]
    if verse is None:
        verse = min(n - w, chorus + w + int(20 / HOP))
    t = lambda i: r05(min(max(0.0, i * HOP), max(0.0, dur - WIN)))
    return {'file': path, 'duration': round(dur, 2), 'intro': t(intro), 'chorus': t(chorus), 'verse': t(verse)}


if __name__ == '__main__':
    for p in sys.argv[1:]:
        try:
            print(json.dumps(analyse(p), ensure_ascii=False), flush=True)
        except Exception as e:  # 單一檔案失敗不影響其他
            print(json.dumps({'file': p, 'error': str(e)}, ensure_ascii=False), flush=True)
