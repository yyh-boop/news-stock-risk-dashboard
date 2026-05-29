import ReactECharts from "echarts-for-react";
import { useMemo } from "react";
import type { EChartsOption } from "echarts";
import type { RiskAssessmentItem } from "../../types";
import "./RiskMatrixChart.css";

/** 与图例及散点配色一致：财务蓝 / 市场黄 / 舆情紫 */
export function categoryColor(cat: string): string {
  if (cat.startsWith("财务")) return "#38bdf8";
  if (cat.startsWith("市场")) return "#fbbf24";
  return "#e879f9";
}

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

type Props = {
  items: RiskAssessmentItem[];
  height?: number;
};

/** 同一 (P,I) 多条风险会完全重叠；按序号环形错开少量数据坐标，tooltip 仍展示真实 P/I */
function layoutScatterPoints(items: RiskAssessmentItem[]): {
  bucketSize: number;
  displayP: number;
  displayI: number;
  it: RiskAssessmentItem;
}[] {
  const keyOf = (p: number, i: number) => `${p},${i}`;
  const bucketSize = new Map<string, number>();
  for (const it of items) {
    const k = keyOf(it.probability, it.impact);
    bucketSize.set(k, (bucketSize.get(k) ?? 0) + 1);
  }
  const nextIdx = new Map<string, number>();
    const radius = 0.26;
  return items.map((it) => {
    const k = keyOf(it.probability, it.impact);
    const n = bucketSize.get(k) ?? 1;
    const idx = nextIdx.get(k) ?? 0;
    nextIdx.set(k, idx + 1);
    let dx = 0;
    let dy = 0;
    if (n > 1) {
      const angle = (2 * Math.PI * idx) / n + 0.12;
      dx = Math.cos(angle) * radius;
      dy = Math.sin(angle) * radius;
    }
    const displayP = Math.min(5.45, Math.max(0.55, it.probability + dx));
    const displayI = Math.min(5.45, Math.max(0.55, it.impact + dy));
    return {
      idxInBucket: idx,
      bucketSize: n,
      displayP,
      displayI,
      it,
    };
  });
}

export function RiskMatrixChart({ items, height = 460 }: Props) {
  const option = useMemo((): EChartsOption => {
    const laidOut = layoutScatterPoints(items);

    const labelCommon = {
      show: true,
      formatter: "{b}",
      position: "right" as const,
      distance: 8,
      color: "#94a3b8",
      fontSize: 10,
      fontFamily: "ui-monospace, monospace",
    };

    const mapRow = (row: (typeof laidOut)[number]) => {
      const it = row.it;
      const col = categoryColor(it.category);
      return {
        name: it.id,
        value: [row.displayP, row.displayI, it.risk_value] as number[],
        true_probability: it.probability,
        true_impact: it.impact,
        overlap_hint:
          row.bucketSize > 1
            ? `本格共 ${row.bucketSize} 条（已散开）`
            : "",
        id: it.id,
        title: it.title,
        category: it.category,
        risk_value: it.risk_value,
        rationale: it.rationale,
        itemStyle: {
          color: col,
          shadowBlur: 14,
          shadowColor: col,
          borderColor: "rgba(15,23,42,0.9)",
          borderWidth: 1,
        },
      };
    };

    const normalData = laidOut
      .filter((row) => row.it.risk_value < 15)
      .map(mapRow);
    const highAlertData = laidOut
      .filter((row) => row.it.risk_value >= 15)
      .map(mapRow);

    const symbolSizeFn = (params: unknown) => {
      const p = params as { data?: { value?: unknown } };
      const val = p.data?.value;
      const arr = Array.isArray(val) ? (val as number[]) : [];
      const r = typeof arr[2] === "number" ? arr[2] : 9;
      return Math.min(38, 11 + Math.sqrt(Math.max(1, r)) * 2.5);
    };

    return {
      backgroundColor: "transparent",
      animationDurationUpdate: 600,
      title: {
        text: "风险矩阵 · THREAT INDEX",
        subtext:
          "风险值 = 发生概率 × 发生影响（1–25） · 相同 P/I 的多条风险在图上环形错开",
        left: "center",
        top: 8,
        textStyle: {
          color: "#f8fafc",
          fontSize: 15,
          fontWeight: 700,
          letterSpacing: "0.06em",
          fontFamily:
            "ui-sans-serif, system-ui, Segoe UI, PingFang SC, Microsoft YaHei, sans-serif",
        },
        subtextStyle: {
          color: "#64748b",
          fontSize: 11,
        },
      },
      grid: { left: 56, right: 72, top: 72, bottom: 48 },
      tooltip: {
        trigger: "item",
        backgroundColor: "rgba(15, 23, 42, 0.94)",
        borderColor: "rgba(56, 189, 248, 0.35)",
        borderWidth: 1,
        padding: 12,
        textStyle: { color: "#e2e8f0", fontSize: 12 },
        formatter: (raw: unknown) => {
          const p = raw as { data?: Record<string, unknown> };
          const d = p.data ?? {};
          const tit =
            typeof d.title === "string" && d.title.length > 0
              ? d.title
              : "（无标题）";
          const cat = typeof d.category === "string" ? d.category : "";
          const pid = typeof d.id === "string" ? d.id : "";
          const rv =
            typeof d.risk_value === "number" ? d.risk_value : "";
          const rat =
            typeof d.rationale === "string" ? d.rationale : "";
          const val = Array.isArray(d.value) ? (d.value as number[]) : [];
          const prob =
            typeof d.true_probability === "number"
              ? d.true_probability
              : val[0] ?? "";
          const imp =
            typeof d.true_impact === "number" ? d.true_impact : val[1] ?? "";
          const overlap =
            typeof d.overlap_hint === "string" && d.overlap_hint
              ? `<div style="margin-top:6px;font-size:10px;color:#fbbf24">${esc(d.overlap_hint)}</div>`
              : "";
          const c = categoryColor(cat);
          return (
            `<div style="max-width:320px;text-align:left;line-height:1.45">` +
            `<div style="font-size:10px;font-family:monospace;color:${c};letter-spacing:0.08em">${esc(pid)} · ${esc(cat)}</div>` +
            `<div style="margin-top:6px;font-weight:700;color:#f1f5f9;font-size:13px">${esc(tit)}</div>` +
            overlap +
            `<div style="margin-top:8px;font-family:monospace;font-size:11px;color:#94a3b8">P=${prob} · I=${imp} · <span style="color:#fca5a5;font-weight:700">R=${rv}</span></div>` +
            `<div style="margin-top:8px;color:#cbd5e1;font-size:11px">${esc(rat)}</div>` +
            `</div>`
          );
        },
      },
      xAxis: {
        type: "value",
        min: 0.5,
        max: 5.5,
        interval: 1,
        name: "发生概率 P",
        nameLocation: "middle",
        nameGap: 28,
        nameTextStyle: { color: "#94a3b8", fontSize: 11 },
        axisLine: { lineStyle: { color: "#334155" } },
        axisTick: { lineStyle: { color: "#475569" } },
        axisLabel: {
          color: "#94a3b8",
          fontFamily: "ui-monospace, monospace",
        },
        splitLine: {
          lineStyle: { color: "rgba(148,163,184,0.14)", type: "dashed" },
        },
      },
      yAxis: {
        type: "value",
        min: 0.5,
        max: 5.5,
        interval: 1,
        name: "发生影响 I",
        nameLocation: "middle",
        nameGap: 36,
        nameTextStyle: { color: "#94a3b8", fontSize: 11 },
        axisLine: { lineStyle: { color: "#334155" } },
        axisTick: { lineStyle: { color: "#475569" } },
        axisLabel: {
          color: "#94a3b8",
          fontFamily: "ui-monospace, monospace",
        },
        splitLine: {
          lineStyle: { color: "rgba(148,163,184,0.14)", type: "dashed" },
        },
      },
      series: [
        {
          type: "scatter",
          name: "风险条目",
          z: 4,
          symbol: "circle",
          symbolSize: symbolSizeFn,
          label: labelCommon,
          emphasis: {
            scale: 1.35,
            itemStyle: {
              shadowBlur: 28,
              borderWidth: 2,
              borderColor: "#f8fafc",
            },
            label: { fontWeight: 700 },
          },
          data: normalData,
          markArea: {
            silent: true,
            animation: false,
            label: {
              show: true,
              position: "insideTopLeft",
              color: "rgba(248,250,252,0.35)",
              fontSize: 10,
              fontWeight: 600,
              offset: [6, 6],
            },
            data: [
              [
                {
                  name: "LOW · 监视",
                  xAxis: 0.5,
                  yAxis: 0.5,
                  itemStyle: {
                    color: "rgba(34, 211, 238, 0.07)",
                    borderColor: "rgba(34, 211, 238, 0.22)",
                    borderWidth: 1,
                    shadowBlur: 24,
                    shadowColor: "rgba(34, 211, 238, 0.12)",
                  },
                  label: { color: "rgba(34, 211, 238, 0.55)" },
                },
                { xAxis: 2.5, yAxis: 2.5 },
              ],
              [
                {
                  name: "MID · 警戒",
                  xAxis: 2,
                  yAxis: 2,
                  itemStyle: {
                    color: "rgba(251, 191, 36, 0.09)",
                    borderColor: "rgba(251, 191, 36, 0.28)",
                    borderWidth: 1,
                    shadowBlur: 28,
                    shadowColor: "rgba(251, 191, 36, 0.15)",
                  },
                  label: { color: "rgba(251, 191, 36, 0.55)" },
                },
                { xAxis: 4.6, yAxis: 4.6 },
              ],
              [
                {
                  name: "HIGH · 预警",
                  xAxis: 3.45,
                  yAxis: 3.45,
                  itemStyle: {
                    color: "rgba(248, 113, 113, 0.12)",
                    borderColor: "rgba(239, 68, 68, 0.45)",
                    borderWidth: 1,
                    shadowBlur: 36,
                    shadowColor: "rgba(239, 68, 68, 0.22)",
                  },
                  label: { color: "rgba(248, 113, 113, 0.75)" },
                },
                { xAxis: 5.55, yAxis: 5.55 },
              ],
            ],
          },
        },
        {
          type: "effectScatter",
          name: "HIGH · 预警",
          z: 6,
          rippleEffect: {
            brushType: "stroke",
            scale: 4,
            period: 4,
          },
          symbol: "circle",
          symbolSize: symbolSizeFn,
          label: labelCommon,
          emphasis: {
            scale: 1.25,
            itemStyle: {
              shadowBlur: 32,
              borderWidth: 2,
              borderColor: "#fecaca",
            },
          },
          data: highAlertData,
        },
      ],
    };
  }, [items]);

  if (items.length === 0) {
    return (
      <div className="risk-matrix-empty" style={{ height }}>
        暂无评估点位。
      </div>
    );
  }

  return (
    <div className="risk-matrix-wrap">
      <ReactECharts
        option={option}
        style={{ width: "100%", height }}
        opts={{ renderer: "canvas" }}
      />
      <div className="risk-matrix-legend" aria-hidden>
        <span className="risk-matrix-legend-i">
          <i style={{ background: "#38bdf8", boxShadow: "0 0 12px #38bdf8" }} />
          财务风险
        </span>
        <span className="risk-matrix-legend-i">
          <i style={{ background: "#fbbf24", boxShadow: "0 0 12px #fbbf24" }} />
          市场风险
        </span>
        <span className="risk-matrix-legend-i">
          <i style={{ background: "#e879f9", boxShadow: "0 0 12px #e879f9" }} />
          舆情风险
        </span>
        <span className="risk-matrix-legend-note">
          R≥15 高危点位带涟漪动效 · ID 标签在点位右侧
        </span>
      </div>
    </div>
  );
}
