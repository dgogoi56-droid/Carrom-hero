import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  QrCode,
  Download,
  Printer,
  Copy,
  Check,
  FileText,
  Image as ImageIcon,
  Layers
} from 'lucide-react';
import { CarromMatch, Tournament } from '../types';
import { formatMatchDateTime } from '../utils/fixtureEngine';
import { copyTextToClipboard, getTournamentShareUrl } from '../utils/shareLinks';
import {
  downloadAllBoardPostersPdf,
  downloadQrPng,
  downloadQrPosterPdf,
  generateQrDataUrl,
  printQrPoster
} from '../utils/qrPosterExport';

interface QrPosterModalProps {
  tournament: Tournament;
  matches: CarromMatch[];
  isOpen: boolean;
  onClose: () => void;
}

export const QrPosterModal: React.FC<QrPosterModalProps> = ({
  tournament,
  matches,
  isOpen,
  onClose
}) => {
  const tournamentMatches = useMemo(
    () =>
      matches
        .filter((m) => m.tournamentId === tournament.id)
        .sort((a, b) => a.roundIndex - b.roundIndex || a.matchNumber - b.matchNumber),
    [matches, tournament.id]
  );

  const boardNumbers = useMemo(() => {
    const set = new Set<number>();
    tournamentMatches.forEach((m) => {
      if (m.boardNumber && m.boardNumber > 0) set.add(m.boardNumber);
    });
    if (set.size === 0) {
      return [1, 2, 3, 4];
    }
    return Array.from(set).sort((a, b) => a - b);
  }, [tournamentMatches]);

  const [selectedBoard, setSelectedBoard] = useState<'all' | number>('all');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  const activeBoardNum = selectedBoard === 'all' ? undefined : selectedBoard;
  const targetUrl = useMemo(
    () => getTournamentShareUrl(tournament.id, undefined, activeBoardNum),
    [tournament.id, activeBoardNum]
  );

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    generateQrDataUrl(targetUrl, 400)
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isOpen, targetUrl]);

  if (!isOpen) return null;

  const previewMatches = (
    activeBoardNum
      ? tournamentMatches.filter((m) => (m.boardNumber || 1) === activeBoardNum)
      : tournamentMatches
  )
    .filter((m) => m.status !== 'completed')
    .slice(0, 5);

  const handleDownloadSinglePdf = async () => {
    setIsExporting(true);
    try {
      await downloadQrPosterPdf({
        tournament,
        matches: tournamentMatches,
        boardNumber: activeBoardNum
      });
    } finally {
      setIsExporting(false);
    }
  };

  const handleDownloadPackPdf = async () => {
    setIsExporting(true);
    try {
      await downloadAllBoardPostersPdf(tournament, tournamentMatches, boardNumbers);
    } finally {
      setIsExporting(false);
    }
  };

  const handleDownloadPng = async () => {
    await downloadQrPng(tournament, activeBoardNum);
  };

  const handlePrint = async () => {
    await printQrPoster({
      tournament,
      matches: tournamentMatches,
      boardNumber: activeBoardNum
    });
  };

  const handleCopyUrl = async () => {
    const ok = await copyTextToClipboard(targetUrl);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <div className="bg-[#12151C] border border-white/10 rounded-2xl max-w-4xl w-full p-4 sm:p-6 text-slate-100 shadow-2xl my-auto max-h-[94dvh] flex flex-col">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-4 border-b border-white/[0.08]">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-400">
              <QrCode className="w-4 h-4" />
              QR Code Fixture &amp; Board Posters
            </div>
            <h3 className="text-base sm:text-lg font-semibold text-white truncate mt-0.5">
              {tournament.name}
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Print and place at the venue entrance or beside each carrom table so players can scan for live fixtures and board schedules.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors shrink-0"
            aria-label="Close QR poster studio"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Main 2-Column Content */}
        <div className="flex-1 overflow-y-auto pt-4 grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left Controls */}
          <div className="lg:col-span-5 space-y-4">
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-300">
                Select Poster Target
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedBoard('all')}
                  className={`col-span-2 px-3 py-2 rounded-lg border text-xs font-semibold text-left transition-colors ${
                    selectedBoard === 'all'
                      ? 'bg-amber-500 text-slate-950 border-amber-400'
                      : 'bg-[#0B0D11] text-slate-200 border-white/[0.08] hover:border-white/20'
                  }`}
                >
                  Main Entrance · Full Fixture &amp; Draw
                </button>
                {boardNumbers.map((num) => {
                  const count = tournamentMatches.filter((m) => (m.boardNumber || 1) === num).length;
                  return (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setSelectedBoard(num)}
                      className={`px-3 py-2 rounded-lg border text-xs font-medium text-left transition-colors flex items-center justify-between ${
                        selectedBoard === num
                          ? 'bg-amber-500 text-slate-950 border-amber-400 font-semibold'
                          : 'bg-[#0B0D11] text-slate-300 border-white/[0.08] hover:border-white/20'
                      }`}
                    >
                      <span>Board #{num}</span>
                      <span className="text-[11px] opacity-75 tabular-nums">{count}M</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Target URL Box */}
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-400">
                Destination Link Encoded in QR
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  readOnly
                  value={targetUrl}
                  className="flex-1 min-w-0 bg-[#0B0D11] border border-white/[0.08] rounded-lg px-2.5 py-2 text-[11px] font-mono text-slate-300 truncate"
                />
                <button
                  type="button"
                  onClick={handleCopyUrl}
                  className="px-3 py-2 rounded-lg border border-white/[0.1] hover:border-white/25 bg-[#161B24] text-xs font-medium text-slate-200 inline-flex items-center gap-1.5 shrink-0 transition-colors"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>

            {/* Export Actions */}
            <div className="space-y-2 pt-2 border-t border-white/[0.08]">
              <button
                type="button"
                disabled={isExporting}
                onClick={handleDownloadSinglePdf}
                className="w-full px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <FileText className="w-4 h-4" />
                {isExporting
                  ? 'Preparing PDF...'
                  : activeBoardNum
                  ? `Download Board #${activeBoardNum} Poster (PDF)`
                  : 'Download Fixture Poster (PDF)'}
              </button>

              <button
                type="button"
                disabled={isExporting}
                onClick={handleDownloadPackPdf}
                className="w-full px-4 py-2.5 rounded-lg border border-amber-500/35 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 font-semibold text-xs transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <Layers className="w-4 h-4" />
                Download All Posters Pack (Main + {boardNumbers.length} Boards PDF)
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleDownloadPng}
                  className="px-3 py-2 rounded-lg border border-white/[0.1] hover:border-white/25 bg-[#161B24] text-slate-200 font-medium text-xs transition-colors flex items-center justify-center gap-1.5"
                >
                  <ImageIcon className="w-3.5 h-3.5 text-slate-400" />
                  QR Image (.png)
                </button>
                <button
                  type="button"
                  onClick={handlePrint}
                  className="px-3 py-2 rounded-lg border border-white/[0.1] hover:border-white/25 bg-[#161B24] text-slate-200 font-medium text-xs transition-colors flex items-center justify-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5 text-slate-400" />
                  Print Poster
                </button>
              </div>
            </div>
          </div>

          {/* Right Live Printable Poster Preview */}
          <div className="lg:col-span-7 flex flex-col items-center justify-start">
            <div className="w-full max-w-md bg-white text-slate-900 rounded-xl border border-slate-200 p-5 shadow-xl space-y-4">
              {/* Poster Header */}
              <div className="bg-slate-900 text-white rounded-lg p-4 text-center space-y-1">
                <div className="text-[10px] font-bold uppercase tracking-widest text-amber-400">
                  {activeBoardNum ? 'CARROMHERO · OFFICIAL BOARD POSTER' : 'CARROMHERO · OFFICIAL FIXTURE & LIVE DRAW'}
                </div>
                <div className="text-base sm:text-lg font-bold leading-snug">
                  {tournament.name}
                </div>
                <div className="text-[11px] text-slate-300">
                  {tournament.venue}, {tournament.city} · {tournament.startDate} to {tournament.endDate}
                </div>
                {activeBoardNum && (
                  <div className="pt-1.5">
                    <span className="inline-block px-4 py-1 rounded-md bg-amber-500 text-slate-950 font-extrabold text-sm tracking-wide">
                      BOARD #{activeBoardNum}
                    </span>
                  </div>
                )}
              </div>

              {/* QR Image */}
              <div className="flex flex-col items-center text-center space-y-2">
                <div className="p-3 rounded-xl border-2 border-slate-900 bg-white inline-block">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt={activeBoardNum ? `Board ${activeBoardNum} QR code` : 'Tournament fixture QR code'}
                      className="w-44 h-44 sm:w-48 sm:h-48 block"
                    />
                  ) : (
                    <div className="w-44 h-44 sm:w-48 sm:h-48 flex items-center justify-center text-xs text-slate-400">
                      Generating QR...
                    </div>
                  )}
                </div>
                <div className="text-sm font-bold text-slate-900">
                  {activeBoardNum
                    ? `Scan for Board #${activeBoardNum} Schedule & Live Score`
                    : 'Scan to Read Fixtures & Match Timings'}
                </div>
                <p className="text-[11px] text-slate-500 max-w-xs">
                  {activeBoardNum
                    ? 'Point your camera at the QR code to view upcoming matches assigned to this board.'
                    : 'Point your camera at the QR code to find your board, check live scores, or download the fixture PDF.'}
                </p>
              </div>

              {/* Upcoming Matches Preview */}
              {previewMatches.length > 0 && (
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    {activeBoardNum ? `Upcoming on Board #${activeBoardNum}` : 'Upcoming Fixtures Preview'}
                  </div>
                  <div className="divide-y divide-slate-200/80 text-[11px]">
                    {previewMatches.map((m) => (
                      <div key={m.id} className="py-1.5 flex items-center justify-between gap-2">
                        <div className="min-w-0 truncate">
                          <span className="font-bold text-amber-700 mr-1.5">B#{m.boardNumber || 1}</span>
                          <span className="font-semibold text-slate-900">
                            {m.playerAName} vs {m.playerBName}
                          </span>
                        </div>
                        <span className="text-[10px] font-mono text-slate-500 shrink-0 tabular-nums">
                          {formatMatchDateTime(m.scheduledTime)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-[10px] text-slate-500">
                <span>Rulebook: {tournament.rulebookVersion}</span>
                <span className="inline-flex items-center gap-1 font-medium text-slate-600">
                  <Download className="w-3 h-3" />
                  Print-ready A4
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
