import React, { useEffect, useMemo, useState } from 'react';
import { Tournament, CarromMatch, RankingRecord } from '../types';
import { ChevronRight, User as UserIcon, Clock } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface HomeViewProps {
  tournaments: Tournament[];
  liveMatches: CarromMatch[];
  matches: CarromMatch[];
  rankings: RankingRecord[];
  onSelectTournament: (t: Tournament) => void;
  onSelectMatch: (m: CarromMatch) => void;
  onSelectPlayer: (playerId: string) => void;
  onQuickAction: (action: 'host' | 'find' | 'register' | 'live') => void;
  onOpenProfile?: () => void;
}

const ROLE_LABELS: Record<string, string> = {
  player: 'Player',
  organiser: 'Organiser',
  referee: 'Umpire',
  superadmin: 'Federation Admin',
  admin: 'Admin',
};

const getInitials = (name?: string): string => {
  if (!name) return 'U';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

const formatShortDate = (iso?: string): string => {
  if (!iso) return 'TBD';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'TBD';
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  });
};

const formatShortTime = (iso?: string): string => {
  if (!iso) return 'Time TBD';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Time TBD';
  return date.toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
  });
};

export const HomeView: React.FC<HomeViewProps> = ({
  tournaments,
  liveMatches,
  matches,
  onSelectTournament,
  onSelectMatch,
  onSelectPlayer,
  onQuickAction,
  onOpenProfile,
}) => {
  const { currentUser } = useAuth();
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    setAvatarFailed(false);
  }, [currentUser?.uid, currentUser?.photoURL]);

  // Merge matches and liveMatches safely by id so no active fixture is ever missed
  const allMatches = useMemo(() => {
    const byId = new Map<string, CarromMatch>();
    matches.forEach((m) => byId.set(m.id, m));
    liveMatches.forEach((m) => {
      if (!byId.has(m.id)) byId.set(m.id, m);
    });
    return Array.from(byId.values());
  }, [matches, liveMatches]);

  const isUserInMatch = useMemo(() => {
    const uid = currentUser?.uid;
    const normalizedName = currentUser?.displayName?.trim().toLowerCase() || '';

    return (m: CarromMatch): { involved: boolean; role: 'playerA' | 'playerB' | 'referee' | null } => {
      if (!currentUser) return { involved: false, role: null };

      const nameA = (m.playerAName || '').trim().toLowerCase();
      const nameB = (m.playerBName || '').trim().toLowerCase();
      const refName = (m.refereeName || '').trim().toLowerCase();

      if ((uid && m.playerAId === uid) || (normalizedName && nameA === normalizedName)) {
        return { involved: true, role: 'playerA' };
      }
      if ((uid && m.playerBId === uid) || (normalizedName && nameB === normalizedName)) {
        return { involved: true, role: 'playerB' };
      }
      if (
        (uid && m.refereeId === uid) ||
        (normalizedName && refName && refName === normalizedName)
      ) {
        return { involved: true, role: 'referee' };
      }
      return { involved: false, role: null };
    };
  }, [currentUser]);

  const { allUpcomingMatches, myUpcomingMatches, myCompletedCount } = useMemo(() => {
    const upcoming = allMatches
      .filter((m) => m.status === 'live' || m.status === 'scheduled')
      .sort((a, b) => {
        if (a.status === 'live' && b.status !== 'live') return -1;
        if (a.status !== 'live' && b.status === 'live') return 1;
        const timeA = new Date(a.scheduledTime || a.createdAt || 0).getTime();
        const timeB = new Date(b.scheduledTime || b.createdAt || 0).getTime();
        return timeA - timeB;
      });

    const mine = upcoming.filter((m) => isUserInMatch(m).involved);
    const completed = allMatches.filter(
      (m) => m.status === 'completed' && isUserInMatch(m).involved
    ).length;

    return {
      allUpcomingMatches: upcoming,
      myUpcomingMatches: mine,
      myCompletedCount: completed,
    };
  }, [allMatches, isUserInMatch]);

  const [scope, setScope] = useState<'mine' | 'all'>(() =>
    myUpcomingMatches.length > 0 ? 'mine' : 'all'
  );
  const [hasManualSwitch, setHasManualSwitch] = useState(false);

  // Reset filter intelligently when switching accounts
  useEffect(() => {
    setHasManualSwitch(false);
    setScope(myUpcomingMatches.length > 0 ? 'mine' : 'all');
  }, [currentUser?.uid]);

  // If user hasn't manually toggled and live data arrives later from Firestore, switch to 'mine' when matches appear
  useEffect(() => {
    if (!hasManualSwitch) {
      setScope(myUpcomingMatches.length > 0 ? 'mine' : 'all');
    }
  }, [myUpcomingMatches.length, hasManualSwitch]);

  const nextMatch = myUpcomingMatches[0] || null;
  const nextMatchRelation = nextMatch ? isUserInMatch(nextMatch) : null;
  const nextMatchTournament = nextMatch
    ? tournaments.find((t) => t.id === nextMatch.tournamentId) || null
    : null;

  const visibleMatches = scope === 'mine' ? myUpcomingMatches : allUpcomingMatches;
  const myLiveCount = myUpcomingMatches.filter((m) => m.status === 'live').length;
  const allLiveCount = allUpcomingMatches.filter((m) => m.status === 'live').length;
  const allScheduledCount = allUpcomingMatches.filter((m) => m.status === 'scheduled').length;

  const roleLabel = currentUser?.role ? ROLE_LABELS[currentUser.role] || currentUser.role : 'Player';
  const userMetaLine = [
    roleLabel,
    currentUser?.club,
    currentUser?.city && currentUser?.state
      ? `${currentUser.city}, ${currentUser.state}`
      : currentUser?.state || currentUser?.city,
  ]
    .filter(Boolean)
    .join(' · ');

  const handleOpenProfile = () => {
    if (onOpenProfile) {
      onOpenProfile();
    } else if (currentUser) {
      onSelectPlayer(currentUser.uid);
    }
  };

  const statCells = currentUser?.stats
    ? [
        {
          label: 'Rank',
          value: currentUser.stats.currentRank ? `#${currentUser.stats.currentRank}` : '—',
          subtext: currentUser.stats.tier
            ? `${currentUser.stats.tier.charAt(0).toUpperCase()}${currentUser.stats.tier.slice(1)} tier`
            : 'Unranked',
        },
        {
          label: 'Rating Points',
          value: currentUser.stats.points.toLocaleString('en-IN'),
          subtext: `${currentUser.stats.titlesWon} ${currentUser.stats.titlesWon === 1 ? 'title' : 'titles'} won`,
        },
        {
          label: 'Win Rate',
          value: `${currentUser.stats.winRate}%`,
          subtext: `${currentUser.stats.matchesWon}W · ${currentUser.stats.matchesLost}L`,
        },
        {
          label: 'Upcoming',
          value: String(myUpcomingMatches.length),
          subtext: myLiveCount > 0 ? `${myLiveCount} live now` : 'Assigned to you',
        },
      ]
    : [
        {
          label: 'Your Upcoming',
          value: String(myUpcomingMatches.length),
          subtext: myLiveCount > 0 ? `${myLiveCount} live now` : 'Assigned to you',
        },
        {
          label: 'Live Boards',
          value: String(allLiveCount),
          subtext: 'In progress',
        },
        {
          label: 'Scheduled',
          value: String(allScheduledCount),
          subtext: 'Upcoming queue',
        },
        {
          label: 'Completed',
          value: String(myCompletedCount),
          subtext: 'Your finished matches',
        },
      ];

  return (
    <div className="max-w-4xl mx-auto space-y-6 sm:space-y-8 pb-6 sm:pb-10 min-w-0">
      {/* 1. Minimalist User Header & Personal Stat Strip */}
      <section className="space-y-5">
        <div className="flex items-center justify-between gap-3 sm:gap-4 min-w-0">
          <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
            {currentUser?.photoURL && !avatarFailed ? (
              <img
                src={currentUser.photoURL}
                alt={currentUser.displayName}
                referrerPolicy="no-referrer"
                onError={() => setAvatarFailed(true)}
                className="w-12 h-12 sm:w-14 sm:h-14 rounded-full object-cover ring-1 ring-white/10 shrink-0 bg-[#12151C]"
              />
            ) : (
              <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-[#12151C] ring-1 ring-white/10 flex items-center justify-center text-sm sm:text-base font-semibold text-amber-400 shrink-0">
                {getInitials(currentUser?.displayName)}
              </div>
            )}

            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-semibold text-white tracking-tight truncate">
                {currentUser?.displayName || 'Player'}
              </h1>
              <p className="text-xs sm:text-sm text-slate-400 truncate mt-0.5">
                {userMetaLine || 'CarromHero Member'}
              </p>
            </div>
          </div>

          {currentUser && (
            <div className="flex items-center gap-2 shrink-0">
              {currentUser.isAvailable ? (
                <div
                  onClick={handleOpenProfile}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 font-semibold text-xs cursor-pointer hover:bg-emerald-500/25 transition-colors"
                  title="Click to manage your available play time"
                >
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                  <span className="truncate max-w-[200px]">
                    Available: {currentUser.availableTimeSlot || 'Ready to Play'}
                  </span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleOpenProfile}
                  className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-white/[0.1] hover:border-white/20 bg-[#12151C] hover:bg-white/[0.04] text-xs text-slate-400 hover:text-white transition-colors"
                >
                  <Clock className="w-3.5 h-3.5 text-slate-500" />
                  Set Availability
                </button>
              )}

              <button
                type="button"
                onClick={handleOpenProfile}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-lg border border-white/[0.1] hover:border-white/20 bg-[#12151C] hover:bg-white/[0.04] text-xs sm:text-sm font-medium text-slate-200 hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                <UserIcon className="w-3.5 h-3.5 text-slate-400" />
                Profile
              </button>
            </div>
          )}
        </div>

        {/* Hairline 4-Cell Personal Stat Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-white/[0.08] rounded-xl overflow-hidden border border-white/[0.08]">
          {statCells.map((cell) => (
            <div key={cell.label} className="bg-[#12151C] px-4 py-3.5 sm:px-5 sm:py-4 min-w-0">
              <p className="text-xs text-slate-400 truncate">{cell.label}</p>
              <p className="text-xl sm:text-2xl font-semibold text-white tabular-nums tracking-tight mt-1">
                {cell.value}
              </p>
              <p className="text-xs text-slate-500 tabular-nums truncate mt-0.5">{cell.subtext}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 2. Next Up Focal Strip (Only shown when the user has a personal live or scheduled match) */}
      {nextMatch && (
        <section className="bg-[#12151C] border border-white/[0.09] rounded-xl p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span
              className={
                nextMatch.status === 'live'
                  ? 'font-medium text-rose-400 tabular-nums'
                  : 'font-medium text-amber-400 tabular-nums'
              }
            >
              {nextMatch.status === 'live'
                ? `Live now · Board #${nextMatch.boardNumber}`
                : `Next up · ${formatShortDate(nextMatch.scheduledTime)} · ${formatShortTime(nextMatch.scheduledTime)}`}
            </span>
            <span className="text-slate-500 truncate max-w-full sm:max-w-[60%]">
              {nextMatch.roundName} · {nextMatch.category}
            </span>
          </div>

          <div className="mt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl font-semibold text-white tracking-tight truncate">
                {nextMatchRelation?.role === 'playerA'
                  ? `vs ${nextMatch.playerBName}`
                  : nextMatchRelation?.role === 'playerB'
                  ? `vs ${nextMatch.playerAName}`
                  : `${nextMatch.playerAName} vs ${nextMatch.playerBName}`}
              </h2>
              <p className="text-xs sm:text-sm text-slate-400 truncate mt-1">
                {nextMatch.tournamentName}
                {nextMatchRelation?.role === 'referee' ? ' · Officiating' : ''}
              </p>
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-4 pt-3 sm:pt-0 border-t sm:border-t-0 border-white/[0.06] shrink-0">
              {nextMatch.status === 'live' ? (
                <div className="text-left sm:text-right">
                  <p className="text-base sm:text-lg font-semibold text-white tabular-nums leading-tight">
                    {nextMatch.scoreA} – {nextMatch.scoreB}
                  </p>
                  <p className="text-xs text-slate-400 tabular-nums">
                    Board {nextMatch.currentBoard}/{nextMatch.maxBoards}
                  </p>
                </div>
              ) : (
                <div className="text-left sm:text-right">
                  <p className="text-sm font-medium text-slate-200 tabular-nums leading-tight">
                    Board #{nextMatch.boardNumber}
                  </p>
                  <p className="text-xs text-slate-500 tabular-nums">
                    {formatShortTime(nextMatch.scheduledTime)}
                  </p>
                </div>
              )}

              <div className="flex items-center gap-2 shrink-0">
                {nextMatchTournament && (
                  <button
                    type="button"
                    onClick={() => onSelectTournament(nextMatchTournament)}
                    className="px-3.5 py-2 rounded-lg border border-white/[0.12] hover:border-white/25 bg-[#161B24] hover:bg-white/[0.06] text-slate-200 hover:text-white font-medium text-xs sm:text-sm transition-colors whitespace-nowrap shrink-0"
                  >
                    Read Fixture
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onSelectMatch(nextMatch)}
                  className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs sm:text-sm transition-colors whitespace-nowrap shrink-0"
                >
                  {nextMatch.status === 'live' ? 'Open Scorecard' : 'Match Details'}
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 3. Upcoming Matches Schedule */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-baseline gap-2 min-w-0">
            <h2 className="text-base sm:text-lg font-semibold text-white tracking-tight">
              Upcoming Matches
            </h2>
            <span className="text-xs text-slate-500 tabular-nums">{visibleMatches.length}</span>
          </div>

          <div
            role="tablist"
            aria-label="Filter upcoming matches"
            className="inline-flex items-center bg-[#12151C] border border-white/[0.08] rounded-lg p-0.5 shrink-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={scope === 'mine'}
              onClick={() => {
                setHasManualSwitch(true);
                setScope('mine');
              }}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap tabular-nums ${
                scope === 'mine'
                  ? 'bg-white/[0.09] text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              My Matches ({myUpcomingMatches.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={scope === 'all'}
              onClick={() => {
                setHasManualSwitch(true);
                setScope('all');
              }}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap tabular-nums ${
                scope === 'all'
                  ? 'bg-white/[0.09] text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              All Upcoming ({allUpcomingMatches.length})
            </button>
          </div>
        </div>

        <div className="bg-[#12151C] border border-white/[0.08] rounded-xl overflow-hidden divide-y divide-white/[0.06]">
          {visibleMatches.length > 0 ? (
            visibleMatches.map((match) => {
              const relation = isUserInMatch(match);
              const isLive = match.status === 'live';

              return (
                <button
                  key={match.id}
                  type="button"
                  onClick={() => onSelectMatch(match)}
                  className="w-full text-left px-4 py-3.5 sm:px-5 sm:py-4 hover:bg-white/[0.025] transition-colors flex items-center justify-between gap-3 sm:gap-4 group min-w-0"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-sm sm:text-[15px] leading-snug truncate">
                      <span
                        className={
                          relation.role === 'playerA'
                            ? 'font-semibold text-amber-300 truncate'
                            : 'font-medium text-white truncate'
                        }
                      >
                        {match.playerAName}
                      </span>
                      <span className="text-slate-500 text-xs shrink-0">vs</span>
                      <span
                        className={
                          relation.role === 'playerB'
                            ? 'font-semibold text-amber-300 truncate'
                            : 'font-medium text-white truncate'
                        }
                      >
                        {match.playerBName}
                      </span>
                    </div>

                    <p className="text-xs text-slate-400 truncate mt-1">
                      {match.tournamentName} · {match.roundName} · Board #{match.boardNumber}
                      {relation.role === 'referee' ? ' · Umpire' : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
                    {isLive ? (
                      <div className="text-right">
                        <p className="text-sm font-semibold text-white tabular-nums leading-tight">
                          {match.scoreA} – {match.scoreB}
                        </p>
                        <p className="text-xs font-medium text-rose-400 tabular-nums mt-0.5">
                          Live · B{match.currentBoard}
                        </p>
                      </div>
                    ) : (
                      <div className="text-right">
                        <p className="text-xs sm:text-sm font-medium text-slate-200 tabular-nums leading-tight">
                          {formatShortDate(match.scheduledTime)}
                        </p>
                        <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                          {formatShortTime(match.scheduledTime)}
                        </p>
                      </div>
                    )}

                    <ChevronRight className="w-4 h-4 text-slate-600 group-hover:text-slate-300 transition-colors shrink-0" />
                  </div>
                </button>
              );
            })
          ) : (
            <div className="px-6 py-12 text-center">
              <p className="text-sm text-slate-400">
                {scope === 'mine' && allUpcomingMatches.length > 0
                  ? 'You have no upcoming matches assigned yet.'
                  : 'No upcoming matches scheduled right now.'}
              </p>
              <div className="mt-4">
                {scope === 'mine' && allUpcomingMatches.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setHasManualSwitch(true);
                      setScope('all');
                    }}
                    className="px-3.5 py-2 rounded-lg border border-white/[0.1] hover:border-white/20 text-xs sm:text-sm font-medium text-slate-200 hover:text-white transition-colors"
                  >
                    View all upcoming matches
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onQuickAction('find')}
                    className="px-3.5 py-2 rounded-lg border border-white/[0.1] hover:border-white/20 text-xs sm:text-sm font-medium text-slate-200 hover:text-white transition-colors"
                  >
                    Browse Tournaments
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
