import React, { useState } from 'react';
import {
  Trophy,
  Calendar,
  MapPin,
  Users,
  Search,
  Filter,
  CheckCircle,
  ExternalLink,
  PlusCircle,
  ShieldCheck,
  ChevronRight,
  Link2,
  Check,
  HardDriveDownload,
  Download,
  Ban,
  Trash2,
  RotateCcw
} from 'lucide-react';
import { Tournament, TournamentClassification, CarromMatch } from '../types';
import { useAuth } from '../context/AuthContext';
import { copyTextToClipboard, getTournamentShareUrl } from '../utils/shareLinks';
import { useOfflineStatus } from '../utils/offlineStorage';
import { downloadFixturePdf } from '../utils/fixtureExport';
import { CarromDbService } from '../firebase/db';
import { TournamentActionDialog, TournamentActionMode } from './TournamentActionDialog';

interface TournamentsViewProps {
  tournaments: Tournament[];
  matches?: CarromMatch[];
  onSelectTournament: (t: Tournament) => void;
  onRegister: (t: Tournament) => void;
  onViewPlayers: (t: Tournament) => void;
  onHostTournament?: () => void;
}

export const TournamentsView: React.FC<TournamentsViewProps> = ({
  tournaments,
  matches = [],
  onSelectTournament,
  onRegister,
  onViewPlayers,
  onHostTournament
}) => {
  const { currentRole } = useAuth();
  const canModerateAnyTournament = currentRole === 'organiser' || currentRole === 'superadmin';
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'ongoing' | 'upcoming' | 'completed' | 'cancelled'>('all');
  const [classFilter, setClassFilter] = useState<'all' | TournamentClassification>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [actionDialog, setActionDialog] = useState<{
    tournament: Tournament;
    mode: TournamentActionMode;
  } | null>(null);
  const { savedTournamentIds } = useOfflineStatus();

  const filtered = tournaments.filter((t) => {
    const matchesSearch =
      t.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.city.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.state.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.venue.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === 'all' || t.status === statusFilter;
    const matchesClass = classFilter === 'all' || t.classification === classFilter;
    return matchesSearch && matchesStatus && matchesClass;
  });

  return (
    <div className="space-y-4 sm:space-y-6 min-w-0">
      {/* Top Banner & Filters */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 p-4 sm:p-6 rounded-2xl border border-slate-700/80 shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-lg sm:text-2xl font-black text-white">Carrom Tournament Circuit</h1>
            <span className="text-[11px] sm:text-xs font-semibold px-2 py-0.5 rounded-full bg-red-600/20 text-red-400 border border-red-500/30">
              National & Regional
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Discover upcoming championships, verify official ICF/AICF sanctioning, view published fixtures, and register online.
          </p>
        </div>

        {onHostTournament && (
          <button
            onClick={onHostTournament}
            className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs shadow-lg transition-all flex items-center justify-center gap-2 shrink-0"
          >
            <PlusCircle className="w-4 h-4" />
            Host Tournament
          </button>
        )}
      </div>

      {/* Search & Filter Bar */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
        {/* Search */}
        <div className="md:col-span-5 relative min-w-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by championship, venue, city, or state..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-slate-900 border border-slate-700 rounded-xl pl-10 pr-4 py-2.5 text-xs text-slate-100 placeholder-slate-400 focus:outline-none focus:border-red-500 shadow-sm"
          />
        </div>

        {/* Status Filters */}
        <div className="md:col-span-4 flex items-center gap-1.5 overflow-x-auto no-scrollbar max-w-full pb-0.5">
          {(['all', 'ongoing', 'upcoming', 'completed', 'cancelled'] as const).map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-2 rounded-xl text-xs font-semibold capitalize whitespace-nowrap transition-all shrink-0 ${
                statusFilter === st
                  ? 'bg-red-600 text-white shadow-md'
                  : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              {st === 'ongoing' ? 'Live / Ongoing' : st}
            </button>
          ))}
        </div>

        {/* Classification Filter */}
        <div className="md:col-span-3">
          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value as any)}
            className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2.5 text-xs text-slate-200 font-medium focus:outline-none focus:border-red-500"
          >
            <option value="all">All Classifications</option>
            <option value="official_sanctioned">Officially Sanctioned</option>
            <option value="rules_based">Rules-Based</option>
            <option value="recreational">Recreational</option>
          </select>
        </div>
      </div>

      {/* Tournament Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((t) => {
          const isOngoing = t.status === 'ongoing';
          const isCompleted = t.status === 'completed';
          const isCancelled = t.status === 'cancelled';
          const capacityPercent = Math.min(100, Math.round(((t.registeredCount || 0) / t.maxCapacity) * 100));
          const publishedMatchCount = matches.filter((m) => m.tournamentId === t.id).length;

          return (
            <div
              key={t.id}
              className="bg-slate-900/90 border border-slate-800 hover:border-slate-700 rounded-2xl sm:rounded-3xl p-4 sm:p-5 shadow-lg flex flex-col justify-between transition-all group min-w-0"
            >
              <div className="space-y-3 min-w-0">
                {/* Poster & Status Badge */}
                <div className="relative rounded-xl sm:rounded-2xl overflow-hidden aspect-[16/9] sm:aspect-[21/9] bg-gradient-to-br from-slate-800 via-slate-900 to-slate-950">
                  {t.posterUrl ? (
                    <img
                      src={t.posterUrl}
                      alt={t.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-102 transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <Trophy className="w-10 h-10 text-amber-500/30" />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/25 to-transparent" />

                  {/* Badges on poster */}
                  <div className="absolute top-2.5 left-2.5 right-2.5 flex flex-wrap items-center gap-1.5">
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full backdrop-blur-md ${
                        isOngoing
                          ? 'bg-red-600/90 text-white'
                          : isCompleted
                          ? 'bg-emerald-600/90 text-white'
                          : isCancelled
                          ? 'bg-slate-700/95 text-slate-200'
                          : 'bg-amber-600/90 text-white'
                      }`}
                    >
                      {t.status}
                    </span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-slate-950/80 text-amber-300 backdrop-blur-md">
                      {t.classification.replace('_', ' ')}
                    </span>
                    {publishedMatchCount > 0 && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/90 text-slate-950 backdrop-blur-md">
                        Draw · {publishedMatchCount}M
                      </span>
                    )}
                  </div>

                  <div className="absolute bottom-2.5 left-2.5 right-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] sm:text-xs text-white">
                    <span className="font-bold flex items-center gap-1 truncate">
                      <Trophy className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      Prize: ₹{t.prizePool.toLocaleString()}
                    </span>
                    <span className="text-[10px] sm:text-[11px] text-slate-300 font-mono truncate">
                      {t.rulebookVersion}
                    </span>
                  </div>
                </div>

                {/* Tournament Name & Venue */}
                <div>
                  <h3 className="font-black text-white text-base group-hover:text-red-400 transition-colors line-clamp-1">
                    {t.name}
                  </h3>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 mt-1">
                    <span className="flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-slate-500" />
                      {t.venue}, {t.city}
                    </span>
                    <span>•</span>
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-slate-500" />
                      {t.startDate} to {t.endDate}
                    </span>
                  </div>
                  {isCancelled && t.cancellationReason && (
                    <p className="text-[11px] text-rose-300/90 mt-1.5">
                      Cancelled: {t.cancellationReason}
                    </p>
                  )}
                </div>

                {/* Categories tags */}
                <div className="flex flex-wrap gap-1.5">
                  {t.categories.slice(0, 3).map((cat) => (
                    <span key={cat} className="text-[10px] px-2 py-0.5 rounded bg-slate-950 text-slate-300 border border-slate-800">
                      {cat}
                    </span>
                  ))}
                  {t.categories.length > 3 && (
                    <span className="text-[10px] px-2 py-0.5 rounded bg-slate-950 text-slate-400">
                      +{t.categories.length - 3} more
                    </span>
                  )}
                </div>

                {/* Registration Capacity Progress Bar */}
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] text-slate-400">
                    <button
                      type="button"
                      onClick={() => onViewPlayers(t)}
                      className="hover:text-white transition-colors underline decoration-slate-700 underline-offset-2"
                    >
                      Registered Players
                    </button>
                    <span className="font-semibold text-slate-200">
                      {t.registeredCount || 0} / {t.maxCapacity} ({capacityPercent}%)
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-slate-950 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-red-600 to-amber-500 rounded-full transition-all"
                      style={{ width: `${capacityPercent}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 pt-3.5 mt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => onViewPlayers(t)}
                  className="py-2.5 px-2.5 sm:px-3 rounded-xl bg-slate-800/90 hover:bg-slate-700 text-slate-100 font-semibold text-xs transition-colors flex items-center justify-center gap-1.5 border border-slate-700 whitespace-nowrap"
                >
                  <Users className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  Players ({t.registeredCount || 0})
                </button>

                <button
                  type="button"
                  onClick={() => onSelectTournament(t)}
                  className="sm:flex-1 py-2.5 px-2.5 sm:px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <Trophy className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  {publishedMatchCount > 0 ? 'Read Fixture' : 'Draw & Brackets'}
                </button>

                {publishedMatchCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const tMatches = matches.filter((m) => m.tournamentId === t.id);
                      downloadFixturePdf({ tournament: t, matches: tMatches });
                    }}
                    className="py-2.5 px-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-300 font-semibold text-xs transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap"
                    title="Download official fixture PDF"
                  >
                    <Download className="w-3.5 h-3.5 shrink-0" />
                    PDF
                  </button>
                )}

                <button
                  type="button"
                  onClick={async () => {
                    const ok = await copyTextToClipboard(getTournamentShareUrl(t.id));
                    if (ok) {
                      setCopiedId(t.id);
                      setTimeout(() => {
                        setCopiedId((prev) => (prev === t.id ? null : prev));
                      }, 2500);
                    }
                  }}
                  className={`py-2.5 px-2.5 rounded-xl border text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap ${
                    copiedId === t.id
                      ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                      : 'bg-slate-800/80 hover:bg-slate-700 border-slate-700 text-slate-200'
                  }`}
                  title="Copy public fixture link"
                >
                  {copiedId === t.id ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  ) : (
                    <Link2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  )}
                  {copiedId === t.id ? 'Copied' : 'Link'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (savedTournamentIds.includes(t.id)) {
                      CarromDbService.removeTournamentFromOffline(t.id);
                    } else {
                      CarromDbService.saveTournamentForOffline(t);
                    }
                  }}
                  className={`py-2.5 px-2.5 rounded-xl border text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap ${
                    savedTournamentIds.includes(t.id)
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                      : 'bg-slate-800/80 hover:bg-slate-700 border-slate-700 text-slate-200'
                  }`}
                  title={
                    savedTournamentIds.includes(t.id)
                      ? 'Saved offline in localStorage'
                      : 'Save tournament & fixtures offline'
                  }
                >
                  {savedTournamentIds.includes(t.id) ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  ) : (
                    <HardDriveDownload className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  )}
                  {savedTournamentIds.includes(t.id) ? 'Saved' : 'Offline'}
                </button>

                {!isCompleted && !isCancelled && (
                  <button
                    type="button"
                    onClick={() => onRegister(t)}
                    className="col-span-2 sm:flex-1 py-2.5 px-3 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs transition-colors flex items-center justify-center gap-1.5 shadow-md whitespace-nowrap"
                  >
                    Register (₹{t.entryFee})
                  </button>
                )}

                {canModerateAnyTournament && (
                  <div className="col-span-2 sm:w-full flex items-center justify-end gap-2 pt-2 mt-1 border-t border-slate-800/80">
                    {isCancelled ? (
                      <button
                        type="button"
                        onClick={() => setActionDialog({ tournament: t, mode: 'restore' })}
                        className="px-2.5 py-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 font-semibold text-[11px] inline-flex items-center gap-1 transition-colors"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Reopen
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setActionDialog({ tournament: t, mode: 'cancel' })}
                        className="px-2.5 py-1.5 rounded-lg border border-amber-500/35 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 font-semibold text-[11px] inline-flex items-center gap-1 transition-colors"
                      >
                        <Ban className="w-3 h-3" />
                        Cancel
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setActionDialog({ tournament: t, mode: 'delete' })}
                      className="px-2.5 py-1.5 rounded-lg border border-rose-500/35 bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 font-semibold text-[11px] inline-flex items-center gap-1 transition-colors"
                    >
                      <Trash2 className="w-3 h-3" />
                      Delete
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {actionDialog && (
        <TournamentActionDialog
          tournament={actionDialog.tournament}
          mode={actionDialog.mode}
          matchCount={matches.filter((m) => m.tournamentId === actionDialog.tournament.id).length}
          onClose={() => setActionDialog(null)}
        />
      )}
    </div>
  );
};
