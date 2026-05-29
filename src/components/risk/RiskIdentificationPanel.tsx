import { useCallback, useState } from "react";
import type {
  RiskIdentItem,
  RiskIdentificationResponse,
  RiskIdentSwotBlock,
} from "../../types";
import "./RiskIdentificationPanel.css";

type Props = {
  symbol: string;
  days: number;
  newsPerDay: number;
  industryPtCode: string;
  /** 由 App 持久化：切换模块后不丢失 */
  identificationResult: RiskIdentificationResponse | null;
  onIdentificationResultChange: (data: RiskIdentificationResponse) => void;
};

async function postRiskIdentification(
  body: Props,
): Promise<RiskIdentificationResponse> {
  const res = await fetch("/api/risk-identification", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      symbol: body.symbol.trim(),
      days: body.days,
      news_per_day: body.newsPerDay,
      industry_pt_code: body.industryPtCode.trim() || null,
    }),
  });
  const text = await res.text().catch(() => "");
  if (!res.ok) {
    throw new Error(`${res.status} ${text}`.trim());
  }
  try {
    return JSON.parse(text) as RiskIdentificationResponse;
  } catch {
    throw new Error(text || `解析 JSON 失败 (${res.status})`);
  }
}

/** 科技感图标（星芒 + 扫描感线条） */
function TechSparklesIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="m12 3-1.9 5.8a2 2 0 0 1-1.27 1.27L3 12l5.83 1.92a2 2 0 0 1 1.27 1.27L12 21l1.92-5.81a2 2 0 0 1 1.27-1.27L21 12l-5.81-1.92a2 2 0 0 1-1.27-1.27L12 3Z" />
      <path d="M5 3v2M19 19v2M3 5h2M19 19h2" opacity="0.55" />
    </svg>
  );
}

type SwotVariant = "S" | "W" | "O" | "T";

const SWOT_CARD_STYLES: Record<
  SwotVariant,
  { bar: string; bg: string; marker: string }
> = {
  S: {
    bar: "border-t-4 border-green-500",
    bg: "bg-gradient-to-b from-green-500/5 to-transparent",
    marker: "marker:text-green-500",
  },
  W: {
    bar: "border-t-4 border-orange-500",
    bg: "bg-gradient-to-b from-orange-500/5 to-transparent",
    marker: "marker:text-orange-500",
  },
  O: {
    bar: "border-t-4 border-cyan-500",
    bg: "bg-gradient-to-b from-cyan-500/5 to-transparent",
    marker: "marker:text-cyan-500",
  },
  T: {
    bar: "border-t-4 border-red-500",
    bg: "bg-gradient-to-b from-red-500/5 to-transparent",
    marker: "marker:text-red-500",
  },
};

function SwotQuadrant({
  variant,
  title,
  items,
  className = "",
}: {
  variant: SwotVariant;
  title: string;
  items: string[];
  className?: string;
}) {
  const st = SWOT_CARD_STYLES[variant];
  return (
    <div
      className={`flex h-full min-h-[120px] flex-col p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)] backdrop-blur-[1px] ${st.bar} ${st.bg} ${className}`}
    >
      <h4 className="mb-2 text-[0.65rem] font-bold uppercase tracking-[0.12em] text-slate-400">
        {title}
      </h4>
      {items.length === 0 ? (
        <p className="m-0 text-sm text-slate-600">—</p>
      ) : (
        <ul
          className={`m-0 list-disc space-y-2 pl-4 text-[0.8125rem] leading-relaxed text-slate-200 ${st.marker}`}
        >
          {items.map((x, i) => (
            <li key={i}>{x}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function SwotMatrix({ swot }: { swot: RiskIdentSwotBlock }) {
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <h3 className="m-0 text-sm font-semibold uppercase tracking-[0.14em] text-slate-500">
        SWOT 矩阵
      </h3>
      <div className="overflow-hidden rounded-xl border border-slate-600/70 bg-slate-950/25">
        <div className="grid w-full grid-cols-[minmax(3.25rem,auto)_minmax(0,1fr)_minmax(0,1fr)] grid-rows-[auto_minmax(130px,auto)_minmax(130px,auto)]">
          <div
            className="border-b border-r border-slate-700/70 bg-slate-900/60"
            aria-hidden
          />
          <div className="flex items-center justify-center border-b border-r border-slate-700/70 bg-slate-900/70 px-2 py-2.5 text-center text-[0.65rem] font-bold uppercase tracking-[0.08em] text-slate-500">
            内部因素
          </div>
          <div className="flex items-center justify-center border-b border-slate-700/70 bg-slate-900/70 px-2 py-2.5 text-center text-[0.65rem] font-bold uppercase tracking-[0.08em] text-slate-500">
            外部因素
          </div>

          <div className="flex items-center justify-center border-b border-r border-slate-700/70 bg-emerald-950/25 px-1.5 py-2 text-center text-[0.72rem] font-bold leading-snug text-emerald-400/95">
            有利
          </div>
          <div className="border-r border-b border-slate-700/70">
            <SwotQuadrant variant="S" title="优势 (S)" items={swot.优势 ?? []} />
          </div>
          <div className="border-b border-slate-700/70">
            <SwotQuadrant variant="O" title="机会 (O)" items={swot.机会 ?? []} />
          </div>

          <div className="flex items-center justify-center border-r border-slate-700/70 bg-orange-950/20 px-1.5 py-2 text-center text-[0.72rem] font-bold leading-snug text-orange-400/95">
            不利
          </div>
          <div className="border-r border-slate-700/70">
            <SwotQuadrant variant="W" title="劣势 (W)" items={swot.劣势 ?? []} />
          </div>
          <div className="min-w-0">
            <SwotQuadrant variant="T" title="威胁 (T)" items={swot.威胁 ?? []} />
          </div>
        </div>
      </div>
    </div>
  );
}

function SwotBadge({ label }: { label: string }) {
  const raw = (label || "").trim();
  if (!raw || raw === "—") {
    return <span className="text-xs text-slate-500">—</span>;
  }

  if (raw.includes("劣势") || raw === "W" || raw.toLowerCase() === "weakness") {
    return (
      <span className="inline-flex rounded-md border border-orange-500/30 bg-orange-500/20 px-2 py-1 text-xs font-medium text-orange-400">
        {raw}
      </span>
    );
  }

  if (raw.includes("威胁") || raw === "T" || raw.toLowerCase() === "threat") {
    return (
      <span
        className="inline-flex rounded-md border border-red-500/30 bg-red-500/20 px-2 py-1 text-xs font-medium text-red-400 motion-safe:animate-risk-threat-breathe"
      >
        {raw}
      </span>
    );
  }

  if (raw.includes("优势") || raw === "S" || raw.toLowerCase() === "strength") {
    return (
      <span className="inline-flex rounded-md border border-green-500/30 bg-green-500/20 px-2 py-1 text-xs font-medium text-green-400">
        {raw}
      </span>
    );
  }

  if (raw.includes("机会") || raw === "O" || raw.toLowerCase() === "opportunity") {
    return (
      <span className="inline-flex rounded-md border border-cyan-500/30 bg-cyan-500/20 px-2 py-1 text-xs font-medium text-cyan-400">
        {raw}
      </span>
    );
  }

  return (
    <span className="inline-flex rounded-md border border-slate-500/30 bg-slate-500/15 px-2 py-1 text-xs text-slate-300">
      {raw}
    </span>
  );
}

function ChevronToggle({ open }: { open: boolean }) {
  return (
    <svg
      className={`h-4 w-4 shrink-0 opacity-90 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden
    >
      <path d="m6 9 6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const RISK_CATEGORIES = ["财务风险", "市场风险", "舆情风险"] as const;
type RiskCategory = (typeof RISK_CATEGORIES)[number];

function RiskLayerAccordion({
  risks,
}: {
  risks: {
    财务风险: RiskIdentItem[];
    市场风险: RiskIdentItem[];
    舆情风险: RiskIdentItem[];
  };
}) {
  const [expanded, setExpanded] = useState<Record<RiskCategory, boolean>>({
    财务风险: true,
    市场风险: false,
    舆情风险: false,
  });

  const toggle = (cat: RiskCategory) =>
    setExpanded((prev) => ({ ...prev, [cat]: !prev[cat] }));

  return (
    <aside className="flex min-w-0 flex-col gap-3" aria-label="风险分层">
      <h3 className="m-0 text-sm font-semibold uppercase tracking-[0.14em] text-slate-500">
        风险分层
      </h3>
      <div className="flex flex-col gap-2">
        {RISK_CATEGORIES.map((cat) => {
          const rows = risks[cat] ?? [];
          const open = expanded[cat];
          return (
            <div
              key={cat}
              className="overflow-hidden rounded-xl border border-slate-700/70 bg-slate-950/35 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)]"
            >
              <button
                type="button"
                onClick={() => toggle(cat)}
                className="risk-panel-head-btn flex w-full items-center gap-3 rounded-none px-4 py-3.5 text-left shadow-inner outline-none ring-0 transition focus-visible:ring-2 focus-visible:ring-white/40"
                aria-expanded={open}
              >
                <span className="flex min-w-0 flex-1 items-center gap-2 pl-1 text-[0.95rem] font-bold">
                  <span
                    className="inline-block h-2 w-2 shrink-0 rounded-full"
                    style={{
                      backgroundColor:
                        cat === "财务风险"
                          ? "#38bdf8"
                          : cat === "市场风险"
                            ? "#fbbf24"
                            : "#e879f9",
                      boxShadow:
                        cat === "财务风险"
                          ? "0 0 8px #38bdf8"
                          : cat === "市场风险"
                            ? "0 0 8px #fbbf24"
                            : "0 0 8px #e879f9",
                    }}
                    aria-hidden
                  />
                  {cat}
                </span>
                <span className="risk-panel-count shrink-0 text-xs tabular-nums">
                  {rows.length} 条
                </span>
                <ChevronToggle open={open} />
              </button>
              {open ? (
                <div className="space-y-3 border-t border-slate-700/70 px-4 py-3">
                  {rows.length === 0 ? (
                    <p className="m-0 text-sm text-slate-600">暂无条目</p>
                  ) : (
                    rows.map((r, i) => (
                      <div
                        key={i}
                        className="rounded-lg border border-slate-800/90 bg-slate-900/45 px-3 py-2.5 transition hover:bg-slate-800/45"
                      >
                        <div className="font-medium text-slate-200">
                          {r.title}
                        </div>
                        {r.description ? (
                          <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
                            {r.description}
                          </p>
                        ) : null}
                        <div className="mt-2">
                          <SwotBadge label={r.swot || "—"} />
                        </div>
                      </div>
                    ))
                  )}
                </div>
              ) : (
                <div className="border-t border-slate-800/80 px-4 py-2">
                  <p className="m-0 truncate font-mono text-[0.72rem] text-slate-500">
                    {rows.length === 0
                      ? "—"
                      : rows.map((r) => r.title).join(" · ")}
                  </p>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </aside>
  );
}

export function RiskIdentificationPanel({
  symbol,
  days,
  newsPerDay,
  industryPtCode,
  identificationResult,
  onIdentificationResultChange,
}: Props) {
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);

  const run = useCallback(async () => {
    const s = symbol.trim();
    if (!s) {
      setErr("请先填写股票代码。");
      return;
    }
    setLoading(true);
    setErr(null);
    try {
      const out = await postRiskIdentification({
        symbol: s,
        days,
        newsPerDay,
        industryPtCode,
      });
      onIdentificationResultChange(out);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [
    symbol,
    days,
    newsPerDay,
    industryPtCode,
    onIdentificationResultChange,
  ]);

  const swot = identificationResult?.analysis?.swot;
  const risks = identificationResult?.analysis?.risks;
  const meta = identificationResult?.input_bundle_meta;

  return (
    <section className="mt-2" aria-label="风险识别">
      <h2 className="module-title">市场风险识别（SWOT）</h2>
      <p className="mb-3 text-[0.9rem] leading-relaxed text-slate-500">
        针对<strong className="text-slate-400">腾讯控股（hk00700）</strong>，将
        <strong className="text-slate-400">实时金额行情</strong>、
        <strong className="text-slate-400">财务快照</strong>与
        <strong className="text-slate-400">个股/行业新闻</strong>
        打包发送至后端，由硅基流动大模型按 SWOT 归纳，并分别列出财务风险、市场风险与舆情风险（各约 2～3
        条）。参数与「公司看板」顶部一致，请先在看板中设定代码与自然日窗口、新闻上限。切换模块后识别结果会保留，可直接进入「风险评估」生成矩阵。
      </p>
      <div className="mb-3 flex flex-wrap gap-x-5 gap-y-2 text-[0.875rem] text-slate-400">
        <span>
          标的：
          <code className="risk-code-inline">{symbol.trim() || "—"}</code>
        </span>
        <span>
          窗口：<strong className="text-slate-300">{days}</strong> 自然日
        </span>
        <span>
          新闻每日上限：
          <strong className="text-slate-300">{newsPerDay}</strong>
        </span>
        {industryPtCode.trim() ? (
          <span>
            ptCode：
            <code className="risk-code-inline">{industryPtCode.trim()}</code>
          </span>
        ) : null}
      </div>
      <button
        type="button"
        onClick={() => void run()}
        disabled={loading}
        className="risk-primary-action-btn group mb-3 inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold shadow-md outline-none ring-2 ring-indigo-400/30 transition hover:shadow-[0_0_15px_rgba(79,70,229,0.45)] hover:ring-indigo-300/40 focus-visible:ring-4 focus-visible:ring-indigo-300/50 disabled:hover:shadow-none"
      >
        <TechSparklesIcon className="h-[18px] w-[18px] shrink-0 text-white opacity-95 transition group-hover:opacity-100" />
        {loading ? "分析中（可能需数十秒）…" : "启动 SWOT 风险识别"}
      </button>

      {err ? (
        <div className="banner banner-err mb-3">{err}</div>
      ) : null}

      {meta ? (
        <p className="mb-4 font-mono text-[0.8rem] leading-relaxed text-slate-400">
          数据摘要：{meta.quote_name ?? "—"} · K 线条数 {meta.kline_bars ?? "—"} ·
          个股新闻 {meta.stock_news_count ?? 0} 条 · 行业新闻{" "}
          {meta.industry_news_count ?? 0} 条
          {meta.fundamentals_error ? (
            <span className="text-amber-400/90">
              {" "}
              （财务快照不可用：{meta.fundamentals_error}）
            </span>
          ) : null}
        </p>
      ) : null}

      {swot || risks ? (
        <div className="mb-5 flex flex-col gap-8 lg:flex-row lg:items-stretch lg:gap-8">
          {swot ? (
            <div className={risks ? "min-w-0 flex-1" : "w-full"}>
              <SwotMatrix swot={swot} />
            </div>
          ) : null}
          {risks ? (
            <div
              className={
                swot
                  ? "w-full shrink-0 lg:w-[min(100%,400px)] xl:w-[420px]"
                  : "w-full"
              }
            >
              <RiskLayerAccordion risks={risks} />
            </div>
          ) : null}
        </div>
      ) : null}

      {identificationResult?.raw_model_text_preview ? (
        <div className="mt-4">
          <button
            type="button"
            className="link-button"
            onClick={() => setShowPreview((v) => !v)}
          >
            {showPreview ? "收起" : "展开"}模型原文节选（调试）
          </button>
          {showPreview ? (
            <pre className="risk-preview-pre mt-2">{identificationResult.raw_model_text_preview}</pre>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
