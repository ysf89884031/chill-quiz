# 使用方式：python 07_交付驗證.py 成品.zip 預期張數
# 需要 Pillow。只驗證技術規格（ZIP 完整、張數、檔名、1920×1080 JPEG、上緣是否疑似被切），不驗證人物像不像或選了哪個版本。
import sys, zipfile, io, re
from PIL import Image, ImageStat
zip_path, expected = sys.argv[1], int(sys.argv[2])
bad = []
with zipfile.ZipFile(zip_path) as z:
    assert z.testzip() is None, "ZIP 損毀"
    names = [n for n in z.namelist() if not n.endswith("/") and not n.split("/")[-1].startswith(".")]
    imgs = [n for n in names if n.lower().endswith((".jpg", ".jpeg"))]
    if len(imgs) != expected: bad.append(f"張數不符：{len(imgs)}／預期 {expected}")
    base = [n.split("/")[-1] for n in imgs]
    if len(base) != len(set(base)): bad.append("有重複檔名")
    for n in imgs:
        fn = n.split("/")[-1]
        if not re.match(r"^pic-\d{3}_.+\.jpe?g$", fn): bad.append(f"檔名格式不符（應為 題號_角色.jpg）：{fn}")
        with Image.open(io.BytesIO(z.read(n))) as im:
            im.load()
            if im.format != "JPEG": bad.append(f"不是 JPEG：{fn}")
            if im.size != (1920, 1080): bad.append(f"尺寸 {im.size[0]}×{im.size[1]}，應為 1920×1080：{fn}")
            # 上緣 2% 的變化量很大時，可能有東西貼到上緣（頭頂被切），提醒人工確認
            top = im.convert("L").crop((0, 0, im.size[0], max(1, im.size[1] // 50)))
            if ImageStat.Stat(top).stddev[0] > 55: print("⚠ 上緣變化很大，請目視確認頭頂沒被切：", fn)
        print("PASS" if not any(fn in b for b in bad) else "FAIL", fn)
if bad:
    print("\n".join("✗ " + b for b in bad)); sys.exit(1)
print("技術規格驗證通過")
