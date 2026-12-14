# -*- coding: utf-8 -*-
"""今日統計：下班或退休時執行一次，從 Claude Code 的對話紀錄檔挑出今天的 token 與工具次數。

用法：
    python tools/用量/今日統計.py --代號 <本對話代號>
    python tools/用量/今日統計.py --代號 <本對話代號> --日期 2026-12-08

輸出：可以直接貼進工作日誌 4-0、4-2、4-3 的表格（來源都標「實測」）。
加上 --角色 時，另外存一份只有數字的小資料檔 docs/日誌/<日期>/<角色><版本>.json，給月統計用。
    python tools/用量/今日統計.py --代號 <代號> --角色 浮誇舞台師 --版本 V02 --重做 1
    白天退休時再加 --退休
- 只讀本機的紀錄檔（~/.claude/projects/），不連網；除了上面的小資料檔，不改任何檔案。
- 紀錄檔格式是 Claude Code 內部使用的，讀不到的欄位一律寫「查無資料」，不推測。
- 只用 Python 內建功能。
"""
import argparse
import json
import sys
from collections import Counter
from datetime import date, timedelta
from pathlib import Path

from 用量共用 import TOKEN欄位, 單次長度, 讀紀錄, 找紀錄檔, 本地日期

# ── 白話動作名稱對照表（各專案可自行增減）──────────────────────────
# 報告一律用白話動作名稱，不寫系統工具名稱。

# 系統工具 → 白話動作
工具分類 = {
    "Read": "讀檔案",
    "Edit": "修改檔案", "Write": "修改檔案", "MultiEdit": "修改檔案", "NotebookEdit": "修改檔案",
    "Grep": "搜尋檔案", "Glob": "搜尋檔案",
    "AskUserQuestion": "問老大（選項卡片）",
    "SendMessage": "傳訊息給其他角色",
    "SendUserMessage": "傳訊息給老大",
    "SendUserFile": "傳檔案給老大",
    "Agent": "呼叫幫手", "Task": "呼叫幫手",
    "WebSearch": "上網搜尋", "WebFetch": "讀網頁",
    "TaskCreate": "更新待辦", "TaskUpdate": "更新待辦",
    "ReadNotifications": "讀通知",
}

# 執行指令（Bash）依內容歸類：一行指令做好幾件事時，每件事都算一次。
# 格式：(指令裡出現的關鍵字, 白話動作)；同一個動作只算一次。
指令關鍵字 = [
    ("git push", "推送"),
    ("git status", "確認推送結果"),
    ("git log", "確認推送結果"),
    ("git commit", "存檔（提交）"),
    ("git pull", "拉取最新版本"),
    ("git stash", "暫存修改"),
    ("git merge", "合併版本"),
    ("build", "跑檢查程式"),
    ("ffmpeg", "剪輯影音"),
    ("ffprobe", "檢查影音檔"),
    ("playwright", "截圖"),
    ("screenshot", "截圖"),
    ("curl", "下載"),
    ("wget", "下載"),
    ("pip install", "安裝套件"),
    ("npm install", "安裝套件"),
    ("http.server", "開本機網站"),
    ("今日統計", "統計用量"),
    # CHILL 專案自己的程式
    ("cut.py", "剪輯影音"),
    ("song_add.py", "素材入庫"),
    ("入庫檢查", "素材入庫檢查"),
    ("make_rounds", "排題組"),
    ("make_free_rounds", "排題組"),
    ("review_page", "組審查卡"),
    ("tests/", "實測"),
]
其他指令 = "執行其他指令"

# 不算「老大傳來的訊息」的開頭（其他角色傳來的訊息、總監的指令、系統提醒）
非老大開頭 = ("【來自：", "【上工】", "【下班】", "【門檻提醒】", "<")
# ─────────────────────────────────────────────────────────────


def 指令動作(command):
    """回傳這行指令做了哪些動作（每件事都算）。"""
    cmd = str(command or "")
    動作 = []
    for 關鍵字, 名稱 in 指令關鍵字:
        if 關鍵字 in cmd and 名稱 not in 動作:
            動作.append(名稱)
    return 動作 or [其他指令]


def 是老大訊息(row):
    """判斷一筆紀錄是不是老大親自傳來的文字訊息。"""
    if row.get("type") != "user" or row.get("isMeta"):
        return False
    content = (row.get("message") or {}).get("content")
    if isinstance(content, str):
        文字 = content
    elif isinstance(content, list):
        if any(isinstance(b, dict) and b.get("type") == "tool_result" for b in content):
            return False  # 工具回傳的結果，例如老大回答選項卡片
        文字 = "".join(b.get("text", "") for b in content if isinstance(b, dict) and b.get("type") == "text")
    else:
        return False
    文字 = 文字.strip()
    return bool(文字) and not 文字.startswith(非老大開頭)


def 讀檔(path, 日期):
    """回傳 (用量合計, 動作次數, 長度清單, 壓縮次數, 工具使用總次數, 老大訊息數)。同一則回覆可能分成多行，用量以回覆編號去重。"""
    用量 = Counter()
    工具 = Counter()
    總次數 = 0
    老大訊息 = 0
    長度 = []
    壓縮 = 0
    已算 = set()
    已算工具 = set()
    for row in 讀紀錄(path):
        if 本地日期(row.get("timestamp", "")) != 日期:
            continue
        if row.get("type") == "system" and row.get("subtype") == "compact_boundary":
            壓縮 += 1
        if 是老大訊息(row):
            老大訊息 += 1
        msg = row.get("message") or {}
        if row.get("type") != "assistant" or not isinstance(msg, dict):
            continue
        usage = msg.get("usage")
        key = (msg.get("id"), row.get("requestId"))
        if isinstance(usage, dict) and key not in 已算:
            已算.add(key)
            for k in TOKEN欄位:
                用量[k] += int(usage.get(k) or 0)
            長度.append(單次長度(usage))
        for block in msg.get("content") or []:
            if not isinstance(block, dict) or block.get("type") != "tool_use":
                continue
            if block.get("id") in 已算工具:
                continue
            已算工具.add(block.get("id"))
            總次數 += 1
            name = block.get("name", "其他")
            if name == "Bash":
                for 動作 in 指令動作((block.get("input") or {}).get("command")):
                    工具[動作] += 1
            else:
                工具[工具分類.get(name, "其他工具")] += 1
    return 用量, 工具, 長度, 壓縮, 總次數, 老大訊息


def 萬(n):
    return f"約 {n / 10000:.1f} 萬 token"


def main():
    p = argparse.ArgumentParser(description="今日統計")
    p.add_argument("--代號", required=True)
    p.add_argument("--日期", default=date.today().isoformat(), help="統計日期；加 --到 時是起始日期")
    p.add_argument("--到", default=None, help="結束日期（含），例如一週統計：--日期 2026-12-07 --到 2026-12-13；範圍統計不能存小資料檔")
    p.add_argument("--角色", help="對話角色名稱（不含版本），有填才會存小資料檔給月統計用")
    p.add_argument("--版本", default="", help="例如 V03")
    p.add_argument("--退休", action="store_true", help="白天退休時加上")
    p.add_argument("--重做", type=int, default=None, help="今天重做次數（日誌 4-1 的數字）")
    p.add_argument("--送審", type=int, default=None, help="今天送審件數")
    p.add_argument("--一次通過", type=int, default=None, help="今天一次就通過審查的件數")
    a = p.parse_args()
    日期 = date.fromisoformat(a.日期)
    結束 = date.fromisoformat(a.到) if a.到 else 日期
    if 結束 < 日期:
        print("查無資料：--到 的日期不能早於 --日期。")
        return
    if a.到 and a.角色:
        print("查無資料：範圍統計（有 --到）不能同時存小資料檔（--角色），請分日執行。")
        return
    日期清單 = [日期 + timedelta(days=i) for i in range((結束 - 日期).days + 1)]

    path = 找紀錄檔(a.代號)
    if not path:
        print(f"查無資料：找不到代號 {a.代號} 的對話紀錄檔（可能代號打錯，或紀錄已超過保留天數被刪除）。")
        return

    用量, 工具, 長度, 壓縮, 總次數, 老大訊息 = Counter(), Counter(), [], 0, 0, 0
    for d in 日期清單:
        u, t, l, c, n, m = 讀檔(path, d)
        用量.update(u)
        工具.update(t)
        長度.extend(l)
        壓縮 += c
        總次數 += n
        老大訊息 += m
    幫手用量 = Counter()
    幫手夾 = path.with_suffix("") / "subagents"
    if 幫手夾.exists():
        for sub in 幫手夾.glob("*.jsonl"):
            for d in 日期清單:
                幫手用量.update(讀檔(sub, d)[0])

    範圍文字 = a.日期 if not a.到 else f"{a.日期}～{a.到}，共 {len(日期清單)} 天"
    print(f"### 今日統計（{範圍文字}，對話代號 {a.代號}）\n")
    print("#### 4-0 跟老大的互動\n")
    print("| 項目 | 數字 | 來源 |\n|---|---|---|")
    print(f"| 老大傳來的訊息 | {老大訊息} | 實測（已排除【來自：…】【上工】【下班】等開頭） |")
    print(f"| 問老大的選項卡片 | {工具.get('問老大（選項卡片）', 0)} | 實測 |\n")
    print("#### 4-2 Token 使用\n")
    print("| 項目 | 數字 | 來源 |\n|---|---|---|")
    if 長度:
        print(f"| 今天第一次回覆時對話長度 | {萬(長度[0])} | 實測 |")
        print(f"| 最後一次回覆時對話長度 | {萬(長度[-1])} | 實測 |")
        print(f"| 今天回覆次數 | {len(長度)} | 實測 |")
        for k, 白話 in TOKEN欄位.items():
            說明 = "（每一步重讀舊對話）" if k == "cache_read_input_tokens" else ""
            print(f"| {白話}{說明} | {用量[k]:,} | 實測 |")
    else:
        print("| 今天的用量 | 查無資料（今天沒有回覆紀錄） | 查無資料 |")
    print(f"| 今天被系統壓縮次數（含下班期間） | {壓縮} | 實測（依紀錄檔標記） |")
    if 幫手用量:
        總 = sum(幫手用量.values())
        print(f"| 幫手用量合計 | {總:,} | 實測 |")
    else:
        print("| 幫手用量合計 | 0 或查無資料 | 實測 |")

    print("\n#### 4-3 做了哪些動作\n")
    print(f"今天共使用工具 {總次數} 次（實測）。占比以這個數字為分母；一行指令做好幾件事時每件都算，所以占比加總可能超過 100%。\n")
    print("| 動作 | 次數 | 占比 | 來源 |\n|---|---|---|---|")
    if not 工具:
        print("| 今天沒有使用工具 | 0 | - | 實測 |")
    for k, v in 工具.most_common():
        占比 = f"{v * 100 / 總次數:.0f}%" if 總次數 else "-"
        print(f"| {k} | {v} | {占比} | 實測 |")

    if a.角色:
        資料 = {
            "日期": a.日期, "角色": a.角色, "版本": a.版本, "對話代號": a.代號,
            "老大訊息": 老大訊息, "問老大卡片": 工具.get("問老大（選項卡片）", 0),
            **{白話: 用量[k] for k, 白話 in TOKEN欄位.items()},
            "幫手用量": sum(幫手用量.values()),
            "最長對話": max(長度) if 長度 else 0,
            "壓縮次數": 壓縮, "退休": a.退休, "重做": a.重做,
            "送審": a.送審, "一次通過": a.一次通過,
            "工具總次數": 總次數, "動作": dict(工具),
        }
        檔名 = f"{a.角色}{a.版本}.json"
        存檔 = Path("docs") / "日誌" / a.日期 / 檔名
        存檔.parent.mkdir(parents=True, exist_ok=True)
        存檔.write_text(json.dumps(資料, ensure_ascii=False, indent=1), encoding="utf-8")
        print(f"\n（已存小資料檔 {存檔.as_posix()}，給月統計用，請隨日誌一起推送）")


if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        print(f"查無資料：統計程式出錯（{e}），請把這行訊息告訴總監。")
    sys.exit(0)
