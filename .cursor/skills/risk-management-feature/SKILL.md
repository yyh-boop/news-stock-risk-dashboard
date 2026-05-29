---
name: risk-management-feature
description: >-
  Implements or changes risk identification SWOT pipeline, matrix assessment UI, Delphi-style risk response chat,
  and Excel export wired through FastAPI. Use when the user touches /api/risk-identification,
  /api/risk-assessment, /api/risk-response/delphi, /api/risk-response/export-excel, backend/services/risk_*,
  risk_response_export, ai_service, or src/components/risk/*; or when mentioning 风险识别/评估/应对/德尔菲/export-excel/Risk*Panel.
disable-model-invocation: true
---

# 风险管理三大模块（本仓库）

与 **`AGENTS.md`**、**`.cursor/rules/backend-fastapi.mdc`**（Python）及前端规则中对风险面板的约束一致。

## 路由与实现对照

| 能力 | FastAPI（`backend/server.py`） | 前端（示意） |
|------|---------------------------------|--------------|
| 风险识别 | `POST /api/risk-identification` | `src/components/risk/` 下识别相关面板 |
| 风险评估 | `POST /api/risk-assessment` | 评估矩阵/表格组件 |
| 应对（德尔菲等） | `POST /api/risk-response/delphi` | `RiskResponsePanel` 及周边 |
| 导出 | `POST` / `GET /api/risk-response/export-excel` | 触发下载、文件名与安全头 |

改动时 **同时**检索：`backend/services/risk_identification.py`、`risk_assessment.py`、`risk_response_export.py`、`ai_service.py`。

## 实施顺序建议

1. **读现行契约**：后端 Pydantic/返回 JSON 示例与 **`src/types.ts`** 中与风险相关的类型是否已有定义；若没有，先补齐再写 UI。
2. **后端优先或并行**：在保证错误信息清晰的前提下，保持 **`HTTPException`/502** 与项目其它抓取类接口风格一致。
3. **前端**：沿用 `src/components/risk/` 结构与现有动效/`App.css` 按钮类命名；不重写无关模块。
4. **密钥**：LLM / 导出若依赖环境变量，只通过 **`.env`** 读取，并在 `.env.example` 加注释占位。

## 自检

- [ ] **`npm run build`** 通过（凡动到 `src/`）。
- [ ] 相关 **`*.py`** 可 `python -m py_compile`。
- [ ] 手测：**识别 → 评估 → 应对**（若链路相关）最小路径；导出文件可打开且无敏感泄露。
