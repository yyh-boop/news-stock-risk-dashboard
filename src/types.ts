export type KlineItem = {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
};

/** K 线接口返回的「单日代表新闻」，已与交易日对齐、同日已去重（保留风险最高一条） */
export type KlineNewsEvent = {
  date: string;
  title: string;
  sentiment: "positive" | "negative" | "neutral" | string;
  /** 新闻原文链接，可由圆点点击打开 */
  url?: string | null;
};

export type KlineResponse = {
  input: string;
  api_symbol: string;
  page_url?: string;
  error?: string;
  raw_code?: number;
  calendar_span_days?: number;
  range?: { from: string | null; to: string | null; bars: number };
  items: KlineItem[];
  note?: string;
  /** 与 K 线日期交集上的代表性新闻，供 ECharts markPoint */
  news_events?: KlineNewsEvent[];
};

export type NewsItem = {
  id?: string | number | null;
  title?: string | null;
  pub_time?: unknown;
  url?: string | null;
  src?: string | null;
  sentiment?: "positive" | "negative" | "neutral";
};

/** 与 fetch_qq_gu_news / fetch_qq_gu_industry_news 返回结构对齐 */

export type NewsListResponse = {
  input?: string;
  page_url?: string;
  news_type?: number;
  items: NewsItem[];
  error?: string;
  raw_code?: number;
  note?: string;
  within_calendar_days?: number;
  time_window?: { within_calendar_days: number; cutoff_local: string };
  pages_fetched?: number;
  start_page?: number;
  pt_code?: string;
  pt_resolved_from?: string;
  selection_mode?: "per_calendar_day" | "limit";
  max_per_calendar_day?: number;
  raw_in_window_count?: number;
  sentiment_skipped?: string;
  sentiment_error?: string;
  sentiment_model?: string;
};

/** POST /api/risk-identification 响应 */
export type RiskIdentSwotBlock = {
  优势: string[];
  劣势: string[];
  机会: string[];
  威胁: string[];
};

export type RiskIdentItem = {
  title: string;
  description: string;
  swot?: string;
};

export type RiskIdentificationResponse = {
  symbol: string;
  input_bundle_meta: {
    quote_name?: string | null;
    fundamentals_error?: string | null;
    kline_bars?: number | null;
    stock_news_count?: number;
    industry_news_count?: number;
  };
  analysis: {
    swot: RiskIdentSwotBlock;
    risks: {
      财务风险: RiskIdentItem[];
      市场风险: RiskIdentItem[];
      舆情风险: RiskIdentItem[];
    };
  };
  raw_model_text_preview?: string;
};

/** POST /api/risk-assessment 单条风险打分 */
export type RiskAssessmentItem = {
  id: string;
  category: string;
  title: string;
  description: string;
  swot?: string;
  probability: number;
  impact: number;
  risk_value: number;
  rationale: string;
};

export type RiskAssessmentResponse = {
  symbol: string;
  items: RiskAssessmentItem[];
  model?: string;
};

/** POST /api/risk-response/delphi */
export type DelphiChatTurn = {
  role: string;
  content: string;
};

/** 4T：Terminate / Transfer / Treat / Tolerate */
export type FourTActionRow = {
  strategy_choice: string;
  specific_action: string;
  owner: string;
  timeline: string;
  budget: string;
  residual_risk_assessment: string;
};

export type RiskDelphiResponse = {
  chat_history: DelphiChatTurn[];
  four_t_actions: FourTActionRow[];
};
