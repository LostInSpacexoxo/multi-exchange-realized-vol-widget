import { once } from 'node:events';
import assert from 'node:assert/strict';
import { createWidgetServer, exchanges, metricNames } from '../dist/index.js';

if (process.env.RUN_LIVE_TESTS !== '1') {
  console.error('Live public exchange requests require RUN_LIVE_TESTS=1.');
  process.exit(1);
}

const server = createWidgetServer();
server.listen(0, '127.0.0.1');
await once(server, 'listening');
try {
  const base = 'http://127.0.0.1:' + server.address().port;
  for (const [path, pattern] of [
    ['/', /widget\.js/],
    ['/iframe.html', /multi-exchange-realized-vol/],
    ['/widget.js', /customElements\.define/],
  ]) {
    const res = await fetch(base + path);
    assert.ok(res.ok);
    assert.match(await res.text(), pattern);
  }
  const response = await fetch(
    base +
      '/api/snapshot?symbol=BTC%2FUSDT&interval=1h&limit=100&window=24&exchanges=all',
  );
  const data = await response.json();
  let passed = 0;
  for (const exchange of exchanges) {
    const row = data.rows?.find((r) => r.exchange === exchange);
    const reason = data.errors?.find((e) => e.exchange === exchange)?.error;
    if (
      !row ||
      row.bars < 25 ||
      !metricNames.every(
        (k) => Number.isFinite(row.metrics[k]) && row.metrics[k] >= 0,
      )
    ) {
      console.error(exchange, reason ?? 'Missing or invalid data');
      continue;
    }
    console.log(
      exchange,
      row.market,
      row.bars,
      'bars',
      'realized',
      row.metrics.realized.toFixed(2) + '%',
      'ATR',
      row.metrics.atr,
      'ATR%',
      row.metrics.atrPct.toFixed(2),
    );
    passed++;
  }
  assert.equal(passed, 10, 'All ten public feeds must supply usable candles');
  assert.equal(response.status, 200);
  assert.equal(data.errors.length, 0);
  assert.ok(Number.isFinite(data.consensus.atr.median));
} finally {
  server.close();
}
