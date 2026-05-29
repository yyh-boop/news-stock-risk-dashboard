#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""大模型服务：风险应对（德尔菲圆桌 + 4T 应对策略表）。"""

from __future__ import annotations

import asyncio
from typing import Any

from backend.services.risk_identification import extract_json_object
from backend.services.siliconflow_sentiment import siliconflow_chat_completion


def _pick_ft_row(x: dict[str, Any]) -> dict[str, str]:
    """统一英文字段名；兼容模型使用中文字段。"""
    return {
        "strategy_choice": str(
            x.get("strategy_choice") or x.get("策略选择") or ""
        ).strip()[:200],
        "specific_action": str(
            x.get("specific_action") or x.get("具体行动") or ""
        ).strip()[:2000],
        "owner": str(x.get("owner") or x.get("责任人") or "").strip()[:200],
        "timeline": str(x.get("timeline") or x.get("时间节点") or "").strip()[:400],
        "budget": str(x.get("budget") or x.get("预算") or "").strip()[:400],
        "residual_risk_assessment": str(
            x.get("residual_risk_assessment")
            or x.get("残余风险评估")
            or x.get("residual_risk")
            or ""
        ).strip()[:2000],
    }


def _normalize_response_json(parsed: dict[str, Any]) -> dict[str, Any]:
    raw_chat = parsed.get("chat_history")
    chat_history: list[dict[str, str]] = []
    if isinstance(raw_chat, list):
        for x in raw_chat:
            if not isinstance(x, dict):
                continue
            role = str(x.get("role") or "").strip()
            content = str(x.get("content") or "").strip()
            if role and content:
                chat_history.append({"role": role[:80], "content": content[:500]})

    raw_ft = (
        parsed.get("four_t_actions")
        or parsed.get("four_t_plan")
        or parsed.get("actions")
        or []
    )
    four_t_actions: list[dict[str, str]] = []
    if isinstance(raw_ft, list):
        for x in raw_ft:
            if not isinstance(x, dict):
                continue
            row = _pick_ft_row(x)
            if any(row.values()):
                four_t_actions.append(row)

    placeholder = {
        "strategy_choice": "（待补充）",
        "specific_action": "（请重试生成或手工完善）",
        "owner": "—",
        "timeline": "—",
        "budget": "—",
        "residual_risk_assessment": "—",
    }
    while len(four_t_actions) < 4:
        four_t_actions.append(dict(placeholder))

    return {"chat_history": chat_history, "four_t_actions": four_t_actions[:12]}


async def generate_risk_response(risk_name: str, company_info: str) -> dict[str, Any]:
    """
    针对高危风险：三部门德尔菲闭门圆桌 + 「4T」应对策略表。
    返回 chat_history 与 four_t_actions（每行含策略选择、行动、责任人、时间、预算、残余风险）。
    """
    rn = risk_name.strip()
    if not rn:
        raise ValueError("risk_name 不能为空")

    ci = company_info.strip() or "（未提供额外公司与业务上下文）"

    user_prompt = (
        f"你是一个风险管理专家系统。针对公司面临的【{rn}】，完成两步输出。\n\n"
        "【第一步】模拟内部高管闭门会议（德尔菲式简短讨论）：\n"
        "参与者：经营部门主管、舆情部门主管、战略部门主管。\n"
        "规则：进行 1～2 轮发言，每人每次发言不超过 40 字，直击痛点。\n\n"
        "【第二步】制定「4T」应对策略（必须在输出中体现）：\n"
        "- Terminate（终止）：退出该业务/活动\n"
        "- Transfer（转移）：保险、外包、对冲等转移手段\n"
        "- Treat（降低）：增加控制措施以减轻风险\n"
        "- Tolerate（承受）：在风险偏好内接受残余风险\n\n"
        "请输出若干条应对行动（建议 4～8 条），每条须从上述 4T 中选择其一作为主策略类型；"
        "可组合多条 Treat/Transfer 等，覆盖该风险的主要应对路径。\n"
        "每条必须给出完整字段（勿留空）：策略选择 | 具体行动 | 责任人 | 时间节点 | 预算 | 残余风险评估。\n\n"
        "已知公司与风险上下文：\n"
        f"{ci[:14000]}\n\n"
        "只输出一个 JSON 对象，包含两个字段：\n"
        "1) chat_history：数组，每项含 role（部门名称）、content（发言内容）。\n"
        "2) four_t_actions：数组，每项必须为对象，且仅使用下列英文键名（不得用中文键）：\n"
        '   strategy_choice, specific_action, owner, timeline, budget, residual_risk_assessment\n'
        "其中 strategy_choice 须写明英文类别并可加中文括注，例如 "
        '"Treat（降低）"、"Transfer（转移）"。\n\n'
        "除 JSON 外不要输出任何其它文字。"
    )

    messages: list[dict[str, str]] = [
        {
            "role": "system",
            "content": "你只输出合法 UTF-8 JSON；键名必须为英文 chat_history、four_t_actions；"
            "four_t_actions 内每项含 strategy_choice、specific_action、owner、timeline、"
            "budget、residual_risk_assessment。",
        },
        {"role": "user", "content": user_prompt},
    ]

    def _sync_call() -> str:
        return siliconflow_chat_completion(messages, temperature=0.35, max_tokens=6144)

    raw = await asyncio.to_thread(_sync_call)
    parsed = extract_json_object(raw)
    if not isinstance(parsed, dict):
        raise ValueError(f"模型输出无法解析为 JSON：{raw[:800]!r}")

    return _normalize_response_json(parsed)
