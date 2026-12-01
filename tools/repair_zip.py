"""打包給強迫修圖狂的 ZIP（手機分享用）。
用法：python3 -I tools/repair_zip.py <輸出.zip> <清單.md> <參考圖檔...>
會自動放進：docs/修圖狂套件/ 的指示、進度模板、交付驗證程式，以及 inbox/待修復/看圖說故事/風格範本/。
"""
import sys, os, zipfile, glob
out, lst, refs = sys.argv[1], sys.argv[2], sys.argv[3:]
root = os.path.splitext(os.path.basename(out))[0]
kit = 'docs/修圖狂套件'
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
    for f in sorted(os.listdir(kit)):
        z.write(os.path.join(kit, f), f'{root}/{f}')
    z.write(lst, f'{root}/00_清單.md')
    for f in sorted(glob.glob('inbox/待修復/看圖說故事/風格範本/*.jpg')):
        z.write(f, f'{root}/風格範本/{os.path.basename(f)}')
    same = os.path.join(os.path.dirname(lst), '同作品範本')
    for f in sorted(glob.glob(os.path.join(same, '*.jpg'))):
        z.write(f, f'{root}/同作品範本/{os.path.basename(f)}')
    for f in refs:
        z.write(f, f'{root}/參考圖/{os.path.basename(f)}')
print(out, len(refs), '張參考圖')
