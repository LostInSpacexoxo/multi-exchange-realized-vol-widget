import { metricNames, type Metric } from './metrics.js';
import type { Snapshot } from './snapshot.js';

export const formats = ['table', 'json', 'csv'] as const;
export type Format = (typeof formats)[number];
function decimal(n: number) {
  return n !== 0 && Math.abs(n) < 0.0001 ? n.toExponential(3) : n.toFixed(4);
}
function display(key: Metric, n: number) {
  return ['trueRange', 'atr'].includes(key) ? decimal(n) : n.toFixed(2) + '%';
}

export function formatSnapshot(data: Snapshot, format: Format = 'table') {
  if (format === 'json') return JSON.stringify(data, null, 2);
  if (format === 'csv') {
    const prefix = [
      data.timestamp,
      data.candleEnd,
      data.symbol,
      data.interval,
      data.window,
    ];
    return [
      [
        'timestamp',
        'candleEnd',
        'symbol',
        'interval',
        'window',
        'exchange',
        'market',
        'bars',
        'close',
        ...metricNames,
        'error',
      ],
      ...data.rows.map((r) => [
        ...prefix,
        r.exchange,
        r.market,
        r.bars,
        r.close,
        ...metricNames.map((key) => r.metrics[key]),
        '',
      ]),
      ...data.errors.map((r) => [
        ...prefix,
        r.exchange,
        '',
        '',
        '',
        ...metricNames.map(() => ''),
        r.error,
      ]),
    ]
      .map((row) => row.join(','))
      .join('\n');
  }
  const lines = [
    [
      'Exchange',
      'Market',
      'Close',
      'Realized',
      'Parkinson',
      'Garman-Klass',
      'TR',
      'ATR',
      'ATR %',
      'Range %',
    ],
    ...data.rows.map((r) => [
      r.exchange,
      r.market,
      decimal(r.close),
      ...metricNames.map((key) => display(key, r.metrics[key])),
    ]),
  ];
  for (const stat of ['min', 'median', 'max'] as const) {
    if (data.rows.length)
      lines.push([
        stat,
        '',
        '',
        ...metricNames.map((key) => display(key, data.consensus[key]![stat])),
      ]);
  }
  const widths = lines[0]!.map((_, i) =>
    Math.max(...lines.map((row) => row[i]!.length)),
  );
  const summary = data.consensus.realized;
  return [
    `${data.symbol}  ${data.interval}  window ${data.window}  snapshot ${data.timestamp}  close ${data.candleEnd}`,
    ...lines.map((row) =>
      row
        .map((cell, i) =>
          i < 2 ? cell.padEnd(widths[i]!) : cell.padStart(widths[i]!),
        )
        .join('  '),
    ),
    ...(summary
      ? [`Realized vol tightest ${summary.tightest}, widest ${summary.widest}`]
      : []),
    ...data.errors.map((r) => r.exchange + '  ' + r.error),
  ].join('\n');
}
