import { useCallback, useState } from "react";
import { KlineChart } from "./KlineChart";
import {
  MetricsTablesPanel,
  type FundamentalsPayload,
  type QuoteMetricsPayload,
} from "./MetricsTablesPanel";
import { NewsPanel } from "./NewsPanel";
import type { KlineResponse, NewsListResponse } from "../../types";
import "./CompanyDashboard.css";

export type DashboardPanelId = "chart" | "quote" | "fundamentals" | "news";

export type CompanyDashboardProps = {
  symbol: string;
  setSymbol: (v: string) => void;
  days: number;
  setDays: (v: number) => void;
  newsPerDay: number;
  setNewsPerDay: (v: number) => void;
  industryPtCode: string;
  setIndustryPtCode: (v: string) => void;
  loadingPanel: DashboardPanelId | null;
  panelLoaded: Record<DashboardPanelId, boolean>;
  onLoadPanel: (panel: DashboardPanelId, force?: boolean) => void;
  defaultDays: number;
  defaultNewsPerDay: number;
  data: KlineResponse | null;
  stockNews: NewsListResponse | null;
  industryNews: NewsListResponse | null;
  quoteMetrics: QuoteMetricsPayload | null;
  fundamentals: FundamentalsPayload | null;
  quoteMetricsErr: string | null;
  fundamentalsErr: string | null;
  klineErr: string | null;
  chartTitle: string;
  chartSubtitle: string | undefined;
};

const DASH_CARDS: {
  id: DashboardPanelId;
  title: string;
  hint: string;
}[] = [
  { id: "chart", title: "股价走势", hint: "K 线与代表性新闻观点" },
  { id: "quote", title: "实时行情指标", hint: "腾讯 qt 聚合行情" },
  { id: "fundamentals", title: "财务指标最新一期", hint: "东方财富 F10 快照" },
  { id: "news", title: "新闻", hint: "个股 / 行业新闻与情感" },
];

const PANEL_LABEL: Record<DashboardPanelId, string> = {
  chart: "股价走势",
  quote: "实时行情指标（腾讯）",
  fundamentals: "财务指标最新一期（东方财富）",
  news: "新闻",
};

export function CompanyDashboard({
  symbol,
  setSymbol,
  days,
  setDays,
  newsPerDay,
  setNewsPerDay,
  industryPtCode,
  setIndustryPtCode,
  loadingPanel,
  panelLoaded,
  onLoadPanel,
  defaultDays,
  defaultNewsPerDay,
  data,
  stockNews,
  industryNews,
  quoteMetrics,
  fundamentals,
  quoteMetricsErr,
  fundamentalsErr,
  klineErr,
  chartTitle,
  chartSubtitle,
}: CompanyDashboardProps) {
  const [phase, setPhase] = useState<"hub" | "detail">("hub");
  const [activePanel, setActivePanel] = useState<DashboardPanelId | null>(null);

  const busy = loadingPanel !== null;

  const enterPanel = useCallback(
    (id: DashboardPanelId) => {
      setActivePanel(id);
      setPhase("detail");
      if (!loadingPanel && !panelLoaded[id]) {
        void onLoadPanel(id, false);
      }
    },
    [loadingPanel, onLoadPanel, panelLoaded],
  );

  const reloadCurrentPanel = useCallback(() => {
    if (!activePanel || busy) return;
    void onLoadPanel(activePanel, true);
  }, [activePanel, busy, onLoadPanel]);

  const backToHub = useCallback(() => {
    setPhase("hub");
    setActivePanel(null);
  }, []);

  return (
    <div className="dashboard-root">
      <div className="controls dashboard-controls">
        <label className="field">
          <span>代码</span>
          <input
            className="input"
            value={symbol}
            onChange={(e) => setSymbol(e.target.value)}
            placeholder="腾讯 hk00700"
          />
        </label>
        <label className="field">
          <span>K 线自然日窗口</span>
          <input
            className="input input-narrow"
            type="number"
            min={1}
            max={3650}
            value={days}
            onChange={(e) =>
              setDays(Number(e.target.value) || defaultDays)
            }
          />
        </label>
        <label className="field">
          <span>新闻·每日上限</span>
          <input
            className="input input-narrow"
            type="number"
            min={1}
            max={10}
            value={newsPerDay}
            onChange={(e) =>
              setNewsPerDay(
                Number(e.target.value) || defaultNewsPerDay,
              )
            }
          />
        </label>
        <label className="field">
          <span>行业 ptCode（可选）</span>
          <input
            className="input"
            value={industryPtCode}
            onChange={(e) => setIndustryPtCode(e.target.value)}
            placeholder="港股等无法解析时填写，如 pt01801150"
          />
        </label>
        <button
          className="btn"
          type="button"
          onClick={reloadCurrentPanel}
          disabled={phase === "hub" || busy || !activePanel}
          title={
            phase === "hub"
              ? "请先点击下方模块卡片进入详情"
              : "按当前参数重新请求该模块数据"
          }
        >
          {busy ? "加载中…" : "刷新当前模块"}
        </button>
      </div>
      {data?.page_url ? (
        <a className="link" href={data.page_url} target="_blank" rel="noreferrer">
          在 gu.qq.com 打开
        </a>
      ) : null}

      {klineErr ? (
        <div className="banner banner-err">K 线错误：{klineErr}</div>
      ) : null}
      {!busy && phase === "hub" ? (
        <p className="banner hint-banner">
          请确认代码与参数后，点击<strong>下方大块卡片</strong>
          进入对应模块；系统将<strong>仅为该模块</strong>发起数据请求。
          在详情页可使用「刷新当前模块」重新抓取。
        </p>
      ) : null}

      {phase === "hub" ? (
        <div className="dashboard-hub-shell">
          <div className="dashboard-hub" role="navigation" aria-label="公司看板模块入口">
            {DASH_CARDS.map(({ id, title, hint }) => (
              <button
                key={id}
                type="button"
                className="dashboard-tile"
                onClick={() => enterPanel(id)}
                disabled={busy}
              >
                <span className="dashboard-tile-title">{title}</span>
                <span className="dashboard-tile-hint">{hint}</span>
                {busy && loadingPanel === id ? (
                  <span className="dashboard-tile-loading">该模块加载中…</span>
                ) : null}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {phase === "detail" && activePanel ? (
        <div className="dashboard-detail-full" role="region" aria-label={PANEL_LABEL[activePanel]}>
          <div className="dashboard-detail-toolbar">
            <button type="button" className="dashboard-back-btn" onClick={backToHub}>
              ← 返回模块中心
            </button>
            <span className="dashboard-detail-heading">{PANEL_LABEL[activePanel]}</span>
            {busy && loadingPanel === activePanel ? (
              <span className="dashboard-detail-loading">加载中…</span>
            ) : null}
          </div>

          <div className="dashboard-detail-body">
            {activePanel === "chart" ? (
              <section className="module module-price dashboard-detail-section" aria-label="股价走势">
                <div className="chart-card dashboard-chart-inner">
                  <KlineChart
                    title={chartTitle}
                    subtitle={chartSubtitle}
                    items={data?.items ?? []}
                    newsEvents={data?.news_events ?? []}
                    height={480}
                  />
                </div>
              </section>
            ) : null}

            {activePanel === "quote" ? (
              <div className="dashboard-detail-section">
                <MetricsTablesPanel
                  quote={quoteMetrics}
                  fundamentals={fundamentals}
                  quoteError={quoteMetricsErr}
                  fundamentalsError={fundamentalsErr}
                  loading={busy && loadingPanel === "quote"}
                  mode="quote"
                />
              </div>
            ) : null}

            {activePanel === "fundamentals" ? (
              <div className="dashboard-detail-section">
                <MetricsTablesPanel
                  quote={quoteMetrics}
                  fundamentals={fundamentals}
                  quoteError={quoteMetricsErr}
                  fundamentalsError={fundamentalsErr}
                  loading={busy && loadingPanel === "fundamentals"}
                  mode="fundamentals"
                />
              </div>
            ) : null}

            {activePanel === "news" ? (
              <div className="dashboard-detail-section">
                <NewsPanel
                  stock={stockNews}
                  industry={industryNews}
                  loading={busy && loadingPanel === "news"}
                />
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
