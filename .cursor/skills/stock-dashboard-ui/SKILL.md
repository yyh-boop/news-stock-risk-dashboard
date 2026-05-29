---
name: stock-dashboard-ui
description: >-
  Builds or adjusts the company/stock dashboard: K-line charts with news markPoints (echarts-for-react),
  stock and industry NewsPanel, quote metrics/fundamentals tiles, lazy-loaded panels in CompanyDashboard,
  correlation between fetchKline news_with_sentiment and list sentiment colors. Use when editing
  src/components/dashboard/* CompanyDashboard.tsx KlineChart.tsx NewsPanel.tsx MetricsTablesPanel or App.tsx
  panel loading/K-line/news fetching; or when the user mentions 公司看板/K线/新闻标点/按需加载/行情卡片.
disable-model-invocation: true
---

# 公司看板（行情 + 新闻）UI

与 **`vite.config.ts`** 的 **`/api` 代理**、**`src/types.ts`**、`AGENTS.md` §1 对齐。

## 数据流要点

- **K 线 + 标点**：`/api/kline`；前端 `fetchKline` 中 **`news_with_sentiment`** 须与后端合并情感后的 **`news_events`** 一致，避免标点全是「中性」而列表有色。
- **新闻列表**：`/api/news/stock`、`/api/news/industry`（参数与后端 `within_days`、`per_day_max` 等与 `App.tsx` 一致）。
- **指标 / 基本面**：`/api/quote-metrics`、`/api/fundamentals`；错误态与空数据用现有占位风格。

## UI 改动原则

- 组件放在 **`src/components/dashboard/`**；导航与模块切换不改变 **`layout/`** 里既有约定时再动。
- **ECharts**：注意 `tooltip`/`markPoint` 与 `notMerge`、`lazyUpdate` 等既有配置；新交互写清与暗色主题的对比度。
- **Tailwind / `App.css`**：与公司看板上已有按钮、卡片对齐，勿引入第二套设计语言。

## 自检

- [ ] **`npm run build`**
- [ ] **双进程**：后端 + `npm run dev` 下手动点开相关面板与缩放 K 线
- [ ] 若改过请求参数：**网络面板**核对 URL 查询串与后端 `Query` 一致
