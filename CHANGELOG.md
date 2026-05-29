# 更新记录（CHANGELOG）

记录本仓库的**重要重构与功能迭代**，便于回溯与老师/评审查看**学习与研究过程**。细粒度改动见各自 PR 或本地提交说明；若无版本管理习惯，可把每次里程碑追加在 **`[Unreleased]`** 下再汇总成版本小节。

写法建议：一条目一句话 + （可选）关联文件或服务端点；日期用 `YYYY-MM-DD`。

---

## [Unreleased]

<!-- 进行中：在此处追加，就绪后剪切到下方的版本小节 -->

- 新增项目技能 **`.cursor/skills/http-data-fetching/`**（HTTP 数据采集 / 爬虫流程，与 `qq_finance_http` 风格对齐）；**`AGENTS.md`** 增 §7、`README` 文档分工表补充 skills 说明。
- 新增技能：`risk-management-feature`（风险三模块链路）、`stock-dashboard-ui`（公司看板与 K 线新闻）、`api-contract-sync`（接口与类型对齐）、`delivery-docs-sync`（README/CHANGELOG/AGENTS 交付同步）；**AGENTS §7** 表格已索引。

---

## [0.0.1] - 2026-05-22

### 文档与工作流（Cursor）

- 新增根目录 **`README.md`**（环境准备、启动方式、功能概览）。
- 新增 **`AGENTS.md`**（开发者协作手册、多角色流程模板、验收说明）。
- 新增 **`.cursor/rules/`**：`risk-dashboard-core`、`backend-fastapi`、`frontend-vite-react`，与本项目前后端分工对齐。
- 新增 **`CHANGELOG.md`**（本条）。

### 后端

- **`backend/server.py`** 承载 FastAPI 应用：`/api/kline`、个股/行业新闻、`/api/quote-metrics`、`/api/fundamentals`；风险识别、风险评估、风险应对对话与导出等路由。
- 根目录 **`api_server.py`** 作为兼容启动入口（调用 `backend.server`）。
- **`requirements.txt`**：约定 **FastAPI ≥ 0.136**，与本机环境中 **Starlette 1.x**（如 MCP 等依赖）并存时避免启动报错。
- 新闻情感：**硅基流动**（`.env` 中 `SILICONFLOW_API_KEY`）；腾讯链路异常时可查阅 `.env.example` 中的 **`FETCH_QQ_KLINE_NO_PROXY`** 说明。
- **`news_events`**：K 线与新闻标点合并逻辑（`backend/lib/news_events_builder`）。

### 前端（Vite + React）

- **公司看板**：K 线、成交量、按需加载模块化布局；个股/行业 **`NewsPanel`**。
- **`KlineChart`**：新闻 markPoint；K 线请求携带 **`news_with_sentiment: true`** 时与新闻列表情感配色一致。
- **风险管理模块**：风险识别（SWOT 等）、风险评估、风险应对（含导出等 UI）。

### 配置示例

- **`.env.example`**：硅基流动、本地 API 端口 `KLINE_API_PORT`、代理相关开关等说明。

---

## 维护说明

1. 完成一次**重构**或**重要功能**后，在 **`[Unreleased]`** 下用要点列出；准备展示/交作业前，可合并为带日期的版本号（如 `0.0.2`）。
2. 与 **`package.json` 的 `version`** 对齐（可选）：发版时同步 bump 版本号。
3. 若仓库启用 git，可在对应 tag 或 commit message 中引用本文件版本小节标题。
