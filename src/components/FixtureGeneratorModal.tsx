import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Sparkles,
  Shuffle,
  ShieldCheck,
  CheckCircle2,
  Users,
  UserPlus,
  Bell,
  Trophy,
  AlertCircle,
  GitBranch,
  Repeat,
  Calendar,
  Clock,
  RotateCcw,
  Link2,
  Copy,
  Check,
  Share2
} from 'lucide-react';
import { copyTextToClipboard, getTournamentShareUrl } from '../utils/shareLinks';
import {
  Tournament,
  CarromMatch,
  TournamentCategory,
  TournamentRegistration
} from '../types';
import { CarromDbService } from '../firebase/db';
import { useAuth } from '../context/AuthContext';
import {
  DrawSeedSlot,
  MatchScheduleConfig,
  combineLocalDateTimeToIso,
  formatMatchDateTime,
  generateCategoryFixtures,
  getDefaultScheduleStart,
  getRoundLabelByIndex,
  getValidBracketSizes,
  nextPowerOfTwo,
  toLocalDatePart,
  toLocalTimePart
} from '../utils/fixtureEngine';

interface FixtureGeneratorModalProps {
  tournament: Tournament;
  isOpen: boolean;
  onClose: () => void;
  onGenerated: () => void;
  onViewPublishedDraw?: (tournament: Tournament) => void;
}

export const FixtureGeneratorModal: React.FC<FixtureGeneratorModalProps> = ({
  tournament,
  isOpen,
  onClose,
  onGenerated,
  onViewPublishedDraw
}) => {
  const { currentUser, fbUser } = useAuth();
  const [category, setCategory] = useState<TournamentCategory>(
    tournament.categories[0] || "Men's Singles"
  );
  const [seedingMethod, setSeedingMethod] = useState<'order' | 'ranking' | 'random'>('ranking');
  const [shuffleNonce, setShuffleNonce] = useState<number>(0);
  const [drawFormat, setDrawFormat] = useState<'knockout' | 'round_robin'>(
    tournament.format === 'round_robin' || tournament.format === 'league'
      ? 'round_robin'
      : 'knockout'
  );
  const [bracketMode, setBracketMode] = useState<'auto' | number>('auto');

  // Automatic & Manual Match Scheduling state
  const initialStart = getDefaultScheduleStart(tournament);
  const [scheduleMode, setScheduleMode] = useState<'auto' | 'manual'>('auto');
  const [startDate, setStartDate] = useState<string>(initialStart.date);
  const [startTime, setStartTime] = useState<string>(initialStart.time);
  const [intervalMinutes, setIntervalMinutes] = useState<number>(30);
  const [parallelBoards, setParallelBoards] = useState<number>(2);
  const [manualTimes, setManualTimes] = useState<Record<number, string>>({});

  const [registrations, setRegistrations] = useState<TournamentRegistration[]>([]);
  const [quickPlayerName, setQuickPlayerName] = useState('');
  const [quickError, setQuickError] = useState<string | null>(null);
  const [isAddingPlayer, setIsAddingPlayer] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [publishedResult, setPublishedResult] = useState<{
    matchCount: number;
    notifiedCount: number;
    matches: CarromMatch[];
  } | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);

  // Reset modal session state ONLY when modal opens or switches tournament
  useEffect(() => {
    if (!isOpen) return;
    setPublishedResult(null);
    setQuickError(null);
    setQuickPlayerName('');
    setBracketMode('auto');
    setScheduleMode('auto');
    setManualTimes({});
    setShuffleNonce(0);

    const defStart = getDefaultScheduleStart(tournament);
    setStartDate(defStart.date);
    setStartTime(defStart.time);
    setIntervalMinutes(30);
    setParallelBoards(
      tournament.format === 'round_robin' || tournament.format === 'league' ? 4 : 2
    );

    setDrawFormat(
      tournament.format === 'round_robin' || tournament.format === 'league'
        ? 'round_robin'
        : 'knockout'
    );

    const existingRegs = CarromDbService.getRegistrations(tournament.id).filter(
      (r) => r.status !== 'rejected'
    );
    const firstPopulatedCat = tournament.categories.find((cat) =>
      existingRegs.some((r) => r.category === cat)
    );
    setCategory(firstPopulatedCat || tournament.categories[0] || "Men's Singles");
  }, [isOpen, tournament.id]);

  // Subscribe to live registrations for this tournament
  useEffect(() => {
    if (!isOpen) return;
    const unsub = CarromDbService.subscribeRegistrations(tournament.id, (list) => {
      setRegistrations(list);
    });
    return () => unsub();
  }, [isOpen, tournament.id]);

  const activeRegistrations = useMemo(
    () => registrations.filter((r) => r.status !== 'rejected'),
    [registrations]
  );

  const categoryRegistrations = useMemo(
    () => activeRegistrations.filter((r) => r.category === category),
    [activeRegistrations, category]
  );

  const otherPopulatedCategories = useMemo(
    () =>
      tournament.categories
        .filter((cat) => cat !== category)
        .map((cat) => ({
          cat,
          count: activeRegistrations.filter((r) => r.category === cat).length
        }))
        .filter((entry) => entry.count > 0),
    [tournament.categories, category, activeRegistrations]
  );

  const autoSize = nextPowerOfTwo(Math.max(2, categoryRegistrations.length));
  const validBracketSizes = useMemo(
    () => getValidBracketSizes(Math.max(2, categoryRegistrations.length)),
    [categoryRegistrations.length]
  );

  const targetBracketSize =
    bracketMode !== 'auto' && validBracketSizes.includes(bracketMode) ? bracketMode : autoSize;

  // Build seeded pool for live preview & generation
  const drawPool = useMemo<DrawSeedSlot[]>(() => {
    const allUsers = CarromDbService.getUsers();
    const userPointsMap = new Map<string, number>();
    allUsers.forEach((u) => {
      userPointsMap.set(u.uid, u.stats?.points || 0);
      userPointsMap.set(u.displayName.trim().toLowerCase(), u.stats?.points || 0);
    });

    return categoryRegistrations.map((reg) => {
      const display = reg.partnerName
        ? `${reg.playerName} & ${reg.partnerName}`
        : reg.playerName;
      const pts =
        userPointsMap.get(reg.playerId) ||
        userPointsMap.get(reg.playerName.trim().toLowerCase()) ||
        0;
      return {
        uid: reg.playerId,
        displayName: display,
        club: reg.playerState || tournament.city || 'Club Entry',
        photoURL: reg.playerPhoto,
        points: pts
      };
    });
  }, [categoryRegistrations, tournament.city]);

  // Deterministic preview pool when 'random' seeding is selected so manual per-match dates/times match exact published pairings
  const effectivePool = useMemo<DrawSeedSlot[]>(() => {
    if (seedingMethod !== 'random') return drawPool;
    const copy = [...drawPool];
    let seed = (shuffleNonce + 1) * 9301 + copy.length * 49297;
    for (let i = copy.length - 1; i > 0; i--) {
      seed = (seed * 16807) % 2147483647;
      const j = seed % (i + 1);
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }, [drawPool, seedingMethod, shuffleNonce]);

  const startIso = useMemo(
    () => combineLocalDateTimeToIso(startDate, startTime),
    [startDate, startTime]
  );

  const scheduleConfig = useMemo<MatchScheduleConfig>(
    () => ({
      mode: scheduleMode,
      startIso,
      intervalMinutes,
      parallelBoards,
      manualTimes: scheduleMode === 'manual' ? manualTimes : undefined
    }),
    [scheduleMode, startIso, intervalMinutes, parallelBoards, manualTimes]
  );

  const previewSummary = useMemo(() => {
    if (effectivePool.length < 2) return null;
    return generateCategoryFixtures({
      tournament,
      category,
      pool: effectivePool,
      seedingMethod: seedingMethod === 'random' ? 'order' : seedingMethod,
      bracketMode: targetBracketSize,
      drawFormat,
      publisherUid: fbUser?.uid || currentUser?.uid,
      scheduleConfig
    });
  }, [
    effectivePool,
    tournament,
    category,
    seedingMethod,
    targetBracketSize,
    drawFormat,
    fbUser?.uid,
    currentUser?.uid,
    scheduleConfig
  ]);

  if (!isOpen) return null;

  const handleManualDateOrTimeChange = (
    matchIdx: number,
    currentIso: string,
    field: 'date' | 'time',
    value: string
  ) => {
    const nextDate = field === 'date' ? value : toLocalDatePart(currentIso);
    const nextTime = field === 'time' ? value : toLocalTimePart(currentIso);
    const nextIso = combineLocalDateTimeToIso(nextDate, nextTime, currentIso);
    setManualTimes((prev) => ({
      ...prev,
      [matchIdx]: nextIso
    }));
  };

  const handleQuickAddPlayer = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickPlayerName.trim();
    if (!trimmed) return;
    setQuickError(null);
    setIsAddingPlayer(true);

    const names = trimmed
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const ts = Date.now();
    const newRegs: TournamentRegistration[] = names.map((name, i) => ({
      id: `reg-draw-${ts}-${i}-${Math.random().toString(36).slice(2, 5)}`,
      tournamentId: tournament.id,
      tournamentName: tournament.name,
      playerId: `walkin-${ts}-${i}`,
      playerName: name,
      playerState: tournament.state || 'India',
      category,
      status: 'approved',
      paymentStatus: 'completed',
      paymentRef: `DESK-${ts.toString().slice(-5)}-${i + 1}`,
      createdAt: new Date().toISOString()
    }));

    try {
      const result = await CarromDbService.registerPlayersBatch(tournament, newRegs, {
        allowCustomPlayerId: true
      });
      if (result.addedCount === 0) {
        setQuickError(`Player name${names.length > 1 ? 's are' : ' is'} already registered in ${category}.`);
      } else {
        setQuickPlayerName('');
      }
    } catch (err) {
      setQuickError(err instanceof Error ? err.message : 'Unable to add player.');
    } finally {
      setIsAddingPlayer(false);
    }
  };

  const handleRemovePlayer = async (regId: string) => {
    setQuickError(null);
    try {
      await CarromDbService.updateRegistrationStatus(tournament.id, regId, 'rejected');
    } catch (err) {
      setQuickError(err instanceof Error ? err.message : 'Unable to remove player.');
    }
  };

  const handleLoadCircuitPool = async () => {
    setQuickError(null);
    setIsAddingPlayer(true);
    const circuitPlayers = CarromDbService.getUsers().filter((u) => u.role === 'player');
    const ts = Date.now();
    const regs: TournamentRegistration[] = circuitPlayers.map((p, i) => ({
      id: `reg-seed-${ts}-${i}`,
      tournamentId: tournament.id,
      tournamentName: tournament.name,
      playerId: p.uid,
      playerName: p.displayName,
      playerPhoto: p.photoURL,
      playerState: p.state || 'India',
      category,
      status: 'approved',
      paymentStatus: 'completed',
      paymentRef: `SEED-${i + 1}`,
      createdAt: new Date().toISOString()
    }));

    try {
      await CarromDbService.registerPlayersBatch(tournament, regs, {
        allowCustomPlayerId: true
      });
    } catch (err) {
      setQuickError(err instanceof Error ? err.message : 'Unable to load circuit players.');
    } finally {
      setIsAddingPlayer(false);
    }
  };

  const handleGenerate = async () => {
    if (effectivePool.length < 2) {
      setQuickError(`Please add at least 2 players to ${category} before generating fixtures.`);
      return;
    }

    setQuickError(null);
    setIsGenerating(true);

    const publisherUid = fbUser?.uid || currentUser?.uid;
    const generated = generateCategoryFixtures({
      tournament,
      category,
      pool: effectivePool,
      seedingMethod: seedingMethod === 'random' ? 'order' : seedingMethod,
      bracketMode: targetBracketSize,
      drawFormat,
      publisherUid,
      scheduleConfig
    });

    if (generated.realMatchCount === 0) {
      setQuickError('No playable matchups could be paired with the selected settings. Please try Auto Draw.');
      setIsGenerating(false);
      return;
    }

    try {
      await CarromDbService.publishTournamentFixtures(
        tournament,
        category,
        generated.matches,
        generated.notifications
      );
      setPublishedResult({
        matchCount: generated.matches.length,
        notifiedCount: generated.notifiedCount,
        matches: generated.matches
      });
      onGenerated();
    } catch (err) {
      setQuickError(err instanceof Error ? err.message : 'Unable to publish fixtures.');
    } finally {
      setIsGenerating(false);
    }
  };

  const manualEditCount = Object.keys(manualTimes).length;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <div className="bg-[#12151C] border border-white/10 rounded-2xl max-w-2xl w-full p-4 sm:p-6 text-slate-100 shadow-2xl my-auto max-h-[94dvh] overflow-y-auto">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/[0.08]">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div className="p-2 rounded-xl bg-amber-500/15 text-amber-400 shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-base text-white">Generate &amp; Publish Fixtures</h3>
              <p className="text-xs text-slate-400 truncate">
                {tournament.name}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] shrink-0"
            aria-label="Close fixture generator"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {publishedResult ? (
          <div className="py-5 space-y-4 text-xs">
            <div className="bg-emerald-950/40 border border-emerald-500/40 rounded-xl p-4 flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="font-bold text-sm text-emerald-300">
                  Fixtures Published &amp; Players Notified!
                </div>
                <p className="text-emerald-100/80">
                  {publishedResult.matchCount} {category} match
                  {publishedResult.matchCount === 1 ? '' : 'es'} are now live for all users, and{' '}
                  {publishedResult.notifiedCount} player
                  {publishedResult.notifiedCount === 1 ? '' : 's'} have been notified of their board, date &amp; time.
                </p>
              </div>
            </div>

            {/* Public Shareable Tournament Fixture Link */}
            <div className="bg-[#0B0D11] border border-amber-500/30 rounded-xl p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-amber-300 flex items-center gap-1.5 text-xs">
                  <Link2 className="w-3.5 h-3.5" />
                  Public Fixture Link (Accessible to All)
                </span>
                <span className="text-[10px] text-slate-400">Anyone with link can view draw</span>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  readOnly
                  value={getTournamentShareUrl(tournament.id, category)}
                  onFocus={(e) => e.currentTarget.select()}
                  className="flex-1 min-w-0 bg-[#151922] border border-white/10 rounded-lg px-2.5 py-1.5 text-[11px] text-slate-200 font-mono"
                />
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await copyTextToClipboard(
                        getTournamentShareUrl(tournament.id, category)
                      );
                      if (ok) {
                        setLinkCopied(true);
                        setTimeout(() => setLinkCopied(false), 2500);
                      }
                    }}
                    className="flex-1 sm:flex-none px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    {linkCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {linkCopied ? 'Link Copied!' : 'Copy Link'}
                  </button>
                  {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
                    <button
                      type="button"
                      onClick={() => {
                        navigator
                          .share({
                            title: `${tournament.name} — Published Fixtures`,
                            text: `View published ${category} fixtures and match schedules for ${tournament.name}.`,
                            url: getTournamentShareUrl(tournament.id, category)
                          })
                          .catch(() => {});
                      }}
                      className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-white font-semibold text-xs inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      Share
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="bg-[#0B0D11] border border-white/[0.08] rounded-xl p-3 space-y-2 max-h-60 overflow-y-auto">
              <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                Published Matchups &amp; Schedule
              </div>
              {publishedResult.matches.map((m) => (
                <div
                  key={m.id}
                  className="flex flex-wrap items-center justify-between gap-2 bg-[#151922] px-3 py-2 rounded-lg border border-white/[0.06]"
                >
                  <div className="min-w-0">
                    <span className="text-amber-400 font-semibold mr-2">
                      Board #{m.boardNumber}
                    </span>
                    <span className="text-white font-semibold">
                      {m.playerAName} vs {m.playerBName}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-slate-400 shrink-0 tabular-nums">
                    <span>{m.roundName}</span>
                    <span>·</span>
                    <span className="text-slate-200 font-medium">
                      {formatMatchDateTime(m.scheduledTime)}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-white/[0.08]">
              <button
                type="button"
                onClick={() => setPublishedResult(null)}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-300 hover:bg-white/[0.05] border border-white/10"
              >
                Generate Another Category
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-300 hover:bg-white/[0.05] border border-white/10"
              >
                Close
              </button>
              {onViewPublishedDraw && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onViewPublishedDraw(tournament);
                  }}
                  className="px-4 py-2 rounded-lg text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 flex items-center gap-1.5"
                >
                  <Trophy className="w-3.5 h-3.5" />
                  View Published Draw
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
            <div className="space-y-4 py-4 text-xs">
              {/* Category + Format Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-semibold mb-1.5">
                    Tournament Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => {
                      setCategory(e.target.value as TournamentCategory);
                      setBracketMode('auto');
                      setManualTimes({});
                      setQuickError(null);
                    }}
                    className="w-full bg-[#0B0D11] border border-white/10 rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-amber-500"
                  >
                    {tournament.categories.map((cat) => {
                      const count = activeRegistrations.filter((r) => r.category === cat).length;
                      return (
                        <option key={cat} value={cat}>
                          {cat} ({count} registered)
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div>
                  <label className="block text-slate-300 font-semibold mb-1.5">
                    Schedule Format
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setDrawFormat('knockout');
                        setManualTimes({});
                      }}
                      className={`px-3 py-2 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                        drawFormat === 'knockout'
                          ? 'bg-amber-500/15 border-amber-400 text-amber-300'
                          : 'bg-[#0B0D11] border-white/10 text-slate-400 hover:text-white'
                      }`}
                    >
                      <GitBranch className="w-3.5 h-3.5" />
                      Knockout
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDrawFormat('round_robin');
                        setManualTimes({});
                      }}
                      className={`px-3 py-2 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                        drawFormat === 'round_robin'
                          ? 'bg-amber-500/15 border-amber-400 text-amber-300'
                          : 'bg-[#0B0D11] border-white/10 text-slate-400 hover:text-white'
                      }`}
                    >
                      <Repeat className="w-3.5 h-3.5" />
                      Round Robin
                    </button>
                  </div>
                </div>
              </div>

              {/* Cross-category notice if chosen category is empty while others have entries */}
              {categoryRegistrations.length === 0 && otherPopulatedCategories.length > 0 && (
                <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-amber-200">
                  <span>
                    No players registered in <strong>{category}</strong> yet, but other categories have entries:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {otherPopulatedCategories.map((entry) => (
                      <button
                        key={entry.cat}
                        type="button"
                        onClick={() => {
                          setCategory(entry.cat);
                          setBracketMode('auto');
                          setManualTimes({});
                        }}
                        className="px-2.5 py-1 rounded-md bg-amber-500 text-slate-950 font-bold hover:bg-amber-400"
                      >
                        Switch to {entry.cat} ({entry.count})
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Registered / Added Players Pool */}
              <div className="bg-[#0B0D11] border border-white/[0.08] rounded-xl p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-semibold text-white">
                    <Users className="w-4 h-4 text-amber-400" />
                    <span>
                      {category} Players ({categoryRegistrations.length})
                    </span>
                  </div>
                  {categoryRegistrations.length < 4 && (
                    <button
                      type="button"
                      onClick={handleLoadCircuitPool}
                      disabled={isAddingPlayer}
                      className="text-[11px] font-semibold text-amber-400 hover:text-amber-300 underline underline-offset-2 disabled:opacity-50"
                    >
                      + Load Circuit Players
                    </button>
                  )}
                </div>

                {categoryRegistrations.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                    {categoryRegistrations.map((reg, idx) => (
                      <span
                        key={reg.id}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#151922] border border-white/[0.08] text-[11px] text-slate-200"
                      >
                        <span className="text-slate-500 font-mono">{idx + 1}.</span>
                        <span>{reg.playerName}</span>
                        {reg.partnerName && (
                          <span className="text-amber-300">&amp; {reg.partnerName}</span>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRemovePlayer(reg.id)}
                          className="text-slate-500 hover:text-rose-400 ml-0.5"
                          aria-label={`Remove ${reg.playerName}`}
                          title="Remove from this category"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-amber-300/90">
                    Add at least 2 player names below (comma-separated) for {category}.
                  </p>
                )}

                {/* Inline Quick Add Player Name right before generating */}
                <form onSubmit={handleQuickAddPlayer} className="flex gap-2">
                  <input
                    type="text"
                    placeholder={`Add players to ${category} (e.g. Rahul Verma, Sneha Joshi)`}
                    value={quickPlayerName}
                    onChange={(e) => setQuickPlayerName(e.target.value)}
                    className="flex-1 min-w-0 bg-[#151922] border border-white/10 rounded-lg px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
                  />
                  <button
                    type="submit"
                    disabled={isAddingPlayer || !quickPlayerName.trim()}
                    className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-white font-semibold text-xs flex items-center gap-1 disabled:opacity-50 shrink-0"
                  >
                    <UserPlus className="w-3.5 h-3.5 text-amber-400" />
                    Add
                  </button>
                </form>

                {quickError && (
                  <div className="flex items-center gap-1.5 text-[11px] text-rose-400 font-medium">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{quickError}</span>
                  </div>
                )}
              </div>

              {/* Seeding Method */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="block text-slate-300 font-semibold">
                    Seeding Methodology
                  </label>
                  {seedingMethod === 'random' && drawPool.length >= 2 && (
                    <button
                      type="button"
                      onClick={() => setShuffleNonce((n) => n + 1)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-400 hover:text-sky-300"
                    >
                      <Shuffle className="w-3 h-3" />
                      Re-shuffle Pairings
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
                  <button
                    type="button"
                    onClick={() => setSeedingMethod('ranking')}
                    className={`flex flex-col gap-1 p-2 sm:p-2.5 rounded-xl border text-left transition-all ${
                      seedingMethod === 'ranking'
                        ? 'bg-amber-500/15 border-amber-400/60 text-white'
                        : 'bg-[#0B0D11] border-white/[0.08] text-slate-400 hover:bg-white/[0.04]'
                    }`}
                  >
                    <ShieldCheck className="w-4 h-4 text-amber-400" />
                    <div className="font-semibold text-[11px]">Ranked</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSeedingMethod('random');
                      setShuffleNonce((n) => n + 1);
                    }}
                    className={`flex flex-col gap-1 p-2 sm:p-2.5 rounded-xl border text-left transition-all ${
                      seedingMethod === 'random'
                        ? 'bg-amber-500/15 border-amber-400/60 text-white'
                        : 'bg-[#0B0D11] border-white/[0.08] text-slate-400 hover:bg-white/[0.04]'
                    }`}
                  >
                    <Shuffle className="w-4 h-4 text-sky-400" />
                    <div className="font-semibold text-[11px]">Random Draw</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSeedingMethod('order')}
                    className={`flex flex-col gap-1 p-2 sm:p-2.5 rounded-xl border text-left transition-all ${
                      seedingMethod === 'order'
                        ? 'bg-amber-500/15 border-amber-400/60 text-white'
                        : 'bg-[#0B0D11] border-white/[0.08] text-slate-400 hover:bg-white/[0.04]'
                    }`}
                  >
                    <Users className="w-4 h-4 text-emerald-400" />
                    <div className="font-semibold text-[11px]">Entry Order</div>
                  </button>
                </div>
              </div>

              {/* Bracket Draw Size (Knockout mode only) */}
              {drawFormat === 'knockout' && (
                <div>
                  <label className="block text-slate-300 font-semibold mb-1.5">
                    Bracket Draw Size
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setBracketMode('auto');
                        setManualTimes({});
                      }}
                      className={`px-3 py-2 rounded-lg border text-center transition-all min-w-[82px] sm:min-w-[96px] flex-1 sm:flex-none ${
                        bracketMode === 'auto'
                          ? 'bg-amber-500 text-slate-950 font-bold border-amber-400'
                          : 'bg-[#0B0D11] border-white/[0.08] text-slate-300 hover:bg-white/[0.04]'
                      }`}
                    >
                      <div className="font-bold text-xs">Auto ({autoSize})</div>
                      <div className="text-[10px] opacity-80">Best fit</div>
                    </button>
                    {validBracketSizes.map((size) => (
                      <button
                        key={size}
                        type="button"
                        onClick={() => {
                          setBracketMode(size);
                          setManualTimes({});
                        }}
                        className={`px-3 py-2 rounded-lg border text-center transition-all min-w-[76px] sm:min-w-[84px] flex-1 sm:flex-none ${
                          bracketMode === size
                            ? 'bg-amber-500 text-slate-950 font-bold border-amber-400'
                            : 'bg-[#0B0D11] border-white/[0.08] text-slate-300 hover:bg-white/[0.04]'
                        }`}
                      >
                        <div className="font-bold text-xs">{size} Draw</div>
                        <div className="text-[10px] opacity-80">{size / 2}M</div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Match Date & Time Schedule (Automatic or Manual per match) */}
              <div className="bg-[#0B0D11] border border-white/[0.08] rounded-xl p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-semibold text-white">
                    <Calendar className="w-4 h-4 text-amber-400" />
                    <span>Match Date &amp; Time Schedule</span>
                  </div>

                  <div
                    role="tablist"
                    aria-label="Scheduling mode"
                    className="inline-flex items-center bg-[#151922] border border-white/[0.08] rounded-lg p-0.5 shrink-0"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={scheduleMode === 'auto'}
                      onClick={() => setScheduleMode('auto')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap ${
                        scheduleMode === 'auto'
                          ? 'bg-amber-500 text-slate-950'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Automatic
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={scheduleMode === 'manual'}
                      onClick={() => setScheduleMode('manual')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap ${
                        scheduleMode === 'manual'
                          ? 'bg-amber-500 text-slate-950'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Manual Per Match
                    </button>
                  </div>
                </div>

                {/* Base Auto-Schedule Parameters */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Start Date</label>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="w-full bg-[#151922] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Start Time</label>
                    <input
                      type="time"
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      className="w-full bg-[#151922] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Match Gap</label>
                    <select
                      value={intervalMinutes}
                      onChange={(e) => setIntervalMinutes(Number(e.target.value))}
                      className="w-full bg-[#151922] border border-white/10 rounded-lg px-2 py-1.5 text-xs text-white focus:outline-none focus:border-amber-500"
                    >
                      <option value={15}>15 min</option>
                      <option value={30}>30 min</option>
                      <option value={45}>45 min</option>
                      <option value={60}>60 min</option>
                      <option value={90}>90 min</option>
                      <option value={120}>120 min</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Boards</label>
                    <select
                      value={parallelBoards}
                      onChange={(e) => setParallelBoards(Number(e.target.value))}
                      className="w-full bg-[#151922] border border-white/10 rounded-lg px-2 py-1.5 text-xs text-white focus:outline-none focus:border-amber-500"
                    >
                      <option value={1}>1 Board</option>
                      <option value={2}>2 Boards</option>
                      <option value={3}>3 Boards</option>
                      <option value={4}>4 Boards</option>
                      <option value={6}>6 Boards</option>
                      <option value={8}>8 Boards</option>
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                  <span className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    {scheduleMode === 'auto' ? (
                      <span>
                        Auto-assigning from{' '}
                        <span className="text-slate-200 font-medium tabular-nums">
                          {formatMatchDateTime(startIso)}
                        </span>{' '}
                        · {parallelBoards} {parallelBoards === 1 ? 'board' : 'boards'} at a time,{' '}
                        {intervalMinutes}m apart.
                      </span>
                    ) : (
                      <span>
                        Customize each match&apos;s date &amp; time below (pre-filled from auto slots).
                      </span>
                    )}
                  </span>

                  {scheduleMode === 'manual' && manualEditCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setManualTimes({})}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-400 hover:text-amber-300 shrink-0"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Reset to Auto
                    </button>
                  )}
                </div>
              </div>

              {/* Live Draw Preview (with Auto Times or Inline Manual Date/Time Pickers) */}
              {previewSummary && (
                <div className="bg-[#0B0D11] border border-white/[0.08] rounded-xl p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="font-bold text-white">
                      {scheduleMode === 'manual' ? 'Manual Schedule & Pairings:' : 'Draw Preview:'}{' '}
                      {drawFormat === 'round_robin'
                        ? `Round Robin (${previewSummary.realMatchCount} matches)`
                        : `${getRoundLabelByIndex(previewSummary.matches[0]?.roundIndex ?? 4)} (${previewSummary.realMatchCount} live + ${previewSummary.byeMatchCount} BYE)`}
                    </span>
                    {scheduleMode === 'manual' && (
                      <span className="text-amber-400 font-medium tabular-nums">
                        {manualEditCount > 0 ? `${manualEditCount} custom` : 'Using auto defaults'}
                      </span>
                    )}
                  </div>

                  {scheduleMode === 'manual' ? (
                    <div className="space-y-1.5 max-h-60 overflow-y-auto pr-0.5">
                      {previewSummary.matches.map((m, idx) => {
                        const isBye =
                          m.playerAId.startsWith('bye-') || m.playerBId.startsWith('bye-');
                        const isCustom = Boolean(manualTimes[idx]);
                        return (
                          <div
                            key={m.id}
                            className={`px-2.5 py-2 rounded-lg border text-[11px] flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                              isCustom
                                ? 'bg-amber-500/10 border-amber-500/30'
                                : 'bg-[#151922] border-white/[0.06]'
                            }`}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="text-slate-200 font-medium truncate">
                                <span className="text-amber-400 font-mono mr-1.5">
                                  B{m.boardNumber}
                                </span>
                                {m.playerAName} <span className="text-slate-500">vs</span>{' '}
                                {m.playerBName}
                              </div>
                              <div className="text-[10px] text-slate-500 truncate">
                                {m.roundName}
                              </div>
                            </div>

                            {isBye ? (
                              <span className="text-[10px] font-semibold text-slate-400 shrink-0">
                                Auto BYE
                              </span>
                            ) : (
                              <div className="grid grid-cols-2 sm:flex items-center gap-1.5 shrink-0">
                                <input
                                  type="date"
                                  aria-label={`Date for match ${idx + 1}`}
                                  value={toLocalDatePart(m.scheduledTime)}
                                  onChange={(e) =>
                                    handleManualDateOrTimeChange(
                                      idx,
                                      m.scheduledTime,
                                      'date',
                                      e.target.value
                                    )
                                  }
                                  className="bg-[#0B0D11] border border-white/10 rounded-md px-2 py-1 text-[11px] text-white tabular-nums focus:outline-none focus:border-amber-500 min-w-0"
                                />
                                <input
                                  type="time"
                                  aria-label={`Time for match ${idx + 1}`}
                                  value={toLocalTimePart(m.scheduledTime)}
                                  onChange={(e) =>
                                    handleManualDateOrTimeChange(
                                      idx,
                                      m.scheduledTime,
                                      'time',
                                      e.target.value
                                    )
                                  }
                                  className="bg-[#0B0D11] border border-white/10 rounded-md px-2 py-1 text-[11px] text-white tabular-nums focus:outline-none focus:border-amber-500 min-w-0"
                                />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-40 overflow-y-auto">
                        {previewSummary.matches.slice(0, 10).map((m) => (
                          <div
                            key={m.id}
                            className="px-2.5 py-1.5 rounded-lg bg-[#151922] border border-white/[0.05] text-[11px] flex items-center justify-between gap-2 min-w-0"
                          >
                            <span className="text-slate-200 truncate">
                              <span className="text-amber-400 font-mono mr-1.5">
                                B{m.boardNumber}
                              </span>
                              {m.playerAName} <span className="text-slate-500">vs</span>{' '}
                              {m.playerBName}
                            </span>
                            <span className="text-[10px] text-slate-400 tabular-nums shrink-0">
                              {m.playerAId.startsWith('bye-') || m.playerBId.startsWith('bye-')
                                ? 'BYE'
                                : formatMatchDateTime(m.scheduledTime)}
                            </span>
                          </div>
                        ))}
                      </div>
                      {previewSummary.matches.length > 10 && (
                        <div className="text-[10px] text-slate-500">
                          +{previewSummary.matches.length - 10} more matches will be scheduled automatically.
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* Broadcast & Player Notification Info */}
              <div className="bg-[#0B0D11] border border-white/[0.08] rounded-xl p-3 text-[11px] text-slate-400 flex items-start gap-2.5">
                <Bell className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <span>
                  Publishing generates official board assignments with match dates &amp; times under{' '}
                  <span className="text-slate-200 font-medium">{tournament.rulebookVersion}</span>, updates the public tournament draw for all users, and notifies every scheduled player.
                </span>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="pt-3 border-t border-white/[0.08] flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-300 hover:bg-white/[0.05] border border-white/10"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleGenerate}
                disabled={isGenerating || effectivePool.length < 2}
                className="px-5 py-2 rounded-lg text-xs font-bold text-slate-950 bg-amber-500 hover:bg-amber-400 transition-colors flex items-center gap-1.5 disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {isGenerating ? 'Publishing...' : 'Generate & Publish Fixtures'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
