#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
腾讯 ``proxy.finance.qq.com`` 同源 GET：与 ``fetch_qq_gu_daily_close`` 相同策略，
降低 SSLError(UNEXPECTED_EOF_WHILE_READING) 概率。

环境变量 ``FETCH_QQ_KLINE_NO_PROXY=1`` 时可禁用系统代理（requests/httpx）。
"""

from __future__ import annotations

import json
import os
import time
from typing import Any, Mapping, Union

import httpx
import requests

QQ_FINANCE_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    ),
    "Referer": "https://gu.qq.com/",
    "Accept": "*/*",
    "Accept-Language": "zh-CN,zh;q=0.9",
    "Connection": "close",
}
_RETRIES = 4
_BACKOFF_BASE = 0.45

Params = Union[Mapping[str, Any], None]


def _no_proxy() -> bool:
    return os.environ.get("FETCH_QQ_KLINE_NO_PROXY", "").strip().lower() in (
        "1",
        "true",
        "yes",
    )


def qq_finance_get_text(
    url: str,
    params: Params = None,
    *,
    timeout: tuple[float, float] = (15.0, 55.0),
    response_encoding: str | None = None,
) -> str:
    """GET 响应正文文本。

    ``response_encoding`` 非空时按字节用该编码解码（适用于 ``qt.gtimg.cn`` 等未标明 UTF-8 的接口）；
    否则使用 requests/httpx 默认按响应头推断。
    """
    no_proxy = _no_proxy()
    proxies = {"http": None, "https": None} if no_proxy else None
    q = dict(params) if params else {}
    str_params = {str(k): str(v) for k, v in q.items()}
    last_exc: BaseException | None = None

    for attempt in range(_RETRIES):
        try:
            r = requests.get(
                url,
                params=str_params,
                headers=QQ_FINANCE_HEADERS,
                timeout=timeout,
                proxies=proxies,
            )
            r.raise_for_status()
            if response_encoding:
                return r.content.decode(response_encoding, errors="replace")
            return r.text
        except (
            requests.exceptions.SSLError,
            requests.exceptions.ConnectionError,
            requests.exceptions.ChunkedEncodingError,
            requests.exceptions.Timeout,
        ) as e:
            last_exc = e
            if attempt + 1 < _RETRIES:
                time.sleep(_BACKOFF_BASE * (2**attempt))
        except requests.exceptions.RequestException as e:
            last_exc = e
            raise

    try:
        with httpx.Client(
            verify=True,
            http2=False,
            headers=dict(QQ_FINANCE_HEADERS),
            timeout=httpx.Timeout(timeout[0] + 5.0, read=timeout[1] + 10.0),
            limits=httpx.Limits(max_keepalive_connections=0, max_connections=4),
            follow_redirects=True,
            trust_env=not no_proxy,
        ) as client:
            r = client.get(url, params=str_params)
            r.raise_for_status()
            if response_encoding:
                return r.content.decode(response_encoding, errors="replace")
            return r.text
    except Exception as e:
        if last_exc is not None:
            raise RuntimeError(
                f"腾讯财经接口多次重试后仍失败（最后尝试 httpx）：{e!s}；"
                f"此前 requests 错误：{last_exc!s}"
            ) from e
        raise


def qq_finance_get_json(
    url: str,
    params: Params = None,
    *,
    timeout: tuple[float, float] = (15.0, 55.0),
) -> dict[str, Any]:
    text = qq_finance_get_text(url, params, timeout=timeout)
    return json.loads(text)
