import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';
import { CarromMatch, Tournament } from '../types';
import { formatMatchDateTime } from './fixtureEngine';
import { getTournamentShareUrl } from './shareLinks';

export interface QrPosterOptions {
  tournament: Tournament;
  matches: CarromMatch[];
  boardNumber?: number; // undefined = Main Tournament Fixture Poster
}

const sanitizeFilename = (value: string): string =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'carrom-poster';

const escapeHtml = (value: string | number | undefined | null): string =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

export async function generateQrDataUrl(targetUrl: string, width = 420): Promise<string> {
  return QRCode.toDataURL(targetUrl, {
    width,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0f172a',
      light: '#ffffff'
    }
  });
}

function drawPosterPageOnPdf(
  doc: jsPDF,
  qrDataUrl: string,
  targetUrl: string,
  tournament: Tournament,
  boardMatches: CarromMatch[],
  boardNumber?: number
): void {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentW = pageWidth - margin * 2;

  // Crisp white background with thin outer border
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, pageWidth, pageHeight, 'F');
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.5);
  doc.roundedRect(margin - 2, margin - 2, contentW + 4, pageHeight - (margin - 2) * 2, 4, 4, 'S');

  // Top Header Band
  const headerH = boardNumber ? 50 : 44;
  doc.setFillColor(15, 23, 42);
  doc.roundedRect(margin, margin, contentW, headerH, 3, 3, 'F');

  doc.setTextColor(245, 158, 11);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(
    boardNumber ? 'CARROMHERO · OFFICIAL BOARD POSTER' : 'CARROMHERO · OFFICIAL FIXTURE & LIVE DRAW',
    pageWidth / 2,
    margin + 10,
    { align: 'center' }
  );

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(boardNumber ? 16 : 19);
  const titleLines = doc.splitTextToSize(tournament.name, contentW - 14);
  doc.text(titleLines[0] || tournament.name, pageWidth / 2, margin + 21, { align: 'center' });

  doc.setTextColor(203, 213, 225);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  const subMeta = `${tournament.venue}, ${tournament.city}   |   ${tournament.startDate} to ${tournament.endDate}   |   ${tournament.rulebookVersion}`;
  doc.text(doc.splitTextToSize(subMeta, contentW - 14)[0] || subMeta, pageWidth / 2, margin + 31, {
    align: 'center'
  });

  if (boardNumber) {
    doc.setFillColor(245, 158, 11);
    doc.roundedRect(pageWidth / 2 - 28, margin + 35, 56, 11, 2.5, 2.5, 'F');
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.text(`BOARD #${boardNumber}`, pageWidth / 2, margin + 42.5, { align: 'center' });
  } else {
    doc.setTextColor(148, 163, 184);
    doc.setFontSize(9);
    doc.text(
      `Categories: ${tournament.categories.slice(0, 4).join(' · ')}`,
      pageWidth / 2,
      margin + 38,
      { align: 'center' }
    );
  }

  // QR Container
  const qrSize = 86;
  const qrTop = margin + headerH + 14;
  const qrX = (pageWidth - qrSize) / 2;

  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.8);
  doc.roundedRect(qrX - 6, qrTop - 6, qrSize + 12, qrSize + 12, 4, 4, 'S');
  doc.addImage(qrDataUrl, 'PNG', qrX, qrTop, qrSize, qrSize);

  // Scan Callout
  let y = qrTop + qrSize + 15;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(
    boardNumber ? `Scan for Board #${boardNumber} Schedule & Live Score` : 'Scan to View Live Fixtures & Match Timings',
    pageWidth / 2,
    y,
    { align: 'center' }
  );

  y += 7;
  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(
    boardNumber
      ? 'Point your phone camera at the QR code to check upcoming matches and live score on this board.'
      : 'Point your phone camera at the QR code to read fixtures, search your name, or download the draw PDF.',
    pageWidth / 2,
    y,
    { align: 'center' }
  );

  // Upcoming Matches Preview Box
  y += 12;
  const previewList = boardMatches.slice(0, 6);
  if (previewList.length > 0) {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.3);
    const boxH = 12 + previewList.length * 10.5;
    doc.roundedRect(margin + 4, y, contentW - 8, boxH, 2.5, 2.5, 'FD');

    doc.setTextColor(51, 65, 85);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text(
      boardNumber
        ? `SCHEDULED MATCHES ON BOARD #${boardNumber}`
        : 'UPCOMING TOURNAMENT FIXTURES PREVIEW',
      margin + 9,
      y + 7
    );

    let rowY = y + 14.5;
    previewList.forEach((m) => {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(180, 83, 9);
      doc.text(`B#${m.boardNumber || 1}`, margin + 9, rowY);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(71, 85, 105);
      doc.text(formatMatchDateTime(m.scheduledTime), margin + 22, rowY);

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      const matchup = `${m.playerAName} vs ${m.playerBName}`;
      doc.text(doc.splitTextToSize(matchup, 84)[0] || matchup, margin + 62, rowY);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(100, 116, 139);
      doc.text(m.roundName || '', margin + contentW - 9, rowY, { align: 'right' });

      rowY += 10;
    });
  }

  // Footer with exact URL
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, pageHeight - 24, pageWidth - margin, pageHeight - 24);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  const urlLine = doc.splitTextToSize(targetUrl, contentW - 8)[0] || targetUrl;
  doc.text(urlLine, pageWidth / 2, pageHeight - 17, { align: 'center' });
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(71, 85, 105);
  doc.text('Powered by CARROMHERO · Official Tournament Management', pageWidth / 2, pageHeight - 11, {
    align: 'center'
  });
}

export async function downloadQrPosterPdf(options: QrPosterOptions): Promise<void> {
  const { tournament, matches, boardNumber } = options;
  const targetUrl = getTournamentShareUrl(tournament.id, undefined, boardNumber);
  const qrDataUrl = await generateQrDataUrl(targetUrl, 520);

  const relevantMatches = (
    boardNumber ? matches.filter((m) => (m.boardNumber || 1) === boardNumber) : matches
  )
    .filter((m) => m.status !== 'completed')
    .sort((a, b) => a.roundIndex - b.roundIndex || a.matchNumber - b.matchNumber);

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  drawPosterPageOnPdf(doc, qrDataUrl, targetUrl, tournament, relevantMatches, boardNumber);

  const suffix = boardNumber ? `board-${boardNumber}-qr-poster` : 'fixture-qr-poster';
  doc.save(`${sanitizeFilename(tournament.name)}-${suffix}.pdf`);
}

export async function downloadAllBoardPostersPdf(
  tournament: Tournament,
  matches: CarromMatch[],
  boardNumbers: number[]
): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  // Page 1: Main Tournament Fixture Poster
  const mainUrl = getTournamentShareUrl(tournament.id);
  const mainQr = await generateQrDataUrl(mainUrl, 520);
  const upcomingAll = matches
    .filter((m) => m.status !== 'completed')
    .sort((a, b) => a.roundIndex - b.roundIndex || a.matchNumber - b.matchNumber);
  drawPosterPageOnPdf(doc, mainQr, mainUrl, tournament, upcomingAll);

  // Subsequent pages: Individual Board Posters
  for (const boardNum of boardNumbers) {
    doc.addPage();
    const boardUrl = getTournamentShareUrl(tournament.id, undefined, boardNum);
    const boardQr = await generateQrDataUrl(boardUrl, 520);
    const boardUpcoming = matches
      .filter((m) => (m.boardNumber || 1) === boardNum && m.status !== 'completed')
      .sort((a, b) => a.roundIndex - b.roundIndex || a.matchNumber - b.matchNumber);
    drawPosterPageOnPdf(doc, boardQr, boardUrl, tournament, boardUpcoming, boardNum);
  }

  doc.save(`${sanitizeFilename(tournament.name)}-venue-qr-posters-pack.pdf`);
}

export async function downloadQrPng(
  tournament: Tournament,
  boardNumber?: number
): Promise<void> {
  const targetUrl = getTournamentShareUrl(tournament.id, undefined, boardNumber);
  const dataUrl = await generateQrDataUrl(targetUrl, 640);
  const link = document.createElement('a');
  link.href = dataUrl;
  const suffix = boardNumber ? `board-${boardNumber}-qr` : 'fixture-qr';
  link.download = `${sanitizeFilename(tournament.name)}-${suffix}.png`;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  setTimeout(() => document.body.removeChild(link), 150);
}

export async function printQrPoster(options: QrPosterOptions): Promise<void> {
  const { tournament, matches, boardNumber } = options;
  const targetUrl = getTournamentShareUrl(tournament.id, undefined, boardNumber);
  const qrDataUrl = await generateQrDataUrl(targetUrl, 520);
  const relevantMatches = (
    boardNumber ? matches.filter((m) => (m.boardNumber || 1) === boardNumber) : matches
  )
    .filter((m) => m.status !== 'completed')
    .sort((a, b) => a.roundIndex - b.roundIndex || a.matchNumber - b.matchNumber)
    .slice(0, 6);

  const scheduleRows = relevantMatches
    .map(
      (m) => `
      <tr>
        <td style="font-weight:700;color:#b45309;white-space:nowrap;">B#${escapeHtml(m.boardNumber || 1)}</td>
        <td style="white-space:nowrap;color:#475569;font-family:monospace;">${escapeHtml(formatMatchDateTime(m.scheduledTime))}</td>
        <td style="font-weight:600;color:#0f172a;">${escapeHtml(m.playerAName)} vs ${escapeHtml(m.playerBName)}</td>
        <td style="text-align:right;color:#64748b;">${escapeHtml(m.roundName)}</td>
      </tr>`
    )
    .join('');

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(tournament.name)} QR Poster</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; padding: 28px; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; background: #fff; }
    .poster { max-width: 720px; margin: 0 auto; border: 1.5px solid #e2e8f0; border-radius: 16px; padding: 28px; text-align: center; }
    .banner { background: #0f172a; color: #fff; border-radius: 12px; padding: 24px 20px; }
    .eyebrow { font-size: 11px; letter-spacing: 0.1em; font-weight: 700; color: #f59e0b; text-transform: uppercase; }
    h1 { margin: 8px 0 6px; font-size: 24px; }
    .meta { font-size: 13px; color: #cbd5e1; }
    .board-pill { display: inline-block; margin-top: 12px; background: #f59e0b; color: #0f172a; font-weight: 800; font-size: 16px; padding: 6px 20px; border-radius: 8px; }
    .qr-box { display: inline-block; margin: 26px auto 18px; padding: 14px; border: 2px solid #0f172a; border-radius: 14px; }
    .qr-box img { width: 250px; height: 250px; display: block; }
    h2 { margin: 0 0 6px; font-size: 19px; }
    .sub { color: #475569; font-size: 13px; margin: 0 auto 20px; max-width: 500px; }
    table { width: 100%; border-collapse: collapse; text-align: left; font-size: 12px; margin-top: 14px; border: 1px solid #e2e8f0; }
    td { padding: 8px 10px; border-bottom: 1px solid #e2e8f0; }
    .url { margin-top: 22px; padding-top: 12px; border-top: 1px solid #e2e8f0; font-size: 11px; color: #64748b; word-break: break-all; }
    @media print { body { padding: 0; } .poster { border: none; } }
  </style>
</head>
<body>
  <div class="poster">
    <div class="banner">
      <div class="eyebrow">${boardNumber ? 'CARROMHERO · OFFICIAL BOARD POSTER' : 'CARROMHERO · OFFICIAL FIXTURE &amp; LIVE DRAW'}</div>
      <h1>${escapeHtml(tournament.name)}</h1>
      <div class="meta">${escapeHtml(tournament.venue)}, ${escapeHtml(tournament.city)} · ${escapeHtml(tournament.startDate)} to ${escapeHtml(tournament.endDate)}</div>
      ${boardNumber ? `<div class="board-pill">BOARD #${boardNumber}</div>` : ''}
    </div>
    <div class="qr-box"><img src="${qrDataUrl}" alt="Tournament QR Code" /></div>
    <h2>${boardNumber ? `Scan for Board #${boardNumber} Schedule &amp; Live Score` : 'Scan to Read Fixtures &amp; Live Scores'}</h2>
    <p class="sub">${boardNumber ? 'Scan with any phone camera to view upcoming matches and live scores assigned to this board.' : 'Scan with any phone camera to check your match time, board number, live scores, or download the draw PDF.'}</p>
    ${scheduleRows ? `<table><tbody>${scheduleRows}</tbody></table>` : ''}
    <div class="url">${escapeHtml(targetUrl)}</div>
  </div>
</body>
</html>`;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);

  iframe.onload = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } catch {
      downloadQrPosterPdf(options);
    } finally {
      setTimeout(() => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      }, 1000);
    }
  };
  iframe.srcdoc = html;
}
