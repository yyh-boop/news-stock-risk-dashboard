#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
腾讯自选股「个股新闻」数据：与网页
https://gu.qq.com/sz300006/gp/news
同源接口（proxy.finance.qq.com news/info/search，type 默认 2 与页面列表一致）。
网络请求经 ``qq_finance_http``（SSL 重试 + httpx 兜底），异常时可设 ``FETCH_QQ_KLINE_NO_PROXY=1``。

- A 股 / 港股：返回至多 limit 条标题、发布时间、链接（单次请求 n≥limit 后按时间排序截取）。
- 原 HyNews/getBySymbol 单次常不足 10 条，已改用 info/search。
- 可选 within_calendar_days：只保留最近若干**自然日**内发布的新闻（本机本地时间），必要时自动翻页。
- 可选 max_per_calendar_day：与 within_calendar_days 联用时，按**日历日**索引，每日至多保留若干条（优先该日内较新的稿件），不再按总条数封顶。
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from datetime import datetime, timedelta
from typing import Any, Dict, List, Literal, Tuple

from backend.lib.qq_finance_http import qq_finance_get_json

from backend.lib.qq_gu_news_common import (
    news_row_to_item,
    row_dedupe_key,
    row_unix_ts,
    should_stop_paging,
    sort_rows_by_predict_ts,
    trim_rows_by_calendar_day,
)

INFO_SEARCH_API = (
    "https://proxy.finance.qq.com/ifzqgtimg/appstock/news/info/search"
)

Market = Literal["a", "hk"]


def normalize_for_qq(symbol: str) -> Tuple[Market, str, str]:
    """
    :return: (market, api_symbol_for_search, url_path_segment_lowercase)
             A 股 / info/search 均为 sh600519、sz300006、hk00700 形式
    """
    s = symbol.strip().lower().replace(" ", "")
    m = re.match(r"^(sh|sz)(\d{6})$", s)
    if m:
        seg = m.group(1) + m.group(2)
        return "a", seg, seg
    m = re.match(r"^hk(\d{1,5})$", s)
    if m:
        seg = "hk" + m.group(1).zfill(5)
        return "hk", seg, seg
    if re.fullmatch(r"\d{6}", s):
        prefix: Literal["sh", "sz"] = "sh" if s.startswith("6") else "sz"
        seg = prefix + s
        return "a", seg, seg
    if re.fullmatch(r"\d{5}", s):
        seg = "hk" + s
        return "hk", seg, seg
    raise ValueError(
        "代码示例：300006、sh600519、sz300006、00700、hk00700"
    )


def fetch_qq_gu_stock_news(
    symbol: str,
    limit: int = 10,
    *,
    news_type: int = 2,
    page: int = 1,
    within_calendar_days: int | None = None,
    max_per_calendar_day: int | None = None,
    max_pages: int = 30,
) -> Dict[str, Any]:
    """
    拉取与 gu.qq.com/.../gp/news 一致的个股新闻 JSON（info/search）。

    :param symbol: 如 '300006'、'sh600519'、'00700'、'hk00700'
    :param limit: 「按条数」模式下的最多条数（默认 10，最大 50）；若启用 max_per_calendar_day 则忽略
    :param news_type: info/search 的 type，默认 2 与网页「个股新闻」时间线一致
    :param page: 起始页码（从 1 开始）。未设时间窗口时仅拉取该页；
          设了 within_calendar_days 时从该页起连续向后翻页直至凑满或到时间边界。
    :param within_calendar_days: 若给定，只保留「当前本机时间」往前该自然日数内发布的新闻。
    :param max_per_calendar_day: 若给定（>=1），须同时有 within_calendar_days；
          先按窗口翻页聚齐去重后的原始条目，再按本地日历日每天最多保留这么多条（优先较新）。
    :param max_pages: 时间窗口模式下最多翻页次数（防接口异常死循环）
    """
    lim = max(1, min(int(limit), 50))
    nt = int(news_type)
    pg = max(1, int(page))
    max_pg = max(1, int(max_pages))
    cutoff_ts: float | None = None
    wd: int | None = None
    if within_calendar_days is not None:
        wd = max(1, int(within_calendar_days))
        cutoff_ts = (datetime.now() - timedelta(days=wd)).timestamp()

    if max_per_calendar_day is not None:
        if cutoff_ts is None:
            raise ValueError(
                "按日历日限额时必须指定 within_calendar_days（时间窗口自然日数）"
            )
        mpd = max(1, int(max_per_calendar_day))

    _, api_symbol, path_seg = normalize_for_qq(symbol)
    page_url = f"https://gu.qq.com/{path_seg}/gp/news"
    result: Dict[str, Any] = {
        "input": symbol.strip(),
        "page_url": page_url,
        "news_type": nt,
        "items": [],
    }
    if wd is not None:
        result["within_calendar_days"] = wd
        result["time_window"] = {
            "within_calendar_days": wd,
            "cutoff_local": datetime.fromtimestamp(cutoff_ts).strftime(
                "%Y-%m-%d %H:%M:%S"
            ),
        }

    n_fetch = 50 if cutoff_ts is not None else min(50, max(lim, 15))
    single_page_mode = cutoff_ts is None
    per_day_mode = max_per_calendar_day is not None

    if per_day_mode:
        result["selection_mode"] = "per_calendar_day"
        result["max_per_calendar_day"] = mpd
    else:
        result["selection_mode"] = "limit"

    seen: set[Any] = set()
    pages_fetched = 0
    cur_page = pg

    if per_day_mode:
        accumulated: List[dict] = []
        while pages_fetched < max_pg:
            payload = qq_finance_get_json(
                INFO_SEARCH_API,
                {
                    "type": str(nt),
                    "page": str(cur_page),
                    "n": str(n_fetch),
                    "symbol": api_symbol,
                },
            )
            if payload.get("code") != 0:
                if not accumulated:
                    result["error"] = payload.get("msg", "unknown")
                    result["raw_code"] = payload.get("code")
                    return result
                result["note"] = (
                    f"翻页至第 {cur_page} 页时接口返回错误，已使用此前抓到的数据。"
                )
                break

            rows: List[dict] = (payload.get("data") or {}).get("data") or []
            rows = sort_rows_by_predict_ts(rows)
            pages_fetched += 1

            if not rows:
                break

            for row in rows:
                ts = row_unix_ts(row)
                if ts is not None and ts < cutoff_ts:
                    continue
                dkey = row_dedupe_key(row)
                if dkey in seen:
                    continue
                seen.add(dkey)
                accumulated.append(row)

            if should_stop_paging(rows, cutoff_ts):
                break
            cur_page += 1

        result["pages_fetched"] = pages_fetched
        result["start_page"] = pg
        result["raw_in_window_count"] = len(accumulated)
        trimmed = trim_rows_by_calendar_day(accumulated, max_per_day=mpd)
        result["items"] = [news_row_to_item(r) for r in trimmed]
        if not result["items"] and not result.get("error"):
            result["note"] = "时间窗口内未解析到有效新闻（或均被过滤）。"
        return result

    out: List[dict] = []
    while len(out) < lim and pages_fetched < max_pg:
        payload = qq_finance_get_json(
            INFO_SEARCH_API,
            {
                "type": str(nt),
                "page": str(cur_page),
                "n": str(n_fetch),
                "symbol": api_symbol,
            },
        )
        if payload.get("code") != 0:
            if not out:
                result["error"] = payload.get("msg", "unknown")
                result["raw_code"] = payload.get("code")
                return result
            result["note"] = (
                f"翻页至第 {cur_page} 页时接口返回错误，已返回此前 {len(out)} 条。"
            )
            break

        rows = sort_rows_by_predict_ts(
            (payload.get("data") or {}).get("data") or []
        )
        pages_fetched += 1

        if not rows:
            break

        for row in rows:
            if cutoff_ts is not None:
                ts = row_unix_ts(row)
                if ts is not None and ts < cutoff_ts:
                    continue
            dkey = row_dedupe_key(row)
            if dkey in seen:
                continue
            seen.add(dkey)
            out.append(news_row_to_item(row))
            if len(out) >= lim:
                break

        if single_page_mode:
            break
        if len(out) >= lim:
            break
        if cutoff_ts is not None and should_stop_paging(rows, cutoff_ts):
            break
        cur_page += 1

    result["items"] = out
    if not single_page_mode:
        result["pages_fetched"] = pages_fetched
        result["start_page"] = pg

    if len(out) < lim:
        extra = f"本批去重后仅 {len(out)} 条（每页 n={n_fetch}、type={nt}）。"
        if "note" in result:
            result["note"] = f"{result['note']} {extra}"
        else:
            result["note"] = extra
    return result


def main() -> None:
    parser = argparse.ArgumentParser(
        description="腾讯自选股 gu.qq.com 个股新闻（info/search）"
    )
    parser.add_argument(
        "symbol",
        nargs="?",
        help="股票代码，如 300006、sh600519、00700",
    )
    parser.add_argument(
        "-n",
        "--limit",
        type=int,
        default=10,
        help="最多返回条数（默认 10）",
    )
    parser.add_argument(
        "--within-days",
        type=int,
        default=None,
        metavar="DAYS",
        help="只保留最近 DAYS 个自然日内发布的新闻（本机本地时间），将自动翻页",
    )
    parser.add_argument(
        "--max-pages",
        type=int,
        default=30,
        help="与 --within-days 配合：最多翻页次数（默认 30）",
    )
    parser.add_argument(
        "--news-type",
        type=int,
        default=2,
        help="info/search 的 type（默认 2，与页面个股新闻一致）",
    )
    parser.add_argument(
        "--page",
        type=int,
        default=1,
        help="起始页码（默认 1）；设 --within-days 时从该页起向后翻",
    )
    parser.add_argument(
        "--per-day-max",
        type=int,
        default=None,
        metavar="N",
        help="与 --within-days 联用：按本地日历日索引，每天至多 N 条（不再按总条数封顶）",
    )
    parser.add_argument("-o", "--output", help="保存 JSON 路径")
    args = parser.parse_args()
    sym = (args.symbol or "").strip()
    if not sym:
        sym = input("请输入股票代码（如 300006、sh600519）: ").strip()
    if not sym:
        print("未输入代码。", file=sys.stderr)
        sys.exit(1)
    try:
        data = fetch_qq_gu_stock_news(
            sym,
            limit=args.limit,
            news_type=args.news_type,
            page=args.page,
            within_calendar_days=args.within_days,
            max_per_calendar_day=args.per_day_max,
            max_pages=args.max_pages,
        )
    except ValueError as e:
        print(str(e), file=sys.stderr)
        sys.exit(1)
    text = json.dumps(data, ensure_ascii=False, indent=2)
    if args.output:
        with open(args.output, "w", encoding="utf-8") as f:
            f.write(text)
        print(f"已写入 {args.output}", file=sys.stderr)
    else:
        print(text)


if __name__ == "__main__":
    main()
