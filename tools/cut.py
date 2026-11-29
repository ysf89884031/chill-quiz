"""剪出聲音／影片片段，讓題目只預載需要的部分。

用法：python3 -I tools/cut.py <原始檔> <開始秒數> <結束秒數> <輸出檔>
- 前後各多留 1 秒，題目裡的 start／end 會印在最後一行（JSON），直接填進題庫。
- 聲音輸出 MP3（160 kbps）；影片輸出 MP4（H.264，最寬 1920px）。
"""
import json
import os
import subprocess
import sys

PAD = 1.0


def main():
    if len(sys.argv) != 5:
        print(__doc__)
        sys.exit(1)
    src, start, end, out = sys.argv[1], float(sys.argv[2]), float(sys.argv[3]), sys.argv[4]
    if end <= start:
        sys.exit('結束秒數要大於開始秒數')
    a = max(0.0, start - PAD)
    b = end + PAD
    os.makedirs(os.path.dirname(out) or '.', exist_ok=True)
    video = os.path.splitext(out)[1].lower() == '.mp4'
    cmd = ['ffmpeg', '-v', 'error', '-y', '-ss', f'{a:.3f}', '-i', src, '-t', f'{b - a:.3f}']
    if video:
        cmd += ['-vf', "scale='min(1920,iw)':-2", '-c:v', 'libx264', '-preset', 'medium', '-crf', '23',
                '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart']
    else:
        cmd += ['-vn', '-c:a', 'libmp3lame', '-b:a', '160k']
    subprocess.run(cmd + [out], check=True)
    s = round(start - a, 2)
    print(json.dumps({'start': s, 'end': round(s + end - start, 2)}))


if __name__ == '__main__':
    main()
