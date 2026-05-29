#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
基于硅基流动大模型的 SWOT + 风险识别：聚合行情金额指标、财务快照与新闻标题，
输出 SWOT 四象限摘要，并对财务风险 / 市场风险 / 舆情风险各识别 2～3 条。
"""

from __future__ import annotations

import json
import math
import re
from typing import Any

COMPANY_PROFILES: dict[str, dict[str, str]] = {
    "hk00700": {
        "name": "腾讯控股",
        "name_en": "Tencent Holdings",
        "sector": "互联网与游戏、广告、金融科技、云服务与 AI",
        "market": "港交所",
        "focus": (
            "游戏版号与内容监管、广告与宏观消费、微信/QQ 生态与小程序、"
            "云与 AI 资本开支、投资组合（含联营）公允价值波动、"
            "港股流动性与南向资金、反垄断与数据合规、竞争格局（字节/阿里等）"
        ),
    },
}


def _company_context(symbol: str) -> str:
    sym = symbol.strip().lower()
    profile = COMPANY_PROFILES.get(sym)
    if not profile:
        return ""
    return (
        f"标的为 {profile['name']}（{profile['name_en']}），行业 {profile['sector']}，"
        f"上市地 {profile['market']}。分析请特别聚焦：{profile['focus']}。"
    )


def _calc_market_risk_metrics(closes: list[float]) -> dict[str, Any]:
    if len(closes) < 2:
        return {}
    returns: list[float] = []
    for i in range(1, len(closes)):
        prev = closes[i - 1]
        if prev not in (None, 0):
            returns.append(closes[i] / prev - 1.0)
    if not returns:
        return {}
    mean_r = sum(returns) / len(returns)
    variance = sum((r - mean_r) ** 2 for r in returns) / len(returns)
    vol_pct = math.sqrt(variance) * math.sqrt(252) * 100.0

    peak = closes[0]
    max_dd = 0.0
    for c in closes:
        if c > peak:
            peak = c
        if peak:
            dd = c / peak - 1.0
            if dd < max_dd:
                max_dd = dd

    return {
        "daily_returns_count": len(returns),
        "approx_annualized_volatility_pct": round(vol_pct, 2),
        "max_drawdown_pct": round(max_dd * 100.0, 2),
        "mean_daily_return_pct": round(mean_r * 100.0, 4),
    }

from backend.fetchers.fetch_em_main_financial_metrics import build_user_financial_snapshot
from backend.fetchers.fetch_qq_gu_daily_close import fetch_daily_closes
from backend.fetchers.fetch_qq_gu_industry_news import fetch_qq_gu_industry_news
from backend.fetchers.fetch_qq_gu_news import fetch_qq_gu_stock_news
from backend.fetchers.fetch_qq_gu_quote_metrics import fetch_quote_metrics
from backend.services.siliconflow_sentiment import enrich_news_payload, siliconflow_chat_completion, strip_reasoning_noise


def _summarize_kline(kline_payload: dict[str, Any]) -> dict[str, Any]:
    items = kline_payload.get("items") or []
    err = kline_payload.get("error")
    if err:
        return {"error": err, "bars": len(items)}
    if not items:
        return {"bars": 0, "note": "无 K 线数据"}
    last = items[-1]
    first = items[0]
    closes: list[float] = []
    for x in items:
        c = x.get("close")
        if c is not None:
            try:
                closes.append(float(c))
            except (TypeError, ValueError):
                pass
    lo = min(closes) if closes else None
    hi = max(closes) if closes else None
    last_c = closes[-1] if closes else None
    first_c = closes[0] if closes else None
    chg_pct: float | None = None
    if last_c is not None and first_c not in (None, 0):
        chg_pct = (last_c / first_c - 1.0) * 100.0
    out: dict[str, Any] = {
        "bars": len(items),
        "window_note": kline_payload.get("note"),
        "first_date": first.get("date"),
        "last_date": last.get("date"),
        "last_close": last_c,
        "period_low": lo,
        "period_high": hi,
        "approx_window_return_pct": chg_pct,
        "last_volume": last.get("volume"),
    }
    metrics = _calc_market_risk_metrics(closes)
    if metrics:
        out["market_risk_metrics"] = metrics
    return out


def _trim_news(payload: dict[str, Any], limit: int = 32) -> list[dict[str, Any]]:
    items = payload.get("items") or []
    out: list[dict[str, Any]] = []
    for it in items[:limit]:
        out.append(
            {
                "title": str(it.get("title") or "")[:600],
                "sentiment": it.get("sentiment"),
                "pub_time": it.get("pub_time"),
            }
        )
    return out


def gather_risk_input_bundle(
    symbol: str,
    *,
    days: int,
    news_per_day: int,
    industry_pt_code: str | None,
    news_max_pages: int = 12,
) -> dict[str, Any]:
    sym = symbol.strip()
    quote = fetch_quote_metrics(sym)
    kline = fetch_daily_closes(sym, calendar_days=days)

    fundamentals: dict[str, Any] | None = None
    fundamentals_error: str | None = None
    try:
        fundamentals = build_user_financial_snapshot(sym)
    except Exception as e:
        fundamentals_error = str(e)

    stock = fetch_qq_gu_stock_news(
        sym,
        limit=50,
        within_calendar_days=days,
        max_per_calendar_day=news_per_day,
        max_pages=news_max_pages,
    )
    industry = fetch_qq_gu_industry_news(
        sym,
        limit=50,
        pt_code=industry_pt_code.strip() if industry_pt_code else None,
        within_calendar_days=days,
        max_per_calendar_day=news_per_day,
        max_pages=news_max_pages,
    )

    enrich_news_payload(stock)
    enrich_news_payload(industry)

    return {
        "symbol_input": sym,
        "quote_metrics": quote,
        "fundamentals": fundamentals,
        "fundamentals_error": fundamentals_error,
        "kline_summary": _summarize_kline(kline),
        "stock_news": _trim_news(stock, 36),
        "industry_news": _trim_news(industry, 36),
        "stock_news_meta": {
            "error": stock.get("error"),
            "sentiment_error": stock.get("sentiment_error"),
            "sentiment_skipped": stock.get("sentiment_skipped"),
        },
        "industry_news_meta": {
            "error": industry.get("error"),
            "sentiment_error": industry.get("sentiment_error"),
            "sentiment_skipped": industry.get("sentiment_skipped"),
        },
    }


def extract_json_object(text: str) -> dict[str, Any] | None:
    """从模型输出中截取首个平衡花括号 JSON 对象。"""
    t = strip_reasoning_noise(text)
    fence = re.search(r"```(?:json)?\s*(\{[\s\S]*)\s*```", t)
    if fence:
        cand = fence.group(1).strip()
        try:
            depth = 0
            for i, ch in enumerate(cand):
                if ch == "{":
                    depth += 1
                elif ch == "}":
                    depth -= 1
                    if depth == 0:
                        return json.loads(cand[: i + 1])
        except json.JSONDecodeError:
            pass
    start = t.find("{")
    if start < 0:
        return None
    depth = 0
    for i in range(start, len(t)):
        if t[i] == "{":
            depth += 1
        elif t[i] == "}":
            depth -= 1
            if depth == 0:
                chunk = t[start : i + 1]
                try:
                    return json.loads(chunk)
                except json.JSONDecodeError:
                    return None
    return None


def _ensure_str_list(x: Any, max_items: int = 6) -> list[str]:
    if not isinstance(x, list):
        return []
    out: list[str] = []
    for it in x[:max_items]:
        if isinstance(it, str) and it.strip():
            out.append(it.strip()[:800])
        elif isinstance(it, dict):
            title = str(it.get("title") or it.get("要点") or "").strip()
            if title:
                out.append(title[:800])
    return out


def _normalize_risk_items(x: Any, *, hi: int = 3) -> list[dict[str, str]]:
    if not isinstance(x, list):
        return []
    out: list[dict[str, str]] = []
    for it in x:
        if isinstance(it, dict):
            title = str(it.get("title") or it.get("标题") or "").strip()
            desc = str(
                it.get("description")
                or it.get("描述")
                or it.get("basis")
                or it.get("证据或触发因素")
                or ""
            ).strip()
            swot = str(
                it.get("swot映射") or it.get("swot关联") or it.get("swot") or ""
            ).strip()
            if title or desc:
                row = {
                    "title": (title or "（未命名风险）")[:300],
                    "description": desc[:2000],
                }
                if swot:
                    row["swot"] = swot[:80]
                out.append(row)
        elif isinstance(it, str) and it.strip():
            out.append({"title": it.strip()[:300], "description": ""})
        if len(out) >= hi:
            break
    return out[:hi]


def normalize_analysis(raw: dict[str, Any]) -> dict[str, Any]:
    sw = raw.get("swot") or raw.get("SWOT") or {}
    if not isinstance(sw, dict):
        sw = {}
    risks_block = raw.get("risks") or raw.get("风险") or {}
    if not isinstance(risks_block, dict):
        risks_block = {}

    fin = risks_block.get("财务风险") or risks_block.get("financial") or []
    mkt = risks_block.get("市场风险") or risks_block.get("market") or []
    pub = risks_block.get("舆情风险") or risks_block.get("舆情") or []

    return {
        "swot": {
            "优势": _ensure_str_list(sw.get("优势") or sw.get("strengths")),
            "劣势": _ensure_str_list(sw.get("劣势") or sw.get("weaknesses")),
            "机会": _ensure_str_list(sw.get("机会") or sw.get("opportunities")),
            "威胁": _ensure_str_list(sw.get("威胁") or sw.get("threats")),
        },
        "risks": {
            "财务风险": _normalize_risk_items(fin),
            "市场风险": _normalize_risk_items(mkt),
            "舆情风险": _normalize_risk_items(pub),
        },
    }


def build_llm_messages(bundle: dict[str, Any]) -> list[dict[str, str]]:
    payload_json = json.dumps(bundle, ensure_ascii=False, indent=2)
    sym = str(bundle.get("symbol_input") or "").strip()
    company_ctx = _company_context(sym)
    ctx_block = f"{company_ctx}\n\n" if company_ctx else ""
    user = (
        "你是一名上市公司风险管理顾问，专注市场风险识别与评估。"
        f"{ctx_block}"
        "下面 JSON 包含：实时行情金额指标（总市值、换手、估值等）、"
        "最新一期财务快照（可能缺失）、最近窗口 K 线摘要（含 market_risk_metrics：年化波动率、最大回撤等）、"
        "个股与行业新闻标题（含情感标签 positive/negative/neutral）。\n\n"
        "请先基于 SWOT 框架做结构化归纳，再结合 SWOT 结论分别识别：\n"
        "- 财务风险：偿债、盈利质量、现金流、杠杆、营运资本等；\n"
        "- 市场风险：估值、波动、流动性、Beta/窗口涨跌隐含的风险等（缺少 Beta 时请据已有字段合理推断，勿编造数值）；\n"
        "- 舆情风险：媒体报道与情感的负面聚集、政策监管传言、声誉事件等。\n\n"
        "硬性要求：每一类「财务风险 / 市场风险 / 舆情风险」输出 **2～3 条**，每条包含 "
        "title、description（简述触发因素或传导路径）、swot（标明主要关联 SWOT 要素之一：优势/劣势/机会/威胁）。\n"
        "若某类数据严重不足，仍需给出 2～3 条但须在 description 中说明不确定性。\n\n"
        "仅输出 **一个 JSON 对象**，不要 Markdown，不要前后解释，字段如下：\n"
        "{\n"
        '  "swot": {\n'
        '    "优势": ["..."],\n'
        '    "劣势": ["..."],\n'
        '    "机会": ["..."],\n'
        '    "威胁": ["..."]\n'
        "  },\n"
        '  "risks": {\n'
        '    "财务风险": [{"title":"...","description":"...","swot":"劣势"}, ...],\n'
        '    "市场风险": [...],\n'
        '    "舆情风险": [...]\n'
        "  }\n"
        "}\n\n"
        "输入数据：\n"
        f"{payload_json}"
    )
    return [
        {
            "role": "system",
            "content": "你只输出合法 UTF-8 JSON 对象，键名与用户需求一致，字符串使用中文。",
        },
        {"role": "user", "content": user},
    ]


def run_swot_risk_identification(bundle: dict[str, Any]) -> dict[str, Any]:
    messages = build_llm_messages(bundle)
    raw_text = siliconflow_chat_completion(messages, temperature=0.2, max_tokens=8192)
    parsed = extract_json_object(raw_text)
    if not isinstance(parsed, dict):
        raise ValueError(f"模型返回无法解析为 JSON 对象：{raw_text[:800]!r}")
    normalized = normalize_analysis(parsed)
    return {
        "analysis": normalized,
        "raw_model_text_preview": raw_text[:1200],
    }


def run_identification_pipeline(
    symbol: str,
    *,
    days: int,
    news_per_day: int,
    industry_pt_code: str | None,
) -> dict[str, Any]:
    bundle = gather_risk_input_bundle(
        symbol,
        days=days,
        news_per_day=news_per_day,
        industry_pt_code=industry_pt_code,
    )
    llm_out = run_swot_risk_identification(bundle)
    return {
        "symbol": bundle["symbol_input"],
        "input_bundle_meta": {
            "quote_name": (bundle.get("quote_metrics") or {}).get("name"),
            "fundamentals_error": bundle.get("fundamentals_error"),
            "kline_bars": (bundle.get("kline_summary") or {}).get("bars"),
            "stock_news_count": len(bundle.get("stock_news") or []),
            "industry_news_count": len(bundle.get("industry_news") or []),
        },
        "analysis": llm_out["analysis"],
        "raw_model_text_preview": llm_out["raw_model_text_preview"],
    }
