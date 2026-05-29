#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
腾讯自选股股票详情页「行业新闻」模块：先由
`HyNews/getBySymbol` 解析该股的 `ptCode`（行业/题材标签），再请求
`news/info/search?symbol=<ptCode>`，排序与字段处理同 `fetch_qq_gu_news.py`。
HTTP 经 ``qq_finance_http``；SSL 异常可设 ``FETCH_QQ_KLINE_NO_PROXY=1``。

- A 股：`ptCode` 可稳定解析，可拉满 10+ 条（单次 `n` 最大 50）。
- 港股：`HyNews/getBySymbol` 对 hk 代码返回 bad symbol，无法解析 `ptCode`；
  可改用 `--pt-code` 手动传入（若你已从其它渠道得知 pt 码）。
- 可选 within_calendar_days：只保留最近若干自然日内发布的新闻（本机本地时间），必要时自动翻页。
- 可选 max_per_calendar_day：与 within_calendar_days 联用时按日历日索引，每日至多保留若干条。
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

HY_NEWS_API = (
    "https://proxy.finance.qq.com/ifzqgtimg/appstock/news/HyNews/getBySymbol"
)
INFO_SEARCH_API = (
    "https://proxy.finance.qq.com/ifzqgtimg/appstock/news/info/search"
)

Market = Literal["a", "hk"]


def normalize_for_qq(symbol: str) -> Tuple[Market, str, str]:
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


def resolve_pt_code(api_symbol: str) -> Tuple[str | None, Dict[str, Any] | None]:
    payload = qq_finance_get_json(HY_NEWS_API, {"symbol": api_symbol})
    if payload.get("code") != 0:
        return None, payload
    data = payload.get("data") or {}
    pt = data.get("ptCode")
    if not pt or not isinstance(pt, str):
        return None, payload
    return pt.strip(), None


def fetch_qq_gu_industry_news(
    symbol: str,
    limit: int = 10,
    *,
    pt_code: str | None = None,
    news_type: int = 2,
    page: int = 1,
    within_calendar_days: int | None = None,
    max_per_calendar_day: int | None = None,
    max_pages: int = 30,
) -> Dict[str, Any]:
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

    pt: str | None = None
    if pt_code and str(pt_code).strip():
        pt = str(pt_code).strip().lower()
        if not re.fullmatch(r"pt\d+", pt):
            result["error"] = "pt-code 格式应为小写 pt + 数字，如 pt01801150"
            return result
        result["pt_code"] = pt
        result["pt_resolved_from"] = "cli"
    else:
        pt, hy_payload = resolve_pt_code(api_symbol)
        if pt is None:
            msg = (hy_payload or {}).get("msg", "unknown") if hy_payload else "no ptCode"
            result["error"] = msg
            if hy_payload is not None:
                result["hy_news_raw_code"] = hy_payload.get("code")
            result["note"] = (
                "A 股通常可自动解析 ptCode；港股 HyNews 常返回 bad symbol，"
                "请使用 --pt-code 手动指定。"
            )
            return result
        result["pt_code"] = pt
        result["pt_resolved_from"] = "HyNews/getBySymbol"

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
                    "symbol": pt,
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
                "symbol": pt,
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
        description="腾讯自选股 gu.qq.com 行业新闻（HyNews ptCode + info/search）"
    )
    parser.add_argument(
        "symbol",
        nargs="?",
        help="股票代码，用于解析 ptCode 与页面 URL，如 300006、hk00700",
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
        "--pt-code",
        dest="pt_code",
        help="直接指定 ptCode（如 pt01801150），跳过港股等无法 HyNews 解析的情况",
    )
    parser.add_argument(
        "--news-type",
        type=int,
        default=2,
        help="info/search 的 type（默认 2，与页面时间线一致）",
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
        help="与 --within-days 联用：按本地日历日索引，每天至多 N 条",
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
        data = fetch_qq_gu_industry_news(
            sym,
            limit=args.limit,
            pt_code=args.pt_code,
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
