import {
  minutes,
  parseOptions,
  type Config,
  type Exchange,
  type Options,
} from './config.js';
import {
  calculateMetrics,
  dispersion,
  metricNames,
  type Metric,
  type Candle,
  type Metrics,
} from './metrics.js';
import { marketName, readVenue } from './venues.js';

export interface Venue {
  exchange: Exchange;
  market: string;
  bars: number;
  close: number;
  metrics: Metrics;
}
export interface Snapshot extends Config {
  timestamp: string;
  candleEnd: string;
  rows: Venue[];
  errors: { exchange: Exchange; error: string }[];
  consensus: Record<Metric, ReturnType<typeof dispersion>>;
}

// Walk backward from the common close. Older gaps truncate ATR warm-up,
// and any gap inside the requested window excludes the venue.
function recent(bars: Candle[], end: number, step: number, limit: number) {
  const index = new Map(bars.map((b) => [b.time, b]));
  const result: Candle[] = [];
  for (let i = 1; i <= limit; i++) {
    const bar = index.get(end - i * step);
    if (!bar) break;
    result.push(bar);
  }
  return result.reverse();
}

export async function collect(
  config: Config,
  now: number,
  read: typeof readVenue,
): Promise<Snapshot> {
  const step = minutes[config.interval] * 60000;
  const end = Math.floor(now / step) * step;
  const results = await Promise.all(
    config.exchanges.map(async (exchange) => {
      let data: Candle[];
      try {
        data = await read(exchange, config, end);
      } catch {
        return { exchange, error: 'Market data unavailable' };
      }
      const bars = recent(data, end, step, config.limit);
      if (bars.length <= config.window)
        return { exchange, error: 'Insufficient recent candles' };
      try {
        const metrics = calculateMetrics(bars, config.window, step);
        return {
          exchange,
          market: marketName(exchange, config.symbol),
          bars: bars.length,
          close: bars.at(-1)!.close,
          metrics,
        };
      } catch {
        return { exchange, error: 'Invalid candle data' };
      }
    }),
  );
  const rows: Venue[] = [],
    errors: Snapshot['errors'] = [];
  for (const result of results) {
    if (result.metrics) rows.push(result);
    else errors.push(result);
  }
  const consensus = Object.fromEntries(
    metricNames.map((key) => [key, dispersion(rows, key)]),
  ) as Snapshot['consensus'];
  return {
    ...config,
    timestamp: new Date(now).toISOString(),
    candleEnd: new Date(end).toISOString(),
    rows,
    errors,
    consensus,
  };
}

export async function snapshot(options: Options = {}): Promise<Snapshot> {
  return collect(parseOptions(options), Date.now(), readVenue);
}
