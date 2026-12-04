import React, { useState } from 'react';
import {
  Radio,
  Play,
  Heart,
  Flame,
  CheckCircle2,
  Trophy,
  Scale,
  Clock,
  Share2,
  Calendar
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { CarromMatch } from '../types';
import { TournamentBracket } from './TournamentBracket';
import { formatMatchDateTime } from '../utils/fixtureEngine';

interface LiveMatchesViewProps {
  matches: CarromMatch[];
  onSelectMatch: (match: CarromMatch) => void;
}

export const LiveMatchesView: React.FC<LiveMatchesViewProps> = ({ matches, onSelectMatch }) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'cards' | 'bracket'>('cards');
  const [cheerCounts, setCheerCounts] = useState<Record<string, number>>({});

  const liveMatches = matches.filter((m) => m.status === 'live');
  const otherMatches = matches.filter((m) => m.status !== 'live');

  const filtered = matches.filter((m) => {
    return selectedCategory === 'all' || m.category === selectedCategory;
  });

  const handleCheer = (matchId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setCheerCounts((prev) => ({
      ...prev,
      [matchId]: (prev[matchId] || 12) + 1
    }));
    confetti({
      particleCount: 25,
      spread: 45,
      origin: { y: 0.7 }
    });
  };

  const handleShare = (match: CarromMatch, e: React.MouseEvent) => {
    e.stopPropagation();
    if (navigator.share) {
      navigator.share({
        title: `${match.playerAName} vs ${match.playerBName} - CARROMHERO`,
        text: `Watch live carrom scoring between ${match.playerAName} and ${match.playerBName} on Board #${match.boardNumber}!`,
        url: window.location.href
      }).catch(() => {});
    }
  };

  return (
    <div className="space-y-4 sm:space-y-6 min-w-0">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 p-4 sm:p-6 rounded-2xl border border-slate-700/80 shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex h-3 w-3 rounded-full bg-red-500 animate-ping shrink-0" />
            <h1 className="text-lg sm:text-2xl font-black text-white">Live Spectator Arena</h1>
            <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-full bg-red-600/20 text-red-400 border border-red-500/30">
              Real-Time Feed
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Live carrom score updates, event-by-event match timeline, and official umpire scorecards.
          </p>
        </div>

        {/* View Mode Toggle: Cards vs Bracket */}
        <div className="flex items-center gap-1.5 p-1 bg-slate-950 border border-slate-800 rounded-xl shrink-0">
          <button
            onClick={() => setViewMode('cards')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
              viewMode === 'cards' ? 'bg-red-600 text-white shadow' : 'text-slate-400 hover:text-white'
            }`}
          >
            Live Boards
          </button>
          <button
            onClick={() => setViewMode('bracket')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
              viewMode === 'bracket' ? 'bg-red-600 text-white shadow' : 'text-slate-400 hover:text-white'
            }`}
          >
            Tournament Tree
          </button>
        </div>
      </div>

      {viewMode === 'bracket' ? (
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl sm:rounded-3xl p-3.5 sm:p-5 shadow-xl min-w-0">
          <div className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">
            Championship Knockout Tree
          </div>
          <TournamentBracket matches={matches} onSelectMatch={onSelectMatch} />
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xs sm:text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
              <Radio className="w-4 h-4 text-red-500 animate-pulse shrink-0" />
              Active Officiating Boards ({liveMatches.length} Live)
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4">
            {filtered.map((m) => {
              const isLive = m.status === 'live';
              const isCompleted = m.status === 'completed';
              const cheers = cheerCounts[m.id] || 18;

              return (
                <div
                  key={m.id}
                  onClick={() => onSelectMatch(m)}
                  className={`rounded-2xl sm:rounded-3xl p-4 sm:p-5 border transition-all cursor-pointer shadow-lg relative group min-w-0 ${
                    isLive
                      ? 'bg-slate-900/90 border-red-500/50 hover:border-red-400 ring-1 ring-red-500/20'
                      : 'bg-slate-900/60 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  {/* Top Details */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 mb-3">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-black text-amber-400 shrink-0">Board #{m.boardNumber || 1}</span>
                      <span>•</span>
                      <span className="font-semibold text-slate-300 truncate">{m.roundName}</span>
                    </div>

                    {isLive ? (
                      <span className="flex items-center gap-1.5 text-[11px] font-black text-red-400 bg-red-500/10 px-2.5 py-0.5 rounded-full border border-red-500/30 shrink-0">
                        <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
                        LIVE
                      </span>
                    ) : isCompleted ? (
                      <span className="text-emerald-400 text-xs font-semibold flex items-center gap-1 shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Completed
                      </span>
                    ) : (
                      <span className="text-slate-400 text-xs flex items-center gap-1 shrink-0 tabular-nums">
                        <Clock className="w-3.5 h-3.5" />
                        {formatMatchDateTime(m.scheduledTime)}
                      </span>
                    )}
                  </div>

                  {/* Main Scoreboard Display */}
                  <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:gap-3 py-2">
                    {/* Player A */}
                    <div className="flex items-center gap-2 justify-end text-right min-w-0">
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-xs sm:text-sm text-white truncate">{m.playerAName}</div>
                        <div className="text-[10px] text-slate-400 truncate hidden sm:block">{m.playerAClub || 'White'}</div>
                        <div className="text-[10px] text-emerald-400 font-semibold">{m.boardsWonA}b</div>
                      </div>
                      <img
                        src={m.playerAPhoto || 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=100&q=80'}
                        alt={m.playerAName}
                        className="w-8 h-8 sm:w-10 sm:h-10 rounded-full object-cover ring-2 ring-slate-700 shrink-0"
                      />
                    </div>

                    {/* Score Center */}
                    <div className="text-center bg-slate-950/90 px-2.5 sm:px-3 py-1.5 rounded-xl sm:rounded-2xl border border-slate-800 shadow-inner shrink-0">
                      <div className="text-lg sm:text-2xl font-black text-white leading-none tabular-nums whitespace-nowrap">
                        {m.scoreA} <span className="text-red-500 text-xs sm:text-sm">-</span> {m.scoreB}
                      </div>
                      <div className="text-[9px] text-amber-400 font-mono mt-1 font-bold">
                        B{m.currentBoard || 1}/{m.maxBoards}
                      </div>
                    </div>

                    {/* Player B */}
                    <div className="flex items-center gap-2 justify-start text-left min-w-0">
                      <img
                        src={m.playerBPhoto || 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=100&q=80'}
                        alt={m.playerBName}
                        className="w-8 h-8 sm:w-10 sm:h-10 rounded-full object-cover ring-2 ring-slate-700 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-xs sm:text-sm text-white truncate">{m.playerBName}</div>
                        <div className="text-[10px] text-slate-400 truncate hidden sm:block">{m.playerBClub || 'Black'}</div>
                        <div className="text-[10px] text-emerald-400 font-semibold">{m.boardsWonB}b</div>
                      </div>
                    </div>
                  </div>

                  {/* Tournament Name & Notes */}
                  <div className="mt-3 pt-3 border-t border-slate-800 text-xs text-slate-400 flex flex-wrap items-center justify-between gap-2">
                    <span className="truncate min-w-0 flex-1">{m.tournamentName}</span>

                    {/* Spectator Reactions: Cheer & Share */}
                    <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                      <button
                        onClick={(e) => handleCheer(m.id, e)}
                        className="flex items-center gap-1 px-2.5 py-1 rounded-xl bg-slate-800/80 hover:bg-slate-700 border border-slate-700 text-[11px] text-rose-300 transition-all active:scale-90"
                      >
                        <Heart className="w-3.5 h-3.5 fill-rose-500 text-rose-500" />
                        <span>{cheers}</span>
                      </button>

                      <button
                        onClick={(e) => handleShare(m, e)}
                        className="p-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-400 hover:text-white border border-slate-700 transition-all"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                      </button>

                      <button
                        onClick={() => onSelectMatch(m)}
                        className="px-3 py-1 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs shadow-md transition-all flex items-center gap-1"
                      >
                        <Play className="w-3 h-3 fill-white" />
                        Watch
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
