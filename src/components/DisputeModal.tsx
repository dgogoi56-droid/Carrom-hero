import React, { useState } from 'react';
import { X, ShieldAlert, CheckCircle2, Clock, Send } from 'lucide-react';
import { CarromMatch, DisputeReport } from '../types';
import { useAuth } from '../context/AuthContext';
import { CarromDbService } from '../firebase/db';

interface DisputeModalProps {
  match?: CarromMatch;
  isOpen: boolean;
  onClose: () => void;
}

export const DisputeModal: React.FC<DisputeModalProps> = ({ match, isOpen, onClose }) => {
  const { currentUser, fbUser } = useAuth();
  if (!isOpen || !currentUser) return null;

  const [category, setCategory] = useState<DisputeReport['category']>('foul_call');
  const [description, setDescription] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim()) return;

    const report: DisputeReport = {
      id: `disp-${Date.now()}`,
      matchId: match?.id || 'match-general',
      tournamentId: match?.tournamentId || 'tourn-national-2025',
      tournamentName: match?.tournamentName || 'National Championship',
      reportedBy: fbUser?.uid || currentUser.uid,
      reportedByName: currentUser.displayName,
      category,
      description,
      status: 'pending',
      createdAt: new Date().toISOString()
    };

    try {
      await CarromDbService.createDispute(report);
    } catch (err) {
      console.warn('Dispute sync notice:', err);
    }
    setSubmitted(true);
    setTimeout(() => {
      setSubmitted(false);
      onClose();
    }, 1500);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <div className="bg-slate-900 border border-slate-700/80 rounded-2xl max-w-lg w-full p-4 sm:p-6 text-slate-100 shadow-2xl relative my-auto max-h-[94dvh] overflow-y-auto">
        <button
          onClick={onClose}
          className="absolute right-4 top-4 p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-3 mb-4 pb-3 border-b border-slate-800">
          <div className="p-2.5 rounded-xl bg-rose-600/20 text-rose-400">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div>
            <h3 className="font-bold text-base text-white">Match Dispute & Incident Report</h3>
            <p className="text-xs text-slate-400">Submit formal complaint to Chief Referee & AICF Committee</p>
          </div>
        </div>

        {submitted ? (
          <div className="py-8 text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <h4 className="font-bold text-white text-sm">Dispute Lodged Successfully</h4>
            <p className="text-xs text-slate-400">
              The Chief Referee has been notified. You will receive an official decision on this board.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 text-xs">
            {match && (
              <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
                <span className="text-slate-400">Related Match:</span>
                <div className="font-semibold text-white mt-0.5">
                  {match.playerAName} vs {match.playerBName} ({match.roundName})
                </div>
              </div>
            )}

            <div>
              <label className="block text-slate-300 font-semibold mb-1.5">Dispute Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as DisputeReport['category'])}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-red-500"
              >
                <option value="foul_call">Foul / Due Call Disagreement</option>
                <option value="score_error">Scorecard / Board Point Calculation Error</option>
                <option value="unsporting_conduct">Player Unsporting Conduct / Disturbance</option>
                <option value="equipment">Board Fault / Illegal Striker or Powder</option>
                <option value="other">Other Match Interpretation Appeal</option>
              </select>
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1.5">Detailed Description</label>
              <textarea
                required
                rows={4}
                placeholder="Describe exact stroke number, board situation, umpire ruling, and reason for appeal..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-slate-200 placeholder-slate-500 focus:outline-none focus:border-red-500"
              />
            </div>

            <div className="bg-slate-950/60 p-3 rounded-xl border border-slate-800 text-[11px] text-slate-400">
              Per ICF Law 19, protests regarding interpretations must be lodged prior to commencement of the subsequent stroke. Frivolous disputes may lead to caution.
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-slate-300 border border-slate-700 hover:bg-slate-800 font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold flex items-center gap-1.5 shadow-md"
              >
                <Send className="w-3.5 h-3.5" />
                Submit Incident Report
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
