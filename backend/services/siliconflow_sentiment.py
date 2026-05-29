#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
硅基流动 OpenAI 兼容接口：对新闻标题批量做三分类情感（利好 / 利空 / 中性）。

环境变量：
- ``SILICONFLOW_API_KEY``：必填才会调用；未配置时由上层跳过并标注 ``sentiment_skipped``。
  推荐在项目目录 ``.env`` 中配置（``api_server`` 启动时会 ``load_dotenv``）。
- ``SILICONFLOW_BASE_URL``：默认 ``https://api.siliconflow.cn/v1``。
- ``SILICONFLOW_MODEL``：默认 ``Qwen/Qwen3-8B``。
- ``SILICONFLOW_NO_PROXY``：设为 ``1`` / ``true`` / ``yes`` 时，**不走**系统/环境 HTTP(S) 代理直连硅基流动，
  可缓解 ``ProxyError`` / ``RemoteDisconnected``（与腾讯 K 线的 ``FETCH_QQ_KLINE_NO_PROXY`` 同理）。
"""

from __future__ import annotations

import json
import os
import re
import time
from typing import Any, Dict, List

import httpx
import requests

_CHAT_PATH = "/chat/completions"
_DEFAULT_BASE = "https://api.siliconflow.cn/v1"
_DEFAULT_MODEL = "Qwen/Qwen3-8B"
_CHUNK = 12
_TIMEOUT = 120.0
_RETRIES = 4
_BACKOFF = 0.5


def _no_proxy() -> bool:
    return os.environ.get("SILICONFLOW_NO_PROXY", "").strip().lower() in (
        "1",
        "true",
        "yes",
    )


def _post_chat(payload: dict, api_key: str) -> dict:
    """POST chat/completions：支持禁用代理、requests 重试与 httpx 兜底。"""
    url = _chat_url()
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }
    no_proxy = _no_proxy()
    proxies = {"http": None, "https": None} if no_proxy else None
    last_exc: BaseException | None = None

    for attempt in range(_RETRIES):
        try:
            r = requests.post(
                url,
                headers=headers,
                json=payload,
                timeout=_TIMEOUT,
                proxies=proxies,
            )
            r.raise_for_status()
            return r.json()
        except (
            requests.exceptions.ProxyError,
            requests.exceptions.SSLError,
            requests.exceptions.ConnectionError,
            requests.exceptions.Timeout,
            requests.exceptions.ChunkedEncodingError,
        ) as e:
            last_exc = e
            if attempt + 1 < _RETRIES:
                time.sleep(_BACKOFF * (2**attempt))
        except requests.exceptions.RequestException as e:
            last_exc = e
            raise

    try:
        with httpx.Client(
            verify=True,
            http2=False,
            headers=dict(headers),
            timeout=httpx.Timeout(30.0, read=120.0),
            limits=httpx.Limits(max_keepalive_connections=0, max_connections=4),
            follow_redirects=True,
            trust_env=not no_proxy,
        ) as client:
            r = client.post(url, json=payload)
            r.raise_for_status()
            return r.json()
    except Exception as e:
        if last_exc is not None:
            raise RuntimeError(
                f"硅基流动 chat 多次重试后仍失败（最后尝试 httpx）：{e!s}；"
                f"此前 requests 错误：{last_exc!s}。"
                f"若出现 ProxyError，可在 .env 设 SILICONFLOW_NO_PROXY=1 直连。"
            ) from e
        raise


def _chat_url() -> str:
    base = os.environ.get("SILICONFLOW_BASE_URL", _DEFAULT_BASE).rstrip("/")
    return f"{base}{_CHAT_PATH}"


def _model_id() -> str:
    return os.environ.get("SILICONFLOW_MODEL", _DEFAULT_MODEL).strip() or _DEFAULT_MODEL


def _strip_think(text: str) -> str:
    return re.sub(r"<think>[\s\S]*?</think>", "", text, flags=re.IGNORECASE).strip()


def strip_reasoning_noise(text: str) -> str:
    """去掉模型推理标签后再解析 JSON。"""
    return _strip_think(text)


def _extract_json_array(text: str) -> List[Any] | None:
    text = _strip_think(text)
    m = re.search(r"```(?:json)?\s*(\[[\s\S]*?\])\s*```", text)
    if m:
        try:
            return json.loads(m.group(1))
        except json.JSONDecodeError:
            pass
    i = text.find("[")
    j = text.rfind("]")
    if i >= 0 and j > i:
        try:
            return json.loads(text[i : j + 1])
        except json.JSONDecodeError:
            pass
    return None


def _normalize_label(x: Any) -> str:
    if x is None:
        return "neutral"
    s = str(x).strip().lower()
    if s in ("positive", "pos", "利好", "正面"):
        return "positive"
    if s in ("negative", "neg", "利空", "负面"):
        return "negative"
    if s in ("neutral", "neu", "中性"):
        return "neutral"
    return "neutral"


def classify_titles_sentiment(titles: List[str]) -> List[str]:
    """与 titles 等长；无 key 或未配置 API 时返回全 neutral。"""
    api_key = os.environ.get("SILICONFLOW_API_KEY", "").strip()
    if not api_key or not titles:
        return ["neutral"] * len(titles)

    out: List[str] = []
    for start in range(0, len(titles), _CHUNK):
        chunk = titles[start : start + _CHUNK]
        labels = _classify_chunk(chunk, api_key)
        if len(labels) != len(chunk):
            labels = (labels + ["neutral"] * len(chunk))[: len(chunk)]
        for lb in labels:
            out.append(_normalize_label(lb))
    return out[: len(titles)]


def _classify_chunk(titles: List[str], api_key: str) -> List[str]:
    body_lines = []
    for i, t in enumerate(titles):
        safe = (t or "").replace("\n", " ").strip()[:800]
        body_lines.append(f"{i}. {safe}")
    block = "\n".join(body_lines)
    user_msg = (
        "你是财经新闻情感分析助手。请站在「对标的上市公司短期股价」角度，"
        "判断每条标题的情感倾向。\n\n"
        "规则：\n"
        "- positive：明显利好、业绩超预期、订单大增、获重大合同、政策红利等；\n"
        "- negative：明显利空、业绩暴雷、调查处罚、大厂减持、核心业务受损等；\n"
        "- neutral：纯事实报道、行业泛泛信息、影响不明或多空交织。\n\n"
        f"共 {len(titles)} 条标题（编号 0..{len(titles)-1}，顺序不可打乱）：\n"
        f"{block}\n\n"
        "请只输出一个 JSON 数组，长度与条数相同，"
        '每项字符串必须是 "positive"、"negative"、"neutral" 之一，不要输出其它文字。'
    )
    payload = {
        "model": _model_id(),
        "messages": [
            {
                "role": "system",
                "content": "你只输出合法 JSON 数组，元素为 positive、negative、neutral 英文字符串。",
            },
            {"role": "user", "content": user_msg},
        ],
        "temperature": 0.1,
        "max_tokens": 2048,
    }
    data = _post_chat(payload, api_key)
    choice = (data.get("choices") or [{}])[0]
    msg = (choice.get("message") or {}).get("content") or ""
    arr = _extract_json_array(msg)
    if not isinstance(arr, list):
        return ["neutral"] * len(titles)
    raw: List[str] = []
    for x in arr:
        raw.append(_normalize_label(x))
    if len(raw) < len(titles):
        raw.extend(["neutral"] * (len(titles) - len(raw)))
    return raw[: len(titles)]


def siliconflow_chat_completion(
    messages: List[Dict[str, str]],
    *,
    temperature: float = 0.25,
    max_tokens: int = 8192,
) -> str:
    """通用 chat/completions，返回助手正文（不含 JSON 解析）。"""
    api_key = os.environ.get("SILICONFLOW_API_KEY", "").strip()
    if not api_key:
        raise ValueError("未配置 SILICONFLOW_API_KEY")
    payload = {
        "model": _model_id(),
        "messages": messages,
        "temperature": temperature,
        "max_tokens": max_tokens,
    }
    data = _post_chat(payload, api_key)
    choice = (data.get("choices") or [{}])[0]
    return ((choice.get("message") or {}).get("content") or "").strip()


def enrich_news_payload(payload: Dict[str, Any]) -> Dict[str, Any]:
    """就地写入每条 item 的 sentiment；失败时写入 sentiment_error。"""
    items: List[dict] | None = payload.get("items")
    if not items or payload.get("error"):
        return payload

    if not os.environ.get("SILICONFLOW_API_KEY", "").strip():
        payload["sentiment_skipped"] = "no_api_key"
        return payload

    titles = [str(it.get("title") or "") for it in items]
    try:
        labels = classify_titles_sentiment(titles)
    except Exception as e:
        payload["sentiment_error"] = str(e)
        for it in items:
            it.setdefault("sentiment", "neutral")
        return payload

    for it, lab in zip(items, labels):
        it["sentiment"] = lab
    payload["sentiment_model"] = _model_id()
    return payload
