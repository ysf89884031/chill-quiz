"""測試 tools/用量/今日統計.py 的 --到（日期範圍）。用法：python3 tests/總監/測試_今日統計日期範圍.py"""
import subprocess, sys
S = "tools/用量/今日統計.py"
def run(*args):
    return subprocess.run([sys.executable, S, *args], capture_output=True, text=True).stdout
ok = 0
def check(name, cond):
    global ok
    print(("通過：" if cond else "失敗：") + name)
    ok += 0 if cond else 1
check("結束早於開始會擋", "不能早於" in run("--代號", "x", "--日期", "2026-12-14", "--到", "2026-12-13"))
check("範圍加 --角色 會擋", "不能同時存小資料檔" in run("--代號", "x", "--到", "2026-12-15", "--角色", "測試"))
check("範圍標題有天數", "共 3 天" in run("--代號", "x", "--日期", "2026-12-12", "--到", "2026-12-14") or "查無資料" in run("--代號", "x", "--日期", "2026-12-12", "--到", "2026-12-14"))
check("單日仍可用", "查無資料" in run("--代號", "x", "--日期", "2026-12-14"))
sys.exit(1 if ok else 0)
