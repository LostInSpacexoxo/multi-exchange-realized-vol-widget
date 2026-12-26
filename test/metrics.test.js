import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateMetrics, dispersion } from '../dist/metrics.js';

const hour = 3600000;
const candle = (i, open, high, low, close) => ({
  time: i * hour,
  open,
  high,
  low,
  close,
  volume: 0,
});
const bars = [
  candle(0, 100, 100, 100, 100),
  candle(1, 110, 125, 105, 120),
  candle(2, 120, 125, 99, 100),
  candle(3, 105, 110, 104, 108),
];
function close(a, b) {
  assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);
}

test('sample log volatility and high-low estimators in annualized percent', () => {
  const m = calculateMetrics(bars.slice(0, 3), 2, hour);
  const scale = 100 * Math.sqrt(8760);
  close(m.realized, Math.SQRT2 * Math.log(1.2) * scale);
  const hl = (Math.log(125 / 105) ** 2 + Math.log(125 / 99) ** 2) / 2;
  const co = (Math.log(120 / 110) ** 2 + Math.log(100 / 120) ** 2) / 2;
  close(m.parkinson, Math.sqrt(hl / (4 * Math.LN2)) * scale);
  close(m.garmanKlass, Math.sqrt(hl / 2 - (2 * Math.LN2 - 1) * co) * scale);
  const shorter = calculateMetrics(
    bars.slice(0, 3).map((b) => ({ ...b, time: b.time / 4 })),
    2,
    hour / 4,
  );
  close(shorter.realized, 2 * m.realized);
});

test('Wilder seeds on true ranges including gaps, then smooths all available history', () => {
  assert.equal(calculateMetrics(bars.slice(0, 3), 2, hour).atr, 25.5);
  const m = calculateMetrics(bars, 2, hour);
  assert.equal(m.trueRange, 10);
  assert.equal(m.atr, 17.75);
  close(m.atrPct, (17.75 / 108) * 100);
  close(m.rangePct, (6 / 108) * 100);
  close(
    m.realized,
    (Math.abs(Math.log(100 / 120) - Math.log(108 / 100)) / Math.SQRT2) *
      100 *
      Math.sqrt(8760),
  );
});

test('flat markets yield finite zeros', () => {
  const m = calculateMetrics(
    bars.map((b) => ({ ...bars[0], time: b.time })),
    2,
    hour,
  );
  assert.deepEqual(Object.values(m), Array(7).fill(0));
});

test('invalid inputs never yield estimates', () => {
  for (const change of [
    { open: 0 },
    { high: NaN },
    { close: Infinity },
    { low: -1 },
    { high: 100 },
    { time: 0 },
    { volume: -1 },
    { volume: NaN },
  ]) {
    assert.throws(() =>
      calculateMetrics([bars[0], { ...bars[1], ...change }, bars[2]], 2, hour),
    );
  }
  for (const window of [1, 2.5, 4, NaN])
    assert.throws(() => calculateMetrics(bars, window, hour));
  for (const interval of [0, NaN, 1])
    assert.throws(() => calculateMetrics(bars, 2, interval));
});

test('dispersion includes venue identities and numeric medians', () => {
  const rows = [10, 2, 6, 4].map((realized) => ({
    exchange: String(realized),
    metrics: { realized },
  }));
  assert.deepEqual(dispersion(rows, 'realized'), {
    min: 2,
    median: 5,
    max: 10,
    tightest: '2',
    widest: '10',
  });
  assert.equal(dispersion(rows.slice(0, 3), 'realized').median, 6);
  assert.equal(dispersion([], 'realized'), null);
});
