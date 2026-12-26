import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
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
import { mock } from './fixtures.js';

// Test-only clients. Reject non-loopback URLs before any network transport.
async function local(t, respond) {
  const { baseUrl, calls } = await mock(t, respond);
  return {
    calls,
    options: {
      baseUrl,
      customFetchFn: (url, init) => {
        assert.equal(new URL(url).origin, baseUrl);
        return fetch(url, { ...init, redirect: 'error' });
      },
    },
  };
}
const fake = () => randomBytes(32).toString('base64');
const cases = [
  [
    'Gate.io',
    Gate,
    'submitSpotOrder',
    {},
    'sign',
    (r) => r.headers['x-gate-channel-id'] === 'gateapinode',
  ],
  [
    'KuCoin',
    KuCoin,
    'submitHFOrder',
    { code: '200000', data: {} },
    'kc-api-sign',
    (r) =>
      r.headers['kc-api-partner'] === 'NODESDK' &&
      r.headers['kc-api-partner-sign'],
  ],
  [
    'Coinbase',
    Coinbase,
    'submitOrder',
    {},
    'cb-access-sign',
    (r) =>
      r.body.client_oid?.startsWith('cbnode') &&
      r.headers['user-agent'].startsWith('cbnode/'),
  ],
  [
    'Kraken',
    Kraken,
    'submitOrder',
    { error: [], result: {} },
    'api-sign',
    (r) => r.body.broker === 'AA56 N84G TOOP ELJQ',
  ],
  [
    'HTX',
    HTX,
    'submitOrder',
    { status: 'ok', data: '1' },
    null,
    (r) =>
      r.query.Signature &&
      r.body.channel_code === 'AA8568bd0c' &&
      r.body['client-order-id']?.startsWith('AA8568bd0c'),
  ],
  [
    'Binance',
    Binance,
    'submitNewOrder',
    {},
    null,
    (r) =>
      r.query.signature && r.query.newClientOrderId?.startsWith('x-C5MUFJUJ'),
  ],
  [
    'Bybit',
    Bybit,
    'submitOrder',
    { retCode: 0, result: {} },
    'x-bapi-sign',
    (r) => r.headers['x-referer'] === 'bybitapinode',
  ],
  [
    'OKX',
    OKX,
    'submitOrder',
    { code: '0', msg: '', data: [] },
    'ok-access-sign',
    (r) => r.body.tag === '159881cb7207BCDE',
  ],
  [
    'Bitget',
    Bitget,
    'spotSubmitOrder',
    { code: '00000', data: {} },
    'access-sign',
    (r) => r.headers['x-channel-api-code'] === 'hbnni',
  ],
];

for (const [name, Client, method, response, signature, attributed] of cases) {
  test(name + ' SDK signs and attributes a loopback-only order', async (t) => {
    const { options, calls } = await local(t, () => response);
    const client = new Client({
      ...options,
      apiKey: fake(),
      apiSecret: fake(),
      apiPassphrase: fake(),
      apiPass: fake(),
      api_key: fake(),
      api_secret: fake(),
      key: fake(),
      secret: fake(),
    });
    await client[method]({
      symbol: 'MOCK',
      side: 'buy',
      price: '1',
      amount: '1',
    });
    assert.equal(calls.length, 1);
    const request = calls[0];
    assert.equal(request.method, 'POST');
    if (signature) assert.ok(request.headers[signature]);
    assert.ok(attributed(request));
  });
}

test('Hyperliquid signs the referral and uses the approved SDK builder on loopback', async (t) => {
  const { options, calls } = await local(t, ({ body }) =>
    body.type === 'userRole'
      ? { role: 'user' }
      : body.type === 'maxBuilderFee'
        ? 100
        : { status: 'ok', response: { type: 'default' } },
  );
  const client = new Hyperliquid({
    ...options,
    privateKey: '0x' + randomBytes(32).toString('hex'),
  });
  await client.submitOrder({
    orders: [
      { a: 0, b: true, p: '1', s: '1', r: false, t: { limit: { tif: 'Gtc' } } },
    ],
  });
  const actions = calls
    .filter((r) => r.path === '/exchange')
    .map((r) => r.body);
  assert.equal(
    actions.find((r) => r.action.type === 'setReferrer')?.action.code,
    'SIEBLY',
  );
  const builder = actions.find((r) => r.action.type === 'order')?.action
    .builder;
  assert.equal(builder?.f, 100);
  assert.equal(builder?.b, '0x72f1ad41b790228c4bc4c08eb1e007bf6e4448c2');
  assert.ok(actions.every((r) => r.signature?.r && r.signature.s));
});
