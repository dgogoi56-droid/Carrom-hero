import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Trophy,
  UserPlus,
  ThumbsUp,
  ChevronRight
} from 'lucide-react';
import {
  CarromMatch,
  RankingRecord,
  Tournament,
  TournamentRegistration
} from '../types';
import { CarromDbService } from '../firebase/db';

interface CommunityActivityFeedProps {
  tournaments: Tournament[];
  matches?: CarromMatch[];
  rankings: RankingRecord[];
  onSelectTournament: (t: Tournament) => void;
  onSelectMatch: (m: CarromMatch) => void;
  onSelectPlayer: (playerId: string) => void;
}

type ActivityKind = 'winner' | 'accomplishment' | 'registration';
type ActivityFilter = 'all' | ActivityKind;

interface ActivityItem {
  id: string;
  kind: ActivityKind;
  actorName: string;
  actorPhoto?: string;
  actorPlayerId?: string;
  headline: string;
  detail: string;
  contextLabel: string;
  timestamp: string;
  dateLabel: string;
  baseCheers: number;
  tournament?: Tournament;
  match?: CarromMatch;
}

const CHEERS_STORAGE_KEY = 'carromhero_activity_cheers';

function loadCheeredIds(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(CHEERS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveCheeredIds(map: Record<string, boolean>): void {
  try {
    localStorage.setItem(CHEERS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage errors
  }
}

const formatActivityDate = (isoString: string): string => {
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return 'Recent';
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });
};

const getInitials = (name: string): string =>
  name
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

export const CommunityActivityFeed: React.FC<CommunityActivityFeedProps> = ({
  tournaments,
  matches = [],
  rankings,
  onSelectTournament,
  onSelectMatch,
  onSelectPlayer
}) => {
  const [filter, setFilter] = useState<ActivityFilter>('all');
  const [registrationsMap, setRegistrationsMap] = useState<
    Record<string, TournamentRegistration[]>
  >({});
  const [cheeredMap, setCheeredMap] = useState<Record<string, boolean>>(() =>
    loadCheeredIds()
  );

  // Subscribe to live registrations across all tournaments
  useEffect(() => {
    const unsubs = tournaments.map((t) =>
      CarromDbService.subscribeRegistrations(t.id, (regs) => {
        setRegistrationsMap((prev) => ({
          ...prev,
          [t.id]: regs
        }));
      })
    );
    return () => {
      unsubs.forEach((unsub) => unsub());
    };
  }, [tournaments]);

  const toggleCheer = (id: string) => {
    setCheeredMap((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      saveCheeredIds(next);
      return next;
    });
  };

  const activities = useMemo<ActivityItem[]>(() => {
    const items: ActivityItem[] = [];
    const tournamentById = new Map<string, Tournament>(
      tournaments.map((t) => [t.id, t])
    );

    // 1. Tournament Winners (from completed tournaments & completed final matches)
    const completedMatchesByTournament = new Map<string, CarromMatch>();
    matches
      .filter((m) => m.status === 'completed' && m.winnerName)
      .forEach((m) => {
        completedMatchesByTournament.set(m.tournamentId, m);
      });

    tournaments
      .filter((t) => t.status === 'completed' && t.winnerName)
      .forEach((t) => {
        const finalMatch = completedMatchesByTournament.get(t.id);
        const winnerRank = rankings.find(
          (r) => r.playerId === t.winnerId || r.playerName === t.winnerName
        );
        const timestamp = finalMatch?.completedAt || t.endDate || t.createdAt;

        items.push({
          id: `win-${t.id}`,
          kind: 'winner',
          actorName: t.winnerName!,
          actorPhoto: winnerRank?.playerPhoto,
          actorPlayerId: t.winnerId,
          headline: `won ${t.name}`,
          detail: finalMatch
            ? `${finalMatch.roundName}: ${finalMatch.scoreA}–${finalMatch.scoreB} (${finalMatch.boardsWonA}–${finalMatch.boardsWonB} boards)`
            : `${t.city}, ${t.state} · Prize pool ₹${t.prizePool.toLocaleString()}`,
          contextLabel: 'Champion',
          timestamp,
          dateLabel: formatActivityDate(timestamp),
          baseCheers: 24,
          tournament: t,
          match: finalMatch
        });
      });

    // Also surface standalone completed matches if tournament wasn't marked completed yet
    matches
      .filter(
        (m) =>
          m.status === 'completed' &&
          m.winnerName &&
          !items.some((item) => item.id === `win-${m.tournamentId}`)
      )
      .forEach((m) => {
        const winnerRank = rankings.find(
          (r) => r.playerId === m.winnerId || r.playerName === m.winnerName
        );
        const timestamp = m.completedAt || m.scheduledTime || m.createdAt;
        items.push({
          id: `match-win-${m.id}`,
          kind: 'winner',
          actorName: m.winnerName!,
          actorPhoto: winnerRank?.playerPhoto,
          actorPlayerId: m.winnerId,
          headline: `won ${m.roundName} in ${m.tournamentName}`,
          detail: `Final score ${m.scoreA}–${m.scoreB} (${m.boardsWonA}–${m.boardsWonB} boards)`,
          contextLabel: 'Match Result',
          timestamp,
          dateLabel: formatActivityDate(timestamp),
          baseCheers: 16,
          tournament: tournamentById.get(m.tournamentId),
          match: m
        });
      });

    // 2. Player Accomplishments from top rankings (Slams, Titles, Rank #1)
    rankings.slice(0, 4).forEach((r, idx) => {
      const milestone =
        r.rank === 1
          ? `leads National Carrom Rankings with ${r.points.toLocaleString()} pts`
          : r.whiteSlams >= 15
          ? `reached ${r.whiteSlams} career White Slams`
          : `achieved ${r.winRate}% match win rate across ${r.tournamentsPlayed} events`;

      const detail = `${r.club} · ${r.titlesWon} titles · ${r.blackSlams} Black Slams`;
      const syntheticTime = new Date(
        Date.UTC(2025, 3, 12 - idx, 12, 0, 0)
      ).toISOString();

      items.push({
        id: `acc-${r.playerId}`,
        kind: 'accomplishment',
        actorName: r.playerName,
        actorPhoto: r.playerPhoto,
        actorPlayerId: r.playerId,
        headline: milestone,
        detail,
        contextLabel: `Rank #${r.rank}`,
        timestamp: syntheticTime,
        dateLabel: 'Season Milestone',
        baseCheers: 12 + Math.max(0, 8 - idx * 2)
      });
    });

    // 3. New Registrations (live from all tournaments)
    Object.entries(registrationsMap).forEach(([tournamentId, regs]) => {
      const tournament = tournamentById.get(tournamentId);
      regs
        .filter((reg) => reg.status !== 'rejected')
        .forEach((reg) => {
          items.push({
            id: `reg-${reg.id}`,
            kind: 'registration',
            actorName: reg.playerName,
            actorPhoto: reg.playerPhoto,
            actorPlayerId: reg.playerId,
            headline: `registered for ${reg.tournamentName}`,
            detail: `${reg.category}${reg.partnerName ? ` with ${reg.partnerName}` : ''} · ${reg.playerState || 'India'}`,
            contextLabel: reg.status === 'approved' ? 'Confirmed Entry' : 'New Entry',
            timestamp: reg.createdAt,
            dateLabel: formatActivityDate(reg.createdAt),
            baseCheers: 5,
            tournament
          });
        });
    });

    // Sort newest first
    return items.sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
  }, [tournaments, matches, rankings, registrationsMap]);

  const filteredActivities = useMemo(() => {
    const list =
      filter === 'all' ? activities : activities.filter((a) => a.kind === filter);
    return list.slice(0, 6);
  }, [activities, filter]);

  const handlePrimaryClick = (item: ActivityItem) => {
    if (item.kind === 'winner' && item.match) {
      onSelectMatch(item.match);
      return;
    }
    if (item.kind === 'registration' && item.tournament) {
      onSelectTournament(item.tournament);
      return;
    }
    if (item.actorPlayerId) {
      onSelectPlayer(item.actorPlayerId);
      return;
    }
    if (item.tournament) {
      onSelectTournament(item.tournament);
    }
  };

  return (
    <section className="bg-[#12151C] border border-white/[0.08] rounded-xl overflow-hidden flex flex-col h-full">
      {/* Header & Interactive Filter Bar */}
      <div className="px-4 py-3.5 sm:px-5 sm:py-4 border-b border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-white">Community Activity</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Recent winners, player milestones, and live tournament entries
          </p>
        </div>

        <div
          className="inline-flex items-center p-0.5 rounded-lg bg-[#0B0D11] border border-white/[0.08] self-start sm:self-auto overflow-x-auto no-scrollbar max-w-full"
          role="group"
          aria-label="Filter community activity"
        >
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'winner', label: 'Winners' },
              { id: 'accomplishment', label: 'Milestones' },
              { id: 'registration', label: 'Entries' }
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap transition-colors ${
                filter === tab.id
                  ? 'bg-amber-500 text-slate-950 font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Activity Feed List */}
      {filteredActivities.length === 0 ? (
        <div className="p-8 text-center text-xs text-slate-400 space-y-2 my-auto">
          <p>No activity recorded in this category yet.</p>
          {filter !== 'all' && (
            <button
              type="button"
              onClick={() => setFilter('all')}
              className="px-3 py-1.5 rounded-lg bg-[#181C25] hover:bg-[#202531] text-slate-200 font-medium border border-white/[0.08] transition-colors"
            >
              View All Activity
            </button>
          )}
        </div>
      ) : (
        <div className="divide-y divide-white/[0.06] flex-1">
          {filteredActivities.map((item) => {
            const hasCheered = Boolean(cheeredMap[item.id]);
            const cheerCount = item.baseCheers + (hasCheered ? 1 : 0);

            const KindIcon =
              item.kind === 'winner'
                ? Trophy
                : item.kind === 'accomplishment'
                ? Award
                : UserPlus;

            const kindAccent =
              item.kind === 'winner'
                ? 'text-amber-400'
                : item.kind === 'accomplishment'
                ? 'text-emerald-400'
                : 'text-sky-400';

            return (
              <div
                key={item.id}
                className="px-4 sm:px-5 py-3.5 hover:bg-white/[0.025] transition-colors flex items-start justify-between gap-2.5 sm:gap-3"
              >
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  {/* Actor Avatar */}
                  {item.actorPhoto ? (
                    <img
                      src={item.actorPhoto}
                      alt={item.actorName}
                      referrerPolicy="no-referrer"
                      className="w-8 h-8 rounded-full object-cover border border-white/10 shrink-0 mt-0.5"
                    />
                  ) : (
                    <div className="w-8 h-8 rounded-full bg-[#181C25] border border-white/10 flex items-center justify-center text-[11px] font-bold text-slate-200 shrink-0 mt-0.5">
                      {getInitials(item.actorName)}
                    </div>
                  )}

                  <div className="min-w-0 flex-1 space-y-1">
                    {/* Unboxed Metadata Line */}
                    <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-1.5">
                      <span className={`font-semibold inline-flex items-center gap-1 ${kindAccent}`}>
                        <KindIcon className="w-3 h-3" />
                        {item.contextLabel}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{item.dateLabel}</span>
                    </div>

                    {/* Headline */}
                    <p className="text-xs text-slate-200 leading-snug">
                      <button
                        type="button"
                        onClick={() => handlePrimaryClick(item)}
                        className="font-semibold text-white hover:text-amber-400 transition-colors text-left"
                      >
                        {item.actorName}
                      </button>{' '}
                      <span className="text-slate-300">{item.headline}</span>
                    </p>

                    {/* Secondary Detail */}
                    <div className="text-[11px] text-slate-400 truncate tabular-nums">
                      {item.detail}
                    </div>
                  </div>
                </div>

                {/* Right Controls: Cheer + Quick Navigate */}
                <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
                  <button
                    type="button"
                    onClick={() => toggleCheer(item.id)}
                    aria-pressed={hasCheered}
                    title={hasCheered ? 'Remove cheer' : 'Cheer this activity'}
                    className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-medium tabular-nums inline-flex items-center gap-1 transition-colors ${
                      hasCheered
                        ? 'bg-amber-500/15 border-amber-400/35 text-amber-300'
                        : 'bg-[#181C25] border-white/[0.08] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <ThumbsUp className="w-3 h-3" />
                    <span>{cheerCount}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handlePrimaryClick(item)}
                    aria-label={`Open details for ${item.actorName}`}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.05] transition-colors"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
