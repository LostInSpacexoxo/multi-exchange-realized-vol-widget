import { createServer } from 'node:http';
import test from 'node:test';
import assert from 'node:assert/strict';
import { delimiter, join } from 'node:path';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { createWidgetServer } from '../dist/index.js';
import { listen, bars, end } from './fixtures.js';
import { collect } from '../dist/snapshot.js';

const executablePath = [
  process.env.CHROME_PATH,
  chromium.executablePath(),
  ...(process.env.PATH ?? '')
    .split(delimiter)
    .flatMap((dir) =>
      ['google-chrome', 'chromium'].map((name) => join(dir, name)),
    ),
].find((p) => p && existsSync(p));

test(
  'browser renders static demo, iframe and single script with isolated styles and switchable metrics',
  { skip: !executablePath && 'Set CHROME_PATH for browser integration' },
  async (t) => {
    const requests = [];
    const base = await listen(
      t,
      createWidgetServer(async (options) => {
        requests.push(options);
        return collect(options, end, async () => bars);
      }),
    );
    const browser = await chromium.launch({ executablePath, headless: true });
    t.after(() => browser.close());
    const page = await browser.newPage({
      viewport: { width: 1280, height: 950 },
    });
    page.setDefaultTimeout(4000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/*', (route) =>
      new URL(route.request().url()).origin === base
        ? route.continue()
        : route.abort(),
    );
    await page.goto(base + '/#example');
    await page.locator('tbody tr').first().waitFor();
    assert.equal(await page.locator('tbody tr').count(), 10);
    assert.match(
      await page.locator('multi-exchange-realized-vol #source').innerText(),
      /Synthetic example.*2026-01-01/,
    );
    assert.equal(await page.locator('tbody svg rect').count(), 10);

    const first = await page.locator('section strong').first().innerText();
    await page.getByRole('button', { name: 'ATR%' }).click();
    assert.notEqual(
      await page.locator('section strong').first().innerText(),
      first,
    );
    await page.getByRole('button', { name: 'Dark theme' }).click();
    assert.equal(
      await page
        .locator('multi-exchange-realized-vol')
        .getAttribute('data-theme'),
      'dark',
    );
    assert.equal(requests.length, 0);
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(
      base + '/iframe.html?theme=dark&symbol=ETH%2FUSDT&exchanges=okx&window=3',
    );
    await page.locator('tbody tr').waitFor();
    assert.equal(await page.locator('#pair').innerText(), 'ETH/USDT');
    assert.equal(
      await page.evaluate(() => globalThis.document.body.scrollWidth),
      360,
    );
    assert.equal(requests.length, 1);
    assert.deepEqual(requests[0].exchanges, ['okx']);
    const host = await listen(
      t,
      createServer((req, res) => {
        res.setHeader('content-type', 'text/html');
        res.end(
          `<script src="${base}/widget.js" data-symbol="BTC/USDT" data-api-url="${base}/api/snapshot" data-exchanges="gateio" data-window="3" data-interval="1h"></script>`,
        );
      }),
    );
    await page.route(host + '/**', (route) => route.continue());
    await page.goto(host);
    await page.locator('tbody tr').waitFor();
    assert.deepEqual(requests.at(-1).exchanges, ['gateio']);
    await page.locator('#refresh').click();
    await page.locator('tbody tr').waitFor();
    assert.equal(requests.length, 3);
    await page.locator('multi-exchange-realized-vol').evaluate((node, base) => {
      node.dataset.snapshotUrl = base + '/example.json?invalid=1';
    }, base);
    await page
      .getByText('Unable to load snapshot.', { exact: false })
      .waitFor();
    assert.equal(await page.locator('main').isVisible(), false);
    const saved = await collect(requests[0], end, async () => bars);
    let staticReads = 0;
    const manual = await listen(
      t,
      createServer((req, res) => {
        if (req.url === '/saved.json') {
          staticReads++;
          res.setHeader('content-type', 'application/json');
          res.end(JSON.stringify(saved));
          return;
        }
        res.setHeader('content-type', 'text/html');
        res.end(`<multi-exchange-realized-vol data-symbol="BTC/USDT" data-window="8" data-snapshot-url="./saved.json"></multi-exchange-realized-vol>
      <script src="${base}/widget.js"></script>`);
      }),
    );
    await page.route(manual + '/**', (route) => route.continue());
    await page.goto(manual);
    await page.locator('tbody tr').waitFor();
    assert.equal(await page.locator('multi-exchange-realized-vol').count(), 1);
    assert.match(
      await page.locator('#source').innerText(),
      /Static snapshot.*2026-01-01/,
    );
    assert.equal(await page.locator('#pair').innerText(), 'ETH/USDT');
    assert.equal(staticReads, 1);
    assert.equal(requests.length, 3);
    assert.deepEqual(errors, []);
  },
);
