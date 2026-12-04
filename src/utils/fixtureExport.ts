import { jsPDF } from 'jspdf';
import { CarromMatch, Tournament, TournamentCategory } from '../types';
import { formatMatchDateTime, getRoundLabelByIndex } from './fixtureEngine';

export interface FixtureExportOptions {
  tournament: Tournament;
  matches: CarromMatch[];
  categoryFilter?: TournamentCategory | 'all';
  playerHighlightName?: string;
  onlyMyMatches?: boolean;
}

const sanitizeFilename = (name: string): string =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'carrom-fixture';

const escapeHtml = (value: string | number | undefined | null): string =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const escapeCsv = (value: string | number | undefined | null): string => {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

const formatDateOnly = (iso?: string): string => {
  if (!iso) return 'TBD';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'TBD';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
};

const formatTimeOnly = (iso?: string): string => {
  if (!iso) return 'TBD';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'TBD';
  return d.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit'
  });
};

const getSortedMatches = (matches: CarromMatch[]): CarromMatch[] =>
  [...matches].sort(
    (a, b) =>
      a.roundIndex - b.roundIndex ||
      a.matchNumber - b.matchNumber ||
      (a.boardNumber || 0) - (b.boardNumber || 0)
  );

const groupMatchesByRound = (matches: CarromMatch[]) => {
  const sorted = getSortedMatches(matches);
  const map = new Map<string, { roundIndex: number; title: string; matches: CarromMatch[] }>();
  for (const m of sorted) {
    const title = getRoundLabelByIndex(m.roundIndex, m.roundName);
    const key = `${m.roundIndex}::${title}`;
    if (!map.has(key)) {
      map.set(key, { roundIndex: m.roundIndex, title, matches: [] });
    }
    map.get(key)!.matches.push(m);
  }
  return Array.from(map.values()).sort((a, b) => a.roundIndex - b.roundIndex);
};

const formatMatchStatus = (m: CarromMatch): string => {
  if (m.status === 'completed') {
    const winner = m.winnerName ? ` (${m.winnerName} won)` : '';
    return `Final ${m.scoreA}-${m.scoreB}${winner}`;
  }
  if (m.status === 'live') {
    return `LIVE ${m.scoreA}-${m.scoreB} (B${m.currentBoard})`;
  }
  return 'Scheduled';
};

const triggerBlobDownload = (blob: Blob, filename: string): void => {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  setTimeout(() => {
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  }, 200);
};

const buildBaseFilename = ({
  tournament,
  categoryFilter,
  onlyMyMatches
}: FixtureExportOptions): string => {
  const parts = [sanitizeFilename(tournament.name)];
  if (categoryFilter && categoryFilter !== 'all') {
    parts.push(sanitizeFilename(categoryFilter));
  }
  if (onlyMyMatches) {
    parts.push('my-matches');
  } else {
    parts.push('fixture');
  }
  return parts.join('-');
};

/**
 * Generates and downloads a clean, multi-page Official Tournament Fixture PDF.
 */
export function downloadFixturePdf(options: FixtureExportOptions): void {
  const { tournament, matches, categoryFilter, playerHighlightName, onlyMyMatches } = options;
  const groups = groupMatchesByRound(matches);

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 12;
  const contentWidth = pageWidth - marginX * 2;
  let y = 14;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > pageHeight - 16) {
      doc.addPage();
      y = 14;
    }
  };

  // Header Banner
  doc.setFillColor(18, 21, 28);
  doc.roundedRect(marginX, y, contentWidth, 30, 3, 3, 'F');

  doc.setTextColor(245, 158, 11);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('CARROMHERO · OFFICIAL TOURNAMENT FIXTURE SHEET', marginX + 5, y + 6.5);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  const titleLines = doc.splitTextToSize(tournament.name, contentWidth - 10);
  doc.text(titleLines[0] || tournament.name, marginX + 5, y + 13.5);

  doc.setTextColor(203, 213, 225);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  const meta1 = `${tournament.venue}, ${tournament.city}  |  ${tournament.startDate} to ${tournament.endDate}  |  ${tournament.rulebookVersion}`;
  doc.text(doc.splitTextToSize(meta1, contentWidth - 10)[0] || meta1, marginX + 5, y + 20);

  const scopeParts = [
    categoryFilter && categoryFilter !== 'all' ? `Event: ${categoryFilter}` : 'Event: All Categories',
    onlyMyMatches && playerHighlightName ? `Player Schedule: ${playerHighlightName}` : `Total Matches: ${matches.length}`
  ];
  if (tournament.winnerName) {
    scopeParts.push(`Champion: ${tournament.winnerName}`);
  }
  doc.setTextColor(148, 163, 184);
  doc.text(scopeParts.join('   ·   '), marginX + 5, y + 25.5);

  y += 35;

  if (groups.length === 0) {
    doc.setTextColor(71, 85, 105);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.text('No matches available for the selected fixture filter.', marginX, y + 8);
  } else {
    // Column widths summing to contentWidth (186mm on A4)
    const colX = {
      num: marginX,
      board: marginX + 11,
      time: marginX + 24,
      players: marginX + 61,
      category: marginX + 123,
      status: marginX + 149
    };

    const drawTableHeader = () => {
      doc.setFillColor(241, 245, 249);
      doc.rect(marginX, y, contentWidth, 7, 'F');
      doc.setDrawColor(203, 213, 225);
      doc.line(marginX, y + 7, marginX + contentWidth, y + 7);

      doc.setTextColor(51, 65, 85);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.text('#', colX.num + 2, y + 4.8);
      doc.text('BOARD', colX.board + 1, y + 4.8);
      doc.text('DATE & TIME', colX.time + 1, y + 4.8);
      doc.text('MATCHUP (PLAYER A vs PLAYER B)', colX.players + 1, y + 4.8);
      doc.text('CATEGORY', colX.category + 1, y + 4.8);
      doc.text('STATUS / SCORE', colX.status + 1, y + 4.8);
      y += 7;
    };

    const normalizedHighlight = playerHighlightName?.trim().toLowerCase() || '';

    for (const group of groups) {
      ensureSpace(22);

      // Round section header
      doc.setFillColor(30, 41, 59);
      doc.roundedRect(marginX, y, contentWidth, 7.5, 1.5, 1.5, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.text(group.title.toUpperCase(), marginX + 3, y + 5.1);

      const completedCount = group.matches.filter((m) => m.status === 'completed').length;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(203, 213, 225);
      doc.text(
        `${group.matches.length} ${group.matches.length === 1 ? 'Match' : 'Matches'} (${completedCount} Completed)`,
        marginX + contentWidth - 3,
        y + 5.1,
        { align: 'right' }
      );

      y += 8.5;
      drawTableHeader();

      group.matches.forEach((m, idx) => {
        const matchupText = `${m.playerAName}  vs  ${m.playerBName}`;
        const matchupLines = doc.splitTextToSize(matchupText, 59);
        const statusText = formatMatchStatus(m);
        const statusLines = doc.splitTextToSize(statusText, contentWidth - (colX.status - marginX) - 2);
        const timeText = formatMatchDateTime(m.scheduledTime);
        const timeLines = doc.splitTextToSize(timeText, 35);
        const catLines = doc.splitTextToSize(m.category || '-', 24);

        const maxLines = Math.max(
          matchupLines.length,
          statusLines.length,
          timeLines.length,
          catLines.length,
          1
        );
        const rowHeight = Math.max(8, maxLines * 3.8 + 3.2);

        if (y + rowHeight > pageHeight - 16) {
          doc.addPage();
          y = 14;
          drawTableHeader();
        }

        const isHighlighted =
          Boolean(normalizedHighlight) &&
          (m.playerAName.trim().toLowerCase() === normalizedHighlight ||
            m.playerBName.trim().toLowerCase() === normalizedHighlight);

        if (isHighlighted) {
          doc.setFillColor(254, 243, 199);
          doc.rect(marginX, y, contentWidth, rowHeight, 'F');
        } else if (idx % 2 === 1) {
          doc.setFillColor(248, 250, 252);
          doc.rect(marginX, y, contentWidth, rowHeight, 'F');
        }

        doc.setDrawColor(226, 232, 240);
        doc.line(marginX, y + rowHeight, marginX + contentWidth, y + rowHeight);

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.setTextColor(71, 85, 105);
        doc.text(String(m.matchNumber || idx + 1), colX.num + 2, y + 4.8);

        doc.setTextColor(180, 83, 9);
        doc.text(`#${m.boardNumber || 1}`, colX.board + 1, y + 4.8);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.6);
        doc.setTextColor(51, 65, 85);
        doc.text(timeLines, colX.time + 1, y + 4.6);

        doc.setFont('helvetica', isHighlighted ? 'bold' : 'normal');
        doc.setFontSize(8);
        doc.setTextColor(15, 23, 42);
        doc.text(matchupLines, colX.players + 1, y + 4.6);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(71, 85, 105);
        doc.text(catLines, colX.category + 1, y + 4.6);

        if (m.status === 'completed') {
          doc.setTextColor(5, 150, 105);
          doc.setFont('helvetica', 'bold');
        } else if (m.status === 'live') {
          doc.setTextColor(225, 29, 72);
          doc.setFont('helvetica', 'bold');
        } else {
          doc.setTextColor(71, 85, 105);
          doc.setFont('helvetica', 'normal');
        }
        doc.setFontSize(7.5);
        doc.text(statusLines, colX.status + 1, y + 4.6);

        y += rowHeight;
      });

      y += 5;
    }
  }

  // Footer with page numbers on every page
  const totalPages = doc.getNumberOfPages();
  const generatedStamp = new Date().toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });

  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.line(marginX, pageHeight - 11, marginX + contentWidth, pageHeight - 11);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Generated via CarromHero · ${generatedStamp}`,
      marginX,
      pageHeight - 6.5
    );
    doc.text(`Page ${p} of ${totalPages}`, marginX + contentWidth, pageHeight - 6.5, {
      align: 'right'
    });
  }

  doc.save(`${buildBaseFilename(options)}.pdf`);
}

/**
 * Generates and downloads a spreadsheet-ready CSV file of the fixture.
 */
export function downloadFixtureCsv(options: FixtureExportOptions): void {
  const sorted = getSortedMatches(options.matches);
  const headers = [
    'Match #',
    'Round',
    'Category',
    'Board #',
    'Date',
    'Time',
    'Player A',
    'Player B',
    'Score A',
    'Score B',
    'Boards Won A',
    'Boards Won B',
    'Status',
    'Winner',
    'Umpire',
    'Notes'
  ];

  const rows = sorted.map((m, idx) => [
    m.matchNumber || idx + 1,
    m.roundName || getRoundLabelByIndex(m.roundIndex),
    m.category,
    m.boardNumber || 1,
    formatDateOnly(m.scheduledTime),
    formatTimeOnly(m.scheduledTime),
    m.playerAName,
    m.playerBName,
    m.scoreA,
    m.scoreB,
    m.boardsWonA,
    m.boardsWonB,
    m.status.toUpperCase(),
    m.winnerName || '',
    m.refereeName || '',
    m.refereeNotes || ''
  ]);

  const csvLines = [
    headers.map(escapeCsv).join(','),
    ...rows.map((r) => r.map(escapeCsv).join(','))
  ];
  // UTF-8 BOM ensures Excel opens names/symbols cleanly
  const blob = new Blob(['\uFEFF' + csvLines.join('\r\n')], {
    type: 'text/csv;charset=utf-8;'
  });
  triggerBlobDownload(blob, `${buildBaseFilename(options)}.csv`);
}

/**
 * Builds a clean, print-ready standalone HTML fixture sheet.
 */
export function buildPrintableFixtureHtml(options: FixtureExportOptions): string {
  const { tournament, matches, categoryFilter, playerHighlightName, onlyMyMatches } = options;
  const groups = groupMatchesByRound(matches);
  const normalizedHighlight = playerHighlightName?.trim().toLowerCase() || '';

  const generatedStamp = new Date().toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });

  const sectionsHtml =
    groups.length === 0
      ? `<div class="empty">No fixtures published for this selection yet.</div>`
      : groups
          .map((group) => {
            const completedCount = group.matches.filter((m) => m.status === 'completed').length;
            const rowsHtml = group.matches
              .map((m, idx) => {
                const isMine =
                  Boolean(normalizedHighlight) &&
                  (m.playerAName.trim().toLowerCase() === normalizedHighlight ||
                    m.playerBName.trim().toLowerCase() === normalizedHighlight);
                const statusClass =
                  m.status === 'completed'
                    ? 'status-final'
                    : m.status === 'live'
                    ? 'status-live'
                    : 'status-scheduled';
                return `
                  <tr class="${isMine ? 'row-highlight' : ''}">
                    <td class="mono center">${escapeHtml(m.matchNumber || idx + 1)}</td>
                    <td class="mono board center">#${escapeHtml(m.boardNumber || 1)}</td>
                    <td class="mono">${escapeHtml(formatMatchDateTime(m.scheduledTime))}</td>
                    <td>
                      <div class="matchup">
                        <span class="${m.winnerId === m.playerAId || (m.winnerName && m.winnerName === m.playerAName) ? 'winner' : ''}">${escapeHtml(m.playerAName)}</span>
                        <span class="vs">vs</span>
                        <span class="${m.winnerId === m.playerBId || (m.winnerName && m.winnerName === m.playerBName) ? 'winner' : ''}">${escapeHtml(m.playerBName)}</span>
                      </div>
                      ${m.refereeNotes ? `<div class="notes">${escapeHtml(m.refereeNotes)}</div>` : ''}
                    </td>
                    <td>${escapeHtml(m.category)}</td>
                    <td class="${statusClass}">${escapeHtml(formatMatchStatus(m))}</td>
                  </tr>
                `;
              })
              .join('');

            return `
              <section class="round-section">
                <div class="round-header">
                  <h2>${escapeHtml(group.title)}</h2>
                  <span>${group.matches.length} ${group.matches.length === 1 ? 'Match' : 'Matches'} · ${completedCount} Completed</span>
                </div>
                <table>
                  <thead>
                    <tr>
                      <th style="width:42px">#</th>
                      <th style="width:68px">Board</th>
                      <th style="width:155px">Date &amp; Time</th>
                      <th>Matchup</th>
                      <th style="width:120px">Category</th>
                      <th style="width:160px">Status / Score</th>
                    </tr>
                  </thead>
                  <tbody>${rowsHtml}</tbody>
                </table>
              </section>
            `;
          })
          .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(tournament.name)} - Official Fixture</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 24px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      color: #0f172a;
      background: #f8fafc;
      line-height: 1.45;
    }
    .sheet {
      max-width: 960px;
      margin: 0 auto;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 24px;
    }
    .header {
      background: #0f172a;
      color: #ffffff;
      border-radius: 10px;
      padding: 18px 20px;
      margin-bottom: 20px;
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      flex-wrap: wrap;
    }
    .eyebrow {
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: #f59e0b;
      margin-bottom: 4px;
    }
    h1 {
      margin: 0 0 6px 0;
      font-size: 20px;
      line-height: 1.25;
    }
    .meta {
      font-size: 12px;
      color: #cbd5e1;
    }
    .meta-sub {
      font-size: 12px;
      color: #94a3b8;
      margin-top: 4px;
    }
    .print-btn {
      background: #f59e0b;
      color: #0f172a;
      border: none;
      border-radius: 8px;
      padding: 8px 14px;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
    }
    .round-section {
      margin-bottom: 22px;
      page-break-inside: avoid;
    }
    .round-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      background: #1e293b;
      color: #ffffff;
      padding: 8px 12px;
      border-radius: 8px 8px 0 0;
    }
    .round-header h2 {
      margin: 0;
      font-size: 13px;
      letter-spacing: 0.05em;
      text-transform: uppercase;
    }
    .round-header span {
      font-size: 11px;
      color: #cbd5e1;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      border: 1px solid #e2e8f0;
      border-top: none;
      font-size: 12px;
    }
    th {
      background: #f1f5f9;
      color: #334155;
      text-align: left;
      padding: 8px 10px;
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      border-bottom: 1px solid #cbd5e1;
    }
    td {
      padding: 9px 10px;
      border-bottom: 1px solid #e2e8f0;
      vertical-align: middle;
    }
    tr:nth-child(even) td { background: #f8fafc; }
    tr.row-highlight td { background: #fef3c7 !important; }
    .mono { font-variant-numeric: tabular-nums; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11.5px; }
    .center { text-align: center; }
    .board { font-weight: 700; color: #b45309; }
    .matchup { font-weight: 600; color: #0f172a; }
    .vs { color: #64748b; font-weight: 400; margin: 0 5px; font-size: 11px; }
    .winner { color: #047857; font-weight: 700; }
    .notes { font-size: 11px; color: #64748b; margin-top: 2px; }
    .status-final { color: #047857; font-weight: 700; }
    .status-live { color: #e11d48; font-weight: 700; }
    .status-scheduled { color: #475569; }
    .empty { padding: 32px; text-align: center; color: #64748b; }
    .footer {
      margin-top: 16px;
      padding-top: 12px;
      border-top: 1px solid #e2e8f0;
      display: flex;
      justify-content: space-between;
      font-size: 11px;
      color: #64748b;
    }
    @media print {
      body { background: #ffffff; padding: 0; }
      .sheet { border: none; padding: 0; max-width: none; }
      .print-btn { display: none; }
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="header">
      <div>
        <div class="eyebrow">CarromHero · Official Fixture Sheet</div>
        <h1>${escapeHtml(tournament.name)}</h1>
        <div class="meta">${escapeHtml(tournament.venue)}, ${escapeHtml(tournament.city)} · ${escapeHtml(tournament.startDate)} to ${escapeHtml(tournament.endDate)} · ${escapeHtml(tournament.rulebookVersion)}</div>
        <div class="meta-sub">
          ${categoryFilter && categoryFilter !== 'all' ? `Event: ${escapeHtml(categoryFilter)}` : 'All Categories'}
          · ${onlyMyMatches && playerHighlightName ? `Player: ${escapeHtml(playerHighlightName)}` : `${matches.length} Matches`}
          ${tournament.winnerName ? ` · Champion: ${escapeHtml(tournament.winnerName)}` : ''}
        </div>
      </div>
      <button class="print-btn" onclick="window.print()">Print / Save PDF</button>
    </div>
    ${sectionsHtml}
    <div class="footer">
      <span>Official Tournament Fixture · CarromHero</span>
      <span>Generated: ${escapeHtml(generatedStamp)}</span>
    </div>
  </div>
</body>
</html>`;
}

/**
 * Downloads a self-contained offline-readable HTML fixture sheet.
 */
export function downloadFixtureHtml(options: FixtureExportOptions): void {
  const html = buildPrintableFixtureHtml(options);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8;' });
  triggerBlobDownload(blob, `${buildBaseFilename(options)}.html`);
}

/**
 * Prints the fixture cleanly using a hidden iframe (avoids window.open popup blocks).
 */
export function printFixtureSheet(options: FixtureExportOptions): void {
  const html = buildPrintableFixtureHtml(options);
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);

  const cleanup = () => {
    setTimeout(() => {
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
    }, 1000);
  };

  iframe.onload = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } catch {
      // Fallback: download HTML if print is restricted in sandbox
      downloadFixtureHtml(options);
    } finally {
      cleanup();
    }
  };

  iframe.srcdoc = html;
}
