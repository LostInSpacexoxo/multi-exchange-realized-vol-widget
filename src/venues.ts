import { RestClient as Gate } from 'gateio-api';
import { SpotClient as KuCoin } from 'kucoin-api';
import { CBExchangeClient as Coinbase } from 'coinbase-api';
import { RestClient as Hyperliquid } from '@siebly/hyperliquid-api';
import { SpotClient as Kraken } from '@siebly/kraken-api';
import { SpotClient as HTX } from '@siebly/htx-api';
import { MainClient as Binance } from 'binance';
import { RestClientV5 as Bybit } from 'bybit-api';
import { RestClient as OKX } from 'okx-api';
import { RestClientV2 as Bitget } from 'bitget-api';
import { minutes, type Config, type Exchange } from './config.js';
import type { Candle } from './metrics.js';

function numeric(value: unknown) {
  if (typeof value === 'number') return value;
  return typeof value === 'string' && value.trim() ? Number(value) : NaN;
}
function candle([
  time,
  open,
  high,
  low,
  close,
  volume,
]: readonly unknown[]): Candle {
  return {
    time: numeric(time),
    open: numeric(open),
    high: numeric(high),
    low: numeric(low),
    close: numeric(close),
    volume: numeric(volume),
  };
}
const seconds = (value: unknown) => numeric(value) * 1000;
const periods = {
  '1m': '1min',
  '5m': '5min',
  '15m': '15min',
  '1h': '1hour',
} as const;

export function marketName(id: Exchange, symbol: string) {
  const base = symbol.split('/')[0];
  if (id === 'hyperliquid') return base + '-PERP';
  if (id === 'coinbase') return base + '/USD';
  return symbol;
}

// The optional loopback port is internal to the SDK integration tests.
export async function readVenue(
  id: Exchange,
  config: Config,
  end: number,
  loopbackPort?: number,
): Promise<Candle[]> {
  const { interval, limit, symbol } = config;
  const [base] = symbol.split('/') as [string, string];
  const pair = symbol.replace('/', '');
  const dashed = symbol.replace('/', '-');
  const period = periods[interval];
  const mins = minutes[interval];
  const start = end - limit * mins * 60000;
  const size = limit + 1; // allow one forming candle
  const options = loopbackPort
    ? { baseUrl: 'http://127.0.0.1:' + loopbackPort }
    : {};
  const network = { timeout: 15000 };
  switch (id) {
    case 'gateio': {
      const rows = await new Gate(options, network).getSpotCandles({
        currency_pair: symbol.replace('/', '_'),
        interval,
        limit: size,
      });
      return rows.map(([time, , close, high, low, open, volume]) =>
        candle([seconds(time), open, high, low, close, volume]),
      );
    }
    case 'kucoin': {
      const rows = await new KuCoin(options, network).getKlines({
        symbol: dashed,
        type: period,
        startAt: start / 1000,
        endAt: end / 1000,
      });
      return rows.data.map(([time, open, close, high, low, volume]) =>
        candle([seconds(time), open, high, low, close, volume]),
      );
    }
    case 'coinbase': {
      const rows: unknown[][] = await new Coinbase(
        options,
        network,
      ).getProductCandles({
        product_id: marketName(id, symbol).replace('/', '-'),
        granularity: mins * 60,
        start: new Date(start).toISOString(),
        end: new Date(end).toISOString(),
      });
      return rows.map(([time, low, high, open, close, volume]) =>
        candle([seconds(time), open, high, low, close, volume]),
      );
    }
    case 'hyperliquid': {
      const rows = await new Hyperliquid(options, network).getCandles({
        coin: base,
        interval,
        startTime: start,
        endTime: end - 1,
      });
      return rows.map((r) => candle([r.t, r.o, r.h, r.l, r.c, r.v]));
    }
    case 'kraken': {
      const rows = await new Kraken(options, network).getCandles({
        pair: pair.replace(/^BTC/, 'XBT'),
        interval: mins,
        since: start / 1000 - 1,
      });
      const data = Object.values(rows.result).find((v) => Array.isArray(v));
      return (data ?? []).map(([time, open, high, low, close, , volume]) =>
        candle([seconds(time), open, high, low, close, volume]),
      );
    }
    case 'htx': {
      const rows = await new HTX(options, network).getKlines({
        symbol: pair.toLowerCase(),
        period: interval === '1h' ? '60min' : period,
        size,
      });
      return rows.data.map((r) =>
        candle([seconds(r.id), r.open, r.high, r.low, r.close, r.amount]),
      );
    }
    case 'binance':
      return (
        await new Binance(options, network).getKlines({
          symbol: pair,
          interval,
          limit: size,
        })
      ).map(candle);
    case 'bybit': {
      const rows = await new Bybit(options, network).getKline({
        category: 'spot',
        symbol: pair,
        interval: `${mins}`,
        limit: size,
      });
      return rows.result.list.map(candle);
    }
    case 'okx': {
      const rows = await new OKX(options, network).getCandles({
        instId: dashed,
        bar: interval === '1h' ? '1H' : interval,
        limit: String(size),
      });
      return rows.filter((r) => String(r[8]) === '1').map(candle);
    }
    case 'bitget': {
      const rows = await new Bitget(options, network).getSpotCandles({
        symbol: pair,
        granularity: interval === '1h' ? '1h' : periods[interval],
        limit: String(size),
      });
      return rows.data.map(candle);
    }
  }
}
