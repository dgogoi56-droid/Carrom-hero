import React, { useState } from 'react';
import {
  X,
  Trophy,
  Award,
  Flame,
  CheckCircle2,
  UserPlus,
  UserCheck,
  Zap,
  MapPin,
  Building2,
  Calendar,
  ShieldCheck,
  Edit3,
  Clock,
  Send,
  ToggleLeft,
  ToggleRight
} from 'lucide-react';
import { UserProfile } from '../types';
import { useAuth } from '../context/AuthContext';
import { CarromDbService } from '../firebase/db';
import { PlayerAvailabilityModal } from './PlayerAvailabilityModal';

interface PlayerProfileModalProps {
  player: UserProfile;
  isOpen: boolean;
  onClose: () => void;
}

export const PlayerProfileModal: React.FC<PlayerProfileModalProps> = ({ player, isOpen, onClose }) => {
  const { currentUser, updateProfile } = useAuth();
  if (!isOpen) return null;

  const isOwnProfile = currentUser?.uid === player.uid;
  const isFollowing = currentUser?.followedPlayers?.includes(player.uid);
  const [followingState, setFollowingState] = useState(isFollowing);

  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState(player.displayName);
  const [editClub, setEditClub] = useState(player.club || '');
  const [editState, setEditState] = useState(player.state || '');
  const [editPhone, setEditPhone] = useState(player.phone || '');
  const [isAvailabilityOpen, setIsAvailabilityOpen] = useState(false);
  const [livePlayer, setLivePlayer] = useState<UserProfile>(player);
  const [challengeSent, setChallengeSent] = useState(false);

  React.useEffect(() => {
    setLivePlayer(player);
  }, [player]);

  const handleToggleMyAvailability = async () => {
    if (!isOwnProfile) return;
    if (!livePlayer.isAvailable) {
      setIsAvailabilityOpen(true);
    } else {
      await CarromDbService.updatePlayerAvailability(livePlayer.uid, {
        isAvailable: false,
        availableTimeSlot: '',
        availableFrom: '',
        availableUntil: ''
      });
      const updated = { ...livePlayer, isAvailable: false, availableTimeSlot: '' };
      setLivePlayer(updated);
      updateProfile({ isAvailable: false, availableTimeSlot: '' });
    }
  };

  const handleSendChallenge = async () => {
    if (!currentUser) return;
    try {
      await CarromDbService.createNotification({
        id: `notif-challenge-${Date.now()}`,
        userId: livePlayer.uid,
        title: 'Match Challenge Received! 🎯',
        message: `${currentUser.displayName} challenged you for a Carrom match during your available time (${livePlayer.availableTimeSlot || 'Available Now'}).`,
        type: 'match',
        link: 'players',
        isRead: false,
        createdAt: new Date().toISOString()
      });
      setChallengeSent(true);
      setTimeout(() => setChallengeSent(false), 3000);
    } catch {
      // Ignore
    }
  };

  const handleToggleFollow = () => {
    if (!currentUser) return;
    const currentFollows = currentUser.followedPlayers || [];
    let updatedFollows: string[];
    if (followingState) {
      updatedFollows = currentFollows.filter((id) => id !== player.uid);
      setFollowingState(false);
    } else {
      updatedFollows = [...currentFollows, player.uid];
      setFollowingState(true);
    }
    updateProfile({ followedPlayers: updatedFollows });
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    updateProfile({
      displayName: editName,
      club: editClub,
      state: editState,
      phone: editPhone
    });
    setIsEditing(false);
  };

  const stats = player.stats || {
    tournamentsPlayed: 12,
    matchesWon: 34,
    matchesLost: 8,
    winRate: 81.0,
    whiteSlams: 3,
    blackSlams: 1,
    points: 1850,
    currentRank: 8,
    tier: 'state' as const,
    titlesWon: 3,
    runnerUp: 1
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <div className="bg-slate-900 border border-slate-700/80 rounded-2xl max-w-xl w-full p-4 sm:p-6 text-slate-100 shadow-2xl relative my-auto animate-in zoom-in-95 max-h-[94dvh] overflow-y-auto">
        <button
          onClick={onClose}
          className="absolute right-4 top-4 p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Player Header */}
        <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 pb-5 border-b border-slate-800">
          <div className="relative">
            <img
              src={
                player.photoURL ||
                'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=240&q=80'
              }
              alt={player.displayName}
              className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl object-cover ring-4 ring-slate-800 shadow-lg"
            />
            {player.isVerified && (
              <div className="absolute -bottom-2 -right-2 bg-emerald-500 text-slate-950 p-1 rounded-full ring-2 ring-slate-900 shadow">
                <ShieldCheck className="w-4 h-4" />
              </div>
            )}
          </div>

          <div className="flex-1 text-center sm:text-left">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-xl font-black text-white flex items-center justify-center sm:justify-start gap-2">
                  <span>{player.displayName}</span>
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-red-600/20 text-red-400 border border-red-500/30">
                    Rank #{stats.currentRank}
                  </span>
                </h3>
                <div className="text-xs text-slate-400 flex items-center justify-center sm:justify-start gap-1.5 mt-1">
                  <MapPin className="w-3.5 h-3.5 text-slate-500" />
                  <span>
                    {player.city ? `${player.city}, ` : ''}
                    {player.state || 'India'}
                  </span>
                  <span>•</span>
                  <span className="text-slate-300 font-medium">{player.club || 'Independent Club'}</span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-center gap-2 mt-2 sm:mt-0">
                {isOwnProfile ? (
                  <button
                    onClick={() => setIsEditing(!isEditing)}
                    className="px-3 py-1.5 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 flex items-center gap-1.5"
                  >
                    <Edit3 className="w-3.5 h-3.5 text-amber-400" />
                    {isEditing ? 'Cancel' : 'Edit Profile'}
                  </button>
                ) : (
                  <button
                    onClick={handleToggleFollow}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow ${
                      followingState
                        ? 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/30'
                        : 'bg-red-600 hover:bg-red-700 text-white'
                    }`}
                  >
                    {followingState ? (
                      <>
                        <UserCheck className="w-3.5 h-3.5" />
                        Following
                      </>
                    ) : (
                      <>
                        <UserPlus className="w-3.5 h-3.5" />
                        Follow Player
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>

            {/* Association Badge */}
            <div className="mt-2.5 flex items-center justify-center sm:justify-start gap-2 text-[11px] text-slate-400">
              <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700/60 font-medium">
                {player.association || 'All India Carrom Federation'}
              </span>
              <span className="text-emerald-400 font-semibold">✓ Verified Competitor</span>
            </div>
          </div>
        </div>

        {/* Edit Form */}
        {isEditing && (
          <form onSubmit={handleSaveProfile} className="py-4 border-b border-slate-800 space-y-3 text-xs">
            <h4 className="font-bold text-white">Edit Your Player Details</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-400 mb-1">Full Name</label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">State / Province</label>
                <input
                  type="text"
                  value={editState}
                  onChange={(e) => setEditState(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Club / Academy</label>
                <input
                  type="text"
                  value={editClub}
                  onChange={(e) => setEditClub(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Contact Phone</label>
                <input
                  type="text"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                />
              </div>
            </div>
            <button
              type="submit"
              className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl font-bold"
            >
              Save Profile
            </button>
          </form>
        )}

        {/* Playing Availability & Match Time Card */}
        <div
          className={`my-3 p-3.5 rounded-xl border transition-all ${
            livePlayer.isAvailable
              ? 'bg-gradient-to-r from-emerald-950/40 via-[#131E18] to-slate-900 border-emerald-500/40'
              : 'bg-slate-950 border-slate-800'
          }`}
        >
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                  livePlayer.isAvailable
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                    : 'bg-slate-800 text-slate-400 border-slate-700'
                }`}
              >
                <Clock className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400">
                    Playing Availability
                  </span>
                  {livePlayer.isAvailable ? (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      Available to Play
                    </span>
                  ) : (
                    <span className="text-[10px] text-slate-500">⚪ Currently Unavailable</span>
                  )}
                </div>
                {livePlayer.isAvailable ? (
                  <p className="text-xs font-semibold text-white mt-0.5 truncate">
                    Time: <strong>{livePlayer.availableTimeSlot || 'Available to Play'}</strong>
                    {livePlayer.availabilityVenue && (
                      <span className="text-slate-400 font-normal"> • {livePlayer.availabilityVenue}</span>
                    )}
                  </p>
                ) : (
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {isOwnProfile
                      ? 'Switch on availability with a specific time mentioned so players can challenge you.'
                      : 'This player is not currently marked as available for matches.'}
                  </p>
                )}
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center gap-2 w-full sm:w-auto justify-end shrink-0">
              {isOwnProfile ? (
                <>
                  <button
                    type="button"
                    onClick={handleToggleMyAvailability}
                    className="p-1.5 text-slate-300 hover:text-white"
                    title="Toggle Availability"
                    aria-label="Toggle availability"
                  >
                    {livePlayer.isAvailable ? (
                      <ToggleRight className="w-7 h-7 text-emerald-400" />
                    ) : (
                      <ToggleLeft className="w-7 h-7 text-slate-500" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsAvailabilityOpen(true)}
                    className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition-colors flex items-center gap-1.5"
                  >
                    <Clock className="w-3.5 h-3.5" />
                    {livePlayer.isAvailable ? 'Change Time' : 'Set Available Time'}
                  </button>
                </>
              ) : (
                livePlayer.isAvailable && (
                  <button
                    type="button"
                    onClick={handleSendChallenge}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                      challengeSent
                        ? 'bg-emerald-600 text-white'
                        : 'bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300'
                    }`}
                  >
                    {challengeSent ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Challenge Sent!
                      </>
                    ) : (
                      <>
                        <Send className="w-3.5 h-3.5" />
                        Challenge to Play
                      </>
                    )}
                  </button>
                )
              )}
            </div>
          </div>
        </div>

        {/* Slams & Special Achievements (Key Carrom Highlights) */}
        <div className="py-4 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {/* White Slams */}
          <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-center">
            <div className="flex items-center justify-center gap-1 text-slate-400 text-[10px] font-bold uppercase tracking-wider mb-1">
              <span className="w-2 h-2 rounded-full bg-white ring-1 ring-slate-400" />
              White Slams
            </div>
            <div className="text-xl font-black text-white">{stats.whiteSlams}</div>
            <div className="text-[10px] text-slate-500">Board clear on break</div>
          </div>

          {/* Black Slams */}
          <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-center">
            <div className="flex items-center justify-center gap-1 text-slate-400 text-[10px] font-bold uppercase tracking-wider mb-1">
              <span className="w-2 h-2 rounded-full bg-black ring-1 ring-slate-500" />
              Black Slams
            </div>
            <div className="text-xl font-black text-white">{stats.blackSlams}</div>
            <div className="text-[10px] text-slate-500">First-turn clear by black</div>
          </div>

          {/* Titles Won */}
          <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-center">
            <div className="flex items-center justify-center gap-1 text-amber-400 text-[10px] font-bold uppercase tracking-wider mb-1">
              <Trophy className="w-3 h-3" />
              Titles Won
            </div>
            <div className="text-xl font-black text-amber-400">{stats.titlesWon}</div>
            <div className="text-[10px] text-slate-500">Championship trophies</div>
          </div>

          {/* Win Rate */}
          <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-center">
            <div className="flex items-center justify-center gap-1 text-emerald-400 text-[10px] font-bold uppercase tracking-wider mb-1">
              <Flame className="w-3 h-3" />
              Win Rate
            </div>
            <div className="text-xl font-black text-emerald-400">{stats.winRate}%</div>
            <div className="text-[10px] text-slate-500">
              {stats.matchesWon}W / {stats.matchesLost}L
            </div>
          </div>
        </div>

        {/* Detailed Stats Grid */}
        <div className="bg-slate-950 rounded-2xl p-4 border border-slate-800 space-y-2.5 text-xs">
          <div className="font-bold text-slate-300 uppercase tracking-wider text-[11px] mb-2">
            Career Records & Ranking Matrix
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800/80">
              <div className="text-slate-500 text-[10px]">Tournaments Played</div>
              <div className="font-bold text-white text-base mt-0.5">{stats.tournamentsPlayed}</div>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800/80">
              <div className="text-slate-500 text-[10px]">Total Ranking Points</div>
              <div className="font-bold text-amber-400 text-base mt-0.5">{stats.points} pts</div>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800/80">
              <div className="text-slate-500 text-[10px]">Runner-up Finishes</div>
              <div className="font-bold text-white text-base mt-0.5">{stats.runnerUp}</div>
            </div>
          </div>
        </div>

        {/* Player Availability Setup Modal */}
        {isOwnProfile && (
          <PlayerAvailabilityModal
            player={livePlayer}
            isOpen={isAvailabilityOpen}
            onClose={() => setIsAvailabilityOpen(false)}
            onSaved={(updated) => {
              setLivePlayer(updated);
              updateProfile(updated);
            }}
          />
        )}
      </div>
    </div>
  );
};
