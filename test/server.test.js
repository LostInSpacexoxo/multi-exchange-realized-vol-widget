import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  createWidgetServer,
  formatSnapshot,
  parseOptions,
  exchanges,
} from '../dist/index.js';
import { collect } from '../dist/snapshot.js';
import { bars, end, listen } from './fixtures.js';

const config = parseOptions({ exchanges: 'gateio,bybit', window: 2 });
const data = await collect(config, end, async (id) =>
  id === 'gateio' ? bars : [],
);

test('strict normalized inputs', () => {
  assert.equal(parseOptions({ symbol: 'eth/usdt' }).symbol, 'ETH/USDT');
  assert.deepEqual(parseOptions({ exchanges: 'OKX,okx' }).exchanges, ['okx']);
  for (const options of [
    { window: 1 },
    { limit: 24 },
    { limit: 200 },
    { interval: '2h' },
    { symbol: 'a?b' },
    { exchanges: 'unknown' },
    { apiKey: '' },
  ])
    assert.throws(() => parseOptions(options));
});

test('formats preserve metrics, timestamps, substitutions and partial failures', () => {
  assert.deepEqual(JSON.parse(formatSnapshot(data, 'json')), data);
  const csv = formatSnapshot(data, 'csv')
    .split('\n')
    .map((line) => line.split(','));
  assert.equal(csv.length, 3);
  assert.ok(csv.every((row) => row.length === csv[0].length));
  assert.equal(csv[1][0], data.timestamp);
  assert.equal(csv[1][csv[0].indexOf('atr')], '20');
  assert.equal(csv[2].at(-1), 'Insufficient recent candles');
  const table = formatSnapshot(data, 'table');
  assert.match(table, /20\.0000/);
  assert.match(table, /19\.05%/);
  assert.match(table, /median/);
  assert.match(table, /bybit +Insufficient/);
});

test('offline CLI help, exchange names and validation', () => {
  const run = (...args) =>
    spawnSync(process.execPath, ['dist/cli.js', ...args], { encoding: 'utf8' });
  assert.match(run('--help').stdout, /snapshot/);
  assert.equal(run('exchanges').stdout.trim(), exchanges.join('\n'));
  for (const args of [
    ['--window', '0'],
    ['--format', 'html'],
    ['--unknown', 'ignored'],
  ]) {
    const result = run('snapshot', ...args);
    assert.equal(result.status, 1);
    assert.doesNotMatch(result.stderr, /ignored/);
  }
});

test('GET routes serve assets and snapshot, with a closed parameter list', async (t) => {
  let count = 0;
  const url = await listen(
    t,
    createWidgetServer(async (options) => {
      count++;
      assert.deepEqual(options, config);
      return data;
    }),
  );
  for (const [path, content] of [
    ['/', /widget.js/],
    ['/iframe.html', /widget.js/],
    ['/widget.js', /attachShadow/],
    ['/example.json', /synthetic/],
  ]) {
    const res = await fetch(url + path);
    assert.equal(res.status, 200);
    assert.match(await res.text(), content);
  }
  const api = url + '/api/snapshot';
  const res = await fetch(api + '?exchanges=gateio,bybit&window=2');
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('access-control-allow-origin'), '*');
  assert.deepEqual(await res.json(), data);
  assert.equal((await fetch(api, { method: 'POST' })).status, 405);
  for (const query of [
    '?apiKey=',
    '?limit=-1',
    '?window=2&window=3',
    '?symbol=bad',
    '?interval=1d',
  ])
    assert.equal((await fetch(api + query)).status, 400);
  assert.equal((await fetch(url + '/package.json')).status, 404);
  assert.equal(count, 1);
});

test('upstream failures remain visible without leaking exception messages', async (t) => {
  const url = await listen(
    t,
    createWidgetServer(async (options) => {
      if (options.window === 2) throw new Error('redact me');
      return collect(options, end, async () => []);
    }),
  );
  const res = await fetch(url + '/api/snapshot');
  assert.equal(res.status, 502);
  assert.equal((await res.json()).errors.length, 10);
  const failed = await fetch(url + '/api/snapshot?window=2');
  assert.equal(failed.status, 500);
  assert.doesNotMatch(await failed.text(), /redact me/);
});
