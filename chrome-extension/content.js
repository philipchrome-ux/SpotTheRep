/**
 * SpotTheRep — eBay listing content script.
 * Injects a "Scan with SpotTheRep" button next to the Buy Box / listing title
 * and opens a slide-over drawer that runs the live Gemini authenticity scan.
 *
 * Fully self-contained: Shadow DOM UI, own fetch layer, no page dependencies.
 */
(() => {
  'use strict';

  if (window.__fitcheckInjected) return;
  window.__fitcheckInjected = true;

  /* ------------------------------------------------------------------ *
   * Config
   * ------------------------------------------------------------------ */

  const PRIMARY_MODELS = ['gemini-3.8-flash'];
  const FALLBACK_MODELS = ['gemini-3.5-flash-lite'];
  const FAST_RETRY_DELAY_MS = 1500;
  const CLICKS_KEY = 'fitcheck-epn-clicks';
  const KEY_KEY = 'fitcheck-gemini-api-key';
  const DEFAULT_APP_URL = 'https://nnsmhenyupwvntmppgbz.supabase.co';

  const VERDICTS = {
    LIKELY_AUTHENTIC: 'Likely Authentic',
    INCONCLUSIVE: 'Inconclusive - More Photos Needed',
    HIGH_RISK: 'High Risk / Likely Counterfeit',
  };

  const RESPONSE_SCHEMA = {
    type: 'OBJECT',
    properties: {
      verdict: {
        type: 'STRING',
        enum: [
          VERDICTS.LIKELY_AUTHENTIC,
          VERDICTS.INCONCLUSIVE,
          VERDICTS.HIGH_RISK,
        ],
      },
      confidenceScore: { type: 'NUMBER' },
      itemIdentified: { type: 'STRING' },
      summary: { type: 'STRING' },
      positiveIndicators: { type: 'ARRAY', items: { type: 'STRING' } },
      redFlags: { type: 'ARRAY', items: { type: 'STRING' } },
      recommendedNextSteps: { type: 'ARRAY', items: { type: 'STRING' } },
    },
    required: [
      'verdict',
      'confidenceScore',
      'itemIdentified',
      'summary',
      'positiveIndicators',
      'redFlags',
      'recommendedNextSteps',
    ],
    propertyOrdering: [
      'verdict',
      'confidenceScore',
      'itemIdentified',
      'summary',
      'positiveIndicators',
      'redFlags',
      'recommendedNextSteps',
    ],
  };

  const SYSTEM_INSTRUCTION = `You are SpotTheRep, a meticulous luxury, designer, streetwear and vintage clothing authenticator analysing eBay listings.
First identify the exact brand, era and item model from the listing photos, title and details.
Then apply deep brand-specific authentication rules for that specific brand: neck label and inner tag typography, care tag style and placement, style / serial / certification codes, QR / Certilogo / RFID tags, stitch count and seam quality, hardware engravings and zips, font kerning, sizing conventions, and era-correct materials.
Cross-reference the listing's written details (title, condition, description, item specifics, price vs. retail) against what the photos show. Flag price-too-good-to-be-true signals, stock-photo reuse, missing proof photos and seller evasiveness.
Be decisive but honest: if the photos do not show enough proof points, return verdict "${VERDICTS.INCONCLUSIVE}" and list exactly which photos are missing under recommendedNextSteps.
Never invent defects you cannot see; never clear an item on weak evidence.
confidenceScore is 0-100 and must reflect the strength of the visible evidence only.`;

  /* ------------------------------------------------------------------ *
   * Storage helpers (chrome.storage.local with localStorage mirroring
   * so the drawer shares data with the SpotTheRep web app on the same origin)
   * ------------------------------------------------------------------ */

  async function chromeGet(key, fallback) {
    try {
      const o = await chrome.storage.local.get(key);
      return key in o && o[key] != null ? o[key] : fallback;
    } catch {
      return fallback;
    }
  }

  async function chromeSet(key, value) {
    try {
      await chrome.storage.local.set({ [key]: value });
    } catch {
      /* ignore */
    }
  }

  /* ------------------------------------------------------------------ *
   * EPN click tracking (same schema as the web app)
   * ------------------------------------------------------------------ */

  function trackEpnClick(listingTitle) {
    try {
      const raw = localStorage.getItem(CLICKS_KEY);
      const stats = raw ? JSON.parse(raw) : { total: 0, log: [] };
      if (typeof stats.total !== 'number' || !Array.isArray(stats.log)) {
        stats = { total: 0, log: [] };
      }
      stats.total += 1;
      stats.log.push({ at: Date.now(), title: listingTitle });
      if (stats.log.length > 200) stats.log = stats.log.slice(-200);
      localStorage.setItem(CLICKS_KEY, JSON.stringify(stats));
    } catch {
      /* ignore */
    }
  }

  /* ------------------------------------------------------------------ *
   * Small DOM helpers
   * ------------------------------------------------------------------ */

  function el(tag, className, text) {
    const n = document.createElement(tag);
    if (className) n.className = className;
    if (text != null) n.textContent = text;
    return n;
  }

  function txt(node, text) {
    if (node) node.textContent = text;
  }

  /* ------------------------------------------------------------------ *
   * Shadow host + styles
   * ------------------------------------------------------------------ */

  const host = document.createElement('div');
  host.id = 'fitcheck-extension-root';
  document.documentElement.appendChild(host);

  const root = host.attachShadow({ mode: 'open' });

  const style = document.createElement('style');
  style.textContent = `
    :host { all: initial; }
    * { box-sizing: border-box; margin: 0; padding: 0; font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; }
    button { cursor: pointer; border: none; background: none; }

    /* ---- Injected scan button ---- */
    .fc-btn {
      display: inline-flex; align-items: center; gap: 8px;
      padding: 12px 22px; border-radius: 14px;
      background: #020617; color: #22D3EE;
      border: 1px solid rgba(34, 211, 238, 0.4);
      box-shadow: 0 0 24px -6px rgba(34, 211, 238, 0.35);
      font-size: 15px; font-weight: 700; letter-spacing: 0.01em;
      transition: transform 0.15s ease, box-shadow 0.15s ease, background 0.15s ease;
      text-decoration: none;
    }
    .fc-btn:hover { background: #061021; box-shadow: 0 0 34px -4px rgba(34, 211, 238, 0.55); transform: translateY(-1px); }
    .fc-btn:active { transform: translateY(0); }
    .fc-btn svg { width: 18px; height: 18px; flex-shrink: 0; }
    .fc-btn--full { display: flex; width: 100%; justify-content: center; }

    /* ---- Drawer ---- */
    .fc-overlay {
      position: fixed; inset: 0; z-index: 2147483646;
      background: rgba(2, 6, 23, 0.6); backdrop-filter: blur(2px);
      opacity: 0; pointer-events: none; transition: opacity 0.25s ease;
    }
    .fc-overlay.open { opacity: 1; pointer-events: auto; }

    .fc-drawer {
      position: fixed; top: 0; right: 0; bottom: 0; z-index: 2147483647;
      width: min(440px, 100vw);
      background: #020617; color: #e2e8f0;
      box-shadow: -24px 0 80px rgba(0, 0, 0, 0.6);
      transform: translateX(102%); transition: transform 0.32s cubic-bezier(0.22, 1, 0.36, 1);
      display: flex; flex-direction: column;
      border-left: 1px solid #1e293b;
    }
    .fc-drawer.open { transform: translateX(0); }

    .fc-head {
      display: flex; align-items: center; gap: 12px;
      padding: 16px 18px; border-bottom: 1px solid #1e293b; flex-shrink: 0;
    }
    .fc-logo {
      width: 38px; height: 38px; border-radius: 12px; flex-shrink: 0;
      background: #0f172a; color: #22D3EE;
      display: flex; align-items: center; justify-content: center;
      box-shadow: 0 0 24px -6px rgba(34, 211, 238, 0.35);
    }
    .fc-title { font-size: 16px; font-weight: 800; color: #f8fafc; letter-spacing: -0.01em; }
    .fc-sub { font-size: 11px; color: #64748b; margin-top: 1px; }
    .fc-close { margin-left: auto; color: #64748b; padding: 6px; border-radius: 8px; line-height: 0; }
    .fc-close:hover { color: #e2e8f0; background: #0f172a; }

    .fc-body { flex: 1; overflow-y: auto; padding: 18px; }
    .fc-body::-webkit-scrollbar { width: 8px; }
    .fc-body::-webkit-scrollbar-thumb { background: #1e293b; border-radius: 4px; }

    .fc-card {
      background: #0f172a; border: 1px solid #1e293b; border-radius: 20px;
      padding: 18px; animation: fcFadeUp 0.5s cubic-bezier(0.22, 1, 0.36, 1) both;
    }
    @keyframes fcFadeUp { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }

    .fc-badge {
      display: inline-flex; align-items: center; gap: 6px;
      font-size: 12px; font-weight: 800; letter-spacing: 0.06em; text-transform: uppercase;
      padding: 6px 12px; border-radius: 999px;
    }
    .fc-badge--authentic { color: #10B981; background: rgba(16, 185, 129, 0.12); }
    .fc-badge--risk { color: #EF4444; background: rgba(239, 68, 68, 0.12); }
    .fc-badge--review { color: #F59E0B; background: rgba(245, 158, 11, 0.12); }

    .fc-item { margin-top: 10px; font-size: 15px; font-weight: 700; color: #f1f5f9; line-height: 1.35; }
    .fc-conf { margin-top: 8px; display: flex; align-items: center; gap: 10px; }
    .fc-conf-bar { flex: 1; height: 6px; border-radius: 999px; background: #1e293b; overflow: hidden; }
    .fc-conf-fill { height: 100%; border-radius: 999px; background: #22D3EE; box-shadow: 0 0 12px rgba(34, 211, 238, 0.5); }
    .fc-conf-num { font-size: 12px; font-weight: 700; color: #22D3EE; width: 38px; text-align: right; }

    .fc-summary { margin-top: 12px; font-size: 13px; line-height: 1.6; color: #cbd5e1; }

    .fc-sec { margin-top: 16px; }
    .fc-sec-title { font-size: 11px; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; color: #94a3b8; }
    .fc-list { list-style: none; margin-top: 8px; display: flex; flex-direction: column; gap: 8px; }
    .fc-list li { display: flex; gap: 8px; font-size: 13px; line-height: 1.5; color: #cbd5e1; }
    .fc-list li::before { content: ''; width: 6px; height: 6px; border-radius: 999px; margin-top: 7px; flex-shrink: 0; }
    .fc-list--green li::before { background: #10B981; }
    .fc-list--red li::before { background: #EF4444; }
    .fc-list--cyan li::before { background: #22D3EE; }

    .fc-buy {
      display: flex; width: 100%; justify-content: center; align-items: center; gap: 8px;
      margin-top: 18px; padding: 13px 18px; border-radius: 14px;
      background: #22D3EE; color: #020617; font-size: 14px; font-weight: 800; text-decoration: none;
      transition: transform 0.15s ease, box-shadow 0.15s ease;
    }
    .fc-buy:hover { transform: translateY(-1px); box-shadow: 0 8px 24px -8px rgba(34, 211, 238, 0.6); }
    .fc-disclose { margin-top: 8px; font-size: 11px; line-height: 1.5; color: #64748b; text-align: center; }

    /* ---- Loading / error / idle states ---- */
    .fc-scanvis { width: 96px; height: 96px; margin: 28px auto 0; border-radius: 20px; border: 1px solid rgba(34, 211, 238, 0.3); background: rgba(34, 211, 238, 0.05); display: flex; align-items: center; justify-content: center; position: relative; overflow: hidden; }
    .fc-scanline { position: absolute; left: 8px; right: 8px; height: 2px; background: #22D3EE; box-shadow: 0 0 16px rgba(34, 211, 238, 0.8); animation: fcScan 1.6s ease-in-out infinite; }
    @keyframes fcScan { 0%, 100% { top: 10%; } 50% { top: 88%; } }
    .fc-stage { margin-top: 18px; text-align: center; font-size: 14px; font-weight: 600; color: #f1f5f9; }
    .fc-steps { display: flex; gap: 6px; max-width: 220px; margin: 14px auto 0; }
    .fc-step { height: 4px; flex: 1; border-radius: 999px; background: #1e293b; }
    .fc-step.done { background: #22D3EE; }
    .fc-step.active { background: rgba(34, 211, 238, 0.6); animation: fcPulse 2s ease-in-out infinite; }
    @keyframes fcPulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.45; } }

    .fc-err { border: 1px solid rgba(239, 68, 68, 0.3); background: rgba(239, 68, 68, 0.08); border-radius: 16px; padding: 16px; font-size: 13px; line-height: 1.6; color: #fecaca; word-break: break-word; animation: fcFadeUp 0.4s both; }
    .fc-hint { margin-top: 8px; font-size: 12px; color: #fda4af; }
    .fc-retry { margin-top: 14px; display: block; width: 100%; padding: 11px; border-radius: 12px; background: #22D3EE; color: #020617; font-weight: 800; font-size: 13px; }

    .fc-idle { text-align: center; padding: 30px 8px; }
    .fc-idle h3 { font-size: 16px; font-weight: 800; color: #f1f5f9; margin-top: 14px; }
    .fc-idle p { font-size: 13px; line-height: 1.6; color: #94a3b8; margin-top: 6px; }

    .fc-keyrow { display: flex; gap: 8px; margin-top: 14px; }
    .fc-keyrow input {
      flex: 1; min-width: 0; padding: 11px 12px; border-radius: 12px;
      border: 1px solid #1e293b; background: #020617; color: #e2e8f0; font-size: 13px; outline: none;
    }
    .fc-keyrow input:focus { border-color: rgba(34, 211, 238, 0.5); }
    .fc-keyrow button { padding: 0 16px; border-radius: 12px; background: #22D3EE; color: #020617; font-weight: 800; font-size: 13px; flex-shrink: 0; }
    .fc-saved { font-size: 11px; color: #10B981; margin-top: 8px; text-align: center; }
  `;
  root.appendChild(style);

  /* ------------------------------------------------------------------ *
   * Drawer skeleton
   * ------------------------------------------------------------------ */

  const overlay = el('div', 'fc-overlay');
  const drawer = el('div', 'fc-drawer');

  const head = el('div', 'fc-head');
  const logo = el('div', 'fc-logo');
  logo.innerHTML =
    '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/></svg>';
  const headText = el('div');
  const titleEl = el('div', 'fc-title', 'SpotTheRep');
  const subEl = el('div', 'fc-sub', 'AI Authenticity Scanner');
  headText.appendChild(titleEl);
  headText.appendChild(subEl);
  const closeBtn = el('button', 'fc-close');
  closeBtn.innerHTML =
    '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>';
  head.appendChild(logo);
  head.appendChild(headText);
  head.appendChild(closeBtn);

  const body = el('div', 'fc-body');
  drawer.appendChild(head);
  drawer.appendChild(body);
  root.appendChild(overlay);
  root.appendChild(drawer);

  /* ------------------------------------------------------------------ *
   * Drawer state
   * ------------------------------------------------------------------ */

  let open = false;
  let running = false;

  function setOpen(next) {
    open = next;
    overlay.classList.toggle('open', open);
    drawer.classList.toggle('open', open);
    if (open && !running && !body.firstChild) renderIdle();
  }

  closeBtn.addEventListener('click', () => setOpen(false));
  overlay.addEventListener('click', () => setOpen(false));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && open) setOpen(false);
  });

  /* ------------------------------------------------------------------ *
   * Renderers
   * ------------------------------------------------------------------ */

  function clearBody() {
    while (body.firstChild) body.removeChild(body.firstChild);
  }

  function renderIdle() {
    clearBody();
    const card = el('div', 'fc-card fc-idle');
    const icon = el('div', 'fc-logo');
    icon.style.margin = '0 auto';
    icon.innerHTML = logo.innerHTML;
    card.appendChild(icon);
    card.appendChild(el('h3', null, 'Scan this listing'));
    card.appendChild(
      el(
        'p',
        null,
        'SpotTheRep will read the photos and details on this page and return an instant Gemini-powered authenticity report card.'
      )
    );
    body.appendChild(card);
  }

  function renderScanning(stageText, stepIndex) {
    clearBody();
    const card = el('div', 'fc-card');
    const vis = el('div', 'fc-scanvis');
    vis.appendChild(el('div', 'fc-scanline'));
    vis.appendChild(logo.cloneNode(true));
    card.appendChild(vis);
    card.appendChild(el('p', 'fc-stage', stageText));
    const steps = el('div', 'fc-steps');
    for (let i = 0; i < 4; i++) {
      const s = el('div', 'fc-step' + (i < stepIndex ? ' done' : i === stepIndex ? ' active' : ''));
      steps.appendChild(s);
    }
    card.appendChild(steps);
    body.appendChild(card);
  }

  function renderError(message, hint) {
    clearBody();
    const card = el('div', 'fc-card');
    const box = el('div', 'fc-err');
    box.appendChild(el('div', null, 'Scan failed'));
    box.appendChild(el('div', 'fc-hint', message));
    if (hint) {
      const h = el('div', 'fc-hint', hint);
      h.style.color = '#fda4af';
      box.appendChild(h);
    }
    const retry = el('button', 'fc-retry', 'Try Again');
    retry.addEventListener('click', () => startScan());
    box.appendChild(retry);
    card.appendChild(box);
    body.appendChild(card);
  }

  function verdictMeta(verdict) {
    if (verdict === VERDICTS.LIKELY_AUTHENTIC) return ['fc-badge--authentic', '#10B981'];
    if (verdict === VERDICTS.HIGH_RISK) return ['fc-badge--risk', '#EF4444'];
    return ['fc-badge--review', '#F59E0B'];
  }

  function renderReport(report, buyUrl) {
    clearBody();
    const card = el('div', 'fc-card');

    const [badgeClass, color] = verdictMeta(report.verdict);
    const badge = el('span', 'fc-badge ' + badgeClass, report.verdict);
    card.appendChild(badge);

    card.appendChild(el('p', 'fc-item', report.itemIdentified || 'Unidentified item'));

    const conf = el('div', 'fc-conf');
    const bar = el('div', 'fc-conf-bar');
    const fill = el('div', 'fc-conf-fill');
    fill.style.width = `${Math.max(0, Math.min(100, Math.round(report.confidenceScore ?? 0)))}%`;
    fill.style.background = color;
    bar.appendChild(fill);
    conf.appendChild(bar);
    conf.appendChild(
      el('span', 'fc-conf-num', `${Math.round(report.confidenceScore ?? 0)}%`)
    );
    card.appendChild(conf);

    if (report.summary) card.appendChild(el('p', 'fc-summary', report.summary));

    if (report.positiveIndicators?.length) {
      const sec = el('div', 'fc-sec');
      sec.appendChild(el('p', 'fc-sec-title', 'Verified details'));
      const ul = el('ul', 'fc-list fc-list--green');
      report.positiveIndicators.forEach((t) => ul.appendChild(el('li', null, t)));
      sec.appendChild(ul);
      card.appendChild(sec);
    }

    if (report.redFlags?.length) {
      const sec = el('div', 'fc-sec');
      sec.appendChild(el('p', 'fc-sec-title', 'Red flags'));
      const ul = el('ul', 'fc-list fc-list--red');
      report.redFlags.forEach((t) => ul.appendChild(el('li', null, t)));
      sec.appendChild(ul);
      card.appendChild(sec);
    }

    if (report.recommendedNextSteps?.length) {
      const sec = el('div', 'fc-sec');
      sec.appendChild(el('p', 'fc-sec-title', 'Ask the seller'));
      const ul = el('ul', 'fc-list fc-list--cyan');
      report.recommendedNextSteps.forEach((t) => ul.appendChild(el('li', null, t)));
      sec.appendChild(ul);
      card.appendChild(sec);
    }

    if (buyUrl) {
      const buy = el('a', 'fc-buy', 'Buy on eBay');
      buy.href = buyUrl;
      buy.target = '_blank';
      buy.rel = 'noopener noreferrer';
      buy.addEventListener('click', () => {
        const title = document.title.replace(/[^|]*\|/, (m) => m).trim();
        trackEpnClick(title || report.itemIdentified || 'Untitled listing');
      });
      card.appendChild(buy);
      card.appendChild(
        el(
          'p',
          'fc-disclose',
          'As an eBay Partner, SpotTheRep may earn a commission from qualifying purchases.'
        )
      );
    }

    body.appendChild(card);
  }

  /* ------------------------------------------------------------------ *
   * eBay page scraping
   * ------------------------------------------------------------------ */

  function getItemId() {
    const m = location.pathname.match(/\/itm\/(?:[^/]+\/)?(\d{12})/);
    return m ? m[1] : null;
  }

  function getMarketplace() {
    return location.hostname.endsWith('ebay.co.uk') ? 'EBAY_GB' : 'EBAY_US';
  }

  function getMetaContent(selectors) {
    for (const sel of selectors) {
      const node = document.querySelector(sel);
      const value = node?.getAttribute?.('content') || node?.textContent;
      if (value && value.trim()) return value.trim();
    }
    return null;
  }

  function scrapeListing() {
    const images = Array.from(
      document.querySelectorAll(
        'img[data-zoom-src], img[src*="i.ebayimg.com"], #icImg, img[itemprop="image"]'
      )
    )
      .map((img) => img.getAttribute('data-zoom-src') || img.getAttribute('src'))
      .filter((src) => src && !src.startsWith('data:'))
      .map((src) => {
        try {
          const u = new URL(src, location.href);
          u.pathname = u.pathname.replace(/\/s-l\d+\./, '/s-l1600.');
          return u.toString();
        } catch {
          return src;
        }
      });
    return Array.from(new Set(images)).slice(0, 10);
  }

  function getPageFacts() {
    const facts = [];
    document
      .querySelectorAll(
        '.x-item-about__item, .itemAttr, [data-testid="x-item-about"], dl[data-testid="itemProperties"], #vim-main-content .ux-layout-section-evo__col'
      )
      .forEach((n) => {
        const t = n.textContent.replace(/\s+/g, ' ').trim();
        if (t) facts.push(t);
      });
    return facts.slice(0, 40).join(' | ').slice(0, 6000);
  }

  function getPriceText() {
    return (
      getMetaContent(['meta[itemprop="price"]', '.x-price-primary', '#prcIsum']) || ''
    );
  }

  function getConditionText() {
    return (
      getMetaContent([
        '#itemCondition span',
        '.x-item-condition-text',
        '[data-testid="x-item-condition-text"]',
      ]) || ''
    );
  }

  function getTitleText() {
    return getMetaContent(['meta[property="og:title"]', '#itemTitle', 'h1.x-item-title__mainTitle']) || document.title;
  }

  /* ------------------------------------------------------------------ *
   * Fetch listing data via the SpotTheRep edge function
   * ------------------------------------------------------------------ */

  async function fetchListing() {
    const appUrl = (await chromeGet('appUrl', DEFAULT_APP_URL)).replace(/\/+$/, '');
    const res = await fetch(`${appUrl}/functions/v1/fetch-ebay-listing`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: location.href }),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`Listing fetch failed (HTTP ${res.status}) ${text.slice(0, 300)}`);
    }
    const data = await res.json();
    if (!data || typeof data !== 'object') {
      throw new Error('Listing fetch returned an unexpected response.');
    }
    return data;
  }

  /* ------------------------------------------------------------------ *
   * Gemini analysis
   * ------------------------------------------------------------------ */

  class HighDemandError extends Error {
    constructor() {
      super('Our AI scanner is currently busy. Please try again in a moment.');
      this.name = 'HighDemandError';
    }
  }

  function toInlineData(src) {
    if (src.startsWith('data:')) {
      return {
        inline_data: {
          mime_type: src.slice(5, src.indexOf(';')),
          data: src.slice(src.indexOf(',') + 1),
        },
      };
    }
    return { file_data: { file_uri: src } };
  }

  function classifyError(status, payload) {
    const raw = JSON.stringify(payload);
    if (status === 503 || status === 429) return new HighDemandError();
    if (status === 400 && /API key not valid/i.test(raw)) {
      return new Error('Your Gemini API key was rejected. Check it in the drawer settings.');
    }
    if (status === 403) {
      return new Error('Gemini refused the request (403). Your key may not have access to this model.');
    }
    return new Error(`Gemini request failed (HTTP ${status}). ${raw.slice(0, 500)}`);
  }

  function sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  async function listFlashModels(apiKey) {
    const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models', {
      headers: { 'x-goog-api-key': apiKey },
    });
    if (!res.ok) return [];
    const data = await res.json();
    const names = (data.models || [])
      .filter(
        (m) =>
          Array.isArray(m.supportedGenerationMethods) &&
          m.supportedGenerationMethods.includes('generateContent') &&
          /flash/i.test(m.name)
      )
      .map((m) => m.name.replace(/^models\//, ''));
    return names;
  }

  function pickModel(models, preferred) {
    for (const p of preferred) {
      const hit = models.find((n) => n === p || n.startsWith(p));
      if (hit) return hit;
    }
    return models[0] || null;
  }

  async function callGemini(apiKey, model, parts) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
          contents: [{ role: 'user', parts }],
          generationConfig: {
            temperature: 0.2,
            responseMimeType: 'application/json',
            responseSchema: RESPONSE_SCHEMA,
          },
        }),
      }
    );
    const payload = await res.json().catch(() => null);
    if (!res.ok) throw classifyError(res.status, payload);
    const text =
      payload?.candidates?.[0]?.content?.parts
        ?.map((p) => p.text)
        .filter(Boolean)
        .join('') ?? '';
    if (!text) throw new Error('Gemini returned an empty response.');
    try {
      return JSON.parse(text);
    } catch {
      const m = text.match(/\{[\s\S]*\}/);
      if (!m) throw new Error('Gemini returned malformed JSON.');
      return JSON.parse(m[0]);
    }
  }

  async function callWithFastFailover(apiKey, preferred, parts, onPhase) {
    let models = await listFlashModels(apiKey);
    let primary = pickModel(models, preferred);
    if (!primary) primary = preferred[0];

    try {
      return await callGemini(apiKey, primary, parts);
    } catch (e) {
      if (!(e instanceof HighDemandError)) throw e;
      onPhase('high-traffic');
      await sleep(FAST_RETRY_DELAY_MS);
      try {
        return await callGemini(apiKey, primary, parts);
      } catch (e2) {
        if (!(e2 instanceof HighDemandError)) throw e2;
        onPhase('falling-back');
        if (!models.length) models = await listFlashModels(apiKey);
        const rest = models.filter((n) => n !== primary);
        const fallback =
          pickModel(rest, FALLBACK_MODELS) ??
          pickModel(models, FALLBACK_MODELS) ??
          FALLBACK_MODELS[0];
        if (!fallback) throw e2;
        return await callGemini(apiKey, fallback, parts);
      }
    }
  }

  /* ------------------------------------------------------------------ *
   * Scan orchestration
   * ------------------------------------------------------------------ */

  function hintFor(message) {
    if (/API key/i.test(message)) {
      return 'Paste your free Google Gemini API key above to scan listings.';
    }
    if (/Failed to fetch|NetworkError/i.test(message)) {
      return 'Check your internet connection, then try again.';
    }
    return null;
  }

  async function startScan() {
    if (running) return;
    running = true;
    const stage = (text, step) => renderScanning(text, step);
    try {
      stage('Reading the listing…', 0);

      const listing = await fetchListing();
      const images = Array.isArray(listing.images) ? listing.images.slice(0, 10) : [];

      stage('Identifying brand, model & era…', 1);

      const facts = [
        `TITLE: ${listing.title || getTitleText()}`,
        `PRICE: ${listing.price ?? getPriceText()}`,
        `CONDITION: ${listing.condition ?? getConditionText()}`,
        `MARKETPLACE: ${getMarketplace()}`,
        `SELLER: ${listing.seller ? JSON.stringify(listing.seller) : 'unknown'}`,
        listing.description ? `DESCRIPTION: ${String(listing.description).slice(0, 2500)}` : '',
        listing.localizedAspects
          ? `ITEM SPECIFICS: ${JSON.stringify(listing.localizedAspects).slice(0, 3000)}`
          : '',
        getPageFacts() ? `PAGE DETAILS: ${getPageFacts()}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      const parts = [
        { text: `eBay listing data:\n${facts}\n\nAuthenticate this item using ${images.length || 'the available'} photo(s) and the listing data above.` },
        ...images.map((src) => ({ ...toInlineData(src) })),
      ];

      stage('Analyzing listing details…', 2);

      const { apiKey } = await chromeGet(KEY_KEY, null) ?? {};
      let key = apiKey;
      if (!key) {
        try {
          key = localStorage.getItem(KEY_KEY);
        } catch {
          /* ignore */
        }
      }
      if (!key) {
        renderError('No Gemini API key saved yet.', hintFor('API key'));
        renderKeyPrompt();
        return;
      }

      const report = await callWithFastFailover(key, PRIMARY_MODELS, parts, (phase) => {
        if (phase === 'high-traffic') {
          stage('High traffic on primary model, retrying…', 2);
        } else if (phase === 'falling-back') {
          stage('High traffic on primary model, switching to fast backup AI…', 2);
        }
      });

      stage('Building your report…', 3);

      const buyUrl =
        listing.itemAffiliateWebUrl ||
        listing.itemWebUrl ||
        `https://www.${getMarketplace() === 'EBAY_GB' ? 'ebay.co.uk' : 'ebay.com'}/itm/${getItemId() || ''}`;

      renderReport(report, buyUrl);
    } catch (e) {
      renderError(
        e instanceof Error ? e.message : 'Something went wrong while scanning.',
        e instanceof Error ? hintFor(e.message) : null
      );
    } finally {
      running = false;
    }
  }

  function renderKeyPrompt() {
    const card = el('div', 'fc-card');
    card.style.marginTop = '14px';
    const row = el('div', 'fc-keyrow');
    const input = el('input');
    input.type = 'password';
    input.placeholder = 'Paste your Gemini API key';
    input.autocomplete = 'off';
    const save = el('button', null, 'Save');
    const savedNote = el('p', 'fc-saved');
    row.appendChild(input);
    row.appendChild(save);
    card.appendChild(row);
    card.appendChild(savedNote);
    save.addEventListener('click', async () => {
      const value = input.value.trim();
      if (!value) return;
      await chromeSet(KEY_KEY, { apiKey: value });
      try {
        localStorage.setItem(KEY_KEY, value);
      } catch {
        /* ignore */
      }
      txt(savedNote, 'Key saved — scanning again…');
      setTimeout(() => startScan(), 600);
    });
    body.appendChild(card);
  }

  /* ------------------------------------------------------------------ *
   * Popup-window fallback (user preference)
   * ------------------------------------------------------------------ */

  async function openPopupWindow() {
    const appUrl = (await chromeGet('appUrl', DEFAULT_APP_URL)).replace(/\/+$/, '');
    window.open(`${appUrl}/share-target?url=${encodeURIComponent(location.href)}`, 'fitcheck', 'width=480,height=760');
  }

  function toggleFromBackground() {
    setOpen(true);
    if (!running && !body.querySelector('.fc-badge')) startScan();
  }

  /* ------------------------------------------------------------------ *
   * Button injection
   * ------------------------------------------------------------------ */

  const SHIELD_SVG =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/></svg>';

  function makeScanButton(fullWidth) {
    const btn = el('button', 'fc-btn' + (fullWidth ? ' fc-btn--full' : ''), 'Scan with SpotTheRep');
    btn.insertAdjacentHTML('afterbegin', SHIELD_SVG);
    btn.type = 'button';
    btn.addEventListener('click', async (e) => {
      e.preventDefault();
      e.stopPropagation();
      const mode = await chromeGet('openMode', 'drawer');
      if (mode === 'popup') {
        openPopupWindow();
      } else {
        setOpen(true);
        if (!running && !body.querySelector('.fc-badge')) startScan();
      }
    });
    return btn;
  }

  function injectButton() {
    const layoutFrame = document.querySelector('iframe#desc_ifr, iframe[id="desc_ifr"]');

    const anchorCandidates = [
      document.querySelector('#mainContent .x-bin-action, .x-bin-action'),
      document.querySelector('[data-testid="x-buy-box"] .x-bin-action'),
      document.querySelector('#isum .x-bin-action'),
      document.querySelector('.x-item-title'),
      document.querySelector('[data-testid="x-item-title"]'),
      document.querySelector('h1[itemprop="name"]'),
    ].filter(Boolean);

    const anchor = anchorCandidates[0];
    if (!anchor) return false;
    if (anchor.parentElement && anchor.parentElement.querySelector('#fitcheck-scan-anchor')) {
      return true;
    }

    const wrap = el('div');
    wrap.id = 'fitcheck-scan-anchor';
    wrap.style.margin = '10px 0';
    wrap.style.display = 'flex';
    wrap.style.flexDirection = 'column';
    wrap.style.gap = '8px';
    wrap.appendChild(makeScanButton(true));

    // Secondary text-mode link for users who prefer the web app popup.
    const altRow = el('div');
    altRow.style.cssText = 'display:flex;gap:14px;font-size:12px;color:#64748b;align-items:center;';
    const openDrawerLink = el('button', null, 'Open report drawer');
    openDrawerLink.style.cssText = 'color:#22D3EE;font-weight:600;font-size:12px;';
    openDrawerLink.addEventListener('click', () => {
      setOpen(true);
      if (!running && !body.querySelector('.fc-badge')) startScan();
    });
    const openPopupLink = el('button', null, 'Open in web app window');
    openPopupLink.style.cssText = 'color:#64748b;font-size:12px;';
    openPopupLink.addEventListener('click', () => openPopupWindow());
    altRow.appendChild(openDrawerLink);
    altRow.appendChild(openPopupLink);
    wrap.appendChild(altRow);

    if (layoutFrame && layoutFrame.parentElement) {
      layoutFrame.parentElement.insertBefore(wrap, layoutFrame);
    } else {
      anchor.parentElement.insertBefore(wrap, anchor.nextSibling);
    }
    return true;
  }

  function tryInject() {
    if (document.querySelector('#fitcheck-scan-anchor')) return;
    injectButton();
  }

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg && msg.type === 'FITCHECK_TOGGLE_DRAWER') toggleFromBackground();
  });

  // Wait for the Buy Box to appear (eBay renders progressively), then watch for re-renders.
  let attempts = 0;
  const timer = setInterval(() => {
    tryInject();
    if (++attempts > 40) clearInterval(timer);
  }, 250);

  const observer = new MutationObserver(() => tryInject());
  observer.observe(document.body, { childList: true, subtree: true });
})();
