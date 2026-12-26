#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { exchanges, InputError, parseOptions } from './config.js';
import { formatSnapshot, formats, type Format } from './format.js';
import { createWidgetServer } from './server.js';
import { snapshot } from './snapshot.js';

const help = `multi-exchange-realized-vol-widget
  snapshot [--symbol BTC/USDT] [--exchanges all] [--interval 1h]
           [--limit 100] [--window 24] [--format table|json|csv]
  serve    [--port 8787] [--host 127.0.0.1]
  exchanges
  --help

Public data only. Use comma-separated exchange IDs or all.
Intervals 1m, 5m, 15m, 1h. Use 2 <= window < limit <= 199.`;

async function main([command, ...args]: string[]) {
  if (!command || ['-h', '--help'].includes(command) || args.includes('--help'))
    return console.log(help);
  if (command === 'exchanges' && !args.length)
    return console.log(exchanges.join('\n'));
  if (command !== 'snapshot' && command !== 'serve')
    throw new InputError('Unknown command. See --help');
  const keys =
    command === 'serve'
      ? ['host', 'port']
      : ['symbol', 'interval', 'window', 'limit', 'exchanges', 'format'];
  const options = Object.fromEntries(
    keys.map((k) => [k, { type: 'string' as const }]),
  );
  const { values } = parseArgs({
    args,
    options,
    strict: true,
    allowPositionals: false,
  });
  if (command === 'serve') {
    const { host = '127.0.0.1', port = '8787' } = values;
    if (!/^\d+$/.test(port) || +port > 65535 || !host)
      throw new InputError('Invalid host or port');
    const server = createWidgetServer();
    server.once('error', () => {
      console.error('Could not start HTTP server');
      process.exitCode = 1;
    });
    server.listen(+port, host, () => {
      const address = server.address();
      if (address && typeof address !== 'string')
        console.log(
          `Listening on http://${host.includes(':') ? '[' + host + ']' : host}:${address.port}/`,
        );
    });
    return;
  }
  const { format = 'table', ...input } = values;
  if (!formats.includes(format as Format))
    throw new InputError('Expected format table, json or csv');
  const result = await snapshot(parseOptions(input));
  console.log(formatSnapshot(result, format as Format));
  if (!result.rows.length) process.exitCode = 1;
}
main(process.argv.slice(2)).catch((error) => {
  console.error(
    error instanceof InputError ? error.message : 'Command failed. See --help',
  );
  process.exitCode = 1;
});
