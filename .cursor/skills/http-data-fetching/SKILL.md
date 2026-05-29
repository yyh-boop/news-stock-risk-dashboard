---
name: http-data-fetching
description: >-
  Guides HTTP-based data fetching and light scraping aligned with this repo's patterns:
  backend/fetchers + backend/lib, requests with httpx fallback, retries, proxy env toggles,
  and FastAPI route wiring. Use when adding a new data source URL, scraping or parsing HTML/JSON from a third-party site,
  mimicking qq_finance_http-style clients, diagnosing SSLError/timeouts 502, or when the user mentions 爬虫/抓取/API 代理/new fetcher module.
disable-model-invocation: true
---

# HTTP 数据采集 / 爬虫（本仓库）

与根目录 **`AGENTS.md`**、**`.cursor/rules/backend-fastapi.mdc`** 一致；本技能把 **新增第三方数据拉取** 收成可重复流程。具体站点的 URL、选择器、Cookie 须按任务现写，技能不替代站点专属实现。

## 适用场景

- 为看板或风险模块 **新增** 一个 HTTP(S) 数据源（公开接口、列表页、JSONP 等）。
- 排错：**SSL EOF**、代理、超时、封禁、编码错误。
- 复用本仓库 **腾讯财经** 同类写法时，以 `backend/lib/qq_finance_http.py` 为参照。

## 合规与边界（必须先想清）

- 遵守目标站 **服务条款**、**robots.txt** 与本地法律；课程/作业若要求「仅示例接口」，优先用官方 API 或教师提供的数据。
- **限速**：避免高频并发；需要时用 `time.sleep`、降低 `max_connections`、合并请求。
- **身份与密钥**：Cookie、Token 放 **`.env`** 或服务器环境变量；**绝不**写入仓库或未脱敏的对话。

## 实现落位（与本仓库目录一致）

1. **可复用的 HTTP 小库** → `backend/lib/`（如新文件 `*_http.py`，封装 GET/POST、重试、`User-Agent`、`Referer`、可选 `_no_proxy()` 与环境变量）。
2. **站点/业务抓取与解析** → `backend/fetchers/`（如 `fetch_*.py`，返回 **`dict`/结构化列表**，与现有 fetcher 风格一致）。
3. **暴露给前端** → 在 **`backend/server.py`** 新增路由（或挂载子路由），错误时对上游失败使用项目既有模式（例如 **502 + `detail`** 说明）。
4. **前端契约** → 若响应形状变化，同步 **`src/types.ts`** 与调用处。

## 技术约定（对齐 `qq_finance_http`）

- 优先 **同一域名**下浏览器会带的 **Referer** / **Accept-Language**；`Connection: close` 可降低部分长连接 EOF 问题。
- **重试**：`requests` 对 `SSL/Connection/Timeout/ChunkedEncoding` 循环退避后，再以 **httpx**（建议 `http2=False`，按需 `trust_env` 与「禁用代理」开关一致）兜底一次。
- **代理**：与腾讯链路类似时，可考虑在 `.env` 增加 **`FETCH_<SITE>_NO_PROXY`**（或沿用已有 `FETCH_QQ_KLINE_NO_PROXY` 命名习惯），由 lib 读取；**不要随意 `verify=False`**，除非用户书面要求并接受风险。
- **解析**：若能拿到 **JSON**，优先 JSON；HTML 再考虑 **正则 / 极小依赖的解析**。新增 **BeautifulSoup/playwright** 等依赖须用户同意并更新 **`requirements.txt`**。

## 自检清单

- [ ] 新代码路径与 **`backend/**/*.py`** 规则无冲突。
- [ ] `.env.example` 若有新变量，已补充注释（不含真实值）。
- [ ] 运行 `python -m py_compile` 相关文件或通过一次真实请求手测。
- [ ] **Reporter**：交付写明新 env、限速建议、法务/课程约束提醒。
