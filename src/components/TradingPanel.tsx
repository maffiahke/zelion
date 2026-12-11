import React, { useEffect, useState } from 'react';
import { Minus, Plus, TrendingDown, TrendingUp } from 'lucide-react';
import {
  ActiveTrade,
  CurrencyCode,
  PublicSettings,
  TradeDirection,
  TradingPair,
} from '../types/market';

interface TradingPanelProps {
  balance: number;
  pair: TradingPair;
  onTrade: (amount: number, direction: TradeDirection) => void;
  activeTrade: ActiveTrade | null;
  settings: PublicSettings;
  activeCurrency: CurrencyCode;
  livePrice: number | null;
  payoutMultiplier: number;
}

export const TradingPanel: React.FC<TradingPanelProps> = ({
  balance,
  pair,
  onTrade,
  activeTrade,
  settings,
  activeCurrency,
  livePrice,
  payoutMultiplier,
}) => {
  const isUsd = activeCurrency === 'USD';
  const sym = isUsd ? '$' : 'KSh';
  const rate = settings.conversion_rate || 129;

  const minStake = isUsd
    ? Math.max(5, Number((settings.min_stake_kes / rate).toFixed(2)))
    : settings.min_stake_kes;
  const maxStake = isUsd
    ? Math.round(settings.max_stake_kes / rate)
    : settings.max_stake_kes;

  const [amountStr, setAmountStr] = useState<string>(String(minStake));
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    setAmountStr(String(minStake));
  }, [activeCurrency, minStake]);

  useEffect(() => {
    if (!activeTrade) return;
    const id = setInterval(() => setNowMs(Date.now()), 200);
    return () => clearInterval(id);
  }, [activeTrade]);

  const parsedAmount = Number.parseFloat(amountStr) || 0;
  const insufficient = parsedAmount > balance;
  const belowMin = parsedAmount > 0 && parsedAmount < minStake;
  const aboveMax = parsedAmount > maxStake;
  const invalidZero = parsedAmount <= 0;

  const quickChips = isUsd ? [5, 10, 25, 50, 100] : [645, 1000, 2500, 5000, 10000];
  const stepDelta = isUsd ? 1 : 50;

  const adjustAmount = (delta: number) => {
    const next = Math.max(minStake, Math.min(maxStake, parsedAmount + delta));
    setAmountStr(String(Number(next.toFixed(2))));
  };

  const profitPct = Math.round((payoutMultiplier - 1) * 100);
  const priceDisplay = (livePrice ?? pair.base_price).toFixed(pair.decimals);

  // Active trade progress math
  let elapsedSec = 0;
  let remainingSec = 0;
  let progressPct = 0;
  let potentialProfit = 0;
  let totalPayout = 0;
  if (activeTrade) {
    elapsedSec = Math.max(0, (nowMs - activeTrade.startTime) / 1000);
    remainingSec = Math.max(0, Math.ceil(activeTrade.durationSeconds - elapsedSec));
    progressPct = Math.min(100, (elapsedSec / activeTrade.durationSeconds) * 100);
    totalPayout = activeTrade.amount * activeTrade.payoutMultiplier;
    potentialProfit = totalPayout - activeTrade.amount;
  }

  return (
    <div className="w-full h-full bg-white dark:bg-[#111827] flex flex-col p-3.5 sm:p-4">
      <div className="text-sm font-bold flex items-center justify-between gap-2 text-gray-900 dark:text-white mb-3 sm:mb-4">
        <span>
          Trading Panel{' '}
          <span className="text-xs text-gray-500 dark:text-gray-400 font-normal">
            ({isUsd ? 'USD' : 'KSH'})
          </span>
        </span>
        <span className="flex items-center gap-2 shrink-0 min-w-0">
          {/* Balance moves here on md–lg where the chart sub-header hides it */}
          <span className="hidden md:inline xl:hidden text-xs font-mono font-bold text-gray-900 dark:text-white whitespace-nowrap">
            {isUsd ? '$' : 'KSh '}
            {balance.toLocaleString(undefined, { maximumFractionDigits: 0 })}
          </span>
          <span className="hidden xl:inline text-xs font-mono font-semibold text-[#10b981] shrink-0">
            +{profitPct}% Payout
          </span>
        </span>
      </div>

      {activeTrade ? (
        <div className="mb-4 sm:mb-5 rounded-xl border border-gray-200 dark:border-[#1f2937] bg-gray-50 dark:bg-[#0a0f1c] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
            <span className="text-gray-500 dark:text-gray-400 shrink-0">Current Trade</span>
            <span
              className={`font-bold uppercase truncate ${
                activeTrade.direction === 'buy' ? 'text-[#22c55e]' : 'text-[#ef4444]'
              }`}
            >
              {activeTrade.direction.toUpperCase()} · {activeTrade.pairName}
            </span>
          </div>
          <div className="flex items-center justify-between text-xs sm:text-sm">
            <span className="text-gray-500 dark:text-gray-400">Entry Price</span>
            <span className="font-mono font-semibold text-gray-900 dark:text-white">
              {activeTrade.entryPrice.toFixed(pair.decimals)}
            </span>
          </div>
          <div className="flex items-center justify-between text-xs sm:text-sm">
            <span className="text-gray-500 dark:text-gray-400">Live Price</span>
            <span className="font-mono font-semibold text-amber-400">{priceDisplay}</span>
          </div>
          <div className="flex items-center justify-between text-xs sm:text-sm">
            <span className="text-gray-500 dark:text-gray-400">Invested</span>
            <span className="font-mono font-bold text-gray-900 dark:text-white">
              {sym} {activeTrade.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>
          <div className="flex items-center justify-between text-xs sm:text-sm">
            <span className="text-gray-500 dark:text-gray-400">Time Left</span>
            <span className="font-mono font-bold text-gray-900 dark:text-white">{remainingSec}s</span>
          </div>
          <div className="flex items-center justify-between text-xs sm:text-sm">
            <span className="text-gray-500 dark:text-gray-400">Potential Profit</span>
            <span className="font-mono font-bold text-[#22c55e]">
              +{sym} {potentialProfit.toFixed(2)}
            </span>
          </div>
          <div className="flex items-center justify-between text-xs sm:text-sm">
            <span className="text-gray-500 dark:text-gray-400">Total Payout</span>
            <span className="font-mono font-bold text-gray-900 dark:text-white">
              {sym} {totalPayout.toFixed(2)}
            </span>
          </div>

          <div className="pt-1">
            <div className="h-2 w-full rounded-full bg-gray-200 dark:bg-[#1f2937] overflow-hidden">
              <div
                className="h-full transition-all duration-200 rounded-full"
                style={{
                  width: `${progressPct}%`,
                  background: activeTrade.direction === 'buy' ? '#10b981' : '#ef4444',
                }}
              />
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 mb-4 sm:mb-5">
          <button
            type="button"
            disabled={belowMin || aboveMax || insufficient || invalidZero}
            onClick={() => onTrade(parsedAmount, 'buy')}
            className="w-full h-14 px-3 rounded-xl bg-[#22c55e] hover:bg-[#16a34a] active:translate-y-px disabled:opacity-55 disabled:cursor-not-allowed text-slate-950 border-2 border-[#15803d] font-black text-base tracking-wide flex items-center justify-center gap-2 transition-colors shadow-md"
          >
            <TrendingUp className="w-5 h-5 stroke-[2.75] shrink-0" />
            <span>{settings.buy_button_label}</span>
            <span className="text-[11px] font-mono font-extrabold px-1.5 py-0.5 rounded bg-black/15">
              +{profitPct}%
            </span>
          </button>
          <button
            type="button"
            disabled={belowMin || aboveMax || insufficient || invalidZero}
            onClick={() => onTrade(parsedAmount, 'sell')}
            className="w-full h-14 px-3 rounded-xl bg-[#dc2626] hover:bg-[#b91c1c] active:translate-y-px disabled:opacity-55 disabled:cursor-not-allowed text-white border-2 border-[#991b1b] font-black text-base tracking-wide flex items-center justify-center gap-2 transition-colors shadow-md"
          >
            <TrendingDown className="w-5 h-5 stroke-[2.75] shrink-0" />
            <span>{settings.sell_button_label}</span>
            <span className="text-[11px] font-mono font-extrabold px-1.5 py-0.5 rounded bg-black/25">
              +{profitPct}%
            </span>
          </button>
        </div>
      )}

      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="text-gray-500 dark:text-gray-400 font-medium">Trade Amount</span>
          <span className="font-mono text-[11px] sm:text-xs text-gray-500 dark:text-gray-400">
            {sym} {minStake.toLocaleString()} – {sym} {maxStake.toLocaleString()}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => adjustAmount(-stepDelta)}
            aria-label="Decrease amount"
            className="w-11 h-11 rounded-lg border border-gray-300 dark:border-[#374151] bg-gray-100 dark:bg-[#1f2937] text-gray-700 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-[#374151] flex items-center justify-center shrink-0 transition-colors"
          >
            <Minus className="w-4 h-4" />
          </button>
          <div className="relative flex-1 min-w-0">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-500 dark:text-gray-400 pointer-events-none">
              {sym}
            </span>
            <input
              type="text"
              inputMode="decimal"
              value={amountStr}
              onChange={(e) => {
                const v = e.target.value;
                if (/^\d*\.?\d*$/.test(v)) setAmountStr(v);
              }}
              className="w-full h-11 pl-10 pr-3 rounded-lg border border-gray-300 dark:border-[#374151] bg-gray-50 dark:bg-[#0a0f1c] text-right font-mono text-sm font-bold text-gray-900 dark:text-white focus:outline-none focus:border-[var(--theme-accent)]"
            />
          </div>
          <button
            type="button"
            onClick={() => adjustAmount(stepDelta)}
            aria-label="Increase amount"
            className="w-11 h-11 rounded-lg border border-gray-300 dark:border-[#374151] bg-gray-100 dark:bg-[#1f2937] text-gray-700 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-[#374151] flex items-center justify-center shrink-0 transition-colors"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {quickChips.map((amt) => {
            const active = parsedAmount === amt;
            return (
              <button
                key={amt}
                type="button"
                onClick={() => setAmountStr(String(amt))}
                className={`min-h-[36px] py-1.5 px-1.5 rounded-lg text-[11px] sm:text-xs font-mono font-semibold border transition-colors whitespace-nowrap truncate ${
                  active
                    ? 'border-[var(--theme-accent)] bg-[var(--theme-accent)] text-black font-bold'
                    : 'border-gray-200 dark:border-[#374151] bg-gray-100 dark:bg-[#1f2937] text-gray-700 dark:text-gray-300 hover:border-gray-400 dark:hover:border-[#4b5563] hover:text-gray-900 dark:hover:text-white'
                }`}
              >
                {sym} {amt.toLocaleString()}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setAmountStr(String(Math.min(maxStake, Math.floor(balance))))}
            className="min-h-[36px] py-1.5 px-2 rounded-lg text-[11px] sm:text-xs font-semibold border border-gray-200 dark:border-[#374151] bg-gray-100 dark:bg-[#1f2937] text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-[#374151] transition-colors"
          >
            Max
          </button>
          <button
            type="button"
            onClick={() => setAmountStr(String(minStake))}
            className="min-h-[36px] py-1.5 px-2 rounded-lg text-[11px] sm:text-xs font-semibold border border-gray-200 dark:border-[#374151] bg-gray-100 dark:bg-[#1f2937] text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-[#374151] transition-colors"
          >
            Min
          </button>
        </div>

        <div className="pt-3 mt-2 border-t border-gray-200 dark:border-[#1f2937] space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-gray-500 dark:text-gray-400">Live Price</span>
            <span className="font-mono font-bold text-gray-900 dark:text-white">{priceDisplay}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-gray-500 dark:text-gray-400">Stake</span>
            <span className="font-mono font-bold text-gray-900 dark:text-white">
              {sym} {parsedAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-gray-500 dark:text-gray-400">Est. Return on Win</span>
            <span className="font-mono font-bold text-[#10b981]">
              {sym}{' '}
              {(parsedAmount * payoutMultiplier).toLocaleString(undefined, {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </span>
          </div>
        </div>

        {belowMin && (
          <p className="text-xs text-amber-500 font-medium">
            Minimum trade amount is {sym} {minStake.toLocaleString(undefined, { maximumFractionDigits: 2 })}
          </p>
        )}
        {aboveMax && (
          <p className="text-xs text-amber-500 font-medium">
            Maximum trade amount is {sym} {maxStake.toLocaleString()}
          </p>
        )}
        {insufficient && !belowMin && !aboveMax && (
          <p className="text-xs text-[#ef4444] font-medium">
            Insufficient balance for this stake. Deposit funds or switch to Demo mode.
          </p>
        )}
      </div>
    </div>
  );
};
