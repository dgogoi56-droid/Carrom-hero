import React from 'react';
import { ChevronRight, CheckCircle } from 'lucide-react';
import { CarromMatch } from '../types';
import { formatMatchDateTime, getRoundLabelByIndex } from '../utils/fixtureEngine';

interface TournamentBracketProps {
  matches: CarromMatch[];
  onSelectMatch: (match: CarromMatch) => void;
}

export const TournamentBracket: React.FC<TournamentBracketProps> = ({ matches, onSelectMatch }) => {
  if (matches.length === 0) {
    return (
      <div className="py-8 text-center text-xs text-slate-400">
        No bracket matches published yet.
      </div>
    );
  }

  // Group real matches by roundIndex ascending
  const grouped = new Map<number, CarromMatch[]>();
  matches.forEach((m) => {
    const idx = m.roundIndex ?? 1;
    if (!grouped.has(idx)) {
      grouped.set(idx, []);
    }
    grouped.get(idx)!.push(m);
  });

  const displayRounds = Array.from(grouped.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([roundIndex, roundMatches]) => {
      const sorted = [...roundMatches].sort((a, b) => a.matchNumber - b.matchNumber);
      return {
        roundIndex,
        title: getRoundLabelByIndex(roundIndex, sorted[0]?.roundName),
        isLeague: Boolean(sorted[0]?.roundName?.startsWith('League Round')),
        matches: sorted
      };
    });

  // Append an upcoming placeholder column if the Grand Final (roundIndex 4) hasn't been reached yet (Knockout only)
  const highestRound = displayRounds[displayRounds.length - 1];
  if (highestRound && !highestRound.isLeague && highestRound.roundIndex < 4 && highestRound.matches.length > 1) {
    const nextRoundIndex = highestRound.roundIndex + 1;
    const nextMatchCount = Math.ceil(highestRound.matches.length / 2);
    const placeholderMatches: CarromMatch[] = [];
    for (let i = 0; i < nextMatchCount; i++) {
      const mA = highestRound.matches[i * 2];
      const mB = highestRound.matches[i * 2 + 1];
      placeholderMatches.push({
        id: `pending-r${nextRoundIndex}-${i}`,
        tournamentId: mA.tournamentId,
        tournamentName: mA.tournamentName,
        category: mA.category,
        roundName: nextRoundIndex === 4 ? 'Grand Final' : `${getRoundLabelByIndex(nextRoundIndex)} ${i + 1}`,
        roundIndex: nextRoundIndex,
        matchNumber: i + 1,
        boardNumber: i + 1,
        playerAId: 'tbd-a',
        playerAName: mA?.winnerName || `Winner M${mA?.matchNumber || i * 2 + 1}`,
        playerBId: 'tbd-b',
        playerBName: mB ? mB.winnerName || `Winner M${mB.matchNumber}` : 'BYE',
        status: 'scheduled',
        scoreA: 0,
        scoreB: 0,
        boardsWonA: 0,
        boardsWonB: 0,
        currentBoard: 1,
        maxBoards: 3,
        targetPoints: 25,
        rulebookId: mA.rulebookId,
        scheduledTime: mA.scheduledTime,
        createdAt: mA.createdAt
      });
    }
    displayRounds.push({
      roundIndex: nextRoundIndex,
      title: `${getRoundLabelByIndex(nextRoundIndex)} (Upcoming)`,
      isLeague: false,
      matches: placeholderMatches
    });
  }

  return (
    <div className="w-full overflow-x-auto py-4">
      <div className="min-w-[680px] flex items-stretch gap-6 px-2">
        {displayRounds.map((rnd) => (
          <div key={rnd.roundIndex} className="flex-1 flex flex-col min-w-[230px]">
            {/* Round Title */}
            <div className="flex items-center gap-2 mb-3 pb-2 border-b border-slate-700">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                {rnd.title}
              </span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 font-mono">
                {rnd.matches.length} {rnd.matches.length === 1 ? 'match' : 'matches'}
              </span>
            </div>

            {/* Matches in Round */}
            <div className="flex flex-col justify-around flex-1 gap-4">
              {rnd.matches.map((m) => {
                const isPlaceholder = m.id.startsWith('pending-');
                const isLive = m.status === 'live';
                const isCompleted = m.status === 'completed';

                return (
                  <div
                    key={m.id}
                    onClick={() => {
                      if (!isPlaceholder) onSelectMatch(m);
                    }}
                    className={`relative rounded-xl p-3 border transition-all shadow-sm ${
                      isPlaceholder
                        ? 'bg-slate-950/60 border-dashed border-slate-800 opacity-80'
                        : isLive
                        ? 'bg-slate-900/90 border-red-500/70 hover:border-red-400 ring-1 ring-red-500/30 cursor-pointer group'
                        : isCompleted
                        ? 'bg-slate-900/70 border-emerald-500/30 hover:border-emerald-400/60 cursor-pointer group'
                        : 'bg-slate-900/40 border-slate-800 hover:border-slate-700 cursor-pointer group'
                    }`}
                  >
                    {/* Status Badge */}
                    <div className="flex items-center justify-between text-[10px] text-slate-400 mb-2">
                      <span className="font-semibold text-slate-300">
                        Board #{m.boardNumber || 1}
                      </span>
                      {isPlaceholder ? (
                        <span className="text-amber-400/80 font-medium">Awaiting Results</span>
                      ) : isLive ? (
                        <span className="flex items-center gap-1 text-red-400 font-bold bg-red-500/10 px-1.5 py-0.5 rounded">
                          LIVE
                        </span>
                      ) : isCompleted ? (
                        <span className="flex items-center gap-1 text-emerald-400 font-medium">
                          <CheckCircle className="w-3 h-3" />
                          Finished
                        </span>
                      ) : (
                        <span className="text-slate-400 tabular-nums">
                          {formatMatchDateTime(m.scheduledTime)}
                        </span>
                      )}
                    </div>

                    {/* Player A Row */}
                    <div
                      className={`flex items-center justify-between py-1 px-1.5 rounded ${
                        isCompleted && (m.winnerId === m.playerAId || m.winnerName === m.playerAName)
                          ? 'bg-emerald-500/15 font-bold text-emerald-300'
                          : 'text-slate-200'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 truncate max-w-[155px]">
                        <span className="w-2 h-2 rounded-full bg-white ring-1 ring-slate-400 shrink-0" />
                        <span className="truncate text-xs">{m.playerAName}</span>
                      </div>
                      <span className="font-mono text-xs font-bold text-slate-100">{m.scoreA}</span>
                    </div>

                    {/* Player B Row */}
                    <div
                      className={`flex items-center justify-between py-1 px-1.5 rounded mt-0.5 ${
                        isCompleted && (m.winnerId === m.playerBId || m.winnerName === m.playerBName)
                          ? 'bg-emerald-500/15 font-bold text-emerald-300'
                          : 'text-slate-200'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 truncate max-w-[155px]">
                        <span className="w-2 h-2 rounded-full bg-black ring-1 ring-slate-600 shrink-0" />
                        <span className="truncate text-xs">{m.playerBName}</span>
                      </div>
                      <span className="font-mono text-xs font-bold text-slate-100">{m.scoreB}</span>
                    </div>

                    {!isPlaceholder && (
                      <div className="mt-2 text-[10px] text-slate-400 group-hover:text-amber-400 flex items-center justify-end gap-1 font-medium">
                        <span>View Scorecard</span>
                        <ChevronRight className="w-3 h-3" />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
