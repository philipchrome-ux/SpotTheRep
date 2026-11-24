import type { GeminiReport } from './gemini';

interface DisputeInput {
  caseId: string;
  scannedAt: string;
  report: GeminiReport;
  listingUrl: string | null;
  imageUrl: string | null;
}

/** Formal printable dispute evidence report (eBay MBG / Vinted Protection / PayPal / chargeback). */
export function generateDisputePack(input: DisputeInput): void {
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const when = new Date(input.scannedAt).toLocaleString('en-GB', {
    dateStyle: 'full',
    timeStyle: 'short',
  });

  const findings = input.report.redFlags
    .map((f, i) => `<li><strong>Finding ${i + 1}:</strong> ${esc(f)}</li>`)
    .join('');
  const callouts = input.report.annotatedCallouts
    .filter((c) => c.severity !== 'ok')
    .map(
      (c) =>
        `<li><strong>${esc(c.area)}</strong> (${esc(c.severity)}): ${esc(c.finding)}</li>`
    )
    .join('');
  const positives = input.report.positiveIndicators
    .map((p) => `<li>${esc(p)}</li>`)
    .join('');
  const stock = input.report.stolenOrStockPhotoRisk;

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Dispute Evidence Pack — ${esc(input.caseId)}</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: -apple-system, 'Segoe UI', Arial, sans-serif; color: #0f172a; margin: 0; padding: 40px 48px; line-height: 1.55; }
  header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #0f172a; padding-bottom: 16px; }
  .brand { font-size: 26px; font-weight: 800; letter-spacing: -0.5px; }
  .brand span { color: #0d9488; }
  .case { text-align: right; font-family: 'Courier New', monospace; }
  .case strong { font-size: 18px; }
  h1 { font-size: 20px; margin: 28px 0 4px; }
  .subtitle { color: #475569; font-size: 13px; margin-bottom: 20px; }
  table.meta { width: 100%; border-collapse: collapse; margin: 12px 0 20px; font-size: 13px; }
  table.meta td { border: 1px solid #cbd5e1; padding: 7px 10px; }
  table.meta td:first-child { background: #f1f5f9; font-weight: 700; width: 30%; }
  h2 { font-size: 15px; text-transform: uppercase; letter-spacing: 0.06em; margin: 24px 0 8px; }
  ul { padding-left: 22px; margin: 6px 0; }
  li { margin-bottom: 6px; font-size: 13.5px; }
  .verdict { display: inline-block; padding: 6px 14px; border-radius: 999px; font-weight: 800; font-size: 13px; border: 1.5px solid; }
  .high { color: #b91c1c; border-color: #fca5a5; background: #fef2f2; }
  .inconclusive { color: #b45309; border-color: #fcd34d; background: #fffbeb; }
  .authentic { color: #047857; border-color: #6ee7b7; background: #ecfdf5; }
  .note { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px 16px; font-size: 12.5px; color: #334155; margin-top: 28px; }
  footer { margin-top: 32px; border-top: 1px solid #cbd5e1; padding-top: 10px; font-size: 11px; color: #64748b; }
  @media print { body { padding: 0 12mm; } }
</style>
</head>
<body>
  <header>
    <div class="brand">Real<span>Or</span>Rep</div>
    <div class="case">
      <strong>#${esc(input.caseId)}</strong><br />
      Evidence generated ${esc(new Date().toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }))}
    </div>
  </header>

  <h1>Item Not As Described / Counterfeit Evidence Report</h1>
  <p class="subtitle">
    Prepared for submission under eBay Money Back Guarantee, Vinted Buyer Protection,
    PayPal Purchase Protection, or Section 75 / chargeback claims.
  </p>

  <table class="meta">
    <tr><td>AI Case ID</td><td>${esc(input.caseId)}</td></tr>
    <tr><td>Scan date &amp; time</td><td>${esc(when)} (UK)</td></tr>
    <tr><td>Item</td><td>${esc(input.report.itemIdentified || 'See listing')}</td></tr>
    <tr><td>Listing URL</td><td>${input.listingUrl ? `<a href="${esc(input.listingUrl)}">${esc(input.listingUrl)}</a>` : 'Not supplied'}</td></tr>
    <tr><td>AI verdict</td><td><span class="verdict ${input.report.verdict === 'High Risk / Likely Counterfeit' ? 'high' : input.report.verdict === 'Likely Authentic' ? 'authentic' : 'inconclusive'}">${esc(input.report.verdict)}</span> &mdash; ${input.report.confidenceScore}% confidence</td></tr>
    ${input.report.estimatedMarketValue ? `<tr><td>Fair market value</td><td>${esc(input.report.estimatedMarketValue)}</td></tr>` : ''}
    ${input.report.priceAnomalyAlert ? `<tr><td>Price anomaly</td><td>${esc(input.report.priceAnomalyAlert)}</td></tr>` : ''}
  </table>

  <h2>AI Assessment Summary</h2>
  <p style="font-size:13.5px">${esc(input.report.summary)}</p>

  <h2>Formal Failure Points</h2>
  <ul>${findings || '<li>No formal red flags were recorded in the AI assessment.</li>'}</ul>

  <h2>Specific Visual Discrepancies Observed</h2>
  <ul>${callouts || '<li>No zone-specific discrepancies were flagged by the visual analysis.</li>'}</ul>

  ${stock ? `<h2>Photo Provenance Check</h2><p style="font-size:13.5px"><strong>Stolen / stock photo risk: ${esc(stock.level)}.</strong> ${esc(stock.reason)}</p>` : ''}

  ${positives ? `<h2>Points Consistent with Authenticity (for balance)</h2><ul>${positives}</ul>` : ''}

  <div class="note">
    <strong>Buyer protection notes:</strong> ${esc(input.report.platformProtectionNote)}<br /><br />
    This report was produced by an automated AI forensic analysis of the listing photographs
    and metadata by SpotTheRep (spottherep.app) and is provided as supporting evidence, not as
    a certification. The full-resolution photos analysed are retained against Case ID
    #${esc(input.caseId)} and can be independently verified at
    spottherep.app/verify/${esc(input.caseId)}.
  </div>

  <footer>
    AI-assisted evidence &mdash; SpotTheRep Case #${esc(input.caseId)} &mdash; generated ${esc(new Date().toISOString())}
  </footer>
</body>
</html>`;

  const win = window.open('', '_blank');
  if (!win) {
    throw new Error('Your browser blocked the evidence window - allow pop-ups and try again.');
  }
  win.document.write(html);
  win.document.close();
  win.focus();
  setTimeout(() => win.print(), 400);
}
