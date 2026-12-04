import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Trophy,
  Calendar,
  MapPin,
  Clock,
  Sparkles,
  CheckCircle2,
  Play,
  Users,
  Bell,
  ClipboardCheck,
  Award,
  ArrowRight,
  SlidersHorizontal,
  Link2,
  Check,
  Pencil,
  HardDriveDownload,
  Download,
  FileText,
  FileSpreadsheet,
  Printer,
  Search,
  ChevronDown,
  TableProperties,
  QrCode,
  Flag,
  UserCheck,
  UserX
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { CarromMatch, Tournament, TournamentCategory, TournamentRegistration } from '../types';
import { useAuth } from '../context/AuthContext';
import { CarromDbService } from '../firebase/db';
import { formatMatchDateTime, getRoundLabelByIndex } from '../utils/fixtureEngine';
import { copyTextToClipboard, getTournamentShareUrl } from '../utils/shareLinks';
import { useOfflineStatus } from '../utils/offlineStorage';
import {
  downloadFixtureCsv,
  downloadFixtureHtml,
  downloadFixturePdf,
  printFixtureSheet
} from '../utils/fixtureExport';
import { TournamentBracket } from './TournamentBracket';
import { QrPosterModal } from './QrPosterModal';

interface TournamentDrawModalProps {
  tournament: Tournament;
  matches: CarromMatch[];
  isOpen: boolean;
  initialCategory?: string | null;
  initialBoard?: number | null;
  onClose: () => void;
  onSelectMatch: (match: CarromMatch) => void;
  canManage?: boolean;
  onOpenFixtureGenerator?: (tournament: Tournament) => void;
  onOpenFixtureModifier?: (tournament: Tournament, matchId?: string) => void;
  onViewPlayers?: (tournament: Tournament) => void;
}

export const TournamentDrawModal: React.FC<TournamentDrawModalProps> = ({
  tournament,
  matches,
  isOpen,
  initialCategory,
  initialBoard,
  onClose,
  onSelectMatch,
  canManage,
  onOpenFixtureGenerator,
  onOpenFixtureModifier,
  onViewPlayers
}) => {
  const { currentUser } = useAuth();
  const { savedTournamentIds } = useOfflineStatus();
  const isSavedOffline = savedTournamentIds.includes(tournament.id);
  const [viewMode, setViewMode] = useState<'schedule' | 'sheet' | 'bracket'>('schedule');
  const [selectedCategory, setSelectedCategory] = useState<TournamentCategory | 'all'>('all');
  const [selectedBoard, setSelectedBoard] = useState<number | null>(null);
  const [playerSearch, setPlayerSearch] = useState('');
  const [onlyMyMatches, setOnlyMyMatches] = useState(false);
  const [downloadMenuOpen, setDownloadMenuOpen] = useState(false);
  const [downloadFeedback, setDownloadFeedback] = useState<string | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);
  const [showQrPoster, setShowQrPoster] = useState(false);
  const [registrations, setRegistrations] = useState<TournamentRegistration[]>([]);

  // Inline result entry & score correction state
  const [editingMatchId, setEditingMatchId] = useState<string | null>(null);
  const [resultScoreA, setResultScoreA] = useState<number>(25);
  const [resultScoreB, setResultScoreB] = useState<number>(12);
  const [resultBoardsA, setResultBoardsA] = useState<number>(2);
  const [resultBoardsB, setResultBoardsB] = useState<number>(0);
  const [winnerSide, setWinnerSide] = useState<'playerA' | 'playerB'>('playerA');
  const [resultNotes, setResultNotes] = useState<string>('');
  const [isSavingResult, setIsSavingResult] = useState(false);
  const [advancementBanner, setAdvancementBanner] = useState<string | null>(null);
  const [resultError, setResultError] = useState<string | null>(null);

  // Inline walkover (W/O) state
  const [walkoverMatchId, setWalkoverMatchId] = useState<string | null>(null);
  const [walkoverWinnerSide, setWalkoverWinnerSide] = useState<'playerA' | 'playerB'>('playerA');
  const [walkoverReason, setWalkoverReason] = useState<string>('No-show (15 min grace)');

  useEffect(() => {
    if (!isOpen) return;
    setEditingMatchId(null);
    setWalkoverMatchId(null);
    setAdvancementBanner(null);
    setResultError(null);
    setLinkCopied(false);
    setPlayerSearch('');
    setOnlyMyMatches(false);
    setDownloadMenuOpen(false);
    setDownloadFeedback(null);
    setShowQrPoster(false);
    setSelectedBoard(initialBoard && initialBoard > 0 ? initialBoard : null);
    if (
      initialCategory &&
      tournament.categories.includes(initialCategory as TournamentCategory)
    ) {
      setSelectedCategory(initialCategory as TournamentCategory);
    } else {
      setSelectedCategory('all');
    }
  }, [isOpen, tournament.id, initialCategory, initialBoard]);

  useEffect(() => {
    if (!isOpen) return;
    const unsub = CarromDbService.subscribeRegistrations(tournament.id, (regs) => {
      setRegistrations(regs);
    });
    return () => unsub();
  }, [isOpen, tournament.id]);

  const tournamentMatches = useMemo(
    () =>
      matches
        .filter((m) => m.tournamentId === tournament.id)
        .sort((a, b) => a.roundIndex - b.roundIndex || a.matchNumber - b.matchNumber),
    [matches, tournament.id]
  );

  const availableCategories = useMemo(() => {
    const cats = Array.from(new Set(tournamentMatches.map((m) => m.category)));
    return cats.length > 0 ? cats : tournament.categories;
  }, [tournamentMatches, tournament.categories]);

  const myMatchCount = useMemo(() => {
    if (!currentUser) return 0;
    const name = currentUser.displayName.trim().toLowerCase();
    return tournamentMatches.filter(
      (m) =>
        m.playerAId === currentUser.uid ||
        m.playerBId === currentUser.uid ||
        m.playerAName.trim().toLowerCase() === name ||
        m.playerBName.trim().toLowerCase() === name
    ).length;
  }, [tournamentMatches, currentUser]);

  const filteredMatches = useMemo(() => {
    const query = playerSearch.trim().toLowerCase();
    const myName = currentUser?.displayName.trim().toLowerCase() || '';

    return tournamentMatches.filter((m) => {
      if (selectedCategory !== 'all' && m.category !== selectedCategory) return false;
      if (selectedBoard !== null && (m.boardNumber || 1) !== selectedBoard) return false;

      if (onlyMyMatches && currentUser) {
        const involved =
          m.playerAId === currentUser.uid ||
          m.playerBId === currentUser.uid ||
          m.playerAName.trim().toLowerCase() === myName ||
          m.playerBName.trim().toLowerCase() === myName;
        if (!involved) return false;
      }

      if (query) {
        const haystack = [
          m.playerAName,
          m.playerBName,
          m.roundName,
          m.category,
          `board ${m.boardNumber}`,
          `#${m.boardNumber}`,
          `match ${m.matchNumber}`,
          m.refereeName || ''
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(query)) return false;
      }

      return true;
    });
  }, [tournamentMatches, selectedCategory, selectedBoard, onlyMyMatches, playerSearch, currentUser]);

  // Detect any completed knockout round that still needs next-round generation
  const readyToAdvanceRound = useMemo(() => {
    const grouped = new Map<string, { category: TournamentCategory; roundIndex: number; matches: CarromMatch[] }>();
    tournamentMatches.forEach((m) => {
      if (m.roundName?.startsWith('League Round')) return;
      const key = `${m.category}::${m.roundIndex}`;
      if (!grouped.has(key)) {
        grouped.set(key, { category: m.category, roundIndex: m.roundIndex, matches: [] });
      }
      grouped.get(key)!.matches.push(m);
    });

    for (const group of grouped.values()) {
      if (group.matches.length < 2) continue;
      const allDone = group.matches.every((m) => m.status === 'completed' && (m.winnerId || m.winnerName));
      const hasLaterRound = tournamentMatches.some(
        (m) => m.category === group.category && m.roundIndex > group.roundIndex
      );
      if (allDone && !hasLaterRound) {
        return group;
      }
    }
    return null;
  }, [tournamentMatches]);

  // Group filtered matches by round for clear progression display
  const roundGroups = useMemo(() => {
    const groups = new Map<number, CarromMatch[]>();
    filteredMatches.forEach((m) => {
      if (!groups.has(m.roundIndex)) {
        groups.set(m.roundIndex, []);
      }
      groups.get(m.roundIndex)!.push(m);
    });
    return Array.from(groups.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([roundIndex, list]) => {
        const sortedList = list.sort((a, b) => a.matchNumber - b.matchNumber);
        return {
          roundIndex,
          title: getRoundLabelByIndex(roundIndex, sortedList[0]?.roundName),
          isLeagueRound: Boolean(sortedList[0]?.roundName?.startsWith('League Round')),
          matches: sortedList
        };
      });
  }, [filteredMatches]);

  if (!isOpen) return null;

  const triggerFixtureExport = (format: 'pdf' | 'csv' | 'html' | 'print') => {
    const exportMatches = filteredMatches.length > 0 ? filteredMatches : tournamentMatches;
    const opts = {
      tournament,
      matches: exportMatches,
      categoryFilter: selectedCategory,
      playerHighlightName: currentUser?.displayName,
      onlyMyMatches
    };
    if (format === 'pdf') {
      downloadFixturePdf(opts);
      setDownloadFeedback('PDF downloaded');
    } else if (format === 'csv') {
      downloadFixtureCsv(opts);
      setDownloadFeedback('CSV downloaded');
    } else if (format === 'html') {
      downloadFixtureHtml(opts);
      setDownloadFeedback('HTML sheet downloaded');
    } else {
      printFixtureSheet(opts);
      setDownloadFeedback('Print dialog opened');
    }
    setDownloadMenuOpen(false);
    setTimeout(() => setDownloadFeedback(null), 2600);
  };

  const isPlayerInMatch = (m: CarromMatch) => {
    if (!currentUser) return false;
    const name = currentUser.displayName.trim().toLowerCase();
    return (
      m.playerAId === currentUser.uid ||
      m.playerBId === currentUser.uid ||
      m.playerAName.trim().toLowerCase() === name ||
      m.playerBName.trim().toLowerCase() === name
    );
  };

  const getPlayerCheckInStatus = (
    playerId: string,
    playerName: string,
    category: TournamentCategory
  ): 'checked_in' | 'not_checked_in' | 'unknown' => {
    if (!playerName || playerId.startsWith('bye-')) return 'unknown';
    const normalized = playerName.trim().toLowerCase();
    const matchReg = registrations.find(
      (r) =>
        r.status !== 'rejected' &&
        (r.category === category || registrations.length > 0) &&
        (r.playerId === playerId || r.playerName.trim().toLowerCase() === normalized)
    );
    if (!matchReg) return 'unknown';
    return matchReg.checkedIn ? 'checked_in' : 'not_checked_in';
  };

  const openWalkoverPanel = (m: CarromMatch, e: React.MouseEvent) => {
    e.stopPropagation();
    setResultError(null);
    setEditingMatchId(null);
    setWalkoverMatchId(m.id);
    const statusA = getPlayerCheckInStatus(m.playerAId, m.playerAName, m.category);
    const statusB = getPlayerCheckInStatus(m.playerBId, m.playerBName, m.category);
    if (statusB === 'checked_in' && statusA !== 'checked_in') {
      setWalkoverWinnerSide('playerB');
    } else {
      setWalkoverWinnerSide('playerA');
    }
    setWalkoverReason('No-show (15 min grace)');
  };

  const handleConfirmWalkover = async (m: CarromMatch, e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsSavingResult(true);
    setResultError(null);
    try {
      const outcome = await CarromDbService.markMatchWalkover({
        match: m,
        tournament,
        winnerSide: walkoverWinnerSide,
        reason: walkoverReason.trim() || 'No-show (15 min grace)'
      });
      setWalkoverMatchId(null);
      const winnerName = walkoverWinnerSide === 'playerA' ? m.playerAName : m.playerBName;
      if (outcome.championName) {
        setAdvancementBanner(
          `Walkover (W/O) recorded — ${outcome.championName} crowned Champion of ${tournament.name}!`
        );
        confetti({ particleCount: 90, spread: 75, origin: { y: 0.6 } });
      } else if (outcome.nextRoundGenerated) {
        setAdvancementBanner(
          `Walkover (W/O) awarded to ${winnerName}. ${outcome.nextRoundLabel} (${outcome.nextMatchesCount} ${
            outcome.nextMatchesCount === 1 ? 'match' : 'matches'
          }) generated automatically & players notified.`
        );
        confetti({ particleCount: 55, spread: 60, origin: { y: 0.6 } });
      } else {
        setAdvancementBanner(
          `Walkover (W/O) awarded to ${winnerName} (25–0). Both players notified.`
        );
      }
    } catch (err) {
      setResultError(err instanceof Error ? err.message : 'Unable to record walkover.');
    } finally {
      setIsSavingResult(false);
    }
  };

  const openResultEditor = (m: CarromMatch, e: React.MouseEvent) => {
    e.stopPropagation();
    setResultError(null);
    setWalkoverMatchId(null);
    setEditingMatchId(m.id);
    const defaultA = m.scoreA > 0 || m.scoreB > 0 ? m.scoreA : 25;
    const defaultB = m.scoreA > 0 || m.scoreB > 0 ? m.scoreB : 12;
    setResultScoreA(defaultA);
    setResultScoreB(defaultB);
    const winningSide: 'playerA' | 'playerB' = defaultA >= defaultB ? 'playerA' : 'playerB';
    setWinnerSide(winningSide);
    setResultBoardsA(winningSide === 'playerA' ? Math.max(2, m.boardsWonA || 2) : m.boardsWonA || 0);
    setResultBoardsB(winningSide === 'playerB' ? Math.max(2, m.boardsWonB || 2) : m.boardsWonB || 0);
    setResultNotes(m.refereeNotes || '');
  };

  const handleSaveMatchResult = async (m: CarromMatch, e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsSavingResult(true);
    setResultError(null);

    try {
      const outcome = await CarromDbService.recordMatchResultAndAdvance({
        match: m,
        tournament,
        scoreA: Number(resultScoreA) || 0,
        scoreB: Number(resultScoreB) || 0,
        boardsWonA: Number(resultBoardsA) || 0,
        boardsWonB: Number(resultBoardsB) || 0,
        winnerSide,
        refereeNotes: resultNotes.trim() || undefined
      });

      setEditingMatchId(null);

      if (outcome.championName) {
        setAdvancementBanner(
          `Grand Final complete! ${outcome.championName} crowned Champion of ${tournament.name}!`
        );
        confetti({ particleCount: 90, spread: 75, origin: { y: 0.6 } });
      } else if (outcome.nextRoundGenerated) {
        setAdvancementBanner(
          `Result saved! ${outcome.nextRoundLabel} (${outcome.nextMatchesCount} ${
            outcome.nextMatchesCount === 1 ? 'match' : 'matches'
          }) generated automatically & advancing players notified.`
        );
        confetti({ particleCount: 55, spread: 60, origin: { y: 0.6 } });
      } else {
        const winnerName = winnerSide === 'playerA' ? m.playerAName : m.playerBName;
        setAdvancementBanner(
          `Result saved (${winnerName} wins ${resultScoreA}–${resultScoreB}). Complete remaining matches in ${getRoundLabelByIndex(
            m.roundIndex
          )} to auto-generate the next round.`
        );
      }
    } catch (err) {
      setResultError(err instanceof Error ? err.message : 'Unable to save match result.');
    } finally {
      setIsSavingResult(false);
    }
  };

  const handleManualAdvanceNextRound = async (
    category: TournamentCategory,
    roundIndex: number
  ) => {
    setIsSavingResult(true);
    setResultError(null);
    try {
      const outcome = await CarromDbService.advanceRoundIfReady(
        tournament.id,
        category,
        roundIndex,
        tournament
      );
      if (outcome.nextRoundGenerated) {
        setAdvancementBanner(
          `${outcome.nextRoundLabel} (${outcome.nextMatchesCount} ${
            outcome.nextMatchesCount === 1 ? 'match' : 'matches'
          }) generated & published for all users!`
        );
        confetti({ particleCount: 55, spread: 60, origin: { y: 0.6 } });
      }
    } catch (err) {
      setResultError(err instanceof Error ? err.message : 'Unable to advance to next round.');
    } finally {
      setIsSavingResult(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <div className="bg-[#12151C] border border-white/10 rounded-2xl max-w-4xl w-full p-4 sm:p-6 text-slate-100 shadow-2xl my-auto max-h-[94dvh] flex flex-col">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 sm:gap-4 pb-3 sm:pb-4 border-b border-white/[0.08]">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-400">
                <Trophy className="w-3.5 h-3.5" />
                Official Tournament Draw
              </span>
              {tournamentMatches.length > 0 && (
                <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                  Published · {tournamentMatches.length} {tournamentMatches.length === 1 ? 'Match' : 'Matches'}
                </span>
              )}
              {tournament.winnerName && (
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-amber-500 text-slate-950 inline-flex items-center gap-1">
                  <Award className="w-3 h-3" />
                  Champion: {tournament.winnerName}
                </span>
              )}
            </div>
            <h3 className="font-bold text-base sm:text-xl text-white truncate">
              {tournament.name}
            </h3>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-400">
              <span className="flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-slate-500" />
                {tournament.venue}, {tournament.city}
              </span>
              <span>·</span>
              <span className="flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-slate-500" />
                {tournament.startDate} to {tournament.endDate}
              </span>
              <span>·</span>
              <span className="font-mono text-slate-300">{tournament.rulebookVersion}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors shrink-0"
            aria-label="Close tournament draw"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Controls Bar */}
        <div className="py-3 border-b border-white/[0.06] flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
          <div className="w-full sm:w-auto flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                selectedCategory === 'all'
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-[#181C25] text-slate-300 hover:bg-[#202531] border border-white/[0.06]'
              }`}
            >
              All Events ({tournamentMatches.length})
            </button>
            {availableCategories.map((cat) => {
              const count = tournamentMatches.filter((m) => m.category === cat).length;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    selectedCategory === cat
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-[#181C25] text-slate-300 hover:bg-[#202531] border border-white/[0.06]'
                  }`}
                >
                  {cat} {count > 0 ? `(${count})` : ''}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            {tournamentMatches.length > 0 && (
              <div className="flex items-center p-1 rounded-lg bg-[#0B0D11] border border-white/[0.08] text-xs">
                <button
                  type="button"
                  onClick={() => setViewMode('schedule')}
                  className={`px-2.5 py-1 rounded-md font-semibold transition-colors whitespace-nowrap ${
                    viewMode === 'schedule' ? 'bg-white/10 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Cards
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('sheet')}
                  className={`px-2.5 py-1 rounded-md font-semibold transition-colors whitespace-nowrap inline-flex items-center gap-1 ${
                    viewMode === 'sheet' ? 'bg-white/10 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <TableProperties className="w-3 h-3" />
                  Fixture Sheet
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('bracket')}
                  className={`px-2.5 py-1 rounded-md font-semibold transition-colors whitespace-nowrap ${
                    viewMode === 'bracket' ? 'bg-white/10 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Bracket
                </button>
              </div>
            )}

            {tournamentMatches.length > 0 && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setDownloadMenuOpen((prev) => !prev)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                    downloadFeedback
                      ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                      : 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-500/40 text-amber-300'
                  }`}
                  title="Download or print official fixture"
                >
                  {downloadFeedback ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  <span>{downloadFeedback || 'Download Fixture'}</span>
                  <ChevronDown className="w-3 h-3 opacity-80" />
                </button>

                {downloadMenuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-10"
                      onClick={() => setDownloadMenuOpen(false)}
                    />
                    <div className="absolute right-0 mt-1.5 w-56 rounded-xl bg-[#161B24] border border-white/15 shadow-2xl p-1.5 z-20 space-y-0.5">
                      <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Export {onlyMyMatches ? 'My Matches' : `${filteredMatches.length} Matches`}
                      </div>
                      <button
                        type="button"
                        onClick={() => triggerFixtureExport('pdf')}
                        className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-white/[0.07] text-xs text-slate-100 flex items-center gap-2.5 transition-colors"
                      >
                        <FileText className="w-4 h-4 text-rose-400 shrink-0" />
                        <div className="min-w-0">
                          <div className="font-semibold">Download PDF (.pdf)</div>
                          <div className="text-[10px] text-slate-400">Official printable A4 sheet</div>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => triggerFixtureExport('csv')}
                        className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-white/[0.07] text-xs text-slate-100 flex items-center gap-2.5 transition-colors"
                      >
                        <FileSpreadsheet className="w-4 h-4 text-emerald-400 shrink-0" />
                        <div className="min-w-0">
                          <div className="font-semibold">Download CSV (.csv)</div>
                          <div className="text-[10px] text-slate-400">Excel &amp; Google Sheets</div>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => triggerFixtureExport('html')}
                        className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-white/[0.07] text-xs text-slate-100 flex items-center gap-2.5 transition-colors"
                      >
                        <Download className="w-4 h-4 text-sky-400 shrink-0" />
                        <div className="min-w-0">
                          <div className="font-semibold">Offline Sheet (.html)</div>
                          <div className="text-[10px] text-slate-400">Open on any phone offline</div>
                        </div>
                      </button>
                      <div className="border-t border-white/[0.08] my-1" />
                      <button
                        type="button"
                        onClick={() => triggerFixtureExport('print')}
                        className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-white/[0.07] text-xs text-slate-100 flex items-center gap-2.5 transition-colors"
                      >
                        <Printer className="w-4 h-4 text-amber-400 shrink-0" />
                        <div className="min-w-0">
                          <div className="font-semibold">Print Fixture</div>
                          <div className="text-[10px] text-slate-400">Clean print layout</div>
                        </div>
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowQrPoster(true)}
              className="px-3 py-1.5 rounded-lg bg-[#181C25] hover:bg-[#202531] border border-white/[0.08] text-xs font-semibold text-slate-200 flex items-center gap-1.5 transition-colors whitespace-nowrap"
              title="Generate printable QR code posters for the venue & individual boards"
            >
              <QrCode className="w-3.5 h-3.5 text-amber-400" />
              QR Posters
            </button>

            <button
              type="button"
              onClick={async () => {
                const shareUrl = getTournamentShareUrl(
                  tournament.id,
                  selectedCategory === 'all' ? undefined : selectedCategory,
                  selectedBoard ?? undefined
                );
                const ok = await copyTextToClipboard(shareUrl);
                if (ok) {
                  setLinkCopied(true);
                  setTimeout(() => setLinkCopied(false), 2500);
                }
              }}
              className={`px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                linkCopied
                  ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                  : 'bg-[#181C25] hover:bg-[#202531] border-white/[0.08] text-slate-200'
              }`}
              title="Copy public fixture link accessible to everyone"
            >
              {linkCopied ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Link2 className="w-3.5 h-3.5 text-amber-400" />
              )}
              {linkCopied ? 'Link Copied' : 'Copy Link'}
            </button>

            <button
              type="button"
              onClick={() => {
                if (isSavedOffline) {
                  CarromDbService.removeTournamentFromOffline(tournament.id);
                } else {
                  CarromDbService.saveTournamentForOffline(tournament);
                }
              }}
              className={`px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                isSavedOffline
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                  : 'bg-[#181C25] hover:bg-[#202531] border-white/[0.08] text-slate-200'
              }`}
              title={
                isSavedOffline
                  ? 'Saved to localStorage for offline viewing (click to remove)'
                  : 'Save fixtures & tournament data to localStorage for offline viewing'
              }
            >
              {isSavedOffline ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <HardDriveDownload className="w-3.5 h-3.5 text-sky-400" />
              )}
              {isSavedOffline ? 'Saved Offline' : 'Save Offline'}
            </button>

            {onViewPlayers && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onViewPlayers(tournament);
                }}
                className="px-3 py-1.5 rounded-lg bg-[#181C25] hover:bg-[#202531] border border-white/[0.08] text-xs font-semibold text-slate-200 flex items-center gap-1.5"
              >
                <Users className="w-3.5 h-3.5 text-sky-400" />
                Players ({tournament.registeredCount || 0})
              </button>
            )}

            {canManage && onOpenFixtureModifier && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenFixtureModifier(tournament);
                }}
                className="px-3 py-1.5 rounded-lg bg-[#181C25] hover:bg-[#202531] border border-amber-500/30 text-xs font-semibold text-amber-300 flex items-center gap-1.5"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Modify Fixtures
              </button>
            )}

            {canManage && onOpenFixtureGenerator && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenFixtureGenerator(tournament);
                }}
                className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {tournamentMatches.length > 0 ? 'New Draw' : 'Generate Fixtures'}
              </button>
            )}
          </div>
        </div>

        {/* Player Search & Quick Filter Bar */}
        {tournamentMatches.length > 0 && (
          <div className="pt-3 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={playerSearch}
                onChange={(e) => setPlayerSearch(e.target.value)}
                placeholder="Find your name, opponent, round, or board #..."
                className="w-full bg-[#0B0D11] border border-white/[0.08] focus:border-amber-500/50 rounded-lg pl-8 pr-8 py-1.5 text-xs text-slate-100 placeholder-slate-500 outline-none transition-colors"
              />
              {playerSearch && (
                <button
                  type="button"
                  onClick={() => setPlayerSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white text-xs"
                  aria-label="Clear search"
                >
                  ×
                </button>
              )}
            </div>

            {myMatchCount > 0 && (
              <button
                type="button"
                onClick={() => setOnlyMyMatches((prev) => !prev)}
                className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap inline-flex items-center justify-center gap-1.5 shrink-0 ${
                  onlyMyMatches
                    ? 'bg-amber-500 text-slate-950 border-amber-400'
                    : 'bg-[#0B0D11] text-slate-300 border-white/[0.08] hover:border-white/20'
                }`}
              >
                <Bell className="w-3.5 h-3.5" />
                My Matches ({myMatchCount})
              </button>
            )}
          </div>
        )}

        {/* Active Board QR Filter Banner */}
        {selectedBoard !== null && (
          <div className="mt-3 bg-amber-500/10 border border-amber-500/30 rounded-xl px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-amber-200">
              <QrCode className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                Showing <strong className="text-white">Board #{selectedBoard}</strong> fixtures ({filteredMatches.length}{' '}
                {filteredMatches.length === 1 ? 'match' : 'matches'})
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSelectedBoard(null)}
              className="px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/15 text-white font-semibold text-[11px] transition-colors"
            >
              Show All Boards
            </button>
          </div>
        )}

        {/* Status / Advancement Banners */}
        {advancementBanner && (
          <div className="mt-3 bg-emerald-950/40 border border-emerald-500/40 rounded-xl p-3 text-xs text-emerald-200 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{advancementBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setAdvancementBanner(null)}
              className="text-emerald-300 hover:text-white text-[11px] font-semibold shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {resultError && (
          <div className="mt-3 bg-rose-950/50 border border-rose-500/40 rounded-xl p-3 text-xs text-rose-200">
            {resultError}
          </div>
        )}

        {canManage && readyToAdvanceRound && (
          <div className="mt-3 bg-amber-500/10 border border-amber-400/40 rounded-xl p-3 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="text-amber-100">
              All {readyToAdvanceRound.matches.length} matches in{' '}
              <strong className="text-amber-300">
                {getRoundLabelByIndex(readyToAdvanceRound.roundIndex)} ({readyToAdvanceRound.category})
              </strong>{' '}
              are complete!
            </div>
            <button
              type="button"
              disabled={isSavingResult}
              onClick={() =>
                handleManualAdvanceNextRound(
                  readyToAdvanceRound.category,
                  readyToAdvanceRound.roundIndex
                )
              }
              className="px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 shrink-0 disabled:opacity-60"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Generate Next Round Fixtures
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto pt-4 space-y-5">
          {filteredMatches.length === 0 ? (
            <div className="bg-[#0B0D11] border border-white/[0.06] rounded-xl p-8 text-center space-y-3">
              <Trophy className="w-9 h-9 text-slate-600 mx-auto" />
              <div className="text-sm font-bold text-white">
                {tournamentMatches.length > 0
                  ? 'No matches match your filter'
                  : 'No fixtures published for this event yet'}
              </div>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                {tournamentMatches.length > 0
                  ? 'Try clearing your player search or switching back to All Events to read the complete fixture.'
                  : 'Once the tournament organiser adds registered players and publishes the draw, all scheduled matches, board numbers, and brackets will appear here for every user.'}
              </p>
              {tournamentMatches.length > 0 ? (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setPlayerSearch('');
                      setOnlyMyMatches(false);
                      setSelectedCategory('all');
                      setSelectedBoard(null);
                    }}
                    className="px-4 py-2 rounded-lg bg-[#181C25] hover:bg-[#202531] border border-white/10 text-slate-200 font-semibold text-xs"
                  >
                    Reset Filters
                  </button>
                </div>
              ) : (
                canManage &&
                onOpenFixtureGenerator && (
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenFixtureGenerator(tournament);
                      }}
                      className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5"
                    >
                      <Sparkles className="w-4 h-4" />
                      Generate &amp; Publish Fixtures Now
                    </button>
                  </div>
                )
              )}
            </div>
          ) : viewMode === 'bracket' ? (
            <div className="bg-[#0B0D11] border border-white/[0.06] rounded-xl p-2.5 sm:p-4">
              <TournamentBracket
                matches={filteredMatches}
                onSelectMatch={(m) => {
                  onClose();
                  onSelectMatch(m);
                }}
              />
            </div>
          ) : viewMode === 'sheet' ? (
            <div className="space-y-4">
              {/* Printable / Readable Official Fixture Sheet Header */}
              <div className="bg-[#0B0D11] border border-white/[0.08] rounded-xl p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-400">
                    Readable Fixture Sheet
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    Showing {filteredMatches.length}{' '}
                    {filteredMatches.length === 1 ? 'match' : 'matches'} across {roundGroups.length}{' '}
                    {roundGroups.length === 1 ? 'round' : 'rounds'}. Click any row to open the match scorecard.
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => triggerFixtureExport('pdf')}
                    className="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 transition-colors"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => triggerFixtureExport('csv')}
                    className="px-2.5 py-1.5 rounded-lg bg-[#181C25] hover:bg-[#202531] border border-white/10 text-slate-200 font-semibold text-xs inline-flex items-center gap-1.5 transition-colors"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                    CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => triggerFixtureExport('print')}
                    className="px-2.5 py-1.5 rounded-lg bg-[#181C25] hover:bg-[#202531] border border-white/10 text-slate-200 font-semibold text-xs inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Printer className="w-3.5 h-3.5 text-slate-300" />
                    Print
                  </button>
                </div>
              </div>

              {roundGroups.map((group) => {
                const completedInRound = group.matches.filter((m) => m.status === 'completed').length;
                return (
                  <div
                    key={group.roundIndex}
                    className="bg-[#0B0D11] border border-white/[0.08] rounded-xl overflow-hidden"
                  >
                    <div className="px-3.5 py-2.5 bg-[#151922] border-b border-white/[0.08] flex items-center justify-between gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-white">
                        {group.title}
                      </span>
                      <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                        {group.matches.length} {group.matches.length === 1 ? 'Match' : 'Matches'} · {completedInRound} Completed
                      </span>
                    </div>

                    {/* Desktop / Tablet Clean Fixture Table */}
                    <div className="hidden sm:block overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-white/[0.07] text-[10px] uppercase tracking-wider text-slate-400 bg-[#0F131A]">
                            <th className="py-2.5 px-3 font-semibold w-12">#</th>
                            <th className="py-2.5 px-3 font-semibold w-20">Board</th>
                            <th className="py-2.5 px-3 font-semibold w-40">Date &amp; Time</th>
                            <th className="py-2.5 px-3 font-semibold">Matchup</th>
                            <th className="py-2.5 px-3 font-semibold w-32">Category</th>
                            <th className="py-2.5 px-3 font-semibold text-right w-36">Status / Score</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.06]">
                          {group.matches.map((m, idx) => {
                            const isMine = isPlayerInMatch(m);
                            const isCompleted = m.status === 'completed';
                            const isLive = m.status === 'live';
                            const winnerIsA =
                              isCompleted &&
                              (m.winnerId === m.playerAId ||
                                (!!m.winnerName && m.winnerName === m.playerAName));
                            const winnerIsB =
                              isCompleted &&
                              (m.winnerId === m.playerBId ||
                                (!!m.winnerName && m.winnerName === m.playerBName));

                            return (
                              <tr
                                key={m.id}
                                onClick={() => {
                                  onClose();
                                  onSelectMatch(m);
                                }}
                                className={`cursor-pointer transition-colors ${
                                  isMine
                                    ? 'bg-amber-500/10 hover:bg-amber-500/15'
                                    : 'hover:bg-white/[0.03]'
                                }`}
                              >
                                <td className="py-2.5 px-3 font-mono text-slate-400 tabular-nums">
                                  {m.matchNumber || idx + 1}
                                </td>
                                <td className="py-2.5 px-3 font-mono font-bold text-amber-400 tabular-nums">
                                  #{m.boardNumber || 1}
                                </td>
                                <td className="py-2.5 px-3 font-mono text-slate-300 tabular-nums whitespace-nowrap">
                                  {formatMatchDateTime(m.scheduledTime)}
                                </td>
                                <td className="py-2.5 px-3">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span
                                      className={`font-semibold ${
                                        winnerIsA ? 'text-emerald-300' : 'text-white'
                                      }`}
                                    >
                                      {m.playerAName}
                                    </span>
                                    <span className="text-slate-500 text-[11px]">vs</span>
                                    <span
                                      className={`font-semibold ${
                                        winnerIsB ? 'text-emerald-300' : 'text-white'
                                      }`}
                                    >
                                      {m.playerBName}
                                    </span>
                                    {isMine && (
                                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500 text-slate-950">
                                        You
                                      </span>
                                    )}
                                  </div>
                                  {m.refereeNotes && (
                                    <div className="text-[11px] text-slate-500 mt-0.5 truncate max-w-md">
                                      {m.refereeNotes}
                                    </div>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 text-slate-400">{m.category}</td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                                  {isCompleted ? (
                                    <span className="text-emerald-400 font-bold">
                                      {m.isWalkover ? 'W/O' : 'Final'} {m.scoreA}–{m.scoreB}
                                    </span>
                                  ) : isLive ? (
                                    <span className="text-rose-400 font-bold">
                                      LIVE {m.scoreA}–{m.scoreB}
                                    </span>
                                  ) : (
                                    <span className="text-slate-400">Scheduled</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {/* Mobile Clean Readable Rows */}
                    <div className="sm:hidden divide-y divide-white/[0.06]">
                      {group.matches.map((m, idx) => {
                        const isMine = isPlayerInMatch(m);
                        const isCompleted = m.status === 'completed';
                        const isLive = m.status === 'live';

                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => {
                              onClose();
                              onSelectMatch(m);
                            }}
                            className={`w-full text-left p-3 space-y-1.5 transition-colors ${
                              isMine ? 'bg-amber-500/10' : 'hover:bg-white/[0.02]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <span className="font-mono text-amber-400 font-bold tabular-nums">
                                M{m.matchNumber || idx + 1} · Board #{m.boardNumber || 1}
                              </span>
                              <span className="font-mono text-slate-400 tabular-nums">
                                {formatMatchDateTime(m.scheduledTime)}
                              </span>
                            </div>
                            <div className="text-xs font-semibold text-white leading-snug">
                              {m.playerAName}{' '}
                              <span className="text-slate-500 font-normal">vs</span>{' '}
                              {m.playerBName}
                            </div>
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <span className="text-slate-400">{m.category}</span>
                              {isCompleted ? (
                                <span className="text-emerald-400 font-mono font-bold tabular-nums">
                                  {m.isWalkover ? 'W/O' : 'Final'} {m.scoreA}–{m.scoreB}
                                </span>
                              ) : isLive ? (
                                <span className="text-rose-400 font-mono font-bold tabular-nums">
                                  LIVE {m.scoreA}–{m.scoreB}
                                </span>
                              ) : (
                                <span className="text-slate-400">Scheduled</span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            roundGroups.map((group) => {
              const completedInRound = group.matches.filter((m) => m.status === 'completed').length;
              return (
                <div key={group.roundIndex} className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-white/[0.06] pb-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-white">
                        {group.title}
                      </span>
                      <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                        {completedInRound}/{group.matches.length} completed
                      </span>
                    </div>
                    {canManage && !group.isLeagueRound && completedInRound < group.matches.length && (
                      <span className="text-[11px] text-slate-400">
                        Next round auto-generates once all {group.title} results are saved
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {group.matches.map((m) => {
                      const isMine = isPlayerInMatch(m);
                      const isLive = m.status === 'live';
                      const isCompleted = m.status === 'completed';
                      const isEditing = editingMatchId === m.id;
                      const isWalkoverOpen = walkoverMatchId === m.id;
                      const isInlinePanelOpen = isEditing || isWalkoverOpen;
                      const checkInA = canManage && !isCompleted
                        ? getPlayerCheckInStatus(m.playerAId, m.playerAName, m.category)
                        : 'unknown';
                      const checkInB = canManage && !isCompleted
                        ? getPlayerCheckInStatus(m.playerBId, m.playerBName, m.category)
                        : 'unknown';
                      const winnerIsA =
                        isCompleted &&
                        (m.winnerId === m.playerAId ||
                          (!!m.winnerName && m.winnerName === m.playerAName));
                      const winnerIsB =
                        isCompleted &&
                        (m.winnerId === m.playerBId ||
                          (!!m.winnerName && m.winnerName === m.playerBName));

                      return (
                        <div
                          key={m.id}
                          onClick={() => {
                            if (isInlinePanelOpen) return;
                            onClose();
                            onSelectMatch(m);
                          }}
                          className={`rounded-xl p-4 border transition-colors ${
                            isInlinePanelOpen ? '' : 'cursor-pointer'
                          } ${
                            isMine
                              ? 'bg-amber-500/10 border-amber-400/50 hover:border-amber-400'
                              : isLive
                              ? 'bg-[#151922] border-rose-500/40 hover:border-rose-400'
                              : 'bg-[#0B0D11] border-white/[0.08] hover:border-white/20'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px] mb-2.5">
                            <div className="flex items-center gap-2 text-slate-400 min-w-0">
                              <span className="font-bold text-amber-400 tabular-nums">
                                Board #{m.boardNumber || 1}
                              </span>
                              <span>·</span>
                              <span className="font-semibold text-slate-200 truncate">{m.roundName}</span>
                              <span>·</span>
                              <span className="truncate">{m.category}</span>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {isMine && (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500 text-slate-950">
                                  <Bell className="w-2.5 h-2.5" />
                                  Your Event
                                </span>
                              )}
                              {isLive ? (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/30">
                                  LIVE
                                </span>
                              ) : isCompleted ? (
                                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-400">
                                  <CheckCircle2 className="w-3 h-3" />
                                  {m.isWalkover ? 'Final · W/O' : 'Final'}
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-[11px] text-slate-400 tabular-nums">
                                  <Clock className="w-3 h-3" />
                                  {formatMatchDateTime(m.scheduledTime)}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="space-y-1.5">
                            <div
                              className={`flex items-center justify-between rounded-lg px-3 py-2 border ${
                                winnerIsA
                                  ? 'bg-emerald-500/10 border-emerald-500/30'
                                  : 'bg-[#151922] border-white/[0.05]'
                              }`}
                            >
                              <div className="min-w-0 flex items-center gap-2">
                                <span className="font-semibold text-sm text-white truncate">
                                  {m.playerAName}
                                </span>
                                {winnerIsA && (
                                  <span className="text-[10px] font-bold text-emerald-400 shrink-0">
                                    {m.isWalkover ? 'Winner (W/O)' : 'Winner'}
                                  </span>
                                )}
                                {checkInA === 'checked_in' && (
                                  <span
                                    className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-400 shrink-0"
                                    title="Player checked in at venue"
                                  >
                                    <UserCheck className="w-3 h-3" />
                                    In
                                  </span>
                                )}
                                {checkInA === 'not_checked_in' && (
                                  <span
                                    className="inline-flex items-center gap-1 text-[10px] font-medium text-amber-400/90 shrink-0"
                                    title="Player has not checked in yet"
                                  >
                                    <UserX className="w-3 h-3" />
                                    Pending
                                  </span>
                                )}
                              </div>
                              <div className="font-mono text-base font-bold text-white tabular-nums ml-3">
                                {m.scoreA}
                              </div>
                            </div>

                            <div
                              className={`flex items-center justify-between rounded-lg px-3 py-2 border ${
                                winnerIsB
                                  ? 'bg-emerald-500/10 border-emerald-500/30'
                                  : 'bg-[#151922] border-white/[0.05]'
                              }`}
                            >
                              <div className="min-w-0 flex items-center gap-2">
                                <span className="font-semibold text-sm text-white truncate">
                                  {m.playerBName}
                                </span>
                                {winnerIsB && (
                                  <span className="text-[10px] font-bold text-emerald-400 shrink-0">
                                    {m.isWalkover ? 'Winner (W/O)' : 'Winner'}
                                  </span>
                                )}
                                {checkInB === 'checked_in' && (
                                  <span
                                    className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-400 shrink-0"
                                    title="Player checked in at venue"
                                  >
                                    <UserCheck className="w-3 h-3" />
                                    In
                                  </span>
                                )}
                                {checkInB === 'not_checked_in' && (
                                  <span
                                    className="inline-flex items-center gap-1 text-[10px] font-medium text-amber-400/90 shrink-0"
                                    title="Player has not checked in yet"
                                  >
                                    <UserX className="w-3 h-3" />
                                    Pending
                                  </span>
                                )}
                              </div>
                              <div className="font-mono text-base font-bold text-white tabular-nums ml-3">
                                {m.scoreB}
                              </div>
                            </div>
                          </div>

                          {/* Inline Organiser Result Entry or Walkover Panel */}
                          {isEditing ? (
                            <form
                              onSubmit={(e) => handleSaveMatchResult(m, e)}
                              onClick={(e) => e.stopPropagation()}
                              className="mt-3 pt-3 border-t border-white/[0.08] space-y-2.5 text-xs"
                            >
                              <div className="font-semibold text-amber-300 flex items-center justify-between">
                                <span>
                                  {isCompleted
                                    ? 'Edit / Correct Match Score'
                                    : 'Record Official Match Result'}
                                </span>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setEditingMatchId(null);
                                  }}
                                  className="text-slate-400 hover:text-white text-[11px]"
                                >
                                  Cancel
                                </button>
                              </div>

                              <div className="grid grid-cols-2 gap-2">
                                <div>
                                  <label className="block text-[11px] text-slate-400 mb-1 truncate">
                                    {m.playerAName} Score
                                  </label>
                                  <input
                                    type="number"
                                    min={0}
                                    max={99}
                                    value={resultScoreA}
                                    onChange={(e) => {
                                      const val = Number(e.target.value);
                                      setResultScoreA(val);
                                      if (val > resultScoreB) {
                                        setWinnerSide('playerA');
                                      } else if (resultScoreB > val) {
                                        setWinnerSide('playerB');
                                      }
                                    }}
                                    className="w-full bg-[#151922] border border-white/10 rounded-lg px-2.5 py-1.5 text-white font-mono tabular-nums"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[11px] text-slate-400 mb-1 truncate">
                                    {m.playerBName} Score
                                  </label>
                                  <input
                                    type="number"
                                    min={0}
                                    max={99}
                                    value={resultScoreB}
                                    onChange={(e) => {
                                      const val = Number(e.target.value);
                                      setResultScoreB(val);
                                      if (val > resultScoreA) {
                                        setWinnerSide('playerB');
                                      } else if (resultScoreA > val) {
                                        setWinnerSide('playerA');
                                      }
                                    }}
                                    className="w-full bg-[#151922] border border-white/10 rounded-lg px-2.5 py-1.5 text-white font-mono tabular-nums"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[11px] text-slate-400 mb-1 truncate">
                                    {m.playerAName.split(' ')[0]} Boards
                                  </label>
                                  <input
                                    type="number"
                                    min={0}
                                    max={9}
                                    value={resultBoardsA}
                                    onChange={(e) => setResultBoardsA(Number(e.target.value))}
                                    className="w-full bg-[#151922] border border-white/10 rounded-lg px-2.5 py-1.5 text-white font-mono tabular-nums"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[11px] text-slate-400 mb-1 truncate">
                                    {m.playerBName.split(' ')[0]} Boards
                                  </label>
                                  <input
                                    type="number"
                                    min={0}
                                    max={9}
                                    value={resultBoardsB}
                                    onChange={(e) => setResultBoardsB(Number(e.target.value))}
                                    className="w-full bg-[#151922] border border-white/10 rounded-lg px-2.5 py-1.5 text-white font-mono tabular-nums"
                                  />
                                </div>
                              </div>

                              <div>
                                <label className="block text-[11px] text-slate-400 mb-1">
                                  Advancing Winner
                                </label>
                                <div className="grid grid-cols-2 gap-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setWinnerSide('playerA');
                                      setResultBoardsA(Math.max(1, resultBoardsA));
                                    }}
                                    className={`px-2.5 py-1.5 rounded-lg border text-left truncate font-semibold ${
                                      winnerSide === 'playerA'
                                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                                        : 'bg-[#151922] border-white/10 text-slate-300'
                                    }`}
                                  >
                                    {m.playerAName}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setWinnerSide('playerB');
                                      setResultBoardsB(Math.max(1, resultBoardsB));
                                    }}
                                    className={`px-2.5 py-1.5 rounded-lg border text-left truncate font-semibold ${
                                      winnerSide === 'playerB'
                                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                                        : 'bg-[#151922] border-white/10 text-slate-300'
                                    }`}
                                  >
                                    {m.playerBName}
                                  </button>
                                </div>
                              </div>

                              <input
                                type="text"
                                placeholder="Remarks (optional, e.g. Score corrected after wrong tap)"
                                value={resultNotes}
                                onChange={(e) => setResultNotes(e.target.value)}
                                className="w-full bg-[#151922] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder-slate-500"
                              />

                              <button
                                type="submit"
                                disabled={isSavingResult}
                                className="w-full py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition-colors disabled:opacity-60 flex items-center justify-center gap-1.5"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                {isSavingResult
                                  ? 'Saving...'
                                  : isCompleted
                                  ? 'Save Corrected Score'
                                  : 'Save Result & Advance Winner'}
                              </button>
                            </form>
                          ) : isWalkoverOpen ? (
                            <form
                              onSubmit={(e) => handleConfirmWalkover(m, e)}
                              onClick={(e) => e.stopPropagation()}
                              className="mt-3 pt-3 border-t border-white/[0.08] space-y-2.5 text-xs"
                            >
                              <div className="font-semibold text-amber-300 flex items-center justify-between">
                                <span className="inline-flex items-center gap-1.5">
                                  <Flag className="w-3.5 h-3.5" />
                                  Award Walkover (W/O · 25–0)
                                </span>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setWalkoverMatchId(null);
                                  }}
                                  className="text-slate-400 hover:text-white text-[11px]"
                                >
                                  Cancel
                                </button>
                              </div>

                              <div>
                                <label className="block text-[11px] text-slate-400 mb-1">
                                  Award Match To (Advancing Player)
                                </label>
                                <div className="grid grid-cols-2 gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setWalkoverWinnerSide('playerA')}
                                    className={`px-2.5 py-1.5 rounded-lg border text-left truncate font-semibold ${
                                      walkoverWinnerSide === 'playerA'
                                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                                        : 'bg-[#151922] border-white/10 text-slate-300'
                                    }`}
                                  >
                                    {m.playerAName}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setWalkoverWinnerSide('playerB')}
                                    className={`px-2.5 py-1.5 rounded-lg border text-left truncate font-semibold ${
                                      walkoverWinnerSide === 'playerB'
                                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                                        : 'bg-[#151922] border-white/10 text-slate-300'
                                    }`}
                                  >
                                    {m.playerBName}
                                  </button>
                                </div>
                              </div>

                              <div className="space-y-1.5">
                                <label className="block text-[11px] text-slate-400">
                                  Reason
                                </label>
                                <div className="flex flex-wrap gap-1.5">
                                  {[
                                    'No-show (15 min grace)',
                                    'Late arrival',
                                    'Medical withdrawal',
                                    'Disqualified'
                                  ].map((preset) => (
                                    <button
                                      key={preset}
                                      type="button"
                                      onClick={() => setWalkoverReason(preset)}
                                      className={`px-2 py-0.5 rounded text-[10px] font-medium border transition-colors ${
                                        walkoverReason === preset
                                          ? 'bg-amber-500/20 border-amber-500/40 text-amber-200'
                                          : 'bg-[#151922] border-white/10 text-slate-400 hover:text-slate-200'
                                      }`}
                                    >
                                      {preset}
                                    </button>
                                  ))}
                                </div>
                                <input
                                  type="text"
                                  value={walkoverReason}
                                  onChange={(e) => setWalkoverReason(e.target.value)}
                                  placeholder="Walkover reason..."
                                  className="w-full bg-[#151922] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder-slate-500"
                                />
                              </div>

                              <button
                                type="submit"
                                disabled={isSavingResult}
                                className="w-full py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition-colors disabled:opacity-60 flex items-center justify-center gap-1.5"
                              >
                                <Flag className="w-3.5 h-3.5" />
                                {isSavingResult ? 'Recording Walkover...' : 'Confirm Walkover & Advance Winner'}
                              </button>
                            </form>
                          ) : (
                            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                              <span className="truncate min-w-0 flex-1">
                                {m.refereeNotes || (m.refereeName ? `Umpire: ${m.refereeName}` : 'Official Table')}
                              </span>

                              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0">
                                {canManage && onOpenFixtureModifier && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onClose();
                                      onOpenFixtureModifier(tournament, m.id);
                                    }}
                                    className="px-2 py-1 rounded-md bg-white/[0.06] hover:bg-white/[0.12] text-amber-300 border border-white/10 font-semibold inline-flex items-center gap-1 transition-colors"
                                  >
                                    <SlidersHorizontal className="w-3 h-3" />
                                    Edit
                                  </button>
                                )}
                                {canManage && !isCompleted && (
                                  <button
                                    type="button"
                                    onClick={(e) => openWalkoverPanel(m, e)}
                                    className="px-2 py-1 rounded-md bg-white/[0.06] hover:bg-amber-500/20 text-slate-200 hover:text-amber-300 border border-white/10 font-semibold inline-flex items-center gap-1 transition-colors"
                                    title="Mark walkover (no-show / withdrawal)"
                                  >
                                    <Flag className="w-3 h-3" />
                                    W/O
                                  </button>
                                )}
                                {canManage && (
                                  <button
                                    type="button"
                                    onClick={(e) => openResultEditor(m, e)}
                                    className={`px-2.5 py-1 rounded-md border font-semibold inline-flex items-center gap-1 transition-colors ${
                                      isCompleted
                                        ? 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border-amber-500/30'
                                        : 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border-emerald-500/30'
                                    }`}
                                  >
                                    {isCompleted ? (
                                      <>
                                        <Pencil className="w-3 h-3" />
                                        Edit Score
                                      </>
                                    ) : (
                                      <>
                                        <ClipboardCheck className="w-3 h-3" />
                                        Add Result
                                      </>
                                    )}
                                  </button>
                                )}
                                <span className="text-amber-400 font-semibold inline-flex items-center gap-1">
                                  <Play className="w-3 h-3" />
                                  Scorecard
                                </span>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Printable QR Fixture & Board Poster Studio */}
      <QrPosterModal
        tournament={tournament}
        matches={matches}
        isOpen={showQrPoster}
        onClose={() => setShowQrPoster(false)}
      />
    </div>
  );
};
