import React, { useMemo, useState } from 'react';
import {
  Plus,
  Users,
  Trophy,
  Pencil,
  SlidersHorizontal,
  Link2,
  Check,
  FileDown,
  MoreHorizontal,
  Search,
  X,
  UserPlus,
  Download,
  Sparkles,
  CheckCircle2,
  QrCode,
  Ban,
  Trash2,
  RotateCcw
} from 'lucide-react';
import { copyTextToClipboard, getTournamentShareUrl } from '../utils/shareLinks';
import { downloadFixturePdf } from '../utils/fixtureExport';
import {
  Tournament,
  TournamentCategory,
  TournamentFormat,
  TournamentClassification,
  TournamentRegistration,
  CarromMatch
} from '../types';
import { useAuth } from '../context/AuthContext';
import { CarromDbService } from '../firebase/db';
import { FixtureGeneratorModal } from './FixtureGeneratorModal';
import { EditTournamentModal } from './EditTournamentModal';
import { FixtureModifierModal } from './FixtureModifierModal';
import { QrPosterModal } from './QrPosterModal';
import { TournamentActionDialog, TournamentActionMode } from './TournamentActionDialog';

interface OrganiserDashboardProps {
  onTournamentCreated?: () => void;
  onOpenLiveScore?: (tournamentId: string) => void;
  onViewPlayers?: (tournament: Tournament) => void;
  onViewDraw?: (tournament: Tournament) => void;
  autoOpenCreate?: boolean;
  onConsumeAutoOpen?: () => void;
}

interface DraftPlayerEntry {
  id: string;
  name: string;
  category: TournamentCategory;
  state: string;
}

const ALL_CATEGORIES: TournamentCategory[] = [
  "Men's Singles",
  "Women's Singles",
  "Men's Doubles",
  "Women's Doubles",
  "Mixed Doubles",
  "Junior Singles",
  "Junior Doubles",
  "Team Championship",
  "Open Category"
];

const formatDateRange = (startDate?: string, endDate?: string): string => {
  if (!startDate) return 'Dates TBD';
  const fmt = (raw: string) => {
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return raw;
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  };
  if (!endDate || endDate === startDate) return fmt(startDate);
  return `${fmt(startDate)} – ${fmt(endDate)}`;
};

const STATUS_TEXT: Record<Tournament['status'], { label: string; className: string }> = {
  ongoing: { label: 'Ongoing', className: 'text-rose-400' },
  upcoming: { label: 'Upcoming', className: 'text-amber-400' },
  completed: { label: 'Completed', className: 'text-emerald-400' },
  cancelled: { label: 'Cancelled', className: 'text-slate-500' }
};

export const OrganiserDashboard: React.FC<OrganiserDashboardProps> = ({
  onTournamentCreated,
  onViewPlayers,
  onViewDraw,
  autoOpenCreate,
  onConsumeAutoOpen
}) => {
  const { currentUser, fbUser, isCloudAuthenticated, signInWithGoogle } = useAuth();
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [matches, setMatches] = useState<CarromMatch[]>([]);
  const [isCreating, setIsCreating] = useState(Boolean(autoOpenCreate));
  const [selectedTournamentForFixtures, setSelectedTournamentForFixtures] = useState<Tournament | null>(null);
  const [editingTournament, setEditingTournament] = useState<Tournament | null>(null);
  const [modifyingFixturesTournament, setModifyingFixturesTournament] = useState<Tournament | null>(null);
  const [qrPosterTournament, setQrPosterTournament] = useState<Tournament | null>(null);
  const [actionDialog, setActionDialog] = useState<{
    tournament: Tournament;
    mode: TournamentActionMode;
  } | null>(null);
  const [actionBanner, setActionBanner] = useState<string | null>(null);
  const [lastCreatedTournament, setLastCreatedTournament] = useState<Tournament | null>(null);
  const [copiedTournamentId, setCopiedTournamentId] = useState<string | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'upcoming' | 'ongoing' | 'completed' | 'cancelled'>('all');
  const [scope, setScope] = useState<'mine' | 'all'>('mine');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Tournament Creation Form State
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [venue, setVenue] = useState('');
  const [city, setCity] = useState('New Delhi');
  const [state, setState] = useState('Delhi');
  const [contactPhone, setContactPhone] = useState(currentUser?.phone || '+91 99990 11223');
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 3);
    return d.toISOString().slice(0, 10);
  });
  const [registrationDeadline, setRegistrationDeadline] = useState(() => new Date().toISOString().slice(0, 10));
  const [entryFee, setEntryFee] = useState(500);
  const [prizePool, setPrizePool] = useState(50000);
  const [maxCapacity, setMaxCapacity] = useState(64);
  const [format, setFormat] = useState<TournamentFormat>('single_elimination');
  const [classification, setClassification] = useState<TournamentClassification>('official_sanctioned');
  const [rulebookVersion, setRulebookVersion] = useState('ICF-2024-V3');
  const [selectedCategories, setSelectedCategories] = useState<TournamentCategory[]>([
    "Men's Singles",
    "Women's Singles"
  ]);
  const [draftPlayerName, setDraftPlayerName] = useState('');
  const [draftPlayerCategory, setDraftPlayerCategory] = useState<TournamentCategory>("Men's Singles");
  const [draftPlayers, setDraftPlayers] = useState<DraftPlayerEntry[]>([]);
  const [openFixturesAfterPublish, setOpenFixturesAfterPublish] = useState(false);

  React.useEffect(() => {
    const unsubT = CarromDbService.subscribeTournaments((list) => {
      setTournaments(list);
    });
    const unsubM = CarromDbService.subscribeMatches((list) => {
      setMatches(list);
    });
    return () => {
      unsubT();
      unsubM();
    };
  }, []);

  React.useEffect(() => {
    if (autoOpenCreate) {
      setIsCreating(true);
      onConsumeAutoOpen?.();
    }
  }, [autoOpenCreate, onConsumeAutoOpen]);

  const isAdmin = currentUser?.role === 'superadmin';
  const canManageAnyTournament =
    currentUser?.role === 'superadmin' || currentUser?.role === 'organiser';

  // Filter strictly to tournaments organised by this host
  const myOrganisedTournaments = useMemo(() => {
    const uids = new Set([fbUser?.uid, currentUser?.uid].filter(Boolean) as string[]);
    const hostName = currentUser?.displayName?.trim().toLowerCase() || '';

    return tournaments.filter((t) => {
      if (uids.has(t.organiserId)) return true;
      if (hostName && t.organiserName?.trim().toLowerCase() === hostName) return true;
      return false;
    });
  }, [tournaments, fbUser?.uid, currentUser?.uid, currentUser?.displayName]);

  const activeBaseList = scope === 'mine' ? myOrganisedTournaments : tournaments;

  const visibleTournaments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeBaseList
      .filter((t) => {
        if (statusFilter !== 'all' && t.status !== statusFilter) return false;
        if (!q) return true;
        return (
          t.name.toLowerCase().includes(q) ||
          t.city.toLowerCase().includes(q) ||
          t.venue.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
  }, [activeBaseList, searchQuery, statusFilter]);

  const summaryMetrics = useMemo(() => {
    const baseIds = new Set(activeBaseList.map((t) => t.id));
    const relevantMatches = matches.filter((m) => baseIds.has(m.tournamentId));
    const totalEntries = activeBaseList.reduce((sum, t) => sum + (t.registeredCount || 0), 0);
    const liveMatchesCount = relevantMatches.filter((m) => m.status === 'live').length;
    return {
      hostedCount: activeBaseList.length,
      totalEntries,
      fixturesCount: relevantMatches.length,
      liveMatchesCount
    };
  }, [activeBaseList, matches]);

  const applyPreset = (preset: 'club' | 'state' | 'national') => {
    if (preset === 'club') {
      setName('Club Carrom Open');
      setVenue('City Gymkhana Carrom Hall');
      setCity('Pune');
      setState('Maharashtra');
      setEntryFee(350);
      setPrizePool(25000);
      setMaxCapacity(32);
      setFormat('single_elimination');
      setClassification('recreational');
      setRulebookVersion('REC-CLUB-HOUSE');
      setSelectedCategories(["Men's Singles", "Women's Singles", 'Open Category']);
      setDescription('Club-level knockout championship. Boards and powder provided at venue.');
    } else if (preset === 'state') {
      setName('State Ranking Carrom Championship');
      setVenue('District Indoor Sports Complex');
      setCity('Chennai');
      setState('Tamil Nadu');
      setEntryFee(750);
      setPrizePool(125000);
      setMaxCapacity(64);
      setFormat('group_knockout');
      setClassification('rules_based');
      setRulebookVersion('AICF-REG-2024');
      setSelectedCategories(["Men's Singles", "Women's Singles", "Junior Singles"]);
      setDescription('State ranking championship conducted under AICF Laws of Carrom.');
    } else {
      setName('National Ranking Carrom Cup');
      setVenue('Indira Gandhi Indoor Arena');
      setCity('New Delhi');
      setState('Delhi');
      setEntryFee(1500);
      setPrizePool(500000);
      setMaxCapacity(128);
      setFormat('single_elimination');
      setClassification('official_sanctioned');
      setRulebookVersion('ICF-2024-V3');
      setSelectedCategories(["Men's Singles", "Women's Singles", "Men's Doubles", 'Mixed Doubles']);
      setDescription('Sanctioned national ranking championship governed by ICF 8th Edition Laws.');
    }
  };

  const handleCategoryToggle = (cat: TournamentCategory) => {
    if (selectedCategories.includes(cat)) {
      if (selectedCategories.length > 1) {
        setSelectedCategories(selectedCategories.filter((c) => c !== cat));
      }
    } else {
      setSelectedCategories([...selectedCategories, cat]);
    }
  };

  const handleAddDraftPlayers = () => {
    const raw = draftPlayerName.trim();
    if (!raw) return;
    const cat = selectedCategories.includes(draftPlayerCategory)
      ? draftPlayerCategory
      : selectedCategories[0];
    const names = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const newEntries: DraftPlayerEntry[] = [];
    for (const n of names) {
      const exists = draftPlayers.some(
        (d) => d.name.toLowerCase() === n.toLowerCase() && d.category === cat
      );
      if (!exists) {
        newEntries.push({
          id: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: n,
          category: cat,
          state: state.trim() || 'India'
        });
      }
    }
    if (newEntries.length > 0) {
      setDraftPlayers((prev) => [...prev, ...newEntries]);
    }
    setDraftPlayerName('');
  };

  const handleCreateTournament = async (e: React.FormEvent, triggerFixtures = openFixturesAfterPublish) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSubmitError(null);
    setIsSubmitting(true);

    const allDrafts = [...draftPlayers];
    if (draftPlayerName.trim()) {
      const cat = selectedCategories.includes(draftPlayerCategory)
        ? draftPlayerCategory
        : selectedCategories[0];
      const names = draftPlayerName
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      names.forEach((n, idx) => {
        if (!allDrafts.some((d) => d.name.toLowerCase() === n.toLowerCase() && d.category === cat)) {
          allDrafts.push({
            id: `draft-auto-${Date.now()}-${idx}`,
            name: n,
            category: cat,
            state: state.trim() || 'India'
          });
        }
      });
    }

    const newTournament: Tournament = {
      id: `tourn-${Date.now()}`,
      name: name.trim(),
      description: description.trim(),
      posterUrl: '',
      venue: venue.trim(),
      city: city.trim(),
      state: state.trim(),
      startDate,
      endDate,
      registrationDeadline,
      organiserId: fbUser?.uid || currentUser?.uid || 'organiser-1',
      organiserName: currentUser?.displayName || 'Tournament Committee',
      contactPhone: contactPhone.trim() || '+91 99990 11223',
      entryFee: Number(entryFee),
      prizePool: Number(prizePool),
      prizeBreakdown: {
        first: Math.round(Number(prizePool) * 0.5),
        second: Math.round(Number(prizePool) * 0.25),
        third: Math.round(Number(prizePool) * 0.15),
        trophy: true,
        certificates: true
      },
      maxCapacity: Math.max(4, Number(maxCapacity) || 64),
      registeredCount: allDrafts.length,
      categories: selectedCategories,
      format,
      rulebookVersion,
      classification,
      status: 'upcoming',
      createdAt: new Date().toISOString()
    };

    try {
      await CarromDbService.createTournament(newTournament);

      if (allDrafts.length > 0) {
        const ts = Date.now();
        const draftedRegs: TournamentRegistration[] = allDrafts.map((dp, i) => ({
          id: `reg-host-${ts}-${i}`,
          tournamentId: newTournament.id,
          tournamentName: newTournament.name,
          playerId: `walkin-${ts}-${i}`,
          playerName: dp.name,
          playerState: dp.state,
          category: dp.category,
          status: 'approved',
          paymentStatus: 'completed',
          paymentRef: `HOST-${ts.toString().slice(-5)}-${i + 1}`,
          createdAt: new Date().toISOString()
        }));

        await CarromDbService.registerPlayersBatch(newTournament, draftedRegs, {
          allowCustomPlayerId: true
        });
      }

      setScope('mine');
      setIsCreating(false);
      setLastCreatedTournament({ ...newTournament, registeredCount: allDrafts.length });
      setName('');
      setDescription('');
      setDraftPlayerName('');
      setDraftPlayers([]);
      setOpenFixturesAfterPublish(false);

      if (triggerFixtures || allDrafts.length >= 2) {
        setSelectedTournamentForFixtures({
          ...newTournament,
          registeredCount: allDrafts.length
        });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to create tournament.';
      setSubmitError(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleExportRegistrationsCsv = (tournament: Tournament) => {
    const registrations = CarromDbService.getRegistrations(tournament.id);
    const rows = [
      ['Registration ID', 'Player Name', 'Category', 'State', 'Payment Status', 'Payment Ref'],
      ...registrations.map((r) => [
        r.id,
        r.playerName,
        r.category,
        r.playerState || '',
        r.paymentStatus,
        r.paymentRef || ''
      ])
    ];
    const csv = '\uFEFF' + rows.map((row) => row.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${tournament.name.replace(/\s+/g, '_')}_Players.csv`;
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }, 200);
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-8 min-w-0">
      {/* Clean Executive Header */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-white/[0.08]">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-semibold text-white tracking-tight">
            {scope === 'mine' ? 'My Tournaments' : 'All Circuit Tournaments'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            Manage your organised events, player entries, fixtures, and official results.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {(canManageAnyTournament || (myOrganisedTournaments.length === 0 && tournaments.length > 0)) && (
            <div className="inline-flex items-center p-0.5 rounded-lg bg-[#12151C] border border-white/[0.08] text-xs">
              <button
                type="button"
                onClick={() => setScope('mine')}
                className={`px-3 py-1.5 rounded-md font-medium transition-colors whitespace-nowrap tabular-nums ${
                  scope === 'mine' ? 'bg-white/[0.09] text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Mine ({myOrganisedTournaments.length})
              </button>
              <button
                type="button"
                onClick={() => setScope('all')}
                className={`px-3 py-1.5 rounded-md font-medium transition-colors whitespace-nowrap tabular-nums ${
                  scope === 'all' ? 'bg-white/[0.09] text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                All ({tournaments.length})
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setIsCreating((prev) => !prev)}
            className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs sm:text-sm transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            {isCreating ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            {isCreating ? 'Close' : 'New Tournament'}
          </button>
        </div>
      </header>

      {/* Cloud Sync Prompt (only when not signed in to cloud) */}
      {!isCloudAuthenticated && (
        <div className="bg-[#12151C] border border-white/[0.08] rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <p className="text-slate-300">
            Changes are currently saved in this browser. Sign in with Google to sync your tournaments across devices.
          </p>
          <button
            type="button"
            onClick={signInWithGoogle}
            className="px-3.5 py-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 font-semibold whitespace-nowrap shrink-0 transition-colors"
          >
            Sign In with Google
          </button>
        </div>
      )}

      {/* Error / Created Confirmation */}
      {submitError && (
        <div className="bg-rose-950/40 border border-rose-500/35 rounded-xl px-4 py-3 text-xs text-rose-200 flex items-center justify-between gap-3">
          <span>{submitError}</span>
          <button
            type="button"
            onClick={() => setSubmitError(null)}
            className="text-rose-300 hover:text-white"
            aria-label="Dismiss error"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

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
            aria-label="Dismiss notice"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {lastCreatedTournament && (
        <div className="bg-[#12151C] border border-emerald-500/35 rounded-xl px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-start gap-2.5 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="font-semibold text-white truncate">{lastCreatedTournament.name}</div>
              <p className="text-slate-400 mt-0.5">
                Tournament published. Add players or generate the draw whenever ready.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onViewPlayers && (
              <button
                type="button"
                onClick={() => onViewPlayers(lastCreatedTournament)}
                className="px-3 py-1.5 rounded-lg border border-white/10 hover:border-white/20 text-slate-200 font-medium whitespace-nowrap transition-colors"
              >
                Manage Players
              </button>
            )}
            <button
              type="button"
              onClick={() => setSelectedTournamentForFixtures(lastCreatedTournament)}
              className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold whitespace-nowrap transition-colors"
            >
              Generate Fixtures
            </button>
            {onTournamentCreated && (
              <button
                type="button"
                onClick={onTournamentCreated}
                className="px-2.5 py-1.5 text-slate-400 hover:text-white font-medium whitespace-nowrap transition-colors"
              >
                Public View
              </button>
            )}
            <button
              type="button"
              onClick={() => setLastCreatedTournament(null)}
              className="p-1 text-slate-500 hover:text-slate-200"
              aria-label="Dismiss notice"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Clean Tournament Creation Form */}
      {isCreating && (
        <form
          onSubmit={handleCreateTournament}
          className="bg-[#12151C] border border-white/[0.1] rounded-xl p-5 sm:p-6 text-xs space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
            <div>
              <h2 className="text-base font-semibold text-white">Create Tournament</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Enter event details and optionally add initial players to generate fixtures immediately.
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-[11px] text-slate-500 mr-1">Preset:</span>
              <button
                type="button"
                onClick={() => applyPreset('club')}
                className="px-2.5 py-1 rounded-md bg-[#181C25] hover:bg-[#202531] text-slate-300 border border-white/[0.08] font-medium whitespace-nowrap"
              >
                Club
              </button>
              <button
                type="button"
                onClick={() => applyPreset('state')}
                className="px-2.5 py-1 rounded-md bg-[#181C25] hover:bg-[#202531] text-slate-300 border border-white/[0.08] font-medium whitespace-nowrap"
              >
                State
              </button>
              <button
                type="button"
                onClick={() => applyPreset('national')}
                className="px-2.5 py-1 rounded-md bg-[#181C25] hover:bg-[#202531] text-slate-300 border border-white/[0.08] font-medium whitespace-nowrap"
              >
                National
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-slate-300 font-medium mb-1.5">Tournament Name</label>
              <input
                type="text"
                required
                placeholder="e.g. City Open Carrom Championship"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full bg-[#0B0D11] border border-white/[0.1] focus:border-amber-500/60 rounded-lg px-3 py-2 text-white placeholder-slate-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-slate-300 font-medium mb-1.5">Venue</label>
              <input
                type="text"
                required
                placeholder="e.g. Indoor Sports Hall"
                value={venue}
                onChange={(e) => setVenue(e.target.value)}
                className="w-full bg-[#0B0D11] border border-white/[0.1] focus:border-amber-500/60 rounded-lg px-3 py-2 text-white placeholder-slate-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-slate-300 font-medium mb-1.5">City</label>
              <input
                type="text"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full bg-[#0B0D11] border border-white/[0.1] focus:border-amber-500/60 rounded-lg px-3 py-2 text-white outline-none"
              />
            </div>

            <div>
              <label className="block text-slate-300 font-medium mb-1.5">State</label>
              <input
                type="text"
                required
                value={state}
                onChange={(e) => setState(e.target.value)}
                className="w-full bg-[#0B0D11] border border-white/[0.1] focus:border-amber-500/60 rounded-lg px-3 py-2 text-white outline-none"
              />
            </div>

            <div>
              <label className="block text-slate-300 font-medium mb-1.5">Dates (Start – End)</label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full bg-[#0B0D11] border border-white/[0.1] focus:border-amber-500/60 rounded-lg px-2.5 py-2 text-white outline-none"
                />
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full bg-[#0B0D11] border border-white/[0.1] focus:border-amber-500/60 rounded-lg px-2.5 py-2 text-white outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-slate-300 font-medium mb-1.5">Registration Deadline</label>
              <input
                type="date"
                value={registrationDeadline}
                onChange={(e) => setRegistrationDeadline(e.target.value)}
                className="w-full bg-[#0B0D11] border border-white/[0.1] focus:border-amber-500/60 rounded-lg px-3 py-2 text-white outline-none"
              />
            </div>

            <div className="grid grid-cols-3 gap-2 sm:col-span-2">
              <div>
                <label className="block text-slate-300 font-medium mb-1.5">Entry Fee (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={entryFee}
                  onChange={(e) => setEntryFee(Number(e.target.value))}
                  className="w-full bg-[#0B0D11] border border-white/[0.1] focus:border-amber-500/60 rounded-lg px-3 py-2 text-white font-mono tabular-nums outline-none"
                />
              </div>
              <div>
                <label className="block text-slate-300 font-medium mb-1.5">Prize Pool (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={prizePool}
                  onChange={(e) => setPrizePool(Number(e.target.value))}
                  className="w-full bg-[#0B0D11] border border-white/[0.1] focus:border-amber-500/60 rounded-lg px-3 py-2 text-white font-mono tabular-nums outline-none"
                />
              </div>
              <div>
                <label className="block text-slate-300 font-medium mb-1.5">Max Entries</label>
                <input
                  type="number"
                  min={4}
                  max={1024}
                  value={maxCapacity}
                  onChange={(e) => setMaxCapacity(Number(e.target.value))}
                  className="w-full bg-[#0B0D11] border border-white/[0.1] focus:border-amber-500/60 rounded-lg px-3 py-2 text-white font-mono tabular-nums outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-slate-300 font-medium mb-1.5">Format</label>
              <select
                value={format}
                onChange={(e) => setFormat(e.target.value as TournamentFormat)}
                className="w-full bg-[#0B0D11] border border-white/[0.1] focus:border-amber-500/60 rounded-lg px-3 py-2 text-white outline-none"
              >
                <option value="single_elimination">Single Elimination Knockout</option>
                <option value="double_elimination">Double Elimination</option>
                <option value="round_robin">Round Robin League</option>
                <option value="group_knockout">Group Stage + Knockout</option>
              </select>
            </div>

            <div>
              <label className="block text-slate-300 font-medium mb-1.5">Contact Phone</label>
              <input
                type="text"
                required
                placeholder="+91 98765 43210"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                className="w-full bg-[#0B0D11] border border-white/[0.1] focus:border-amber-500/60 rounded-lg px-3 py-2 text-white outline-none"
              />
            </div>

            <div>
              <label className="block text-slate-300 font-medium mb-1.5">Sanctioning</label>
              <select
                value={classification}
                onChange={(e) => setClassification(e.target.value as TournamentClassification)}
                className="w-full bg-[#0B0D11] border border-white/[0.1] focus:border-amber-500/60 rounded-lg px-3 py-2 text-white outline-none"
              >
                <option value="official_sanctioned">Officially Sanctioned (AICF)</option>
                <option value="rules_based">Rules-Based (ICF)</option>
                <option value="recreational">Recreational / Club</option>
              </select>
            </div>

            <div>
              <label className="block text-slate-300 font-medium mb-1.5">Rulebook</label>
              <select
                value={rulebookVersion}
                onChange={(e) => setRulebookVersion(e.target.value)}
                className="w-full bg-[#0B0D11] border border-white/[0.1] focus:border-amber-500/60 rounded-lg px-3 py-2 text-white outline-none"
              >
                <option value="ICF-2024-V3">ICF 8th Edition (2024)</option>
                <option value="AICF-REG-2024">AICF National Regulations</option>
                <option value="REC-CLUB-HOUSE">Club House Rules</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-slate-300 font-medium mb-2">Event Categories</label>
            <div className="flex flex-wrap gap-1.5">
              {ALL_CATEGORIES.map((cat) => {
                const isSelected = selectedCategories.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => handleCategoryToggle(cat)}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                      isSelected
                        ? 'bg-amber-500/15 border-amber-500/50 text-amber-300'
                        : 'bg-[#0B0D11] border-white/[0.08] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-slate-300 font-medium mb-1.5">Notes &amp; Guidelines (Optional)</label>
            <textarea
              rows={2}
              placeholder="Reporting time, dress code, board specifications..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full bg-[#0B0D11] border border-white/[0.1] focus:border-amber-500/60 rounded-lg p-3 text-white placeholder-slate-500 outline-none"
            />
          </div>

          {/* Optional Quick Player Roster */}
          <div className="pt-4 border-t border-white/[0.08] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-slate-200 font-medium">
                <UserPlus className="w-4 h-4 text-slate-400" />
                Initial Players (Optional)
              </div>
              {draftPlayers.length > 0 && (
                <span className="text-[11px] text-slate-400 tabular-nums">
                  {draftPlayers.length} added
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <input
                type="text"
                placeholder="Add names separated by commas (e.g. Rohan, Priya, Amit)"
                value={draftPlayerName}
                onChange={(e) => setDraftPlayerName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddDraftPlayers();
                  }
                }}
                className="sm:col-span-6 bg-[#0B0D11] border border-white/[0.1] focus:border-amber-500/60 rounded-lg px-3 py-2 text-white placeholder-slate-500 outline-none"
              />
              <select
                value={
                  selectedCategories.includes(draftPlayerCategory)
                    ? draftPlayerCategory
                    : selectedCategories[0]
                }
                onChange={(e) => setDraftPlayerCategory(e.target.value as TournamentCategory)}
                className="sm:col-span-4 bg-[#0B0D11] border border-white/[0.1] rounded-lg px-3 py-2 text-white outline-none"
              >
                {selectedCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleAddDraftPlayers}
                className="sm:col-span-2 px-3 py-2 rounded-lg border border-white/[0.12] hover:border-white/25 bg-[#181C25] text-slate-200 font-medium transition-colors"
              >
                Add
              </button>
            </div>

            {draftPlayers.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {draftPlayers.map((dp) => (
                  <span
                    key={dp.id}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#0B0D11] border border-white/[0.08] text-xs text-slate-200"
                  >
                    <span>{dp.name}</span>
                    <span className="text-[11px] text-slate-500">{dp.category}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setDraftPlayers((prev) => prev.filter((item) => item.id !== dp.id))
                      }
                      className="text-slate-500 hover:text-rose-400"
                      aria-label={`Remove ${dp.name}`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-4 border-t border-white/[0.08]">
            <button
              type="button"
              onClick={() => setIsCreating(false)}
              className="px-4 py-2 rounded-lg border border-white/[0.1] hover:border-white/20 text-slate-300 font-medium transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              onClick={() => setOpenFixturesAfterPublish(false)}
              disabled={isSubmitting}
              className="px-4 py-2 rounded-lg bg-[#181C25] hover:bg-[#202531] border border-white/[0.12] text-white font-semibold disabled:opacity-60 transition-colors"
            >
              {isSubmitting ? 'Saving...' : 'Create Tournament'}
            </button>
            <button
              type="submit"
              onClick={() => setOpenFixturesAfterPublish(true)}
              disabled={isSubmitting}
              className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold disabled:opacity-60 transition-colors"
            >
              {isSubmitting ? 'Saving...' : 'Create & Generate Fixtures'}
            </button>
          </div>
        </form>
      )}

      {/* Flat 4-Cell Summary Strip */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-white/[0.08] rounded-xl overflow-hidden border border-white/[0.08]">
        <div className="bg-[#12151C] px-4 py-3.5 sm:px-5 sm:py-4">
          <p className="text-xs text-slate-400">Organised Events</p>
          <p className="text-xl sm:text-2xl font-semibold text-white tabular-nums tracking-tight mt-1">
            {summaryMetrics.hostedCount}
          </p>
        </div>
        <div className="bg-[#12151C] px-4 py-3.5 sm:px-5 sm:py-4">
          <p className="text-xs text-slate-400">Total Entries</p>
          <p className="text-xl sm:text-2xl font-semibold text-white tabular-nums tracking-tight mt-1">
            {summaryMetrics.totalEntries}
          </p>
        </div>
        <div className="bg-[#12151C] px-4 py-3.5 sm:px-5 sm:py-4">
          <p className="text-xs text-slate-400">Published Fixtures</p>
          <p className="text-xl sm:text-2xl font-semibold text-white tabular-nums tracking-tight mt-1">
            {summaryMetrics.fixturesCount}
          </p>
        </div>
        <div className="bg-[#12151C] px-4 py-3.5 sm:px-5 sm:py-4">
          <p className="text-xs text-slate-400">Live Boards</p>
          <p className="text-xl sm:text-2xl font-semibold text-white tabular-nums tracking-tight mt-1">
            {summaryMetrics.liveMatchesCount}
          </p>
        </div>
      </section>

      {/* Search & Status Filter (only when host has tournaments) */}
      {activeBaseList.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search tournament or city..."
              className="w-full bg-[#12151C] border border-white/[0.08] focus:border-white/25 rounded-lg pl-9 pr-3 py-2 text-xs sm:text-sm text-white placeholder-slate-500 outline-none transition-colors"
            />
          </div>

          <div
            role="tablist"
            aria-label="Filter tournaments by status"
            className="inline-flex items-center p-0.5 rounded-lg bg-[#12151C] border border-white/[0.08] text-xs self-start sm:self-auto overflow-x-auto max-w-full no-scrollbar"
          >
            {(['all', 'upcoming', 'ongoing', 'completed', 'cancelled'] as const).map((status) => (
              <button
                key={status}
                type="button"
                role="tab"
                aria-selected={statusFilter === status}
                onClick={() => setStatusFilter(status)}
                className={`px-3 py-1.5 rounded-md font-medium capitalize transition-colors whitespace-nowrap ${
                  statusFilter === status
                    ? 'bg-white/[0.09] text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {status}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Clean Organised Tournaments Table / List */}
      <section className="bg-[#12151C] border border-white/[0.08] rounded-xl divide-y divide-white/[0.06]">
        {visibleTournaments.length === 0 ? (
          <div className="px-6 py-14 text-center space-y-3">
            <p className="text-sm font-medium text-white">
              {activeBaseList.length === 0
                ? 'No organised tournaments yet'
                : 'No tournaments match your filter'}
            </p>
            <p className="text-xs text-slate-400 max-w-sm mx-auto">
              {activeBaseList.length === 0
                ? 'Create your first tournament to manage entries, publish draws, and track live scores.'
                : 'Try adjusting your search query or status filter.'}
            </p>
            <div className="pt-2 flex flex-wrap items-center justify-center gap-2.5">
              {activeBaseList.length === 0 ? (
                <>
                  <button
                    type="button"
                    onClick={() => setIsCreating(true)}
                    className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs sm:text-sm transition-colors"
                  >
                    New Tournament
                  </button>
                  {tournaments.length > 0 && scope === 'mine' && (
                    <button
                      type="button"
                      onClick={() => setScope('all')}
                      className="px-4 py-2 rounded-lg border border-white/[0.1] hover:border-white/20 text-slate-300 font-medium text-xs sm:text-sm transition-colors"
                    >
                      View All Circuit Events ({tournaments.length})
                    </button>
                  )}
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setStatusFilter('all');
                  }}
                  className="px-3.5 py-2 rounded-lg border border-white/[0.1] hover:border-white/20 text-slate-200 text-xs font-medium"
                >
                  Clear Filters
                </button>
              )}
            </div>
          </div>
        ) : (
          visibleTournaments.map((t) => {
            const tournamentMatches = matches.filter((m) => m.tournamentId === t.id);
            const drawMatchCount = tournamentMatches.length;
            const completedMatches = tournamentMatches.filter((m) => m.status === 'completed').length;
            const liveMatches = tournamentMatches.filter((m) => m.status === 'live').length;
            const statusInfo = STATUS_TEXT[t.status];
            const isMenuOpen = openMenuId === t.id;

            return (
              <div
                key={t.id}
                className="px-4 py-4 sm:px-5 sm:py-4.5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-white/[0.015] transition-colors"
              >
                {/* Tournament Identity & Clean Unboxed Metadata */}
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                    <h2 className="text-sm sm:text-base font-semibold text-white truncate">
                      {t.name}
                    </h2>
                    <span className={`text-xs font-medium ${statusInfo.className}`}>
                      {statusInfo.label}
                    </span>
                    {t.winnerName && (
                      <span className="text-xs text-slate-400">
                        · Champion: <span className="text-slate-200 font-medium">{t.winnerName}</span>
                      </span>
                    )}
                    {t.status === 'cancelled' && t.cancellationReason && (
                      <span className="text-xs text-rose-300/90">
                        · {t.cancellationReason}
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-slate-400 truncate">
                    {t.venue}, {t.city}
                    <span aria-hidden="true"> · </span>
                    {formatDateRange(t.startDate, t.endDate)}
                    <span aria-hidden="true"> · </span>
                    <span className="font-mono text-slate-300">{t.rulebookVersion}</span>
                  </p>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 tabular-nums">
                    <span>
                      <strong className="text-slate-200 font-medium">{t.registeredCount || 0}</strong>/{t.maxCapacity} entries
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {drawMatchCount > 0 ? (
                        <>
                          <strong className="text-slate-200 font-medium">{drawMatchCount}</strong> fixtures ({completedMatches} final{liveMatches > 0 ? `, ${liveMatches} live` : ''})
                        </>
                      ) : (
                        'No fixtures published'
                      )}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Prize ₹{t.prizePool.toLocaleString('en-IN')}</span>
                  </div>
                </div>

                {/* Focused Action Hierarchy: 1 Primary + 2 Secondary + Clean Overflow Menu */}
                <div className="flex items-center gap-2 shrink-0 flex-wrap sm:flex-nowrap">
                  {drawMatchCount > 0 && onViewDraw ? (
                    <button
                      type="button"
                      onClick={() => onViewDraw(t)}
                      className="px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
                    >
                      <Trophy className="w-3.5 h-3.5" />
                      Open Draw
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setSelectedTournamentForFixtures(t)}
                      className="px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      Generate Fixtures
                    </button>
                  )}

                  {onViewPlayers && (
                    <button
                      type="button"
                      onClick={() => onViewPlayers(t)}
                      className="px-3 py-2 rounded-lg border border-white/[0.1] hover:border-white/25 bg-[#161B24] text-slate-200 hover:text-white font-medium text-xs transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
                    >
                      <Users className="w-3.5 h-3.5 text-slate-400" />
                      Players
                    </button>
                  )}

                  {drawMatchCount > 0 ? (
                    <button
                      type="button"
                      onClick={() => setModifyingFixturesTournament(t)}
                      className="px-3 py-2 rounded-lg border border-white/[0.1] hover:border-white/25 bg-[#161B24] text-slate-200 hover:text-white font-medium text-xs transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400" />
                      Modify
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setEditingTournament(t)}
                      className="px-3 py-2 rounded-lg border border-white/[0.1] hover:border-white/25 bg-[#161B24] text-slate-200 hover:text-white font-medium text-xs transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
                    >
                      <Pencil className="w-3.5 h-3.5 text-slate-400" />
                      Edit
                    </button>
                  )}

                  {/* Overflow Actions Menu */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setOpenMenuId(isMenuOpen ? null : t.id)}
                      className={`p-2 rounded-lg border transition-colors ${
                        isMenuOpen
                          ? 'border-white/25 bg-white/[0.08] text-white'
                          : 'border-white/[0.1] hover:border-white/25 bg-[#161B24] text-slate-300 hover:text-white'
                      }`}
                      aria-label={`More actions for ${t.name}`}
                      title="More actions"
                    >
                      <MoreHorizontal className="w-4 h-4" />
                    </button>

                    {isMenuOpen && (
                      <>
                        <div
                          className="fixed inset-0 z-10"
                          onClick={() => setOpenMenuId(null)}
                        />
                        <div className="absolute right-0 mt-1.5 w-52 rounded-xl bg-[#161B24] border border-white/15 shadow-2xl p-1.5 z-20 space-y-0.5 text-xs">
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              setEditingTournament(t);
                            }}
                            className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-white/[0.07] text-slate-200 flex items-center gap-2 transition-colors"
                          >
                            <Pencil className="w-3.5 h-3.5 text-slate-400" />
                            Edit Details
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              setSelectedTournamentForFixtures(t);
                            }}
                            className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-white/[0.07] text-slate-200 flex items-center gap-2 transition-colors"
                          >
                            <Sparkles className="w-3.5 h-3.5 text-slate-400" />
                            {drawMatchCount > 0 ? 'Generate New Draw' : 'Generate Fixtures'}
                          </button>

                          {drawMatchCount > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null);
                                setModifyingFixturesTournament(t);
                              }}
                              className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-white/[0.07] text-slate-200 flex items-center gap-2 transition-colors"
                            >
                              <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400" />
                              Modify Fixtures
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              setQrPosterTournament(t);
                            }}
                            className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-white/[0.07] text-slate-200 flex items-center gap-2 transition-colors"
                          >
                            <QrCode className="w-3.5 h-3.5 text-amber-400" />
                            QR Fixture &amp; Board Posters
                          </button>

                          {drawMatchCount > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null);
                                downloadFixturePdf({
                                  tournament: t,
                                  matches: tournamentMatches
                                });
                              }}
                              className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-white/[0.07] text-slate-200 flex items-center gap-2 transition-colors"
                            >
                              <Download className="w-3.5 h-3.5 text-slate-400" />
                              Download Fixture PDF
                            </button>
                          )}

                          <div className="border-t border-white/[0.08] my-1" />

                          <button
                            type="button"
                            onClick={async () => {
                              const ok = await copyTextToClipboard(getTournamentShareUrl(t.id));
                              if (ok) {
                                setCopiedTournamentId(t.id);
                                setTimeout(() => {
                                  setCopiedTournamentId((prev) => (prev === t.id ? null : prev));
                                }, 2500);
                              }
                              setOpenMenuId(null);
                            }}
                            className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-white/[0.07] text-slate-200 flex items-center gap-2 transition-colors"
                          >
                            {copiedTournamentId === t.id ? (
                              <Check className="w-3.5 h-3.5 text-emerald-400" />
                            ) : (
                              <Link2 className="w-3.5 h-3.5 text-slate-400" />
                            )}
                            {copiedTournamentId === t.id ? 'Public Link Copied' : 'Copy Public Link'}
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              handleExportRegistrationsCsv(t);
                            }}
                            className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-white/[0.07] text-slate-200 flex items-center gap-2 transition-colors"
                          >
                            <FileDown className="w-3.5 h-3.5 text-slate-400" />
                            Export Players CSV
                          </button>

                          <div className="border-t border-white/[0.08] my-1" />

                          {t.status === 'cancelled' ? (
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null);
                                setActionDialog({ tournament: t, mode: 'restore' });
                              }}
                              className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-emerald-500/10 text-emerald-300 flex items-center gap-2 transition-colors"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              Reopen Tournament
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null);
                                setActionDialog({ tournament: t, mode: 'cancel' });
                              }}
                              className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-amber-500/10 text-amber-300 flex items-center gap-2 transition-colors"
                            >
                              <Ban className="w-3.5 h-3.5" />
                              Cancel Tournament
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              setActionDialog({ tournament: t, mode: 'delete' });
                            }}
                            className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-rose-500/15 text-rose-400 flex items-center gap-2 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete Tournament
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </section>

      {/* Modals */}
      {selectedTournamentForFixtures && (
        <FixtureGeneratorModal
          tournament={
            tournaments.find((t) => t.id === selectedTournamentForFixtures.id) ||
            selectedTournamentForFixtures
          }
          isOpen={!!selectedTournamentForFixtures}
          onClose={() => setSelectedTournamentForFixtures(null)}
          onGenerated={() => {}}
          onViewPublishedDraw={(t) => {
            setSelectedTournamentForFixtures(null);
            onViewDraw?.(t);
          }}
        />
      )}

      {editingTournament && (
        <EditTournamentModal
          tournament={
            tournaments.find((t) => t.id === editingTournament.id) || editingTournament
          }
          isOpen={!!editingTournament}
          onClose={() => setEditingTournament(null)}
        />
      )}

      {modifyingFixturesTournament && (
        <FixtureModifierModal
          tournament={
            tournaments.find((t) => t.id === modifyingFixturesTournament.id) ||
            modifyingFixturesTournament
          }
          matches={matches}
          isOpen={!!modifyingFixturesTournament}
          onClose={() => setModifyingFixturesTournament(null)}
          onOpenFixtureGenerator={(t) => {
            setModifyingFixturesTournament(null);
            setSelectedTournamentForFixtures(t);
          }}
        />
      )}

      {qrPosterTournament && (
        <QrPosterModal
          tournament={
            tournaments.find((t) => t.id === qrPosterTournament.id) || qrPosterTournament
          }
          matches={matches}
          isOpen={!!qrPosterTournament}
          onClose={() => setQrPosterTournament(null)}
        />
      )}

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
