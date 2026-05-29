import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CompanyDashboard,
  type DashboardPanelId,
} from "./components/dashboard/CompanyDashboard";
import { ModuleNav, type AppModuleId } from "./components/layout/ModuleNav";
import { RiskAssessmentPanel } from "./components/risk/RiskAssessmentPanel";
import { RiskIdentificationPanel } from "./components/risk/RiskIdentificationPanel";
import { RiskResponsePanel } from "./components/risk/RiskResponsePanel";
import { RiskWorkflowBar } from "./components/layout/RiskWorkflowBar";
import {
  APP_TAGLINE,
  APP_TITLE,
  TENCENT_INDUSTRY_PT_CODE,
  TENCENT_NAME,
  TENCENT_SYMBOL,
} from "./constants/tencentProfile";
import type {
  FundamentalsPayload,
  QuoteMetricsPayload,
} from "./components/dashboard/MetricsTablesPanel";
import type {
  KlineResponse,
  NewsListResponse,
  RiskAssessmentResponse,
  RiskIdentificationResponse,
} from "./types";
import "./App.css";

const DEFAULT_SYMBOL = TENCENT_SYMBOL;
const DEFAULT_DAYS = 60;
const DEFAULT_NEWS_PER_DAY = 3;

async function fetchKline(
  symbol: string,
  days: number,
  opts: { newsPerDay: number; industryPtCode: string },
): Promise<KlineResponse> {
  const q = new URLSearchParams({
    symbol,
    days: String(days),
    include_news_events: "true",
    news_per_day: String(opts.newsPerDay),
    news_with_sentiment: "true",
  });
  const pt = opts.industryPtCode?.trim();
  if (pt) q.set("industry_pt_code", pt);
  const res = await fetch(`/api/kline?${q.toString()}`);
  if (!res.ok) {
    const t = await res.text().catch(() => "");
    throw new Error(`K 线 ${res.status} ${t}`.trim());
  }
  return (await res.json()) as KlineResponse;
}

async function fetchStockNews(
  symbol: string,
  withinDays: number,
  perDayMax: number,
): Promise<NewsListResponse> {
  const q = new URLSearchParams({
    symbol,
    within_days: String(withinDays),
    per_day_max: String(perDayMax),
  });
  const res = await fetch(`/api/news/stock?${q.toString()}`);
  if (!res.ok) {
    const t = await res.text().catch(() => "");
    throw new Error(`个股新闻 ${res.status} ${t}`.trim());
  }
  return (await res.json()) as NewsListResponse;
}

async function fetchIndustryNews(
  symbol: string,
  withinDays: number,
  perDayMax: number,
  ptCode?: string,
): Promise<NewsListResponse> {
  const q = new URLSearchParams({
    symbol,
    within_days: String(withinDays),
    per_day_max: String(perDayMax),
  });
  const pt = ptCode?.trim();
  if (pt) q.set("pt_code", pt);
  const res = await fetch(`/api/news/industry?${q.toString()}`);
  if (!res.ok) {
    const t = await res.text().catch(() => "");
    throw new Error(`行业新闻 ${res.status} ${t}`.trim());
  }
  return (await res.json()) as NewsListResponse;
}

async function fetchQuoteMetrics(symbol: string): Promise<QuoteMetricsPayload> {
  const res = await fetch(
    `/api/quote-metrics?${new URLSearchParams({ symbol }).toString()}`,
  );
  if (!res.ok) {
    const t = await res.text().catch(() => "");
    throw new Error(`行情指标 ${res.status} ${t}`.trim());
  }
  return (await res.json()) as QuoteMetricsPayload;
}

async function fetchFundamentals(symbol: string): Promise<FundamentalsPayload> {
  const res = await fetch(
    `/api/fundamentals?${new URLSearchParams({ symbol }).toString()}`,
  );
  if (!res.ok) {
    const t = await res.text().catch(() => "");
    throw new Error(`财务指标 ${res.status} ${t}`.trim());
  }
  return (await res.json()) as FundamentalsPayload;
}

function emptyNewsErr(msg: string): NewsListResponse {
  return {
    items: [],
    error: msg,
  };
}

const EMPTY_PANEL_LOADED: Record<DashboardPanelId, boolean> = {
  chart: false,
  quote: false,
  fundamentals: false,
  news: false,
};

export default function App() {
  const [activeModule, setActiveModule] = useState<AppModuleId>("dashboard");
  const [symbol, setSymbol] = useState(DEFAULT_SYMBOL);
  const [days, setDays] = useState(DEFAULT_DAYS);
  const [newsPerDay, setNewsPerDay] = useState(DEFAULT_NEWS_PER_DAY);
  const [industryPtCode, setIndustryPtCode] = useState(TENCENT_INDUSTRY_PT_CODE);
  const [data, setData] = useState<KlineResponse | null>(null);
  const [stockNews, setStockNews] = useState<NewsListResponse | null>(null);
  const [industryNews, setIndustryNews] = useState<NewsListResponse | null>(null);
  const [quoteMetrics, setQuoteMetrics] = useState<QuoteMetricsPayload | null>(
    null,
  );
  const [fundamentals, setFundamentals] = useState<FundamentalsPayload | null>(
    null,
  );
  const [quoteMetricsErr, setQuoteMetricsErr] = useState<string | null>(null);
  const [fundamentalsErr, setFundamentalsErr] = useState<string | null>(null);
  const [klineErr, setKlineErr] = useState<string | null>(null);
  const [riskIdentificationResult, setRiskIdentificationResult] =
    useState<RiskIdentificationResponse | null>(null);
  const [riskAssessmentResult, setRiskAssessmentResult] =
    useState<RiskAssessmentResponse | null>(null);

  const [panelLoaded, setPanelLoaded] =
    useState<Record<DashboardPanelId, boolean>>(EMPTY_PANEL_LOADED);
  const [loadingPanel, setLoadingPanel] = useState<DashboardPanelId | null>(
    null,
  );
  const loadGenerationRef = useRef(0);

  useEffect(() => {
    loadGenerationRef.current += 1;
    setLoadingPanel(null);
    setData(null);
    setStockNews(null);
    setIndustryNews(null);
    setQuoteMetrics(null);
    setFundamentals(null);
    setKlineErr(null);
    setQuoteMetricsErr(null);
    setFundamentalsErr(null);
    setPanelLoaded({ ...EMPTY_PANEL_LOADED });
  }, [symbol, days, newsPerDay, industryPtCode]);

  const onIdentificationResultChange = useCallback(
    (data: RiskIdentificationResponse) => {
      setRiskIdentificationResult(data);
      setRiskAssessmentResult(null);
    },
    [],
  );

  const onAssessmentResultChange = useCallback(
    (data: RiskAssessmentResponse | null) => {
      setRiskAssessmentResult(data);
    },
    [],
  );

  const loadDashboardPanel = useCallback(
    async (panel: DashboardPanelId, force = false) => {
      const s = symbol.trim();
      if (!s) return;
      if (!force && panelLoaded[panel]) return;

      const gen = ++loadGenerationRef.current;
      setLoadingPanel(panel);

      try {
        switch (panel) {
          case "chart": {
            setKlineErr(null);
            try {
              const k = await fetchKline(s, days, {
                newsPerDay,
                industryPtCode,
              });
              if (gen !== loadGenerationRef.current) return;
              setData(k);
              if (k.error) {
                setKlineErr(k.error);
              }
            } catch (e) {
              if (gen !== loadGenerationRef.current) return;
              setData(null);
              setKlineErr(e instanceof Error ? e.message : String(e));
            }
            break;
          }
          case "quote": {
            setQuoteMetricsErr(null);
            try {
              const q = await fetchQuoteMetrics(s);
              if (gen !== loadGenerationRef.current) return;
              setQuoteMetrics(q);
              setQuoteMetricsErr(null);
            } catch (e) {
              if (gen !== loadGenerationRef.current) return;
              setQuoteMetrics(null);
              setQuoteMetricsErr(
                e instanceof Error ? e.message : String(e),
              );
            }
            break;
          }
          case "fundamentals": {
            setFundamentalsErr(null);
            try {
              const f = await fetchFundamentals(s);
              if (gen !== loadGenerationRef.current) return;
              setFundamentals(f);
              setFundamentalsErr(null);
            } catch (e) {
              if (gen !== loadGenerationRef.current) return;
              setFundamentals(null);
              setFundamentalsErr(
                e instanceof Error ? e.message : String(e),
              );
            }
            break;
          }
          case "news": {
            const settled = await Promise.allSettled([
              fetchStockNews(s, days, newsPerDay),
              fetchIndustryNews(s, days, newsPerDay, industryPtCode),
            ]);
            if (gen !== loadGenerationRef.current) return;
            const [stR, indR] = settled;
            setStockNews(
              stR.status === "fulfilled"
                ? stR.value
                : emptyNewsErr(
                    stR.reason instanceof Error
                      ? stR.reason.message
                      : String(stR.reason),
                  ),
            );
            setIndustryNews(
              indR.status === "fulfilled"
                ? indR.value
                : emptyNewsErr(
                    indR.reason instanceof Error
                      ? indR.reason.message
                      : String(indR.reason),
                  ),
            );
            break;
          }
          default:
            break;
        }
      } finally {
        if (gen === loadGenerationRef.current) {
          setLoadingPanel(null);
          setPanelLoaded((prev) => ({ ...prev, [panel]: true }));
        }
      }
    },
    [symbol, days, newsPerDay, industryPtCode, panelLoaded],
  );

  const chartTitle = useMemo(() => {
    if (!data) return "K 线图";
    return `${data.input} · 日K`;
  }, [data]);

  const chartSubtitle = useMemo(() => {
    if (!data?.range) return undefined;
    const { from, to, bars } = data.range;
    if (!from || !to) return data.note;
    return `约 ${data.calendar_span_days ?? days} 个自然日窗口 · ${from} ~ ${to} · ${bars} 根`;
  }, [data, days]);

  return (
    <div className="shell shell-app">
      <div className="app-layout">
        <aside className="app-sidebar" aria-label="主导航">
          <div className="sidebar-brand">
            <div className="sidebar-logo" aria-hidden>
              T
            </div>
            <h1 className="title sidebar-title">{APP_TITLE}</h1>
            <p className="sidebar-company">
              {TENCENT_NAME} · {TENCENT_SYMBOL.toUpperCase()}
            </p>
            <p className="sidebar-tagline">{APP_TAGLINE}</p>
          </div>
          <ModuleNav active={activeModule} onChange={setActiveModule} />
        </aside>

        <main className="app-main">
          <RiskWorkflowBar
            active={activeModule}
            onChange={setActiveModule}
            hasIdentification={riskIdentificationResult !== null}
            hasAssessment={riskAssessmentResult !== null}
          />
          <div
            className={`module-pane ${activeModule === "dashboard" ? "is-active" : ""}`}
            aria-hidden={activeModule !== "dashboard"}
          >
            <CompanyDashboard
              symbol={symbol}
              setSymbol={setSymbol}
              days={days}
              setDays={setDays}
              newsPerDay={newsPerDay}
              setNewsPerDay={setNewsPerDay}
              industryPtCode={industryPtCode}
              setIndustryPtCode={setIndustryPtCode}
              loadingPanel={loadingPanel}
              panelLoaded={panelLoaded}
              onLoadPanel={loadDashboardPanel}
              defaultDays={DEFAULT_DAYS}
              defaultNewsPerDay={DEFAULT_NEWS_PER_DAY}
              data={data}
              stockNews={stockNews}
              industryNews={industryNews}
              quoteMetrics={quoteMetrics}
              fundamentals={fundamentals}
              quoteMetricsErr={quoteMetricsErr}
              fundamentalsErr={fundamentalsErr}
              klineErr={klineErr}
              chartTitle={chartTitle}
              chartSubtitle={chartSubtitle}
            />
          </div>

          <div
            className={`module-pane ${activeModule === "identification" ? "is-active" : ""}`}
            aria-hidden={activeModule !== "identification"}
          >
            <RiskIdentificationPanel
              symbol={symbol}
              days={days}
              newsPerDay={newsPerDay}
              industryPtCode={industryPtCode}
              identificationResult={riskIdentificationResult}
              onIdentificationResultChange={onIdentificationResultChange}
            />
          </div>

          <div
            className={`module-pane ${activeModule === "assessment" ? "is-active" : ""}`}
            aria-hidden={activeModule !== "assessment"}
          >
            <RiskAssessmentPanel
              dashboardSymbol={symbol}
              identificationResult={riskIdentificationResult}
              assessmentResult={riskAssessmentResult}
              onAssessmentResultChange={onAssessmentResultChange}
            />
          </div>

          <div
            className={`module-pane ${activeModule === "response" ? "is-active" : ""}`}
            aria-hidden={activeModule !== "response"}
          >
            <RiskResponsePanel
              symbol={symbol}
              identificationResult={riskIdentificationResult}
              assessmentResult={riskAssessmentResult}
            />
          </div>
        </main>
      </div>
    </div>
  );
}
