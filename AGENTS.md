# 新闻-股价看板 · 风险管理（Cursor 协作说明）

使用者上手（环境 / 启动 / 功能一页总览）见根目录 **[README.md](README.md)**；**迭代与重构记录**见 **[CHANGELOG.md](CHANGELOG.md)**；本文为 **开发者协作手册**。

面向在本仓库中使用 **Cursor Agent** 的协作约定：与「explorer → pm → builder → tester → reporter」思路对齐，但以 **Markdown + `.cursor/rules`** 为本项目原生形态（非 Codex `.toml`）。

---

## 1. 项目是什么

本地 **FastAPI** 聚合腾讯财经等数据 + **React (Vite)** 看板，包含：

| 模块 | 前端入口（概念） | 后端 / 数据要点 |
|------|------------------|-----------------|
| 公司看板（K 线、新闻标点、按需加载大卡） | `CompanyDashboard`、`KlineChart`、`NewsPanel`、`App.tsx` | `/api/kline`、`/api/news/stock`、`/api/news/industry` |
| 风险识别 SWOT | `RiskIdentificationPanel` | `risk_identification` 流水线 |
| 风险评估矩阵 | `RiskAssessmentPanel` | `risk_assessment` |
| 风险应对（德尔菲、导出等） | `RiskResponsePanel` | `ai_service`、`risk_response_export`、相关路由 |

**情感分析**：后端 `SILICONFLOW_API_KEY`（`.env`，勿提交）；K 线 `news_events` 与新闻列表均应使用一致的 `sentiment` 字段时才可在 UI 上同色显示。

---

## 2. 运行与自检（改动后尽量执行）

- **后端**：`python api_server.py`（或 `python -m uvicorn api_server:app --host 127.0.0.1 --port 8766`）  
  端口默认与 `vite.config.ts` 里 **`KLINE_API_PORT`**（默认 `8766`）一致。
- **前端**：`npm install`、`npm run dev`；打包校验 **`npm run build`**。
- **依赖**：后端 `requirements.txt`，其中 **FastAPI 需 ≥0.136**，以兼容环境中的 **Starlette 1.x**。
- **网络**：若腾讯接口 `SSLError` / 502，可在 `.env` 试 **`FETCH_QQ_KLINE_NO_PROXY=1`**，详见 `qq_finance_http.py` 注释。

---

## 3. Cursor 多角色流程（轻量 ↔ 全套）

按需选用；**小而明确的改动**可压缩为三步：**探索 → 实现 → 验证**。

1. **Explorer（收集上下文）**  
   读相关组件与 `types.ts`、`backend/server.py` 路由与 **已有**命名/样式（如 `App.css`、Tailwind/`preflight` 约定）。
2. **PM（拆任务 + 验收标准）**  
   列出可交付子项边界；明确「不测什么」以免范围膨胀。
3. **Builder（最小实现）**  
   沿用现有抽象与文件布局；不加未请求依赖。
4. **Tester**  
   `npm run build`； touched Python 则用 `python -m py_compile` 或跑一次相关脚本（若有）。
5. **Reporter（交付摘要）**  
   列出**修改的文件**、如何手动验证、**风险**（如 API Key、外链接口不稳定）。

---

## 4. 发任务可复制模板（贴到 Cursor）

```text
请在本仓库完成任务（遵守根目录 AGENTS.md 与 .cursor/rules）。
目标：<一句话需求>
上下文：<相关文件路径 / 截图 / 报错全文>
约束：先探索再改代码；若无必要不新增 npm/pip 包；不写死密钥。
流程：explorer → pm → builder → tester → reporter（小任务可合并为 explorer → builder → tester）。
验收标准：<界面或接口的具体表现>
```

---

## 5. 全局原则（与各角色一致）

- **先想清楚再动手**；改动范围越小越好。
- **类型与数据结构**：后端 JSON 字段与 **`src/types.ts`** 对齐再改前端。
- **安全**：不向版本库提交 `.env`；规则里不写真实 Key。
- **语言**：与用户对话默认 **简体中文**（若用户在规则中另有约定则从其约定）。

---

## 6. 目录结构（整理后）

| 区域 | 路径 | 说明 |
|------|------|------|
| 前端入口 | `src/App.tsx`、`src/main.tsx` | Vite React 应用 |
| 公司看板组件 | `src/components/dashboard/` | K 线、新闻、指标表、`CompanyDashboard` |
| 风险模块组件 | `src/components/risk/` | 识别 / 评估 / 应对面板与矩阵图 |
| 布局导航 | `src/components/layout/` | `ModuleNav`、占位模块 |
| API 入口（兼容） | `api_server.py` | 薄封装，仍支持 `python api_server.py` |
| FastAPI 实现 | `backend/server.py` | 路由与 `app` 实例 |
| 数据抓取 | `backend/fetchers/` | 腾讯 K 线/新闻、东财财务等 |
| 通用库 | `backend/lib/` | `qq_finance_http`、新闻公共逻辑、K 线标点合并 |
| 业务服务 | `backend/services/` | 情感分析、风险识别/评估/导出、`ai_service` |

根目录保留：`package.json`、`vite.config.ts`、`requirements.txt`、`.env`（勿提交）等工具与配置。

## 7. Cursor Skills（项目内）

按需 **@技能名**（或在提示中写明技能的 **`name`** 字段，例如 `risk-management-feature`）。技能为**步骤化流程**，与 **`.cursor/rules`**（短约束、按文件触发）**互补**。

| 技能 `name` | 路径 | 典型用途 |
|-------------|------|----------|
| `http-data-fetching` | [.cursor/skills/http-data-fetching/SKILL.md](.cursor/skills/http-data-fetching/SKILL.md) | 新增 HTTP/爬虫数据源、`backend/lib` + `backend/fetchers`、`qq_finance_http` 式重试与代理 |
| `risk-management-feature` | [.cursor/skills/risk-management-feature/SKILL.md](.cursor/skills/risk-management-feature/SKILL.md) | 风险识别 / 评估 / 应对 / 德尔菲 / Excel 导出，联动 `backend/server.py` 与各 `risk_*` service |
| `stock-dashboard-ui` | [.cursor/skills/stock-dashboard-ui/SKILL.md](.cursor/skills/stock-dashboard-ui/SKILL.md) | 公司看板、K 线+新闻标点、`NewsPanel`、`CompanyDashboard`、行情与基本面卡片 |
| `ui-designer` | [.cursor/skills/ui-designer/SKILL.md](.cursor/skills/ui-designer/SKILL.md) | 设计系统、视觉规范、组件状态、WCAG AA、`@ui-designer` 界面设计交付 |
| `api-contract-sync` | [.cursor/skills/api-contract-sync/SKILL.md](.cursor/skills/api-contract-sync/SKILL.md) | 改接口时同步 `backend/server.py`、`src/types.ts`、`App.tsx` fetch 与错误处理 |
| `delivery-docs-sync` | [.cursor/skills/delivery-docs-sync/SKILL.md](.cursor/skills/delivery-docs-sync/SKILL.md) | 迭代后整理 `README` / `AGENTS` / `CHANGELOG`，适合答辩与交付 |

## 8. 关键路径速查

- 入口与请求：`src/App.tsx`
- K 线与新闻标点：`src/components/dashboard/KlineChart.tsx`
- 新闻列表：`src/components/dashboard/NewsPanel.tsx`
- API 聚合：`backend/server.py`（启动仍用根目录 `api_server.py`）
- 腾讯 HTTP 封装：`backend/lib/qq_finance_http.py`
- 新闻合并为 K 线标点：`backend/lib/news_events_builder.py`

更细的编辑器级提示见 **`.cursor/rules/*.mdc`**（按文件类型或始终生效）。
