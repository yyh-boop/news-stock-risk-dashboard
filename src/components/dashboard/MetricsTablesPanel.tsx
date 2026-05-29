import "./MetricsTablesPanel.css";

/** 腾讯 qt.gtimg 行情聚合 JSON（见 fetch_quote_metrics） */
export type QuoteMetricsPayload = {
  input?: string;
  api_symbol?: string;
  gu_gp_url?: string;
  qt_gtimg_url?: string;
  market?: string;
  name?: string;
  code?: string;
  总市值_亿元?: number | null;
  流通市值_亿元?: number | null;
  换手率_百分比?: number | null;
  市净率?: number | null;
  振幅_百分比?: number | null;
  市盈率_动态?: number | null;
};

/** 东财 MAINFINADATA 快照（见 build_user_financial_snapshot） */
export type FundamentalsPayload = {
  报告期?: string | null;
  报表类型?: string | null;
  货币?: string | null;
  资产负债率_百分比?: number | null;
  流动比率?: number | null;
  利息保障倍数?: number | null;
  每股经营活动产生的现金流量净额?: number | null;
  经营活动产生的现金流量净额_元?: number | null;
  自由现金流_元_FCFF_FORWARD?: number | null;
  自由现金流_元_FCFF_BACK?: number | null;
  应收账款占营业收入比例?: number | null;
  存货周转天数?: number | null;
  商誉占净资产比例?: number | null;
  eastmoney_sec_ucode?: string;
  推算用总股本_股?: number | null;
  notes?: string[];
  [key: string]: unknown;
};

type Props = {
  quote: QuoteMetricsPayload | null;
  fundamentals: FundamentalsPayload | null;
  quoteError: string | null;
  fundamentalsError: string | null;
  loading: boolean;
  /** 公司看板卡片切换：仅行情 / 仅财务 / 两者（默认） */
  mode?: "both" | "quote" | "fundamentals";
};

const QUOTE_ROWS: { key: keyof QuoteMetricsPayload; label: string }[] = [
  { key: "name", label: "名称" },
  { key: "code", label: "代码" },
  { key: "market", label: "市场" },
  { key: "总市值_亿元", label: "总市值（亿元）" },
  { key: "流通市值_亿元", label: "流通市值（亿元）" },
  { key: "换手率_百分比", label: "换手率（%）" },
  { key: "市净率", label: "市净率（PB）" },
  { key: "振幅_百分比", label: "振幅（%）" },
  { key: "市盈率_动态", label: "市盈率（动态）" },
  { key: "api_symbol", label: "行情代码" },
  { key: "gu_gp_url", label: "腾讯个股页" },
  { key: "qt_gtimg_url", label: "行情接口" },
];

const FUND_ROWS: { key: keyof FundamentalsPayload; label: string }[] = [
  { key: "报告期", label: "报告期" },
  { key: "报表类型", label: "报表类型" },
  { key: "货币", label: "货币" },
  { key: "eastmoney_sec_ucode", label: "东财 SECUCODE" },
  { key: "推算用总股本_股", label: "推算用总股本（股）" },
  { key: "资产负债率_百分比", label: "资产负债率（%，数值即百分比）" },
  { key: "流动比率", label: "流动比率" },
  { key: "利息保障倍数", label: "利息保障倍数" },
  { key: "每股经营活动产生的现金流量净额", label: "每股经营活动现金流量净额" },
  { key: "经营活动产生的现金流量净额_元", label: "经营活动现金流量净额（元）" },
  { key: "自由现金流_元_FCFF_FORWARD", label: "自由现金流 FCFF 前向（元）" },
  { key: "自由现金流_元_FCFF_BACK", label: "自由现金流 FCFF 后向（元）" },
  { key: "应收账款占营业收入比例", label: "应收账款／营业收入" },
  { key: "存货周转天数", label: "存货周转天数" },
  { key: "商誉占净资产比例", label: "商誉／净资产" },
];

function formatMetric(label: string, raw: unknown): string {
  if (raw === null || raw === undefined || raw === "") return "—";
  if (typeof raw === "string") {
    if (/^https?:\/\//i.test(raw)) return raw;
    return raw;
  }
  if (typeof raw === "number" && Number.isFinite(raw)) {
    if (
      label.includes("亿元") ||
      label.includes("百分比") ||
      label.includes("换手") ||
      label.includes("振幅") ||
      label.includes("市净率") ||
      label.includes("市盈率") ||
      label.includes("比率") ||
      label.includes("倍数") ||
      label.includes("／") ||
      label.includes("天数")
    ) {
      return raw.toLocaleString("zh-CN", {
        maximumFractionDigits: 4,
        minimumFractionDigits: 0,
      });
    }
    if (label.includes("元）") || label.includes("股本")) {
      return raw.toLocaleString("zh-CN", {
        maximumFractionDigits: 2,
        minimumFractionDigits: 0,
      });
    }
    return raw.toLocaleString("zh-CN", { maximumFractionDigits: 6 });
  }
  return String(raw);
}

function MetricRow({
  label,
  valueKey,
  data,
}: {
  label: string;
  valueKey: string;
  data: Record<string, unknown>;
}) {
  const raw = data[valueKey];
  const text = formatMetric(label, raw);
  const isUrl = typeof raw === "string" && /^https?:\/\//i.test(raw);

  return (
    <tr className="metrics-data-row">
      <th scope="row" className="metrics-row-label">
        {label}
      </th>
      <td className="metrics-row-value">
        {isUrl ? (
          <a className="metrics-link" href={raw} target="_blank" rel="noreferrer">
            {text.length > 56 ? `${text.slice(0, 54)}…` : text}
          </a>
        ) : (
          text
        )}
      </td>
    </tr>
  );
}

export function MetricsTablesPanel({
  quote,
  fundamentals,
  quoteError,
  fundamentalsError,
  loading,
  mode = "both",
}: Props) {
  const notes = fundamentals?.notes;
  const showQuote = mode === "both" || mode === "quote";
  const showFundamentals = mode === "both" || mode === "fundamentals";

  return (
    <section
      className="module metrics-module"
      aria-label={showQuote && showFundamentals ? "行情与财务指标" : showQuote ? "实时行情指标" : "财务指标"}
    >
      {showQuote ? (
        <>
          <h2 className="module-title">实时行情指标（腾讯）</h2>
          {quoteError ? (
            <p className="metrics-banner metrics-banner-err">{quoteError}</p>
          ) : null}
          {!quote && !quoteError && loading ? (
            <p className="metrics-muted">加载中…</p>
          ) : null}
          {quote ? (
            <div className="metrics-table-wrap">
              <table className="metrics-table">
                <thead>
                  <tr>
                    <th scope="col" className="metrics-thead-th">
                      指标项
                    </th>
                    <th scope="col" className="metrics-thead-th">
                      数值
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {QUOTE_ROWS.map(({ key, label }) => (
                    <MetricRow
                      key={String(key)}
                      label={label}
                      valueKey={String(key)}
                      data={quote as Record<string, unknown>}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </>
      ) : null}

      {showFundamentals ? (
        <>
          <h2
            className={`module-title ${showQuote ? "metrics-second-title" : ""}`}
          >
            财务指标最新一期（东方财富 F10）
          </h2>
          {fundamentalsError ? (
            <p className="metrics-banner metrics-banner-err">{fundamentalsError}</p>
          ) : null}
          {!fundamentals && !fundamentalsError && loading ? (
            <p className="metrics-muted">加载中…</p>
          ) : null}
          {fundamentals ? (
            <>
              <div className="metrics-table-wrap">
                <table className="metrics-table">
                  <thead>
                    <tr>
                      <th scope="col" className="metrics-thead-th">
                        指标项
                      </th>
                      <th scope="col" className="metrics-thead-th">
                        数值
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {FUND_ROWS.map(({ key, label }) => (
                      <MetricRow
                        key={String(key)}
                        label={label}
                        valueKey={String(key)}
                        data={fundamentals as Record<string, unknown>}
                      />
                    ))}
                  </tbody>
                </table>
              </div>
              {notes && notes.length > 0 ? (
                <div className="metrics-notes">
                  <div className="metrics-notes-title">口径说明</div>
                  <ul>
                    {notes.map((n, i) => (
                      <li key={i}>{n}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </>
          ) : null}
        </>
      ) : null}
    </section>
  );
}
