---
name: delivery-docs-sync
description: >-
  Updates README AGENTS CHANGELOG consistently after features or refactors so student/deliverable documentation stays coherent.
  Use when the user asks to refresh documentation, prepare for defense/答辩, add Unreleased changelog entries,
  or after completing a milestone that affects setup runbook or Cursor workflow.
disable-model-invocation: true
---

# 文档与交付同步

与根目录 **`README.md`**（使用者）、**`AGENTS.md`**（开发者）、**`CHANGELOG.md`**（迭代证明）分工一致；**不重复**写长教程，只维护**准确引用与索引**。

## 修改后应对照表

| 若你改了… | 至少检查… |
|-----------|-----------|
| 启动方式 / 端口 / 必备 env | `README.md` 环境准备 + `AGENTS.md` §2 |
| 新目录或模块名 | `AGENTS.md` §6 目录、`README.md` 功能概览一行 |
| 新 Cursor 规则或技能 | `AGENTS.md` §7、本表；`README` 文档分工表 |
| 功能里程碑 / 重构 | **`CHANGELOG.md` `[Unreleased]`** 或新版本小节 |

## 写法习惯

- **CHANGELOG**：条目一句一事，可指向路径或路由名；不写流水账代码 diff。
- **README**：面向「clone 后能跑」；不写 AGENTS 里长篇协作流程。
- **AGENTS**：面向 Agent/同学协作；Skills 表格只保留 **`name`** + **路径** + **一句话场景**。

## 自检

- [ ] 三份文档中对 **后端入口**表述一致：`api_server.py` + **`backend/server.py`**
- [ ] 不出现真实 **API Key**，仅占位或变量名说明
