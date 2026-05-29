#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
从与 gu.qq.com 页面一致的腾讯行情文本接口拉取实时指标。

页面示例：https://gu.qq.com/sh600519/gp
底层接口：`https://qt.gtimg.cn/q={api_symbol}`（返回 GB18030 的 ``v_xxx="..."`` 文本）。

默认解析字段（A 股 sh/sz）：总市值、流通市值（亿元）、换手率（%）、市净率、振幅（%）、
市盈率（动态，与页面「市盈率」常见取值一致）。港股 hk 代码字段位置与 A 股不同，脚本内
单独映射（best-effort，腾讯调整协议时需同步更新下标）。

行情文本接口不含资产负债表/现金流量表衍生指标；资产负债率、流动比率等请使用
``--fundamentals``（东方财富 F10 同源接口）或单独运行 ``fetch_em_main_financial_metrics.py``。

用法：
  python fetch_qq_gu_quote_metrics.py sh600519
  python fetch_qq_gu_quote_metrics.py https://gu.qq.com/sh600519/gp
  python fetch_qq_gu_quote_metrics.py sh600519 --fundamentals
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from typing import Any

from backend.fetchers.fetch_em_main_financial_metrics import build_user_financial_snapshot
from backend.fetchers.fetch_qq_gu_daily_close import normalize_for_kline
from backend.lib.qq_finance_http import qq_finance_get_text

GTIMG_QUOTE_URL = "https://qt.gtimg.cn/q={symbol}"

# A 股 ~ 分隔字段下标（对齐 qt.gtimg.cn，以 sh600519 实测为准）
_IDX_A = {
    "换手率_百分比": 38,
    "市盈率_动态": 39,
    "振幅_百分比": 43,
    "总市值_亿元": 44,
    "流通市值_亿元": 45,
    "市净率": 46,
}

# 港股下标与 A 股不一致（以 hk00700 单次抽样为准）
_IDX_HK = {
    "市盈率_动态": 39,
    "振幅_百分比": 43,
    "总市值_亿元": 44,
    "流通市值_亿元": 45,
    "市净率": 58,
    "换手率_百分比": 59,
}


def _parse_gu_url(url: str) -> str:
    u = url.strip()
    m = re.search(r"gu\.qq\.com/([^/]+)/gp", u, re.I)
    if not m:
        return u
    return m.group(1)


def _fetch_gtimg_raw(api_symbol: str) -> str:
    url = GTIMG_QUOTE_URL.format(symbol=api_symbol)
    return qq_finance_get_text(url, response_encoding="gb18030")


def _split_payload(text: str) -> list[str]:
    m = re.search(r'="([^"]*)"', text)
    if not m:
        raise ValueError(f"无法解析行情文本（非预期格式）：{text[:120]!r}")
    return m.group(1).split("~")


def _pick_float(parts: list[str], idx: int) -> float | None:
    if idx >= len(parts):
        return None
    s = parts[idx].strip()
    if not s:
        return None
    try:
        return float(s)
    except ValueError:
        return None


def fetch_quote_metrics(symbol_or_url: str) -> dict[str, Any]:
    sym_in = _parse_gu_url(symbol_or_url)
    market, api_symbol, path_seg = normalize_for_kline(sym_in)
    raw = _fetch_gtimg_raw(api_symbol)
    parts = _split_payload(raw)
    idx = _IDX_HK if market == "hk" else _IDX_A

    name = parts[1].strip() if len(parts) > 1 else ""
    code = parts[2].strip() if len(parts) > 2 else ""

    out: dict[str, Any] = {
        "input": sym_in.strip(),
        "api_symbol": api_symbol,
        "gu_gp_url": f"https://gu.qq.com/{path_seg}/gp",
        "qt_gtimg_url": GTIMG_QUOTE_URL.format(symbol=api_symbol),
        "market": market,
        "name": name,
        "code": code,
        "总市值_亿元": _pick_float(parts, idx["总市值_亿元"]),
        "流通市值_亿元": _pick_float(parts, idx["流通市值_亿元"]),
        "换手率_百分比": _pick_float(parts, idx["换手率_百分比"]),
        "市净率": _pick_float(parts, idx["市净率"]),
        "振幅_百分比": _pick_float(parts, idx["振幅_百分比"]),
        "市盈率_动态": _pick_float(parts, idx["市盈率_动态"]),
    }
    return out


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description="gu.qq.com 同源 qt.gtimg.cn 实时市值/换手/PB/振幅/PE")
    p.add_argument(
        "symbol",
        nargs="?",
        default="sh600519",
        help="股票代码或 gu.qq.com .../gp 链接（默认 sh600519）",
    )
    p.add_argument(
        "--fundamentals",
        action="store_true",
        help="追加东财最新一期主要财务指标（资产负债率、流动比率等，仅 A 股）",
    )
    args = p.parse_args(argv)
    try:
        data = fetch_quote_metrics(args.symbol)
        if args.fundamentals:
            try:
                data["财务指标_最新报告期"] = build_user_financial_snapshot(args.symbol)
            except Exception as fe:
                data["财务指标_最新报告期_error"] = str(fe)
    except Exception as e:
        print(str(e), file=sys.stderr)
        return 1
    print(json.dumps(data, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
