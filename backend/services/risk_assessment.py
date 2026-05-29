#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
风险矩阵评估：接收「风险识别」产出的 analysis JSON，由模型为每条风险打发生概率(1–5)、发生影响(1–5)，
风险值 = 概率 × 影响。
"""

from __future__ import annotations

import json
from typing import Any

from backend.services.risk_identification import extract_json_object
from backend.services.siliconflow_sentiment import _model_id, siliconflow_chat_completion


def _flatten_risks(analysis: dict[str, Any]) -> list[dict[str, Any]]:
    risks = analysis.get("risks") or {}
    prefix = {"财务风险": "FIN", "市场风险": "MKT", "舆情风险": "OPR"}
    out: list[dict[str, Any]] = []
    for cat, pref in prefix.items():
        rows = risks.get(cat)
        if not isinstance(rows, list):
            continue
        for i, row in enumerate(rows):
            if not isinstance(row, dict):
                continue
            rid = f"{pref}_{i + 1}"
            out.append(
                {
                    "id": rid,
                    "category": cat,
                    "title": str(row.get("title") or "")[:400],
                    "description": str(row.get("description") or "")[:1200],
                    "swot": str(row.get("swot") or "")[:120],
                }
            )
    return out


def _clamp_pi(v: Any) -> int:
    try:
        n = int(round(float(v)))
    except (TypeError, ValueError):
        return 3
    return max(1, min(5, n))


def run_risk_matrix_assessment(
    *,
    symbol: str,
    analysis: dict[str, Any],
) -> dict[str, Any]:
    base_rows = _flatten_risks(analysis)
    if not base_rows:
        raise ValueError("识别结果中没有任何风险条目，请先完成风险识别。")

    payload_in = {
        "symbol": symbol.strip(),
        "risks_to_score": base_rows,
        "scale_hint": "发生概率与发生影响均为 1–5 的整数，1 最低、5 最高。",
    }
    payload_txt = json.dumps(payload_in, ensure_ascii=False, indent=2)

    user_msg = (
        "你是企业风险管理专家。下面每条风险已有标题与描述，请为其评估「发生概率」「发生影响」。\n"
        "规则：\n"
        "- 概率、影响均为整数 1～5；\n"
        "- 风险值 risk_value = probability * impact（请你算出整数）；\n"
        "- 依据条目表述与常识推断，不要编造与条目无关的重大事实；\n"
        "- 必须为每一条给出 rationale（一句话说明打分依据）。\n\n"
        "只输出一个 JSON 对象，格式如下（items 长度与输入 risks_to_score 一致，且 id 必须对应）：\n"
        '{"items":[{"id":"FIN_1","probability":3,"impact":4,"rationale":"..."}, ...]}\n\n'
        f"输入：\n{payload_txt}"
    )
    messages = [
        {
            "role": "system",
            "content": "你只输出合法 UTF-8 JSON 对象，键名为英文 id/probability/impact/rationale/items。",
        },
        {"role": "user", "content": user_msg},
    ]
    raw = siliconflow_chat_completion(messages, temperature=0.15, max_tokens=8192)
    parsed = extract_json_object(raw)
    if not isinstance(parsed, dict):
        raise ValueError(f"模型输出无法解析为 JSON：{raw[:600]!r}")

    scored_list = parsed.get("items")
    if not isinstance(scored_list, list):
        raise ValueError("模型 JSON 缺少 items 数组")

    by_id: dict[str, dict[str, Any]] = {}
    for x in scored_list:
        if isinstance(x, dict) and x.get("id"):
            by_id[str(x["id"])] = x

    merged: list[dict[str, Any]] = []
    for row in base_rows:
        rid = row["id"]
        sc = by_id.get(rid, {})
        p = _clamp_pi(sc.get("probability"))
        imp = _clamp_pi(sc.get("impact"))
        rationale = str(sc.get("rationale") or sc.get("说明") or "").strip()[:800]
        merged.append(
            {
                **row,
                "probability": p,
                "impact": imp,
                "risk_value": p * imp,
                "rationale": rationale or "（模型未给出依据）",
            }
        )

    return {
        "symbol": symbol.strip(),
        "items": merged,
        "model": _model_id(),
    }
