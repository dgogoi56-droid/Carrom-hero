import React, { useState, useEffect } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Navbar } from './components/Navbar';
import { BottomNav } from './components/BottomNav';
import { HomeView } from './components/HomeView';
import { TournamentsView } from './components/TournamentsView';
import { LiveMatchesView } from './components/LiveMatchesView';
import { PlayersView } from './components/PlayersView';
import { RulebookViewer } from './components/RulebookViewer';
import { OrganiserDashboard } from './components/OrganiserDashboard';
import { RefereeCenter } from './components/RefereeCenter';
import { AdminPanel } from './components/AdminPanel';
import { LiveScoringModal } from './components/LiveScoringModal';
import { PaymentModal } from './components/PaymentModal';
import { PlayerProfileModal } from './components/PlayerProfileModal';
import { DisputeModal } from './components/DisputeModal';
import { RegisteredPlayersModal } from './components/RegisteredPlayersModal';
import { TournamentDrawModal } from './components/TournamentDrawModal';
import { FixtureGeneratorModal } from './components/FixtureGeneratorModal';
import { FixtureModifierModal } from './components/FixtureModifierModal';
import { Tournament, CarromMatch, RankingRecord, UserProfile } from './types';
import { CarromDbService } from './firebase/db';
import { testConnection } from './firebase/config';
import { formatLastSavedLabel, useOfflineStatus } from './utils/offlineStorage';
import { WifiOff, RefreshCw } from 'lucide-react';

function MainApp() {
  const { currentUser, currentRole } = useAuth();
  const { isOnline, lastSyncedAt, pendingSyncCount } = useOfflineStatus();
  const [isSyncingOffline, setIsSyncingOffline] = useState(false);
  const [activeTab, setActiveTab] = useState<string>('home');

  // Live state
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [matches, setMatches] = useState<CarromMatch[]>([]);
  const [rankings, setRankings] = useState<RankingRecord[]>([]);

  // Modals state
  const [scoringMatch, setScoringMatch] = useState<CarromMatch | null>(null);
  const [registeringTournament, setRegisteringTournament] = useState<Tournament | null>(null);
  const [viewingPlayersTournament, setViewingPlayersTournament] = useState<Tournament | null>(null);
  const [viewingDrawTournament, setViewingDrawTournament] = useState<Tournament | null>(null);
  const [viewingDrawCategory, setViewingDrawCategory] = useState<string | null>(null);
  const [viewingDrawBoard, setViewingDrawBoard] = useState<number | null>(null);
  const [fixtureGeneratorTournament, setFixtureGeneratorTournament] = useState<Tournament | null>(null);
  const [fixtureModifierState, setFixtureModifierState] = useState<{
    tournament: Tournament;
    matchId?: string;
  } | null>(null);
  const [autoOpenHostWizard, setAutoOpenHostWizard] = useState(false);
  const [viewingPlayer, setViewingPlayer] = useState<UserProfile | null>(null);
  const [disputeMatch, setDisputeMatch] = useState<CarromMatch | null>(null);

  // Initialize and listen to data
  useEffect(() => {
    // Initial connection test
    testConnection();

    // Subscribe to tournaments
    const unsubTournaments = CarromDbService.subscribeTournaments((list) => {
      setTournaments(list);
      const activeIds = new Set(list.map((t) => t.id));
      setViewingDrawTournament((prev) => (prev && !activeIds.has(prev.id) ? null : prev));
      setViewingPlayersTournament((prev) => (prev && !activeIds.has(prev.id) ? null : prev));
      setRegisteringTournament((prev) => (prev && !activeIds.has(prev.id) ? null : prev));
      setFixtureGeneratorTournament((prev) => (prev && !activeIds.has(prev.id) ? null : prev));
      setFixtureModifierState((prev) =>
        prev && !activeIds.has(prev.tournament.id) ? null : prev
      );
    });

    // Subscribe to matches
    const unsubMatches = CarromDbService.subscribeMatches((list) => {
      setMatches(list);
    });

    // Subscribe to rankings
    const unsubRankings = CarromDbService.subscribeRankings((list) => {
      setRankings(list);
    });

    return () => {
      unsubTournaments();
      unsubMatches();
      unsubRankings();
    };
  }, []);

  // Open shared tournament fixtures directly when accessed via public tournament link (?tournament=<id>&board=<num>)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const sharedTournamentId = params.get('tournament') || params.get('draw');
    const sharedCategory = params.get('category');
    const sharedBoardRaw = params.get('board');
    const sharedBoardNum = sharedBoardRaw ? Number(sharedBoardRaw) : NaN;
    if (!sharedTournamentId) return;

    let cancelled = false;
    CarromDbService.getTournamentById(sharedTournamentId).then((found) => {
      if (!cancelled && found) {
        setViewingDrawCategory(sharedCategory);
        setViewingDrawBoard(Number.isFinite(sharedBoardNum) && sharedBoardNum > 0 ? sharedBoardNum : null);
        setViewingDrawTournament(found);
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

  // Keep browser URL synced with the currently open tournament draw so the address bar link is always shareable
  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      if (viewingDrawTournament) {
        url.searchParams.set('tournament', viewingDrawTournament.id);
        if (viewingDrawBoard && viewingDrawBoard > 0) {
          url.searchParams.set('board', String(viewingDrawBoard));
        } else {
          url.searchParams.delete('board');
        }
      } else {
        url.searchParams.delete('tournament');
        url.searchParams.delete('draw');
        url.searchParams.delete('category');
        url.searchParams.delete('board');
      }
      window.history.replaceState({}, '', url.toString());
    } catch {
      // Ignore history API restrictions in sandboxed environments
    }
  }, [viewingDrawTournament, viewingDrawBoard]);

  // Automatically flush any queued offline edits when internet connection is restored
  useEffect(() => {
    if (!isOnline || pendingSyncCount === 0) return;
    let cancelled = false;
    setIsSyncingOffline(true);
    CarromDbService.flushOfflineQueue()
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setIsSyncingOffline(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOnline, pendingSyncCount, currentUser?.uid]);

  const liveMatches = matches.filter((m) => m.status === 'live');

  // Handle player selection
  const handleSelectPlayer = (playerId: string) => {
    const allUsers = CarromDbService.getUsers();
    const found = allUsers.find((u) => u.uid === playerId);
    const r = rankings.find((x) => x.playerId === playerId);
    if (found) {
      setViewingPlayer({
        ...found,
        isAvailable: r?.isAvailable !== undefined ? r.isAvailable : found.isAvailable,
        availableTimeSlot: r?.availableTimeSlot || found.availableTimeSlot,
        availableFrom: r?.availableFrom || found.availableFrom,
        availableUntil: r?.availableUntil || found.availableUntil,
        availabilityNote: r?.availabilityNote || found.availabilityNote,
        availabilityVenue: r?.availabilityVenue || found.availabilityVenue
      });
    } else if (r) {
      // Create profile from ranking record
      setViewingPlayer({
        uid: r.playerId,
        displayName: r.playerName,
        photoURL: r.playerPhoto,
        role: 'player',
        email: `${r.playerName.toLowerCase().replace(/\s+/g, '.')}@carromhero.com`,
        state: r.state,
        district: r.district,
        club: r.club,
        isVerified: r.isVerified,
        isAvailable: r.isAvailable,
        availableTimeSlot: r.availableTimeSlot,
        availableFrom: r.availableFrom,
        availableUntil: r.availableUntil,
        availabilityNote: r.availabilityNote,
        availabilityVenue: r.availabilityVenue,
        createdAt: new Date().toISOString(),
        stats: {
          tournamentsPlayed: r.tournamentsPlayed,
          matchesWon: r.matchesWon,
          matchesLost: r.matchesLost,
          winRate: r.winRate,
          whiteSlams: r.whiteSlams,
          blackSlams: r.blackSlams,
          points: r.points,
          currentRank: r.rank,
          tier: r.tier,
          titlesWon: r.titlesWon,
          runnerUp: 2
        }
      });
    }
  };

  const handleQuickAction = (action: 'find' | 'host' | 'register' | 'live' | 'rules' | 'players') => {
    switch (action) {
      case 'find':
        setActiveTab('tournaments');
        break;
      case 'host':
        setAutoOpenHostWizard(true);
        setActiveTab('organiser');
        break;
      case 'register':
        if (tournaments.length > 0) {
          const upcoming = tournaments.find((t) => t.status === 'upcoming') || tournaments[0];
          setRegisteringTournament(upcoming);
        } else {
          setActiveTab('tournaments');
        }
        break;
      case 'live':
        setActiveTab('live');
        break;
      case 'rules':
        setActiveTab('rules');
        break;
      case 'players':
        setActiveTab('players');
        break;
    }
  };

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-[#0B0D11] text-slate-100 flex flex-col font-sans selection:bg-amber-500 selection:text-slate-950">
      {/* Top Navbar */}
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onOpenProfile={() => {
          if (currentUser) setViewingPlayer(currentUser);
        }}
        onSelectNotification={(notif) => {
          if (notif.link) {
            const target = tournaments.find((t) => t.id === notif.link);
            if (target) {
              setViewingDrawTournament(target);
              return;
            }
          }
          setActiveTab('tournaments');
        }}
        onSearch={(q) => {
          if (q.trim()) setActiveTab('tournaments');
        }}
      />

      {/* Clean Section Navigation Bar */}
      <div className="bg-[#0F1218] border-b border-white/[0.06] w-full max-w-full overflow-x-auto no-scrollbar px-3 sm:px-4 py-2">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-2 sm:gap-4 text-[11px] sm:text-xs w-max min-w-full">
          <nav className="flex items-center gap-1 shrink-0" aria-label="Primary navigation">
            {[
              { id: 'home', label: 'Dashboard' },
              { id: 'tournaments', label: 'Tournaments' },
              { id: 'live', label: 'Live Arena' },
              { id: 'players', label: 'Rankings & Players' },
              { id: 'rules', label: 'ICF / AICF Rules' }
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`px-2.5 sm:px-3 py-1.5 rounded-md font-medium whitespace-nowrap transition-colors ${
                  activeTab === item.id
                    ? 'bg-white/[0.08] text-white'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.04]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Role Workspaces */}
          <div className="flex items-center gap-1 shrink-0">
            {[
              { id: 'organiser', label: 'Organiser Hub' },
              { id: 'referee', label: 'Umpire Console' },
              { id: 'admin', label: 'Admin' }
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`px-2.5 sm:px-3 py-1.5 rounded-md font-medium whitespace-nowrap transition-colors ${
                  activeTab === item.id
                    ? 'bg-amber-500/15 text-amber-300 border border-amber-400/30'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.04]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Offline / Pending Sync Notice (Hidden completely when online & synced) */}
      {(!isOnline || pendingSyncCount > 0) && (
        <div className="bg-[#12151C] border-b border-amber-500/25 px-3 sm:px-4 py-2">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-amber-200 min-w-0">
              <WifiOff className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="truncate">
                {!isOnline
                  ? `Offline mode — viewing saved fixtures & tournament data locally (${formatLastSavedLabel(
                      lastSyncedAt
                    )}).`
                  : isSyncingOffline
                  ? `Connection restored — syncing ${pendingSyncCount} offline update${
                      pendingSyncCount === 1 ? '' : 's'
                    }...`
                  : `${pendingSyncCount} offline update${
                      pendingSyncCount === 1 ? '' : 's'
                    } waiting to sync to cloud.`}
              </span>
            </div>
            {isOnline && pendingSyncCount > 0 && (
              <button
                type="button"
                disabled={isSyncingOffline}
                onClick={async () => {
                  setIsSyncingOffline(true);
                  await CarromDbService.flushOfflineQueue().catch(() => {});
                  setIsSyncingOffline(false);
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-[11px] whitespace-nowrap disabled:opacity-50"
              >
                <RefreshCw className={`w-3 h-3 ${isSyncingOffline ? 'animate-spin' : ''}`} />
                {isSyncingOffline ? 'Syncing...' : 'Sync Now'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main Tab Content Container */}
      <main className="flex-1 w-full min-w-0 max-w-7xl mx-auto px-3 py-3.5 sm:p-6 pb-24 md:pb-8">
        {activeTab === 'home' && (
          <HomeView
            tournaments={tournaments}
            liveMatches={liveMatches}
            matches={matches}
            rankings={rankings}
            onSelectTournament={(t) => {
              setViewingDrawTournament(t);
            }}
            onSelectMatch={(m) => setScoringMatch(m)}
            onSelectPlayer={handleSelectPlayer}
            onQuickAction={handleQuickAction}
            onOpenProfile={() => {
              if (currentUser) setViewingPlayer(currentUser);
            }}
          />
        )}

        {activeTab === 'tournaments' && (
          <TournamentsView
            tournaments={tournaments}
            matches={matches}
            onSelectTournament={(t) => {
              setViewingDrawTournament(t);
            }}
            onRegister={(t) => setRegisteringTournament(t)}
            onViewPlayers={(t) => setViewingPlayersTournament(t)}
            onHostTournament={() => {
              setAutoOpenHostWizard(true);
              setActiveTab('organiser');
            }}
          />
        )}

        {activeTab === 'live' && (
          <LiveMatchesView
            matches={matches}
            onSelectMatch={(m) => setScoringMatch(m)}
          />
        )}

        {activeTab === 'players' && (
          <PlayersView
            rankings={rankings}
            onSelectPlayer={handleSelectPlayer}
          />
        )}

        {activeTab === 'rules' && <RulebookViewer />}

        {activeTab === 'organiser' && (
          <OrganiserDashboard
            autoOpenCreate={autoOpenHostWizard}
            onConsumeAutoOpen={() => setAutoOpenHostWizard(false)}
            onViewPlayers={(t) => setViewingPlayersTournament(t)}
            onViewDraw={(t) => setViewingDrawTournament(t)}
            onTournamentCreated={() => setActiveTab('tournaments')}
            onOpenLiveScore={(tId) => {
              const m = matches.find((x) => x.tournamentId === tId) || matches[0];
              if (m) setScoringMatch(m);
            }}
          />
        )}

        {activeTab === 'referee' && <RefereeCenter />}

        {activeTab === 'admin' && <AdminPanel />}

        {activeTab === 'profile' && currentUser && (
          <div className="max-w-2xl mx-auto">
            <PlayerProfileModal
              player={currentUser}
              isOpen={true}
              onClose={() => setActiveTab('home')}
            />
          </div>
        )}
      </main>

      {/* Modals */}
      {scoringMatch && (
        <LiveScoringModal
          match={scoringMatch}
          isOpen={!!scoringMatch}
          onClose={() => setScoringMatch(null)}
          isRefereeOrOrganiser={currentRole === 'referee' || currentRole === 'organiser' || currentRole === 'superadmin'}
          currentUserId={currentUser?.uid}
        />
      )}

      {registeringTournament && (
        <PaymentModal
          tournament={registeringTournament}
          isOpen={!!registeringTournament}
          onClose={() => setRegisteringTournament(null)}
          onSuccess={() => {
            setActiveTab('tournaments');
          }}
        />
      )}

      {viewingPlayersTournament && (
        <RegisteredPlayersModal
          tournament={
            tournaments.find((t) => t.id === viewingPlayersTournament.id) ||
            viewingPlayersTournament
          }
          isOpen={!!viewingPlayersTournament}
          onClose={() => setViewingPlayersTournament(null)}
          canManage={
            activeTab === 'organiser' ||
            currentRole === 'organiser' ||
            currentRole === 'superadmin' ||
            (!!currentUser && viewingPlayersTournament.organiserId === currentUser.uid)
          }
          onOpenSelfRegister={(t) => setRegisteringTournament(t)}
          onOpenFixtureGenerator={(t) => setFixtureGeneratorTournament(t)}
        />
      )}

      {viewingDrawTournament && (
        <TournamentDrawModal
          tournament={
            tournaments.find((t) => t.id === viewingDrawTournament.id) ||
            viewingDrawTournament
          }
          matches={matches}
          isOpen={!!viewingDrawTournament}
          initialCategory={viewingDrawCategory}
          initialBoard={viewingDrawBoard}
          onClose={() => {
            setViewingDrawTournament(null);
            setViewingDrawCategory(null);
            setViewingDrawBoard(null);
          }}
          onSelectMatch={(m) => setScoringMatch(m)}
          canManage={
            activeTab === 'organiser' ||
            currentRole === 'organiser' ||
            currentRole === 'superadmin' ||
            (!!currentUser && viewingDrawTournament.organiserId === currentUser.uid)
          }
          onOpenFixtureGenerator={(t) => setFixtureGeneratorTournament(t)}
          onOpenFixtureModifier={(t, matchId) =>
            setFixtureModifierState({ tournament: t, matchId })
          }
          onViewPlayers={(t) => setViewingPlayersTournament(t)}
        />
      )}

      {fixtureGeneratorTournament && (
        <FixtureGeneratorModal
          tournament={
            tournaments.find((t) => t.id === fixtureGeneratorTournament.id) ||
            fixtureGeneratorTournament
          }
          isOpen={!!fixtureGeneratorTournament}
          onClose={() => setFixtureGeneratorTournament(null)}
          onGenerated={() => {}}
          onViewPublishedDraw={(t) => {
            setFixtureGeneratorTournament(null);
            setViewingDrawTournament(t);
          }}
        />
      )}

      {fixtureModifierState && (
        <FixtureModifierModal
          tournament={
            tournaments.find((t) => t.id === fixtureModifierState.tournament.id) ||
            fixtureModifierState.tournament
          }
          matches={matches}
          initialMatchId={fixtureModifierState.matchId}
          isOpen={!!fixtureModifierState}
          onClose={() => setFixtureModifierState(null)}
          onOpenFixtureGenerator={(t) => {
            setFixtureModifierState(null);
            setFixtureGeneratorTournament(t);
          }}
        />
      )}

      {viewingPlayer && (
        <PlayerProfileModal
          player={viewingPlayer}
          isOpen={!!viewingPlayer}
          onClose={() => setViewingPlayer(null)}
        />
      )}

      {disputeMatch && (
        <DisputeModal
          match={disputeMatch}
          isOpen={!!disputeMatch}
          onClose={() => setDisputeMatch(null)}
        />
      )}

      {/* Bottom Navigation for mobile view */}
      <BottomNav activeTab={activeTab} setActiveTab={setActiveTab} />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <MainApp />
    </AuthProvider>
  );
}
