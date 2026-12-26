# Multi-exchange realized volatility v0.1.0

## Goal
Compare public candle volatility and range across ten exchanges in a reusable browser widget, Node ESM library and CLI.

## Decisions
- Use only keyless public REST methods on the ten specified SDKs. Keep clients on the Node side. Expose a same-origin snapshot endpoint and a static JSON option to a standalone Shadow DOM script and iframe.
- Normalize symbols and closed UTC candles before calculating annualized close returns, Parkinson and Garman-Klass, range, true range and Wilder ATR. Report actual markets, timestamps and venue failures. Aggregate comparable results using min, median and max.
- Use timestamped snapshots, explicit refresh, light/dark themes, a metric switcher and accessible SVG/table views. No credentials, trading or tracking in the product.

## Acceptance criteria
- All ten venues support the default BTC/USDT hourly comparison with disclosed market substitutions. Bad data and insufficient history cannot produce misleading numbers.
- CLI commands, HTML embeds and the JSON endpoint share the same results. The browser has no dependencies on Node. The installable MIT package contains the demos, executable and typed library.

## Test plan
Check numerical fixtures, validation, formatting, server and browser behavior offline. Exercise real SDK requests and signed attribution against isolated mocks only. Typecheck, lint, build and smoke-test the packed install. Verify the live test refuses to run without explicit opt-in. Leave production data checks to an authorized environment.
