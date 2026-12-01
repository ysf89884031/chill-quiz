# 使用方式：python 07_交付驗證.py 成品.zip 預期圖片數量
# 需要 Pillow；僅驗證技術規格，不驗證人物或版本選擇。
import sys, zipfile, io
from PIL import Image
with zipfile.ZipFile(sys.argv[1]) as z:
    assert z.testzip() is None, "ZIP 損毀"
    names=[n for n in z.namelist() if not n.endswith("/")]
    assert len(names)==int(sys.argv[2]), "檔案數量不符"
    assert len(names)==len(set(names)), "重複檔名"
    for n in names:
        assert n.lower().endswith((".jpg", ".jpeg")), n
        with Image.open(io.BytesIO(z.read(n))) as im:
            assert im.format=="JPEG" and im.size==(1920,1080), n
            im.load()
        print("PASS", n)
print("技術規格驗證通過")
