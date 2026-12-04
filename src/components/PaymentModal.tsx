import React, { useState } from 'react';
import {
  X,
  CreditCard,
  QrCode,
  ShieldCheck,
  CheckCircle2,
  Trophy,
  Loader2,
  Receipt
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { Tournament, TournamentCategory, TournamentRegistration } from '../types';
import { useAuth } from '../context/AuthContext';
import { CarromDbService } from '../firebase/db';

interface PaymentModalProps {
  tournament: Tournament;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const PaymentModal: React.FC<PaymentModalProps> = ({
  tournament,
  isOpen,
  onClose,
  onSuccess
}) => {
  const { currentUser, fbUser } = useAuth();
  const [category, setCategory] = useState<TournamentCategory>(tournament.categories[0] || "Men's Singles");
  const [partnerName, setPartnerName] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'upi' | 'card' | 'netbanking'>('upi');
  const [upiId, setUpiId] = useState(currentUser?.email ? `${currentUser.email.split('@')[0]}@okaxis` : 'player@upi');
  const [processing, setProcessing] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<{ txnId: string; regId: string } | null>(null);

  if (!isOpen || !currentUser) return null;

  const isDoubles = category.toLowerCase().includes('double');

  const handlePayAndRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setProcessing(true);
    setErrorMsg(null);

    // Simulate payment gateway processing time
    await new Promise((res) => setTimeout(res, 900));

    const txnId = `TXN-AICF-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 900 + 100)}`;
    const regId = `reg-${Date.now()}`;

    const registration: TournamentRegistration = {
      id: regId,
      tournamentId: tournament.id,
      tournamentName: tournament.name,
      playerId: fbUser?.uid || currentUser.uid,
      playerName: currentUser.displayName,
      playerPhoto: currentUser.photoURL,
      playerState: currentUser.state || 'India',
      category,
      ...(isDoubles && partnerName.trim() ? { partnerName: partnerName.trim() } : {}),
      status: 'approved',
      paymentStatus: 'completed',
      paymentRef: txnId,
      createdAt: new Date().toISOString()
    };

    try {
      await CarromDbService.registerPlayer(registration);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Registration failed. Please try again.');
      setProcessing(false);
      return;
    }

    // Add notification
    CarromDbService.addNotification({
      id: `notif-${Date.now()}`,
      userId: fbUser?.uid || currentUser.uid,
      title: 'Registration & Entry Fee Confirmed',
      message: `You are confirmed for ${tournament.name} (${category}). Txn: ${txnId}`,
      type: 'registration',
      link: tournament.id,
      isRead: false,
      createdAt: new Date().toISOString()
    });

    setReceipt({ txnId, regId });
    setProcessing(false);
    setCompleted(true);

    confetti({
      particleCount: 60,
      spread: 70,
      origin: { y: 0.6 }
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <div className="bg-slate-900 border border-slate-700/80 rounded-2xl max-w-md w-full p-4 sm:p-6 text-slate-100 shadow-2xl relative animate-in zoom-in-95 my-auto max-h-[94dvh] overflow-y-auto">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute right-4 top-4 p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
        >
          <X className="w-5 h-5" />
        </button>

        {!completed ? (
          <form onSubmit={handlePayAndRegister} className="space-y-4">
            {/* Header */}
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-red-600/20 text-red-400">
                <Receipt className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-base text-white">Tournament Registration</h3>
                <p className="text-xs text-slate-400">Razorpay / UPI Sports Checkout</p>
              </div>
            </div>

            {/* Tournament Summary Card */}
            <div className="bg-slate-950 p-3.5 rounded-xl border border-slate-800 text-xs space-y-1.5">
              <div className="font-bold text-white text-sm truncate">{tournament.name}</div>
              <div className="text-slate-400 flex items-center justify-between">
                <span>Venue: {tournament.city}, {tournament.state}</span>
                <span className="text-amber-400 font-semibold">{tournament.classification.replace('_', ' ')}</span>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-slate-800/80">
                <span className="text-slate-300">Registration Entry Fee:</span>
                <span className="text-base font-black text-emerald-400">₹{tournament.entryFee}</span>
              </div>
            </div>

            {/* Category Select */}
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Select Event Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as TournamentCategory)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-red-500"
              >
                {tournament.categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            {/* Partner Name if Doubles */}
            {isDoubles && (
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Doubles Partner Name</label>
                <input
                  type="text"
                  required
                  placeholder="Enter partner player name"
                  value={partnerName}
                  onChange={(e) => setPartnerName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-red-500"
                />
              </div>
            )}

            {/* Payment Method Tabs */}
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">Payment Method</label>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setPaymentMethod('upi')}
                  className={`p-2 rounded-xl border text-center text-xs font-semibold transition-all flex flex-col items-center gap-1 ${
                    paymentMethod === 'upi'
                      ? 'bg-red-600/20 border-red-500 text-white'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:bg-slate-800'
                  }`}
                >
                  <QrCode className="w-4 h-4 text-emerald-400" />
                  <span>UPI / QR</span>
                </button>

                <button
                  type="button"
                  onClick={() => setPaymentMethod('card')}
                  className={`p-2 rounded-xl border text-center text-xs font-semibold transition-all flex flex-col items-center gap-1 ${
                    paymentMethod === 'card'
                      ? 'bg-red-600/20 border-red-500 text-white'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:bg-slate-800'
                  }`}
                >
                  <CreditCard className="w-4 h-4 text-sky-400" />
                  <span>Debit / Card</span>
                </button>

                <button
                  type="button"
                  onClick={() => setPaymentMethod('netbanking')}
                  className={`p-2 rounded-xl border text-center text-xs font-semibold transition-all flex flex-col items-center gap-1 ${
                    paymentMethod === 'netbanking'
                      ? 'bg-red-600/20 border-red-500 text-white'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:bg-slate-800'
                  }`}
                >
                  <ShieldCheck className="w-4 h-4 text-amber-400" />
                  <span>NetBanking</span>
                </button>
              </div>
            </div>

            {/* UPI ID field */}
            {paymentMethod === 'upi' && (
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">VPA / UPI ID</label>
                <input
                  type="text"
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-red-500"
                />
              </div>
            )}

            {/* Security notice */}
            <div className="flex items-center gap-2 text-[11px] text-slate-400 bg-slate-950/60 p-2.5 rounded-xl border border-slate-800">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>256-bit encrypted sports escrow checkout. Official AICF/ICF rule compliance.</span>
            </div>

            {errorMsg && (
              <div className="bg-rose-950/50 border border-rose-500/40 rounded-xl p-3 text-xs text-rose-200">
                {errorMsg}
              </div>
            )}

            {/* Submit */}
            <button
              type="submit"
              disabled={processing}
              className="w-full py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs shadow-lg transition-all flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {processing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Processing Bank Authorization...
                </>
              ) : (
                `Pay ₹${tournament.entryFee} & Confirm Registration`
              )}
            </button>
          </form>
        ) : (
          /* Receipt Card */
          <div className="text-center py-4 space-y-4">
            <div className="w-16 h-16 rounded-full bg-emerald-500/20 border-2 border-emerald-400 text-emerald-400 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" />
            </div>

            <div>
              <h3 className="text-lg font-black text-white">Registration Confirmed!</h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Your entry has been submitted to the tournament committee.
              </p>
            </div>

            <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 text-left text-xs space-y-2">
              <div className="flex justify-between">
                <span className="text-slate-400">Player:</span>
                <span className="font-semibold text-white">{currentUser.displayName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Category:</span>
                <span className="font-semibold text-white">{category}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Amount Paid:</span>
                <span className="font-black text-emerald-400">₹{tournament.entryFee}</span>
              </div>
              <div className="flex justify-between border-t border-slate-800 pt-1.5">
                <span className="text-slate-400">Txn Reference:</span>
                <span className="font-mono text-amber-400">{receipt?.txnId}</span>
              </div>
            </div>

            <button
              onClick={() => {
                onSuccess();
                onClose();
              }}
              className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs transition-colors"
            >
              Done & View My Tournaments
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
