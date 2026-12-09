# -*- coding: utf-8 -*-
"""月統計：把當月所有角色的小資料檔（docs/日誌/<日期>/<角色><版本>.json）加總，
產出角色分工回饋第 2 節的表格，以及一份交回「知人善任」技能的 月統計.csv。

用法（在專案根目錄執行）：
    python tools/用量/月統計.py --月 2026-12 --專案 CHILL

輸出：
- 螢幕：可直接貼進回饋第 2 節的表格
- 檔案：docs/回饋/<月>_月統計.csv（Excel 可直接開；「工作領域」欄由總監補填）

規則：
- 以「對話角色」為單位；同一角色不同版本合併計算，幫手用量算在呼叫它的對話裡。
- 只用小資料檔裡的實測數字，沒有的欄位寫「查無資料」。
- 只用 Python 內建功能，不連網。
"""
import argparse
import csv
import json
import sys
from collections import Counter, defaultdict
from pathlib import Path

from 用量共用 import 詢問門檻, 自動退休門檻, TOKEN欄位

欄位 = ["專案", "月份", "對話", "工作領域", "工作天數", "每天老大訊息", "每天問老大卡片",
        "每天token", "重讀舊對話占比", "老大訊息占全部", "token占全部",
        "超過詢問門檻天數", "超過自動退休門檻天數", "壓縮次數", "退休次數", "重做次數", "送審件數", "一次通過件數",
        "第一名動作", "第二名動作", "第三名動作"]


def main():
    p = argparse.ArgumentParser(description="月統計")
    p.add_argument("--月", required=True, help="例如 2026-12")
    p.add_argument("--專案", required=True)
    a = p.parse_args()

    檔案 = sorted(Path("docs/日誌").glob(f"{a.月}-*/*.json"))
    if not 檔案:
        print(f"查無資料：docs/日誌/{a.月}-*/ 底下沒有小資料檔。")
        return

    合計 = defaultdict(lambda: {"天": set(), "老大": 0, "卡片": 0, "token": 0, "重讀": 0,
                                "超30": set(), "超33": set(), "壓縮": 0, "退休": 0,
                                "重做": None, "送審": None, "一次通過": None, "工具": 0, "動作": Counter()})
    for f in 檔案:
        try:
            d = json.loads(f.read_text(encoding="utf-8"))
        except Exception:
            continue
        c = 合計[d.get("角色", "未填角色")]
        日 = d.get("日期", "")
        c["天"].add(日)
        c["老大"] += int(d.get("老大訊息") or 0)
        c["卡片"] += int(d.get("問老大卡片") or 0)
        tok = sum(int(d.get(k) or 0) for k in TOKEN欄位.values()) + int(d.get("幫手用量") or 0)
        c["token"] += tok
        c["重讀"] += int(d.get("重讀快取") or 0)
        if int(d.get("最長對話") or 0) >= 詢問門檻:
            c["超30"].add(日)
        if int(d.get("最長對話") or 0) >= 自動退休門檻:
            c["超33"].add(日)
        c["壓縮"] += int(d.get("壓縮次數") or 0)
        c["退休"] += 1 if d.get("退休") else 0
        for k in ("重做", "送審", "一次通過"):
            if d.get(k) is not None:
                c[k] = (c[k] or 0) + int(d[k])
        c["工具"] += int(d.get("工具總次數") or 0)
        c["動作"].update(d.get("動作") or {})

    全部老大 = sum(c["老大"] for c in 合計.values()) or 1
    全部token = sum(c["token"] for c in 合計.values()) or 1

    列 = []
    for 對話, c in sorted(合計.items(), key=lambda x: -x[1]["老大"]):
        天數 = len(c["天"]) or 1
        前三 = [f"{k}（{v * 100 / c['工具']:.0f}%）" if c["工具"] else k for k, v in c["動作"].most_common(3)]
        前三 += ["查無資料"] * (3 - len(前三))
        列.append({
            "專案": a.專案, "月份": a.月, "對話": 對話, "工作領域": "",
            "工作天數": len(c["天"]),
            "每天老大訊息": round(c["老大"] / 天數, 1),
            "每天問老大卡片": round(c["卡片"] / 天數, 1),
            "每天token": round(c["token"] / 天數),
            "重讀舊對話占比": f"{c['重讀'] * 100 / c['token']:.0f}%" if c["token"] else "查無資料",
            "老大訊息占全部": f"{c['老大'] * 100 / 全部老大:.0f}%",
            "token占全部": f"{c['token'] * 100 / 全部token:.0f}%",
            "超過詢問門檻天數": len(c["超30"]), "超過自動退休門檻天數": len(c["超33"]),
            "壓縮次數": c["壓縮"], "退休次數": c["退休"],
            "重做次數": c["重做"] if c["重做"] is not None else "查無資料",
            "送審件數": c["送審"] if c["送審"] is not None else "查無資料",
            "一次通過件數": c["一次通過"] if c["一次通過"] is not None else "查無資料",
            "第一名動作": 前三[0], "第二名動作": 前三[1], "第三名動作": 前三[2],
        })

    輸出 = Path("docs/回饋") / f"{a.月}_月統計.csv"
    輸出.parent.mkdir(parents=True, exist_ok=True)
    with open(輸出, "w", encoding="utf-8-sig", newline="") as f:
        w = csv.DictWriter(f, fieldnames=欄位)
        w.writeheader()
        w.writerows(列)

    print(f"### {a.專案} {a.月} 月統計（來源：小資料檔，皆為實測）\n")
    print(f"| 對話 | 工作天數 | 每天老大訊息（占全部） | 每天卡片 | 每天 token（占全部） | 重讀舊對話占比 | 超過 {詢問門檻 // 10000} 萬／{自動退休門檻 // 10000} 萬天數 | 壓縮 | 退休 | 重做 | 送審（一次通過） | 最常做的三個動作 |")
    print("|---|---|---|---|---|---|---|---|---|---|---|---|")
    for r in 列:
        print(f"| {r['對話']} | {r['工作天數']} | {r['每天老大訊息']}（{r['老大訊息占全部']}） | {r['每天問老大卡片']} | "
              f"約 {r['每天token'] / 10000:.1f} 萬（{r['token占全部']}） | {r['重讀舊對話占比']} | "
              f"{r['超過詢問門檻天數']}／{r['超過自動退休門檻天數']} | {r['壓縮次數']} | {r['退休次數']} | {r['重做次數']} | {r['送審件數']}（{r['一次通過件數']}） | "
              f"{r['第一名動作']}、{r['第二名動作']}、{r['第三名動作']} |")
    print(f"\n已存 {輸出.as_posix()}。請總監在「工作領域」欄補上每個對話負責的領域，再和回饋一起交給「知人善任」技能。")


if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        print(f"查無資料：月統計程式出錯（{e}），請把這行訊息告訴總監。")
    sys.exit(0)
