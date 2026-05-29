import { useCallback, useState } from "react";
import type {
  RiskAssessmentItem,
  RiskAssessmentResponse,
  RiskIdentificationResponse,
} from "../../types";
import { RiskMatrixChart, categoryColor } from "./RiskMatrixChart";
import "./RiskAssessmentPanel.css";

async function postRiskAssessment(
  symbol: string,
  analysis: RiskIdentificationResponse["analysis"],
): Promise<RiskAssessmentResponse> {
  const res = await fetch("/api/risk-assessment", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ symbol: symbol.trim(), analysis }),
  });
  const text = await res.text().catch(() => "");
  if (!res.ok) {
    throw new Error(`${res.status} ${text}`.trim());
  }
  try {
    return JSON.parse(text) as RiskAssessmentResponse;
  } catch {
    throw new Error(text || `解析 JSON 失败 (${res.status})`);
  }
}

function RiskValueBadge({ r }: { r: number }) {
  if (r >= 15) {
    return (
      <span className="inline-flex items-center justify-center rounded-md border border-red-500/50 bg-red-500/20 px-2 py-0.5 font-mono text-sm font-bold tabular-nums text-red-500 shadow-[0_0_10px_rgba(239,68,68,0.4)]">
        {r}
      </span>
    );
  }
  if (r >= 8) {
    return (
      <span className="inline-flex items-center justify-center rounded-md border border-orange-500/50 bg-orange-500/20 px-2 py-0.5 font-mono text-sm font-bold tabular-nums text-orange-400">
        {r}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center justify-center rounded-md bg-slate-700 px-2 py-0.5 font-mono text-sm tabular-nums text-slate-400">
      {r}
    </span>
  );
}

function CategoryCell({ category }: { category: string }) {
  const dot = categoryColor(category);
  return (
    <span className="inline-flex items-center text-sm text-slate-200">
      <span
        className="mr-2 inline-block h-2 w-2 shrink-0 rounded-full"
        style={{
          backgroundColor: dot,
          boxShadow: `0 0 8px ${dot}`,
        }}
        aria-hidden
      />
      {category}
    </span>
  );
}

const ASSESS_CATS = ["财务风险", "市场风险", "舆情风险"] as const;
type AssessCategory = (typeof ASSESS_CATS)[number];

function bucketAssessCategory(cat: string): AssessCategory {
  const c = cat.trim();
  if (c.startsWith("财务")) return "财务风险";
  if (c.startsWith("市场")) return "市场风险";
  return "舆情风险";
}

function groupAssessmentByCategory(
  items: RiskAssessmentItem[],
): Record<AssessCategory, RiskAssessmentItem[]> {
  const out: Record<AssessCategory, RiskAssessmentItem[]> = {
    财务风险: [],
    市场风险: [],
    舆情风险: [],
  };
  for (const it of items) {
    out[bucketAssessCategory(it.category)].push(it);
  }
  return out;
}

function AssessChevron({ open }: { open: boolean }) {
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

function RiskAssessmentBucketCards({
  grouped,
}: {
  grouped: Record<AssessCategory, RiskAssessmentItem[]>;
}) {
  const [expanded, setExpanded] = useState<Record<AssessCategory, boolean>>({
    财务风险: true,
    市场风险: false,
    舆情风险: false,
  });

  const toggle = (cat: AssessCategory) =>
    setExpanded((prev) => ({ ...prev, [cat]: !prev[cat] }));

  return (
    <div className="flex flex-col gap-3" aria-label="按类别查看评估明细">
      <h3 className="m-0 text-sm font-semibold uppercase tracking-[0.12em] text-slate-500">
        评估明细（按风险类别）
      </h3>
      <div className="flex flex-col gap-3">
        {ASSESS_CATS.map((cat) => {
          const rows = grouped[cat] ?? [];
          const open = expanded[cat];
          return (
            <div
              key={cat}
              className="overflow-hidden rounded-xl border border-slate-700/70 bg-slate-950/40 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)]"
            >
              <button
                type="button"
                onClick={() => toggle(cat)}
                className="risk-panel-head-btn flex w-full items-center gap-3 rounded-none px-4 py-3.5 text-left shadow-inner outline-none focus-visible:ring-2 focus-visible:ring-white/40"
                aria-expanded={open}
              >
                <span className="flex min-w-0 flex-1 items-center gap-2 pl-1 text-[0.95rem] font-bold">
                  <span
                    className="inline-block h-2 w-2 shrink-0 rounded-full"
                    style={{
                      backgroundColor: categoryColor(cat),
                      boxShadow: `0 0 8px ${categoryColor(cat)}`,
                    }}
                    aria-hidden
                  />
                  {cat}
                </span>
                <span className="risk-panel-count shrink-0 text-xs tabular-nums">
                  {rows.length} 条
                </span>
                <AssessChevron open={open} />
              </button>
              {open ? (
                <div className="space-y-3 border-t border-slate-700/70 px-4 py-4">
                  {rows.length === 0 ? (
                    <p className="m-0 text-sm text-slate-500">该类别暂无点位</p>
                  ) : (
                    rows.map((it) => {
                      const critical = it.risk_value >= 15;
                      return (
                        <div
                          key={it.id}
                          className={`rounded-lg border border-slate-800/90 bg-slate-900/50 px-3 py-3 transition hover:bg-slate-800/40 ${critical ? "border-l-2 border-l-red-500 bg-red-950/20" : ""}`}
                        >
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                            <span className="inline-block rounded border border-slate-700 bg-slate-800 px-2 py-1 font-mono text-xs text-slate-300">
                              {it.id}
                            </span>
                            <CategoryCell category={it.category} />
                            <span className="min-w-0 flex-1 basis-[min(100%,14rem)] font-medium text-slate-200">
                              {it.title}
                            </span>
                            <span className="font-mono text-sm tabular-nums text-slate-400">
                              P {it.probability}
                            </span>
                            <span className="font-mono text-sm tabular-nums text-slate-400">
                              I {it.impact}
                            </span>
                            <RiskValueBadge r={it.risk_value} />
                          </div>
                          <p className="mt-2.5 text-sm leading-relaxed text-slate-400">
                            {it.rationale}
                          </p>
                        </div>
                      );
                    })
                  )}
                </div>
              ) : (
                <div className="border-t border-slate-800/90 px-4 py-2.5">
                  <p className="m-0 text-[0.72rem] leading-relaxed text-slate-500">
                    {rows.length === 0
                      ? "暂无条目"
                      : rows.map((r) => r.title).join(" · ")}
                  </p>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

type Props = {
  /** 公司看板当前代码，用于与缓存的识别标的比对提示 */
  dashboardSymbol: string;
  identificationResult: RiskIdentificationResponse | null;
  assessmentResult: RiskAssessmentResponse | null;
  onAssessmentResultChange: (data: RiskAssessmentResponse | null) => void;
};

export function RiskAssessmentPanel({
  dashboardSymbol,
  identificationResult,
  assessmentResult,
  onAssessmentResultChange,
}: Props) {
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const identSym = identificationResult?.symbol?.trim() ?? "";
  const dashSym = dashboardSymbol.trim();
  const symbolMismatch =
    Boolean(identSym && dashSym && identSym.toLowerCase() !== dashSym.toLowerCase());

  const run = useCallback(async () => {
    if (!identificationResult?.analysis) {
      setErr("请先在「风险识别」中生成结果。");
      return;
    }
    const sym = identificationResult.symbol.trim();
    if (!sym) {
      setErr("识别结果缺少标的代码。");
      return;
    }
    setLoading(true);
    setErr(null);
    try {
      const out = await postRiskAssessment(sym, identificationResult.analysis);
      onAssessmentResultChange(out);
    } catch (e) {
      onAssessmentResultChange(null);
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [identificationResult, onAssessmentResultChange]);

  const items = assessmentResult?.items ?? [];
  const groupedItems =
    items.length > 0 ? groupAssessmentByCategory(items) : null;

  return (
    <section className="module risk-assessment-module" aria-label="风险评估">
      <h2 className="module-title">市场风险评估（风险矩阵）</h2>
      <p className="risk-assessment-intro">
        将「风险识别」产出的三类风险条目提交至后端，由模型评估每条的发生概率 <strong>P</strong> 与发生影响{" "}
        <strong>I</strong>（均为 1–5 整数），并按{" "}
        <strong>风险值 R = P × I</strong>{" "}
        映射到矩阵散点图；背景分区标示监视 / 警戒 / 预警强度。
      </p>

      {symbolMismatch ? (
        <div className="banner hint-banner risk-assessment-hint">
          当前看板代码为 <code>{dashSym || "—"}</code>，缓存的识别结果为{" "}
          <code>{identSym}</code>。矩阵基于后者；若已换股请先在看板执行加载并在识别页重新分析。
        </div>
      ) : null}

      <button
        className="btn btn-risk-assess risk-primary-action-btn appearance-none"
        type="button"
        onClick={() => void run()}
        disabled={loading || !identificationResult}
      >
        {loading ? "评估中（调用模型）…" : "基于识别结果运行风险评估"}
      </button>

      {assessmentResult ? (
        <p className="risk-assessment-meta">
          标的 <code>{assessmentResult.symbol}</code>
          {assessmentResult.model ? (
            <>
              {" "}
              · 模型{" "}
              <span className="risk-assessment-model">{assessmentResult.model}</span>
            </>
          ) : null}{" "}
          · 共 {items.length} 条点位
        </p>
      ) : null}

      {err ? (
        <div className="banner banner-err risk-assessment-err">{err}</div>
      ) : null}

      {items.length > 0 && groupedItems ? (
        <>
          <RiskMatrixChart items={items} />
          <RiskAssessmentBucketCards grouped={groupedItems} />
        </>
      ) : null}
    </section>
  );
}
