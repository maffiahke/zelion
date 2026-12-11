import React from 'react';
import { X } from 'lucide-react';
import { HowToTradeStep } from '../types/market';

interface HowToTradeModalProps {
  open: boolean;
  onClose: () => void;
  steps: HowToTradeStep[];
  siteName: string;
}

export const HowToTradeModal: React.FC<HowToTradeModalProps> = ({
  open,
  onClose,
  steps,
  siteName,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[500px] max-h-[calc(100dvh-2rem)] flex flex-col rounded-2xl bg-white dark:bg-[#111827] border border-gray-200 dark:border-[#1f2937] text-gray-900 dark:text-white p-4 sm:p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 mb-4">
          <div className="flex-1 text-center">
            <h2 className="text-xl md:text-2xl font-bold">How To Trade on {siteName}</h2>
            <p className="text-gray-500 dark:text-gray-400 text-sm mt-1">
              Master the market in {steps.length} simple steps and start earning
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1 text-gray-400 hover:text-gray-900 dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-1">
          {steps.map((s, idx) => (
            <div
              key={s.step}
              className="flex gap-4 p-4 rounded-xl bg-gray-50 dark:bg-[#1f2937] border border-gray-200 dark:border-[#374151]"
            >
              <div className="shrink-0">
                <div className="w-8 h-8 rounded-full border border-[var(--theme-accent)] text-[var(--theme-accent)] flex items-center justify-center font-bold font-mono text-sm">
                  {s.step || idx + 1}
                </div>
              </div>
              <div>
                <h4 className="font-bold text-gray-900 dark:text-white mb-1 text-sm">{s.title}</h4>
                <p className="text-xs md:text-sm text-gray-600 dark:text-gray-400 leading-relaxed">
                  {s.body.split(/(BUY|SELL)/g).map((part, i) =>
                    part === 'BUY' ? (
                      <span key={i} className="text-[var(--theme-accent)] font-bold">
                        BUY
                      </span>
                    ) : part === 'SELL' ? (
                      <span key={i} className="text-[#ef4444] font-bold">
                        SELL
                      </span>
                    ) : (
                      <span key={i}>{part}</span>
                    )
                  )}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
