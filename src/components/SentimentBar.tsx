import React, { useEffect, useRef, useState } from 'react';
import { Candle } from '../types/market';

interface SentimentBarProps {
  pairId: string;
  candle: Candle | null;
}

export const SentimentBar: React.FC<SentimentBarProps> = ({ pairId, candle }) => {
  const [buyPct, setBuyPct] = useState(55);
  const candleRef = useRef<Candle | null>(null);
  candleRef.current = candle;

  useEffect(() => {
    const hash = pairId.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
    setBuyPct(42 + (hash % 31));
  }, [pairId]);

  useEffect(() => {
    const id = setInterval(() => {
      const c = candleRef.current;
      let momentum = 0;
      if (c) {
        const range = c.high - c.low;
        if (range > 0) {
          momentum = Math.max(-1, Math.min(1, (c.close - c.open) / range));
        }
      }
      const target = 50 + 35 * momentum;
      setBuyPct((prev) =>
        Math.min(92, Math.max(8, prev + (target - prev) * 0.25 + (Math.random() - 0.5) * 3))
      );
    }, 1000);
    return () => clearInterval(id);
  }, []);

  const buyRounded = Math.round(buyPct);
  const sellRounded = 100 - buyRounded;

  return (
    <div
      className="flex flex-col items-center h-full w-full py-2 select-none"
      title={`Traders sentiment: ${buyRounded}% buy / ${sellRounded}% sell`}
    >
      <span className="text-[10px] font-bold font-mono text-[#22c55e] leading-none mb-1.5">
        {buyRounded}%
      </span>
      <div className="relative flex-1 w-1.5 rounded-full overflow-hidden bg-[#ef4444]">
        <div
          className="absolute top-0 left-0 right-0 bg-[#22c55e] transition-[height] duration-1000 ease-out"
          style={{ height: `${buyRounded}%` }}
        />
        <div
          className="absolute left-0 right-0 h-[2px] bg-white transition-[top] duration-1000 ease-out"
          style={{ top: `calc(${buyRounded}% - 1px)` }}
        />
      </div>
      <span className="text-[10px] font-bold font-mono text-[#ef4444] leading-none mt-1.5">
        {sellRounded}%
      </span>
    </div>
  );
};
