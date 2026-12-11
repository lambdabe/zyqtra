"use client";

import { useEffect, useRef } from "react";
import {
  createChart,
  AreaSeries,
  type IChartApi,
  type UTCTimestamp,
} from "lightweight-charts";

export type PriceChartPoint = { timestamp: number; price: number };

export interface PriceChartProps {
  points: PriceChartPoint[];
  height?: number;
}

/**
 * Client price chart built on lightweight-charts (Area series).
 * Timestamps arrive in ms; converted to seconds (UTC) for the chart.
 */
export function PriceChart({ points, height = 320 }: PriceChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const chart = createChart(container, {
      height,
      layout: {
        background: { color: "transparent" },
        textColor: "#8993a1",
        fontSize: 11,
        attributionLogo: false,
      },
      grid: {
        vertLines: { color: "rgba(35, 43, 56, 0.5)" },
        horzLines: { color: "rgba(35, 43, 56, 0.5)" },
      },
      rightPriceScale: { borderColor: "#232b38" },
      timeScale: { borderColor: "#232b38" },
      crosshair: {
        horzLine: { labelBackgroundColor: "#b9a77e" },
        vertLine: { labelBackgroundColor: "#b9a77e" },
      },
    });
    chartRef.current = chart;

    const series = chart.addSeries(AreaSeries, {
      lineColor: "#b9a77e",
      topColor: "rgba(185, 167, 126, 0.35)",
      bottomColor: "rgba(185, 167, 126, 0.02)",
      lineWidth: 2,
      priceFormat: { type: "price", precision: 6, minMove: 0.000001 },
    });

    const data = points
      .filter((p) => Number.isFinite(p.timestamp) && Number.isFinite(p.price))
      .map((p) => ({ time: Math.floor(p.timestamp / 1000) as UTCTimestamp, value: p.price }));
    series.setData(data);
    chart.timeScale().fitContent();

    const observer = new ResizeObserver(() => {
      chart.applyOptions({ width: container.clientWidth });
    });
    observer.observe(container);
    chart.applyOptions({ width: container.clientWidth });

    return () => {
      observer.disconnect();
      chart.remove();
      chartRef.current = null;
    };
  }, [points, height]);

  return (
    <div
      ref={containerRef}
      className="w-full"
      style={{ minHeight: height }}
      role="img"
      aria-label="Price history chart"
    />
  );
}

export default PriceChart;
