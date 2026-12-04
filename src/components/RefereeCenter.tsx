import React, { useEffect, useMemo, useState } from 'react';
import {
  Play,
  CheckCircle2,
  AlertTriangle,
  FileCheck,
  Scale,
  Star,
  IndianRupee,
  MapPin,
  Search,
  Pencil,
  Flag,
  MessageSquarePlus,
  Check,
  X
} from 'lucide-react';
import {
  CarromMatch,
  Tournament,
  UmpirePublicProfile,
  UmpireReview
} from '../types';
import { useAuth } from '../context/AuthContext';
import { CarromDbService } from '../firebase/db';
import { LiveScoringModal } from './LiveScoringModal';
import { DisputeModal } from './DisputeModal';

const CHECKLIST_ITEMS = [
  { id: 'surface', label: 'Board surface level & 74cm play area verified' },
  { id: 'pieces', label: '9 White, 9 Black + Red Queen inspected' },
  { id: 'striker', label: 'Boric powder certified & striker weight ≤ 15g' }
];

const StarRow: React.FC<{
  value: number;
  onChange?: (next: number) => void;
  size?: 'sm' | 'md';
}> = ({ value, onChange, size = 'sm' }) => {
  const iconCls = size === 'md' ? 'w-5 h-5' : 'w-3.5 h-3.5';
  return (
    <div className="inline-flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((star) => {
        const filled = star <= Math.round(value);
        if (onChange) {
          return (
            <button
              key={star}
              type="button"
              onClick={() => onChange(star)}
              className="p-0.5 hover:scale-110 transition-transform"
              aria-label={`Rate ${star} out of 5`}
            >
              <Star
                className={`${iconCls} ${
                  filled ? 'text-amber-400 fill-amber-400' : 'text-slate-600'
                }`}
              />
            </button>
          );
        }
        return (
          <Star
            key={star}
            className={`${iconCls} ${
              filled ? 'text-amber-400 fill-amber-400' : 'text-slate-700'
            }`}
          />
        );
      })}
    </div>
  );
};

export const RefereeCenter: React.FC = () => {
  const { currentUser } = useAuth();
  const [activeTab, setActiveTab] = useState<'umpires' | 'desk'>('umpires');
  const [matches, setMatches] = useState<CarromMatch[]>([]);
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [umpires, setUmpires] = useState<UmpirePublicProfile[]>([]);
  const [reviews, setReviews] = useState<UmpireReview[]>([]);

  const [scoringMatch, setScoringMatch] = useState<CarromMatch | null>(null);
  const [disputeMatch, setDisputeMatch] = useState<CarromMatch | null>(null);

  // Umpire directory & fee estimator state
  const [searchQuery, setSearchQuery] = useState('');
  const [availableOnly, setAvailableOnly] = useState(false);
  const [estimateDays, setEstimateDays] = useState<number>(2);
  const [selectedUmpireId, setSelectedUmpireId] = useState<string | null>(null);

  // Umpire profile / daily fee editor state
  const [showProfileEditor, setShowProfileEditor] = useState(false);
  const [profileName, setProfileName] = useState('');
  const [profileGrade, setProfileGrade] = useState('AICF National Grade A Umpire');
  const [profileLicense, setProfileLicense] = useState('');
  const [profileCity, setProfileCity] = useState('');
  const [profileState, setProfileState] = useState('');
  const [profileFeePerDay, setProfileFeePerDay] = useState<number>(2500);
  const [profileMatchesCount, setProfileMatchesCount] = useState<number>(50);
  const [profileAvailable, setProfileAvailable] = useState<boolean>(true);
  const [profileBio, setProfileBio] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState<string | null>(null);

  // Write a review state
  const [reviewRating, setReviewRating] = useState<number>(5);
  const [reviewAccuracy, setReviewAccuracy] = useState<number>(5);
  const [reviewFairness, setReviewFairness] = useState<number>(5);
  const [reviewPunctuality, setReviewPunctuality] = useState<number>(5);
  const [reviewTournament, setReviewTournament] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewFeedback, setReviewFeedback] = useState<string | null>(null);

  // Officiating desk checklist & quick walkover state
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({
    surface: true,
    pieces: true,
    striker: true
  });
  const [walkoverMatchId, setWalkoverMatchId] = useState<string | null>(null);
  const [walkoverWinnerSide, setWalkoverWinnerSide] = useState<'playerA' | 'playerB'>('playerA');
  const [walkoverReason, setWalkoverReason] = useState('No-show (15 min grace)');
  const [savingWalkover, setSavingWalkover] = useState(false);
  const [deskBanner, setDeskBanner] = useState<string | null>(null);

  useEffect(() => {
    const unsubMatches = CarromDbService.subscribeMatches(setMatches);
    const unsubTournaments = CarromDbService.subscribeTournaments(setTournaments);
    const unsubUmpires = CarromDbService.subscribeUmpireProfiles(setUmpires);
    const unsubReviews = CarromDbService.subscribeUmpireReviews(setReviews);
    return () => {
      unsubMatches();
      unsubTournaments();
      unsubUmpires();
      unsubReviews();
    };
  }, []);

  // Pre-select first umpire when directory loads
  useEffect(() => {
    if (!selectedUmpireId && umpires.length > 0) {
      setSelectedUmpireId(umpires[0].id);
    }
  }, [umpires, selectedUmpireId]);

  const myUmpireProfile = useMemo(() => {
    if (!currentUser) return null;
    return umpires.find((u) => u.id === currentUser.uid) || null;
  }, [umpires, currentUser]);

  const reviewsByUmpire = useMemo(() => {
    const map = new Map<string, UmpireReview[]>();
    reviews.forEach((r) => {
      const list = map.get(r.umpireId) || [];
      list.push(r);
      map.set(r.umpireId, list);
    });
    return map;
  }, [reviews]);

  const getUmpireStats = (umpireId: string) => {
    const list = reviewsByUmpire.get(umpireId) || [];
    if (list.length === 0) {
      return { count: 0, avg: 0, accuracy: 0, fairness: 0, punctuality: 0 };
    }
    const avg = list.reduce((sum, r) => sum + r.rating, 0) / list.length;
    const accList = list.filter((r) => typeof r.ruleAccuracy === 'number');
    const fairList = list.filter((r) => typeof r.fairness === 'number');
    const punctList = list.filter((r) => typeof r.punctuality === 'number');
    return {
      count: list.length,
      avg,
      accuracy: accList.length ? accList.reduce((s, r) => s + (r.ruleAccuracy || 0), 0) / accList.length : avg,
      fairness: fairList.length ? fairList.reduce((s, r) => s + (r.fairness || 0), 0) / fairList.length : avg,
      punctuality: punctList.length ? punctList.reduce((s, r) => s + (r.punctuality || 0), 0) / punctList.length : avg
    };
  };

  const filteredUmpires = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return umpires.filter((u) => {
      if (availableOnly && !u.isAvailable) return false;
      if (!q) return true;
      return [u.displayName, u.grade, u.city, u.state, u.licenseNumber]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [umpires, searchQuery, availableOnly]);

  const selectedUmpire = useMemo(() => {
    return (
      umpires.find((u) => u.id === selectedUmpireId) ||
      filteredUmpires[0] ||
      umpires[0] ||
      null
    );
  }, [umpires, filteredUmpires, selectedUmpireId]);

  const selectedUmpireReviews = useMemo(() => {
    if (!selectedUmpire) return [];
    return reviewsByUmpire.get(selectedUmpire.id) || [];
  }, [selectedUmpire, reviewsByUmpire]);

  const selectedStats = selectedUmpire
    ? getUmpireStats(selectedUmpire.id)
    : { count: 0, avg: 0, accuracy: 0, fairness: 0, punctuality: 0 };

  const openProfileEditor = (target?: UmpirePublicProfile | null) => {
    const source = target || myUmpireProfile;
    setProfileName(source?.displayName || currentUser?.displayName || '');
    setProfileGrade(source?.grade || currentUser?.umpireGrade || 'AICF National Grade A Umpire');
    setProfileLicense(source?.licenseNumber || currentUser?.licenseNumber || 'AICF-UMP-2025-101');
    setProfileCity(source?.city || currentUser?.city || '');
    setProfileState(source?.state || currentUser?.state || '');
    setProfileFeePerDay(source?.feePerDay ?? currentUser?.feePerDay ?? 2500);
    setProfileMatchesCount(source?.matchesOfficiated ?? 25);
    setProfileAvailable(source?.isAvailable ?? true);
    setProfileBio(source?.bio || currentUser?.umpireBio || '');
    setProfileFeedback(null);
    setShowProfileEditor(true);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !profileName.trim()) return;
    setSavingProfile(true);
    setProfileFeedback(null);
    try {
      const targetId = currentUser.uid;
      await CarromDbService.saveUmpireProfile({
        id: targetId,
        displayName: profileName.trim(),
        grade: profileGrade.trim() || 'Certified Umpire',
        licenseNumber: profileLicense.trim() || 'AICF-CERTIFIED',
        city: profileCity.trim() || 'Mumbai',
        state: profileState.trim() || 'Maharashtra',
        feePerDay: Math.max(0, Number(profileFeePerDay) || 0),
        matchesOfficiated: Math.max(0, Number(profileMatchesCount) || 0),
        isAvailable: profileAvailable,
        bio: profileBio.trim() || undefined,
        updatedAt: new Date().toISOString()
      });
      await CarromDbService.updateUser({
        ...currentUser,
        feePerDay: Math.max(0, Number(profileFeePerDay) || 0),
        umpireGrade: profileGrade.trim() || currentUser.umpireGrade,
        licenseNumber: profileLicense.trim() || currentUser.licenseNumber,
        umpireBio: profileBio.trim() || currentUser.umpireBio
      });
      setSelectedUmpireId(targetId);
      setProfileFeedback('Daily fee & umpire profile saved.');
      setTimeout(() => {
        setShowProfileEditor(false);
        setProfileFeedback(null);
      }, 1200);
    } catch (err) {
      setProfileFeedback(err instanceof Error ? err.message : 'Unable to save umpire profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUmpire || !reviewComment.trim()) return;
    setSubmittingReview(true);
    setReviewFeedback(null);
    try {
      await CarromDbService.addUmpireReview({
        umpireId: selectedUmpire.id,
        umpireName: selectedUmpire.displayName,
        reviewerId: currentUser?.uid || 'guest',
        reviewerName: currentUser?.displayName || 'Tournament Participant',
        reviewerRole: currentUser?.role || 'player',
        tournamentName: reviewTournament.trim() || undefined,
        rating: reviewRating,
        ruleAccuracy: reviewAccuracy,
        fairness: reviewFairness,
        punctuality: reviewPunctuality,
        comment: reviewComment.trim()
      });
      setReviewComment('');
      setReviewTournament('');
      setReviewRating(5);
      setReviewAccuracy(5);
      setReviewFairness(5);
      setReviewPunctuality(5);
      setReviewFeedback('Review published.');
      setTimeout(() => setReviewFeedback(null), 2600);
    } catch (err) {
      setReviewFeedback(err instanceof Error ? err.message : 'Unable to publish review.');
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleRecordDeskWalkover = async (m: CarromMatch, e: React.FormEvent) => {
    e.preventDefault();
    const tournament = tournaments.find((t) => t.id === m.tournamentId);
    if (!tournament) return;
    setSavingWalkover(true);
    try {
      const outcome = await CarromDbService.markMatchWalkover({
        match: m,
        tournament,
        winnerSide: walkoverWinnerSide,
        reason: walkoverReason.trim() || 'No-show (15 min grace)'
      });
      const winnerName = walkoverWinnerSide === 'playerA' ? m.playerAName : m.playerBName;
      setWalkoverMatchId(null);
      setDeskBanner(
        outcome.nextRoundGenerated
          ? `Walkover (W/O) awarded to ${winnerName}. ${outcome.nextRoundLabel} generated automatically.`
          : `Walkover (W/O) awarded to ${winnerName} (25–0) on Board #${m.boardNumber || 1}.`
      );
    } catch (err) {
      setDeskBanner(err instanceof Error ? err.message : 'Unable to record walkover.');
    } finally {
      setSavingWalkover(false);
    }
  };

  const liveCount = matches.filter((m) => m.status === 'live').length;

  return (
    <div className="space-y-5 min-w-0">
      {/* Clean Header */}
      <div className="bg-[#12151C] border border-white/[0.08] rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center shrink-0">
            <Scale className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-bold text-white tracking-tight">
              Umpire Panel &amp; Officiating Desk
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              {umpires.length} Certified Umpires · {reviews.length} Verified Reviews ·{' '}
              {myUmpireProfile
                ? `Your Rate: ₹${myUmpireProfile.feePerDay.toLocaleString('en-IN')}/day`
                : `${liveCount} Live ${liveCount === 1 ? 'Board' : 'Boards'}`}
            </p>
          </div>
        </div>

        {/* Segmented Tab Switch + Primary Action */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center p-1 rounded-xl bg-[#0B0D11] border border-white/[0.08] text-xs">
            <button
              type="button"
              onClick={() => setActiveTab('umpires')}
              className={`px-3.5 py-1.5 rounded-lg font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'umpires'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Umpire Fees &amp; Reviews
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('desk')}
              className={`px-3.5 py-1.5 rounded-lg font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'desk'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Officiating Desk ({matches.length})
            </button>
          </div>

          {activeTab === 'desk' ? (
            <button
              type="button"
              onClick={() => {
                const firstLive = matches.find((m) => m.status === 'live') || matches[0];
                if (firstLive) setScoringMatch(firstLive);
              }}
              className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition-colors inline-flex items-center gap-1.5 shrink-0"
            >
              <Play className="w-3.5 h-3.5 fill-slate-950" />
              Open Scorecard
            </button>
          ) : (
            currentUser && (
              <button
                type="button"
                onClick={() => openProfileEditor()}
                className="px-3.5 py-2 rounded-xl bg-[#181C25] hover:bg-[#202531] border border-white/10 text-slate-100 font-semibold text-xs transition-colors inline-flex items-center gap-1.5 shrink-0"
              >
                <Pencil className="w-3.5 h-3.5 text-amber-400" />
                {myUmpireProfile ? 'Edit My Daily Fee' : 'Register as Umpire'}
              </button>
            )
          )}
        </div>
      </div>

      {/* TAB 1: UMPIRE FEES PER DAY & REVIEWS */}
      {activeTab === 'umpires' ? (
        <div className="space-y-4">
          {/* Edit My Umpire Profile & Daily Fee Form */}
          {showProfileEditor && currentUser && (
            <form
              onSubmit={handleSaveProfile}
              className="bg-[#12151C] border border-amber-500/30 rounded-2xl p-4 sm:p-5 space-y-4"
            >
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/[0.08]">
                <div>
                  <h2 className="text-sm font-bold text-white">
                    Umpire Credentials &amp; Daily Officiating Fee
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Visible to tournament hosts and players looking to book certified umpires.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowProfileEditor(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06]"
                  aria-label="Close profile editor"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={profileName}
                    onChange={(e) => setProfileName(e.target.value)}
                    className="w-full bg-[#0B0D11] border border-white/10 rounded-lg px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                    Umpire Grade / Certification
                  </label>
                  <input
                    type="text"
                    required
                    value={profileGrade}
                    onChange={(e) => setProfileGrade(e.target.value)}
                    placeholder="e.g. AICF National Grade A Umpire"
                    className="w-full bg-[#0B0D11] border border-white/10 rounded-lg px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                    License Number
                  </label>
                  <input
                    type="text"
                    value={profileLicense}
                    onChange={(e) => setProfileLicense(e.target.value)}
                    placeholder="AICF-UMP-2025-048"
                    className="w-full bg-[#0B0D11] border border-white/10 rounded-lg px-3 py-2 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                    Fee Per Day (₹ INR)
                  </label>
                  <div className="relative">
                    <IndianRupee className="w-3.5 h-3.5 text-amber-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="number"
                      min={0}
                      max={100000}
                      step={100}
                      required
                      value={profileFeePerDay}
                      onChange={(e) => setProfileFeePerDay(Number(e.target.value))}
                      className="w-full bg-[#0B0D11] border border-amber-500/40 rounded-lg pl-8 pr-3 py-2 text-white font-mono font-bold tabular-nums"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {[1500, 2500, 3500, 5000].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setProfileFeePerDay(preset)}
                        className="px-2 py-0.5 rounded bg-[#0B0D11] border border-white/10 text-[10px] text-slate-300 hover:text-amber-300 font-mono tabular-nums"
                      >
                        ₹{preset.toLocaleString('en-IN')}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                    City
                  </label>
                  <input
                    type="text"
                    value={profileCity}
                    onChange={(e) => setProfileCity(e.target.value)}
                    placeholder="Mumbai"
                    className="w-full bg-[#0B0D11] border border-white/10 rounded-lg px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                    State
                  </label>
                  <input
                    type="text"
                    value={profileState}
                    onChange={(e) => setProfileState(e.target.value)}
                    placeholder="Maharashtra"
                    className="w-full bg-[#0B0D11] border border-white/10 rounded-lg px-3 py-2 text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                    Experience &amp; Officiating Bio
                  </label>
                  <input
                    type="text"
                    value={profileBio}
                    onChange={(e) => setProfileBio(e.target.value)}
                    placeholder="e.g. 10+ years officiating State & National Carrom Championships..."
                    className="w-full bg-[#0B0D11] border border-white/10 rounded-lg px-3 py-2 text-white"
                  />
                </div>
                <div className="flex items-end">
                  <label className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#0B0D11] border border-white/10 cursor-pointer">
                    <span className="text-slate-300 font-medium">Available for Booking</span>
                    <input
                      type="checkbox"
                      checked={profileAvailable}
                      onChange={(e) => setProfileAvailable(e.target.checked)}
                      className="accent-amber-500 w-4 h-4"
                    />
                  </label>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <span className="text-xs text-emerald-400 font-medium">
                  {profileFeedback || ''}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowProfileEditor(false)}
                    className="px-3.5 py-2 rounded-lg bg-[#181C25] text-slate-300 hover:text-white text-xs font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 disabled:opacity-60"
                  >
                    <Check className="w-3.5 h-3.5" />
                    {savingProfile ? 'Saving...' : 'Save Fee & Profile'}
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* Filter & Multi-Day Fee Estimator Bar */}
          <div className="bg-[#12151C] border border-white/[0.08] rounded-2xl p-3.5 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 flex-1 min-w-0">
              <div className="relative flex-1 min-w-0">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search umpire by name, city, state, or grade..."
                  className="w-full bg-[#0B0D11] border border-white/[0.08] focus:border-amber-500/40 rounded-lg pl-8 pr-3 py-1.5 text-xs text-white placeholder-slate-500 outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => setAvailableOnly((prev) => !prev)}
                className={`px-3 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap transition-colors ${
                  availableOnly
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : 'bg-[#0B0D11] border-white/[0.08] text-slate-300 hover:border-white/20'
                }`}
              >
                {availableOnly ? 'Available Only' : 'All Availability'}
              </button>
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-2 text-xs shrink-0">
              <span className="text-slate-400 font-medium">Estimate Fees For:</span>
              <div className="inline-flex items-center p-0.5 rounded-lg bg-[#0B0D11] border border-white/[0.08]">
                {[1, 2, 3, 4, 5].map((days) => (
                  <button
                    key={days}
                    type="button"
                    onClick={() => setEstimateDays(days)}
                    className={`px-2.5 py-1 rounded-md font-mono font-semibold tabular-nums transition-colors ${
                      estimateDays === days
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {days}d
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Two-Column Directory + Reviews & Fee Details */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Left Column: Certified Umpire Directory */}
            <div className="lg:col-span-5 space-y-2.5">
              {filteredUmpires.length === 0 ? (
                <div className="bg-[#12151C] border border-white/[0.08] rounded-2xl p-6 text-center text-xs text-slate-400">
                  No umpires match your search filter.
                </div>
              ) : (
                filteredUmpires.map((u) => {
                  const stats = getUmpireStats(u.id);
                  const isSelected = selectedUmpire?.id === u.id;
                  const totalEstimate = u.feePerDay * estimateDays;

                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => setSelectedUmpireId(u.id)}
                      className={`w-full text-left p-4 rounded-2xl border transition-colors space-y-2.5 ${
                        isSelected
                          ? 'bg-[#171B24] border-amber-500/50'
                          : 'bg-[#12151C] border-white/[0.08] hover:border-white/20'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-sm text-white truncate">
                              {u.displayName}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                            {u.grade}
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <div className="font-mono font-bold text-sm text-amber-400 tabular-nums">
                            ₹{u.feePerDay.toLocaleString('en-IN')}
                            <span className="text-[10px] text-slate-400 font-sans font-normal">
                              /day
                            </span>
                          </div>
                          {estimateDays > 1 && (
                            <div className="text-[10px] font-mono text-slate-400 tabular-nums mt-0.5">
                              ₹{totalEstimate.toLocaleString('en-IN')} ({estimateDays}d)
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] pt-2 border-t border-white/[0.06]">
                        <div className="flex items-center gap-1.5 text-slate-400 min-w-0">
                          <MapPin className="w-3 h-3 text-slate-500 shrink-0" />
                          <span className="truncate">
                            {u.city}, {u.state}
                          </span>
                          <span>·</span>
                          <span className={u.isAvailable ? 'text-emerald-400 font-medium' : 'text-slate-500'}>
                            {u.isAvailable ? 'Available' : 'Booked'}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                          <span className="font-mono font-bold text-white tabular-nums">
                            {stats.count > 0 ? stats.avg.toFixed(1) : 'New'}
                          </span>
                          <span className="text-slate-500 tabular-nums">
                            ({stats.count})
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {/* Right Column: Selected Umpire Fee Summary, Rating Breakdown & Reviews */}
            <div className="lg:col-span-7 space-y-4">
              {selectedUmpire ? (
                <>
                  {/* Selected Umpire Profile & Fee Breakdown Card */}
                  <div className="bg-[#12151C] border border-white/[0.08] rounded-2xl p-4 sm:p-5 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-base sm:text-lg font-bold text-white">
                            {selectedUmpire.displayName}
                          </h2>
                          <span
                            className={`text-[11px] font-semibold ${
                              selectedUmpire.isAvailable ? 'text-emerald-400' : 'text-slate-400'
                            }`}
                          >
                            · {selectedUmpire.isAvailable ? 'Available for Tournaments' : 'Currently Booked'}
                          </span>
                        </div>
                        <div className="text-xs text-slate-400 mt-1">
                          {selectedUmpire.grade} · License{' '}
                          <span className="font-mono text-slate-300">
                            {selectedUmpire.licenseNumber}
                          </span>
                        </div>
                        <div className="text-xs text-slate-400 mt-0.5">
                          {selectedUmpire.city}, {selectedUmpire.state} ·{' '}
                          <span className="font-mono tabular-nums text-slate-300">
                            {selectedUmpire.matchesOfficiated}+
                          </span>{' '}
                          matches officiated
                        </div>
                      </div>

                      {/* Fee Per Day Box */}
                      <div className="bg-[#0B0D11] border border-amber-500/30 rounded-xl px-4 py-2.5 text-left sm:text-right shrink-0">
                        <div className="text-[10px] uppercase tracking-wider font-semibold text-slate-400">
                          Officiating Fee
                        </div>
                        <div className="text-lg font-mono font-bold text-amber-400 tabular-nums mt-0.5">
                          ₹{selectedUmpire.feePerDay.toLocaleString('en-IN')}
                          <span className="text-xs font-sans font-normal text-slate-400">
                            {' '}
                            / day
                          </span>
                        </div>
                        <div className="text-[11px] font-mono text-slate-400 tabular-nums">
                          {estimateDays}-day total: ₹
                          {(selectedUmpire.feePerDay * estimateDays).toLocaleString('en-IN')}
                        </div>
                      </div>
                    </div>

                    {selectedUmpire.bio && (
                      <p className="text-xs text-slate-300 leading-relaxed border-t border-white/[0.06] pt-3">
                        {selectedUmpire.bio}
                      </p>
                    )}

                    {/* Ratings Summary */}
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 pt-3 border-t border-white/[0.06] items-center">
                      <div className="sm:col-span-4 bg-[#0B0D11] border border-white/[0.06] rounded-xl p-3 text-center">
                        <div className="text-2xl font-mono font-bold text-white tabular-nums">
                          {selectedStats.count > 0 ? selectedStats.avg.toFixed(1) : '—'}
                        </div>
                        <div className="mt-1 flex justify-center">
                          <StarRow value={selectedStats.avg} />
                        </div>
                        <div className="text-[11px] text-slate-400 mt-1 tabular-nums">
                          {selectedStats.count}{' '}
                          {selectedStats.count === 1 ? 'verified review' : 'verified reviews'}
                        </div>
                      </div>

                      <div className="sm:col-span-8 space-y-2 text-xs">
                        {[
                          { label: 'Rule Accuracy', val: selectedStats.accuracy },
                          { label: 'Fairness & Impartiality', val: selectedStats.fairness },
                          { label: 'Punctuality & Discipline', val: selectedStats.punctuality }
                        ].map((metric) => (
                          <div key={metric.label} className="space-y-1">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="text-slate-300">{metric.label}</span>
                              <span className="font-mono font-semibold text-white tabular-nums">
                                {selectedStats.count > 0 ? `${metric.val.toFixed(1)} / 5` : '—'}
                              </span>
                            </div>
                            <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                              <div
                                className="h-full rounded-full bg-amber-400 transition-all"
                                style={{
                                  width:
                                    selectedStats.count > 0
                                      ? `${Math.min(100, (metric.val / 5) * 100)}%`
                                      : '0%'
                                }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Write a Review Form */}
                  <form
                    onSubmit={handleSubmitReview}
                    className="bg-[#12151C] border border-white/[0.08] rounded-2xl p-4 sm:p-5 space-y-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-bold text-white uppercase tracking-wider">
                        <MessageSquarePlus className="w-4 h-4 text-amber-400" />
                        Review {selectedUmpire.displayName}
                      </div>
                      {reviewFeedback && (
                        <span className="text-xs font-semibold text-emerald-400">
                          {reviewFeedback}
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div className="bg-[#0B0D11] border border-white/[0.06] rounded-xl p-3 flex items-center justify-between">
                        <span className="font-semibold text-slate-200">Overall Rating</span>
                        <StarRow value={reviewRating} onChange={setReviewRating} size="md" />
                      </div>
                      <div>
                        <input
                          type="text"
                          list="carrom-tournaments-list"
                          value={reviewTournament}
                          onChange={(e) => setReviewTournament(e.target.value)}
                          placeholder="Tournament name (optional)"
                          className="w-full h-full bg-[#0B0D11] border border-white/[0.08] rounded-xl px-3 py-2.5 text-xs text-white placeholder-slate-500 outline-none focus:border-amber-500/40"
                        />
                        <datalist id="carrom-tournaments-list">
                          {tournaments.map((t) => (
                            <option key={t.id} value={t.name} />
                          ))}
                        </datalist>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11px]">
                      <div className="bg-[#0B0D11] border border-white/[0.06] rounded-lg px-3 py-2 flex items-center justify-between gap-2">
                        <span className="text-slate-400">Rule Accuracy</span>
                        <StarRow value={reviewAccuracy} onChange={setReviewAccuracy} />
                      </div>
                      <div className="bg-[#0B0D11] border border-white/[0.06] rounded-lg px-3 py-2 flex items-center justify-between gap-2">
                        <span className="text-slate-400">Fairness</span>
                        <StarRow value={reviewFairness} onChange={setReviewFairness} />
                      </div>
                      <div className="bg-[#0B0D11] border border-white/[0.06] rounded-lg px-3 py-2 flex items-center justify-between gap-2">
                        <span className="text-slate-400">Punctuality</span>
                        <StarRow value={reviewPunctuality} onChange={setReviewPunctuality} />
                      </div>
                    </div>

                    <textarea
                      rows={2}
                      required
                      value={reviewComment}
                      onChange={(e) => setReviewComment(e.target.value)}
                      placeholder="Share feedback on foul calls, board control, impartiality, and time management..."
                      className="w-full bg-[#0B0D11] border border-white/[0.08] focus:border-amber-500/40 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 outline-none resize-none"
                    />

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-500">
                        Posting as{' '}
                        <strong className="text-slate-300">
                          {currentUser?.displayName || 'Tournament Participant'}
                        </strong>
                      </span>
                      <button
                        type="submit"
                        disabled={submittingReview || !reviewComment.trim()}
                        className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition-colors disabled:opacity-50"
                      >
                        {submittingReview ? 'Submitting...' : 'Submit Review'}
                      </button>
                    </div>
                  </form>

                  {/* Verified Reviews Feed */}
                  <div className="bg-[#12151C] border border-white/[0.08] rounded-2xl overflow-hidden">
                    <div className="px-4 py-3 border-b border-white/[0.06] flex items-center justify-between text-xs">
                      <span className="font-bold text-white">
                        Player &amp; Host Reviews ({selectedUmpireReviews.length})
                      </span>
                      <span className="text-slate-400">Most recent first</span>
                    </div>

                    {selectedUmpireReviews.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-400">
                        No reviews yet for {selectedUmpire.displayName}. Be the first to review their officiating.
                      </div>
                    ) : (
                      <div className="divide-y divide-white/[0.06]">
                        {selectedUmpireReviews.map((rev) => (
                          <div key={rev.id} className="p-4 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                                <span className="font-semibold text-white">
                                  {rev.reviewerName}
                                </span>
                                <span className="text-slate-500">·</span>
                                <span className="text-slate-400 capitalize">
                                  {rev.reviewerRole}
                                </span>
                                {rev.tournamentName && (
                                  <>
                                    <span className="text-slate-500">·</span>
                                    <span className="text-slate-400">{rev.tournamentName}</span>
                                  </>
                                )}
                              </div>

                              <div className="flex items-center gap-2">
                                <StarRow value={rev.rating} />
                                <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                                  {new Date(rev.createdAt).toLocaleDateString('en-IN', {
                                    day: '2-digit',
                                    month: 'short',
                                    year: 'numeric'
                                  })}
                                </span>
                              </div>
                            </div>

                            <p className="text-xs text-slate-300 leading-relaxed">
                              {rev.comment}
                            </p>

                            {(rev.ruleAccuracy || rev.fairness || rev.punctuality) && (
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400 font-mono tabular-nums">
                                {rev.ruleAccuracy && <span>Rules {rev.ruleAccuracy}/5</span>}
                                {rev.fairness && <span>· Fairness {rev.fairness}/5</span>}
                                {rev.punctuality && <span>· Punctuality {rev.punctuality}/5</span>}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              ) : null}
            </div>
          </div>
        </div>
      ) : (
        /* TAB 2: OFFICIATING DESK */
        <div className="space-y-4">
          {deskBanner && (
            <div className="bg-emerald-950/40 border border-emerald-500/40 rounded-xl p-3 text-xs text-emerald-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{deskBanner}</span>
              </div>
              <button
                type="button"
                onClick={() => setDeskBanner(null)}
                className="text-emerald-300 hover:text-white font-semibold"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Interactive Pre-Match Umpire Inspection Checklist */}
          <div className="bg-[#12151C] border border-white/[0.08] rounded-2xl p-4 text-xs">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2 font-bold text-slate-200 uppercase tracking-wider text-[11px]">
                <FileCheck className="w-4 h-4 text-emerald-400" />
                Pre-Match Board Inspection Checklist (ICF Laws 1–3)
              </div>
              <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                {Object.values(checkedItems).filter(Boolean).length}/{CHECKLIST_ITEMS.length} Verified
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {CHECKLIST_ITEMS.map((item) => {
                const isChecked = !!checkedItems[item.id];
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() =>
                      setCheckedItems((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                    }
                    className={`p-2.5 rounded-xl border text-left flex items-center gap-2 transition-colors ${
                      isChecked
                        ? 'bg-[#0B0D11] border-emerald-500/30 text-slate-200'
                        : 'bg-[#0B0D11] border-white/[0.06] text-slate-400 hover:border-white/20'
                    }`}
                  >
                    <CheckCircle2
                      className={`w-4 h-4 shrink-0 ${
                        isChecked ? 'text-emerald-400' : 'text-slate-600'
                      }`}
                    />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Match Queue */}
          <div className="space-y-2.5">
            <h2 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
              Match Queue &amp; Officiating Boards
            </h2>

            {matches.length === 0 ? (
              <div className="bg-[#12151C] border border-white/[0.08] rounded-2xl p-8 text-center text-xs text-slate-400">
                No matches scheduled right now.
              </div>
            ) : (
              <div className="space-y-2.5">
                {matches.map((m) => {
                  const isLive = m.status === 'live';
                  const isCompleted = m.status === 'completed';
                  const isWoOpen = walkoverMatchId === m.id;

                  return (
                    <div
                      key={m.id}
                      className={`p-4 rounded-2xl border transition-colors space-y-3 ${
                        isLive
                          ? 'bg-[#151922] border-rose-500/40'
                          : 'bg-[#12151C] border-white/[0.08]'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                        <div className="space-y-1.5 flex-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-mono font-bold text-amber-400 tabular-nums">
                              Board #{m.boardNumber || 1}
                            </span>
                            <span className="text-slate-600">·</span>
                            <span className="text-slate-200 font-semibold">{m.roundName}</span>
                            <span className="text-slate-600">·</span>
                            <span className="text-slate-400">{m.category}</span>
                            {isLive && (
                              <span className="text-[10px] text-rose-300 font-bold bg-rose-500/15 border border-rose-500/30 px-2 py-0.5 rounded">
                                LIVE
                              </span>
                            )}
                            {isCompleted && (
                              <span className="text-[10px] text-emerald-400 font-semibold">
                                · {m.isWalkover ? 'Final (W/O)' : 'Final'}
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-bold text-white">
                            <span className="truncate">{m.playerAName}</span>
                            <span className="font-mono text-amber-400 tabular-nums">
                              {m.scoreA} – {m.scoreB}
                            </span>
                            <span className="truncate">{m.playerBName}</span>
                          </div>

                          <div className="text-xs text-slate-400">
                            {m.tournamentName} · Target {m.targetPoints} pts · Board{' '}
                            {m.currentBoard || 1}/{m.maxBoards}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end">
                          {!isCompleted && (
                            <button
                              type="button"
                              onClick={() => {
                                setWalkoverMatchId(isWoOpen ? null : m.id);
                                setWalkoverWinnerSide('playerA');
                                setWalkoverReason('No-show (15 min grace)');
                              }}
                              className="px-3 py-2 rounded-lg border border-white/10 bg-[#181C25] hover:bg-amber-500/15 text-xs font-semibold text-amber-300 transition-colors inline-flex items-center gap-1.5"
                            >
                              <Flag className="w-3.5 h-3.5" />
                              Walkover
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => setDisputeMatch(m)}
                            className="px-3 py-2 rounded-lg border border-white/10 bg-[#181C25] hover:bg-[#202531] text-xs font-semibold text-slate-300 hover:text-rose-300 transition-colors inline-flex items-center gap-1.5"
                          >
                            <AlertTriangle className="w-3.5 h-3.5" />
                            Incident
                          </button>

                          <button
                            type="button"
                            onClick={() => setScoringMatch(m)}
                            className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition-colors inline-flex items-center gap-1.5"
                          >
                            <Scale className="w-3.5 h-3.5" />
                            {isCompleted ? 'Review Scorecard' : 'Score Board'}
                          </button>
                        </div>
                      </div>

                      {isWoOpen && !isCompleted && (
                        <form
                          onSubmit={(e) => handleRecordDeskWalkover(m, e)}
                          className="pt-3 border-t border-white/[0.08] grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end text-xs"
                        >
                          <div className="sm:col-span-4">
                            <label className="block text-[11px] text-slate-400 mb-1">
                              Award Walkover (25–0) To
                            </label>
                            <div className="grid grid-cols-2 gap-1.5">
                              <button
                                type="button"
                                onClick={() => setWalkoverWinnerSide('playerA')}
                                className={`px-2.5 py-1.5 rounded-lg border truncate font-semibold ${
                                  walkoverWinnerSide === 'playerA'
                                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                                    : 'bg-[#0B0D11] border-white/10 text-slate-300'
                                }`}
                              >
                                {m.playerAName}
                              </button>
                              <button
                                type="button"
                                onClick={() => setWalkoverWinnerSide('playerB')}
                                className={`px-2.5 py-1.5 rounded-lg border truncate font-semibold ${
                                  walkoverWinnerSide === 'playerB'
                                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                                    : 'bg-[#0B0D11] border-white/10 text-slate-300'
                                }`}
                              >
                                {m.playerBName}
                              </button>
                            </div>
                          </div>
                          <div className="sm:col-span-5">
                            <label className="block text-[11px] text-slate-400 mb-1">
                              Reason
                            </label>
                            <input
                              type="text"
                              value={walkoverReason}
                              onChange={(e) => setWalkoverReason(e.target.value)}
                              className="w-full bg-[#0B0D11] border border-white/10 rounded-lg px-2.5 py-1.5 text-white"
                            />
                          </div>
                          <div className="sm:col-span-3 flex items-center gap-1.5">
                            <button
                              type="submit"
                              disabled={savingWalkover}
                              className="flex-1 py-1.5 px-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold disabled:opacity-60"
                            >
                              {savingWalkover ? 'Saving...' : 'Confirm W/O'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setWalkoverMatchId(null)}
                              className="py-1.5 px-2.5 rounded-lg bg-[#0B0D11] border border-white/10 text-slate-400 hover:text-white"
                            >
                              Cancel
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Live Scoring Modal */}
      {scoringMatch && (
        <LiveScoringModal
          match={scoringMatch}
          isOpen={!!scoringMatch}
          onClose={() => setScoringMatch(null)}
          isRefereeOrOrganiser={true}
        />
      )}

      {/* Dispute Modal */}
      {disputeMatch && (
        <DisputeModal
          match={disputeMatch}
          isOpen={!!disputeMatch}
          onClose={() => setDisputeMatch(null)}
        />
      )}
    </div>
  );
};
