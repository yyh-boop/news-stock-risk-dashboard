#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""风险应对结果导出为 Excel（pandas + openpyxl）。"""

from __future__ import annotations

import re
from io import BytesIO
from typing import Any

import pandas as pd
from pydantic import BaseModel, Field


class RiskExcelExportPayload(BaseModel):
    risk_name: str = Field(..., min_length=1)
    four_t_actions: list[dict[str, Any]] = Field(default_factory=list)
    chat_history: list[dict[str, Any]] | None = None


COL_CN = [
    "策略选择",
    "具体行动",
    "责任人",
    "时间节点",
    "预算",
    "残余风险评估",
]
COL_EN = [
    "strategy_choice",
    "specific_action",
    "owner",
    "timeline",
    "budget",
    "residual_risk_assessment",
]


def build_risk_response_excel(payload: RiskExcelExportPayload) -> bytes:
    df_brief = pd.DataFrame({"字段": ["风险名称"], "内容": [payload.risk_name.strip()]})

    rows_out: list[dict[str, str]] = []
    for x in payload.four_t_actions:
        if not isinstance(x, dict):
            continue
        rows_out.append(
            {
                COL_CN[0]: str(x.get(COL_EN[0]) or x.get(COL_CN[0]) or "")[:500],
                COL_CN[1]: str(x.get(COL_EN[1]) or x.get(COL_CN[1]) or "")[:4000],
                COL_CN[2]: str(x.get(COL_EN[2]) or x.get(COL_CN[2]) or "")[:500],
                COL_CN[3]: str(x.get(COL_EN[3]) or x.get(COL_CN[3]) or "")[:500],
                COL_CN[4]: str(x.get(COL_EN[4]) or x.get(COL_CN[4]) or "")[:500],
                COL_CN[5]: str(x.get(COL_EN[5]) or x.get(COL_CN[5]) or "")[:4000],
            }
        )
    df_4t = (
        pd.DataFrame(rows_out)
        if rows_out
        else pd.DataFrame(columns=COL_CN)
    )

    chat_rows: list[dict[str, str]] = []
    for x in payload.chat_history or []:
        if not isinstance(x, dict):
            continue
        chat_rows.append(
            {
                "role": str(x.get("role") or "")[:200],
                "content": str(x.get("content") or "")[:2000],
            }
        )
    df_chat = pd.DataFrame(chat_rows) if chat_rows else pd.DataFrame(columns=["role", "content"])

    buf = BytesIO()
    with pd.ExcelWriter(buf, engine="openpyxl") as writer:
        df_brief.to_excel(writer, sheet_name="简报", index=False)
        df_4t.to_excel(writer, sheet_name="4T应对策略", index=False)
        if len(df_chat.index) > 0:
            df_chat.to_excel(writer, sheet_name="圆桌发言", index=False)
    buf.seek(0)
    return buf.getvalue()


def safe_download_filename(risk_name: str) -> str:
    base = re.sub(r"[^\w\u4e00-\u9fff\-]+", "_", risk_name.strip())[:60].strip("_")
    return f"risk_response_{base or 'export'}.xlsx"
