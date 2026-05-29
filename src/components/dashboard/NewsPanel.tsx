import type { NewsItem, NewsListResponse } from "../../types";
import "./NewsPanel.css";

function sentimentClass(s: NewsItem["sentiment"]): string {
  if (s === "positive") return "news-sent-positive";
  if (s === "negative") return "news-sent-negative";
  if (s === "neutral") return "news-sent-neutral";
  return "";
}

type Props = {
  stock: NewsListResponse | null;
  industry: NewsListResponse | null;
  loading: boolean;
};

function NewsColumn({
  title,
  subtitle,
  data,
  loading,
}: {
  title: string;
  subtitle?: string;
  data: NewsListResponse | null;
  loading: boolean;
}) {
  const err = data?.error;
  const items = data?.items ?? [];
  const meta = data?.note
    ? data.note
    : data?.time_window
      ? `窗口截止：${data.time_window.cutoff_local}`
      : null;
  const sentHint =
    data?.sentiment_skipped === "no_api_key"
      ? "情感分析未启用：请在后端设置 SILICONFLOW_API_KEY。"
      : data?.sentiment_error
        ? `情感分析异常：${data.sentiment_error}`
        : null;

  return (
    <div className="news-col">
      <div className="news-col-head">
        <h3 className="news-col-title">{title}</h3>
        {subtitle ? <p className="news-col-sub">{subtitle}</p> : null}
      </div>
      {loading ? <p className="news-muted">加载中…</p> : null}
      {!loading && err ? <p className="news-col-err">{err}</p> : null}
      {!loading && !err && items.length === 0 ? (
        <p className="news-muted">暂无新闻</p>
      ) : null}
      {!loading && !err && items.length > 0 ? (
        <ul className="news-list">
          {items.map((it, idx) => (
            <li key={`${it.id ?? it.url ?? idx}`} className="news-li">
              <div className="news-li-top">
                {it.url ? (
                  <a
                    className={`news-link ${sentimentClass(it.sentiment)}`.trim()}
                    href={String(it.url)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {it.title ?? "（无标题）"}
                  </a>
                ) : (
                  <span
                    className={`news-title-fallback ${sentimentClass(it.sentiment)}`.trim()}
                  >
                    {it.title ?? "（无标题）"}
                  </span>
                )}
              </div>
              <div className="news-li-meta">
                {it.pub_time != null && it.pub_time !== "" ? (
                  <span className="news-time">{String(it.pub_time)}</span>
                ) : null}
                {it.src ? <span className="news-src">{String(it.src)}</span> : null}
              </div>
            </li>
          ))}
        </ul>
      ) : null}
      {!loading && sentHint ? <p className="news-foot news-foot-warn">{sentHint}</p> : null}
      {!loading && meta ? <p className="news-foot">{meta}</p> : null}
    </div>
  );
}

export function NewsPanel({ stock, industry, loading }: Props) {
  const indSubtitle =
    industry?.pt_code != null
      ? `${industry.pt_resolved_from === "cli" ? "手动" : "解析"} pt：${industry.pt_code}`
      : undefined;

  return (
    <section className="news-module" aria-label="新闻">
      <h2 className="news-module-title">新闻</h2>
      <p className="news-module-desc">
        与上方 K 线共用自然日窗口；按<strong>日历日</strong>取样，每天最多展示若干条（默认取该日内较新的稿件）。
        标题颜色：
        <span className="news-legend news-sent-positive">利好</span>
        <span className="news-legend news-sent-negative">利空</span>
        <span className="news-legend news-sent-neutral">中性</span>
        （需配置 <code className="news-code">SILICONFLOW_API_KEY</code>）。
      </p>
      <div className="news-grid">
        <NewsColumn title="个股新闻" data={stock} loading={loading} />
        <NewsColumn
          title="行业新闻"
          subtitle={indSubtitle}
          data={industry}
          loading={loading}
        />
      </div>
    </section>
  );
}
