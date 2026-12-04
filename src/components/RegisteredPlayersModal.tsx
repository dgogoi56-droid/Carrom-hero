import React, { useEffect, useState } from 'react';
import {
  X,
  Users,
  Search,
  CheckCircle2,
  XCircle,
  Clock,
  UserPlus,
  ShieldCheck,
  Award,
  CreditCard,
  AlertCircle,
  Sparkles,
  UserCheck
} from 'lucide-react';
import {
  Tournament,
  TournamentCategory,
  TournamentRegistration
} from '../types';
import { CarromDbService } from '../firebase/db';
import { useAuth } from '../context/AuthContext';

interface RegisteredPlayersModalProps {
  tournament: Tournament;
  isOpen: boolean;
  onClose: () => void;
  canManage: boolean;
  onOpenSelfRegister?: (tournament: Tournament) => void;
  onOpenFixtureGenerator?: (tournament: Tournament) => void;
}

export const RegisteredPlayersModal: React.FC<RegisteredPlayersModalProps> = ({
  tournament,
  isOpen,
  onClose,
  canManage,
  onOpenSelfRegister,
  onOpenFixtureGenerator
}) => {
  const { currentUser } = useAuth();
  const [registrations, setRegistrations] = useState<TournamentRegistration[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | TournamentCategory>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'approved' | 'pending' | 'rejected'>('all');
  const [checkInFilter, setCheckInFilter] = useState<'all' | 'checked_in' | 'not_checked_in'>('all');
  const [isCheckingInAll, setIsCheckingInAll] = useState(false);

  // Organiser manual walk-in entry state
  const [showAddForm, setShowAddForm] = useState(false);
  const [playerName, setPlayerName] = useState('');
  const [playerState, setPlayerState] = useState('Maharashtra');
  const [category, setCategory] = useState<TournamentCategory>(
    tournament.categories[0] || "Men's Singles"
  );
  const [partnerName, setPartnerName] = useState('');
  const [paymentStatus, setPaymentStatus] = useState<'completed' | 'pending'>('completed');
  const [actionError, setActionError] = useState<string | null>(null);
  const [lastAddedPlayer, setLastAddedPlayer] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setLastAddedPlayer(null);
    const unsub = CarromDbService.subscribeRegistrations(tournament.id, (list) => {
      setRegistrations(list);
    });
    return () => unsub();
  }, [isOpen, tournament.id]);

  if (!isOpen) return null;

  const activeRegistrations = registrations.filter((r) => r.status !== 'rejected');
  const approvedCount = registrations.filter((r) => r.status === 'approved').length;
  const checkedInCount = registrations.filter((r) => r.status === 'approved' && r.checkedIn).length;
  const displayCount = Math.max(activeRegistrations.length, tournament.registeredCount || 0);
  const slotsRemaining = Math.max(0, tournament.maxCapacity - displayCount);

  const filtered = registrations.filter((reg) => {
    const matchesSearch =
      reg.playerName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (reg.playerState || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (reg.partnerName || '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory = categoryFilter === 'all' || reg.category === categoryFilter;
    const matchesStatus = statusFilter === 'all' || reg.status === statusFilter;
    const matchesCheckIn =
      checkInFilter === 'all' ||
      (checkInFilter === 'checked_in' && Boolean(reg.checkedIn)) ||
      (checkInFilter === 'not_checked_in' && !reg.checkedIn);
    return matchesSearch && matchesCategory && matchesStatus && matchesCheckIn;
  });

  const isDoubles = category.toLowerCase().includes('double');

  const handleAddPlayer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!playerName.trim()) return;
    setActionError(null);
    setIsSaving(true);

    const regId = `reg-manual-${Date.now()}`;
    const manualReg: TournamentRegistration = {
      id: regId,
      tournamentId: tournament.id,
      tournamentName: tournament.name,
      playerId: `walkin-${Date.now()}`,
      playerName: playerName.trim(),
      playerState: playerState.trim() || 'India',
      category,
      ...(isDoubles && partnerName.trim() ? { partnerName: partnerName.trim() } : {}),
      status: 'approved',
      paymentStatus,
      ...(paymentStatus === 'completed'
        ? { paymentRef: `OFFLINE-${Date.now().toString().slice(-6)}` }
        : {}),
      createdAt: new Date().toISOString()
    };

    try {
      await CarromDbService.registerPlayer(manualReg, { allowCustomPlayerId: true });
      setLastAddedPlayer(playerName.trim());
      setPlayerName('');
      setPartnerName('');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to add player entry.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleStatusChange = async (regId: string, status: 'approved' | 'rejected') => {
    setActionError(null);
    try {
      await CarromDbService.updateRegistrationStatus(tournament.id, regId, status);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update registration status.');
    }
  };

  const handleToggleCheckIn = async (reg: TournamentRegistration) => {
    setActionError(null);
    try {
      await CarromDbService.togglePlayerCheckIn(tournament.id, reg.id, !reg.checkedIn);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update player check-in.');
    }
  };

  const handleCheckInAll = async () => {
    setActionError(null);
    setIsCheckingInAll(true);
    try {
      await CarromDbService.checkInAllApprovedPlayers(tournament.id);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to check in players.');
    } finally {
      setIsCheckingInAll(false);
    }
  };

  const formatCheckInTime = (iso?: string) => {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
  };

  const currentUserAlreadyRegistered =
    !!currentUser &&
    registrations.some(
      (r) =>
        r.status !== 'rejected' &&
        (r.playerId === currentUser.uid ||
          r.playerName.trim().toLowerCase() === currentUser.displayName.trim().toLowerCase())
    );

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <div className="bg-slate-900 border border-slate-700/80 rounded-2xl max-w-3xl w-full p-4 sm:p-6 text-slate-100 shadow-2xl relative my-auto max-h-[94dvh] flex flex-col">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 sm:gap-4 pb-3 sm:pb-4 border-b border-slate-800">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-xl bg-red-600/20 text-red-400 shrink-0">
                <Users className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="font-black text-base sm:text-lg text-white leading-tight">
                  Registered Players Roster
                </h3>
                <p className="text-xs text-slate-400 mt-0.5 truncate">
                  {tournament.name} • {tournament.city}, {tournament.state}
                </p>
              </div>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors shrink-0"
            aria-label="Close registered players"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Summary Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 py-4 border-b border-slate-800/80 text-xs">
          <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
            <div className="text-[11px] text-slate-400">Total Entries</div>
            <div className="text-lg font-black text-white mt-0.5 tabular-nums">
              {registrations.length}
              <span className="text-xs font-medium text-slate-500"> / {tournament.maxCapacity}</span>
            </div>
          </div>
          <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
            <div className="text-[11px] text-slate-400">Approved</div>
            <div className="text-lg font-black text-emerald-400 mt-0.5 tabular-nums">{approvedCount}</div>
          </div>
          <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
            <div className="text-[11px] text-slate-400">Checked In</div>
            <div className="text-lg font-black text-amber-400 mt-0.5 tabular-nums">
              {checkedInCount}
              <span className="text-xs font-medium text-slate-500"> / {approvedCount}</span>
            </div>
          </div>
          <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
            <div className="text-[11px] text-slate-400">Slots Available</div>
            <div className="text-lg font-black text-sky-400 mt-0.5 tabular-nums">{slotsRemaining}</div>
          </div>
        </div>

        {/* Action & Filter Toolbar */}
        <div className="py-3 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {canManage && tournament.status !== 'completed' && (
                <button
                  onClick={() => {
                    setShowAddForm(!showAddForm);
                    setActionError(null);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition-colors flex items-center gap-1.5"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  {showAddForm ? 'Close Entry Form' : 'Add Player / Walk-in'}
                </button>
              )}

              {canManage && onOpenFixtureGenerator && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenFixtureGenerator(tournament);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition-colors flex items-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Generate &amp; Publish Fixtures ({activeRegistrations.length})
                </button>
              )}

              {canManage && approvedCount > checkedInCount && (
                <button
                  type="button"
                  disabled={isCheckingInAll}
                  onClick={handleCheckInAll}
                  className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-emerald-500/30 font-semibold text-xs transition-colors flex items-center gap-1.5 disabled:opacity-60"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  {isCheckingInAll ? 'Checking In...' : `Check In All (${approvedCount - checkedInCount})`}
                </button>
              )}

              {onOpenSelfRegister && tournament.status !== 'completed' && !currentUserAlreadyRegistered && (
                <button
                  onClick={() => {
                    onClose();
                    onOpenSelfRegister(tournament);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs transition-colors flex items-center gap-1.5"
                >
                  <CreditCard className="w-3.5 h-3.5" />
                  Register Myself (₹{tournament.entryFee})
                </button>
              )}

              {currentUserAlreadyRegistered && (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 px-3 py-1.5 rounded-xl">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  You are registered
                </span>
              )}
            </div>

            <span className="text-[11px] text-slate-400">
              Showing {filtered.length} of {registrations.length} listed records
            </span>
          </div>

          {lastAddedPlayer && (
            <div className="bg-emerald-950/40 border border-emerald-500/40 rounded-xl p-3 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-emerald-200">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>
                  Added <strong className="text-white">{lastAddedPlayer}</strong> to the roster ({activeRegistrations.length} total players).
                </span>
              </div>
              {canManage && onOpenFixtureGenerator && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenFixtureGenerator(tournament);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 shrink-0"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Generate Fixtures Now →
                </button>
              )}
            </div>
          )}

          {actionError && (
            <div className="bg-rose-950/50 border border-rose-500/40 rounded-xl p-3 text-xs text-rose-200 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{actionError}</span>
            </div>
          )}

          {/* Organiser Manual Player Entry Form */}
          {showAddForm && canManage && (
            <form
              onSubmit={handleAddPlayer}
              className="bg-slate-950 border border-amber-500/30 rounded-xl p-4 space-y-3 text-xs"
            >
              <div className="font-bold text-amber-300 flex items-center gap-1.5">
                <UserPlus className="w-4 h-4" />
                Manual / Offline Player Entry
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-400 mb-1">Player Full Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Rohan Kulkarni"
                    value={playerName}
                    onChange={(e) => setPlayerName(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">State / Unit</label>
                  <input
                    type="text"
                    placeholder="e.g. Maharashtra"
                    value={playerState}
                    onChange={(e) => setPlayerState(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as TournamentCategory)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-amber-500"
                  >
                    {tournament.categories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Entry Fee Payment</label>
                  <select
                    value={paymentStatus}
                    onChange={(e) => setPaymentStatus(e.target.value as 'completed' | 'pending')}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-amber-500"
                  >
                    <option value="completed">Paid (Cash / Desk)</option>
                    <option value="pending">Pending Payment</option>
                  </select>
                </div>
              </div>

              {isDoubles && (
                <div>
                  <label className="block text-slate-400 mb-1">Doubles Partner Name</label>
                  <input
                    type="text"
                    placeholder="Enter partner full name"
                    value={partnerName}
                    onChange={(e) => setPartnerName(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="px-3 py-1.5 rounded-lg border border-slate-700 text-slate-300 hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-4 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold disabled:opacity-60"
                >
                  {isSaving ? 'Adding...' : 'Save Player Entry'}
                </button>
              </div>
            </form>
          )}

          {/* Filters */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <div className="sm:col-span-5 relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search player name, partner, or state..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-8 pr-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-500"
              />
            </div>

            <div className="sm:col-span-3">
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as 'all' | TournamentCategory)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-2 text-xs text-slate-200 focus:outline-none focus:border-amber-500"
              >
                <option value="all">All Categories</option>
                {tournament.categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as 'all' | 'approved' | 'pending' | 'rejected')
                }
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-2 text-xs text-slate-200 focus:outline-none focus:border-amber-500"
              >
                <option value="all">All Status</option>
                <option value="approved">Approved</option>
                <option value="pending">Pending</option>
                <option value="rejected">Rejected</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <select
                value={checkInFilter}
                onChange={(e) =>
                  setCheckInFilter(e.target.value as 'all' | 'checked_in' | 'not_checked_in')
                }
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-2 text-xs text-slate-200 focus:outline-none focus:border-amber-500"
              >
                <option value="all">All Check-In</option>
                <option value="checked_in">Checked In</option>
                <option value="not_checked_in">Not Checked In</option>
              </select>
            </div>
          </div>
        </div>

        {/* Scrollable Player Roster */}
        <div className="flex-1 overflow-y-auto space-y-2 pr-1 min-h-[220px]">
          {filtered.length === 0 ? (
            <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-8 text-center space-y-2">
              <Award className="w-8 h-8 text-slate-600 mx-auto" />
              <div className="text-sm font-bold text-slate-300">No player entries match this view</div>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                {registrations.length === 0
                  ? 'Players who register online or via the organiser desk will appear here immediately.'
                  : 'Try clearing your search or switching the category/status filter.'}
              </p>
            </div>
          ) : (
            filtered.map((reg, idx) => (
              <div
                key={reg.id}
                className="bg-slate-950/80 border border-slate-800 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="text-[11px] font-mono text-slate-500 w-5 text-right shrink-0">
                    {idx + 1}.
                  </span>

                  {reg.playerPhoto ? (
                    <img
                      src={reg.playerPhoto}
                      alt={reg.playerName}
                      className="w-9 h-9 rounded-full object-cover ring-1 ring-slate-700 shrink-0"
                    />
                  ) : (
                    <div className="w-9 h-9 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-xs font-bold text-slate-200 shrink-0">
                      {reg.playerName
                        .split(' ')
                        .map((n) => n[0])
                        .join('')
                        .slice(0, 2)
                        .toUpperCase()}
                    </div>
                  )}

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-bold text-xs sm:text-sm text-white truncate">
                        {reg.playerName}
                      </span>
                      {reg.partnerName && (
                        <span className="text-[11px] text-amber-300 font-medium">
                          &amp; {reg.partnerName}
                        </span>
                      )}
                      {reg.status === 'approved' && (
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      )}
                    </div>
                    <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-2 mt-0.5">
                      <span>{reg.category}</span>
                      <span>•</span>
                      <span>{reg.playerState || 'India'}</span>
                      {reg.paymentRef && (
                        <>
                          <span>•</span>
                          <span className="font-mono text-slate-500">{reg.paymentRef}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 justify-end shrink-0">
                  {reg.status === 'approved' && (
                    canManage ? (
                      <button
                        type="button"
                        onClick={() => handleToggleCheckIn(reg)}
                        className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                          reg.checkedIn
                            ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/30'
                            : 'bg-slate-800 border-slate-700 text-slate-200 hover:border-amber-400/50 hover:text-amber-300'
                        }`}
                        title={
                          reg.checkedIn
                            ? `Checked in at ${formatCheckInTime(reg.checkedInAt) || 'venue'} (click to undo)`
                            : 'Mark player as arrived & checked in at venue'
                        }
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        {reg.checkedIn
                          ? `Checked In${reg.checkedInAt ? ` · ${formatCheckInTime(reg.checkedInAt)}` : ''}`
                          : 'Check In'}
                      </button>
                    ) : (
                      reg.checkedIn && (
                        <span className="text-[11px] font-medium text-emerald-400 inline-flex items-center gap-1">
                          <UserCheck className="w-3.5 h-3.5" />
                          Checked In
                        </span>
                      )
                    )
                  )}

                  <span
                    className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-md border ${
                      reg.paymentStatus === 'completed'
                        ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                        : 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                    }`}
                  >
                    {reg.paymentStatus === 'completed' ? 'Fee Paid' : 'Fee Pending'}
                  </span>

                  <span
                    className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-md border inline-flex items-center gap-1 ${
                      reg.status === 'approved'
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                        : reg.status === 'rejected'
                        ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                        : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                    }`}
                  >
                    {reg.status === 'approved' ? (
                      <CheckCircle2 className="w-3 h-3" />
                    ) : reg.status === 'rejected' ? (
                      <XCircle className="w-3 h-3" />
                    ) : (
                      <Clock className="w-3 h-3" />
                    )}
                    {reg.status}
                  </span>

                  {canManage && (
                    <div className="flex items-center gap-1 ml-1">
                      {reg.status !== 'approved' && (
                        <button
                          onClick={() => handleStatusChange(reg.id, 'approved')}
                          className="px-2 py-1 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/40 text-emerald-300 border border-emerald-500/30 text-[11px] font-semibold transition-colors"
                        >
                          Approve
                        </button>
                      )}
                      {reg.status !== 'rejected' && (
                        <button
                          onClick={() => handleStatusChange(reg.id, 'rejected')}
                          className="px-2 py-1 rounded-lg bg-rose-600/20 hover:bg-rose-600/40 text-rose-300 border border-rose-500/30 text-[11px] font-semibold transition-colors"
                        >
                          Reject
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
