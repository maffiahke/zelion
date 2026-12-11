import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Sparkles, TrendingDown, TrendingUp, X } from 'lucide-react';
import { Candle, CurrencyCode, TradeDirection } from '../types/market';
import { ScannerAnalysis, analyzeMarketForScan } from '../utils/marketSim';

interface AIScannerModalProps {
  historicalCandles: Candle[];
  liveCandle: Candle | null;
  pairName: string;
  minStake: number;
  maxStake: number;
  currencySymbol: string;
  activeCurrency: CurrencyCode;
  showTriggerOnMobile?: boolean;
  onExecuteTrade: (direction: TradeDirection, stake: number) => void;
}

export const AIScannerModal: React.FC<AIScannerModalProps> = ({
  historicalCandles,
  liveCandle,
  pairName,
  minStake,
  maxStake,
  currencySymbol,
  showTriggerOnMobile = true,
  onExecuteTrade,
}) => {
  const [open, setOpen] = useState(false);
  const [side, setSide] = useState<TradeDirection | null>(null);
  const [scanning, setScanning] = useState(false);
  const [result, setResult] = useState<ScannerAnalysis | null>(null);
  const [stakeInput, setStakeInput] = useState<string>(String(Math.round(minStake)));
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const candlesRef = useRef<Candle[]>(historicalCandles);
  const liveRef = useRef<Candle | null>(liveCandle);

  candlesRef.current = historicalCandles;
  liveRef.current = liveCandle;

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  useEffect(() => {
    setStakeInput(String(Math.round(minStake)));
  }, [minStake]);

  useEffect(() => {
    setResult(null);
    setSide(null);
  }, [pairName]);

  const closeModal = () => {
    setOpen(false);
    setSide(null);
    setScanning(false);
    setResult(null);
    if (timerRef.current) clearTimeout(timerRef.current);
  };

  const runScan = (targetSide: TradeDirection) => {
    setSide(targetSide);
    setScanning(true);
    setResult(null);
    if (timerRef.current) clearTimeout(timerRef.current);

    timerRef.current = setTimeout(() => {
      const merged = liveRef.current
        ? [...candlesRef.current.slice(0, -1), liveRef.current]
        : candlesRef.current;
      const analysis = analyzeMarketForScan(merged, targetSide);
      setResult(analysis);
      setScanning(false);
    }, 900);
  };

  const signalColor =
    result?.direction === 'BUY'
      ? '#22c55e'
      : result?.direction === 'SELL'
        ? '#ef4444'
        : '#9ca3af';

  const strengthColor =
    result?.strength === 'STRONG'
      ? '#22c55e'
      : result?.strength === 'MEDIUM'
        ? '#f59e0b'
        : '#9ca3af';

  return (
    <>
      <div
        className={`fixed bottom-16 md:bottom-24 right-3 z-20 flex-col items-end gap-2 pointer-events-none ${
          showTriggerOnMobile ? 'flex' : 'hidden md:flex'
        }`}
      >
        <button
          type="button"
          onClick={() => setOpen(true)}
          disabled={scanning}
          className="pointer-events-auto flex items-center justify-center w-12 h-12 md:w-14 md:h-14 rounded-full bg-gradient-to-br from-[var(--theme-accent-hover)] to-[var(--theme-accent)] text-white shadow-xl hover:scale-105 active:scale-95 disabled:opacity-70 transition-transform"
          title="Open AI Scanner"
          aria-label="Open AI Scanner"
        >
          <Sparkles className={`w-5 h-5 md:w-6 md:h-6 ${scanning ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 pointer-events-auto bg-black/75"
          onClick={closeModal}
        >
          <div
            className="w-full max-w-sm max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-xl shadow-2xl p-4 sm:p-5 bg-white dark:bg-[#111827] border border-gray-200 dark:border-[#1f2937] text-gray-900 dark:text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <span className="text-sm font-bold tracking-wide text-gray-900 dark:text-white">
                AI Scanner{pairName ? ` · ${pairName}` : ''}
              </span>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Close"
                className="p-1 rounded-md text-gray-400 hover:text-gray-900 dark:hover:text-white transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!side && !result && (
              <div className="space-y-3">
                <p className="text-sm text-gray-600 dark:text-gray-300 mb-4">
                  Which market do you want to scan?
                </p>
                <button
                  type="button"
                  onClick={() => runScan('buy')}
                  disabled={scanning}
                  className="w-full py-3 px-4 rounded-lg font-bold transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 flex items-center justify-center gap-2 border border-emerald-500/50 bg-emerald-500/15 text-emerald-500"
                >
                  <TrendingUp className="w-4 h-4" />
                  Scan BUY Market
                </button>
                <button
                  type="button"
                  onClick={() => runScan('sell')}
                  disabled={scanning}
                  className="w-full py-3 px-4 rounded-lg font-bold transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 flex items-center justify-center gap-2 border border-red-500/50 bg-red-500/15 text-red-500"
                >
                  <TrendingDown className="w-4 h-4" />
                  Scan SELL Market
                </button>
              </div>
            )}

            {side && scanning && (
              <div className="py-6 flex flex-col items-center gap-3">
                <div className="w-6 h-6 border-2 border-[var(--theme-accent)] border-t-transparent rounded-full animate-spin" />
                <div className="text-center space-y-1">
                  <div
                    className="text-sm font-bold"
                    style={{ color: side === 'buy' ? '#22c55e' : '#ef4444' }}
                  >
                    Scanning {side === 'buy' ? 'BUY' : 'SELL'} Market
                  </div>
                  <span className="text-xs text-gray-500 dark:text-gray-400">
                    Analysing candles, trend &amp; momentum…
                  </span>
                </div>
              </div>
            )}

            {result && side && !scanning && (
              <div>
                <div className="flex items-center gap-3 mb-2">
                  <div
                    className="w-11 h-11 rounded-full flex items-center justify-center"
                    style={{ backgroundColor: `${signalColor}22`, color: signalColor }}
                  >
                    {result.direction === 'NEUTRAL' ? (
                      <span className="font-bold">–</span>
                    ) : result.direction === 'BUY' ? (
                      <TrendingUp className="w-6 h-6" />
                    ) : (
                      <TrendingDown className="w-6 h-6" />
                    )}
                  </div>
                  <div>
                    <div className="text-xl font-black leading-none" style={{ color: signalColor }}>
                      {result.direction}
                    </div>
                    {result.direction !== 'NEUTRAL' && (
                      <div
                        className="mt-1 text-[11px] font-bold tracking-wider font-mono"
                        style={{ color: strengthColor }}
                      >
                        {result.strength} · {result.confidence}%
                      </div>
                    )}
                  </div>
                </div>

                {result.direction !== 'NEUTRAL' && (
                  <div className="h-1.5 rounded-full bg-gray-200 dark:bg-[#1f2937] overflow-hidden mb-2.5">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{ width: `${result.confidence}%`, backgroundColor: strengthColor }}
                    />
                  </div>
                )}

                <p className="text-xs text-gray-600 dark:text-gray-300 leading-snug mb-3">
                  {result.summary}
                </p>

                {result.factors.length > 0 && (
                  <ul className="space-y-1.5 mb-2">
                    {result.factors.map((f) => (
                      <li key={f.name} className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-medium text-gray-700 dark:text-gray-300 shrink-0">
                          {f.name}
                        </span>
                        <span className="text-gray-500 dark:text-gray-400 truncate text-right">
                          {f.note}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}

                <p className="mt-2 text-[10px] text-gray-500 leading-tight">
                  Technical analysis estimate, not financial advice. Markets can move against any signal.
                </p>

                <div className="mt-3 pt-3 border-t border-gray-200 dark:border-[#374151] space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-gray-500 dark:text-gray-400 font-medium">
                      Estimated Win %
                    </span>
                    <span className="text-sm font-bold font-mono" style={{ color: strengthColor }}>
                      {result.confidence}%
                    </span>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] text-gray-500 dark:text-gray-400 font-medium block">
                      Trade Amount ({currencySymbol})
                    </label>
                    <input
                      type="number"
                      value={stakeInput}
                      onChange={(e) => setStakeInput(e.target.value)}
                      min={minStake}
                      max={maxStake}
                      className="w-full px-3 py-2 rounded-lg text-sm font-semibold text-center font-mono bg-gray-100 dark:bg-[#1f2937] border border-gray-300 dark:border-[#374151] text-gray-900 dark:text-white outline-none focus:border-[var(--theme-accent)]"
                    />
                    <div className="text-[10px] text-gray-500 text-center font-mono">
                      {currencySymbol} {minStake.toLocaleString()} – {currencySymbol} {maxStake.toLocaleString()}
                    </div>
                  </div>

                  {result.direction !== 'NEUTRAL' ? (
                    <button
                      type="button"
                      onClick={() => {
                        const raw = Number.parseFloat(stakeInput) || minStake;
                        const clamped = Math.min(Math.max(raw, minStake), maxStake);
                        onExecuteTrade(result.direction === 'BUY' ? 'buy' : 'sell', clamped);
                        closeModal();
                      }}
                      className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg font-bold text-sm transition-transform hover:scale-[1.02] active:scale-[0.98]"
                      style={{
                        background: `linear-gradient(135deg, ${signalColor}33, ${signalColor}22)`,
                        color: signalColor,
                        border: `1.5px solid ${signalColor}66`,
                      }}
                    >
                      Execute Trade
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setResult(null);
                        setSide(null);
                      }}
                      className="w-full py-2.5 px-4 rounded-lg font-semibold text-sm bg-gray-100 dark:bg-[#1f2937] text-gray-700 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-[#374151]"
                    >
                      Scan Again
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};
