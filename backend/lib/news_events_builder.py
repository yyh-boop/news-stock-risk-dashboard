#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
根据 K 线交易日与个股/行业新闻构造 ``news_events``，用于前端 ECharts markPoint。

与 K 线日期有交集的新闻**全部返回**（同标题同日只保留一条）；同一日历日内按
negative > neutral > positive 排序，便于前端纵向错开绘制多个圆点。
"""

from __future__ import annotations

import re
from collections import defaultdict
from datetime import datetime
from typing import Any, Dict, List, Set

# 风险越高分数越大（用于同日择优）
_SENTIMENT_RANK: Dict[str, int] = {
    "negative": 3,
    "neutral": 2,
    "positive": 1,
}


def _rank(s: str | None) -> int:
    if not s:
        return 0
    return _SENTIMENT_RANK.get(str(s).strip().lower(), 0)


def _calendar_day_from_pub(pub: Any) -> str | None:
    if pub is None:
        return None
    s = str(pub).strip()
    if len(s) >= 10 and s[4] == "-" and s[7] == "-":
        return s[:10]
    m = re.match(r"^(\d{4}-\d{2}-\d{2})", s)
    if m:
        return m.group(1)
    try:
        for fmt in ("%Y-%m-%d %H:%M:%S", "%Y/%m/%d %H:%M:%S", "%Y-%m-%d"):
            chunk = s[: 19 if "%H" in fmt else 10]
            return datetime.strptime(chunk, fmt).strftime("%Y-%m-%d")
    except ValueError:
        pass
    return None


def build_news_events(
    kline_items: List[Dict[str, Any]],
    stock_items: List[Dict[str, Any]] | None,
    industry_items: List[Dict[str, Any]] | None,
    *,
    max_per_day: int = 12,
) -> List[Dict[str, str]]:
    """
    只保留与 K 线 ``date`` 有交集的日历日；同日多条均保留（标题去重），
    每日最多 ``max_per_day`` 条（优先保留情感风险更高的）。
    返回项：``date``, ``title``, ``sentiment``, ``url``（可能为空字符串）。
    """
    kline_dates: Set[str] = set()
    for it in kline_items or []:
        d = it.get("date")
        if d:
            kline_dates.add(str(d)[:10])

    if not kline_dates:
        return []

    candidates: List[Dict[str, Any]] = []
    for bucket in (stock_items, industry_items):
        if not bucket:
            continue
        for it in bucket:
            day = _calendar_day_from_pub(it.get("pub_time"))
            if not day or day not in kline_dates:
                continue
            title = str(it.get("title") or "").strip() or "（无标题）"
            sent = str(it.get("sentiment") or "neutral").strip().lower()
            if sent not in _SENTIMENT_RANK:
                sent = "neutral"
            url_raw = it.get("url")
            url = str(url_raw).strip() if url_raw else ""
            candidates.append(
                {"date": day, "title": title, "sentiment": sent, "url": url}
            )

    by_day: Dict[str, List[Dict[str, Any]]] = defaultdict(list)
    for c in candidates:
        by_day[str(c["date"])].append(c)

    out: List[Dict[str, Any]] = []
    cap = max(1, min(max_per_day, 50))
    for day in sorted(by_day.keys()):
        bucket = by_day[day]
        bucket.sort(
            key=lambda x: (-_rank(x.get("sentiment")), -len(str(x.get("title") or "")))
        )
        seen_titles: Set[str] = set()
        for c in bucket:
            t = str(c.get("title") or "")
            if t in seen_titles:
                continue
            seen_titles.add(t)
            out.append(c)
            if len(seen_titles) >= cap:
                break

    return [
        {
            "date": str(x["date"]),
            "title": str(x["title"]),
            "sentiment": str(x["sentiment"]),
            "url": str(x.get("url") or ""),
        }
        for x in out
    ]
