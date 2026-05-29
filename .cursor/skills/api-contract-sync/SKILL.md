---
name: api-contract-sync
description: >-
  Keeps backend FastAPI responses, frontend TypeScript types, and fetch wrappers in sync when evolving JSON shapes.
  Use when adding/changing endpoints under backend/server.py, updating src/types.ts, modifying fetch in App.tsx or
  hooks, aligning error handling for 502/400, or when the user says 接口契约/前后端对齐/types/拆分响应字段。
disable-model-invocation: true
---

# API 契约与类型同步

与 **`AGENTS.md` §5**（类型与数据结构）及 **`.cursor/rules/backend-fastapi.mdc` / `.cursor/rules/frontend-vite-react.mdc`** 互补：本技能强调 **端到端一条龙**。

## 检查清单（按顺序）

1. **`backend/server.py`**：新方法名、路径、动词（GET/POST）、`Query`/Body、`HTTPException(status_code=…, detail=…)` 是否与列举式文档或既有路由风格一致。
2. **`src/types.ts`**：`interface` / `type` 与真实 JSON **字段名大小写一致**；可选字段用 `?`，联合类型与运行时一致。
3. **`src/App.tsx`（及其它 fetch 封装）**：`URLSearchParams` / `fetch` 路径与后端一致；`if (!res.ok)` 的错误展示是否仍对用户可读。
4. **消费组件**：`props` / `useState` 初始形态更新，删除死字段引用。
5. **文档**：若在 **README「功能」**里有接口说明，顺带一行更新（按需）。

## 不宜事项

- 不在前端 **默默吞掉** 502 正文中的 `detail`（至少 `console`/提示其一）。
- 不为「省事」把整个响应打成 `unknown`/`any` 除非过渡且标 TODO。

## 自检

- [ ] **`npm run build`**（改了 TS）
- [ ] **`python -m py_compile`** 触达文件（改了 Python）
- [ ] DevTools：**Network → 预览** 核对一条真实响应对象键名与 **`types.ts`** 逐项对应
