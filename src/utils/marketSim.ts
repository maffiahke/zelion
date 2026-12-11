import { Candle, TradeDirection, TradingPair } from '../types/market';

export function generateHistoricalCandles(pair: TradingPair, count = 75): Candle[] {
  const nowSec = Math.floor(Date.now() / 1000);
  const alignedNow = nowSec - (nowSec % 60);
  const candles: Candle[] = [];
  let price = pair.base_price * (1 - 0.002 + Math.random() * 0.004);

  for (let i = count; i >= 1; i--) {
    const time = alignedNow - i * 60;
    const open = price;
    const step = (Math.random() - 0.495) * pair.volatility * 6 * price + pair.drift * price;
    const close = Math.max(pair.base_price * 0.85, open + step);
    const wickUp = Math.random() * pair.volatility * 3.5 * price;
    const wickDown = Math.random() * pair.volatility * 3.5 * price;
    const high = Math.max(open, close) + wickUp;
    const low = Math.min(open, close) - wickDown;

    candles.push({
      time,
      open: Number(open.toFixed(pair.decimals)),
      high: Number(high.toFixed(pair.decimals)),
      low: Number(low.toFixed(pair.decimals)),
      close: Number(close.toFixed(pair.decimals)),
    });
    price = close;
  }

  return candles;
}

export function stepLiveCandle(
  prevCandle: Candle,
  pair: TradingPair,
  nowMs = Date.now(),
  candleSeconds = 60
): Candle {
  const nowSec = Math.floor(nowMs / 1000);
  const bucketTime = nowSec - (nowSec % candleSeconds);
  const deltaPct = (Math.random() - 0.495) * pair.volatility * 1.45 + pair.drift;
  const nextCloseRaw = Math.max(pair.base_price * 0.75, prevCandle.close * (1 + deltaPct));
  const nextClose = Number(nextCloseRaw.toFixed(pair.decimals));

  if (bucketTime > prevCandle.time) {
    return {
      time: bucketTime,
      open: prevCandle.close,
      high: Math.max(prevCandle.close, nextClose),
      low: Math.min(prevCandle.close, nextClose),
      close: nextClose,
    };
  }

  return {
    time: prevCandle.time,
    open: prevCandle.open,
    high: Number(Math.max(prevCandle.high, nextClose).toFixed(pair.decimals)),
    low: Number(Math.min(prevCandle.low, nextClose).toFixed(pair.decimals)),
    close: nextClose,
  };
}

export function playTradeSound(kind: 'open' | 'win' | 'loss'): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const presets = {
      open: { freq: 880, freq2: 1100, duration: 0.12, type: 'sine' as OscillatorType },
      win: { freq: 660, freq2: 880, duration: 0.18, type: 'sine' as OscillatorType },
      loss: { freq: 330, freq2: 220, duration: 0.22, type: 'sine' as OscillatorType },
    };
    const cfg = presets[kind];
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = cfg.type;
    osc.frequency.setValueAtTime(cfg.freq, ctx.currentTime);
    osc.frequency.linearRampToValueAtTime(cfg.freq2, ctx.currentTime + 0.6 * cfg.duration);
    gain.gain.setValueAtTime(0.14, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + cfg.duration);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + cfg.duration);
    osc.onended = () => {
      ctx.close().catch(() => {});
    };
  } catch {
    // Ignore audio context blocks
  }
}

export interface ScannerFactor {
  name: string;
  score: number;
  note: string;
}

export interface ScannerAnalysis {
  direction: 'BUY' | 'SELL' | 'NEUTRAL';
  strength: 'STRONG' | 'MEDIUM' | 'WEAK';
  confidence: number;
  summary: string;
  factors: ScannerFactor[];
}

function calcEma(values: number[], period: number): number[] {
  const k = 2 / (period + 1);
  const res: number[] = [];
  values.forEach((v, idx) => {
    res.push(idx === 0 ? v : v * k + res[idx - 1] * (1 - k));
  });
  return res;
}

function calcRsi(closes: number[], period = 14): number {
  if (closes.length <= period) return 50;
  let gains = 0;
  let losses = 0;
  for (let i = closes.length - period; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }
  if (losses === 0) return 78;
  const rs = gains / losses;
  return 100 - 100 / (1 + rs);
}

export function analyzeMarketForScan(
  candles: Candle[],
  requestedSide: TradeDirection
): ScannerAnalysis {
  const valid = candles.filter((c) => c && Number.isFinite(c.close));
  if (valid.length < 20) {
    return {
      direction: 'NEUTRAL',
      strength: 'WEAK',
      confidence: 50,
      summary: 'Gathering sufficient candle history for a full technical scan.',
      factors: [],
    };
  }

  const closes = valid.map((c) => c.close);
  const ema9 = calcEma(closes, 9);
  const ema21 = calcEma(closes, 21);
  const lastEma9 = ema9[ema9.length - 1];
  const lastEma21 = ema21[ema21.length - 1];
  const emaDiffPct = (lastEma9 - lastEma21) / lastEma21;

  const rsi = calcRsi(closes, 14);
  const lastCandle = valid[valid.length - 1];
  const range = Math.max(lastCandle.high - lastCandle.low, 1e-9);
  const bodyRatio = (lastCandle.close - lastCandle.open) / range;

  const prev3 = valid.slice(-4, -1);
  const avgMove =
    prev3.reduce((acc, c) => acc + (c.close - c.open), 0) / Math.max(prev3.length, 1);

  const emaScore = Math.max(-1, Math.min(1, emaDiffPct * 400));
  const rsiScore = Math.max(-1, Math.min(1, (50 - rsi) / 25)); // oversold favors buy
  const momentumScore = Math.max(-1, Math.min(1, bodyRatio * 0.7 + (avgMove >= 0 ? 0.3 : -0.3)));

  const composite = emaScore * 0.45 + momentumScore * 0.35 + rsiScore * 0.2;
  const alignedScore = requestedSide === 'buy' ? composite : -composite;

  const confidence = Math.round(Math.min(89, Math.max(52, 62 + alignedScore * 24)));
  const strength: 'STRONG' | 'MEDIUM' | 'WEAK' =
    confidence >= 74 ? 'STRONG' : confidence >= 60 ? 'MEDIUM' : 'WEAK';

  const direction: 'BUY' | 'SELL' | 'NEUTRAL' =
    confidence < 54 ? 'NEUTRAL' : requestedSide === 'buy' ? 'BUY' : 'SELL';

  const factors: ScannerFactor[] = [
    {
      name: 'EMA 9/21 Trend',
      score: emaScore,
      note: lastEma9 >= lastEma21 ? 'Bullish short-term crossover' : 'Bearish short-term pressure',
    },
    {
      name: 'RSI (14)',
      score: rsiScore,
      note: `RSI at ${rsi.toFixed(1)} (${rsi > 65 ? 'overbought zone' : rsi < 35 ? 'oversold bounce' : 'balanced range'})`,
    },
    {
      name: 'Candle Momentum',
      score: momentumScore,
      note: bodyRatio >= 0 ? 'Buyers defending close' : 'Sellers pressing candle close',
    },
  ];

  const summary =
    direction === 'NEUTRAL'
      ? 'Mixed short-term signals across EMA and momentum; wait for clearer breakout.'
      : direction === 'BUY'
        ? `Upside continuation signal detected with ${strength.toLowerCase()} short-interval momentum.`
        : `Downside rejection setup detected with ${strength.toLowerCase()} short-interval pressure.`;

  return {
    direction,
    strength,
    confidence,
    summary,
    factors,
  };
}
