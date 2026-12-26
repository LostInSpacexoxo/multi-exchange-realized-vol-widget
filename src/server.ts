import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { InputError, parseOptions } from './config.js';
import { snapshot } from './snapshot.js';

const assets = new Map([
  ['/', 'index.html'],
  ['/index.html', 'index.html'],
  ['/iframe.html', 'iframe.html'],
  ['/widget.js', 'widget.js'],
  ['/example.json', 'example.json'],
]);

export function createWidgetServer(load: typeof snapshot = snapshot) {
  return createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    function send(status: number, data: unknown) {
      res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
      });
      res.end(JSON.stringify(data));
    }
    if (req.method !== 'GET') {
      res.setHeader('Allow', 'GET');
      return send(405, { error: 'GET only' });
    }
    if (req.headers.authorization || req.headers['x-api-key'])
      return send(400, { error: 'Public requests only' });
    try {
      const url = new URL(req.url ?? '/', 'http://localhost');
      if (url.pathname === '/api/snapshot') {
        res.setHeader('Access-Control-Allow-Origin', '*');
        if (new Set(url.searchParams.keys()).size !== url.searchParams.size)
          throw new InputError('Duplicate option');
        const options = parseOptions(Object.fromEntries(url.searchParams));
        const result = await load(options);
        return send(result.rows.length ? 200 : 502, result);
      }
      const file = assets.get(url.pathname);
      if (!file) return send(404, { error: 'Unknown route' });
      const content = await readFile(
        new URL('../public/' + file, import.meta.url),
      );
      const type = file.endsWith('.js')
        ? 'text/javascript'
        : file.endsWith('.json')
          ? 'application/json'
          : 'text/html';
      res.writeHead(200, { 'Content-Type': type + '; charset=utf-8' });
      res.end(content);
    } catch (error) {
      if (error instanceof InputError)
        return send(400, { error: error.message });
      send(500, { error: 'Request failed' });
    }
  });
}
