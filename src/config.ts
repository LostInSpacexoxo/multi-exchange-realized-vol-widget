export const exchanges = [
  'gateio',
  'kucoin',
  'coinbase',
  'hyperliquid',
  'kraken',
  'htx',
  'binance',
  'bybit',
  'okx',
  'bitget',
] as const;
export type Exchange = (typeof exchanges)[number];
export const minutes = { '1m': 1, '5m': 5, '15m': 15, '1h': 60 } as const;
export type Interval = keyof typeof minutes;

export interface Options {
  symbol?: string;
  exchanges?: string | readonly Exchange[];
  interval?: Interval;
  limit?: number;
  window?: number;
}

export class InputError extends Error {}

function integer(input: unknown) {
  if (typeof input === 'number') return input;
  return typeof input === 'string' && /^\d+$/.test(input) ? Number(input) : NaN;
}

export function parseOptions(options: Options | Record<string, string> = {}) {
  if (
    Object.keys(options).some(
      (k) =>
        !['symbol', 'exchanges', 'interval', 'limit', 'window'].includes(k),
    )
  )
    throw new InputError('Unknown snapshot option');
  const symbol = (options.symbol ?? 'BTC/USDT').toUpperCase();
  if (!/^[A-Z0-9]{1,14}\/(USD|USDC|USDT)$/.test(symbol))
    throw new InputError('Expected BASE/USDT, BASE/USDC or BASE/USD');
  const interval = options.interval ?? '1h';
  if (!Object.hasOwn(minutes, interval))
    throw new InputError('Expected interval 1m, 5m, 15m or 1h');
  const window = integer(options.window ?? 24);
  const limit = integer(options.limit ?? 100);
  if (
    !Number.isInteger(limit) ||
    limit < 3 ||
    limit > 199 ||
    !Number.isInteger(window) ||
    window < 2 ||
    window >= limit
  )
    throw new InputError('Expected 2 <= window < limit <= 199');
  const list = options.exchanges ?? 'all';
  const names =
    typeof list === 'string'
      ? list
          .toLowerCase()
          .split(',')
          .map((id) => id.trim())
      : list;
  const ids =
    names.length === 1 && names[0] === 'all' ? exchanges : [...new Set(names)];
  if (
    !ids.length ||
    !ids.every((id): id is Exchange => exchanges.some((x) => x === id))
  )
    throw new InputError('Unknown exchange');
  return {
    symbol,
    interval: interval as Interval,
    window,
    limit,
    exchanges: ids as readonly Exchange[],
  };
}
export type Config = ReturnType<typeof parseOptions>;
