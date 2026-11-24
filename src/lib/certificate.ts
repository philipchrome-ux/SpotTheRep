import type { GeminiReport } from './gemini';
import { VERDICT_META } from '@/components/ReportCard';
import type { Verdict } from './gemini';

const CASE_PREFIX = 'ROR';

/** Generate a unique Case ID like "STR-2026-8492". */
export function generateCaseId(): string {
  const year = new Date().getFullYear();
  const num = Math.floor(1000 + Math.random() * 9000);
  return `${CASE_PREFIX}-${year}-${num}`;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

const COLORS = {
  bg: '#020617',
  card: '#0f172a',
  border: '#1e293b',
  text: '#f1f5f9',
  muted: '#94a3b8',
  faint: '#64748b',
  brand: '#22d3ee',
};

function verdictColors(verdict: Verdict): { fg: string; bg: string } {
  if (verdict === 'Likely Authentic') return { fg: '#34d399', bg: 'rgba(16,185,129,0.15)' };
  if (verdict === 'High Risk / Likely Counterfeit') return { fg: '#f87171', bg: 'rgba(239,68,68,0.15)' };
  return { fg: '#fbbf24', bg: 'rgba(245,158,11,0.15)' };
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > maxWidth && line) {
      lines.push(line);
      line = word;
      if (lines.length === maxLines) break;
    } else {
      line = next;
    }
  }
  if (lines.length < maxLines && line) lines.push(line);
  if (lines.length === maxLines) {
    const last = lines[maxLines - 1];
    if (ctx.measureText(last).width > maxWidth) {
      lines[maxLines - 1] = last.slice(0, Math.max(0, last.length - 1)).trimEnd() + '…';
    }
  }
  return lines;
}

export interface CertificateInput {
  caseId: string;
  scannedAt: string;
  report: GeminiReport;
  imageUrl: string | null;
}

export async function renderCertificateCanvas(
  input: CertificateInput
): Promise<HTMLCanvasElement> {
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not supported in this browser.');

  // Background
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, W, H);

  // Header
  ctx.fillStyle = COLORS.brand;
  ctx.font = '800 44px Inter, system-ui, sans-serif';
  ctx.fillText('SpotTheRep', 60, 96);
  ctx.fillStyle = COLORS.faint;
  ctx.font = '600 26px Inter, system-ui, sans-serif';
  ctx.fillText('AI AUTHENTICITY CERTIFICATE', 60, 138);

  // Case ID + date (right aligned)
  ctx.textAlign = 'right';
  ctx.fillStyle = COLORS.text;
  ctx.font = '800 30px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(`#${input.caseId}`, W - 60, 96);
  ctx.fillStyle = COLORS.faint;
  ctx.font = '500 22px Inter, system-ui, sans-serif';
  ctx.fillText(
    new Date(input.scannedAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }),
    W - 60,
    136
  );
  ctx.textAlign = 'left';

  // Item image
  const imgY = 190;
  const imgSize = 300;
  ctx.fillStyle = COLORS.card;
  roundRect(ctx, 60, imgY, W - 120, imgSize + 40, 28);
  ctx.fill();
  if (input.imageUrl) {
    const img = await loadImage(input.imageUrl);
    if (img) {
      ctx.save();
      roundRect(ctx, 80, imgY + 20, imgSize, imgSize, 20);
      ctx.clip();
      const scale = Math.max(imgSize / img.width, imgSize / img.height);
      const dw = img.width * scale;
      const dh = img.height * scale;
      ctx.drawImage(img, 80 + (imgSize - dw) / 2, imgY + 20 + (imgSize - dh) / 2, dw, dh);
      ctx.restore();
    } else {
      ctx.fillStyle = COLORS.border;
      roundRect(ctx, 80, imgY + 20, imgSize, imgSize, 20);
      ctx.fill();
    }
  } else {
    ctx.fillStyle = COLORS.border;
    roundRect(ctx, 80, imgY + 20, imgSize, imgSize, 20);
    ctx.fill();
  }

  // Verdict + confidence (right of image)
  const infoX = 80 + imgSize + 40;
  const infoW = W - 120 - infoX + 60;
  const vColors = verdictColors(input.report.verdict);
  const vMeta = VERDICT_META[input.report.verdict];

  ctx.fillStyle = vColors.bg;
  roundRect(ctx, infoX, imgY + 20, infoW, 64, 32);
  ctx.fill();
  ctx.fillStyle = vColors.fg;
  ctx.font = '800 26px Inter, system-ui, sans-serif';
  const vLabel = vMeta.label.toUpperCase();
  ctx.fillText(vLabel, infoX + 24, imgY + 62, infoW - 48);

  // Confidence ring
  const cx = infoX + infoW / 2;
  const cy = imgY + 20 + 64 + 90;
  ctx.lineWidth = 14;
  ctx.strokeStyle = COLORS.border;
  ctx.beginPath();
  ctx.arc(cx, cy, 62, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = vColors.fg;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy, 62, -Math.PI / 2, -Math.PI / 2 + (input.report.confidenceScore / 100) * Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = COLORS.text;
  ctx.font = '800 40px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${input.report.confidenceScore}%`, cx, cy + 14);
  ctx.textAlign = 'left';

  // Identified item
  ctx.fillStyle = COLORS.muted;
  ctx.font = '700 22px Inter, system-ui, sans-serif';
  ctx.fillText('IDENTIFIED ITEM', infoX, cy + 120);
  ctx.fillStyle = COLORS.text;
  ctx.font = '700 30px Inter, system-ui, sans-serif';
  const itemLines = wrapText(ctx, input.report.itemIdentified || 'Unidentified item', infoW, 2);
  itemLines.forEach((l, i) => ctx.fillText(l, infoX, cy + 158 + i * 38));

  // Component breakdown
  let y = imgY + imgSize + 100;
  ctx.fillStyle = COLORS.card;
  roundRect(ctx, 60, y, W - 120, 560, 28);
  ctx.fill();
  ctx.strokeStyle = COLORS.border;
  ctx.lineWidth = 2;
  roundRect(ctx, 60, y, W - 120, 560, 28);
  ctx.stroke();

  y += 60;
  const sections: { title: string; color: string; items: string[] }[] = [
    {
      title: 'VERIFIED DETAILS',
      color: '#34d399',
      items: input.report.positiveIndicators.slice(0, 3),
    },
    {
      title: 'RED FLAGS',
      color: '#f87171',
      items: input.report.redFlags.slice(0, 3),
    },
    {
      title: 'FAIR MARKET VALUE',
      color: COLORS.brand,
      items: input.report.estimatedMarketValue ? [input.report.estimatedMarketValue] : [],
    },
    {
      title: 'PRICE CHECK',
      color: input.report.priceAnomalyAlert ? '#fbbf24' : '#34d399',
      items: [input.report.priceAnomalyAlert ?? 'No price anomalies detected'],
    },
    {
      title: 'BUYER PROTECTION',
      color: COLORS.brand,
      items: [input.report.platformProtectionNote],
    },
  ];

  for (const sec of sections) {
    if (y > imgY + imgSize + 560) break;
    ctx.fillStyle = sec.color;
    ctx.font = '800 22px Inter, system-ui, sans-serif';
    ctx.fillText(sec.title, 100, y);
    y += 42;
    ctx.fillStyle = COLORS.muted;
    ctx.font = '400 26px Inter, system-ui, sans-serif';
    for (const item of sec.items.slice(0, 2)) {
      const lines = wrapText(ctx, item, W - 260, 2);
      for (const line of lines) {
        ctx.fillText(line, 100, y);
        y += 36;
      }
      y += 8;
    }
    y += 16;
  }

  // Watermark
  ctx.fillStyle = 'rgba(148, 163, 184, 0.08)';
  ctx.font = '800 120px Inter, system-ui, sans-serif';
  ctx.save();
  ctx.translate(W / 2, H / 2 + 120);
  ctx.rotate(-Math.PI / 9);
  ctx.textAlign = 'center';
  ctx.fillText('SpotTheRep', 0, 0);
  ctx.restore();
  ctx.textAlign = 'left';

  // Footer
  ctx.fillStyle = COLORS.faint;
  ctx.font = '500 22px Inter, system-ui, sans-serif';
  ctx.fillText('Verified by SpotTheRep AI · spottherep.app', 60, H - 56);

  return canvas;
}

export async function downloadCertificate(input: CertificateInput): Promise<void> {
  const canvas = await renderCertificateCanvas(input);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/png')
  );
  if (!blob) throw new Error('Could not generate the certificate image.');
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `spottherep-${input.caseId}.png`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function shareCertificate(input: CertificateInput): Promise<void> {
  const canvas = await renderCertificateCanvas(input);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/png')
  );
  if (!blob) throw new Error('Could not generate the certificate image.');
  const file = new File([blob], `spottherep-${input.caseId}.png`, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    await navigator.share({
      files: [file],
      title: `SpotTheRep certificate ${input.caseId}`,
      text: `SpotTheRep AI verdict: ${input.report.verdict} (${input.report.confidenceScore}% confidence) — Case #${input.caseId}`,
    });
    return;
  }
  await downloadCertificate(input);
}

// --- QR-verified seller certificate (1080x1080 dark square) ---

function drawShieldLogo(ctx: CanvasRenderingContext2D, x: number, y: number, size: number): void {
  const s = size / 52;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);

  const shieldGrad = ctx.createLinearGradient(6, 4, 46, 52);
  shieldGrad.addColorStop(0, '#1E293B');
  shieldGrad.addColorStop(1, '#0F172A');
  const silverGrad = ctx.createLinearGradient(6, 4, 46, 52);
  silverGrad.addColorStop(0, '#F8FAFC');
  silverGrad.addColorStop(0.5, '#94A3B8');
  silverGrad.addColorStop(1, '#475569');
  const emeraldGrad = ctx.createLinearGradient(18, 18, 36, 36);
  emeraldGrad.addColorStop(0, '#34D399');
  emeraldGrad.addColorStop(1, '#10B981');

  ctx.beginPath();
  ctx.moveTo(26, 4);
  ctx.lineTo(44, 11.5);
  ctx.lineTo(44, 26.5);
  ctx.bezierCurveTo(44, 38.4, 36.3, 48.8, 26, 52);
  ctx.bezierCurveTo(15.7, 48.8, 8, 38.4, 8, 26.5);
  ctx.lineTo(8, 11.5);
  ctx.closePath();
  ctx.fillStyle = shieldGrad;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = silverGrad;
  ctx.lineJoin = 'round';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(25, 26, 9.5, 0, Math.PI * 2);
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = '#E2E8F0';
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(32, 33);
  ctx.lineTo(37.5, 38.5);
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#94A3B8';
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(20.8, 26.2);
  ctx.lineTo(23.8, 29.2);
  ctx.lineTo(30.2, 22.5);
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = emeraldGrad;
  ctx.stroke();

  ctx.restore();
}

export async function renderSellerQrCertificateCanvas(
  input: CertificateInput
): Promise<HTMLCanvasElement> {
  const QRCode = (await import('qrcode')).default;
  const S = 1080;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not supported in this browser.');

  // Background + hairline frame
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, S, S);
  ctx.strokeStyle = COLORS.border;
  ctx.lineWidth = 3;
  roundRect(ctx, 28, 28, S - 56, S - 56, 44);
  ctx.stroke();

  // Header: shield logo + wordmark
  drawShieldLogo(ctx, 72, 74, 78);
  ctx.fillStyle = COLORS.text;
  ctx.font = '700 54px "Space Grotesk", Inter, system-ui, sans-serif';
  ctx.fillText('Real', 176, 124);
  ctx.fillStyle = COLORS.muted;
  ctx.fillText('Or', 258, 124);
  ctx.fillStyle = '#10B981';
  ctx.fillText('Rep', 308, 124);
  ctx.fillStyle = COLORS.faint;
  ctx.font = '600 24px Inter, system-ui, sans-serif';
  ctx.fillText('AI AUTHENTICITY CERTIFICATE', 176, 164);

  // Case ID + timestamp
  ctx.fillStyle = COLORS.text;
  ctx.font = '700 34px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(`#${input.caseId}`, 72, 250);
  ctx.fillStyle = COLORS.faint;
  ctx.font = '500 24px Inter, system-ui, sans-serif';
  ctx.fillText(
    new Date(input.scannedAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }),
    72,
    288
  );

  // Verdict badge
  const vColors = verdictColors(input.report.verdict);
  const vMeta = VERDICT_META[input.report.verdict];
  ctx.font = '700 28px Inter, system-ui, sans-serif';
  const vLabel = ` ${vMeta.label.toUpperCase()} `;
  const vW = Math.min(ctx.measureText(vLabel).width + 24, S - 144);
  ctx.fillStyle = vColors.bg;
  roundRect(ctx, 72, 320, vW, 60, 30);
  ctx.fill();
  ctx.fillStyle = vColors.fg;
  ctx.fillText(vLabel, 84, 360, vW - 24);

  // Item name
  ctx.fillStyle = COLORS.muted;
  ctx.font = '700 22px Inter, system-ui, sans-serif';
  ctx.fillText('IDENTIFIED ITEM', 72, 432);
  ctx.fillStyle = COLORS.text;
  ctx.font = '700 38px Inter, system-ui, sans-serif';
  const itemLines = wrapText(ctx, input.report.itemIdentified || 'Unidentified item', S - 320, 2);
  itemLines.forEach((l, i) => ctx.fillText(l, 72, 480 + i * 48));

  // Confidence ring (right side)
  const ringCx = S - 190;
  const ringCy = 470;
  ctx.lineWidth = 16;
  ctx.strokeStyle = COLORS.border;
  ctx.beginPath();
  ctx.arc(ringCx, ringCy, 78, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = vColors.fg;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(
    ringCx,
    ringCy,
    78,
    -Math.PI / 2,
    -Math.PI / 2 + (input.report.confidenceScore / 100) * Math.PI * 2
  );
  ctx.stroke();
  ctx.fillStyle = COLORS.text;
  ctx.font = '700 46px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${input.report.confidenceScore}%`, ringCx, ringCy + 6);
  ctx.font = '600 20px Inter, system-ui, sans-serif';
  ctx.fillStyle = COLORS.faint;
  ctx.fillText('CONFIDENCE', ringCx, ringCy + 40);
  ctx.textAlign = 'left';

  // Summary quote block
  const sumY = 590;
  ctx.fillStyle = COLORS.card;
  roundRect(ctx, 72, sumY, S - 144, 150, 28);
  ctx.fill();
  ctx.fillStyle = COLORS.muted;
  ctx.font = '400 25px Inter, system-ui, sans-serif';
  const sumLines = wrapText(ctx, input.report.summary, S - 220, 3);
  sumLines.forEach((l, i) => ctx.fillText(l, 104, sumY + 48 + i * 38));

  // QR code linking back to SpotTheRep
  const qrSize = 210;
  const qrX = (S - qrSize) / 2;
  const qrY = S - qrSize - 92;
  const qrDataUrl = await QRCode.toDataURL('https://spottherep.app', {
    margin: 1,
    width: qrSize * 2,
    color: { dark: '#F8FAFC', light: '#020617' },
    errorCorrectionLevel: 'M',
  });
  const qrImg = await loadImage(qrDataUrl);
  ctx.fillStyle = COLORS.card;
  roundRect(ctx, qrX - 18, qrY - 18, qrSize + 36, qrSize + 36, 24);
  ctx.fill();
  ctx.strokeStyle = COLORS.border;
  ctx.lineWidth = 2;
  roundRect(ctx, qrX - 18, qrY - 18, qrSize + 36, qrSize + 36, 24);
  ctx.stroke();
  if (qrImg) ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);

  ctx.fillStyle = COLORS.faint;
  ctx.font = '500 22px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Scan to verify with SpotTheRep AI · spottherep.app', S / 2, S - 52);
  ctx.textAlign = 'left';

  return canvas;
}

export async function downloadSellerCertificate(input: CertificateInput): Promise<void> {
  const canvas = await renderSellerQrCertificateCanvas(input);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('Could not generate the seller certificate image.');
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `spottherep-seller-${input.caseId}.png`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
