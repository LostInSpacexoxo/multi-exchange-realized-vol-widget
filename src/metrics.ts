export interface Candle {
  /** UTC opening timestamp in milliseconds */
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export const metricNames = [
  'realized',
  'parkinson',
  'garmanKlass',
  'trueRange',
  'atr',
  'atrPct',
  'rangePct',
] as const;
export type Metric = (typeof metricNames)[number];
export type Metrics = Record<Metric, number>;

/** Prices must be positive, bars chronological, complete and equally spaced. */
export function calculateMetrics(
  bars: Candle[],
  window: number,
  intervalMs: number,
): Metrics {
  if (!Number.isInteger(window) || window < 2 || bars.length <= window) {
    throw new RangeError(
      'Need a window of at least two returns and one preceding close',
    );
  }
  if (!Number.isSafeInteger(intervalMs) || intervalMs <= 0)
    throw new RangeError('Invalid interval');
  let atr = 0,
    trueRange = 0,
    hl = 0,
    co = 0;
  const returns: number[] = [];
  for (const [i, bar] of bars.entries()) {
    const { open, high, low, close, volume, time } = bar;
    if (
      ![open, high, low, close, volume].every(Number.isFinite) ||
      low <= 0 ||
      volume < 0 ||
      low > Math.min(open, close) ||
      high < Math.max(open, close) ||
      !Number.isSafeInteger(time) ||
      time < 0
    )
      throw new RangeError('Invalid candle');
    if (!i) continue;
    const prev = bars[i - 1]!;
    if (time - prev.time !== intervalMs)
      throw new RangeError('Missing or unordered candles');
    trueRange = Math.max(high, prev.close) - Math.min(low, prev.close);
    if (i <= window) atr += trueRange / window;
    else atr += (trueRange - atr) / window;
    if (i >= bars.length - window) {
      returns.push(Math.log(close / prev.close));
      hl += Math.log(high / low) ** 2;
      co += Math.log(close / open) ** 2;
    }
  }
  const last = bars.at(-1)!;
  const mean = returns.reduce((a, b) => a + b) / window;
  const variance =
    returns.reduce((sum, r) => sum + (r - mean) ** 2, 0) / (window - 1);
  const annualize = (v: number) =>
    100 * Math.sqrt((Math.max(0, v) * 31536000000) / intervalMs);
  const metrics = {
    realized: annualize(variance),
    parkinson: annualize(hl / (4 * window * Math.LN2)),
    garmanKlass: annualize((hl / 2 - (2 * Math.LN2 - 1) * co) / window),
    trueRange,
    atr,
    atrPct: (atr / last.close) * 100,
    rangePct: ((last.high - last.low) / last.close) * 100,
  };
  if (!Object.values(metrics).every(Number.isFinite))
    throw new RangeError('Non-finite result');
  return metrics;
}

export function dispersion(
  rows: { exchange: string; metrics: Metrics }[],
  key: Metric,
) {
  if (!rows.length) return null;
  const sorted = rows.slice().sort((a, b) => a.metrics[key] - b.metrics[key]);
  const first = sorted[0]!,
    last = sorted.at(-1)!;
  const mid = Math.floor(rows.length / 2);
  const median =
    rows.length % 2
      ? sorted[mid]!.metrics[key]
      : sorted[mid - 1]!.metrics[key] / 2 + sorted[mid]!.metrics[key] / 2;
  return {
    min: first.metrics[key],
    median,
    max: last.metrics[key],
    tightest: first.exchange,
    widest: last.exchange,
  };
}
