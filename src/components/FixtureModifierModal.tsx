import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  SlidersHorizontal,
  ArrowLeftRight,
  Trash2,
  Plus,
  CheckCircle2,
  AlertCircle,
  Bell,
  Clock,
  Sparkles,
  Calendar,
  Wand2
} from 'lucide-react';
import {
  CarromMatch,
  MatchStatus,
  Tournament,
  TournamentCategory,
  TournamentRegistration
} from '../types';
import { CarromDbService } from '../firebase/db';
import {
  combineLocalDateTimeToIso,
  computeAutoSlot,
  formatMatchDateTime,
  getDefaultScheduleStart,
  getRoundMetaForDrawSize,
  toLocalDatePart,
  toLocalTimePart
} from '../utils/fixtureEngine';

interface FixtureModifierModalProps {
  tournament: Tournament;
  matches: CarromMatch[];
  initialMatchId?: string | null;
  isOpen: boolean;
  onClose: () => void;
  onOpenFixtureGenerator?: (tournament: Tournament) => void;
}

export const FixtureModifierModal: React.FC<FixtureModifierModalProps> = ({
  tournament,
  matches,
  initialMatchId,
  isOpen,
  onClose,
  onOpenFixtureGenerator
}) => {
  const [registrations, setRegistrations] = useState<TournamentRegistration[]>([]);
  const [categoryFilter, setCategoryFilter] = useState<'all' | TournamentCategory>('all');
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(initialMatchId || null);
  const [isAddingCustom, setIsAddingCustom] = useState(false);

  // Editable fixture form state
  const [category, setCategory] = useState<TournamentCategory>(
    tournament.categories[0] || "Men's Singles"
  );
  const [roundName, setRoundName] = useState('Quarterfinal 1');
  const [roundIndex, setRoundIndex] = useState<number>(2);
  const [boardNumber, setBoardNumber] = useState<number>(1);
  const [matchNumber, setMatchNumber] = useState<number>(1);
  const defaultSched = getDefaultScheduleStart(tournament);
  const [scheduledDate, setScheduledDate] = useState<string>(defaultSched.date);
  const [scheduledTime, setScheduledTime] = useState<string>(defaultSched.time);
  const [refereeName, setRefereeName] = useState('Sunil Deshmukh (Chief Umpire)');
  const [targetPoints, setTargetPoints] = useState<number>(25);
  const [maxBoards, setMaxBoards] = useState<number>(3);
  const [status, setStatus] = useState<MatchStatus>('scheduled');

  // Batch Auto-Schedule panel state
  const [showAutoScheduler, setShowAutoScheduler] = useState(false);
  const [autoStartDate, setAutoStartDate] = useState<string>(defaultSched.date);
  const [autoStartTime, setAutoStartTime] = useState<string>(defaultSched.time);
  const [autoIntervalMinutes, setAutoIntervalMinutes] = useState<number>(30);
  const [autoParallelBoards, setAutoParallelBoards] = useState<number>(2);
  const [autoAssignBoards, setAutoAssignBoards] = useState<boolean>(true);
  const [isAutoScheduling, setIsAutoScheduling] = useState(false);

  // Player A & B state (can pick from pool, BYE, or type custom replacement)
  const [playerAId, setPlayerAId] = useState('');
  const [playerAName, setPlayerAName] = useState('');
  const [playerAClub, setPlayerAClub] = useState('');
  const [playerAPhoto, setPlayerAPhoto] = useState<string | undefined>(undefined);

  const [playerBId, setPlayerBId] = useState('');
  const [playerBName, setPlayerBName] = useState('');
  const [playerBClub, setPlayerBClub] = useState('');
  const [playerBPhoto, setPlayerBPhoto] = useState<string | undefined>(undefined);

  const [notifyPlayers, setNotifyPlayers] = useState(true);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const tournamentMatches = useMemo(
    () =>
      matches
        .filter((m) => m.tournamentId === tournament.id)
        .sort((a, b) => a.roundIndex - b.roundIndex || a.matchNumber - b.matchNumber),
    [matches, tournament.id]
  );

  const visibleMatches = useMemo(
    () =>
      categoryFilter === 'all'
        ? tournamentMatches
        : tournamentMatches.filter((m) => m.category === categoryFilter),
    [tournamentMatches, categoryFilter]
  );

  const activeRegistrations = useMemo(
    () => registrations.filter((r) => r.status !== 'rejected'),
    [registrations]
  );

  // Combine registered players + known match participants for quick swap dropdowns
  const playerPoolOptions = useMemo(() => {
    const map = new Map<
      string,
      { uid: string; name: string; club: string; photoURL?: string; category?: TournamentCategory }
    >();
    activeRegistrations.forEach((r) => {
      const displayName = r.partnerName ? `${r.playerName} & ${r.partnerName}` : r.playerName;
      map.set(r.playerId, {
        uid: r.playerId,
        name: displayName,
        club: r.playerState || tournament.city || 'Club',
        photoURL: r.playerPhoto,
        category: r.category
      });
    });
    tournamentMatches.forEach((m) => {
      if (m.playerAId && !m.playerAId.startsWith('bye-') && !map.has(m.playerAId)) {
        map.set(m.playerAId, {
          uid: m.playerAId,
          name: m.playerAName,
          club: m.playerAClub || tournament.city || 'Club',
          photoURL: m.playerAPhoto
        });
      }
      if (m.playerBId && !m.playerBId.startsWith('bye-') && !map.has(m.playerBId)) {
        map.set(m.playerBId, {
          uid: m.playerBId,
          name: m.playerBName,
          club: m.playerBClub || tournament.city || 'Club',
          photoURL: m.playerBPhoto
        });
      }
    });
    return Array.from(map.values());
  }, [activeRegistrations, tournamentMatches, tournament.city]);

  const loadMatchIntoForm = (m: CarromMatch) => {
    setIsAddingCustom(false);
    setConfirmDelete(false);
    setError(null);
    setSelectedMatchId(m.id);
    setCategory(m.category);
    setRoundName(m.roundName);
    setRoundIndex(m.roundIndex);
    setBoardNumber(m.boardNumber || 1);
    setMatchNumber(m.matchNumber || 1);
    setScheduledDate(toLocalDatePart(m.scheduledTime));
    setScheduledTime(toLocalTimePart(m.scheduledTime));
    setRefereeName(m.refereeName || 'Sunil Deshmukh (Chief Umpire)');
    setTargetPoints(m.targetPoints || 25);
    setMaxBoards(m.maxBoards || 3);
    setStatus(m.status);
    setPlayerAId(m.playerAId);
    setPlayerAName(m.playerAName);
    setPlayerAClub(m.playerAClub || '');
    setPlayerAPhoto(m.playerAPhoto);
    setPlayerBId(m.playerBId);
    setPlayerBName(m.playerBName);
    setPlayerBClub(m.playerBClub || '');
    setPlayerBPhoto(m.playerBPhoto);
  };

  useEffect(() => {
    if (!isOpen) return;
    setFeedback(null);
    setError(null);
    setConfirmDelete(false);
    setShowAutoScheduler(false);
    const defStart = getDefaultScheduleStart(tournament);
    setAutoStartDate(defStart.date);
    setAutoStartTime(defStart.time);

    const unsub = CarromDbService.subscribeRegistrations(tournament.id, (list) => {
      setRegistrations(list);
    });

    const tMatches = matches
      .filter((m) => m.tournamentId === tournament.id)
      .sort((a, b) => a.roundIndex - b.roundIndex || a.matchNumber - b.matchNumber);

    const target =
      (initialMatchId && tMatches.find((m) => m.id === initialMatchId)) || tMatches[0] || null;
    if (target) {
      loadMatchIntoForm(target);
    } else {
      setIsAddingCustom(true);
      setSelectedMatchId(null);
    }

    return () => unsub();
  }, [isOpen, tournament.id, initialMatchId]);

  if (!isOpen) return null;

  const startNewCustomFixture = () => {
    setIsAddingCustom(true);
    setSelectedMatchId(null);
    setConfirmDelete(false);
    setError(null);
    setFeedback(null);

    const nextBoard = tournamentMatches.length + 1;
    const { roundName: defaultRound, roundIndex: defaultIdx } = getRoundMetaForDrawSize(
      Math.max(2, tournamentMatches.length * 2),
      nextBoard
    );
    setCategory(tournament.categories[0] || "Men's Singles");
    setRoundName(defaultRound);
    setRoundIndex(defaultIdx);
    setBoardNumber(nextBoard);
    setMatchNumber(nextBoard);
    const nextSlotIso = computeNextAvailableSlotIso();
    setScheduledDate(toLocalDatePart(nextSlotIso));
    setScheduledTime(toLocalTimePart(nextSlotIso));
    setStatus('scheduled');
    setTargetPoints(25);
    setMaxBoards(3);

    const p1 = playerPoolOptions[0];
    const p2 = playerPoolOptions[1];
    setPlayerAId(p1?.uid || `custom-a-${Date.now()}`);
    setPlayerAName(p1?.name || '');
    setPlayerAClub(p1?.club || tournament.city || 'Club');
    setPlayerAPhoto(p1?.photoURL);

    setPlayerBId(p2?.uid || `custom-b-${Date.now()}`);
    setPlayerBName(p2?.name || '');
    setPlayerBClub(p2?.club || tournament.city || 'Club');
    setPlayerBPhoto(p2?.photoURL);
  };

  const handleSelectPlayerFromPool = (side: 'A' | 'B', selectedUid: string) => {
    if (selectedUid === 'bye') {
      const byeId = `bye-${Date.now()}-${side}`;
      if (side === 'A') {
        setPlayerAId(byeId);
        setPlayerAName('BYE (Auto Advance)');
        setPlayerAClub('Tournament Bye');
        setPlayerAPhoto(undefined);
      } else {
        setPlayerBId(byeId);
        setPlayerBName('BYE (Auto Advance)');
        setPlayerBClub('Tournament Bye');
        setPlayerBPhoto(undefined);
      }
      return;
    }

    const found = playerPoolOptions.find((p) => p.uid === selectedUid);
    if (!found) return;
    if (side === 'A') {
      setPlayerAId(found.uid);
      setPlayerAName(found.name);
      setPlayerAClub(found.club);
      setPlayerAPhoto(found.photoURL);
    } else {
      setPlayerBId(found.uid);
      setPlayerBName(found.name);
      setPlayerBClub(found.club);
      setPlayerBPhoto(found.photoURL);
    }
  };

  const handleSwapPlayers = () => {
    const tmpId = playerAId;
    const tmpName = playerAName;
    const tmpClub = playerAClub;
    const tmpPhoto = playerAPhoto;

    setPlayerAId(playerBId);
    setPlayerAName(playerBName);
    setPlayerAClub(playerBClub);
    setPlayerAPhoto(playerBPhoto);

    setPlayerBId(tmpId);
    setPlayerBName(tmpName);
    setPlayerBClub(tmpClub);
    setPlayerBPhoto(tmpPhoto);
  };

  const computeNextAvailableSlotIso = (): string => {
    const timestamps = tournamentMatches
      .filter((m) => m.status !== 'completed')
      .map((m) => new Date(m.scheduledTime).getTime())
      .filter((ts) => !Number.isNaN(ts));
    if (timestamps.length > 0) {
      const latest = Math.max(...timestamps);
      return new Date(latest + 30 * 60 * 1000).toISOString();
    }
    return getDefaultScheduleStart(tournament).iso;
  };

  const handleShiftSelectedTime = (deltaMinutes: number) => {
    const currentIso = combineLocalDateTimeToIso(scheduledDate, scheduledTime);
    const shifted = new Date(new Date(currentIso).getTime() + deltaMinutes * 60 * 1000).toISOString();
    setScheduledDate(toLocalDatePart(shifted));
    setScheduledTime(toLocalTimePart(shifted));
  };

  const handleAutoFillSingleSlot = () => {
    const nextIso = computeNextAvailableSlotIso();
    setScheduledDate(toLocalDatePart(nextIso));
    setScheduledTime(toLocalTimePart(nextIso));
  };

  const schedulableMatches = visibleMatches.filter((m) => m.status !== 'completed');

  const handleBatchAutoSchedule = async () => {
    if (schedulableMatches.length === 0) {
      setError('No scheduled or live matches found in the current filter to auto-schedule.');
      return;
    }

    setError(null);
    setFeedback(null);
    setIsAutoScheduling(true);

    const baseIso = combineLocalDateTimeToIso(autoStartDate, autoStartTime);
    const updates = schedulableMatches.map((m, idx) => {
      const slot = computeAutoSlot(idx, baseIso, autoIntervalMinutes, autoParallelBoards);
      return {
        matchId: m.id,
        scheduledTime: slot.scheduledTime,
        ...(autoAssignBoards ? { boardNumber: slot.boardNumber } : {})
      };
    });

    try {
      const res = await CarromDbService.updateMatchSchedulesBatch(updates, {
        tournament,
        notifyPlayers
      });
      // Sync currently selected match form if it was part of the batch update
      const selectedUpdate = updates.find((u) => u.matchId === selectedMatchId);
      if (selectedUpdate) {
        setScheduledDate(toLocalDatePart(selectedUpdate.scheduledTime));
        setScheduledTime(toLocalTimePart(selectedUpdate.scheduledTime));
        if (selectedUpdate.boardNumber !== undefined) {
          setBoardNumber(selectedUpdate.boardNumber);
        }
      }
      setFeedback(
        `Auto-scheduled ${res.updatedCount} match${res.updatedCount === 1 ? '' : 'es'} starting ${formatMatchDateTime(
          baseIso
        )} (${autoParallelBoards} board${autoParallelBoards === 1 ? '' : 's'}, ${autoIntervalMinutes}m gap).`
      );
      setShowAutoScheduler(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to auto-schedule matches.');
    } finally {
      setIsAutoScheduling(false);
    }
  };

  const handleSaveFixture = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanA = playerAName.trim();
    const cleanB = playerBName.trim();
    if (!cleanA || !cleanB) {
      setError('Both Player A and Player B names are required.');
      return;
    }
    if (cleanA.toLowerCase() === cleanB.toLowerCase() && !cleanA.toLowerCase().includes('bye')) {
      setError('Player A and Player B cannot be the same player.');
      return;
    }

    setError(null);
    setFeedback(null);
    setIsSaving(true);

    const scheduledIso = combineLocalDateTimeToIso(scheduledDate, scheduledTime);

    const effectiveAId = playerAId.trim() || `custom-a-${Date.now()}`;
    const effectiveBId = playerBId.trim() || `custom-b-${Date.now()}`;

    try {
      if (isAddingCustom || !selectedMatchId) {
        const nowTs = Date.now();
        const isByeMatch =
          effectiveAId.startsWith('bye-') || effectiveBId.startsWith('bye-');
        const winnerIsA = !effectiveAId.startsWith('bye-');

        const newMatch: CarromMatch = {
          id: `match-${tournament.id}-mod-${nowTs}`,
          tournamentId: tournament.id,
          tournamentName: tournament.name,
          category,
          roundName: roundName.trim() || 'Qualifier',
          roundIndex: Number(roundIndex),
          matchNumber: Math.max(1, Number(matchNumber) || 1),
          boardNumber: Math.max(1, Number(boardNumber) || 1),
          playerAId: effectiveAId,
          playerAName: cleanA,
          ...(playerAPhoto ? { playerAPhoto } : {}),
          playerAClub: playerAClub.trim() || tournament.city || 'Club',
          playerBId: effectiveBId,
          playerBName: cleanB,
          ...(playerBPhoto ? { playerBPhoto } : {}),
          playerBClub: playerBClub.trim() || tournament.city || 'Club',
          refereeId: 'referee-1',
          refereeName: refereeName.trim() || 'Sunil Deshmukh (Chief Umpire)',
          status: isByeMatch ? 'completed' : status,
          scoreA: isByeMatch ? (winnerIsA ? 25 : 0) : 0,
          scoreB: isByeMatch ? (!winnerIsA ? 25 : 0) : 0,
          boardsWonA: isByeMatch ? (winnerIsA ? 2 : 0) : 0,
          boardsWonB: isByeMatch ? (!winnerIsA ? 2 : 0) : 0,
          ...(isByeMatch
            ? {
                winnerId: winnerIsA ? effectiveAId : effectiveBId,
                winnerName: winnerIsA ? cleanA : cleanB,
                completedAt: new Date().toISOString(),
                refereeNotes: 'Official BYE advancement'
              }
            : {}),
          currentBoard: 1,
          maxBoards: Math.max(1, Number(maxBoards) || 3),
          targetPoints: Math.max(10, Number(targetPoints) || 25),
          rulebookId: tournament.rulebookVersion || 'icf-laws-2024',
          scheduledTime: scheduledIso,
          createdAt: new Date().toISOString()
        };

        await CarromDbService.createCustomFixture(newMatch, {
          tournament,
          notifyPlayers
        });
        setFeedback(`Added new fixture: ${cleanA} vs ${cleanB} (Board #${newMatch.boardNumber}).`);
        loadMatchIntoForm(newMatch);
      } else {
        const existingMatch = tournamentMatches.find((m) => m.id === selectedMatchId);
        const shouldResetResult =
          existingMatch?.status === 'completed' && status !== 'completed';

        const updates: Partial<CarromMatch> = {
          category,
          roundName: roundName.trim() || 'Match',
          roundIndex: Number(roundIndex),
          boardNumber: Math.max(1, Number(boardNumber) || 1),
          matchNumber: Math.max(1, Number(matchNumber) || 1),
          scheduledTime: scheduledIso,
          refereeName: refereeName.trim() || 'Sunil Deshmukh (Chief Umpire)',
          targetPoints: Math.max(10, Number(targetPoints) || 25),
          maxBoards: Math.max(1, Number(maxBoards) || 3),
          status,
          playerAId: effectiveAId,
          playerAName: cleanA,
          playerAClub: playerAClub.trim() || tournament.city || 'Club',
          ...(playerAPhoto ? { playerAPhoto } : {}),
          playerBId: effectiveBId,
          playerBName: cleanB,
          playerBClub: playerBClub.trim() || tournament.city || 'Club',
          ...(playerBPhoto ? { playerBPhoto } : {}),
          ...(shouldResetResult ? { scoreA: 0, scoreB: 0, boardsWonA: 0, boardsWonB: 0 } : {})
        };

        await CarromDbService.modifyMatchFixture(selectedMatchId, updates, {
          tournament,
          clearResultFields: shouldResetResult,
          notifyPlayers
        });
        setFeedback(`Fixture updated: ${cleanA} vs ${cleanB} on Board #${updates.boardNumber}.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save fixture modifications.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteSelected = async () => {
    if (!selectedMatchId) return;
    setError(null);
    setFeedback(null);
    setIsSaving(true);
    try {
      await CarromDbService.deleteMatchFixture(selectedMatchId);
      setConfirmDelete(false);
      const remaining = tournamentMatches.filter((m) => m.id !== selectedMatchId);
      if (remaining.length > 0) {
        loadMatchIntoForm(remaining[0]);
      } else {
        startNewCustomFixture();
      }
      setFeedback('Fixture removed from tournament draw.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete fixture.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <div className="bg-[#12151C] border border-white/10 rounded-2xl max-w-4xl w-full p-4 sm:p-6 text-slate-100 shadow-2xl my-auto max-h-[94dvh] flex flex-col">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 sm:gap-4 pb-3 border-b border-white/[0.08]">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div className="p-2 rounded-xl bg-amber-500/15 text-amber-400 shrink-0">
              <SlidersHorizontal className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-base text-white">Fixture Modifier Studio</h3>
              <p className="text-xs text-slate-400 truncate">
                {tournament.name} · Swap players, reassign boards &amp; timings, or add custom matchups
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] shrink-0"
            aria-label="Close fixture modifier"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body Split Layout */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 sm:gap-4 pt-3 sm:pt-4 flex-1 overflow-y-auto min-h-0">
          {/* Left Rail: Match List Selector */}
          <div className="md:col-span-5 bg-[#0B0D11] border border-white/[0.08] rounded-xl p-3 flex flex-col gap-3 max-h-56 md:max-h-[68vh] min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as 'all' | TournamentCategory)}
                className="flex-1 min-w-[120px] bg-[#151922] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-amber-500"
              >
                <option value="all">All Categories ({tournamentMatches.length})</option>
                {tournament.categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat} ({tournamentMatches.filter((m) => m.category === cat).length})
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowAutoScheduler((prev) => !prev)}
                  className={`px-2.5 py-1.5 rounded-lg border font-semibold text-xs flex items-center gap-1 transition-colors ${
                    showAutoScheduler
                      ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                      : 'bg-[#151922] border-white/10 text-slate-200 hover:border-white/25'
                  }`}
                  title="Automatically assign dates and times to scheduled matches"
                >
                  <Wand2 className="w-3.5 h-3.5 text-amber-400" />
                  Auto-Time
                </button>

                <button
                  type="button"
                  onClick={startNewCustomFixture}
                  className="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center gap-1 shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add
                </button>
              </div>
            </div>

            {showAutoScheduler && (
              <div className="bg-[#12151C] border border-amber-500/30 rounded-xl p-3 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-amber-300 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5" />
                    Auto-Schedule Matches
                  </span>
                  <span className="text-[10px] text-slate-400 tabular-nums">
                    {schedulableMatches.length} eligible
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-1">Start Date</label>
                    <input
                      type="date"
                      value={autoStartDate}
                      onChange={(e) => setAutoStartDate(e.target.value)}
                      className="w-full bg-[#0B0D11] border border-white/10 rounded-lg px-2 py-1 text-[11px] text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-1">Start Time</label>
                    <input
                      type="time"
                      value={autoStartTime}
                      onChange={(e) => setAutoStartTime(e.target.value)}
                      className="w-full bg-[#0B0D11] border border-white/10 rounded-lg px-2 py-1 text-[11px] text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-1">Gap</label>
                    <select
                      value={autoIntervalMinutes}
                      onChange={(e) => setAutoIntervalMinutes(Number(e.target.value))}
                      className="w-full bg-[#0B0D11] border border-white/10 rounded-lg px-2 py-1 text-[11px] text-white"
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
                    <label className="block text-[10px] text-slate-400 mb-1">Boards</label>
                    <select
                      value={autoParallelBoards}
                      onChange={(e) => setAutoParallelBoards(Number(e.target.value))}
                      className="w-full bg-[#0B0D11] border border-white/10 rounded-lg px-2 py-1 text-[11px] text-white"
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

                <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoAssignBoards}
                    onChange={(e) => setAutoAssignBoards(e.target.checked)}
                    className="rounded border-white/20 bg-slate-900 text-amber-500"
                  />
                  <span>Also sync Board #1–#{autoParallelBoards}</span>
                </label>

                <button
                  type="button"
                  disabled={isAutoScheduling || schedulableMatches.length === 0}
                  onClick={handleBatchAutoSchedule}
                  className="w-full py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs disabled:opacity-50"
                >
                  {isAutoScheduling
                    ? 'Applying Schedule...'
                    : `Apply Auto Date & Time (${schedulableMatches.length})`}
                </button>
              </div>
            )}

            <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
              {visibleMatches.length === 0 ? (
                <div className="text-center py-8 px-3 space-y-2 text-xs text-slate-400">
                  <div>No published fixtures in this category yet.</div>
                  {onOpenFixtureGenerator && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenFixtureGenerator(tournament);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-amber-300 font-semibold inline-flex items-center gap-1"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      Auto-Generate Draw
                    </button>
                  )}
                </div>
              ) : (
                visibleMatches.map((m) => {
                  const isSelected = !isAddingCustom && selectedMatchId === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => loadMatchIntoForm(m)}
                      className={`w-full text-left p-2.5 rounded-lg border transition-colors text-xs ${
                        isSelected
                          ? 'bg-amber-500/15 border-amber-400/60 text-white'
                          : 'bg-[#151922] border-white/[0.06] text-slate-300 hover:border-white/20'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[10px] mb-1">
                        <span className="font-bold text-amber-400">
                          Board #{m.boardNumber || 1} · {m.roundName}
                        </span>
                        <span
                          className={`uppercase font-semibold px-1.5 py-0.5 rounded ${
                            m.status === 'completed'
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : m.status === 'live'
                              ? 'bg-rose-500/20 text-rose-300'
                              : 'bg-white/[0.06] text-slate-400'
                          }`}
                        >
                          {m.status}
                        </span>
                      </div>
                      <div className="font-semibold text-white truncate">
                        {m.playerAName} <span className="text-slate-500 font-normal">vs</span>{' '}
                        {m.playerBName}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5 flex items-center gap-1">
                        <Clock className="w-2.5 h-2.5" />
                        {new Date(m.scheduledTime).toLocaleString([], {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit'
                        })}
                        <span>· {m.category}</span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Panel: Selected Fixture Editor */}
          <form
            onSubmit={handleSaveFixture}
            className="md:col-span-7 bg-[#0B0D11] border border-white/[0.08] rounded-xl p-3.5 sm:p-4 space-y-3.5 text-xs md:overflow-y-auto md:max-h-[68vh] min-w-0"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/[0.06]">
              <div className="font-bold text-sm text-white">
                {isAddingCustom ? 'Add New Custom Fixture' : 'Edit Selected Fixture'}
              </div>
              {!isAddingCustom && selectedMatchId && (
                <div className="flex items-center gap-1.5">
                  {confirmDelete ? (
                    <>
                      <button
                        type="button"
                        onClick={handleDeleteSelected}
                        disabled={isSaving}
                        className="px-2.5 py-1 rounded-md bg-rose-600 hover:bg-rose-500 text-white font-bold text-[11px]"
                      >
                        Confirm Remove
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="px-2 py-1 rounded-md bg-white/10 text-slate-300 text-[11px]"
                      >
                        Keep
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      className="px-2.5 py-1 rounded-md bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 font-semibold text-[11px] flex items-center gap-1"
                    >
                      <Trash2 className="w-3 h-3" />
                      Remove Fixture
                    </button>
                  )}
                </div>
              )}
            </div>

            {feedback && (
              <div className="bg-emerald-950/40 border border-emerald-500/40 rounded-lg p-2.5 text-emerald-200 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{feedback}</span>
              </div>
            )}

            {error && (
              <div className="bg-rose-950/40 border border-rose-500/40 rounded-lg p-2.5 text-rose-200 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Players Pairings + Quick Swap */}
            <div className="bg-[#12151C] border border-white/[0.08] rounded-xl p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-slate-300">Matchup Competitors</span>
                <button
                  type="button"
                  onClick={handleSwapPlayers}
                  className="px-2.5 py-1 rounded-md bg-white/[0.07] hover:bg-white/[0.12] text-amber-300 font-semibold text-[11px] flex items-center gap-1"
                >
                  <ArrowLeftRight className="w-3 h-3" />
                  Swap Sides (A ↔ B)
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Player A */}
                <div className="space-y-1.5">
                  <label className="block text-[11px] text-slate-400 font-semibold">
                    Player A (White)
                  </label>
                  <select
                    value=""
                    onChange={(e) => handleSelectPlayerFromPool('A', e.target.value)}
                    className="w-full bg-[#0B0D11] border border-white/10 rounded-lg px-2.5 py-1.5 text-[11px] text-slate-300"
                  >
                    <option value="">Pick from registered players...</option>
                    {playerPoolOptions.map((p) => (
                      <option key={`a-${p.uid}`} value={p.uid}>
                        {p.name} {p.category ? `(${p.category})` : ''}
                      </option>
                    ))}
                    <option value="bye">BYE (Auto Advance)</option>
                  </select>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    placeholder="Player A Name"
                    value={playerAName}
                    onChange={(e) => {
                      setPlayerAName(e.target.value);
                      if (!playerAId || playerAId.startsWith('bye-')) {
                        setPlayerAId(`custom-a-${Date.now()}`);
                      }
                    }}
                    className="w-full bg-[#0B0D11] border border-white/10 rounded-lg px-2.5 py-1.5 text-white font-semibold"
                  />
                </div>

                {/* Player B */}
                <div className="space-y-1.5">
                  <label className="block text-[11px] text-slate-400 font-semibold">
                    Player B (Black)
                  </label>
                  <select
                    value=""
                    onChange={(e) => handleSelectPlayerFromPool('B', e.target.value)}
                    className="w-full bg-[#0B0D11] border border-white/10 rounded-lg px-2.5 py-1.5 text-[11px] text-slate-300"
                  >
                    <option value="">Pick from registered players...</option>
                    {playerPoolOptions.map((p) => (
                      <option key={`b-${p.uid}`} value={p.uid}>
                        {p.name} {p.category ? `(${p.category})` : ''}
                      </option>
                    ))}
                    <option value="bye">BYE (Auto Advance)</option>
                  </select>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    placeholder="Player B Name"
                    value={playerBName}
                    onChange={(e) => {
                      setPlayerBName(e.target.value);
                      if (!playerBId || playerBId.startsWith('bye-')) {
                        setPlayerBId(`custom-b-${Date.now()}`);
                      }
                    }}
                    className="w-full bg-[#0B0D11] border border-white/10 rounded-lg px-2.5 py-1.5 text-white font-semibold"
                  />
                </div>
              </div>
            </div>

            {/* Match Metadata Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] text-slate-400 font-semibold mb-1">
                  Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as TournamentCategory)}
                  className="w-full bg-[#12151C] border border-white/10 rounded-lg px-2.5 py-1.5 text-white"
                >
                  {tournament.categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 font-semibold mb-1">
                  Round Name
                </label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={roundName}
                  onChange={(e) => setRoundName(e.target.value)}
                  className="w-full bg-[#12151C] border border-white/10 rounded-lg px-2.5 py-1.5 text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 font-semibold mb-1">
                  Stage Level
                </label>
                <select
                  value={roundIndex}
                  onChange={(e) => setRoundIndex(Number(e.target.value))}
                  className="w-full bg-[#12151C] border border-white/10 rounded-lg px-2.5 py-1.5 text-white"
                >
                  <option value={0}>Round of 32</option>
                  <option value={1}>Round of 16</option>
                  <option value={2}>Quarterfinals</option>
                  <option value={3}>Semifinals</option>
                  <option value={4}>Grand Final</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 font-semibold mb-1">
                  Board #
                </label>
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={boardNumber}
                  onChange={(e) => setBoardNumber(Number(e.target.value))}
                  className="w-full bg-[#12151C] border border-white/10 rounded-lg px-2.5 py-1.5 text-white font-mono"
                />
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 font-semibold mb-1">
                  Match Order #
                </label>
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={matchNumber}
                  onChange={(e) => setMatchNumber(Number(e.target.value))}
                  className="w-full bg-[#12151C] border border-white/10 rounded-lg px-2.5 py-1.5 text-white font-mono"
                />
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 font-semibold mb-1">
                  Status
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as MatchStatus)}
                  className="w-full bg-[#12151C] border border-white/10 rounded-lg px-2.5 py-1.5 text-white"
                >
                  <option value="scheduled">Scheduled</option>
                  <option value="live">Live Now</option>
                  <option value="completed">Completed</option>
                </select>
              </div>

              <div className="sm:col-span-2 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <label className="block text-[11px] text-slate-400 font-semibold">
                    Match Date &amp; Time (Manual)
                  </label>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={handleAutoFillSingleSlot}
                      className="px-1.5 py-0.5 rounded bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 text-[10px] font-semibold"
                    >
                      Auto Next Slot
                    </button>
                    <button
                      type="button"
                      onClick={() => handleShiftSelectedTime(30)}
                      className="px-1.5 py-0.5 rounded bg-white/[0.07] hover:bg-white/[0.12] text-slate-300 text-[10px] font-medium tabular-nums"
                    >
                      +30m
                    </button>
                    <button
                      type="button"
                      onClick={() => handleShiftSelectedTime(60)}
                      className="px-1.5 py-0.5 rounded bg-white/[0.07] hover:bg-white/[0.12] text-slate-300 text-[10px] font-medium tabular-nums"
                    >
                      +1h
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    type="date"
                    aria-label="Match Date"
                    value={scheduledDate}
                    onChange={(e) => setScheduledDate(e.target.value)}
                    className="w-full bg-[#12151C] border border-white/10 rounded-lg px-2.5 py-1.5 text-white tabular-nums"
                  />
                  <input
                    type="time"
                    aria-label="Match Time"
                    value={scheduledTime}
                    onChange={(e) => setScheduledTime(e.target.value)}
                    className="w-full bg-[#12151C] border border-white/10 rounded-lg px-2.5 py-1.5 text-white tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 font-semibold mb-1">
                  Target Points / Boards
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    type="number"
                    min={10}
                    max={99}
                    title="Target Points"
                    value={targetPoints}
                    onChange={(e) => setTargetPoints(Number(e.target.value))}
                    className="w-full bg-[#12151C] border border-white/10 rounded-lg px-2 py-1.5 text-white font-mono"
                  />
                  <input
                    type="number"
                    min={1}
                    max={9}
                    title="Max Boards"
                    value={maxBoards}
                    onChange={(e) => setMaxBoards(Number(e.target.value))}
                    className="w-full bg-[#12151C] border border-white/10 rounded-lg px-2 py-1.5 text-white font-mono"
                  />
                </div>
              </div>

              <div className="sm:col-span-3">
                <label className="block text-[11px] text-slate-400 font-semibold mb-1">
                  Assigned Umpire / Referee
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={refereeName}
                  onChange={(e) => setRefereeName(e.target.value)}
                  className="w-full bg-[#12151C] border border-white/10 rounded-lg px-2.5 py-1.5 text-white"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 bg-[#12151C] border border-white/[0.08] rounded-lg p-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={notifyPlayers}
                onChange={(e) => setNotifyPlayers(e.target.checked)}
                className="rounded border-white/20 bg-slate-900 text-amber-500 focus:ring-amber-500"
              />
              <Bell className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="text-[11px] text-slate-300">
                Notify scheduled players about this updated board / opponent / time
              </span>
            </label>

            <div className="pt-2 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg border border-white/10 text-slate-300 hover:bg-white/[0.05] font-semibold"
              >
                Done
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold flex items-center gap-1.5 disabled:opacity-50"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {isSaving
                  ? 'Saving...'
                  : isAddingCustom
                  ? 'Add Custom Fixture'
                  : 'Save Fixture Changes'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
