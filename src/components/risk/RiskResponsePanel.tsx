import { motion } from "framer-motion";
import { useCallback, useEffect, useMemo, useState } from "react";
import type {
  FourTActionRow,
  RiskAssessmentItem,
  RiskAssessmentResponse,
  RiskDelphiResponse,
  RiskIdentificationResponse,
} from "../../types";

type Props = {
  symbol: string;
  identificationResult: RiskIdentificationResponse | null;
  assessmentResult: RiskAssessmentResponse | null;
};

function buildCompanyInfo(
  symbol: string,
  identificationResult: RiskIdentificationResponse | null,
  selected: RiskAssessmentItem | null,
): string {
  const lines: string[] = [`标的代码：${symbol.trim() || "—"}`];
  const meta = identificationResult?.input_bundle_meta;
  if (meta) {
    lines.push(
      `数据摘要：名称 ${meta.quote_name ?? "—"}；K线 ${meta.kline_bars ?? "—"} 根；个股新闻 ${meta.stock_news_count ?? 0}；行业新闻 ${meta.industry_news_count ?? 0}`,
    );
    if (meta.fundamentals_error) {
      lines.push(`财务快照：${meta.fundamentals_error}`);
    }
  }
  const swot = identificationResult?.analysis?.swot;
  if (swot) {
    const t = (swot.威胁 ?? []).slice(0, 4).join("；");
    if (t) lines.push(`SWOT 威胁摘录：${t}`);
  }
  if (selected) {
    lines.push(
      `选中风险（${selected.category}）：${selected.title}\n说明：${selected.description}`,
    );
    if (selected.swot) lines.push(`SWOT 归属：${selected.swot}`);
    lines.push(`矩阵打分：P=${selected.probability} I=${selected.impact} R=${selected.risk_value}`);
  }
  return lines.join("\n").slice(0, 15000);
}

/** 仅左侧彩色竖线区分部门 */
function deptBorderLeft(role: string): string {
  if (role.includes("战略")) return "border-l-purple-500";
  if (role.includes("舆情")) return "border-l-cyan-500";
  if (role.includes("经营")) return "border-l-orange-500";
  return "border-l-slate-500";
}

function deptNameClass(role: string): string {
  if (role.includes("战略")) return "text-purple-300";
  if (role.includes("舆情")) return "text-cyan-300";
  if (role.includes("经营")) return "text-orange-300";
  return "text-slate-300";
}

function strategyHugeBadge(strategyChoice: string): string {
  const s = strategyChoice.toLowerCase();
  if (s.includes("terminate") || strategyChoice.includes("终止")) {
    return "border border-red-400/55 bg-red-600 px-3 py-2 text-xs font-black uppercase tracking-wide text-white shadow-[0_0_22px_rgba(239,68,68,0.45)]";
  }
  if (s.includes("transfer") || strategyChoice.includes("转移")) {
    return "border border-sky-400/55 bg-sky-600 px-3 py-2 text-xs font-black uppercase tracking-wide text-white shadow-[0_0_20px_rgba(14,165,233,0.38)]";
  }
  if (s.includes("treat") || strategyChoice.includes("降低")) {
    return "border border-blue-400/55 bg-blue-600 px-3 py-2 text-xs font-black uppercase tracking-wide text-white shadow-[0_0_22px_rgba(37,99,235,0.48)]";
  }
  if (s.includes("tolerate") || strategyChoice.includes("承受")) {
    return "border border-amber-400/55 bg-amber-600 px-3 py-2 text-xs font-black uppercase tracking-wide text-white shadow-[0_0_18px_rgba(245,158,11,0.38)]";
  }
  return "border border-violet-400/45 bg-violet-700 px-3 py-2 text-xs font-black uppercase tracking-wide text-white shadow-[0_0_16px_rgba(139,92,246,0.35)]";
}

function ResidualGaugeIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      aria-hidden
    >
      <circle cx="12" cy="12" r="9" strokeWidth="1.5" opacity="0.35" />
      <path
        d="M12 5v4M12 12l3 2"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <circle cx="12" cy="17" r="1.25" fill="currentColor" />
    </svg>
  );
}

function FourTActionCard({ row, idx }: { row: FourTActionRow; idx: number }) {
  const badgeCls = strategyHugeBadge(row.strategy_choice);
  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.05 * idx, duration: 0.35 }}
      className="overflow-hidden rounded-xl border border-slate-700/65 bg-slate-950/55 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]"
    >
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800/90 bg-slate-900/35 px-3 py-3 sm:px-4">
        <p className="min-w-0 flex-1 text-sm font-semibold leading-snug text-white">
          {row.specific_action}
        </p>
        <span
          className={`max-w-[min(100%,220px)] shrink-0 rounded-lg text-center leading-tight ${badgeCls}`}
        >
          {row.strategy_choice}
        </span>
      </header>
      <div className="flex flex-wrap gap-2 px-3 py-2.5 sm:px-4">
        <span className="inline-flex items-center gap-1 rounded-md bg-slate-800 px-2 py-1 text-xs text-slate-400">
          👤 {row.owner || "—"}
        </span>
        <span className="inline-flex items-center gap-1 rounded-md bg-slate-800 px-2 py-1 text-xs text-slate-400">
          📅 {row.timeline || "—"}
        </span>
        <span className="inline-flex items-center gap-1 rounded-md bg-slate-800 px-2 py-1 text-xs text-slate-400">
          💰 {row.budget || "—"}
        </span>
      </div>
      <footer className="border-t border-slate-800/80 bg-black/25 px-3 py-2.5 sm:px-4">
        <p className="flex gap-2 text-sm leading-relaxed text-slate-500">
          <ResidualGaugeIcon className="mt-0.5 h-4 w-4 shrink-0 text-slate-600" />
          <span>{row.residual_risk_assessment}</span>
        </p>
      </footer>
    </motion.article>
  );
}

async function postDelphi(
  riskName: string,
  companyInfo: string,
): Promise<RiskDelphiResponse> {
  const res = await fetch("/api/risk-response/delphi", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      risk_name: riskName.trim(),
      company_info: companyInfo,
    }),
  });
  const text = await res.text().catch(() => "");
  if (!res.ok) throw new Error(`${res.status} ${text}`.trim());
  return JSON.parse(text) as RiskDelphiResponse;
}

const chatContainer = {
  hidden: {},
  show: {
    transition: { staggerChildren: 0.14 },
  },
};

const chatItem = {
  hidden: { opacity: 0, y: 10 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.35, ease: [0.22, 1, 0.36, 1] as const },
  },
};

export function RiskResponsePanel({
  symbol,
  identificationResult,
  assessmentResult,
}: Props) {
  const candidates = useMemo(() => {
    const items = assessmentResult?.items ?? [];
    if (!items.length) return [];
    const hi = items.filter((i) => i.risk_value >= 15);
    const pool = hi.length > 0 ? hi : [...items].sort((a, b) => b.risk_value - a.risk_value).slice(0, 3);
    return [...pool].sort((a, b) => b.risk_value - a.risk_value);
  }, [assessmentResult]);

  const [pickId, setPickId] = useState<string>("");
  useEffect(() => {
    if (!candidates.length) {
      setPickId("");
      return;
    }
    if (!pickId || !candidates.some((c) => c.id === pickId)) {
      setPickId(candidates[0].id);
    }
  }, [candidates, pickId]);

  const selected = useMemo(
    () => candidates.find((c) => c.id === pickId) ?? null,
    [candidates, pickId],
  );

  const companyInfo = useMemo(
    () => buildCompanyInfo(symbol, identificationResult, selected),
    [symbol, identificationResult, selected],
  );

  const riskDisplayName = selected
    ? `${selected.title}（${selected.category}·R=${selected.risk_value}）`
    : "";

  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [delphi, setDelphi] = useState<RiskDelphiResponse | null>(null);

  const runDelphi = useCallback(async () => {
    if (!selected) {
      setErr("请先完成风险评估，并选择一条高危风险。");
      return;
    }
    const name = `${selected.title}（${selected.category}）`;
    setLoading(true);
    setErr(null);
    try {
      const out = await postDelphi(name, companyInfo);
      setDelphi(out);
    } catch (e) {
      setDelphi(null);
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [selected, companyInfo]);

  const exportExcel = useCallback(async () => {
    if (!delphi?.four_t_actions?.length || !selected) return;
    const risk_name = riskDisplayName || selected.title;
    const res = await fetch("/api/risk-response/export-excel", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        risk_name,
        four_t_actions: delphi.four_t_actions,
        chat_history: delphi.chat_history,
      }),
    });
    if (!res.ok) {
      const t = await res.text().catch(() => "");
      setErr(`导出失败 ${res.status} ${t}`.trim());
      return;
    }
    const blob = await res.blob();
    const cd = res.headers.get("Content-Disposition");
    let fname = "risk_response_export.xlsx";
    const m = cd?.match(/filename\*=UTF-8''([^;]+)|filename="([^"]+)"/i);
    if (m) {
      try {
        fname = decodeURIComponent(m[1] || m[2] || fname);
      } catch {
        fname = m[2] || fname;
      }
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fname.endsWith(".xlsx") ? fname : `${fname}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
  }, [delphi, selected, riskDisplayName]);

  return (
    <section
      className="mt-2 rounded-xl border border-slate-700/50 bg-slate-900/50 p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)]"
      aria-label="风险应对"
    >
      <h2 className="mb-2 text-lg font-semibold tracking-wide text-slate-100">
        市场风险应对 · 德尔菲圆桌 · 4T 策略
      </h2>
      <p className="mb-4 max-w-4xl text-sm leading-relaxed text-slate-400">
        基于<strong className="text-slate-300">高危风险（R≥15 优先）</strong>
        ，先模拟<strong className="text-purple-200">战略</strong>、
        <strong className="text-cyan-200">舆情</strong>、
        <strong className="text-orange-200">经营</strong>
        三部门圆桌；再输出<strong className="text-slate-200">4T</strong>应对：
        <span className="text-rose-300">Terminate 终止</span> ·{" "}
        <span className="text-sky-300">Transfer 转移</span> ·{" "}
        <span className="text-emerald-300">Treat 降低</span> ·{" "}
        <span className="text-amber-300">Tolerate 承受</span>
        。导出 Excel 含「4T应对策略」工作表。
      </p>

      {!assessmentResult?.items?.length ? (
        <div className="rounded-lg border border-slate-700/50 bg-slate-900/35 px-3 py-2 text-sm text-amber-200/95">
          请先在「风险评估」生成矩阵结果；本模块需要从评估条目中选择应对对象。
        </div>
      ) : (
        <div className="mb-4 flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-xs text-slate-500">
            应对对象（高危优先）
            <select
              className="min-w-[280px] rounded-lg border border-slate-700/50 bg-slate-900/50 px-3 py-2 text-sm text-slate-100 outline-none focus:border-blue-500/50 focus:ring-1 focus:ring-blue-500/25"
              value={pickId}
              onChange={(e) => setPickId(e.target.value)}
            >
              {candidates.map((c) => (
                <option key={c.id} value={c.id}>
                  [{c.id}] R={c.risk_value} · {c.title.slice(0, 42)}
                  {c.title.length > 42 ? "…" : ""}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            disabled={loading || !selected}
            onClick={() => void runDelphi()}
            className="risk-primary-action-btn rounded-lg px-4 py-2 text-sm font-semibold shadow-md ring-1 ring-white/10 transition hover:ring-white/20 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? "生成中…" : "生成圆桌讨论与 4T 应对表"}
          </button>
        </div>
      )}

      {err ? (
        <div className="mb-4 rounded-lg border border-red-500/35 bg-red-500/10 px-3 py-2 text-sm text-red-200">
          {err}
        </div>
      ) : null}

      <div className="grid grid-cols-12 gap-4 lg:min-h-[min(640px,calc(100vh-200px))] lg:gap-5">
        <div className="col-span-12 flex min-h-[380px] flex-col gap-3 lg:col-span-5 lg:min-h-0">
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-slate-700/50 bg-slate-950/35 shadow-[inset_0_1px_0_rgba(255,255,255,0.02)] lg:min-h-[360px]">
            <div className="flex shrink-0 items-center justify-between border-b border-slate-700/50 px-4 py-2.5 text-[11px] uppercase tracking-[0.18em] text-slate-500">
              <span>德尔菲法 · 多方通讯链路</span>
              <span className="font-mono text-emerald-400/90">● 在线</span>
            </div>
            <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-4">
              {!delphi?.chat_history?.length ? (
                <p className="flex flex-1 items-center justify-center text-sm text-slate-600">
                  等待推演…
                </p>
              ) : (
                <motion.div
                  key={delphi.chat_history.map((c) => c.content).join("|").slice(0, 80)}
                  className="flex min-h-full flex-1 flex-col gap-4"
                  variants={chatContainer}
                  initial="hidden"
                  animate="show"
                >
                  {delphi.chat_history.map((turn, i) => (
                    <motion.div
                      key={`${turn.role}-${i}`}
                      variants={chatItem}
                      className={`flex min-h-[7.5rem] flex-1 basis-0 flex-col rounded-xl border border-slate-700/50 border-l-[5px] bg-slate-900/65 px-4 py-4 shadow-md backdrop-blur-md sm:min-h-[8.5rem] sm:px-5 sm:py-5 ${deptBorderLeft(turn.role)}`}
                    >
                      <div className="mb-2 flex items-center gap-2.5">
                        <span
                          className={`text-xs font-bold tracking-wide sm:text-sm ${deptNameClass(turn.role)}`}
                        >
                          {turn.role}
                        </span>
                        <span
                          className="inline-block h-2 w-2 shrink-0 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.95)]"
                          title="在线"
                          aria-hidden
                        />
                      </div>
                      <div className="min-h-0 flex-1 whitespace-pre-wrap break-words text-[15px] leading-relaxed text-slate-100 sm:text-base">
                        {turn.content}
                      </div>
                    </motion.div>
                  ))}
                </motion.div>
              )}
            </div>
          </div>

          <div className="flex shrink-0 flex-col gap-2 rounded-xl border border-slate-700/45 bg-slate-950/30 p-3">
            <button
              type="button"
              disabled={!delphi?.four_t_actions?.length}
              onClick={() => void exportExcel()}
              className="risk-primary-action-btn w-full rounded-lg px-4 py-2.5 text-sm font-semibold shadow-md ring-1 ring-white/10 transition hover:ring-white/20 disabled:cursor-not-allowed disabled:opacity-45"
            >
              导出应对报告至 Excel
            </button>
            <span className="text-center text-[11px] leading-snug text-slate-500">
              含简报与「4T应对策略」表；若有圆桌记录则写入「圆桌发言」。
            </span>
          </div>
        </div>

        <div className="col-span-12 flex min-h-0 flex-col lg:col-span-7">
          <div className="mb-2 shrink-0 text-center text-[11px] font-semibold uppercase tracking-[0.18em] text-sky-300/90">
            4T 应对策略 · 行动简报
          </div>
          {!delphi?.four_t_actions?.length ? (
            <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-slate-700 px-4 py-12 text-center text-sm text-slate-600">
              尚无 4T 表，请点击生成。
            </div>
          ) : (
            <div className="flex max-h-[560px] flex-col gap-3 overflow-y-auto pr-1 lg:max-h-[calc(100vh-220px)]">
              {delphi.four_t_actions.map((row, idx) => (
                <FourTActionCard key={`${row.strategy_choice}-${idx}`} row={row} idx={idx} />
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
