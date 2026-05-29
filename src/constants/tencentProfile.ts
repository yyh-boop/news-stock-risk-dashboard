/** 腾讯控股 · 市场风险管理系统默认配置 */
export const TENCENT_SYMBOL = "hk00700";
export const TENCENT_NAME = "腾讯控股";
export const TENCENT_NAME_EN = "Tencent Holdings";
export const APP_TITLE = "腾讯公司市场风险管理系统";
export const APP_TAGLINE = "Market Risk Console · Tencent Holdings";

/** 港股行业新闻 ptCode（可选，无法自动解析时手动填写） */
export const TENCENT_INDUSTRY_PT_CODE = "";

export const RISK_WORKFLOW_STEPS = [
  { id: "dashboard" as const, step: 1, label: "市场看板", desc: "行情·新闻·K线" },
  { id: "identification" as const, step: 2, label: "风险识别", desc: "SWOT·三类风险" },
  { id: "assessment" as const, step: 3, label: "风险评估", desc: "概率×影响矩阵" },
  { id: "response" as const, step: 4, label: "风险应对", desc: "德尔菲·4T行动" },
];
