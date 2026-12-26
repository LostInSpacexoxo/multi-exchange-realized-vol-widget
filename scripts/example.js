// Rebuild the clearly marked synthetic demo from deterministic OHLCV.
import { writeFile } from 'node:fs/promises';
import { parseOptions, exchanges } from '../dist/index.js';
import { collect } from '../dist/snapshot.js';

const now = Date.UTC(2026, 0, 1);
const result = await collect(parseOptions(), now, async (id) => {
  const n = exchanges.indexOf(id);
  const price = (i) => 94500 + 950 * Math.sin(i / 3) + 120 * Math.cos(i * n);
  return Array.from({ length: 100 }, (_, i) => {
    const open = price(i),
      close = price(i + 1);
    const spread = 120 + 10 * n + 80 * Math.abs(Math.sin(i));
    return {
      time: now - (100 - i) * 3600000,
      open,
      close,
      high: Math.max(open, close) + spread,
      low: Math.min(open, close) - spread,
      volume: 1,
    };
  });
});
await writeFile(
  new URL('../public/example.json', import.meta.url),
  JSON.stringify({ synthetic: true, ...result }, null, 2) + '\n',
);
