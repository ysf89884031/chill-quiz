# -*- coding: utf-8 -*-
"""SessionStart hook：對話開始（含接續、壓縮後）時，告訴角色一次「本對話代號」。

只用 Python 內建功能，不連網。任何錯誤都安靜結束，不影響角色工作。
"""
import json
import sys


def main():
    try:
        data = json.load(sys.stdin)
        session_id = data.get("session_id", "")
        if not session_id:
            return
        text = (
            f"本對話代號：{session_id}\n"
            "下班或退休時執行今日統計要用到這個代號："
            f"python tools/用量/今日統計.py --代號 {session_id}"
        )
        print(json.dumps({
            "hookSpecificOutput": {
                "hookEventName": "SessionStart",
                "additionalContext": text,
            }
        }, ensure_ascii=False))
    except Exception:
        return


if __name__ == "__main__":
    main()
    sys.exit(0)
