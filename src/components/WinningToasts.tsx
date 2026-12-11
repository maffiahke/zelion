import React, { useEffect, useState } from 'react';
import { CheckCircle2, TrendingDown, TrendingUp, X, XCircle } from 'lucide-react';
import { KENYAN_TRADER_NAMES } from '../data/defaults';
import { CurrencyCode } from '../types/market';

export interface ToastNotice {
  id: string;
  kind: 'open' | 'win' | 'loss' | 'tie' | 'info' | 'error';
  title: string;
  subtitle?: string;
}

interface ChartWinningToast {
  id: number;
  trader: string;
  amountKes: number;
  side: 'left' | 'right';
}

interface WinningToastsProps {
  enabled: boolean;
  currency: CurrencyCode;
  conversionRate: number;
}

export const ChartWinningToasts: React.FC<WinningToastsProps> = ({
  enabled,
  currency,
  conversionRate,
}) => {
  const [items, setItems] = useState<ChartWinningToast[]>([]);

  useEffect(() => {
    if (!enabled) return;
    let counter = 0;
    let timeoutId: ReturnType<typeof setTimeout>;

    const schedule = () => {
      const delay = 14000 + Math.random() * 18000;
      timeoutId = setTimeout(() => {
        const trader =
          KENYAN_TRADER_NAMES[Math.floor(Math.random() * KENYAN_TRADER_NAMES.length)];
        const amountKes = Math.round((500 + Math.random() * 14500) / 10) * 10;
        const id = ++counter;
        const side: 'left' | 'right' = Math.random() > 0.5 ? 'right' : 'left';
        setItems((prev) => [...prev.slice(-1), { id, trader, amountKes, side }]);
        setTimeout(() => {
          setItems((prev) => prev.filter((x) => x.id !== id));
        }, 4200);
        schedule();
      }, delay);
    };

    schedule();
    return () => clearTimeout(timeoutId);
  }, [enabled]);

  if (items.length === 0) return null;

  const sym = currency === 'USD' ? '$' : 'KSh';

  return (
    <div className="pointer-events-none absolute top-3 inset-x-3 z-10 flex justify-between items-start gap-2">
      {items.map((item) => {
        const amt = currency === 'USD' ? item.amountKes / conversionRate : item.amountKes;
        return (
          <div
            key={item.id}
            className={`px-3 py-1.5 rounded-lg bg-[#111827] border border-emerald-500/40 shadow-lg text-xs text-white flex items-center gap-2 animate-toast-in ${
              item.side === 'right' ? 'ml-auto' : ''
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5 text-[#10b981] shrink-0 animate-pulse" />
            <span>
              <strong className="font-semibold">{item.trader}</strong> just won{' '}
              <span className="font-mono font-bold text-[#34d399]">
                {sym} {amt.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </span>
          </div>
        );
      })}
    </div>
  );
};

export const ToastStack: React.FC<{
  toasts: ToastNotice[];
  onDismiss: (id: string) => void;
}> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div className="fixed top-16 inset-x-3 sm:inset-x-auto sm:right-4 z-[70] flex flex-col gap-2 sm:max-w-xs sm:w-full pointer-events-none">
      {toasts.map((t) => {
        const isWin = t.kind === 'win';
        const isLoss = t.kind === 'loss' || t.kind === 'error';
        const isOpen = t.kind === 'open';
        return (
          <div
            key={t.id}
            onClick={() => onDismiss(t.id)}
            className={`pointer-events-auto cursor-pointer relative overflow-hidden rounded-lg px-3 py-2.5 shadow-xl border flex items-center gap-2.5 transition-all animate-toast-in group ${
              isWin
                ? 'bg-[#111827] border-emerald-500/60 text-white shadow-emerald-950/30'
                : isLoss
                  ? 'bg-[#111827] border-red-500/60 text-white shadow-red-950/30'
                  : 'bg-[#111827] border-blue-500/50 text-white shadow-blue-950/30'
            }`}
          >
            <div
              className={`absolute top-0 left-0 bottom-0 w-1 ${
                isWin ? 'bg-[#10b981]' : isLoss ? 'bg-[#ef4444]' : isOpen ? 'bg-blue-500' : 'bg-amber-400'
              }`}
            />
            <div className="shrink-0">
              {isWin ? (
                <CheckCircle2 className="w-4 h-4 text-[#10b981]" />
              ) : isLoss ? (
                <XCircle className="w-4 h-4 text-[#ef4444]" />
              ) : isOpen ? (
                <TrendingUp className="w-4 h-4 text-blue-400" />
              ) : (
                <TrendingDown className="w-4 h-4 text-amber-400" />
              )}
            </div>
            <div className="min-w-0 flex-1 pr-3">
              <div className="text-xs font-bold leading-tight">{t.title}</div>
              {t.subtitle && (
                <div className="text-[10px] text-gray-300 mt-0.5 font-mono truncate">
                  {t.subtitle}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDismiss(t.id);
              }}
              aria-label="Dismiss"
              className="absolute right-2 top-2 p-1 rounded text-gray-400 hover:text-white transition-colors opacity-60 group-hover:opacity-100"
            >
              <X className="w-3 h-3" />
            </button>
            <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-black/20 overflow-hidden">
              <div
                className={`h-full animate-toast-progress ${
                  isWin ? 'bg-[#10b981]' : isLoss ? 'bg-[#ef4444]' : 'bg-blue-400'
                }`}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
};
