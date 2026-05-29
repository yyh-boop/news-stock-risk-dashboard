#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
腾讯行情日 K（与 gu.qq.com 同源 ifzqgtimg `fqkline/get`），返回每项含开高低收，可选成交量。

按「最近约一个自然月」交易日筛选：以接口返回的最后一条交易日为结束日，
向前截取 calendar_days（默认 30）个日历日内的所有日线收盘价。

- A 股：sh600519、sz300006 或 6 位代码
- 港股：hk00700 或 5 位代码

网络说明：
- 若出现 SSLError / UNEXPECTED_EOF_WHILE_READING：已对同一请求做多次重试，并在失败时用 httpx 再拉取一次。
- 若系统代理导致证书异常，可临时设置环境变量 ``FETCH_QQ_KLINE_NO_PROXY=1`` 再试（禁用 requests/httpx 走代理）。
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
import time
from datetime import datetime, timedelta
from typing import Any, Dict, List, Literal, Tuple

import httpx
import requests

FQKLINE_API = (
    "https://proxy.finance.qq.com/ifzqgtimg/appstock/app/fqkline/get"
)
HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    ),
    "Referer": "https://gu.qq.com/",
    "Accept": "*/*",
    "Accept-Language": "zh-CN,zh;q=0.9",
    # 避免复用长连接时偶发 SSL EOF（尤其 Windows / 部分网络环境）
    "Connection": "close",
}

# 易触发 SSLError(UNEXPECTED_EOF_WHILE_READING) 时对同一 URL 重试；
# requests 仍失败则用 httpx 另建 TLS 栈再尝试一次。
_FQKLINE_RETRIES = 4
_FQKLINE_BACKOFF_BASE = 0.45

Market = Literal["a", "hk"]


def normalize_for_kline(symbol: str) -> Tuple[Market, str, str]:
    """(market, api_symbol, gu.qq 路径段)"""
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


def _fetch_fqkline_response_text(params: Dict[str, str]) -> str:
    """GET K 线接口正文；带 SSL/断连重试与 httpx 兜底。"""
    no_proxy = os.environ.get("FETCH_QQ_KLINE_NO_PROXY", "").strip().lower() in (
        "1",
        "true",
        "yes",
    )
    proxies = {"http": None, "https": None} if no_proxy else None
    last_exc: BaseException | None = None
    for attempt in range(_FQKLINE_RETRIES):
        try:
            r = requests.get(
                FQKLINE_API,
                params=params,
                headers=HEADERS,
                timeout=(15.0, 55.0),
                proxies=proxies,
            )
            r.raise_for_status()
            return r.text
        except (
            requests.exceptions.SSLError,
            requests.exceptions.ConnectionError,
            requests.exceptions.ChunkedEncodingError,
            requests.exceptions.Timeout,
        ) as e:
            last_exc = e
            if attempt + 1 < _FQKLINE_RETRIES:
                time.sleep(_FQKLINE_BACKOFF_BASE * (2**attempt))
        except requests.exceptions.RequestException as e:
            last_exc = e
            raise

    try:
        with httpx.Client(
            verify=True,
            http2=False,
            headers=dict(HEADERS),
            timeout=httpx.Timeout(20.0, read=65.0),
            limits=httpx.Limits(max_keepalive_connections=0, max_connections=4),
            follow_redirects=True,
            trust_env=not no_proxy,
        ) as client:
            r = client.get(FQKLINE_API, params=params)
            r.raise_for_status()
            return r.text
    except Exception as e:
        if last_exc is not None:
            raise RuntimeError(
                f"腾讯 K 线接口多次重试后仍失败（最后尝试 httpx）：{e!s}；"
                f"此前 requests 错误：{last_exc!s}"
            ) from e
        raise


def _parse_fqkline_json(text: str) -> Dict[str, Any]:
    i = text.find("{")
    j = text.rfind("}")
    if i < 0 or j < i:
        raise ValueError("无法解析 K 线响应 JSON")
    return json.loads(text[i : j + 1])


def fetch_daily_closes(
    symbol: str,
    *,
    calendar_days: int = 30,
    fetch_count: int | None = None,
) -> Dict[str, Any]:
    """
    :param calendar_days: 从最后一根 K 的日期向前算，保留该窗口内（含边界）的交易日
    :param fetch_count: 拉取的 K 线根数（应大于窗口内交易日数）；默认 max(80, calendar_days*3)
    """
    cd = max(1, int(calendar_days))
    _, api_sym, path_seg = normalize_for_kline(symbol)
    count = fetch_count if fetch_count is not None else max(80, cd * 3)
    count = max(20, min(int(count), 1000))

    param = f"{api_sym},day,,,{count},"
    params_q = {"param": param, "_var": "kline_close"}
    text = _fetch_fqkline_response_text(params_q)
    payload = _parse_fqkline_json(text)
    if payload.get("code") != 0:
        return {
            "input": symbol.strip(),
            "api_symbol": api_sym,
            "page_url": f"https://gu.qq.com/{path_seg}",
            "error": payload.get("msg", "unknown"),
            "raw_code": payload.get("code"),
            "items": [],
        }

    data = payload.get("data") or {}
    blob = data.get(api_sym)
    if not blob:
        return {
            "input": symbol.strip(),
            "api_symbol": api_sym,
            "error": "data 中缺少该代码",
            "items": [],
        }

    rows = blob.get("day")
    if not rows:
        return {
            "input": symbol.strip(),
            "api_symbol": api_sym,
            "error": "响应中无 day 数据",
            "items": [],
        }

    # 每行：日期, 开, 收, 高, 低, 量
    if not rows:
        return {
            "input": symbol.strip(),
            "api_symbol": api_sym,
            "page_url": f"https://gu.qq.com/{path_seg}",
            "calendar_span_days": cd,
            "items": [],
            "note": "无 K 线数据",
        }

    last_date = datetime.strptime(rows[-1][0], "%Y-%m-%d").date()
    start_cut = last_date - timedelta(days=cd)

    items: List[Dict[str, Any]] = []
    for row in rows:
        if len(row) < 5:
            continue
        d = datetime.strptime(row[0], "%Y-%m-%d").date()
        if d < start_cut:
            continue
        vol = None
        if len(row) > 5 and row[5] not in ('', None, '-'):
            try:
                vol = float(row[5])
            except (TypeError, ValueError):
                vol = None
        try:
            o = float(row[1])
            c = float(row[2])
            h = float(row[3])
            l = float(row[4])
        except (TypeError, ValueError):
            continue
        if l > h:
            l, h = h, l
        h = max(h, o, c)
        l = min(l, o, c)
        item: Dict[str, Any] = {
            "date": row[0],
            "open": o,
            "high": h,
            "low": l,
            "close": c,
        }
        if vol is not None:
            item["volume"] = vol
        items.append(item)

    return {
        "input": symbol.strip(),
        "api_symbol": api_sym,
        "page_url": f"https://gu.qq.com/{path_seg}",
        "calendar_span_days": cd,
        "range": {
            "from": items[0]["date"] if items else None,
            "to": items[-1]["date"] if items else None,
            "bars": len(items),
        },
        "items": items,
    }


def main() -> None:
    parser = argparse.ArgumentParser(
        description="腾讯行情 日K 收盘价（约一个月，可调）"
    )
    parser.add_argument("symbol", nargs="?", help="如 300006、sh600519、hk00700")
    parser.add_argument(
        "--days",
        type=int,
        default=30,
        help="自然日窗口宽度（默认 30，从最后一根K向前截）",
    )
    parser.add_argument(
        "--count",
        type=int,
        default=None,
        help="预拉取 K 线根数（默认自动）",
    )
    parser.add_argument("-o", "--output", help="保存 JSON 路径")
    args = parser.parse_args()
    sym = (args.symbol or "").strip()
    if not sym:
        sym = input("请输入股票代码: ").strip()
    if not sym:
        print("未输入代码。", file=sys.stderr)
        sys.exit(1)
    try:
        data = fetch_daily_closes(
            sym,
            calendar_days=args.days,
            fetch_count=args.count,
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
