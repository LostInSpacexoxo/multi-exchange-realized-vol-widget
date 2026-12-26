(() => {
  'use strict';
  const tag = 'multi-exchange-realized-vol';
  const script = document.currentScript;
  const settings = [
    'symbol',
    'exchanges',
    'interval',
    'window',
    'theme',
    'api-url',
    'snapshot-url',
  ];
  const metrics = {
    realized: 'Realized Vol',
    parkinson: 'Parkinson',
    garmanKlass: 'Garman-Klass',
    atrPct: 'ATR%',
  };
  const names = {
    gateio: 'Gate.io',
    kucoin: 'KuCoin',
    coinbase: 'Coinbase',
    hyperliquid: 'Hyperliquid',
    kraken: 'Kraken',
    htx: 'HTX',
    binance: 'Binance',
    bybit: 'Bybit',
    okx: 'OKX',
    bitget: 'Bitget',
  };
  const pct = (n) => n.toFixed(2) + '%';
  const price = (n) =>
    n.toLocaleString('en-US', { maximumSignificantDigits: 7 });
  const date = (value) =>
    new Date(value).toISOString().slice(0, 19).replace('T', ' ') + ' UTC';
  const endpoint = new URL('/api/snapshot', script?.src || location.href);
  const template = document.createElement('template');
  template.innerHTML = `
  <style>
    :host{display:block;color-scheme:light;--bg:#fff;--ink:#17263d;--muted:#576b82;--line:#e1e7ee;--soft:#f4f7fa;--accent:#007568;--tint:#e1f6ef;--bar:#129585;--warn:#984312}
    :host([data-theme=dark]){color-scheme:dark;--bg:#111d2b;--ink:#ecf3fa;--muted:#a3b6cd;--line:#2a3a4d;--soft:#19283b;--accent:#67ead1;--tint:#133c3b;--bar:#45c4af;--warn:#ffc078}
    *{box-sizing:border-box}
    article{font:14px/1.45 system-ui,sans-serif;font-variant-numeric:tabular-nums;color:var(--ink);background:var(--bg);border:1px solid var(--line);border-radius:16px;overflow:hidden;text-align:left;container-type:inline-size}
    header,nav,footer,.title,.tools{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
    header,footer{justify-content:space-between;padding:18px 24px}
    .title{font-size:21px;font-weight:700;letter-spacing:-.03em}
    .mark{color:var(--accent);width:28px}
    small,footer,th,#source{font-size:12px;color:var(--muted);font-weight:500;letter-spacing:0}
    small{display:block}
    .title small{background:var(--soft);padding:4px 8px;border-radius:6px}
    button{font:inherit;font-weight:600;cursor:pointer;background:var(--bg);color:var(--ink);padding:7px 12px;border:1px solid var(--line);border-radius:8px}
    button:hover{color:var(--accent);background:var(--soft)}
    button:focus-visible{outline:2px solid var(--accent)}
    button:disabled{opacity:.6;cursor:progress}
    nav{margin:0 24px;gap:4px;background:var(--soft);padding:4px;width:fit-content;border-radius:10px}
    nav button{border-color:transparent;color:var(--muted);background:none;font-size:13px}
    nav button[aria-pressed=true]{color:var(--accent);background:var(--bg);border-color:var(--line);box-shadow:0 1px 3px #16294012}
    section{display:grid;grid-template-columns:repeat(3,1fr);margin:22px 24px;gap:16px}
    section div+div{padding-left:24px;border-left:1px solid var(--line)}
    strong{font-size:clamp(20px,4cqw,30px);letter-spacing:-.04em}
    section div:first-child strong{color:var(--accent)}
    section span{display:inline-block;margin-left:10px;color:var(--muted);font-size:13px}
    .scroll{overflow:auto}
    table{width:100%;border-collapse:collapse;white-space:nowrap;font-size:13px;text-align:right}
    td,th{padding:10px 12px;border-block:1px solid var(--line)}
    th{background:var(--soft)}
    tr:hover td{background:var(--soft)}
    tr>*:first-child{text-align:left;padding-left:24px;position:sticky;left:0;background:var(--bg);font-weight:650}
    tr>th:first-child{background:var(--soft)}
    tr>*:last-child{padding-right:24px}
    td small{font-size:11px}
    td:nth-child(2){min-width:170px;width:25%;color:var(--accent);font-weight:650}
    .bar{display:flex;align-items:center;gap:10px}
    .bar svg{width:100%;height:9px;min-width:70px;fill:var(--bar);background:var(--tint);border-radius:3px}
    .bar span{min-width:62px}
    .warning,#source.example{color:var(--warn)}
    .warning:not(:empty),#status:not(:empty){padding:18px 24px;background:var(--soft)}
    @container(max-width:640px){
      header,footer{padding:14px}nav,section{margin:14px}nav{display:grid;grid-template-columns:1fr 1fr;width:auto}
      section{gap:6px}section div+div{padding-left:8px}section span{display:block;margin:0;font-size:11px}
      tr>*:first-child{padding-left:14px}td,th{padding:8px}
      .tools{justify-content:space-between;flex:1}
    }
  </style>
  <article aria-label="Exchange volatility comparison">
    <header>
      <div class="title">
        <svg class="mark" viewBox="0 0 28 28" aria-hidden="true"><path d="M1 15h5l4-11 6 20 4-14 3 5h4" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/></svg>
        <span id="pair"></span><small id="config"></small>
      </div>
      <div class="tools"><span id="source"></span><button id="refresh" type="button">↻ Refresh</button></div>
    </header>
    <div role="status" id="status"></div>
    <main hidden>
      <nav aria-label="Comparison metric"></nav>
      <section aria-label="Cross-exchange dispersion"></section>
      <div class="scroll" tabindex="0" role="region" aria-label="Scrollable comparison">
        <table aria-label="Venue metrics"><thead></thead><tbody></tbody></table>
      </div>
    </main>
    <div class="warning"></div>
    <footer></footer>
  </article>`;

  function add(parent, type, text) {
    const node = document.createElement(type);
    if (text !== undefined) node.textContent = text;
    parent.append(node);
    return node;
  }

  function bar(cell, value, max) {
    const line = add(cell, 'div');
    line.className = 'bar';
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('aria-hidden', 'true');
    const rect = document.createElementNS(svg.namespaceURI, 'rect');
    rect.setAttribute('width', (max ? (100 * value) / max : 0) + '%');
    rect.setAttribute('height', '100%');
    rect.setAttribute('rx', '3');
    svg.append(rect);
    line.append(svg);
    add(line, 'span', pct(value));
  }

  class RealizedVol extends HTMLElement {
    static observedAttributes = settings.map((k) => 'data-' + k);
    metric = 'realized';
    constructor() {
      super();
      this.attachShadow({ mode: 'open' }).append(
        template.content.cloneNode(true),
      );
      this.find = (selector) => this.shadowRoot.querySelector(selector);
      this.find('#refresh').onclick = () => this.refresh();
      for (const [key, label] of Object.entries(metrics)) {
        const button = add(this.find('nav'), 'button', label);
        button.type = 'button';
        button.value = key;
        button.onclick = () => {
          this.metric = key;
          this.render();
        };
      }
    }
    connectedCallback() {
      this.refresh();
    }
    disconnectedCallback() {
      this.controller?.abort();
    }
    attributeChangedCallback(name, oldValue, newValue) {
      // During custom-element upgrade attributes arrive before the first connection.
      if (
        this.controller &&
        this.isConnected &&
        name !== 'data-theme' &&
        oldValue !== newValue
      )
        this.refresh();
    }
    async refresh() {
      this.controller?.abort();
      const { signal } = (this.controller = new AbortController());
      const find = this.find;
      const isStatic = !!this.dataset.snapshotUrl;
      find('main').hidden = true;
      find('#refresh').disabled = true;
      find('#pair').textContent = this.dataset.symbol || 'BTC/USDT';
      find('#config').textContent = '';
      find('#source').textContent = isStatic ? 'Static snapshot' : 'Public API';
      find('#status').textContent = 'Loading candles…';
      find('.warning').textContent = '';
      find('footer').replaceChildren();
      try {
        const url = new URL(
          this.dataset.snapshotUrl || this.dataset.apiUrl || endpoint,
          document.baseURI,
        );
        if (
          !['http:', 'https:'].includes(url.protocol) ||
          url.username ||
          url.password ||
          url.search ||
          url.hash
        )
          throw new Error();
        if (!isStatic)
          for (const key of ['symbol', 'interval', 'window', 'exchanges']) {
            if (this.dataset[key]) url.searchParams.set(key, this.dataset[key]);
          }
        const res = await fetch(url, {
          signal,
          credentials: 'omit',
          cache: 'no-store',
          referrerPolicy: 'no-referrer',
        });
        const data = await res.json();
        if (signal.aborted) return;
        if (!res.ok && res.status !== 502) throw new Error();
        const source = data.synthetic
          ? 'Synthetic example'
          : isStatic
            ? 'Static snapshot'
            : 'API snapshot';
        find('#source').textContent = source + ' · ' + date(data.timestamp);
        find('#source').classList.toggle('example', !!data.synthetic);
        find('#pair').textContent = data.symbol;
        find('#config').textContent =
          data.interval + ' × ' + data.window + ' bars';
        find('.warning').textContent = data.errors
          .map((e) => names[e.exchange] + ' — ' + e.error)
          .join(' · ');
        find('#status').textContent = data.rows.length
          ? ''
          : 'No complete markets available.';
        add(find('footer'), 'span', 'Candle close · ' + date(data.candleEnd));
        add(
          find('footer'),
          'span',
          'Volatility annualized · ATR and TR in quote units',
        );
        if (data.rows.length) {
          this.data = data;
          this.render();
          find('main').hidden = false;
        }
      } catch {
        if (!signal.aborted)
          find('#status').textContent =
            'Unable to load snapshot. Check the URL, settings and CORS access.';
      } finally {
        if (!signal.aborted) find('#refresh').disabled = false;
      }
    }
    render() {
      const key = this.metric;
      const summary = this.data.consensus[key];
      const rows = this.data.rows
        .slice()
        .sort((a, b) => b.metrics[key] - a.metrics[key]);
      for (const b of this.find('nav').children)
        b.setAttribute('aria-pressed', String(b.value === key));
      const stats = this.find('section');
      stats.replaceChildren();
      for (const [label, value, detail] of [
        ['Median', summary.median, rows.length + ' venues'],
        ['Tightest', summary.min, names[summary.tightest]],
        ['Widest', summary.max, names[summary.widest]],
      ]) {
        const group = add(stats, 'div');
        add(group, 'small', label);
        add(group, 'strong', pct(value));
        add(group, 'span', detail);
      }
      const head = this.find('thead'),
        body = this.find('tbody');
      head.replaceChildren();
      body.replaceChildren();
      const header = add(head, 'tr');
      const other = Object.keys(metrics).filter((k) => k !== key);
      for (const label of [
        'Exchange',
        metrics[key],
        ...other.map((k) => metrics[k]),
        'ATR',
        'TR',
        'Range %',
        'Close',
        'Bars',
      ]) {
        add(header, 'th', label).scope = 'col';
      }
      for (const row of rows) {
        const tr = add(body, 'tr'),
          m = row.metrics;
        add(add(tr, 'td', names[row.exchange]), 'small', row.market);
        bar(add(tr, 'td'), m[key], summary.max);
        for (const k of other) add(tr, 'td', pct(m[k]));
        for (const value of [
          price(m.atr),
          price(m.trueRange),
          pct(m.rangePct),
          price(row.close),
          row.bars,
        ])
          add(tr, 'td', value);
      }
    }
  }

  if (!customElements.get(tag)) customElements.define(tag, RealizedVol);
  if (!script || script.hasAttribute('data-register-only')) return;
  const mount = () => {
    if (
      document.querySelector(tag) &&
      !settings.some((k) => script.hasAttribute('data-' + k))
    )
      return;
    const widget = document.createElement(tag);
    for (const key of settings) {
      const attr = 'data-' + key;
      if (script.hasAttribute(attr))
        widget.setAttribute(attr, script.getAttribute(attr));
    }
    if (document.body.contains(script)) script.after(widget);
    else document.body.append(widget);
  };
  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', mount, { once: true });
  else mount();
})();
