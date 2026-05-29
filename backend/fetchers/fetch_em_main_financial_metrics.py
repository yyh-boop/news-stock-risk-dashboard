#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
东方财富 F10「主要财务指标」快照（A 股）。

数据源与 akshare ``stock_financial_analysis_indicator_em(..., indicator="按报告期")`` 同源：
``https://datacenter.eastmoney.com/securities/api/data/get``
``type=RPT_F10_FINANCE_MAINFINADATA``，过滤条件 ``SECUCODE="600519.SH"`` / ``300750.SZ``。

用于提取资产负债率、流动比率、利息保障倍数、经营现金流、自由现金流（FCFF）、
应收账款/营收、存货周转天数、商誉/净资产等字段（均为东财披露口径，报告期见返回）。

港股不适用该接口（需单独数据源）。
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from typing import Any

import requests

from backend.fetchers.fetch_qq_gu_daily_close import normalize_for_kline

_EM_MAIN_URL = "https://datacenter.eastmoney.com/securities/api/data/get"
_PUSH2_URL = "https://push2.eastmoney.com/api/qt/stock/get"

_EM_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
        "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    ),
    "Referer": "https://quote.eastmoney.com/",
}


def _parse_gu_url(url: str) -> str:
    u = url.strip()
    m = re.search(r"gu\.qq\.com/([^/]+)/gp", u, re.I)
    if not m:
        return u
    return m.group(1)


def _proxies_off() -> dict[str, None]:
    """避免本机 HTTP 代理劫持 datacenter 域名导致超时。"""
    return {"http": None, "https": None}


def api_symbol_to_em_sec_ucode(api_symbol: str) -> str:
    s = api_symbol.strip().lower()
    if s.startswith("sh") and len(s) == 8:
        return f"{s[2:]}.SH"
    if s.startswith("sz") and len(s) == 8:
        return f"{s[2:]}.SZ"
    raise ValueError(f"无法转换为东财 SECUCODE：{api_symbol!r}（需 sh/sz + 6 位数字）")


def api_symbol_to_push2_secid(api_symbol: str) -> str:
    s = api_symbol.strip().lower()
    if s.startswith("sh") and len(s) == 8:
        return f"1.{s[2:]}"
    if s.startswith("sz") and len(s) == 8:
        return f"0.{s[2:]}"
    raise ValueError(f"无法转换为 push2 secid：{api_symbol!r}")


def _pick_float(v: Any) -> float | None:
    if v is None:
        return None
    if isinstance(v, (int, float)):
        return float(v)
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def fetch_push2_total_shares(api_symbol: str) -> float | None:
    """流通股本（股），与东财行情页一致口径（茅台等全流通时可近似总股本）。"""
    secid = api_symbol_to_push2_secid(api_symbol)
    r = requests.get(
        _PUSH2_URL,
        params={
            "secid": secid,
            "ut": "fa5fd1943c7b386f172d6893dbfba10b",
            "invt": "2",
            "fltt": "2",
            "fields": "f84,f85",
        },
        headers=_EM_HEADERS,
        timeout=(15.0, 45.0),
        proxies=_proxies_off(),
    )
    r.raise_for_status()
    data = r.json().get("data") or {}
    # f84 流通股本；f85 总股本（部分标的可用）
    total = _pick_float(data.get("f85"))
    circ = _pick_float(data.get("f84"))
    if total and total > 0:
        return total
    if circ and circ > 0:
        return circ
    return None


def fetch_main_financial_latest_row(sec_ucode: str) -> dict[str, Any]:
    params = {
        "type": "RPT_F10_FINANCE_MAINFINADATA",
        "sty": "APP_F10_MAINFINADATA",
        "quoteColumns": "",
        "filter": f'(SECUCODE="{sec_ucode}")',
        "p": "1",
        "ps": "10",
        "sr": "-1",
        "st": "REPORT_DATE",
        "source": "HSF10",
        "client": "PC",
    }
    r = requests.get(
        _EM_MAIN_URL,
        params=params,
        headers=_EM_HEADERS,
        timeout=(15.0, 55.0),
        proxies=_proxies_off(),
    )
    r.raise_for_status()
    data = r.json()
    rows = (data.get("result") or {}).get("data") or []
    if not rows:
        raise ValueError(f"东财主要财务指标为空：SECUCODE={sec_ucode}，响应片段={str(data)[:200]}")
    return rows[0]


def build_user_financial_snapshot(
    symbol_or_url: str,
    *,
    total_shares: float | None = None,
) -> dict[str, Any]:
    """解析 ``normalize_for_kline`` 支持的代码，返回最新一期主要指标（用户关心的若干项）。"""
    sym_in = _parse_gu_url(symbol_or_url)
    market, api_symbol, path_seg = normalize_for_kline(sym_in)
    if market != "a":
        raise ValueError("财务主要指标接口当前仅支持 A 股（sh/sz），港股请换数据源。")

    sec_ucode = api_symbol_to_em_sec_ucode(api_symbol)
    row = fetch_main_financial_latest_row(sec_ucode)

    shares = total_shares if total_shares is not None else fetch_push2_total_shares(api_symbol)
    mgjx = _pick_float(row.get("MGJYXJJE"))
    ocf_abs: float | None = None
    if mgjx is not None and shares is not None and shares > 0:
        ocf_abs = mgjx * shares

    snap: dict[str, Any] = {
        "input": sym_in.strip(),
        "api_symbol": api_symbol,
        "gu_gp_url": f"https://gu.qq.com/{path_seg}/gp",
        "eastmoney_sec_ucode": sec_ucode,
        "eastmoney_main_indicator_source": _EM_MAIN_URL,
        "报告期": row.get("REPORT_DATE_NAME") or row.get("REPORT_DATE"),
        "报表类型": row.get("REPORT_TYPE"),
        "货币": row.get("CURRENCY"),
        # --- 用户点名字段（东财英文字段对照见文档字符串） ---
        "资产负债率_百分比": _pick_float(row.get("ZCFZL")),
        "流动比率": _pick_float(row.get("LD")),
        "利息保障倍数": _pick_float(row.get("INTEREST_COVERAGE_RATIO")),
        "每股经营活动产生的现金流量净额": mgjx,
        "经营活动产生的现金流量净额_元": ocf_abs,
        "自由现金流_元_FCFF_FORWARD": _pick_float(row.get("FCFF_FORWARD")),
        "自由现金流_元_FCFF_BACK": _pick_float(row.get("FCFF_BACK")),
        "应收账款占营业收入比例": _pick_float(row.get("YSZKYYSR")),
        "存货周转天数": _pick_float(row.get("CHZZTS")),
        "商誉占净资产比例": _pick_float(row.get("ZYGPGMJZC")),
        "推算用总股本_股": shares,
        "notes": [
            "百分比类字段（如资产负债率）在东财接口中一般为「数值即百分比」，例如 12.12 表示 12.12%。",
            "经营活动现金流量净额 = 每股经营活动现金流量净额 × 总股本（总股本优先取 push2 f85，其次 f84）。",
            "利息保障倍数在无显著利息费用时可能为 null；商誉占比在无商誉或未披露时可能为 null。",
            "自由现金流为东财 FCFF 前向/后向口径，单季波动大，请结合报告期理解。",
        ],
    }
    return snap


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description="东财 A 股最新一期主要财务指标（MAINFINADATA）")
    p.add_argument(
        "symbol",
        nargs="?",
        default="sh600519",
        help="sh600519 / sz300750 / gu.qq.com .../gp 链接",
    )
    args = p.parse_args(argv)
    try:
        out = build_user_financial_snapshot(args.symbol)
    except Exception as e:
        print(str(e), file=sys.stderr)
        return 1
    print(json.dumps(out, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
