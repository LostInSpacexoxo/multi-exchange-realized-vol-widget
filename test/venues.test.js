import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readVenue } from '../dist/venues.js';
import { parseOptions, exchanges } from '../dist/config.js';
import { collect } from '../dist/snapshot.js';
import { bars, end, hour, metadata, mock } from './fixtures.js';

const candles = bars.slice().reverse();
const generic = candles.map((b) => [
  b.time,
  b.open,
  b.high,
  b.low,
  b.close,
  b.volume,
]);
const strings = generic.map((r) => r.map(String));
const config = parseOptions({ window: 3, limit: 5 });
const fixtures = {
  gateio: [
    /spot\/candlesticks$/,
    { currency_pair: 'BTC_USDT', interval: '1h' },
    generic.map(([t, o, h, l, c, v]) =>
      [t / 1000, 1234, c, h, l, o, v, true].map(String),
    ),
  ],
  kucoin: [
    /market\/candles$/,
    { symbol: 'BTC-USDT', type: '1hour' },
    {
      code: '200000',
      data: generic.map(([t, o, h, l, c, v]) =>
        [t / 1000, o, c, h, l, v, 1234].map(String),
      ),
    },
  ],
  coinbase: [
    /products\/BTC-USD\/candles$/,
    { granularity: '3600' },
    generic.map(([t, o, h, l, c, v]) => [t / 1000, l, h, o, c, v]),
  ],
  hyperliquid: [
    /info$/,
    {},
    generic.map(([t, o, h, l, c, v]) => ({ t, o, h, l, c, v })),
  ],
  kraken: [
    /OHLC$/,
    { pair: 'XBTUSDT', interval: '60' },
    {
      error: [],
      result: {
        last: end / 1000,
        XBTUSDT: generic.map(([t, o, h, l, c, v]) => [
          t / 1000,
          o,
          h,
          l,
          c,
          100,
          v,
          12,
        ]),
      },
    },
  ],
  htx: [
    /market\/history\/kline$/,
    { symbol: 'btcusdt', period: '60min' },
    {
      status: 'ok',
      data: candles.map((b) => ({ ...b, id: b.time / 1000, amount: b.volume })),
    },
  ],
  binance: [/v3\/klines$/, { symbol: 'BTCUSDT', interval: '1h' }, generic],
  bybit: [
    /market\/kline$/,
    { symbol: 'BTCUSDT', interval: '60', category: 'spot' },
    { retCode: 0, result: { list: strings } },
  ],
  okx: [
    /market\/candles$/,
    { instId: 'BTC-USDT', bar: '1H' },
    {
      code: '0',
      msg: '',
      data: strings.map((row) => [...row, '12', '12', '1']),
    },
  ],
  bitget: [
    /spot\/market\/candles$/,
    { symbol: 'BTCUSDT', granularity: '1h' },
    { code: '00000', data: strings },
  ],
};

for (const exchange of exchanges)
  test(exchange + ' SDK requests and normalizes public candles', async (t) => {
    const [path, params, data] = fixtures[exchange];
    const { port, calls } = await mock(
      t,
      ({ body }) => metadata[body.type] ?? data,
    );
    const rows = await readVenue(exchange, config, end, port);
    const call = calls.at(-1);
    assert.match(call.path, path);
    for (const request of calls) {
      const fields = [
        ...Object.keys(request.headers),
        ...Object.keys(request.query),
        ...Object.keys(request.body),
      ];
      assert.ok(
        !fields.some((k) =>
          /authorization|key$|sign(ature)?$|passphrase/i.test(k),
        ),
      );
    }
    if (exchange === 'gateio')
      assert.equal(call.headers['x-gate-channel-id'], 'gateapinode');
    if (exchange === 'bitget')
      assert.equal(call.headers['x-channel-api-code'], 'hbnni');
    if (exchange === 'bybit')
      assert.equal(call.headers['x-referer'], 'bybitapinode');
    for (const [k, v] of Object.entries(params)) assert.equal(call.query[k], v);
    if (exchange === 'hyperliquid')
      assert.deepEqual(call.body, {
        type: 'candleSnapshot',
        req: {
          coin: 'BTC',
          interval: '1h',
          startTime: end - 5 * hour,
          endTime: end - 1,
        },
      });
    else assert.equal(call.method, 'GET');
    assert.deepEqual(rows, candles);
  });

test('common close excludes forming bars, rejects stale, missing and malformed observations and redacts transport failures', async () => {
  const results = await collect(config, end + 1, async (id) => {
    if (id === 'kucoin') return bars.slice(0, 4);
    if (id === 'gateio') return bars.filter((_, i) => i !== 2);
    if (id === 'htx') throw new Error('redact me');
    if (id === 'bybit') return bars.map((b) => ({ ...b, open: NaN }));
    return candles;
  });
  assert.equal(results.rows.length, 6);
  assert.equal(results.errors.length, 4);
  assert.equal(JSON.stringify(results).includes('redact me'), false);
  assert.equal(results.rows[0].market, 'BTC/USD');
  assert.equal(results.rows[1].market, 'BTC-PERP');
  assert.equal(results.rows[0].close, 105);
  assert.equal(results.rows[0].bars, 5);
  assert.equal(results.consensus.atr.median, 20);
});
