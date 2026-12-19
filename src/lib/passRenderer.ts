import QRCode from 'qrcode';
import type { PublicPassView } from '../types';

/**
 * Generates a QR code Data URL containing ONLY the opaque random pass token.
 * Private student information (email, college, roll number, name) is never embedded in the QR payload.
 */
export async function generateOpaqueQrDataUrl(passToken: string): Promise<string> {
  return QRCode.toDataURL(passToken, {
    width: 320,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#060B17',
      light: '#FFFFFF',
    },
  });
}

function triggerDownload(canvas: HTMLCanvasElement, filename: string): Promise<void> {
  return new Promise((resolve) => {
    if (typeof canvas.toBlob === 'function') {
      canvas.toBlob((blob) => {
        if (!blob) {
          const fallback = document.createElement('a');
          fallback.download = filename;
          fallback.href = canvas.toDataURL('image/png');
          document.body.appendChild(fallback);
          fallback.click();
          document.body.removeChild(fallback);
          resolve();
          return;
        }
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.download = filename;
        link.href = url;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        resolve();
      }, 'image/png');
      return;
    }

    const link = document.createElement('a');
    link.download = filename;
    link.href = canvas.toDataURL('image/png');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    resolve();
  });
}

/**
 * Downloads a crisp standalone QR PNG containing ONLY the opaque pass token.
 */
export async function downloadQrCodeOnlyPng(pass: PublicPassView): Promise<void> {
  const qrDataUrl = await generateOpaqueQrDataUrl(pass.passToken);
  const qrImg = new Image();
  await new Promise<void>((resolve, reject) => {
    qrImg.onload = () => resolve();
    qrImg.onerror = () => reject(new Error('Failed to load QR image'));
    qrImg.src = qrDataUrl;
  });

  const size = 480;
  const pad = 40;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, size, size);
  ctx.drawImage(qrImg, pad, pad, size - pad * 2, size - pad * 2);

  await triggerDownload(canvas, `FESTPASS-X-QR-${pass.passToken}.png`);
}

/**
 * Renders a high-resolution downloadable PNG event pass card via HTML5 Canvas.
 */
export async function downloadDigitalPassPng(pass: PublicPassView): Promise<void> {
  const qrDataUrl = await generateOpaqueQrDataUrl(pass.passToken);

  const width = 960;
  const height = 560;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Deep navy background
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, '#070E1E');
  bg.addColorStop(0.6, '#0C1730');
  bg.addColorStop(1, '#091526');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle top cyan-emerald gradient bar
  const bar = ctx.createLinearGradient(0, 0, width, 0);
  bar.addColorStop(0, '#06B6D4');
  bar.addColorStop(1, '#10B981');
  ctx.fillStyle = bar;
  ctx.fillRect(0, 0, width, 6);

  // Outer hairline frame
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 22, width - 40, height - 42);

  // Vertical divider between info and QR section
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.moveTo(610, 44);
  ctx.lineTo(610, height - 44);
  ctx.stroke();
  ctx.setLineDash([]);

  const leftMaxWidth = 528;

  // Brand title
  ctx.fillStyle = '#22D3EE';
  ctx.font = '700 26px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('FESTPASS X', 52, 76, leftMaxWidth);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '500 14px "DM Sans", system-ui, sans-serif';
  ctx.fillText(pass.eventName, 52, 102, leftMaxWidth);

  // Attendee name
  ctx.fillStyle = '#64748B';
  ctx.font = '600 12px "DM Sans", system-ui, sans-serif';
  ctx.fillText('PASS HOLDER', 52, 152, leftMaxWidth);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = '700 32px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(pass.studentName, 52, 190, leftMaxWidth);

  ctx.fillStyle = '#CBD5E1';
  ctx.font = '500 16px "DM Sans", system-ui, sans-serif';
  ctx.fillText(`${pass.rollNumber}  ·  ${pass.college}`, 52, 222, leftMaxWidth);

  // Event details
  ctx.fillStyle = '#64748B';
  ctx.font = '600 12px "DM Sans", system-ui, sans-serif';
  ctx.fillText('SCHEDULE & VENUE', 52, 272, leftMaxWidth);

  ctx.fillStyle = '#E2E8F0';
  ctx.font = '500 15px "DM Sans", system-ui, sans-serif';
  ctx.fillText(`${pass.eventDates}  ·  ${pass.campusLocation}`, 52, 298, leftMaxWidth);

  // Registered workshops
  ctx.fillStyle = '#64748B';
  ctx.font = '600 12px "DM Sans", system-ui, sans-serif';
  ctx.fillText('AUTHORIZED WORKSHOPS', 52, 348, leftMaxWidth);

  pass.workshops.slice(0, 4).forEach((ws, idx) => {
    const y = 378 + idx * 34;
    ctx.fillStyle = '#34D399';
    ctx.font = '600 13px "JetBrains Mono", monospace';
    ctx.fillText(ws.code, 52, y, 86);

    ctx.fillStyle = '#F1F5F9';
    ctx.font = '600 15px "DM Sans", system-ui, sans-serif';
    ctx.fillText(ws.title, 146, y, 240);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '400 12.5px "DM Sans", system-ui, sans-serif';
    ctx.fillText(ws.schedule, 396, y, 188);
  });

  // Footer note
  ctx.fillStyle = '#64748B';
  ctx.font = '400 12px "DM Sans", system-ui, sans-serif';
  ctx.fillText(
    'QR code encodes opaque verification token only. Present at gate with campus ID.',
    52,
    height - 44,
    leftMaxWidth
  );

  // QR card container on the right with generous white quiet zone for reliable scanning
  const qrImg = new Image();
  await new Promise<void>((resolve, reject) => {
    qrImg.onload = () => resolve();
    qrImg.onerror = () => reject(new Error('Failed to load QR image'));
    qrImg.src = qrDataUrl;
  });

  const qrSize = 248;
  const qrX = 661;
  const qrY = 104;
  const quietZone = 20;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(qrX - quietZone, qrY - quietZone, qrSize + quietZone * 2, qrSize + quietZone * 2);
  ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 12px "DM Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('VERIFICATION TOKEN', qrX + qrSize / 2, qrY + qrSize + 58);

  ctx.fillStyle = '#22D3EE';
  ctx.font = '600 17px "JetBrains Mono", monospace';
  ctx.fillText(pass.passToken, qrX + qrSize / 2, qrY + qrSize + 86);

  ctx.fillStyle = '#64748B';
  ctx.font = '400 12px "DM Sans", system-ui, sans-serif';
  ctx.fillText('Scan at workshop entry gate', qrX + qrSize / 2, qrY + qrSize + 114);

  await triggerDownload(canvas, `FESTPASS-X-${pass.rollNumber}-${pass.passToken}.png`);
}
