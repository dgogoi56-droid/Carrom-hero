import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  deleteField,
  writeBatch,
  onSnapshot,
  query,
  orderBy,
  where
} from 'firebase/firestore';
import { auth, db } from './config';
import { handleFirestoreError, OperationType } from './errors';
import {
  Tournament,
  TournamentCategory,
  CarromMatch,
  RankingRecord,
  UserProfile,
  DisputeReport,
  NotificationItem,
  TournamentRegistration,
  Rulebook,
  UmpirePublicProfile,
  UmpireReview
} from '../types';
import {
  INITIAL_TOURNAMENTS,
  INITIAL_MATCHES,
  INITIAL_RANKINGS,
  INITIAL_USERS,
  INITIAL_DISPUTES,
  INITIAL_NOTIFICATIONS,
  INITIAL_REGISTRATIONS
} from '../constants/initialData';
import { OFFICIAL_RULEBOOKS } from '../constants/rules';
import {
  buildNextRoundFromCompletedMatches,
  formatMatchDateTime
} from '../utils/fixtureEngine';
import {
  enqueueOfflineSync,
  getOfflineQueue,
  getOfflineTournamentSnapshot,
  isLikelyOfflineError,
  recordOfflineSync,
  removeOfflineQueueItems,
  removeOfflineTournamentSnapshot,
  saveOfflineTournamentSnapshot
} from '../utils/offlineStorage';

// Local storage fallback helpers for instant zero-latency experience
const STORAGE_PREFIX = 'carromhero_';

function getLocal<T>(key: string, defaultValue: T): T {
  try {
    const item = localStorage.getItem(STORAGE_PREFIX + key);
    return item ? JSON.parse(item) : defaultValue;
  } catch {
    return defaultValue;
  }
}

function setLocal<T>(key: string, value: T): void {
  try {
    localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(value));
  } catch (e) {
    console.error('Local storage write error:', e);
  }
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const cleaned: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      cleaned[k] = v;
    }
  }
  return cleaned;
}

const ALLOWED_MATCH_KEYS = new Set([
  'id',
  'tournamentId',
  'tournamentName',
  'category',
  'roundName',
  'roundIndex',
  'matchNumber',
  'boardNumber',
  'playerAId',
  'playerAName',
  'playerAPhoto',
  'playerAClub',
  'playerBId',
  'playerBName',
  'playerBPhoto',
  'playerBClub',
  'refereeId',
  'refereeName',
  'status',
  'scoreA',
  'scoreB',
  'boardsWonA',
  'boardsWonB',
  'winnerId',
  'winnerName',
  'currentBoard',
  'maxBoards',
  'targetPoints',
  'rulebookId',
  'refereeNotes',
  'isWalkover',
  'walkoverReason',
  'scheduledTime',
  'completedAt',
  'createdAt',
  'currentBreak'
]);

function sanitizeMatchPayload(obj: Record<string, unknown>): Record<string, unknown> {
  const cleaned: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || !ALLOWED_MATCH_KEYS.has(k)) continue;
    if (k === 'refereeNotes' && typeof v === 'string') {
      cleaned[k] = v.slice(0, 1000);
    } else if (k === 'walkoverReason' && typeof v === 'string') {
      cleaned[k] = v.slice(0, 300);
    } else if ((k === 'id' || k === 'tournamentId' || k === 'playerAId' || k === 'playerBId') && typeof v === 'string') {
      cleaned[k] = v.slice(0, 128);
    } else if ((k === 'scoreA' || k === 'scoreB') && typeof v === 'number') {
      cleaned[k] = Math.max(0, v);
    } else {
      cleaned[k] = v;
    }
  }
  return cleaned;
}

const INITIAL_UMPIRE_PROFILES: UmpirePublicProfile[] = [
  {
    id: 'ump-sunil-deshmukh',
    displayName: 'Sunil Deshmukh',
    grade: 'National Grade A · Chief Umpire',
    licenseNumber: 'AICF-UMP-2022-048',
    city: 'Mumbai',
    state: 'Maharashtra',
    feePerDay: 3500,
    matchesOfficiated: 342,
    isAvailable: true,
    bio: 'Senior AICF & ICF panel chief umpire specializing in National Ranking knockouts and finals.',
    updatedAt: '2026-04-01T09:00:00.000Z'
  },
  {
    id: 'ump-meera-iyer',
    displayName: 'Meera Iyer',
    grade: 'National Grade A Umpire',
    licenseNumber: 'AICF-UMP-2023-112',
    city: 'Chennai',
    state: 'Tamil Nadu',
    feePerDay: 2800,
    matchesOfficiated: 215,
    isAvailable: true,
    bio: 'Certified ICF 8th Edition laws specialist. Experienced in rapid multi-board championship management.',
    updatedAt: '2026-04-02T10:30:00.000Z'
  },
  {
    id: 'ump-rajesh-kulkarni',
    displayName: 'Rajesh Kulkarni',
    grade: 'State Grade B Umpire',
    licenseNumber: 'MCA-UMP-2024-089',
    city: 'Pune',
    state: 'Maharashtra',
    feePerDay: 1800,
    matchesOfficiated: 128,
    isAvailable: true,
    bio: 'Reliable district & state ranking table official with strict adherence to board inspection standards.',
    updatedAt: '2026-04-05T11:00:00.000Z'
  },
  {
    id: 'ump-ananya-bose',
    displayName: 'Ananya Bose',
    grade: 'State Grade A Umpire',
    licenseNumber: 'WBCA-UMP-2023-034',
    city: 'Kolkata',
    state: 'West Bengal',
    feePerDay: 2200,
    matchesOfficiated: 164,
    isAvailable: false,
    bio: 'East zone tournament referee focusing on Junior, Women Singles, and Mixed Doubles brackets.',
    updatedAt: '2026-04-06T08:45:00.000Z'
  }
];

const INITIAL_UMPIRE_REVIEWS: UmpireReview[] = [
  {
    id: 'rev-seed-1',
    umpireId: 'ump-sunil-deshmukh',
    umpireName: 'Sunil Deshmukh',
    reviewerId: 'player-seed-1',
    reviewerName: 'Rohan Kulkarni',
    reviewerRole: 'player',
    tournamentName: 'All India National Ranking Carrom Cup',
    rating: 5,
    ruleAccuracy: 5,
    fairness: 5,
    punctuality: 5,
    comment: 'Calm and decisive on a tricky Queen-cover due call during the semifinal. Kept the table completely fair.',
    createdAt: '2026-03-18T14:20:00.000Z'
  },
  {
    id: 'rev-seed-2',
    umpireId: 'ump-sunil-deshmukh',
    umpireName: 'Sunil Deshmukh',
    reviewerId: 'org-seed-1',
    reviewerName: 'Mumbai District Carrom Assoc.',
    reviewerRole: 'organiser',
    tournamentName: 'Maharashtra State Open',
    rating: 5,
    ruleAccuracy: 5,
    fairness: 5,
    punctuality: 4,
    comment: 'Ran 6 boards smoothly on time across all 3 tournament days. Worth every rupee of the daily fee.',
    createdAt: '2026-03-04T18:10:00.000Z'
  },
  {
    id: 'rev-seed-3',
    umpireId: 'ump-meera-iyer',
    umpireName: 'Meera Iyer',
    reviewerId: 'player-seed-2',
    reviewerName: 'Neha Verma',
    reviewerRole: 'player',
    tournamentName: 'South Zone Ranking Championship',
    rating: 5,
    ruleAccuracy: 5,
    fairness: 5,
    punctuality: 5,
    comment: 'Very clear scoring announcements after every board and checked striker weight properly before break.',
    createdAt: '2026-03-22T12:00:00.000Z'
  },
  {
    id: 'rev-seed-4',
    umpireId: 'ump-rajesh-kulkarni',
    umpireName: 'Rajesh Kulkarni',
    reviewerId: 'org-seed-2',
    reviewerName: 'Pune Gymkhana Committee',
    reviewerRole: 'organiser',
    tournamentName: 'Weekend Club Carrom Open',
    rating: 4,
    ruleAccuracy: 4,
    fairness: 5,
    punctuality: 5,
    comment: 'Punctual and very approachable for junior players. Affordable daily fee for club tournaments.',
    createdAt: '2026-03-29T16:40:00.000Z'
  }
];

type BatchOp =
  | { type: 'set'; ref: ReturnType<typeof doc>; data: Record<string, unknown> }
  | { type: 'update'; ref: ReturnType<typeof doc>; data: Record<string, unknown> }
  | { type: 'delete'; ref: ReturnType<typeof doc> };

async function commitOpsInBatches(ops: BatchOp[], chunkSize = 400): Promise<void> {
  for (let i = 0; i < ops.length; i += chunkSize) {
    const chunk = ops.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    for (const op of chunk) {
      if (op.type === 'set') {
        batch.set(op.ref, op.data);
      } else if (op.type === 'update') {
        batch.update(op.ref, op.data);
      } else {
        batch.delete(op.ref);
      }
    }
    await batch.commit();
  }
}

export class CarromDbService {
  private static initialized = false;
  private static seededForUid: string | null = null;
  private static tournamentListeners = new Set<(tournaments: Tournament[]) => void>();
  private static matchListeners = new Set<(matches: CarromMatch[]) => void>();
  private static notificationListeners = new Set<(notifications: NotificationItem[]) => void>();
  private static registrationListeners = new Map<string, Set<(regs: TournamentRegistration[]) => void>>();
  private static umpireProfileListeners = new Set<(profiles: UmpirePublicProfile[]) => void>();
  private static umpireReviewListeners = new Set<(reviews: UmpireReview[]) => void>();
  private static rankingListeners = new Set<(rankings: RankingRecord[]) => void>();

  private static notifyRankings(list: RankingRecord[]) {
    this.rankingListeners.forEach((cb) => cb(list));
  }

  private static notifyTournaments(list: Tournament[]) {
    this.tournamentListeners.forEach((cb) => cb(list));
  }

  private static notifyMatches(list: CarromMatch[]) {
    this.matchListeners.forEach((cb) => cb(list));
  }

  private static notifyNotifications(list: NotificationItem[]) {
    this.notificationListeners.forEach((cb) => cb(list));
  }

  private static notifyRegistrations(tournamentId: string, list: TournamentRegistration[]) {
    const listeners = this.registrationListeners.get(tournamentId);
    if (listeners) {
      listeners.forEach((cb) => cb(list));
    }
  }

  private static notifyUmpireProfiles(list: UmpirePublicProfile[]) {
    this.umpireProfileListeners.forEach((cb) => cb(list));
  }

  private static notifyUmpireReviews(list: UmpireReview[]) {
    this.umpireReviewListeners.forEach((cb) => cb(list));
  }

  // Initialize local cache without making unauthenticated Firestore writes
  public static async init() {
    if (this.initialized) return;
    this.initialized = true;

    if (!localStorage.getItem(STORAGE_PREFIX + 'tournaments')) {
      setLocal('tournaments', INITIAL_TOURNAMENTS);
    }
    if (!localStorage.getItem(STORAGE_PREFIX + 'matches')) {
      setLocal('matches', INITIAL_MATCHES);
    }
    if (!localStorage.getItem(STORAGE_PREFIX + 'rankings')) {
      setLocal('rankings', INITIAL_RANKINGS);
    }
    if (!localStorage.getItem(STORAGE_PREFIX + 'users')) {
      setLocal('users', INITIAL_USERS);
    }
    if (!localStorage.getItem(STORAGE_PREFIX + 'disputes')) {
      setLocal('disputes', INITIAL_DISPUTES);
    }
    if (!localStorage.getItem(STORAGE_PREFIX + 'notifications')) {
      setLocal('notifications', INITIAL_NOTIFICATIONS);
    }
    if (!localStorage.getItem(STORAGE_PREFIX + 'rulebooks')) {
      setLocal('rulebooks', OFFICIAL_RULEBOOKS);
    }

    // Seed initial sample registrations if not present yet
    for (const [tournId, regs] of Object.entries(INITIAL_REGISTRATIONS)) {
      const key = `registrations_${tournId}`;
      if (!localStorage.getItem(STORAGE_PREFIX + key)) {
        setLocal(key, regs);
      }
    }

    // Always purge non-registered players (e.g. legacy ghost player-5, player-6) from local storage
    try {
      const cachedRankings = getLocal<RankingRecord[]>('rankings', INITIAL_RANKINGS);
      const registeredUsers = this.getUsers();
      const registeredUserIds = new Set(registeredUsers.map((u) => u.uid));
      const cleaned = cachedRankings.filter(
        (r) => r.playerId !== 'player-5' && r.playerId !== 'player-6' && registeredUserIds.has(r.playerId)
      );

      // If user profile has availability, sync it to ranking cache
      const synced = cleaned.map((r) => {
        const u = registeredUsers.find((usr) => usr.uid === r.playerId);
        if (u && (u.isAvailable !== undefined || u.availableTimeSlot)) {
          return {
            ...r,
            isAvailable: Boolean(u.isAvailable),
            availableTimeSlot: u.availableTimeSlot,
            availableFrom: u.availableFrom,
            availableUntil: u.availableUntil,
            availabilityNote: u.availabilityNote,
            availabilityVenue: u.availabilityVenue,
            availabilityGamePreference: u.availabilityGamePreference
          };
        }
        return r;
      });

      setLocal('rankings', synced.length > 0 ? synced : INITIAL_RANKINGS);

      // Clean registrations as well
      for (const tId of ['tourn-asian-cup-2025', 'tourn-bengaluru-corporate']) {
        const regKey = `registrations_${tId}`;
        const regs = getLocal<TournamentRegistration[]>(regKey, []);
        const filteredRegs = regs.filter(
          (reg) => reg.playerId !== 'player-5' && reg.playerId !== 'player-6'
        );
        if (filteredRegs.length !== regs.length) {
          setLocal(regKey, filteredRegs);
        }
      }
    } catch {
      // Ignore
    }
  }

  // Seed initial sample data once a Firebase user is authenticated
  public static async seedForAuthenticatedUser(uid: string, isAdmin: boolean) {
    if (!auth.currentUser || this.seededForUid === uid) return;
    this.seededForUid = uid;

    try {
      const snap = await getDocs(collection(db, 'tournaments'));
      const deletedIds = new Set(getLocal<string[]>('deleted_tournament_ids', []));
      if (snap.empty) {
        const seedTournaments = INITIAL_TOURNAMENTS.filter((t) => !deletedIds.has(t.id));
        for (const t of seedTournaments) {
          const payload = stripUndefined({
            ...t,
            organiserId: isAdmin ? t.organiserId : uid
          });
          await setDoc(doc(db, 'tournaments', t.id), payload);

          const initialRegs = INITIAL_REGISTRATIONS[t.id] || [];
          for (const reg of initialRegs) {
            await setDoc(
              doc(db, `tournaments/${t.id}/registrations`, reg.id),
              stripUndefined(reg as unknown as Record<string, unknown>)
            );
          }
        }
        for (const m of INITIAL_MATCHES.filter((m) => !deletedIds.has(m.tournamentId))) {
          await setDoc(doc(db, 'matches', m.id), stripUndefined(m as unknown as Record<string, unknown>));
        }
        for (const r of INITIAL_RANKINGS) {
          await setDoc(doc(db, 'rankings', r.id), stripUndefined(r as unknown as Record<string, unknown>));
        }
        if (isAdmin) {
          for (const rb of OFFICIAL_RULEBOOKS) {
            await setDoc(doc(db, 'rulebooks', rb.id), stripUndefined(rb as unknown as Record<string, unknown>));
          }
        }
      }
    } catch (e) {
      console.warn('Firestore seed notice:', e);
    }
  }

  // --- OFFLINE SNAPSHOTS & SYNC QUEUE ---
  public static saveTournamentForOffline(tournament: Tournament): boolean {
    const allTournaments = getLocal<Tournament[]>('tournaments', INITIAL_TOURNAMENTS);
    const mergedTournaments = allTournaments.some((t) => t.id === tournament.id)
      ? allTournaments.map((t) => (t.id === tournament.id ? tournament : t))
      : [tournament, ...allTournaments];
    setLocal('tournaments', mergedTournaments);

    const allMatches = getLocal<CarromMatch[]>('matches', INITIAL_MATCHES);
    const tournMatches = allMatches.filter((m) => m.tournamentId === tournament.id);
    const tournRegs = getLocal<TournamentRegistration[]>(
      `registrations_${tournament.id}`,
      INITIAL_REGISTRATIONS[tournament.id] || []
    );

    return saveOfflineTournamentSnapshot(tournament, tournMatches, tournRegs);
  }

  public static removeTournamentFromOffline(tournamentId: string): void {
    removeOfflineTournamentSnapshot(tournamentId);
  }

  public static async flushOfflineQueue(): Promise<{ syncedCount: number; remainingCount: number }> {
    const queue = getOfflineQueue();
    if (queue.length === 0) {
      return { syncedCount: 0, remainingCount: 0 };
    }
    if (!auth.currentUser || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
      return { syncedCount: 0, remainingCount: queue.length };
    }

    const completedIds = new Set<string>();
    for (const item of queue) {
      try {
        if (item.kind === 'tournament_set') {
          await setDoc(doc(db, 'tournaments', item.docId), item.payload, { merge: true });
          completedIds.add(item.id);
        } else if (item.kind === 'match_set') {
          const tournId = typeof item.payload.tournamentId === 'string' ? item.payload.tournamentId : '';
          if (tournId) {
            await this.ensureParentTournamentInFirestore(tournId);
          }
          await setDoc(doc(db, 'matches', item.docId), item.payload, { merge: true });
          completedIds.add(item.id);
        }
      } catch (e) {
        if (isLikelyOfflineError(e)) {
          break;
        }
        // Drop non-retryable stale items or keep silent so one bad item doesn't block the rest
        console.warn('Offline queue sync notice for', item.docId, e);
      }
    }

    if (completedIds.size > 0) {
      removeOfflineQueueItems(completedIds);
      recordOfflineSync();
    }

    return {
      syncedCount: completedIds.size,
      remainingCount: Math.max(0, queue.length - completedIds.size)
    };
  }

  // --- TOURNAMENTS ---
  public static async getTournamentById(tournamentId: string): Promise<Tournament | null> {
    const cached = getLocal<Tournament[]>('tournaments', INITIAL_TOURNAMENTS);
    const localHit = cached.find((t) => t.id === tournamentId);
    const snapshotHit = getOfflineTournamentSnapshot(tournamentId);

    if (typeof navigator === 'undefined' || navigator.onLine !== false) {
      try {
        const snap = await getDoc(doc(db, 'tournaments', tournamentId));
        if (snap.exists()) {
          const remote = snap.data() as Tournament;
          const updated = cached.some((t) => t.id === remote.id)
            ? cached.map((t) => (t.id === remote.id ? remote : t))
            : [remote, ...cached];
          setLocal('tournaments', updated);
          recordOfflineSync();
          return remote;
        }
      } catch {
        // Fallback to localStorage cache when offline or unreachable
      }
    }

    if (snapshotHit) {
      // Ensure snapshot matches are also available in local matches list when viewing offline
      const cachedMatches = getLocal<CarromMatch[]>('matches', INITIAL_MATCHES);
      const existingMatchIds = new Set(cachedMatches.map((m) => m.id));
      const missingSnapshotMatches = snapshotHit.matches.filter((m) => !existingMatchIds.has(m.id));
      if (missingSnapshotMatches.length > 0) {
        const merged = [...missingSnapshotMatches, ...cachedMatches];
        setLocal('matches', merged);
        this.notifyMatches(merged);
      }
      return localHit || snapshotHit.tournament;
    }

    return localHit || null;
  }

  public static subscribeTournaments(callback: (tournaments: Tournament[]) => void): () => void {
    this.init();
    this.tournamentListeners.add(callback);
    const deletedIds = new Set(getLocal<string[]>('deleted_tournament_ids', []));
    const cached = getLocal<Tournament[]>('tournaments', INITIAL_TOURNAMENTS).filter(
      (t) => !deletedIds.has(t.id)
    );
    callback(cached);

    let unsubFirestore = () => {};
    try {
      unsubFirestore = onSnapshot(
        collection(db, 'tournaments'),
        (snapshot) => {
          const currentDeleted = new Set(getLocal<string[]>('deleted_tournament_ids', []));
          if (!snapshot.empty) {
            const remoteList: Tournament[] = [];
            snapshot.forEach((d) => {
              const item = d.data() as Tournament;
              if (!currentDeleted.has(item.id)) {
                remoteList.push(item);
              }
            });
            const remoteIds = new Set(remoteList.map((t) => t.id));
            const localOnly = getLocal<Tournament[]>('tournaments', INITIAL_TOURNAMENTS).filter(
              (t) => !remoteIds.has(t.id) && !currentDeleted.has(t.id)
            );
            const merged = [...remoteList, ...localOnly];
            merged.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
            setLocal('tournaments', merged);
            recordOfflineSync();
            this.notifyTournaments(merged);
          }
        },
        (error) => {
          console.warn('Using cached tournaments due to firestore status:', error.message);
        }
      );
    } catch {
      // Ignore offline error
    }

    return () => {
      this.tournamentListeners.delete(callback);
      unsubFirestore();
    };
  }

  public static async createTournament(tournament: Tournament): Promise<{ syncedToCloud: boolean }> {
    const current = getLocal<Tournament[]>('tournaments', INITIAL_TOURNAMENTS);
    const updated = [tournament, ...current];
    setLocal('tournaments', updated);
    recordOfflineSync();
    this.notifyTournaments(updated);

    if (!auth.currentUser) {
      return { syncedToCloud: false };
    }

    const payload = stripUndefined({
      ...tournament,
      organiserId: auth.currentUser.uid
    });

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      enqueueOfflineSync({ kind: 'tournament_set', docId: tournament.id, payload });
      return { syncedToCloud: false };
    }

    try {
      await setDoc(doc(db, 'tournaments', tournament.id), payload);
      return { syncedToCloud: true };
    } catch (e) {
      if (isLikelyOfflineError(e)) {
        enqueueOfflineSync({ kind: 'tournament_set', docId: tournament.id, payload });
        return { syncedToCloud: false };
      }
      handleFirestoreError(e, OperationType.WRITE, `tournaments/${tournament.id}`);
      return { syncedToCloud: false };
    }
  }

  public static async updateTournament(
    id: string,
    updates: Partial<Tournament>,
    options?: { notifyUsers?: boolean }
  ): Promise<{ syncedToCloud: boolean }> {
    const current = getLocal<Tournament[]>('tournaments', INITIAL_TOURNAMENTS);
    const existingTournament = current.find((t) => t.id === id);
    const updated = current.map((t) => (t.id === id ? { ...t, ...updates } : t));
    setLocal('tournaments', updated);
    this.notifyTournaments(updated);

    const mergedTournament = updated.find((t) => t.id === id) || existingTournament;

    // Keep cached match tournamentName in sync if renamed
    if (updates.name) {
      const currentMatches = getLocal<CarromMatch[]>('matches', INITIAL_MATCHES);
      let matchesChanged = false;
      const updatedMatches = currentMatches.map((m) => {
        if (m.tournamentId === id && m.tournamentName !== updates.name) {
          matchesChanged = true;
          return { ...m, tournamentName: updates.name! };
        }
        return m;
      });
      if (matchesChanged) {
        setLocal('matches', updatedMatches);
        this.notifyMatches(updatedMatches);
      }

      const regKey = `registrations_${id}`;
      const currentRegs = getLocal<TournamentRegistration[]>(regKey, INITIAL_REGISTRATIONS[id] || []);
      if (currentRegs.length > 0) {
        const updatedRegs = currentRegs.map((r) => ({ ...r, tournamentName: updates.name! }));
        setLocal(regKey, updatedRegs);
        this.notifyRegistrations(id, updatedRegs);
      }
    }

    const notifsToSend: NotificationItem[] = [];
    if (options?.notifyUsers && mergedTournament) {
      notifsToSend.push({
        id: `notif-tourn-upd-${Date.now()}`,
        userId: 'all',
        title: `Tournament Updated: ${mergedTournament.name}`,
        message: `Schedule & details updated — ${mergedTournament.venue}, ${mergedTournament.city} (${mergedTournament.startDate} to ${mergedTournament.endDate}).`,
        type: 'tournament',
        link: id,
        isRead: false,
        createdAt: new Date().toISOString()
      });
      const currentNotifs = getLocal<NotificationItem[]>('notifications', INITIAL_NOTIFICATIONS);
      const updatedNotifs = [...notifsToSend, ...currentNotifs];
      setLocal('notifications', updatedNotifs);
      this.notifyNotifications(updatedNotifs);
    }

    if (!auth.currentUser) {
      return { syncedToCloud: false };
    }

    try {
      const tournRef = doc(db, 'tournaments', id);
      const snap = await getDoc(tournRef);
      if (!snap.exists() && mergedTournament) {
        await setDoc(
          tournRef,
          stripUndefined({
            ...mergedTournament,
            organiserId: auth.currentUser.uid
          } as unknown as Record<string, unknown>)
        );
      } else {
        await updateDoc(tournRef, stripUndefined(updates as Record<string, unknown>));
      }

      for (const notif of notifsToSend) {
        await setDoc(
          doc(db, 'notifications', notif.id),
          stripUndefined(notif as unknown as Record<string, unknown>)
        ).catch(() => {});
      }

      return { syncedToCloud: true };
    } catch (e) {
      if (isLikelyOfflineError(e) && mergedTournament) {
        enqueueOfflineSync({
          kind: 'tournament_set',
          docId: id,
          payload: stripUndefined({
            ...mergedTournament,
            organiserId: auth.currentUser?.uid || mergedTournament.organiserId
          } as unknown as Record<string, unknown>)
        });
        return { syncedToCloud: false };
      }
      handleFirestoreError(e, OperationType.UPDATE, `tournaments/${id}`);
      return { syncedToCloud: false };
    }
  }

  public static async cancelTournament(
    tournament: Tournament,
    options?: { reason?: string; cancelledByName?: string; notifyUsers?: boolean }
  ): Promise<{ syncedToCloud: boolean }> {
    const cleanReason = (options?.reason?.trim() || 'Cancelled by tournament authority').slice(0, 300);
    const cancelledAt = new Date().toISOString();

    const result = await this.updateTournament(tournament.id, {
      status: 'cancelled',
      cancellationReason: cleanReason,
      cancelledAt
    });

    if (options?.notifyUsers !== false) {
      const actor = options?.cancelledByName?.trim() || 'Tournament Organiser';
      await this.addNotification({
        id: `notif-tourn-cancel-${Date.now()}`,
        userId: 'all',
        title: `Tournament Cancelled: ${tournament.name}`,
        message: `${tournament.name} (${tournament.city}) has been cancelled by ${actor}. Reason: ${cleanReason}`,
        type: 'tournament',
        link: tournament.id,
        isRead: false,
        createdAt: new Date().toISOString()
      });
    }

    return result;
  }

  public static async restoreTournament(
    tournament: Tournament
  ): Promise<{ syncedToCloud: boolean }> {
    const current = getLocal<Tournament[]>('tournaments', INITIAL_TOURNAMENTS);
    const updated = current.map((t) => {
      if (t.id !== tournament.id) return t;
      const copy: Tournament = { ...t, status: 'upcoming' };
      delete copy.cancellationReason;
      delete copy.cancelledAt;
      return copy;
    });
    setLocal('tournaments', updated);
    recordOfflineSync();
    this.notifyTournaments(updated);

    if (!auth.currentUser) {
      return { syncedToCloud: false };
    }

    try {
      const tournRef = doc(db, 'tournaments', tournament.id);
      const snap = await getDoc(tournRef);
      if (snap.exists()) {
        await updateDoc(tournRef, {
          status: 'upcoming',
          cancellationReason: deleteField(),
          cancelledAt: deleteField()
        });
      }
      return { syncedToCloud: true };
    } catch (e) {
      if (isLikelyOfflineError(e)) {
        return { syncedToCloud: false };
      }
      handleFirestoreError(e, OperationType.UPDATE, `tournaments/${tournament.id}`);
      return { syncedToCloud: false };
    }
  }

  public static async deleteTournament(
    tournamentId: string
  ): Promise<{ deletedMatches: number; syncedToCloud: boolean }> {
    // Track deleted ID locally so it does not resurface from cached seeds
    const deletedIds = getLocal<string[]>('deleted_tournament_ids', []);
    if (!deletedIds.includes(tournamentId)) {
      setLocal('deleted_tournament_ids', [...deletedIds, tournamentId]);
    }

    // Remove tournament from local cache
    const currentTournaments = getLocal<Tournament[]>('tournaments', INITIAL_TOURNAMENTS);
    const remainingTournaments = currentTournaments.filter((t) => t.id !== tournamentId);
    setLocal('tournaments', remainingTournaments);
    this.notifyTournaments(remainingTournaments);

    // Remove associated matches from local cache
    const currentMatches = getLocal<CarromMatch[]>('matches', INITIAL_MATCHES);
    const remainingMatches = currentMatches.filter((m) => m.tournamentId !== tournamentId);
    const deletedMatchesCount = currentMatches.length - remainingMatches.length;
    setLocal('matches', remainingMatches);
    this.notifyMatches(remainingMatches);

    // Remove registrations and offline snapshot
    try {
      localStorage.removeItem(STORAGE_PREFIX + `registrations_${tournamentId}`);
    } catch {
      // Ignore storage error
    }
    this.notifyRegistrations(tournamentId, []);
    removeOfflineTournamentSnapshot(tournamentId);
    recordOfflineSync();

    if (!auth.currentUser) {
      return { deletedMatches: deletedMatchesCount, syncedToCloud: false };
    }

    try {
      const ops: BatchOp[] = [];

      // Cascade delete registrations subcollection
      try {
        const regSnap = await getDocs(
          collection(db, `tournaments/${tournamentId}/registrations`)
        );
        regSnap.forEach((d) => {
          ops.push({ type: 'delete', ref: d.ref });
        });
      } catch (regErr) {
        console.warn('Could not fetch registrations during tournament delete:', regErr);
      }

      // Cascade delete matches belonging to this tournament
      try {
        const matchSnap = await getDocs(
          query(collection(db, 'matches'), where('tournamentId', '==', tournamentId))
        );
        matchSnap.forEach((d) => {
          ops.push({ type: 'delete', ref: d.ref });
        });
      } catch (matchErr) {
        console.warn('Could not fetch matches during tournament delete:', matchErr);
      }

      if (ops.length > 0) {
        await commitOpsInBatches(ops);
      }

      // Delete the tournament document itself
      const tournRef = doc(db, 'tournaments', tournamentId);
      const tournSnap = await getDoc(tournRef);
      if (tournSnap.exists()) {
        await deleteDoc(tournRef);
      }

      return { deletedMatches: deletedMatchesCount, syncedToCloud: true };
    } catch (e) {
      if (isLikelyOfflineError(e)) {
        return { deletedMatches: deletedMatchesCount, syncedToCloud: false };
      }
      handleFirestoreError(e, OperationType.DELETE, `tournaments/${tournamentId}`);
      return { deletedMatches: deletedMatchesCount, syncedToCloud: false };
    }
  }

  // --- MATCHES ---
  public static subscribeMatches(callback: (matches: CarromMatch[]) => void): () => void {
    this.init();
    this.matchListeners.add(callback);
    const deletedTournIds = new Set(getLocal<string[]>('deleted_tournament_ids', []));
    const cached = getLocal<CarromMatch[]>('matches', INITIAL_MATCHES).filter(
      (m) => !deletedTournIds.has(m.tournamentId)
    );
    callback(cached);

    let unsubFirestore = () => {};
    try {
      unsubFirestore = onSnapshot(
        collection(db, 'matches'),
        (snapshot) => {
          const currentDeleted = new Set(getLocal<string[]>('deleted_tournament_ids', []));
          if (!snapshot.empty) {
            const remoteList: CarromMatch[] = [];
            snapshot.forEach((d) => {
              const item = d.data() as CarromMatch;
              if (!currentDeleted.has(item.tournamentId)) {
                remoteList.push(item);
              }
            });
            const remoteIds = new Set(remoteList.map((m) => m.id));
            const localOnly = getLocal<CarromMatch[]>('matches', INITIAL_MATCHES).filter(
              (m) => !remoteIds.has(m.id) && !currentDeleted.has(m.tournamentId)
            );
            const merged = [...remoteList, ...localOnly];
            setLocal('matches', merged);
            recordOfflineSync();
            this.notifyMatches(merged);
          }
        },
        (error) => {
          console.warn('Using cached matches due to firestore status:', error.message);
        }
      );
    } catch {
      // Ignore offline error
    }

    return () => {
      this.matchListeners.delete(callback);
      unsubFirestore();
    };
  }

  private static async ensureParentTournamentInFirestore(tournamentId: string, fallbackTournament?: Tournament): Promise<void> {
    if (!auth.currentUser) return;
    const tournRef = doc(db, 'tournaments', tournamentId);
    const tournSnap = await getDoc(tournRef);
    if (!tournSnap.exists()) {
      const localTournaments = getLocal<Tournament[]>('tournaments', INITIAL_TOURNAMENTS);
      const source = fallbackTournament || localTournaments.find((t) => t.id === tournamentId);
      if (source) {
        await setDoc(
          tournRef,
          stripUndefined({
            ...source,
            organiserId: auth.currentUser.uid
          } as unknown as Record<string, unknown>)
        );
      }
    }
  }

  public static async updateMatch(id: string, updates: Partial<CarromMatch>): Promise<void> {
    const current = getLocal<CarromMatch[]>('matches', INITIAL_MATCHES);
    const existingLocal = current.find((m) => m.id === id);
    const mergedLocal: CarromMatch | undefined = existingLocal
      ? { ...existingLocal, ...updates }
      : undefined;
    const updated = existingLocal
      ? current.map((m) => (m.id === id ? mergedLocal! : m))
      : current;
    setLocal('matches', updated);
    recordOfflineSync();
    this.notifyMatches(updated);

    if (!auth.currentUser) return;

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      if (mergedLocal) {
        enqueueOfflineSync({
          kind: 'match_set',
          docId: id,
          payload: sanitizeMatchPayload(mergedLocal as unknown as Record<string, unknown>)
        });
      }
      return;
    }

    try {
      const matchRef = doc(db, 'matches', id);
      const matchSnap = await getDoc(matchRef);

      if (!matchSnap.exists() && mergedLocal) {
        await this.ensureParentTournamentInFirestore(mergedLocal.tournamentId);
        await setDoc(
          matchRef,
          sanitizeMatchPayload(mergedLocal as unknown as Record<string, unknown>)
        );
      } else {
        await updateDoc(
          matchRef,
          sanitizeMatchPayload(updates as Record<string, unknown>)
        );
      }
    } catch (e) {
      if (isLikelyOfflineError(e) && mergedLocal) {
        enqueueOfflineSync({
          kind: 'match_set',
          docId: id,
          payload: sanitizeMatchPayload(mergedLocal as unknown as Record<string, unknown>)
        });
        return;
      }
      handleFirestoreError(e, OperationType.UPDATE, `matches/${id}`);
    }
  }

  public static async createMatch(match: CarromMatch): Promise<void> {
    const current = getLocal<CarromMatch[]>('matches', INITIAL_MATCHES);
    const updated = [match, ...current];
    setLocal('matches', updated);
    this.notifyMatches(updated);

    if (!auth.currentUser) return;

    try {
      await setDoc(doc(db, 'matches', match.id), stripUndefined(match as unknown as Record<string, unknown>));
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, `matches/${match.id}`);
    }
  }

  public static async modifyMatchFixture(
    matchId: string,
    updates: Partial<CarromMatch>,
    options?: {
      tournament?: Tournament;
      clearResultFields?: boolean;
      notifyPlayers?: boolean;
    }
  ): Promise<{ syncedToCloud: boolean }> {
    const current = getLocal<CarromMatch[]>('matches', INITIAL_MATCHES);
    const existing = current.find((m) => m.id === matchId);
    if (!existing) {
      throw new Error('Fixture match could not be found.');
    }

    const merged: CarromMatch = {
      ...existing,
      ...updates
    };
    if (options?.clearResultFields) {
      delete merged.winnerId;
      delete merged.winnerName;
      delete merged.completedAt;
    }

    const updated = current.map((m) => (m.id === matchId ? merged : m));
    setLocal('matches', updated);
    this.notifyMatches(updated);

    const notifs: NotificationItem[] = [];
    if (options?.notifyPlayers) {
      const nowTs = Date.now();
      const timeLabel = formatMatchDateTime(merged.scheduledTime);

      if (merged.playerAId && !merged.playerAId.startsWith('bye-')) {
        notifs.push({
          id: `notif-mod-${nowTs}-a`,
          userId: merged.playerAId,
          title: `Fixture Updated: ${merged.roundName}`,
          message: `${merged.playerAName}, your ${merged.category} fixture is now vs ${merged.playerBName} on Board #${merged.boardNumber} at ${timeLabel} (${merged.tournamentName}).`,
          type: 'match',
          link: merged.tournamentId,
          isRead: false,
          createdAt: new Date().toISOString()
        });
      }
      if (merged.playerBId && !merged.playerBId.startsWith('bye-')) {
        notifs.push({
          id: `notif-mod-${nowTs}-b`,
          userId: merged.playerBId,
          title: `Fixture Updated: ${merged.roundName}`,
          message: `${merged.playerBName}, your ${merged.category} fixture is now vs ${merged.playerAName} on Board #${merged.boardNumber} at ${timeLabel} (${merged.tournamentName}).`,
          type: 'match',
          link: merged.tournamentId,
          isRead: false,
          createdAt: new Date().toISOString()
        });
      }
      notifs.push({
        id: `notif-mod-${nowTs}-all`,
        userId: 'all',
        title: `Draw Adjusted: ${merged.tournamentName}`,
        message: `Board #${merged.boardNumber} (${merged.roundName} · ${merged.category}) updated: ${merged.playerAName} vs ${merged.playerBName}.`,
        type: 'tournament',
        link: merged.tournamentId,
        isRead: false,
        createdAt: new Date().toISOString()
      });

      const currentNotifs = getLocal<NotificationItem[]>('notifications', INITIAL_NOTIFICATIONS);
      const updatedNotifs = [...notifs, ...currentNotifs];
      setLocal('notifications', updatedNotifs);
      this.notifyNotifications(updatedNotifs);
    }

    if (!auth.currentUser) {
      return { syncedToCloud: false };
    }

    try {
      if (options?.tournament) {
        const tournRef = doc(db, 'tournaments', options.tournament.id);
        const tournSnap = await getDoc(tournRef);
        if (!tournSnap.exists()) {
          await setDoc(
            tournRef,
            stripUndefined({
              ...options.tournament,
              organiserId: auth.currentUser.uid
            } as unknown as Record<string, unknown>)
          );
        }
      }

      const matchRef = doc(db, 'matches', matchId);
      const matchSnap = await getDoc(matchRef);
      if (!matchSnap.exists()) {
        await setDoc(matchRef, stripUndefined(merged as unknown as Record<string, unknown>));
      } else {
        const firestoreUpdates = stripUndefined(updates as Record<string, unknown>);
        if (options?.clearResultFields) {
          firestoreUpdates.winnerId = deleteField();
          firestoreUpdates.winnerName = deleteField();
          firestoreUpdates.completedAt = deleteField();
        }
        await updateDoc(matchRef, firestoreUpdates);
      }

      for (const notif of notifs) {
        await setDoc(
          doc(db, 'notifications', notif.id),
          stripUndefined(notif as unknown as Record<string, unknown>)
        ).catch(() => {});
      }

      recordOfflineSync();
      return { syncedToCloud: true };
    } catch (e) {
      if (isLikelyOfflineError(e)) {
        enqueueOfflineSync({
          kind: 'match_set',
          docId: matchId,
          payload: sanitizeMatchPayload(merged as unknown as Record<string, unknown>)
        });
        return { syncedToCloud: false };
      }
      handleFirestoreError(e, OperationType.UPDATE, `matches/${matchId}`);
      return { syncedToCloud: false };
    }
  }

  public static async updateMatchSchedulesBatch(
    scheduleUpdates: Array<{
      matchId: string;
      scheduledTime: string;
      boardNumber?: number;
    }>,
    options?: {
      tournament?: Tournament;
      notifyPlayers?: boolean;
    }
  ): Promise<{ updatedCount: number; syncedToCloud: boolean }> {
    if (scheduleUpdates.length === 0) {
      return { updatedCount: 0, syncedToCloud: true };
    }

    const current = getLocal<CarromMatch[]>('matches', INITIAL_MATCHES);
    const updateMap = new Map(scheduleUpdates.map((u) => [u.matchId, u]));
    const modifiedMatches: CarromMatch[] = [];

    const updatedAll = current.map((m) => {
      const upd = updateMap.get(m.id);
      if (!upd) return m;
      const merged: CarromMatch = {
        ...m,
        scheduledTime: upd.scheduledTime,
        ...(upd.boardNumber !== undefined ? { boardNumber: upd.boardNumber } : {})
      };
      modifiedMatches.push(merged);
      return merged;
    });

    if (modifiedMatches.length === 0) {
      return { updatedCount: 0, syncedToCloud: true };
    }

    setLocal('matches', updatedAll);
    this.notifyMatches(updatedAll);

    const notifs: NotificationItem[] = [];
    if (options?.notifyPlayers) {
      const nowTs = Date.now();
      const notifiedIds = new Set<string>();

      modifiedMatches.forEach((m, idx) => {
        const timeLabel = formatMatchDateTime(m.scheduledTime);
        if (m.playerAId && !m.playerAId.startsWith('bye-') && !notifiedIds.has(`${m.id}-${m.playerAId}`)) {
          notifiedIds.add(`${m.id}-${m.playerAId}`);
          notifs.push({
            id: `notif-sched-${nowTs}-${idx}-a`,
            userId: m.playerAId,
            title: `Match Schedule Updated: ${m.roundName}`,
            message: `${m.playerAName}, your match vs ${m.playerBName} on Board #${m.boardNumber} is scheduled for ${timeLabel} (${m.tournamentName}).`,
            type: 'match',
            link: m.tournamentId,
            isRead: false,
            createdAt: new Date().toISOString()
          });
        }
        if (m.playerBId && !m.playerBId.startsWith('bye-') && !notifiedIds.has(`${m.id}-${m.playerBId}`)) {
          notifiedIds.add(`${m.id}-${m.playerBId}`);
          notifs.push({
            id: `notif-sched-${nowTs}-${idx}-b`,
            userId: m.playerBId,
            title: `Match Schedule Updated: ${m.roundName}`,
            message: `${m.playerBName}, your match vs ${m.playerAName} on Board #${m.boardNumber} is scheduled for ${timeLabel} (${m.tournamentName}).`,
            type: 'match',
            link: m.tournamentId,
            isRead: false,
            createdAt: new Date().toISOString()
          });
        }
      });

      if (options.tournament) {
        notifs.unshift({
          id: `notif-sched-${nowTs}-all`,
          userId: 'all',
          title: `Schedule Updated: ${options.tournament.name}`,
          message: `Match dates and times have been updated for ${modifiedMatches.length} fixture${modifiedMatches.length === 1 ? '' : 's'}. Check the draw for your board timings.`,
          type: 'tournament',
          link: options.tournament.id,
          isRead: false,
          createdAt: new Date().toISOString()
        });
      }

      if (notifs.length > 0) {
        const currentNotifs = getLocal<NotificationItem[]>('notifications', INITIAL_NOTIFICATIONS);
        const updatedNotifs = [...notifs, ...currentNotifs];
        setLocal('notifications', updatedNotifs);
        this.notifyNotifications(updatedNotifs);
      }
    }

    if (!auth.currentUser) {
      return { updatedCount: modifiedMatches.length, syncedToCloud: false };
    }

    try {
      if (options?.tournament) {
        await this.ensureParentTournamentInFirestore(options.tournament.id, options.tournament);
      }

      const ops: BatchOp[] = [];
      for (const m of modifiedMatches) {
        const matchRef = doc(db, 'matches', m.id);
        const snap = await getDoc(matchRef);
        const upd = updateMap.get(m.id)!;
        if (!snap.exists()) {
          ops.push({
            type: 'set',
            ref: matchRef,
            data: sanitizeMatchPayload(m as unknown as Record<string, unknown>)
          });
        } else {
          const patch: Record<string, unknown> = {
            scheduledTime: upd.scheduledTime
          };
          if (upd.boardNumber !== undefined) {
            patch.boardNumber = upd.boardNumber;
          }
          ops.push({
            type: 'update',
            ref: matchRef,
            data: patch
          });
        }
      }
      await commitOpsInBatches(ops);

      if (notifs.length > 0) {
        const notifOps: BatchOp[] = notifs.map((n) => ({
          type: 'set',
          ref: doc(db, 'notifications', n.id),
          data: stripUndefined(n as unknown as Record<string, unknown>)
        }));
        await commitOpsInBatches(notifOps).catch((err) => {
          console.warn('Batch schedule notification sync notice:', err);
        });
      }

      recordOfflineSync();
      return { updatedCount: modifiedMatches.length, syncedToCloud: true };
    } catch (e) {
      if (isLikelyOfflineError(e)) {
        for (const m of modifiedMatches) {
          enqueueOfflineSync({
            kind: 'match_set',
            docId: m.id,
            payload: sanitizeMatchPayload(m as unknown as Record<string, unknown>)
          });
        }
        return { updatedCount: modifiedMatches.length, syncedToCloud: false };
      }
      handleFirestoreError(
        e,
        OperationType.UPDATE,
        `matches/${options?.tournament?.id || 'batch'}`
      );
      return { updatedCount: modifiedMatches.length, syncedToCloud: false };
    }
  }

  public static async deleteMatchFixture(matchId: string): Promise<void> {
    const current = getLocal<CarromMatch[]>('matches', INITIAL_MATCHES);
    const updated = current.filter((m) => m.id !== matchId);
    setLocal('matches', updated);
    this.notifyMatches(updated);

    if (!auth.currentUser) return;

    try {
      await deleteDoc(doc(db, 'matches', matchId));
    } catch (e) {
      handleFirestoreError(e, OperationType.DELETE, `matches/${matchId}`);
    }
  }

  public static async createCustomFixture(
    match: CarromMatch,
    options?: { tournament?: Tournament; notifyPlayers?: boolean }
  ): Promise<{ syncedToCloud: boolean }> {
    const current = getLocal<CarromMatch[]>('matches', INITIAL_MATCHES);
    const updated = [match, ...current];
    setLocal('matches', updated);
    this.notifyMatches(updated);

    const notifs: NotificationItem[] = [];
    if (options?.notifyPlayers) {
      const nowTs = Date.now();
      const timeLabel = formatMatchDateTime(match.scheduledTime);
      if (!match.playerAId.startsWith('bye-')) {
        notifs.push({
          id: `notif-addfix-${nowTs}-a`,
          userId: match.playerAId,
          title: `Fixture Scheduled: ${match.roundName}`,
          message: `${match.playerAName}, you are scheduled vs ${match.playerBName} on Board #${match.boardNumber} at ${timeLabel} (${match.tournamentName}).`,
          type: 'match',
          link: match.tournamentId,
          isRead: false,
          createdAt: new Date().toISOString()
        });
      }
      if (!match.playerBId.startsWith('bye-')) {
        notifs.push({
          id: `notif-addfix-${nowTs}-b`,
          userId: match.playerBId,
          title: `Fixture Scheduled: ${match.roundName}`,
          message: `${match.playerBName}, you are scheduled vs ${match.playerAName} on Board #${match.boardNumber} at ${timeLabel} (${match.tournamentName}).`,
          type: 'match',
          link: match.tournamentId,
          isRead: false,
          createdAt: new Date().toISOString()
        });
      }
      const currentNotifs = getLocal<NotificationItem[]>('notifications', INITIAL_NOTIFICATIONS);
      const updatedNotifs = [...notifs, ...currentNotifs];
      setLocal('notifications', updatedNotifs);
      this.notifyNotifications(updatedNotifs);
    }

    if (!auth.currentUser) {
      return { syncedToCloud: false };
    }

    try {
      if (options?.tournament) {
        const tournRef = doc(db, 'tournaments', options.tournament.id);
        const tournSnap = await getDoc(tournRef);
        if (!tournSnap.exists()) {
          await setDoc(
            tournRef,
            stripUndefined({
              ...options.tournament,
              organiserId: auth.currentUser.uid
            } as unknown as Record<string, unknown>)
          );
        }
      }

      await setDoc(
        doc(db, 'matches', match.id),
        stripUndefined(match as unknown as Record<string, unknown>)
      );

      for (const notif of notifs) {
        await setDoc(
          doc(db, 'notifications', notif.id),
          stripUndefined(notif as unknown as Record<string, unknown>)
        ).catch(() => {});
      }

      return { syncedToCloud: true };
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, `matches/${match.id}`);
      return { syncedToCloud: false };
    }
  }

  public static async publishTournamentFixtures(
    tournament: Tournament,
    category: TournamentCategory,
    newMatches: CarromMatch[],
    notifications: NotificationItem[]
  ): Promise<{ syncedToCloud: boolean }> {
    const current = getLocal<CarromMatch[]>('matches', INITIAL_MATCHES);
    const staleScheduledIds = current
      .filter(
        (m) =>
          m.tournamentId === tournament.id &&
          m.category === category &&
          (m.status === 'scheduled' ||
            m.refereeNotes === 'Official BYE advancement' ||
            m.refereeNotes === 'Automatic BYE advancement')
      )
      .map((m) => m.id);

    const remaining = current.filter((m) => !staleScheduledIds.includes(m.id));
    const updatedMatches = [...newMatches, ...remaining];
    setLocal('matches', updatedMatches);
    this.notifyMatches(updatedMatches);

    // Save notifications locally right away so all views & bell update immediately
    if (notifications.length > 0) {
      const currentNotifs = getLocal<NotificationItem[]>('notifications', INITIAL_NOTIFICATIONS);
      const newIds = new Set(notifications.map((n) => n.id));
      const updatedNotifs = [...notifications, ...currentNotifs.filter((n) => !newIds.has(n.id))];
      setLocal('notifications', updatedNotifs);
      this.notifyNotifications(updatedNotifs);
    }

    if (!auth.currentUser) {
      return { syncedToCloud: false };
    }

    try {
      // Ensure parent tournament doc exists in Firestore before publishing matches or notifications
      await this.ensureParentTournamentInFirestore(tournament.id, tournament);

      const newMatchIds = new Set(newMatches.map((m) => m.id));
      const matchOps: BatchOp[] = [];
      for (const staleId of staleScheduledIds) {
        if (!newMatchIds.has(staleId)) {
          matchOps.push({ type: 'delete', ref: doc(db, 'matches', staleId) });
        }
      }
      for (const match of newMatches) {
        matchOps.push({
          type: 'set',
          ref: doc(db, 'matches', match.id),
          data: sanitizeMatchPayload(match as unknown as Record<string, unknown>)
        });
      }
      await commitOpsInBatches(matchOps);

      if (notifications.length > 0) {
        const notifOps: BatchOp[] = notifications.map((notif) => ({
          type: 'set',
          ref: doc(db, 'notifications', notif.id),
          data: stripUndefined(notif as unknown as Record<string, unknown>)
        }));
        await commitOpsInBatches(notifOps).catch((err) => {
          console.warn('Notification Firestore sync notice:', err);
        });
      }

      recordOfflineSync();
      return { syncedToCloud: true };
    } catch (e) {
      if (isLikelyOfflineError(e)) {
        for (const match of newMatches) {
          enqueueOfflineSync({
            kind: 'match_set',
            docId: match.id,
            payload: sanitizeMatchPayload(match as unknown as Record<string, unknown>)
          });
        }
        return { syncedToCloud: false };
      }
      handleFirestoreError(e, OperationType.WRITE, `matches/${tournament.id}`);
      return { syncedToCloud: false };
    }
  }

  public static async advanceRoundIfReady(
    tournamentId: string,
    category: TournamentCategory,
    currentRoundIndex: number,
    tournamentObj?: Tournament
  ): Promise<{
    nextRoundGenerated: boolean;
    nextRoundLabel?: string;
    nextMatchesCount: number;
    championName?: string;
  }> {
    const allMatches = getLocal<CarromMatch[]>('matches', INITIAL_MATCHES);
    const tournaments = getLocal<Tournament[]>('tournaments', INITIAL_TOURNAMENTS);
    const tournament =
      tournamentObj || tournaments.find((t) => t.id === tournamentId);

    if (!tournament) {
      return { nextRoundGenerated: false, nextMatchesCount: 0 };
    }

    const plan = buildNextRoundFromCompletedMatches({
      tournament,
      category,
      currentRoundIndex,
      allTournamentMatches: allMatches,
      publisherUid: auth.currentUser?.uid
    });

    if (!plan || plan.alreadyExists) {
      return { nextRoundGenerated: false, nextMatchesCount: 0 };
    }

    // Champion crowned (final round completed)
    if (plan.champion) {
      const champUpdates: Partial<Tournament> = {
        winnerId: plan.champion.uid,
        winnerName: plan.champion.displayName,
        status: 'completed'
      };
      await this.updateTournament(tournament.id, champUpdates).catch(() => {});

      if (plan.notifications.length > 0) {
        const currentNotifs = getLocal<NotificationItem[]>('notifications', INITIAL_NOTIFICATIONS);
        const updatedNotifs = [...plan.notifications, ...currentNotifs];
        setLocal('notifications', updatedNotifs);
        this.notifyNotifications(updatedNotifs);

        if (auth.currentUser) {
          for (const notif of plan.notifications) {
            setDoc(
              doc(db, 'notifications', notif.id),
              stripUndefined(notif as unknown as Record<string, unknown>)
            ).catch(() => {});
          }
        }
      }

      return {
        nextRoundGenerated: false,
        nextMatchesCount: 0,
        championName: plan.champion.displayName
      };
    }

    if (plan.matches.length === 0) {
      return { nextRoundGenerated: false, nextMatchesCount: 0 };
    }

    // Persist newly generated next-round matches & notifications
    const updatedMatches = [...plan.matches, ...allMatches];
    setLocal('matches', updatedMatches);
    this.notifyMatches(updatedMatches);

    if (plan.notifications.length > 0) {
      const currentNotifs = getLocal<NotificationItem[]>('notifications', INITIAL_NOTIFICATIONS);
      const updatedNotifs = [...plan.notifications, ...currentNotifs];
      setLocal('notifications', updatedNotifs);
      this.notifyNotifications(updatedNotifs);
    }

    if (auth.currentUser) {
      try {
        await this.ensureParentTournamentInFirestore(tournament.id, tournament);

        const matchOps: BatchOp[] = plan.matches.map((match) => ({
          type: 'set',
          ref: doc(db, 'matches', match.id),
          data: sanitizeMatchPayload(match as unknown as Record<string, unknown>)
        }));
        await commitOpsInBatches(matchOps);

        if (plan.notifications.length > 0) {
          const notifOps: BatchOp[] = plan.notifications.map((notif) => ({
            type: 'set',
            ref: doc(db, 'notifications', notif.id),
            data: stripUndefined(notif as unknown as Record<string, unknown>)
          }));
          await commitOpsInBatches(notifOps).catch(() => {});
        }
      } catch (e) {
        handleFirestoreError(e, OperationType.WRITE, `matches/${tournament.id}`);
      }
    }

    return {
      nextRoundGenerated: true,
      nextRoundLabel: plan.nextRoundLabel,
      nextMatchesCount: plan.matches.length
    };
  }

  public static async recordMatchResultAndAdvance(params: {
    match: CarromMatch;
    tournament?: Tournament;
    scoreA: number;
    scoreB: number;
    boardsWonA: number;
    boardsWonB: number;
    winnerSide: 'playerA' | 'playerB';
    refereeNotes?: string;
    isWalkover?: boolean;
    walkoverReason?: string;
  }): Promise<{
    nextRoundGenerated: boolean;
    nextRoundLabel?: string;
    nextMatchesCount: number;
    championName?: string;
  }> {
    const {
      match,
      tournament,
      scoreA,
      scoreB,
      boardsWonA,
      boardsWonB,
      winnerSide,
      refereeNotes,
      isWalkover,
      walkoverReason
    } = params;

    const winnerId = winnerSide === 'playerA' ? match.playerAId : match.playerBId;
    const winnerName = winnerSide === 'playerA' ? match.playerAName : match.playerBName;

    await this.updateMatch(match.id, {
      scoreA,
      scoreB,
      boardsWonA,
      boardsWonB,
      winnerId,
      winnerName,
      status: 'completed',
      completedAt: new Date().toISOString(),
      ...(refereeNotes !== undefined ? { refereeNotes } : {}),
      ...(isWalkover !== undefined ? { isWalkover } : {}),
      ...(walkoverReason !== undefined ? { walkoverReason: walkoverReason.slice(0, 300) } : {})
    });

    return this.advanceRoundIfReady(
      match.tournamentId,
      match.category,
      match.roundIndex,
      tournament
    );
  }

  public static async markMatchWalkover(params: {
    match: CarromMatch;
    tournament?: Tournament;
    winnerSide: 'playerA' | 'playerB';
    reason?: string;
  }): Promise<{
    nextRoundGenerated: boolean;
    nextRoundLabel?: string;
    nextMatchesCount: number;
    championName?: string;
  }> {
    const { match, tournament, winnerSide, reason } = params;
    const loserName = winnerSide === 'playerA' ? match.playerBName : match.playerAName;
    const winnerName = winnerSide === 'playerA' ? match.playerAName : match.playerBName;
    const cleanReason = (reason?.trim() || `${loserName} did not report on time`).slice(0, 300);
    const notes = `Walkover (W/O) awarded to ${winnerName} — ${cleanReason}`;

    const outcome = await this.recordMatchResultAndAdvance({
      match,
      tournament,
      scoreA: winnerSide === 'playerA' ? match.targetPoints || 25 : 0,
      scoreB: winnerSide === 'playerB' ? match.targetPoints || 25 : 0,
      boardsWonA: winnerSide === 'playerA' ? 2 : 0,
      boardsWonB: winnerSide === 'playerB' ? 2 : 0,
      winnerSide,
      refereeNotes: notes,
      isWalkover: true,
      walkoverReason: cleanReason
    });

    // Notify both players of the walkover ruling
    const ts = Date.now();
    const notifs: NotificationItem[] = [];
    if (!match.playerAId.startsWith('bye-')) {
      notifs.push({
        id: `notif-wo-${ts}-a`,
        userId: match.playerAId,
        title: `Walkover Recorded: ${match.roundName}`,
        message: `${notes} (${match.tournamentName}).`,
        type: 'match',
        link: match.tournamentId,
        isRead: false,
        createdAt: new Date().toISOString()
      });
    }
    if (!match.playerBId.startsWith('bye-')) {
      notifs.push({
        id: `notif-wo-${ts}-b`,
        userId: match.playerBId,
        title: `Walkover Recorded: ${match.roundName}`,
        message: `${notes} (${match.tournamentName}).`,
        type: 'match',
        link: match.tournamentId,
        isRead: false,
        createdAt: new Date().toISOString()
      });
    }
    for (const n of notifs) {
      await this.addNotification(n);
    }

    return outcome;
  }

  // --- REGISTRATIONS ---
  public static subscribeRegistrations(
    tournamentId: string,
    callback: (regs: TournamentRegistration[]) => void
  ): () => void {
    if (!this.registrationListeners.has(tournamentId)) {
      this.registrationListeners.set(tournamentId, new Set());
    }
    this.registrationListeners.get(tournamentId)!.add(callback);

    const key = `registrations_${tournamentId}`;
    const defaultRegs = INITIAL_REGISTRATIONS[tournamentId] || [];
    const cached = getLocal<TournamentRegistration[]>(key, defaultRegs);
    callback(cached);

    let unsubFirestore = () => {};
    try {
      unsubFirestore = onSnapshot(
        collection(db, `tournaments/${tournamentId}/registrations`),
        (snapshot) => {
          const remoteList: TournamentRegistration[] = [];
          snapshot.forEach((d) => remoteList.push(d.data() as TournamentRegistration));
          const remoteIds = new Set(remoteList.map((r) => r.id));
          const localOnly = getLocal<TournamentRegistration[]>(key, defaultRegs).filter(
            (r) => !remoteIds.has(r.id)
          );
          const merged = [...remoteList, ...localOnly].sort(
            (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
          setLocal(key, merged);
          this.notifyRegistrations(tournamentId, merged);
        },
        (error) => {
          console.warn('Using cached registrations due to firestore status:', error.message);
        }
      );
    } catch {
      // Ignore offline error
    }

    return () => {
      this.registrationListeners.get(tournamentId)?.delete(callback);
      unsubFirestore();
    };
  }

  public static async registerPlayer(
    registration: TournamentRegistration,
    options?: { allowCustomPlayerId?: boolean }
  ): Promise<{ syncedToCloud: boolean }> {
    const key = `registrations_${registration.tournamentId}`;
    const defaultRegs = INITIAL_REGISTRATIONS[registration.tournamentId] || [];
    const list = getLocal<TournamentRegistration[]>(key, defaultRegs);

    const normalizedName = registration.playerName.trim().toLowerCase();
    const matchedProfile = this.getUsers().find(
      (u) => u.displayName.trim().toLowerCase() === normalizedName
    );

    const effectivePlayerId =
      options?.allowCustomPlayerId
        ? matchedProfile?.uid || registration.playerId
        : auth.currentUser?.uid || registration.playerId;

    // Prevent duplicate registration for same player + category
    const duplicate = list.find(
      (r) =>
        r.status !== 'rejected' &&
        r.category === registration.category &&
        (r.playerId === effectivePlayerId ||
          r.playerName.trim().toLowerCase() === normalizedName)
    );
    if (duplicate) {
      throw new Error(
        `${registration.playerName} is already registered in ${registration.category} for this tournament.`
      );
    }

    const finalRegistration: TournamentRegistration = {
      ...registration,
      playerId: effectivePlayerId,
      ...(matchedProfile?.photoURL && !registration.playerPhoto ? { playerPhoto: matchedProfile.photoURL } : {}),
      ...(matchedProfile?.state && !registration.playerState ? { playerState: matchedProfile.state } : {})
    };

    const updatedRegs = [finalRegistration, ...list];
    setLocal(key, updatedRegs);
    this.notifyRegistrations(registration.tournamentId, updatedRegs);

    // Update tournament registeredCount locally and notify UI immediately
    const tournaments = getLocal<Tournament[]>('tournaments', INITIAL_TOURNAMENTS);
    const tIndex = tournaments.findIndex((t) => t.id === registration.tournamentId);
    let nextCount = updatedRegs.filter((r) => r.status !== 'rejected').length;
    if (tIndex >= 0) {
      nextCount = Math.max(nextCount, (tournaments[tIndex].registeredCount || 0) + 1);
      tournaments[tIndex] = { ...tournaments[tIndex], registeredCount: nextCount };
      setLocal('tournaments', tournaments);
      this.notifyTournaments(tournaments);
    }

    if (!auth.currentUser) {
      return { syncedToCloud: false };
    }

    const payload = stripUndefined(finalRegistration as unknown as Record<string, unknown>);

    try {
      // Ensure parent tournament doc exists in Firestore if organiser adds walk-in players to a local tournament
      if (options?.allowCustomPlayerId && tIndex >= 0) {
        const tournRef = doc(db, 'tournaments', registration.tournamentId);
        const tournSnap = await getDoc(tournRef);
        if (!tournSnap.exists()) {
          await setDoc(
            tournRef,
            stripUndefined({
              ...tournaments[tIndex],
              organiserId: auth.currentUser.uid
            } as unknown as Record<string, unknown>)
          );
        }
      }

      await setDoc(
        doc(db, `tournaments/${registration.tournamentId}/registrations`, finalRegistration.id),
        payload
      );
      if (tIndex >= 0) {
        updateDoc(doc(db, 'tournaments', registration.tournamentId), {
          registeredCount: nextCount
        }).catch(() => {});
      }
      return { syncedToCloud: true };
    } catch (e) {
      handleFirestoreError(
        e,
        OperationType.WRITE,
        `tournaments/${registration.tournamentId}/registrations/${finalRegistration.id}`
      );
      return { syncedToCloud: false };
    }
  }

  public static async registerPlayersBatch(
    tournament: Tournament,
    registrations: TournamentRegistration[],
    options?: { allowCustomPlayerId?: boolean }
  ): Promise<{ addedCount: number; syncedToCloud: boolean }> {
    if (registrations.length === 0) {
      return { addedCount: 0, syncedToCloud: !!auth.currentUser };
    }

    const key = `registrations_${tournament.id}`;
    const defaultRegs = INITIAL_REGISTRATIONS[tournament.id] || [];
    const existingList = getLocal<TournamentRegistration[]>(key, defaultRegs);
    const allUsers = this.getUsers();

    const toAdd: TournamentRegistration[] = [];
    for (const reg of registrations) {
      const normalizedName = reg.playerName.trim().toLowerCase();
      const matchedProfile = allUsers.find(
        (u) => u.displayName.trim().toLowerCase() === normalizedName
      );
      const effectivePlayerId =
        options?.allowCustomPlayerId
          ? matchedProfile?.uid || reg.playerId
          : auth.currentUser?.uid || reg.playerId;

      const isDup = [...existingList, ...toAdd].some(
        (r) =>
          r.status !== 'rejected' &&
          r.category === reg.category &&
          (r.playerId === effectivePlayerId ||
            r.playerName.trim().toLowerCase() === normalizedName)
      );
      if (isDup) continue;

      toAdd.push({
        ...reg,
        playerId: effectivePlayerId,
        ...(matchedProfile?.photoURL && !reg.playerPhoto ? { playerPhoto: matchedProfile.photoURL } : {}),
        ...(matchedProfile?.state && !reg.playerState ? { playerState: matchedProfile.state } : {})
      });
    }

    if (toAdd.length === 0) {
      return { addedCount: 0, syncedToCloud: !!auth.currentUser };
    }

    const updatedRegs = [...toAdd, ...existingList];
    setLocal(key, updatedRegs);
    this.notifyRegistrations(tournament.id, updatedRegs);

    const tournaments = getLocal<Tournament[]>('tournaments', INITIAL_TOURNAMENTS);
    const tIndex = tournaments.findIndex((t) => t.id === tournament.id);
    const nextCount = updatedRegs.filter((r) => r.status !== 'rejected').length;
    if (tIndex >= 0) {
      tournaments[tIndex] = { ...tournaments[tIndex], registeredCount: nextCount };
      setLocal('tournaments', tournaments);
      this.notifyTournaments(tournaments);
    }

    if (!auth.currentUser) {
      return { addedCount: toAdd.length, syncedToCloud: false };
    }

    try {
      const tournRef = doc(db, 'tournaments', tournament.id);
      const tournSnap = await getDoc(tournRef);
      if (!tournSnap.exists()) {
        await setDoc(
          tournRef,
          stripUndefined({
            ...tournament,
            registeredCount: nextCount,
            organiserId: auth.currentUser.uid
          } as unknown as Record<string, unknown>)
        );
      }

      const regOps: BatchOp[] = toAdd.map((finalReg) => ({
        type: 'set',
        ref: doc(db, `tournaments/${tournament.id}/registrations`, finalReg.id),
        data: stripUndefined(finalReg as unknown as Record<string, unknown>)
      }));
      await commitOpsInBatches(regOps);

      updateDoc(tournRef, { registeredCount: nextCount }).catch(() => {});
      return { addedCount: toAdd.length, syncedToCloud: true };
    } catch (e) {
      handleFirestoreError(
        e,
        OperationType.WRITE,
        `tournaments/${tournament.id}/registrations`
      );
      return { addedCount: toAdd.length, syncedToCloud: false };
    }
  }

  public static async updateRegistrationStatus(
    tournamentId: string,
    registrationId: string,
    status: 'approved' | 'rejected'
  ): Promise<void> {
    const key = `registrations_${tournamentId}`;
    const defaultRegs = INITIAL_REGISTRATIONS[tournamentId] || [];
    const list = getLocal<TournamentRegistration[]>(key, defaultRegs);
    const updated = list.map((r) => (r.id === registrationId ? { ...r, status } : r));
    setLocal(key, updated);
    this.notifyRegistrations(tournamentId, updated);

    const activeCount = updated.filter((r) => r.status !== 'rejected').length;
    const tournaments = getLocal<Tournament[]>('tournaments', INITIAL_TOURNAMENTS);
    const tIndex = tournaments.findIndex((t) => t.id === tournamentId);
    if (tIndex >= 0) {
      tournaments[tIndex] = { ...tournaments[tIndex], registeredCount: activeCount };
      setLocal('tournaments', tournaments);
      this.notifyTournaments(tournaments);
    }

    if (!auth.currentUser) return;

    try {
      await updateDoc(
        doc(db, `tournaments/${tournamentId}/registrations`, registrationId),
        { status }
      );
      updateDoc(doc(db, 'tournaments', tournamentId), {
        registeredCount: activeCount
      }).catch(() => {});
    } catch (e) {
      handleFirestoreError(
        e,
        OperationType.UPDATE,
        `tournaments/${tournamentId}/registrations/${registrationId}`
      );
    }
  }

  public static getRegistrations(tournamentId: string): TournamentRegistration[] {
    const key = `registrations_${tournamentId}`;
    return getLocal<TournamentRegistration[]>(key, INITIAL_REGISTRATIONS[tournamentId] || []);
  }

  public static async togglePlayerCheckIn(
    tournamentId: string,
    registrationId: string,
    checkedIn: boolean
  ): Promise<void> {
    const key = `registrations_${tournamentId}`;
    const defaultRegs = INITIAL_REGISTRATIONS[tournamentId] || [];
    const list = getLocal<TournamentRegistration[]>(key, defaultRegs);
    const checkedInAt = checkedIn ? new Date().toISOString() : '';
    const updated = list.map((r) =>
      r.id === registrationId
        ? {
            ...r,
            checkedIn,
            ...(checkedIn ? { checkedInAt } : { checkedInAt: undefined })
          }
        : r
    );
    setLocal(key, updated);
    recordOfflineSync();
    this.notifyRegistrations(tournamentId, updated);

    if (!auth.currentUser) return;

    try {
      const regRef = doc(db, `tournaments/${tournamentId}/registrations`, registrationId);
      const snap = await getDoc(regRef);
      if (!snap.exists()) {
        const target = updated.find((r) => r.id === registrationId);
        if (target) {
          await setDoc(regRef, stripUndefined(target as unknown as Record<string, unknown>));
        }
      } else {
        await updateDoc(regRef, {
          checkedIn,
          checkedInAt: checkedIn ? checkedInAt : deleteField()
        });
      }
    } catch (e) {
      if (isLikelyOfflineError(e)) return;
      handleFirestoreError(
        e,
        OperationType.UPDATE,
        `tournaments/${tournamentId}/registrations/${registrationId}`
      );
    }
  }

  public static async checkInAllApprovedPlayers(tournamentId: string): Promise<number> {
    const key = `registrations_${tournamentId}`;
    const defaultRegs = INITIAL_REGISTRATIONS[tournamentId] || [];
    const list = getLocal<TournamentRegistration[]>(key, defaultRegs);
    const nowIso = new Date().toISOString();
    const toUpdate: TournamentRegistration[] = [];

    const updated = list.map((r) => {
      if (r.status === 'approved' && !r.checkedIn) {
        const next = { ...r, checkedIn: true, checkedInAt: nowIso };
        toUpdate.push(next);
        return next;
      }
      return r;
    });

    if (toUpdate.length === 0) return 0;

    setLocal(key, updated);
    recordOfflineSync();
    this.notifyRegistrations(tournamentId, updated);

    if (!auth.currentUser) return toUpdate.length;

    try {
      const ops: BatchOp[] = [];
      for (const r of toUpdate) {
        const regRef = doc(db, `tournaments/${tournamentId}/registrations`, r.id);
        const snap = await getDoc(regRef);
        if (!snap.exists()) {
          ops.push({
            type: 'set',
            ref: regRef,
            data: stripUndefined(r as unknown as Record<string, unknown>)
          });
        } else {
          ops.push({
            type: 'update',
            ref: regRef,
            data: { checkedIn: true, checkedInAt: nowIso }
          });
        }
      }
      await commitOpsInBatches(ops);
    } catch (e) {
      if (!isLikelyOfflineError(e)) {
        handleFirestoreError(
          e,
          OperationType.UPDATE,
          `tournaments/${tournamentId}/registrations`
        );
      }
    }
    return toUpdate.length;
  }

  // --- RANKINGS & REGISTERED PLAYERS ---
  public static subscribeRankings(callback: (rankings: RankingRecord[]) => void): () => void {
    this.init();
    this.rankingListeners.add(callback);

    const filterRegisteredOnly = (records: RankingRecord[]): RankingRecord[] => {
      const registeredUsers = this.getUsers();
      const registeredIds = new Set(registeredUsers.map((u) => u.uid));
      return records.filter(
        (r) =>
          r.playerId !== 'player-5' &&
          r.playerId !== 'player-6' &&
          registeredIds.has(r.playerId)
      );
    };

    const cached = filterRegisteredOnly(getLocal<RankingRecord[]>('rankings', INITIAL_RANKINGS));
    callback(cached);

    try {
      const q = query(collection(db, 'rankings'), orderBy('points', 'desc'));
      const unsubscribe = onSnapshot(
        q,
        (snapshot) => {
          if (!snapshot.empty) {
            const list: RankingRecord[] = [];
            snapshot.forEach((d) => list.push(d.data() as RankingRecord));
            const filtered = filterRegisteredOnly(list);
            setLocal('rankings', filtered);
            recordOfflineSync();
            this.notifyRankings(filtered);
          }
        },
        () => {}
      );
      return () => {
        this.rankingListeners.delete(callback);
        unsubscribe();
      };
    } catch {
      return () => {
        this.rankingListeners.delete(callback);
      };
    }
  }

  public static async updatePlayerAvailability(
    playerId: string,
    availability: Partial<UserProfile>
  ): Promise<{ syncedToCloud: boolean }> {
    const isAvailable = Boolean(availability.isAvailable);
    const timeSlot =
      availability.availableTimeSlot?.trim().slice(0, 120) ||
      (isAvailable ? 'Available to Play Now' : '');
    const nowIso = new Date().toISOString();

    // 1. Update User Profile in local storage and cloud
    const users = this.getUsers();
    const userIndex = users.findIndex((u) => u.uid === playerId);
    if (userIndex !== -1) {
      const user = users[userIndex];
      const updatedUser: UserProfile = {
        ...user,
        isAvailable,
        availableTimeSlot: timeSlot,
        availableFrom: availability.availableFrom?.trim().slice(0, 64),
        availableUntil: availability.availableUntil?.trim().slice(0, 64),
        availabilityNote: availability.availabilityNote?.trim().slice(0, 200),
        availabilityVenue: availability.availabilityVenue?.trim().slice(0, 120),
        availabilityGamePreference: availability.availabilityGamePreference,
        availabilityUpdatedAt: nowIso
      };
      users[userIndex] = updatedUser;
      setLocal('users', users);

      // Keep carromhero_current_user cache updated
      try {
        const storedCurrent = localStorage.getItem('carromhero_current_user');
        if (storedCurrent) {
          const parsed = JSON.parse(storedCurrent);
          if (parsed.uid === playerId) {
            localStorage.setItem('carromhero_current_user', JSON.stringify(updatedUser));
          }
        }
      } catch {
        // Ignore
      }

      if (auth.currentUser && (auth.currentUser.uid === playerId || auth.currentUser.email === 'dgogoi56@gmail.com')) {
        await setDoc(
          doc(db, 'users', playerId),
          stripUndefined(updatedUser as unknown as Record<string, unknown>),
          { merge: true }
        ).catch((err) => {
          console.warn('User availability sync notice:', err);
        });
      }
    }

    // 2. Update Ranking Record in local storage and cloud
    const rankings = getLocal<RankingRecord[]>('rankings', INITIAL_RANKINGS);
    const rankIndex = rankings.findIndex((r) => r.playerId === playerId);
    let syncedToCloud = false;

    if (rankIndex !== -1) {
      const rank = rankings[rankIndex];
      const updatedRank: RankingRecord = {
        ...rank,
        isAvailable,
        availableTimeSlot: timeSlot,
        availableFrom: availability.availableFrom?.trim().slice(0, 64),
        availableUntil: availability.availableUntil?.trim().slice(0, 64),
        availabilityNote: availability.availabilityNote?.trim().slice(0, 200),
        availabilityVenue: availability.availabilityVenue?.trim().slice(0, 120),
        availabilityGamePreference: availability.availabilityGamePreference,
        availabilityUpdatedAt: nowIso
      };
      rankings[rankIndex] = updatedRank;
      setLocal('rankings', rankings);
      this.notifyRankings(rankings);

      if (auth.currentUser && (auth.currentUser.uid === playerId || auth.currentUser.email === 'dgogoi56@gmail.com')) {
        try {
          await setDoc(
            doc(db, 'rankings', rank.id),
            stripUndefined(updatedRank as unknown as Record<string, unknown>),
            { merge: true }
          );
          syncedToCloud = true;
        } catch (e) {
          console.warn('Ranking availability sync notice:', e);
        }
      }
    } else {
      this.notifyRankings(rankings);
    }

    recordOfflineSync();
    return { syncedToCloud };
  }

  // --- RULEBOOKS ---
  public static getRulebooks(): Rulebook[] {
    return getLocal<Rulebook[]>('rulebooks', OFFICIAL_RULEBOOKS);
  }

  public static updateRulebook(rulebook: Rulebook): void {
    const list = this.getRulebooks();
    const updated = list.map((r) => (r.id === rulebook.id ? rulebook : r));
    setLocal('rulebooks', updated);
  }

  // --- DISPUTES ---
  public static getDisputes(): DisputeReport[] {
    return getLocal<DisputeReport[]>('disputes', INITIAL_DISPUTES);
  }

  public static async createDispute(dispute: DisputeReport): Promise<void> {
    const list = this.getDisputes();
    const updated = [dispute, ...list];
    setLocal('disputes', updated);

    if (!auth.currentUser) return;

    const payload = stripUndefined({
      ...dispute,
      reportedBy: auth.currentUser.uid
    });

    try {
      await setDoc(doc(db, 'disputes', dispute.id), payload);
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, `disputes/${dispute.id}`);
    }
  }

  public static async updateDispute(id: string, updates: Partial<DisputeReport>): Promise<void> {
    const list = this.getDisputes();
    const updated = list.map((d) => (d.id === id ? { ...d, ...updates } : d));
    setLocal('disputes', updated);

    if (!auth.currentUser) return;

    try {
      await updateDoc(doc(db, 'disputes', id), stripUndefined(updates as Record<string, unknown>));
    } catch (e) {
      handleFirestoreError(e, OperationType.UPDATE, `disputes/${id}`);
    }
  }

  // --- NOTIFICATIONS ---
  public static getNotifications(userId?: string, userName?: string): NotificationItem[] {
    const list = getLocal<NotificationItem[]>('notifications', INITIAL_NOTIFICATIONS);
    const sorted = [...list].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    if (!userId && !userName) return sorted;
    const normalizedName = userName?.trim().toLowerCase();
    return sorted.filter(
      (n) =>
        n.userId === 'all' ||
        (userId && n.userId === userId) ||
        (normalizedName && n.message.toLowerCase().includes(normalizedName))
    );
  }

  public static subscribeNotifications(
    userId: string | undefined,
    userName: string | undefined,
    callback: (notifications: NotificationItem[]) => void
  ): () => void {
    const emitFiltered = () => {
      callback(this.getNotifications(userId, userName));
    };

    const listener = () => emitFiltered();
    this.notificationListeners.add(listener);
    emitFiltered();

    let unsubFirestore = () => {};
    try {
      const targetIds = auth.currentUser?.uid
        ? Array.from(new Set([auth.currentUser.uid, 'all']))
        : ['all'];
      const q = query(
        collection(db, 'notifications'),
        where('userId', 'in', targetIds)
      );
      unsubFirestore = onSnapshot(
        q,
        (snapshot) => {
          const remoteList: NotificationItem[] = [];
          snapshot.forEach((d) => remoteList.push(d.data() as NotificationItem));
          const remoteIds = new Set(remoteList.map((n) => n.id));
          const localOnly = getLocal<NotificationItem[]>('notifications', INITIAL_NOTIFICATIONS).filter(
            (n) => !remoteIds.has(n.id)
          );
          const merged = [...remoteList, ...localOnly].sort(
            (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
          setLocal('notifications', merged);
          this.notifyNotifications(merged);
        },
        (error) => {
          console.warn('Using cached notifications due to firestore status:', error.message);
        }
      );
    } catch {
      // Ignore offline error
    }

    return () => {
      this.notificationListeners.delete(listener);
      unsubFirestore();
    };
  }

  public static markNotificationRead(id: string): void {
    const list = getLocal<NotificationItem[]>('notifications', INITIAL_NOTIFICATIONS);
    const target = list.find((n) => n.id === id);
    const updated = list.map((n) => (n.id === id ? { ...n, isRead: true } : n));
    setLocal('notifications', updated);
    this.notifyNotifications(updated);

    if (auth.currentUser && target && target.userId === auth.currentUser.uid) {
      updateDoc(doc(db, 'notifications', id), { isRead: true }).catch(() => {});
    }
  }

  public static async addNotification(notif: NotificationItem): Promise<void> {
    const list = getLocal<NotificationItem[]>('notifications', INITIAL_NOTIFICATIONS);
    const updated = [notif, ...list];
    setLocal('notifications', updated);
    this.notifyNotifications(updated);

    if (!auth.currentUser) return;

    try {
      await setDoc(
        doc(db, 'notifications', notif.id),
        stripUndefined(notif as unknown as Record<string, unknown>)
      );
    } catch (e) {
      console.warn('Notification Firestore sync notice:', e);
    }
  }

  public static async createNotification(notif: NotificationItem): Promise<void> {
    return this.addNotification(notif);
  }

  // --- USERS ---
  public static getUsers(): UserProfile[] {
    return getLocal<UserProfile[]>('users', INITIAL_USERS);
  }

  public static async updateUser(profile: UserProfile): Promise<void> {
    const list = this.getUsers();
    const exists = list.some((u) => u.uid === profile.uid);
    const updated = exists
      ? list.map((u) => (u.uid === profile.uid ? profile : u))
      : [profile, ...list];
    setLocal('users', updated);

    if (!auth.currentUser) return;

    if (profile.uid !== auth.currentUser.uid && auth.currentUser.email !== 'dgogoi56@gmail.com') {
      return;
    }

    try {
      await setDoc(
        doc(db, 'users', profile.uid),
        stripUndefined(profile as unknown as Record<string, unknown>),
        { merge: true }
      );
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, `users/${profile.uid}`);
    }
  }

  // --- UMPIRE PROFILES (DAILY FEES) & REVIEWS ---
  public static subscribeUmpireProfiles(
    callback: (profiles: UmpirePublicProfile[]) => void
  ): () => void {
    this.init();
    this.umpireProfileListeners.add(callback);
    const cached = getLocal<UmpirePublicProfile[]>('umpire_profiles', INITIAL_UMPIRE_PROFILES);
    callback(cached);

    let unsubFirestore = () => {};
    try {
      unsubFirestore = onSnapshot(
        collection(db, 'umpireProfiles'),
        (snapshot) => {
          const remote: UmpirePublicProfile[] = [];
          snapshot.forEach((d) => remote.push(d.data() as UmpirePublicProfile));
          const remoteIds = new Set(remote.map((u) => u.id));
          const localOnly = getLocal<UmpirePublicProfile[]>(
            'umpire_profiles',
            INITIAL_UMPIRE_PROFILES
          ).filter((u) => !remoteIds.has(u.id));
          const merged = [...remote, ...localOnly];
          setLocal('umpire_profiles', merged);
          recordOfflineSync();
          this.notifyUmpireProfiles(merged);
        },
        (error) => {
          console.warn('Using cached umpire profiles:', error.message);
        }
      );
    } catch {
      // Ignore offline error
    }

    return () => {
      this.umpireProfileListeners.delete(callback);
      unsubFirestore();
    };
  }

  public static async saveUmpireProfile(
    profile: UmpirePublicProfile
  ): Promise<{ syncedToCloud: boolean }> {
    const sanitized: UmpirePublicProfile = {
      id: profile.id.slice(0, 128),
      displayName: profile.displayName.trim().slice(0, 120),
      grade: profile.grade.trim().slice(0, 100) || 'Certified Umpire',
      licenseNumber: profile.licenseNumber.trim().slice(0, 80),
      city: profile.city.trim().slice(0, 80),
      state: profile.state.trim().slice(0, 80),
      feePerDay: Math.max(0, Math.min(100000, Math.round(Number(profile.feePerDay) || 0))),
      matchesOfficiated: Math.max(0, Math.round(Number(profile.matchesOfficiated) || 0)),
      isAvailable: Boolean(profile.isAvailable),
      ...(profile.bio?.trim() ? { bio: profile.bio.trim().slice(0, 500) } : {}),
      updatedAt: new Date().toISOString()
    };

    const current = getLocal<UmpirePublicProfile[]>('umpire_profiles', INITIAL_UMPIRE_PROFILES);
    const exists = current.some((u) => u.id === sanitized.id);
    const updated = exists
      ? current.map((u) => (u.id === sanitized.id ? sanitized : u))
      : [sanitized, ...current];
    setLocal('umpire_profiles', updated);
    recordOfflineSync();
    this.notifyUmpireProfiles(updated);

    if (!auth.currentUser) {
      return { syncedToCloud: false };
    }

    const isOwner = sanitized.id === auth.currentUser.uid;
    const isAdminUser = auth.currentUser.email === 'dgogoi56@gmail.com';
    if (!isOwner && !isAdminUser) {
      return { syncedToCloud: false };
    }

    try {
      await setDoc(
        doc(db, 'umpireProfiles', sanitized.id),
        stripUndefined(sanitized as unknown as Record<string, unknown>)
      );
      return { syncedToCloud: true };
    } catch (e) {
      if (isLikelyOfflineError(e)) {
        return { syncedToCloud: false };
      }
      handleFirestoreError(e, OperationType.WRITE, `umpireProfiles/${sanitized.id}`);
      return { syncedToCloud: false };
    }
  }

  public static subscribeUmpireReviews(
    callback: (reviews: UmpireReview[]) => void
  ): () => void {
    this.init();
    this.umpireReviewListeners.add(callback);
    const cached = getLocal<UmpireReview[]>('umpire_reviews', INITIAL_UMPIRE_REVIEWS);
    callback(cached);

    let unsubFirestore = () => {};
    try {
      unsubFirestore = onSnapshot(
        collection(db, 'umpireReviews'),
        (snapshot) => {
          const remote: UmpireReview[] = [];
          snapshot.forEach((d) => remote.push(d.data() as UmpireReview));
          const remoteIds = new Set(remote.map((r) => r.id));
          const localOnly = getLocal<UmpireReview[]>(
            'umpire_reviews',
            INITIAL_UMPIRE_REVIEWS
          ).filter((r) => !remoteIds.has(r.id));
          const merged = [...remote, ...localOnly].sort(
            (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
          setLocal('umpire_reviews', merged);
          recordOfflineSync();
          this.notifyUmpireReviews(merged);
        },
        (error) => {
          console.warn('Using cached umpire reviews:', error.message);
        }
      );
    } catch {
      // Ignore offline error
    }

    return () => {
      this.umpireReviewListeners.delete(callback);
      unsubFirestore();
    };
  }

  public static async addUmpireReview(
    review: Omit<UmpireReview, 'id' | 'createdAt'>
  ): Promise<{ review: UmpireReview; syncedToCloud: boolean }> {
    const clampStar = (n?: number) =>
      n === undefined ? undefined : Math.max(1, Math.min(5, Math.round(n)));

    const finalReview: UmpireReview = {
      id: `rev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      umpireId: review.umpireId.slice(0, 128),
      umpireName: review.umpireName.trim().slice(0, 120),
      reviewerId: (auth.currentUser?.uid || review.reviewerId || 'guest').slice(0, 128),
      reviewerName: review.reviewerName.trim().slice(0, 120) || 'Player',
      reviewerRole: review.reviewerRole,
      ...(review.tournamentName?.trim()
        ? { tournamentName: review.tournamentName.trim().slice(0, 200) }
        : {}),
      rating: Math.max(1, Math.min(5, Math.round(review.rating))),
      ...(clampStar(review.ruleAccuracy) !== undefined
        ? { ruleAccuracy: clampStar(review.ruleAccuracy) }
        : {}),
      ...(clampStar(review.fairness) !== undefined ? { fairness: clampStar(review.fairness) } : {}),
      ...(clampStar(review.punctuality) !== undefined
        ? { punctuality: clampStar(review.punctuality) }
        : {}),
      comment: review.comment.trim().slice(0, 1000),
      createdAt: new Date().toISOString()
    };

    const current = getLocal<UmpireReview[]>('umpire_reviews', INITIAL_UMPIRE_REVIEWS);
    const updated = [finalReview, ...current];
    setLocal('umpire_reviews', updated);
    recordOfflineSync();
    this.notifyUmpireReviews(updated);

    if (!auth.currentUser) {
      return { review: finalReview, syncedToCloud: false };
    }

    try {
      await setDoc(
        doc(db, 'umpireReviews', finalReview.id),
        stripUndefined(finalReview as unknown as Record<string, unknown>)
      );
      return { review: finalReview, syncedToCloud: true };
    } catch (e) {
      if (isLikelyOfflineError(e)) {
        return { review: finalReview, syncedToCloud: false };
      }
      handleFirestoreError(e, OperationType.WRITE, `umpireReviews/${finalReview.id}`);
      return { review: finalReview, syncedToCloud: false };
    }
  }
}
