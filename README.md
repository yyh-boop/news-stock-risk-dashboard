# 新闻-股价看板（风险管理）

本地一体化看板：**A 股 / 港股行情与新闻**、与 K 线对齐的新闻标点、以及 **风险识别 / 评估 / 应对** 模块。前端通过本地 API 代理访问腾讯财经等数据源，避免浏览器跨域。

---

## 环境准备

| 依赖 | 说明 |
|------|------|
| **Node.js** | 建议 LTS；用于安装依赖与 `npm run dev` |
| **Python** | 3.11+（建议）；用于 FastAPI |
| **`.env`** | 复制 [.env.example](.env.example) 为 `.env`。**勿将 `.env` 提交仓库** |

```bash
# 在项目根目录
pip install -r requirements.txt
npm install
```

- **可选**：在 `.env` 中配置 `SILICONFLOW_API_KEY`，以便对新闻标题做利好 / 利空 / 中性标注。  
- **网络异常**：访问腾讯域名若出现 SSL / 502，可在 `.env` 尝试 `FETCH_QQ_KLINE_NO_PROXY=1`（见 [.env.example](.env.example) 注释）。  
- Python 环境下请安装与 **Starlette 1.x** 兼容的 FastAPI（`requirements.txt` 已约束 **FastAPI ≥ 0.136**）。

---

## 如何启动

需 **两个终端**，均在 **项目根目录** 执行：

**1）后端**

```bash
python api_server.py
```

默认监听 **`http://127.0.0.1:8766`**。端口可通过环境变量 **`KLINE_API_PORT`** 修改（需与前端代理一致）。

也可使用：

```bash
python -m uvicorn api_server:app --host 127.0.0.1 --port 8766
```

**2）前端**

```bash
npm run dev
```

浏览器访问终端输出的本地地址（多为 `http://127.0.0.1:5173`）。开发环境下，`/api` 会代理到后端（端口来自环境变量 **`KLINE_API_PORT`**，默认 **8766**）。

**打包预览（可选）**

```bash
npm run build
npm run preview
```

预览时仍需 **后端已启动**，否则接口不可用。

---

## 功能概览

- **公司与行情**：自选代码、K 线、成交量；与交易日对齐的代表性新闻 **markPoint** 标点。  
- **新闻**：个股新闻、行业新闻；时间窗口与 K 线一致时需配置情感 API 后标题可按利好 / 利空 / 中性配色。  
- **风险识别**：基于 SWOT 等的风险识别与展示。  
- **风险评估**：风险矩阵与等级展示。  
- **风险应对**：对话 / 德尔菲式辅助与 **Excel 导出** 等能力（具体以后端路由为准）。

---

## 文档分工

| 文件 | 面向 |
|------|------|
| **本 README** | 环境、启动、功能总览（使用者 / 新人上手） |
| **[CHANGELOG.md](CHANGELOG.md)** | 重要重构与功能迭代记录（可用于学习过程与答辩说明） |
| **[AGENTS.md](AGENTS.md)** | **开发者手册**：Cursor 协作流程、目录约定、验收模板、技术细节 |
| **[.cursor/rules/](.cursor/rules/)** | 编辑器内按规则自动附加上下文（前后端约定） |
| **[.cursor/skills/](.cursor/skills/)** | 可 **@引用** 的流程化技能（数据采集、风险管理 UI、契约同步、文档交付等）；详见 [AGENTS.md](AGENTS.md) §7 |

欢迎通过 Issue 或团队渠道反馈问题与需求。
