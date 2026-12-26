import { createServer } from 'node:http';
import { once } from 'node:events';

export const end = Date.UTC(2026, 0, 1);
export const hour = 3600000;
export const bars = Array.from({ length: 6 }, (_, i) => ({
  time: end - (5 - i) * hour,
  open: 100 + i,
  high: 110 + i,
  low: 90 + i,
  close: 101 + i,
  volume: 12,
}));
export const metadata = {
  allPerpMetas: [{ universe: [{ name: 'BTC' }] }],
  spotMeta: { tokens: [], universe: [] },
  perpDexs: [null],
};
export async function listen(t, server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  return 'http://127.0.0.1:' + server.address().port;
}

export async function mock(t, respond) {
  const calls = [];
  const server = createServer(async (req, res) => {
    let body = '';
    for await (const part of req) body += part;
    const url = new URL(req.url, 'http://localhost');
    const call = {
      path: url.pathname,
      query: Object.fromEntries(url.searchParams),
      headers: req.headers,
      method: req.method,
      body: body.startsWith('{')
        ? JSON.parse(body)
        : Object.fromEntries(new URLSearchParams(body)),
    };
    calls.push(call);
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify(respond(call)));
  });
  const baseUrl = await listen(t, server);
  return { port: server.address().port, baseUrl, calls };
}
