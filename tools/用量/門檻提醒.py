# -*- coding: utf-8 -*-
"""UserPromptSubmit hook：只在對話長度超過退休門檻時提醒角色，平常什麼都不輸出。

- 對話長度＝最近一次回覆送出的全部內容（新讀入＋寫入快取＋讀取快取＋輸出），取自對話紀錄檔。
- 每個門檻在同一個對話裡只提醒一次，避免每則訊息都出現。
- 只用 Python 內建功能，不連網。任何錯誤都安靜結束，不影響角色工作。
"""
import json
import sys
from pathlib import Path

from 用量共用 import 詢問門檻, 自動退休門檻, 單次長度, 讀紀錄, 用量


def 萬字(n):
    return f"{n // 10000} 萬"


提醒文字 = {
    詢問門檻: (
        "【門檻提醒】本對話長度約 {n} 萬 token，已超過 " + 萬字(詢問門檻) + "。"
        "請依共用規則第 5 節處理：還沒被壓縮過，手上工作做完後用卡片問老大要不要退休；"
        "已被壓縮過一次，請繼續注意 " + 萬字(自動退休門檻) + "門檻。"
    ),
    自動退休門檻: (
        "【門檻提醒】本對話長度約 {n} 萬 token，已超過 " + 萬字(自動退休門檻) + "。"
        "如果這一版已被系統壓縮過一次（看交接檔的壓縮次數），不用問，立刻自動收尾退休。"
    ),
}


def 目前長度(transcript_path):
    """讀紀錄檔最後一筆有用量的回覆，回傳 token 數；讀不到回傳 None。"""
    最後 = None
    for row in 讀紀錄(transcript_path):
        最後 = 用量(row) or 最後
    return 單次長度(最後) if 最後 else None


def main():
    try:
        data = json.load(sys.stdin)
        session_id = data.get("session_id", "")
        transcript = data.get("transcript_path", "")
        if not session_id or not transcript or not Path(transcript).exists():
            return
        n = 目前長度(transcript)
        if n is None:
            return

        紀錄夾 = Path(data.get("cwd") or ".") / ".claude" / "用量" / "提醒紀錄"
        紀錄檔 = 紀錄夾 / f"{session_id}.json"
        try:
            已提醒 = set(json.loads(紀錄檔.read_text(encoding="utf-8")))
        except Exception:
            已提醒 = set()

        # 壓縮後長度會變小，低於詢問門檻時清掉紀錄，讓壓縮後再次超過時能重新提醒
        if n < 詢問門檻 and 已提醒:
            已提醒 = set()
            紀錄夾.mkdir(parents=True, exist_ok=True)
            紀錄檔.write_text("[]", encoding="utf-8")
            return

        要提醒 = [t for t in (自動退休門檻, 詢問門檻) if n >= t and t not in 已提醒]
        if not 要提醒:
            return
        門檻 = 要提醒[0]  # 只提醒最高的那一個
        已提醒.update(t for t in (詢問門檻, 自動退休門檻) if t <= 門檻)
        紀錄夾.mkdir(parents=True, exist_ok=True)
        紀錄檔.write_text(json.dumps(sorted(已提醒)), encoding="utf-8")

        print(json.dumps({
            "hookSpecificOutput": {
                "hookEventName": "UserPromptSubmit",
                "additionalContext": 提醒文字[門檻].format(n=round(n / 10000, 1)),
            }
        }, ensure_ascii=False))
    except Exception:
        return


if __name__ == "__main__":
    main()
    sys.exit(0)
