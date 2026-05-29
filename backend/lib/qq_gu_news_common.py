#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""个股 / 行业新闻抓取共用：发布时间展示与时间窗口判断。"""

from __future__ import annotations

from collections import defaultdict
from datetime import datetime
from typing import Any, Dict, List


def pub_time_from_row(row: dict) -> Any:
    """腾讯 info/search 行：优先 time；缺失时用 predictTimestamp（须为有效正数）。"""
    t = row.get("time") or row.get("publish_time") or row.get("ctime")
    if t:
        return t
    pts = row.get("predictTimestamp")
    if pts is None:
        return None
    try:
        ts = int(pts)
        if ts > 10**12:
            ts //= 1000
        if ts <= 0:
            return None
        return datetime.fromtimestamp(ts).strftime("%Y-%m-%d %H:%M:%S")
    except (ValueError, OSError, OverflowError):
        return None


def row_unix_ts(row: dict) -> float | None:
    """
    用于时间窗口过滤：优先 predictTimestamp（须为有效正数），否则解析 time 等字段。
    无法解析时返回 None（调用方可选择保留该条）。
    """
    pts = row.get("predictTimestamp")
    if pts is not None:
        try:
            ts = int(pts)
            if ts > 10**12:
                ts //= 1000
            if ts > 0:
                return float(ts)
        except (ValueError, TypeError, OSError, OverflowError):
            pass
    for key in ("time", "publish_time", "ctime"):
        val = row.get(key)
        if val is None or val == "":
            continue
        if isinstance(val, (int, float)):
            try:
                ts = int(val)
                if ts > 10**12:
                    ts //= 1000
                return float(ts)
            except (ValueError, TypeError, OSError, OverflowError):
                continue
        s = str(val).strip()
        for fmt, ln in (
            ("%Y-%m-%d %H:%M:%S", 19),
            ("%Y-%m-%d %H:%M", 16),
            ("%Y-%m-%d", 10),
        ):
            try:
                chunk = s[:ln]
                return datetime.strptime(chunk, fmt).timestamp()
            except ValueError:
                continue
    return None


def sort_rows_by_predict_ts(rows: List[dict]) -> List[dict]:
    """新→旧；优先可解析的 Unix 时间，避免 predictTimestamp=0 导致顺序错乱。"""

    def sort_key(r: dict) -> tuple[float, int]:
        u = row_unix_ts(r)
        if u is not None:
            return (u, int(r.get("predictTimestamp") or 0))
        return (float("-inf"), int(r.get("predictTimestamp") or 0))

    return sorted(rows, key=sort_key, reverse=True)


def row_dedupe_key(row: dict) -> tuple[Any, ...]:
    """多条 id 为空时不能用 id 去重，否则会折叠成一条。"""
    nid = row.get("id")
    if nid is not None and str(nid).strip() != "":
        return ("id", str(nid))
    url = row.get("url")
    if url is not None and str(url).strip() != "":
        return ("url", str(url).strip())
    tit = (row.get("title") or "").strip()
    return ("ttl", tit, row.get("predictTimestamp"), row.get("time"))


def should_stop_paging(sorted_rows_newest_first: List[dict], cutoff_ts: float) -> bool:
    """
    已按时间新→旧排好序：若本页最旧一条仍早于 cutoff，则后续页只会更旧，可停止翻页。
    """
    if not sorted_rows_newest_first:
        return True
    t = row_unix_ts(sorted_rows_newest_first[-1])
    if t is None:
        return False
    return t < cutoff_ts


def news_row_to_item(row: dict) -> Dict[str, Any]:
    """API 层输出的单条新闻结构。"""
    return {
        "id": row.get("id"),
        "title": row.get("title"),
        "pub_time": pub_time_from_row(row),
        "url": row.get("url"),
        "src": row.get("src"),
    }


def trim_rows_by_calendar_day(rows: List[dict], *, max_per_day: int) -> List[dict]:
    """
    按本机本地日历日分组，每天至多保留 max_per_day 条（默认取该日内时间最新的若干条）。
    无法解析时间的条目归入同一组，该组合计至多 max_per_day 条。
    """
    mpd = max(1, int(max_per_day))
    by_day: dict[str, list[tuple[float, dict]]] = defaultdict(list)
    for row in rows:
        ts = row_unix_ts(row)
        day_key = (
            datetime.fromtimestamp(ts).strftime("%Y-%m-%d")
            if ts is not None
            else "_"
        )
        by_day[day_key].append((ts if ts is not None else float("-inf"), row))

    picked: list[dict] = []
    day_keys = sorted((k for k in by_day if k != "_"), reverse=True)
    if "_" in by_day:
        day_keys.append("_")
    for dk in day_keys:
        bucket = by_day[dk]
        bucket.sort(key=lambda x: x[0], reverse=True)
        for _, row in bucket[:mpd]:
            picked.append(row)
    picked.sort(key=lambda r: row_unix_ts(r) or float("-inf"), reverse=True)
    return picked
