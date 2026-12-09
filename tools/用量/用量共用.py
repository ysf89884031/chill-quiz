# -*- coding: utf-8 -*-
"""用量共用：門檻提醒、今日統計、月統計共用的設定與計算，只寫在這裡一處。

- 退休門檻數字要和 docs/角色/01_共用規則.md 第 5 節一致；改門檻時只改這裡與共用規則兩處。
- 只用 Python 內建功能，不連網。
"""
import json
from datetime import datetime
from pathlib import Path

# 退休門檻（token）
詢問門檻 = 300_000
自動退休門檻 = 330_000

# 每次回覆的 4 種 token 欄位（紀錄檔裡的名稱 → 白話名稱）
TOKEN欄位 = {
    "input_tokens": "新讀入",
    "cache_creation_input_tokens": "寫入快取",
    "cache_read_input_tokens": "重讀快取",
    "output_tokens": "輸出",
}


def 單次長度(usage):
    """一次回覆的對話長度＝4 種 token 加總。"""
    return sum(int(usage.get(k) or 0) for k in TOKEN欄位)


def 讀紀錄(path):
    """逐行讀對話紀錄檔，跳過讀不懂的行。"""
    with open(path, encoding="utf-8") as f:
        for line in f:
            try:
                row = json.loads(line)
            except ValueError:
                continue
            if isinstance(row, dict):
                yield row


def 用量(row):
    """取出一行紀錄裡的用量；沒有就回傳 None。"""
    usage = (row.get("message") or {}).get("usage")
    return usage if isinstance(usage, dict) else None


def 找紀錄檔(代號):
    """依對話代號找本機的對話紀錄檔；找不到回傳 None。"""
    根 = Path.home() / ".claude" / "projects"
    if not 根.exists():
        return None
    找到 = list(根.glob(f"*/{代號}.jsonl"))
    return 找到[0] if 找到 else None


def 本地日期(ts):
    """把紀錄檔的時間換成本機日期；換不了回傳 None。"""
    try:
        return datetime.fromisoformat(ts.replace("Z", "+00:00")).astimezone().date()
    except Exception:
        return None
