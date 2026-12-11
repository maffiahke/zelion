import React, { useEffect, useRef, useState } from 'react';
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  IChartApi,
  IPriceLine,
  ISeriesApi,
  LineStyle,
  UTCTimestamp,
  createChart,
} from 'lightweight-charts';
import { Candle } from '../types/market';

interface CandlestickChartProps {
  historicalCandles: Candle[];
  liveCandle: Candle | null;
  pairId: string;
  decimals: number;
  entryPrice: number | null;
  visibleCandles?: number;
  isDark?: boolean;
}

export const CandlestickChart: React.FC<CandlestickChartProps> = ({
  historicalCandles,
  liveCandle,
  pairId,
  decimals,
  entryPrice,
  visibleCandles = 30,
  isDark = true,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const entryLineRef = useRef<IPriceLine | null>(null);
  const lastCandleTimeRef = useRef<number>(0);
  const [chartWidth, setChartWidth] = useState(0);

  // Keep candle density sane at every width: ~16px per candle on desktop, clamped
  const effectiveVisible =
    chartWidth > 0 ? Math.max(24, Math.min(84, Math.round(chartWidth / 16))) : visibleCandles;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width ?? 0;
      setChartWidth(Math.round(w));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const chart = createChart(el, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: isDark ? '#0a0f1c' : '#f8fafc' },
        textColor: isDark ? '#9ca3af' : '#475569',
        fontFamily: '"JetBrains Mono", monospace',
        fontSize: 11,
      },
      grid: {
        vertLines: { color: isDark ? 'rgba(31, 41, 55, 0.55)' : 'rgba(203, 213, 225, 0.65)' },
        horzLines: { color: isDark ? 'rgba(31, 41, 55, 0.55)' : 'rgba(203, 213, 225, 0.65)' },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {
          color: isDark ? 'rgba(156, 163, 175, 0.35)' : 'rgba(100, 116, 139, 0.45)',
          labelBackgroundColor: isDark ? '#1f2937' : '#334155',
        },
        horzLine: {
          color: isDark ? 'rgba(156, 163, 175, 0.35)' : 'rgba(100, 116, 139, 0.45)',
          labelBackgroundColor: isDark ? '#1f2937' : '#334155',
        },
      },
      rightPriceScale: {
        borderColor: isDark ? '#1f2937' : '#cbd5e1',
        scaleMargins: { top: 0.12, bottom: 0.14 },
      },
      timeScale: {
        borderColor: isDark ? '#1f2937' : '#cbd5e1',
        timeVisible: true,
        secondsVisible: true,
        rightOffset: 4,
      },
      handleScroll: { mouseWheel: true, pressedMouseMove: true },
      handleScale: { mouseWheel: true, pinch: true },
    });

    const series = chart.addSeries(CandlestickSeries, {
      upColor: '#10b981',
      downColor: '#ef4444',
      borderVisible: false,
      wickUpColor: '#10b981',
      wickDownColor: '#ef4444',
      priceFormat: {
        type: 'price',
        precision: decimals,
        minMove: Number((1 / Math.pow(10, decimals)).toFixed(decimals)),
      },
    });

    chartRef.current = chart;
    seriesRef.current = series;

    return () => {
      entryLineRef.current = null;
      chart.remove();
      chartRef.current = null;
      seriesRef.current = null;
    };
  }, [pairId, decimals]);

  // Sync dark/light theme without resetting chart zoom
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    chart.applyOptions({
      layout: {
        background: { type: ColorType.Solid, color: isDark ? '#0a0f1c' : '#f8fafc' },
        textColor: isDark ? '#9ca3af' : '#475569',
      },
      grid: {
        vertLines: { color: isDark ? 'rgba(31, 41, 55, 0.55)' : 'rgba(203, 213, 225, 0.65)' },
        horzLines: { color: isDark ? 'rgba(31, 41, 55, 0.55)' : 'rgba(203, 213, 225, 0.65)' },
      },
      rightPriceScale: { borderColor: isDark ? '#1f2937' : '#cbd5e1' },
      timeScale: { borderColor: isDark ? '#1f2937' : '#cbd5e1' },
    });
  }, [isDark]);

  // Load historical candles on pair change
  useEffect(() => {
    const series = seriesRef.current;
    const chart = chartRef.current;
    if (!series || !chart || historicalCandles.length === 0) return;

    const formatted = historicalCandles.map((c) => ({
      time: c.time as UTCTimestamp,
      open: c.open,
      high: c.high,
      low: c.low,
      close: c.close,
    }));

    series.setData(formatted);
    lastCandleTimeRef.current = historicalCandles[historicalCandles.length - 1].time;

    const lastIdx = formatted.length - 1;
    if (formatted.length >= effectiveVisible) {
      chart.timeScale().setVisibleLogicalRange({
        from: lastIdx - (effectiveVisible - 1),
        to: lastIdx + Math.round(effectiveVisible * 0.15),
      });
    } else {
      chart.timeScale().scrollToRealTime();
    }
  }, [historicalCandles, effectiveVisible, pairId]);

  // Update live candle tick
  useEffect(() => {
    const series = seriesRef.current;
    if (!series || !liveCandle) return;
    if (liveCandle.time < lastCandleTimeRef.current) return;

    try {
      series.update({
        time: liveCandle.time as UTCTimestamp,
        open: liveCandle.open,
        high: liveCandle.high,
        low: liveCandle.low,
        close: liveCandle.close,
      });
      lastCandleTimeRef.current = liveCandle.time;
    } catch {
      // Ignore out-of-order candle update
    }
  }, [liveCandle]);

  // Draw or clear ENTRY dashed line
  useEffect(() => {
    const series = seriesRef.current;
    if (!series) return;

    if (entryLineRef.current) {
      try {
        series.removePriceLine(entryLineRef.current);
      } catch {}
      entryLineRef.current = null;
    }

    if (entryPrice && entryPrice > 0) {
      entryLineRef.current = series.createPriceLine({
        price: entryPrice,
        color: '#f59e0b',
        lineWidth: 2,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: 'ENTRY',
      });
    }
  }, [entryPrice]);

  return <div ref={containerRef} className="w-full h-full min-h-0" />;
};
