#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""本地 API：供前端拉取 K 线 JSON，避免浏览器直连腾讯接口的跨域问题。

新闻情感：配置 ``SILICONFLOW_API_KEY``（可在项目目录 ``.env`` 中设置，见 ``.env.example``）
后，拉取个股/行业新闻会为每条标题调用硅基流动 ``Qwen/Qwen3-8B``（可通过 ``SILICONFLOW_MODEL`` 覆盖）
打标 ``sentiment``：positive / negative / neutral。
"""

from __future__ import annotations

from pathlib import Path

from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parent.parent / ".env")

import json
import os
from urllib.parse import quote

import requests
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from pydantic import BaseModel, Field

from backend.fetchers.fetch_em_main_financial_metrics import build_user_financial_snapshot
from backend.fetchers.fetch_qq_gu_daily_close import fetch_daily_closes
from backend.fetchers.fetch_qq_gu_industry_news import fetch_qq_gu_industry_news
from backend.fetchers.fetch_qq_gu_news import fetch_qq_gu_stock_news
from backend.fetchers.fetch_qq_gu_quote_metrics import fetch_quote_metrics
from backend.services.ai_service import generate_risk_response
from backend.lib.news_events_builder import build_news_events
from backend.services.risk_assessment import run_risk_matrix_assessment
from backend.services.risk_identification import run_identification_pipeline
from backend.services.risk_response_export import (
    RiskExcelExportPayload,
    build_risk_response_excel,
    safe_download_filename,
)
from backend.services.siliconflow_sentiment import enrich_news_payload

app = FastAPI(title="QQ Kline proxy", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/kline")
def api_kline(
    symbol: str = Query(..., min_length=1, description="如 sh600519、300006、hk00700"),
    days: int = Query(30, ge=1, le=3650, description="自然日窗口，与 fetch_daily_closes 一致"),
    include_news_events: bool = Query(
        True,
        description="是否在响应中附带 news_events（合并个股+行业新闻，与 K 线日期对齐）",
    ),
    news_per_day: int = Query(2, ge=1, le=10, description="拉新闻时的每日上限（与新闻模块一致）"),
    news_max_pages: int = Query(30, ge=1, le=100),
    industry_pt_code: str | None = Query(
        None,
        description="行业新闻 ptCode（港股等可选）",
    ),
    news_with_sentiment: bool = Query(
        True,
        description="合并前是否为新闻打情感标（需 SILICONFLOW_API_KEY）",
    ),
):
    try:
        data = fetch_daily_closes(symbol.strip(), calendar_days=days)
        if not include_news_events or data.get("error"):
            data.setdefault("news_events", [])
            return data

        mpcm = news_per_day
        stock: dict = {}
        industry: dict = {}
        notes: list[str] = []

        try:
            stock = fetch_qq_gu_stock_news(
                symbol.strip(),
                limit=50,
                within_calendar_days=days,
                max_per_calendar_day=mpcm,
                max_pages=news_max_pages,
            )
            if news_with_sentiment and not stock.get("error"):
                enrich_news_payload(stock)
        except Exception as e:
            notes.append(f"个股新闻未并入标点: {e!s}")
            stock = {"items": []}

        try:
            industry = fetch_qq_gu_industry_news(
                symbol.strip(),
                limit=50,
                pt_code=industry_pt_code.strip() if industry_pt_code else None,
                within_calendar_days=days,
                max_per_calendar_day=mpcm,
                max_pages=news_max_pages,
            )
            if news_with_sentiment and not industry.get("error"):
                enrich_news_payload(industry)
        except Exception as e:
            notes.append(f"行业新闻未并入标点: {e!s}")
            industry = {"items": []}

        data["news_events"] = build_news_events(
            data.get("items") or [],
            stock.get("items"),
            industry.get("items"),
            max_per_day=min(20, max(12, mpcm * 4)),
        )
        if notes:
            prev = data.get("note")
            extra = " ".join(notes)
            data["note"] = f"{prev} {extra}".strip() if prev else extra
        return data
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e


@app.get("/api/news/stock")
def api_news_stock(
    symbol: str = Query(..., min_length=1),
    limit: int = Query(50, ge=1, le=50, description="仅在不按日历日模式时使用"),
    within_days: int | None = Query(
        None,
        ge=1,
        le=3650,
        description="自然日窗口；与 K 线 days 一致时对齐；不传则只拉首页并按 limit 截断",
    ),
    per_day_max: int | None = Query(
        2,
        ge=1,
        le=10,
        description="与 within_days 同时生效：每天至多保留几条（按日历日）",
    ),
    max_pages: int = Query(30, ge=1, le=100),
    with_sentiment: bool = Query(
        True,
        description="是否调用硅基流动对标题做情感；需 SILICONFLOW_API_KEY",
    ),
):
    try:
        mpcm = per_day_max if within_days is not None else None
        data = fetch_qq_gu_stock_news(
            symbol.strip(),
            limit=limit,
            within_calendar_days=within_days,
            max_per_calendar_day=mpcm,
            max_pages=max_pages,
        )
        if with_sentiment:
            enrich_news_payload(data)
        return data
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    except (
        requests.RequestException,
        RuntimeError,
        json.JSONDecodeError,
        OSError,
    ) as e:
        raise HTTPException(status_code=502, detail=str(e)) from e


@app.get("/api/news/industry")
def api_news_industry(
    symbol: str = Query(..., min_length=1),
    limit: int = Query(50, ge=1, le=50),
    within_days: int | None = Query(None, ge=1, le=3650),
    per_day_max: int | None = Query(2, ge=1, le=10),
    pt_code: str | None = Query(
        None,
        description="可选，手动指定 ptCode（港股等无法解析 HyNews 时使用）",
    ),
    max_pages: int = Query(30, ge=1, le=100),
    with_sentiment: bool = Query(True, description="是否调用硅基流动对标题做情感"),
):
    try:
        mpcm = per_day_max if within_days is not None else None
        data = fetch_qq_gu_industry_news(
            symbol.strip(),
            limit=limit,
            pt_code=pt_code.strip() if pt_code else None,
            within_calendar_days=within_days,
            max_per_calendar_day=mpcm,
            max_pages=max_pages,
        )
        if with_sentiment:
            enrich_news_payload(data)
        return data
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    except (
        requests.RequestException,
        RuntimeError,
        json.JSONDecodeError,
        OSError,
    ) as e:
        raise HTTPException(status_code=502, detail=str(e)) from e


@app.get("/api/quote-metrics")
def api_quote_metrics(symbol: str = Query(..., min_length=1, description="sh600519 / sz300006 / hk00700 等")):
    """腾讯 qt.gtimg.cn 实时行情衍生指标（总市值、换手、PB、振幅、PE 等）。"""
    try:
        return fetch_quote_metrics(symbol.strip())
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    except Exception as e:
        raise HTTPException(status_code=502, detail=str(e)) from e


@app.get("/api/fundamentals")
def api_fundamentals(symbol: str = Query(..., min_length=1, description="仅 A 股 sh/sz")):
    """东方财富 F10 主要财务指标最新一期快照。"""
    try:
        return build_user_financial_snapshot(symbol.strip())
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    except Exception as e:
        raise HTTPException(status_code=502, detail=str(e)) from e


class RiskIdentifyRequest(BaseModel):
    symbol: str = Field(..., min_length=1)
    days: int = Field(default=30, ge=1, le=3650)
    news_per_day: int = Field(default=3, ge=1, le=10)
    industry_pt_code: str | None = None


class RiskAssessmentRequest(BaseModel):
    symbol: str = Field(..., min_length=1)
    analysis: dict = Field(..., description="风险识别返回的 analysis 节点")


class RiskDelphiRequest(BaseModel):
    risk_name: str = Field(..., min_length=1)
    company_info: str = Field(default="", max_length=16000)


def _risk_response_excel_http_response(body: RiskExcelExportPayload) -> Response:
    data = build_risk_response_excel(body)
    fname = safe_download_filename(body.risk_name)
    ascii_fallback = "risk_response_export.xlsx"
    cd = (
        f'attachment; filename="{ascii_fallback}"; '
        f"filename*=UTF-8''{quote(fname, safe='')}"
    )
    return Response(
        content=data,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": cd},
    )


@app.post("/api/risk-identification")
def api_risk_identification(body: RiskIdentifyRequest):
    """聚合行情 / 财务 / 新闻，经硅基流动模型做 SWOT 与三类风险识别。"""
    try:
        return run_identification_pipeline(
            body.symbol.strip(),
            days=body.days,
            news_per_day=body.news_per_day,
            industry_pt_code=body.industry_pt_code.strip() if body.industry_pt_code else None,
        )
    except ValueError as e:
        msg = str(e)
        if "SILICONFLOW_API_KEY" in msg:
            raise HTTPException(status_code=503, detail=msg) from e
        raise HTTPException(status_code=400, detail=msg) from e
    except Exception as e:
        raise HTTPException(status_code=502, detail=str(e)) from e


@app.post("/api/risk-assessment")
def api_risk_assessment(body: RiskAssessmentRequest):
    """根据「风险识别」的 analysis，由模型为每条风险打概率/影响并给出风险矩阵分值。"""
    try:
        return run_risk_matrix_assessment(symbol=body.symbol.strip(), analysis=body.analysis)
    except ValueError as e:
        msg = str(e)
        if "SILICONFLOW_API_KEY" in msg:
            raise HTTPException(status_code=503, detail=msg) from e
        raise HTTPException(status_code=400, detail=msg) from e
    except Exception as e:
        raise HTTPException(status_code=502, detail=str(e)) from e


@app.post("/api/risk-response/delphi")
async def api_risk_response_delphi(body: RiskDelphiRequest):
    """高危风险：德尔菲圆桌 + 4T（Terminate/Transfer/Treat/Tolerate）应对表。"""
    try:
        return await generate_risk_response(
            body.risk_name.strip(),
            body.company_info.strip(),
        )
    except ValueError as e:
        msg = str(e)
        if "SILICONFLOW_API_KEY" in msg:
            raise HTTPException(status_code=503, detail=msg) from e
        raise HTTPException(status_code=400, detail=msg) from e
    except Exception as e:
        raise HTTPException(status_code=502, detail=str(e)) from e


@app.post("/api/risk-response/export-excel")
def api_risk_response_export_excel(body: RiskExcelExportPayload):
    """导出应对简报 Excel（POST + JSON body，适合较长正文）。"""
    try:
        return _risk_response_excel_http_response(body)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e)) from e


@app.get("/api/risk-response/export-excel")
def api_risk_response_export_excel_get(
    risk_name: str = Query(..., min_length=1),
    four_t_actions: str = Query(
        ...,
        description="JSON 数组：每项含 strategy_choice, specific_action, owner, timeline, budget, residual_risk_assessment",
    ),
    chat_history: str | None = Query(
        None,
        description='可选：chat_history 的 JSON 数组字符串',
    ),
):
    """同 POST 导出；GET 便于试链，复杂正文建议 POST。"""
    try:
        ft_raw = json.loads(four_t_actions)
        if not isinstance(ft_raw, list):
            raise ValueError("four_t_actions 须为 JSON 数组")
        chats: list | None = None
        if chat_history is not None and chat_history.strip():
            chats_raw = json.loads(chat_history)
            if not isinstance(chats_raw, list):
                raise ValueError("chat_history 须为 JSON 数组")
            chats = chats_raw
        body = RiskExcelExportPayload(
            risk_name=risk_name.strip(),
            four_t_actions=ft_raw,
            chat_history=chats,
        )
        return _risk_response_excel_http_response(body)
    except json.JSONDecodeError as e:
        raise HTTPException(status_code=400, detail=f"JSON 解析失败: {e}") from e
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e)) from e


def main() -> None:
    import uvicorn

    # 与 vite.config.ts 中代理默认一致；被占用时可设置环境变量 KLINE_API_PORT
    port = int(os.environ.get("KLINE_API_PORT", "8766"))

    uvicorn.run(
        "api_server:app",
        host="127.0.0.1",
        port=port,
        reload=False,
    )


if __name__ == "__main__":
    main()
