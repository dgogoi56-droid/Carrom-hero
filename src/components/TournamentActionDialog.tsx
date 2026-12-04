import React, { useEffect, useState } from 'react';
import { X, Ban, Trash2, AlertTriangle, RotateCcw } from 'lucide-react';
import { Tournament } from '../types';
import { CarromDbService } from '../firebase/db';
import { useAuth } from '../context/AuthContext';

export type TournamentActionMode = 'cancel' | 'delete' | 'restore';

interface TournamentActionDialogProps {
  tournament: Tournament | null;
  mode: TournamentActionMode;
  matchCount?: number;
  onClose: () => void;
  onCompleted?: (mode: TournamentActionMode, tournament: Tournament) => void;
}

const CANCEL_PRESETS = [
  'Venue unavailable',
  'Insufficient entries',
  'Weather / Force majeure',
  'Rescheduled to new dates'
];

export const TournamentActionDialog: React.FC<TournamentActionDialogProps> = ({
  tournament,
  mode,
  matchCount = 0,
  onClose,
  onCompleted
}) => {
  const { currentUser } = useAuth();
  const [reason, setReason] = useState('Venue unavailable');
  const [notifyUsers, setNotifyUsers] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!tournament) return;
    setReason('Venue unavailable');
    setNotifyUsers(true);
    setError(null);
    setIsProcessing(false);
  }, [tournament?.id, mode]);

  if (!tournament) return null;

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsProcessing(true);
    setError(null);

    try {
      if (mode === 'cancel') {
        await CarromDbService.cancelTournament(tournament, {
          reason: reason.trim() || 'Cancelled by tournament authority',
          cancelledByName: currentUser?.displayName || 'Tournament Organiser',
          notifyUsers
        });
      } else if (mode === 'restore') {
        await CarromDbService.restoreTournament(tournament);
      } else {
        await CarromDbService.deleteTournament(tournament.id);
      }
      onCompleted?.(mode, tournament);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : `Unable to ${mode} tournament. Please try again.`
      );
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <form
        onSubmit={handleConfirm}
        onClick={(e) => e.stopPropagation()}
        className="bg-[#12151C] border border-white/15 rounded-2xl max-w-md w-full p-5 text-slate-100 shadow-2xl space-y-4"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                mode === 'delete'
                  ? 'bg-rose-500/15 border-rose-500/35 text-rose-400'
                  : mode === 'cancel'
                  ? 'bg-amber-500/15 border-amber-500/35 text-amber-400'
                  : 'bg-emerald-500/15 border-emerald-500/35 text-emerald-400'
              }`}
            >
              {mode === 'delete' ? (
                <Trash2 className="w-5 h-5" />
              ) : mode === 'cancel' ? (
                <Ban className="w-5 h-5" />
              ) : (
                <RotateCcw className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-white">
                {mode === 'delete'
                  ? 'Delete Tournament Permanently'
                  : mode === 'cancel'
                  ? 'Cancel Tournament'
                  : 'Reopen Cancelled Tournament'}
              </h3>
              <p className="text-xs text-slate-400 mt-0.5 truncate">{tournament.name}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06]"
            aria-label="Close confirmation dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        {mode === 'delete' ? (
          <div className="bg-rose-950/35 border border-rose-500/30 rounded-xl p-3.5 text-xs text-rose-200 space-y-2">
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <div>
                <strong className="text-white">This action cannot be undone.</strong> Deleting{' '}
                <strong className="text-white">{tournament.name}</strong> will permanently remove:
              </div>
            </div>
            <ul className="list-disc pl-6 space-y-0.5 text-rose-200/90 tabular-nums">
              <li>The tournament record &amp; public draw link</li>
              <li>{tournament.registeredCount || 0} registered player entries</li>
              <li>{matchCount} published fixture {matchCount === 1 ? 'match' : 'matches'}</li>
            </ul>
          </div>
        ) : mode === 'cancel' ? (
          <div className="space-y-3 text-xs">
            <p className="text-slate-300 leading-relaxed">
              Cancelling marks <strong className="text-white">{tournament.name}</strong> as{' '}
              <span className="text-amber-300 font-semibold">Cancelled</span> and closes new player
              registrations while keeping its history accessible.
            </p>

            <div className="space-y-1.5">
              <label className="block text-[11px] font-semibold text-slate-400">
                Cancellation Reason
              </label>
              <div className="flex flex-wrap gap-1.5">
                {CANCEL_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setReason(preset)}
                    className={`px-2 py-1 rounded-md border text-[11px] transition-colors ${
                      reason === preset
                        ? 'bg-amber-500/20 border-amber-500/40 text-amber-200 font-semibold'
                        : 'bg-[#0B0D11] border-white/10 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <input
                type="text"
                maxLength={300}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Enter reason for cancellation..."
                className="w-full bg-[#0B0D11] border border-white/10 focus:border-amber-500/50 rounded-lg px-3 py-2 text-xs text-white placeholder-slate-500 outline-none"
              />
            </div>

            <label className="flex items-center gap-2 text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={notifyUsers}
                onChange={(e) => setNotifyUsers(e.target.checked)}
                className="accent-amber-500 w-3.5 h-3.5"
              />
              <span>Notify all registered players &amp; spectators</span>
            </label>
          </div>
        ) : (
          <p className="text-xs text-slate-300 leading-relaxed">
            Reopening sets <strong className="text-white">{tournament.name}</strong> back to{' '}
            <span className="text-emerald-300 font-semibold">Upcoming</span> and clears the
            cancellation notice so registrations and fixtures can resume.
          </p>
        )}

        {error && (
          <div className="bg-rose-950/50 border border-rose-500/40 rounded-lg px-3 py-2 text-xs text-rose-200">
            {error}
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/[0.08]">
          <button
            type="button"
            disabled={isProcessing}
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg bg-[#181C25] hover:bg-[#202531] text-slate-300 text-xs font-semibold transition-colors"
          >
            Keep As Is
          </button>
          <button
            type="submit"
            disabled={isProcessing}
            className={`px-4 py-2 rounded-lg font-bold text-xs transition-colors inline-flex items-center gap-1.5 disabled:opacity-60 ${
              mode === 'delete'
                ? 'bg-rose-600 hover:bg-rose-500 text-white'
                : mode === 'cancel'
                ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
            }`}
          >
            {mode === 'delete' ? (
              <>
                <Trash2 className="w-3.5 h-3.5" />
                {isProcessing ? 'Deleting...' : 'Delete Permanently'}
              </>
            ) : mode === 'cancel' ? (
              <>
                <Ban className="w-3.5 h-3.5" />
                {isProcessing ? 'Cancelling...' : 'Cancel Tournament'}
              </>
            ) : (
              <>
                <RotateCcw className="w-3.5 h-3.5" />
                {isProcessing ? 'Reopening...' : 'Reopen Tournament'}
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
};
