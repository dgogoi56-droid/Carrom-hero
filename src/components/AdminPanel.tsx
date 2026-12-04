import React, { useEffect, useMemo, useState } from 'react';
import {
  ShieldAlert,
  Users,
  Trophy,
  Scale,
  Search,
  Ban,
  Trash2,
  RotateCcw,
  CheckCircle2,
  X
} from 'lucide-react';
import {
  UserProfile,
  DisputeReport,
  Tournament,
  CarromMatch,
  UmpirePublicProfile,
  UserRole
} from '../types';
import { CarromDbService } from '../firebase/db';
import { TournamentActionDialog, TournamentActionMode } from './TournamentActionDialog';

export const AdminPanel: React.FC = () => {
  const [users, setUsers] = useState<UserProfile[]>(() => CarromDbService.getUsers());
  const [disputes, setDisputes] = useState<DisputeReport[]>(() => CarromDbService.getDisputes());
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [matches, setMatches] = useState<CarromMatch[]>([]);
  const [umpires, setUmpires] = useState<UmpirePublicProfile[]>([]);
  const [selectedDispute, setSelectedDispute] = useState<DisputeReport | null>(null);
  const [resolutionText, setResolutionText] = useState('');
  const [searchUser, setSearchUser] = useState('');
  const [searchTournament, setSearchTournament] = useState('');
  const [tournamentStatusFilter, setTournamentStatusFilter] = useState<
    'all' | 'upcoming' | 'ongoing' | 'completed' | 'cancelled'
  >('all');
  const [actionDialog, setActionDialog] = useState<{
    tournament: Tournament;
    mode: TournamentActionMode;
  } | null>(null);
  const [actionBanner, setActionBanner] = useState<string | null>(null);

  useEffect(() => {
    const unsubT = CarromDbService.subscribeTournaments(setTournaments);
    const unsubM = CarromDbService.subscribeMatches(setMatches);
    const unsubU = CarromDbService.subscribeUmpireProfiles(setUmpires);
    return () => {
      unsubT();
      unsubM();
      unsubU();
    };
  }, []);

  const handleRoleChange = (uid: string, newRole: UserRole) => {
    const target = users.find((u) => u.uid === uid);
    if (target) {
      const updated = { ...target, role: newRole };
      CarromDbService.updateUser(updated);
      setUsers(CarromDbService.getUsers());
    }
  };

  const handleToggleVerify = (uid: string) => {
    const target = users.find((u) => u.uid === uid);
    if (target) {
      const updated = { ...target, isVerified: !target.isVerified };
      CarromDbService.updateUser(updated);
      setUsers(CarromDbService.getUsers());
    }
  };

  const handleResolveDispute = (disputeId: string, status: 'resolved' | 'dismissed') => {
    CarromDbService.updateDispute(disputeId, {
      status,
      resolution: resolutionText || 'Resolved according to ICF Law 18/19 protocols by Chief Referee.'
    });
    setDisputes(CarromDbService.getDisputes());
    setSelectedDispute(null);
    setResolutionText('');
  };

  const filteredUsers = users.filter(
    (u) =>
      u.displayName.toLowerCase().includes(searchUser.toLowerCase()) ||
      u.email.toLowerCase().includes(searchUser.toLowerCase()) ||
      (u.club && u.club.toLowerCase().includes(searchUser.toLowerCase()))
  );

  const filteredTournaments = useMemo(() => {
    const q = searchTournament.trim().toLowerCase();
    return tournaments.filter((t) => {
      if (tournamentStatusFilter !== 'all' && t.status !== tournamentStatusFilter) return false;
      if (!q) return true;
      return [t.name, t.city, t.state, t.venue, t.organiserName]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [tournaments, searchTournament, tournamentStatusFilter]);

  const liveMatchesCount = matches.filter((m) => m.status === 'live').length;

  return (
    <div className="space-y-5 min-w-0">
      {/* Header Banner */}
      <div className="bg-[#12151C] p-4 sm:p-6 rounded-2xl border border-white/[0.08]">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                Super Admin Command Center
              </h1>
              <span className="text-[11px] font-semibold text-rose-400">· Platform Authority</span>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Tournament governance, cancel/delete controls, user roles, and match dispute resolution.
            </p>
          </div>
        </div>
      </div>

      {/* Platform KPI Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-white/[0.08] rounded-2xl overflow-hidden border border-white/[0.08] text-xs">
        <div className="bg-[#12151C] p-4">
          <div className="flex items-center gap-2 text-slate-400">
            <Users className="w-4 h-4 text-sky-400 shrink-0" />
            <span>Directory Users</span>
          </div>
          <div className="text-2xl font-bold text-white mt-2 tabular-nums">{users.length}</div>
        </div>

        <div className="bg-[#12151C] p-4">
          <div className="flex items-center gap-2 text-slate-400">
            <Trophy className="w-4 h-4 text-amber-400 shrink-0" />
            <span>Tournaments</span>
          </div>
          <div className="text-2xl font-bold text-white mt-2 tabular-nums">{tournaments.length}</div>
          <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
            {liveMatchesCount} live {liveMatchesCount === 1 ? 'board' : 'boards'}
          </div>
        </div>

        <div className="bg-[#12151C] p-4">
          <div className="flex items-center gap-2 text-slate-400">
            <Scale className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>Certified Umpires</span>
          </div>
          <div className="text-2xl font-bold text-white mt-2 tabular-nums">{umpires.length}</div>
        </div>

        <div className="bg-[#12151C] p-4">
          <div className="flex items-center gap-2 text-slate-400">
            <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
            <span>Pending Disputes</span>
          </div>
          <div className="text-2xl font-bold text-rose-400 mt-2 tabular-nums">
            {disputes.filter((d) => d.status === 'pending').length}
          </div>
        </div>
      </div>

      {actionBanner && (
        <div className="bg-[#12151C] border border-emerald-500/35 rounded-xl px-4 py-3 text-xs text-emerald-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{actionBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionBanner(null)}
            className="text-slate-400 hover:text-white"
            aria-label="Dismiss message"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Tournament Governance (Cancel / Reopen / Delete Any Tournament) */}
      <div className="bg-[#12151C] border border-white/[0.08] rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-400 shrink-0" />
              All Tournaments Governance ({filteredTournaments.length})
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Cancel, reopen, or permanently delete any tournament on the platform.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="relative sm:w-56">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search tournament or host..."
                value={searchTournament}
                onChange={(e) => setSearchTournament(e.target.value)}
                className="w-full bg-[#0B0D11] border border-white/10 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-200 placeholder-slate-500 outline-none focus:border-amber-500/50"
              />
            </div>

            <select
              value={tournamentStatusFilter}
              onChange={(e) =>
                setTournamentStatusFilter(
                  e.target.value as 'all' | 'upcoming' | 'ongoing' | 'completed' | 'cancelled'
                )
              }
              className="bg-[#0B0D11] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 font-medium outline-none"
            >
              <option value="all">All Status</option>
              <option value="upcoming">Upcoming</option>
              <option value="ongoing">Ongoing</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>
        </div>

        {filteredTournaments.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-400 bg-[#0B0D11] border border-white/[0.06] rounded-xl">
            No tournaments match your current filter.
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06] border border-white/[0.06] rounded-xl overflow-hidden bg-[#0B0D11]">
            {filteredTournaments.map((t) => {
              const tMatchesCount = matches.filter((m) => m.tournamentId === t.id).length;
              const isCancelled = t.status === 'cancelled';

              return (
                <div
                  key={t.id}
                  className="p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm text-white truncate">{t.name}</span>
                      <span
                        className={`text-[11px] font-semibold capitalize ${
                          t.status === 'ongoing'
                            ? 'text-rose-400'
                            : t.status === 'completed'
                            ? 'text-emerald-400'
                            : t.status === 'cancelled'
                            ? 'text-slate-500'
                            : 'text-amber-400'
                        }`}
                      >
                        · {t.status}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                      <span>Host: {t.organiserName}</span>
                      <span>·</span>
                      <span>
                        {t.city}, {t.state}
                      </span>
                      <span>·</span>
                      <span>
                        {t.registeredCount || 0}/{t.maxCapacity} entries
                      </span>
                      <span>·</span>
                      <span>{tMatchesCount} matches</span>
                    </div>
                    {isCancelled && t.cancellationReason && (
                      <div className="text-[11px] text-rose-300/90">
                        Reason: {t.cancellationReason}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {isCancelled ? (
                      <button
                        type="button"
                        onClick={() => setActionDialog({ tournament: t, mode: 'restore' })}
                        className="px-3 py-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 font-semibold inline-flex items-center gap-1.5 transition-colors"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Reopen
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setActionDialog({ tournament: t, mode: 'cancel' })}
                        className="px-3 py-1.5 rounded-lg border border-amber-500/35 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 font-semibold inline-flex items-center gap-1.5 transition-colors"
                      >
                        <Ban className="w-3.5 h-3.5" />
                        Cancel
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setActionDialog({ tournament: t, mode: 'delete' })}
                      className="px-3 py-1.5 rounded-lg border border-rose-500/35 bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 font-semibold inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Disputes Resolution Queue */}
      <div className="bg-[#12151C] border border-white/[0.08] rounded-2xl p-4 sm:p-5 space-y-4">
        <h2 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
          Match Incidents &amp; Appeals Queue ({disputes.length})
        </h2>

        <div className="space-y-3">
          {disputes.map((d) => (
            <div
              key={d.id}
              className="p-4 rounded-xl bg-[#0B0D11] border border-white/[0.06] text-xs space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-bold text-white">
                  <span className="text-rose-400 uppercase font-mono text-[11px]">
                    {d.category.replace('_', ' ')}
                  </span>
                  <span>·</span>
                  <span>{d.tournamentName}</span>
                </div>
                <span
                  className={`text-[11px] font-semibold capitalize ${
                    d.status === 'pending' ? 'text-rose-400' : 'text-emerald-400'
                  }`}
                >
                  {d.status}
                </span>
              </div>

              <p className="text-slate-300 leading-relaxed">{d.description}</p>
              <div className="text-[11px] text-slate-400">
                Reported by: <span className="text-slate-200 font-semibold">{d.reportedByName}</span> ·{' '}
                {new Date(d.createdAt).toLocaleString()}
              </div>

              {d.resolution && (
                <div className="p-2.5 rounded-lg bg-emerald-950/30 border border-emerald-800/40 text-[11px] text-emerald-300">
                  <strong>Official Ruling:</strong> {d.resolution}
                </div>
              )}

              {d.status === 'pending' && (
                <div className="pt-2 flex flex-col sm:flex-row sm:items-center gap-2">
                  <input
                    type="text"
                    placeholder="Enter binding ruling / interpretation..."
                    value={selectedDispute?.id === d.id ? resolutionText : ''}
                    onChange={(e) => {
                      setSelectedDispute(d);
                      setResolutionText(e.target.value);
                    }}
                    className="w-full sm:flex-1 min-w-0 bg-[#12151C] border border-white/10 rounded-lg px-3 py-1.5 text-xs text-white placeholder-slate-500 outline-none focus:border-amber-500/50"
                  />
                  <div className="flex flex-wrap gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleResolveDispute(d.id, 'resolved')}
                      className="flex-1 sm:flex-none px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs"
                    >
                      Uphold / Resolve
                    </button>
                    <button
                      type="button"
                      onClick={() => handleResolveDispute(d.id, 'dismissed')}
                      className="flex-1 sm:flex-none px-3 py-1.5 rounded-lg bg-[#181C25] hover:bg-[#202531] text-slate-300 font-semibold text-xs border border-white/10"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* User Governance & Role Management */}
      <div className="bg-[#12151C] border border-white/[0.08] rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <h2 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
            <Users className="w-4 h-4 text-sky-400 shrink-0" />
            User Roles &amp; Verified Badges
          </h2>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search user by name or email..."
              value={searchUser}
              onChange={(e) => setSearchUser(e.target.value)}
              className="w-full bg-[#0B0D11] border border-white/10 rounded-lg pl-9 pr-3 py-1.5 text-xs text-slate-200 placeholder-slate-500 outline-none focus:border-amber-500/50"
            />
          </div>
        </div>

        <div className="space-y-2">
          {filteredUsers.map((u) => (
            <div
              key={u.uid}
              className="p-3 rounded-xl bg-[#0B0D11] border border-white/[0.06] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs"
            >
              <div className="flex items-center gap-3 min-w-0 w-full sm:w-auto">
                <img
                  src={
                    u.photoURL ||
                    'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=120&q=80'
                  }
                  alt={u.displayName}
                  className="w-9 h-9 rounded-full object-cover ring-1 ring-white/15 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-white flex flex-wrap items-center gap-1.5">
                    <span className="truncate">{u.displayName}</span>
                    {u.isVerified && (
                      <span className="text-[10px] text-emerald-400 font-normal shrink-0">
                        ✓ Verified
                      </span>
                    )}
                  </div>
                  <div className="text-slate-400 text-[11px] truncate">{u.email}</div>
                  <div className="text-slate-500 text-[10px] truncate">
                    {u.club || 'No Club'} · {u.state || 'India'}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end shrink-0">
                <select
                  value={u.role}
                  onChange={(e) => handleRoleChange(u.uid, e.target.value as UserRole)}
                  className="bg-[#12151C] border border-white/10 rounded-lg px-2.5 py-1 text-xs text-slate-200 font-semibold outline-none focus:border-amber-500/50"
                >
                  <option value="player">Player</option>
                  <option value="organiser">Organiser</option>
                  <option value="referee">Referee</option>
                  <option value="club">Club Official</option>
                  <option value="superadmin">Super Admin</option>
                </select>

                <button
                  type="button"
                  onClick={() => handleToggleVerify(u.uid)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                    u.isVerified
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                      : 'bg-[#181C25] text-slate-400 border border-white/10 hover:text-white'
                  }`}
                >
                  {u.isVerified ? 'Verified ✓' : 'Verify'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Confirm Cancel / Reopen / Delete Tournament */}
      {actionDialog && (
        <TournamentActionDialog
          tournament={actionDialog.tournament}
          mode={actionDialog.mode}
          matchCount={matches.filter((m) => m.tournamentId === actionDialog.tournament.id).length}
          onClose={() => setActionDialog(null)}
          onCompleted={(mode, t) => {
            if (mode === 'delete') {
              setActionBanner(`"${t.name}" and its associated fixtures were permanently deleted.`);
            } else if (mode === 'cancel') {
              setActionBanner(`"${t.name}" has been marked as cancelled.`);
            } else {
              setActionBanner(`"${t.name}" has been reopened as upcoming.`);
            }
          }}
        />
      )}
    </div>
  );
};
