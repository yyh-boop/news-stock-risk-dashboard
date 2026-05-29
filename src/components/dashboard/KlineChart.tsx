import ReactECharts from "echarts-for-react";
import { useMemo } from "react";
import type { EChartsOption } from "echarts";
import type { KlineItem, KlineNewsEvent } from "../../types";

type Props = {
  title: string;
  subtitle?: string;
  items: KlineItem[];
  /** 已与 K 线日期对齐的代表性新闻，用于 markPoint */
  newsEvents?: KlineNewsEvent[];
  height?: number;
  /** 是否叠加成交量柱状图 */
  showVolume?: boolean;
};

function sentimentRank(s: string | undefined): number {
  const k = (s ?? "").toLowerCase();
  if (k === "negative") return 3;
  if (k === "neutral") return 2;
  if (k === "positive") return 1;
  return 0;
}

function sentimentColor(s: string | undefined): string {
  const k = (s ?? "").toLowerCase();
  if (k === "negative") return "#ff3b3b";
  if (k === "positive") return "#3dd68c";
  return "#ff9f43";
}

function sentimentLabelZh(s: string | undefined): string {
  const k = (s ?? "").toLowerCase();
  if (k === "negative") return "利空";
  if (k === "positive") return "利好";
  return "中性";
}

function escHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** markPoint 与全局 tooltip.trigger=axis 冲突时 axis 会盖住标点；这里生成新闻块 HTML */
function formatNewsMarkTooltipHtml(p: {
  data?: Record<string, unknown>;
  name?: string;
}): string {
  const d = p.data ?? {};
  const rawName = d.name ?? p.name;
  const ttl =
    typeof rawName === "string" && rawName.length > 0
      ? rawName
      : "（无标题）";
  const day =
    typeof d.newsDate === "string" ? d.newsDate : "";
  const sent =
    typeof d.sentiment === "string" ? d.sentiment : "neutral";
  const lab = sentimentLabelZh(sent);
  const col = sentimentColor(sent);
  const urlRaw = d.newsUrl;
  const newsUrl = typeof urlRaw === "string" ? urlRaw.trim() : "";
  const hasLink = /^https?:\/\//i.test(newsUrl);
  const hint = hasLink
    ? `<div style="margin-top:10px;font-size:11px;color:#8b949e">点击圆点在浏览器中打开原文</div>`
    : `<div style="margin-top:10px;font-size:11px;color:#8b949e">暂无原文链接</div>`;
  return (
    `<div style="max-width:320px;text-align:left;line-height:1.45">` +
    `<div style="font-size:15px;font-weight:700;color:#f0f6fc;line-height:1.35">${escHtml(ttl)}</div>` +
    (day
      ? `<div style="margin-top:8px;color:#8b949e;font-size:11px">${escHtml(day)}</div>`
      : "") +
    `<div style="margin-top:6px;font-size:12px;color:${col}">${escHtml(lab)}</div>` +
    hint +
    `</div>`
  );
}

/** 仅允许 http(s)，避免 javascript: 等异常 scheme */
function safeOpenNewsUrl(raw: string | undefined | null): void {
  if (!raw || typeof raw !== "string") return;
  const u = raw.trim();
  if (!/^https?:\/\//i.test(u)) return;
  window.open(u, "_blank", "noopener,noreferrer");
}

/**
 * A 股风格 K 线：涨红跌绿；港股常见为涨跌相反，可按市场再扩展 theme。
 */
export function KlineChart({
  title,
  subtitle,
  items,
  newsEvents = [],
  height = 420,
  showVolume = false,
}: Props) {
  const option = useMemo<EChartsOption>(() => {
    const sorted = [...items].sort((a, b) => a.date.localeCompare(b.date));
    const dates = sorted.map((x) => x.date);
    const ohlc = sorted.map(
      (x) => [x.open, x.close, x.low, x.high] as [number, number, number, number],
    );
    const vols = sorted.map((x) =>
      typeof x.volume === "number" && !Number.isNaN(x.volume) ? x.volume : 0,
    );

    const hasVol = showVolume && vols.some((v) => v > 0);

    const xAxisLabel = {
      interval: 0 as const,
      rotate: 40,
      color: "#8b949e",
      fontSize: 11,
      formatter: (v: string) => (v.length >= 10 ? v.slice(5) : v),
    };

    const dateToIndex = new Map<string, number>();
    dates.forEach((ds, i) => {
      const raw = String(ds ?? "").trim();
      const key = raw.length >= 10 ? raw.slice(0, 10) : raw;
      if (!dateToIndex.has(key)) dateToIndex.set(key, i);
    });

    const pxStep = 16;
    const stackByDay = new Map<string, number>();
    const markPointData: Array<{
      coord: [string | number, number];
      name: string;
      newsDate: string;
      sentiment: string;
      itemStyle: {
        color: string;
        borderColor: string;
        borderWidth: number;
        shadowBlur: number;
        shadowColor: string;
      };
      symbolOffset: [number, number];
      newsUrl: string;
    }> = [];

    for (const ev of newsEvents ?? []) {
      const day = (ev.date ?? "").slice(0, 10);
      const idx = dateToIndex.get(day);
      if (idx === undefined || idx < 0) continue;
      const bar = sorted[idx];
      if (!bar) continue;
      const hi =
        typeof bar.high === "number" && !Number.isNaN(bar.high) ? bar.high : 0;
      if (hi <= 0) continue;

      const xCat = String(dates[idx] ?? "").trim();
      const stack = stackByDay.get(day) ?? 0;
      stackByDay.set(day, stack + 1);

      const c = sentimentColor(ev.sentiment);
      const blur = sentimentRank(ev.sentiment) >= 3 ? 10 : 5;
      markPointData.push({
        coord: [xCat, hi],
        name: String(ev.title ?? ""),
        newsDate: day,
        sentiment: (ev.sentiment ?? "neutral").toLowerCase(),
        newsUrl: String(ev.url ?? "").trim(),
        itemStyle: {
          color: c,
          borderColor: "rgba(255,255,255,0.92)",
          borderWidth: 1.5,
          shadowBlur: blur,
          shadowColor: c,
        },
        symbolOffset: [0, -(8 + stack * pxStep)],
      });
    }

    const grid: EChartsOption["grid"] = hasVol
      ? [
          { left: 56, right: 48, top: 56, height: "46%" },
          { left: 56, right: 48, top: "64%", height: "16%" },
        ]
      : [{ left: 56, right: 48, top: 56, bottom: 92 }];

    const xAxis: EChartsOption["xAxis"] = hasVol
      ? [
          {
            type: "category",
            data: dates,
            boundaryGap: true,
            gridIndex: 0,
            axisLabel: { show: false },
          },
          {
            type: "category",
            data: dates,
            boundaryGap: true,
            gridIndex: 1,
            axisLabel: xAxisLabel,
          },
        ]
      : [
          {
            type: "category",
            data: dates,
            boundaryGap: true,
            axisLabel: xAxisLabel,
          },
        ];

    const yAxis: EChartsOption["yAxis"] = hasVol
      ? [
          { scale: true, gridIndex: 0, splitLine: { show: true } },
          { scale: true, gridIndex: 1, splitNumber: 2 },
        ]
      : [{ scale: true, splitLine: { show: true } }];

    const candlestick = {
      type: "candlestick" as const,
      name: "K线",
      data: ohlc,
      triggerEvent: true,
      itemStyle: {
        color: "#ef5350",
        color0: "#26a69a",
        borderColor: "#ef5350",
        borderColor0: "#26a69a",
      },
      ...(hasVol ? { xAxisIndex: 0, yAxisIndex: 0 } : {}),
      ...(markPointData.length > 0
        ? {
            markPoint: {
              symbol: "circle",
              symbolSize: 11,
              zlevel: 2,
              z: 10,
              label: { show: false },
              data: markPointData,
              emphasis: {
                scale: 1.35,
                itemStyle: {
                  borderWidth: 2,
                  borderColor: "rgba(255,255,255,1)",
                },
              },
            },
          }
        : {}),
    };

    const series = (
      hasVol
        ? [
            candlestick,
            {
              type: "bar" as const,
              name: "成交量",
              xAxisIndex: 1,
              yAxisIndex: 1,
              data: vols,
              itemStyle: {
                color: (params: { dataIndex: number }) => {
                  const i = params.dataIndex as number;
                  const o = sorted[i]?.open ?? 0;
                  const c_ = sorted[i]?.close ?? 0;
                  return c_ >= o ? "rgba(239,83,80,0.45)" : "rgba(38,166,154,0.45)";
                },
              },
            },
          ]
        : [candlestick]
    ) as EChartsOption["series"];

    return {
      backgroundColor: "transparent",
      animation: true,
      title: {
        text: title,
        subtext: subtitle,
        left: 12,
        top: 8,
        textStyle: { color: "#e6edf3", fontSize: 16 },
        subtextStyle: { color: "#8b949e", fontSize: 12 },
      },
      legend: hasVol
        ? { top: 8, right: 12, textStyle: { color: "#8b949e" } }
        : undefined,
      grid,
      ...(hasVol ? { axisPointer: { link: [{ xAxisIndex: "all" }] } } : {}),
      dataZoom: [
        { type: "inside", xAxisIndex: hasVol ? [0, 1] : 0 },
        {
          type: "slider",
          xAxisIndex: hasVol ? [0, 1] : 0,
          bottom: hasVol ? 2 : 4,
          height: 18,
          textStyle: { color: "#8b949e" },
        },
      ],
      tooltip: {
        // axis 触发会抢 markPoint 的悬停，新闻标题不显示；改为 item + 统一 formatter
        trigger: "item",
        axisPointer: { type: "cross" },
        backgroundColor: "rgba(22,27,34,0.92)",
        borderColor: "#30363d",
        textStyle: { color: "#e6edf3", fontSize: 13 },
        confine: true,
        extraCssText:
          "backdrop-filter: blur(6px); box-shadow: 0 8px 24px rgba(0,0,0,0.45);",
        formatter: (params: unknown) => {
          const raw = Array.isArray(params) ? params[0] : params;
          const p = raw as {
            componentType?: string;
            componentSubType?: string;
            seriesType?: string;
            seriesName?: string;
            name?: string;
            data?: Record<string, unknown>;
            value?: unknown;
            dataIndex?: number;
          };

          if (p?.componentType === "markPoint") {
            return formatNewsMarkTooltipHtml(p);
          }

          if (p?.seriesType === "candlestick" && Array.isArray(p.value) && p.value.length >= 4) {
            const [o, cVal, l, h] = p.value as [number, number, number, number];
            const day = p.name ?? "";
            return (
              `<div style="text-align:left;line-height:1.5">` +
              `<div style="font-weight:600;color:#f0f6fc">${escHtml(day)}</div>` +
              `<div style="margin-top:6px;color:#8b949e;font-size:12px">开盘 ${o}<br/>收盘 ${cVal}<br/>最低 ${l}<br/>最高 ${h}</div>` +
              `</div>`
            );
          }

          if (p?.seriesType === "bar") {
            const v = p.value;
            const n = typeof v === "number" ? v : Number(v);
            return `成交量：${Number.isFinite(n) ? n.toLocaleString() : String(v ?? "")}`;
          }

          return "";
        },
      },
      xAxis,
      yAxis,
      series,
    };
  }, [items, newsEvents, title, subtitle, showVolume]);

  const onChartEvents = useMemo(
    () => ({
      click: (params: unknown) => {
        const p = params as {
          componentType?: string;
          componentSubType?: string;
          data?: { newsUrl?: string };
        };
        if (p.componentType !== "markPoint") return;
        safeOpenNewsUrl(p.data?.newsUrl);
      },
    }),
    [],
  );

  if (!items.length) {
    return (
      <div
        style={{
          height,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "#8b949e",
          border: "1px solid #30363d",
          borderRadius: 8,
        }}
      >
        暂无 K 线数据
      </div>
    );
  }

  return (
    <ReactECharts
      option={option}
      style={{ height, width: "100%" }}
      opts={{ renderer: "canvas" }}
      onEvents={onChartEvents}
      notMerge
      lazyUpdate
    />
  );
}
