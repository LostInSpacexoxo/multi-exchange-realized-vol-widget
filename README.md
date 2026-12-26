# multi-exchange-realized-vol-widget

```sh
npm install multi-exchange-realized-vol-widget
npx multi-exchange-realized-vol-widget serve
```

Open [the demo](http://127.0.0.1:8787/) in a browser. The default comparison uses closed hourly BTC/USDT candles from ten public feeds. Requires Node.js 20+ and ESM. The npm commands target the published package. For a source install use GitHub or the checkout instructions below.

```sh
npm install github:LostInSpacexoxo/multi-exchange-realized-vol-widget
```

**Hyperliquid disclosure** — The pinned [@siebly/hyperliquid-api 1.2.0](https://www.npmjs.com/package/@siebly/hyperliquid-api/v/1.2.0) SDK uses referral code **SIEBLY** and a **0.1% builder-fee approval limit**. Its trading methods can attempt to set the referral on the first order, modification or cancellation. The SDK includes the builder on orders after confirming wallet approval and can attempt approval when configured with a main wallet. **This widget, CLI and server are strictly read-only.** They accept no API keys, use no wallets, place no orders and request no approvals. There is no telemetry or tracking.

## Use the CLI

```sh
npx multi-exchange-realized-vol-widget --help
npx multi-exchange-realized-vol-widget exchanges
```

Actual offline output of `exchanges` in v0.1.0 follows.

```text
gateio
kucoin
coinbase
hyperliquid
kraken
htx
binance
bybit
okx
bitget
```

The following commands fetch public market data. The first uses all default settings.

```sh
npx multi-exchange-realized-vol-widget snapshot --symbol BTC/USDT --exchanges all --interval 1h --limit 100 --window 24 --format table
npx multi-exchange-realized-vol-widget snapshot --symbol ETH/USDT --exchanges kraken,okx --interval 15m --window 12 --format csv
npx multi-exchange-realized-vol-widget snapshot --symbol BTC/USDT --format json > snapshot.json
npx multi-exchange-realized-vol-widget serve --host 127.0.0.1 --port 8787
```

- Use `BASE/USDT`, `BASE/USDC` or `BASE/USD` and an interval of `1m`, `5m`, `15m` or `1h`. Select comma-separated IDs from `exchanges` or use `all`.
- `limit` caps the number of closed candles used, including ATR warm-up. It must exceed `window` and be at most 199. The window must contain at least two returns.
- JSON includes the request settings, UTC capture time, common candle end, per-market rows, errors and full consensus. CSV emits one row per venue. Table output adds minimum, median and maximum values. An unavailable venue is reported and excluded. An entirely failed snapshot returns a nonzero CLI exit status and HTTP 502.

Example table excerpt from the **synthetic fixture**, generated offline with the v0.1.0 formatter. These prices do not represent market observations.

```text
BTC/USDT  1h  window 24  snapshot 2026-01-01T00:00:00.000Z  close 2026-01-01T00:00:00.000Z
Exchange     Market         Close  Realized  Parkinson  Garman-Klass        TR       ATR  ATR %  Range %
gateio       BTC/USDT  95513.5031    21.55%     32.39%        35.76%  456.2863  536.7818  0.56%    0.48%
kucoin       BTC/USDT  95496.9814    22.14%     33.83%        37.44%  462.1597  565.5548  0.59%    0.48%
```

## Embed in HTML

The script registers a Shadow DOM custom element and mounts it at the script location. No browser framework, module loader or Node dependency is needed.

```html
<script src="http://127.0.0.1:8787/widget.js"
        data-symbol="BTC/USDT" data-exchanges="all"
        data-interval="1h" data-window="24" data-theme="dark"></script>
```

For multiple instances register once and add elements explicitly. Use `light` (default) or `dark`. The endpoint defaults to `/api/snapshot` on the script's origin. A relative attribute URL resolves against the embedding document.

```html
<script src="http://127.0.0.1:8787/widget.js" data-register-only></script>
<multi-exchange-realized-vol
  data-api-url="http://127.0.0.1:8787/api/snapshot"
  data-symbol="ETH/USDT" data-exchanges="kucoin,gateio,bybit"
  data-interval="5m" data-window="36" data-theme="light">
</multi-exchange-realized-vol>
```

For an iframe, use the same settings as query parameters without the `data-` prefix.

```html
<iframe title="Exchange volatility" width="100%" height="940"
  src="http://127.0.0.1:8787/iframe.html?symbol=BTC%2FUSDT&amp;interval=1h&amp;window=24&amp;theme=dark"></iframe>
```

The metric switcher ranks venues by the selected percentage and scales SVG bars from zero to the maximum. Use **Refresh** or call the element's `refresh()` method for a new snapshot. The widget shows both capture time and candle close in UTC. It does not poll in the background.

### CORS and static sites

Exchange CORS policies can prevent direct browser reads. The local `serve` proxy runs the ten SDKs in Node. Its public GET endpoint accepts just the snapshot parameters, for example [a two-venue request](http://127.0.0.1:8787/api/snapshot?symbol=BTC%2FUSDT&exchanges=gateio,kraken&interval=1h&window=24&limit=100). It allows cross-origin reads without credentials. Keep the default loopback binding for local use. An HTTPS page may block local HTTP requests. Use a reachable same-origin endpoint or static JSON instead.

Copy `public/widget.js` and your CLI-generated `snapshot.json` to a static HTTP(S) host. A cross-origin JSON host must allow CORS for the embedding origin. Use plain public URLs without user information, query strings or fragments. The widget omits credentials when fetching snapshots.

```html
<script src="./widget.js" data-snapshot-url="./snapshot.json"></script>
```

Static JSON takes precedence over the API and supplies its own symbol, interval, venues, window and timestamp. Refresh reads the file again. Replace it to update the numbers. For an offline example, serve the contents of `public/` with any static HTTP server and open `index.html#example`, or visit [the synthetic demo](http://127.0.0.1:8787/#example) under `serve`. The example is marked synthetic in both JSON and the display. API failures never substitute example data.

## Node API

```js
import { snapshot, formatSnapshot } from 'multi-exchange-realized-vol-widget';

const result = await snapshot({
  symbol: 'BTC/USDT', exchanges: ['coinbase', 'kraken'],
  interval: '1h', limit: 100, window: 24
});
console.log(formatSnapshot(result, 'table'));
console.log(result.consensus.atrPct);
```

`createWidgetServer()` returns a Node HTTP server. For offline calculations call `calculateMetrics(candles, window, intervalMs)` with contiguous, oldest-first objects containing `time` (opening Unix milliseconds), `open`, `high`, `low`, `close` and `volume`. Prices must be positive and finite. The package exports TypeScript declarations.

### Markets and methodology

Coinbase uses the USD spot market for the base asset. Hyperliquid uses the native perpetual, for example BTC-PERP. Kraken uses XBT for BTC requests. Other spot pairs use the requested quote where listed. Compare the market column before interpreting differences. Dollar and stablecoin quotes can diverge, and perpetual prices can differ from spot. Absolute TR and ATR are in each market's quote units, without currency conversion.

Snapshots use the last closed UTC interval at request start. The adapter sorts by opening time, excludes forming bars and takes consecutive data back from the common close. Missing history shortens the ATR warm-up. Fewer than `window + 1` consecutive candles excludes that venue. Regional restrictions, listing differences and rate limits may also affect coverage.

For the last *n* complete bars let *A* be 365 days divided by the candle duration. Logs are natural. Each volatility figure is 100 times the square root of annualized variance.

| Field | Calculation |
| --- | --- |
| `realized` | Sample variance of the last *n* log close-to-close returns, times *A*, before square root and percent conversion |
| `parkinson` | Mean squared log high/low divided by 4 ln(2), times *A*, before conversion |
| `garmanKlass` | Mean of 0.5 ln²(high/low) − (2 ln(2) − 1) ln²(close/open), times *A*, before conversion |
| `trueRange` | max(high, previous close) − min(low, previous close) on the last bar |
| `atr` | Mean of the first *n* true ranges, then Wilder smoothing with weight 1/*n* for each subsequent range |
| `atrPct`, `rangePct` | 100 × ATR / close and 100 × (high − low) / close |

For every metric, `consensus` reports the unweighted median, min, max and the tightest and widest exchange IDs. A tie uses request order. No usable markets yields null for that metric.

## Siebly SDKs

All exchange reads use the packages' public REST methods. Their TypeScript declarations catch differences in interval formats and parameter names. They also implement exchange-specific signing for authenticated clients and reconnect handling for WebSocket clients. This package only needs public REST reads. It preserves SDK broker, referral and channel behavior. The browser only reads JSON.

| Venue | npm | GitHub | Method |
| --- | --- | --- | --- |
| Gate.io | [gateio-api](https://www.npmjs.com/package/gateio-api) | [source](https://github.com/sieblyio/gateio-api) | RestClient.getSpotCandles |
| KuCoin | [kucoin-api](https://www.npmjs.com/package/kucoin-api) | [source](https://github.com/sieblyio/kucoin-api) | SpotClient.getKlines |
| Coinbase | [coinbase-api](https://www.npmjs.com/package/coinbase-api) | [source](https://github.com/sieblyio/coinbase-api) | CBExchangeClient.getProductCandles |
| Hyperliquid | [@siebly/hyperliquid-api](https://www.npmjs.com/package/@siebly/hyperliquid-api) | [source](https://github.com/sieblyio/hyperliquid-api) | RestClient.getCandles |
| Kraken | [@siebly/kraken-api](https://www.npmjs.com/package/@siebly/kraken-api) | [source](https://github.com/sieblyio/kraken-api) | SpotClient.getCandles |
| HTX | [@siebly/htx-api](https://www.npmjs.com/package/@siebly/htx-api) | [source](https://github.com/sieblyio/htx-api) | SpotClient.getKlines |
| Binance | [binance](https://www.npmjs.com/package/binance) | [source](https://github.com/sieblyio/binance) | MainClient.getKlines |
| Bybit | [bybit-api](https://www.npmjs.com/package/bybit-api) | [source](https://github.com/sieblyio/bybit-api) | RestClientV5.getKline |
| OKX | [okx-api](https://www.npmjs.com/package/okx-api) | [source](https://github.com/sieblyio/okx-api) | RestClient.getCandles |
| Bitget | [bitget-api](https://www.npmjs.com/package/bitget-api) | [source](https://github.com/sieblyio/bitget-api) | RestClientV2.getSpotCandles |

## From a checkout

```sh
npm ci
npm run typecheck
npm run build
npm run lint
npm test
npm run verify:package
node dist/cli.js serve
```

Offline tests use loopback SDK fixtures. Test-only signing checks use ephemeral fake values and reject non-loopback transport. Chrome integration runs when Chrome or Chromium is detected or `CHROME_PATH` is set. Run `node scripts/example.js` after building to regenerate the synthetic file. Package verification installs the tarball in a temporary directory and needs registry access or a populated npm cache.

`npm run test:live` exits nonzero without explicit opt-in. Only in an environment authorized for live public exchange access, run `RUN_LIVE_TESTS=1 npm run test:live`. It checks the served pages, widget and snapshot on loopback and requires usable metrics from all ten public feeds.

[MIT license](LICENSE)
