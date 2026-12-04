import React, { useMemo, useState } from 'react';
import {
  Crown,
  Search,
  MapPin,
  Clock,
  Radio,
  Sparkles,
  ToggleLeft,
  ToggleRight,
  UserCheck,
  ShieldCheck,
  Calendar,
  Send,
  CheckCircle2
} from 'lucide-react';
import { RankingRecord, UserProfile } from '../types';
import { useAuth } from '../context/AuthContext';
import { PlayerAvailabilityModal } from './PlayerAvailabilityModal';
import { CarromDbService } from '../firebase/db';

interface PlayersViewProps {
  rankings: RankingRecord[];
  onSelectPlayer: (playerId: string) => void;
}

export const PlayersView: React.FC<PlayersViewProps> = ({ rankings, onSelectPlayer }) => {
  const { currentUser, updateProfile } = useAuth();
  const [tier, setTier] = useState<'all' | 'national' | 'state' | 'district' | 'local'>('all');
  const [availabilityFilter, setAvailabilityFilter] = useState<'all' | 'availableOnly'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isAvailabilityModalOpen, setIsAvailabilityModalOpen] = useState(false);
  const [challengeSuccess, setChallengeSuccess] = useState<string | null>(null);

  // Registered players only: strictly exclude any non-registered or ghost accounts
  const registeredRankings = useMemo(() => {
    const registeredUsers = CarromDbService.getUsers();
    const registeredIds = new Set(registeredUsers.map((u) => u.uid));
    return rankings.filter(
      (r) =>
        r.playerId !== 'player-5' &&
        r.playerId !== 'player-6' &&
        registeredIds.has(r.playerId)
    );
  }, [rankings]);

  // Current user's live profile & availability
  const currentRegisteredUser = useMemo(() => {
    if (!currentUser) return null;
    return CarromDbService.getUsers().find((u) => u.uid === currentUser.uid) || currentUser;
  }, [currentUser, rankings]);

  const availableCount = useMemo(() => {
    return registeredRankings.filter((r) => r.isAvailable).length;
  }, [registeredRankings]);

  const filtered = useMemo(() => {
    return registeredRankings.filter((r) => {
      const matchesTier = tier === 'all' || r.tier === tier;
      const matchesAvailability = availabilityFilter === 'all' || r.isAvailable;
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        r.playerName.toLowerCase().includes(q) ||
        r.state.toLowerCase().includes(q) ||
        r.district.toLowerCase().includes(q) ||
        r.club.toLowerCase().includes(q) ||
        (r.availableTimeSlot && r.availableTimeSlot.toLowerCase().includes(q)) ||
        (r.availabilityVenue && r.availabilityVenue.toLowerCase().includes(q));

      return matchesTier && matchesAvailability && matchesSearch;
    });
  }, [registeredRankings, tier, availabilityFilter, searchQuery]);

  // Quick toggle from banner
  const handleQuickToggleAvailability = async () => {
    if (!currentRegisteredUser) return;
    if (!currentRegisteredUser.isAvailable) {
      // Open modal to specify the exact time
      setIsAvailabilityModalOpen(true);
    } else {
      // Turn off
      await CarromDbService.updatePlayerAvailability(currentRegisteredUser.uid, {
        isAvailable: false,
        availableTimeSlot: '',
        availableFrom: '',
        availableUntil: ''
      });
      updateProfile({
        isAvailable: false,
        availableTimeSlot: ''
      });
    }
  };

  const handleSendMatchInvite = async (e: React.MouseEvent, opponent: RankingRecord) => {
    e.stopPropagation();
    if (!currentUser) return;

    try {
      await CarromDbService.createNotification({
        id: `notif-invite-${Date.now()}`,
        userId: opponent.playerId,
        title: 'Match Challenge Received! 🎯',
        message: `${currentUser.displayName} challenged you for a Carrom game during your available slot (${opponent.availableTimeSlot || 'Available Now'}).`,
        type: 'match',
        link: 'players',
        isRead: false,
        createdAt: new Date().toISOString()
      });
      setChallengeSuccess(opponent.playerId);
      setTimeout(() => setChallengeSuccess(null), 3000);
    } catch {
      // Ignore
    }
  };

  return (
    <div className="space-y-4 sm:space-y-6 min-w-0">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 p-4 sm:p-6 rounded-2xl border border-slate-700/80 shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Crown className="w-5 h-5 sm:w-6 sm:h-6 text-amber-400 shrink-0" />
            <h1 className="text-lg sm:text-2xl font-black text-white">Registered Players & Rankings</h1>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Official verified player network, AICF rankings, and real-time &ldquo;Available to Play&rdquo; match schedule.
          </p>
        </div>

        {/* Slams Highlight Pill */}
        <div className="flex items-center gap-3 bg-slate-950/80 border border-slate-800 px-4 py-2 rounded-xl text-xs w-full sm:w-auto justify-around sm:justify-start shrink-0">
          <div>
            <div className="text-[10px] text-slate-400 uppercase font-bold">Registered Players</div>
            <div className="text-sm font-black text-amber-400 tabular-nums">
              {registeredRankings.length} Active
            </div>
          </div>
          <div className="h-6 w-px bg-slate-800" />
          <div>
            <div className="text-[10px] text-slate-400 uppercase font-bold">Available Now</div>
            <div className="text-sm font-black text-emerald-400 tabular-nums">
              🟢 {availableCount} Ready
            </div>
          </div>
        </div>
      </div>

      {/* User Matchmaking & Availability Card */}
      {currentRegisteredUser && (
        <div
          className={`p-4 sm:p-5 rounded-2xl border transition-all ${
            currentRegisteredUser.isAvailable
              ? 'bg-gradient-to-r from-emerald-950/40 via-[#131E18] to-[#12151C] border-emerald-500/40 shadow-lg shadow-emerald-950/20'
              : 'bg-[#12151C] border-white/10'
          }`}
        >
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-start sm:items-center gap-3 min-w-0">
              <div
                className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 border ${
                  currentRegisteredUser.isAvailable
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 ring-4 ring-emerald-500/10'
                    : 'bg-slate-800 text-slate-400 border-slate-700'
                }`}
              >
                <Clock className="w-5 h-5" />
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs uppercase font-bold tracking-wider text-slate-400">
                    Your Matchmaking Status
                  </span>
                  {currentRegisteredUser.isAvailable ? (
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[11px] font-bold">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      Available to Play
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 border border-slate-700 text-[11px] font-medium">
                      <span className="w-1.5 h-1.5 rounded-full bg-slate-500" />
                      Unavailable
                    </span>
                  )}
                </div>

                {currentRegisteredUser.isAvailable ? (
                  <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-200">
                    <span className="font-semibold text-white">
                      Time Slot: {currentRegisteredUser.availableTimeSlot || 'Available Now'}
                    </span>
                    {currentRegisteredUser.availabilityVenue && (
                      <span className="text-slate-400 flex items-center gap-1 truncate">
                        • <MapPin className="w-3 h-3 text-slate-500" /> {currentRegisteredUser.availabilityVenue}
                      </span>
                    )}
                    {currentRegisteredUser.availabilityNote && (
                      <span className="text-slate-400 italic text-[11px] block sm:inline w-full sm:w-auto truncate">
                        &ldquo;{currentRegisteredUser.availabilityNote}&rdquo;
                      </span>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 mt-0.5">
                    Switch on your availability with a specific time mentioned so other players can challenge you.
                  </p>
                )}
              </div>
            </div>

            {/* Quick Actions */}
            <div className="flex items-center gap-2 w-full sm:w-auto justify-end shrink-0">
              <button
                type="button"
                onClick={handleQuickToggleAvailability}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-white/10 hover:border-white/20 bg-white/[0.04] text-xs font-semibold text-slate-200 hover:text-white transition-colors"
              >
                {currentRegisteredUser.isAvailable ? (
                  <>
                    <ToggleRight className="w-4 h-4 text-emerald-400" />
                    Turn Off
                  </>
                ) : (
                  <>
                    <ToggleLeft className="w-4 h-4 text-slate-400" />
                    Turn On
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => setIsAvailabilityModalOpen(true)}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition-colors shadow-md shadow-amber-500/20"
              >
                <Clock className="w-3.5 h-3.5" />
                {currentRegisteredUser.isAvailable ? 'Change Time Slot' : 'Set Available Time'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="space-y-3">
        {/* Availability Filter Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 p-1 rounded-xl bg-slate-900 border border-slate-800">
            <button
              type="button"
              onClick={() => setAvailabilityFilter('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                availabilityFilter === 'all'
                  ? 'bg-amber-500 text-slate-950 shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              All Registered Players ({registeredRankings.length})
            </button>
            <button
              type="button"
              onClick={() => setAvailabilityFilter('availableOnly')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                availabilityFilter === 'availableOnly'
                  ? 'bg-emerald-500 text-slate-950 shadow-sm'
                  : 'text-emerald-400 hover:text-emerald-300'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              Available to Play Now ({availableCount})
            </button>
          </div>

          <span className="text-xs text-slate-400">
            Showing <strong className="text-white">{filtered.length}</strong> verified registered players
          </span>
        </div>

        {/* Tier Tabs & Search Input */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          <div className="md:col-span-6 flex items-center gap-1.5 overflow-x-auto no-scrollbar max-w-full pb-0.5">
            {(['all', 'national', 'state', 'district', 'local'] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTier(t)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold capitalize whitespace-nowrap transition-all shrink-0 ${
                  tier === t
                    ? 'bg-red-600 text-white shadow-md'
                    : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {t === 'national' ? 'National (AICF)' : t === 'all' ? 'All Tiers' : t}
              </button>
            ))}
          </div>

          <div className="md:col-span-6 relative min-w-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search registered players, city, club, or time slot (e.g. 6 PM)..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-slate-900 border border-slate-700 rounded-xl pl-10 pr-4 py-2.5 text-xs text-slate-100 placeholder-slate-400 focus:outline-none focus:border-red-500 shadow-sm"
            />
          </div>
        </div>
      </div>

      {/* Rankings / Registered Players Roster */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <div className="divide-y divide-slate-800/80">
          {filtered.length > 0 ? (
            filtered.map((player) => {
              const isMe = currentUser?.uid === player.playerId;
              const hasChallengeSent = challengeSuccess === player.playerId;

              return (
                <div
                  key={player.id}
                  onClick={() => onSelectPlayer(player.playerId)}
                  className={`p-3.5 sm:p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 sm:gap-4 hover:bg-slate-800/50 transition-all cursor-pointer group ${
                    isMe ? 'bg-red-950/15 border-l-4 border-l-red-500' : ''
                  }`}
                >
                  {/* Left: Rank & Player Info */}
                  <div className="flex items-center gap-3 flex-1 min-w-0 w-full">
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center font-black text-xs shrink-0 ${
                        player.rank === 1
                          ? 'bg-amber-400 text-slate-950 ring-2 ring-amber-300 shadow-md'
                          : player.rank === 2
                          ? 'bg-slate-200 text-slate-950 ring-2 ring-slate-300'
                          : player.rank === 3
                          ? 'bg-amber-700 text-white ring-2 ring-amber-600'
                          : 'bg-slate-800 text-slate-400 font-mono'
                      }`}
                    >
                      {player.rank}
                    </div>

                    <div className="relative shrink-0">
                      <img
                        src={player.playerPhoto}
                        alt={player.playerName}
                        className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl object-cover ring-2 ring-slate-700 shadow"
                      />
                      {player.isAvailable && (
                        <span
                          className="absolute -bottom-1 -right-1 w-3.5 h-3.5 rounded-full bg-emerald-500 ring-2 ring-slate-900"
                          title="Available to play"
                        />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-sm text-white group-hover:text-red-400 transition-colors flex flex-wrap items-center gap-1.5">
                        <span className="truncate">{player.playerName}</span>
                        <span
                          className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded text-[10px] font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 shrink-0"
                          title="Verified Registered Player"
                        >
                          <ShieldCheck className="w-3 h-3" />
                          Registered
                        </span>
                        {isMe && (
                          <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-red-600/30 text-red-300 border border-red-500/40 shrink-0">
                            YOU
                          </span>
                        )}
                      </div>

                      <div className="text-xs text-slate-400 flex items-center gap-1.5 mt-0.5 truncate">
                        <MapPin className="w-3 h-3 text-slate-500 shrink-0" />
                        <span className="truncate">
                          {player.district}, {player.state} • <span className="text-slate-300">{player.club}</span>
                        </span>
                      </div>

                      {/* Live Availability Badge with specific time mentioned */}
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
                        {player.isAvailable ? (
                          <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 font-semibold text-[11px] truncate max-w-full">
                            <Clock className="w-3 h-3 text-emerald-400 shrink-0" />
                            <span className="truncate">
                              Available: <strong>{player.availableTimeSlot || 'Available to Play'}</strong>
                            </span>
                            {player.availabilityVenue && (
                              <span className="text-emerald-400/80 text-[10px] hidden md:inline truncate">
                                ({player.availabilityVenue})
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-500 flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-slate-600" />
                            Not currently available
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right: Key Carrom Metrics & Challenge Action */}
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 sm:gap-6 w-full sm:w-auto pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-800/60 shrink-0">
                    <div className="grid grid-cols-4 sm:flex items-center gap-2 sm:gap-6 text-center sm:text-right text-xs">
                      {/* Slams */}
                      <div className="min-w-0">
                        <div className="text-[9px] sm:text-[10px] text-slate-500 uppercase font-semibold truncate">W Slams</div>
                        <div className="font-black text-white text-xs sm:text-sm tabular-nums">{player.whiteSlams}</div>
                      </div>

                      <div className="min-w-0">
                        <div className="text-[9px] sm:text-[10px] text-slate-500 uppercase font-semibold truncate">B Slams</div>
                        <div className="font-black text-white text-xs sm:text-sm tabular-nums">{player.blackSlams}</div>
                      </div>

                      {/* Win Rate */}
                      <div className="min-w-0">
                        <div className="text-[9px] sm:text-[10px] text-slate-500 uppercase font-semibold truncate">Win %</div>
                        <div className="font-bold text-emerald-400 text-xs sm:text-sm tabular-nums">{player.winRate}%</div>
                      </div>

                      {/* Points */}
                      <div className="bg-slate-950 px-2 sm:px-3 py-1 sm:py-1.5 rounded-xl border border-slate-800 text-center min-w-0">
                        <div className="text-[9px] sm:text-[10px] text-amber-400 uppercase font-bold">Pts</div>
                        <div className="font-black text-amber-400 text-xs sm:text-base tabular-nums">{player.points}</div>
                      </div>
                    </div>

                    {/* Quick Challenge / Invite Button (if player is available & not self) */}
                    {!isMe && player.isAvailable && (
                      <button
                        type="button"
                        onClick={(e) => handleSendMatchInvite(e, player)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 shrink-0 ${
                          hasChallengeSent
                            ? 'bg-emerald-600 text-white'
                            : 'bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300'
                        }`}
                        title={`Invite ${player.playerName} to play during ${player.availableTimeSlot || 'available slot'}`}
                      >
                        {hasChallengeSent ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Invite Sent!
                          </>
                        ) : (
                          <>
                            <Send className="w-3.5 h-3.5" />
                            Invite to Play
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          ) : (
            <div className="px-6 py-12 text-center text-slate-400 space-y-2">
              <p className="text-sm font-semibold text-white">No registered players match your filter.</p>
              <p className="text-xs">
                {availabilityFilter === 'availableOnly'
                  ? 'No players are currently marked as available in this tier. Try switching to "All Registered Players".'
                  : 'Try clearing your search query or switching tier filters.'}
              </p>
              {availabilityFilter === 'availableOnly' && (
                <button
                  type="button"
                  onClick={() => setAvailabilityFilter('all')}
                  className="mt-3 px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 transition-colors"
                >
                  View All Registered Players
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Player Availability Time Setup Modal */}
      {currentRegisteredUser && (
        <PlayerAvailabilityModal
          player={currentRegisteredUser}
          isOpen={isAvailabilityModalOpen}
          onClose={() => setIsAvailabilityModalOpen(false)}
          onSaved={(updated) => {
            updateProfile(updated);
          }}
        />
      )}
    </div>
  );
};
