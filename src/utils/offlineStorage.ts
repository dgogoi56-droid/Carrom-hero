import { useEffect, useState } from 'react';
import { CarromMatch, Tournament, TournamentRegistration } from '../types';

const STORAGE_PREFIX = 'carromhero_';
const META_KEY = `${STORAGE_PREFIX}offline_meta`;
const QUEUE_KEY = `${STORAGE_PREFIX}offline_queue`;
const SNAPSHOT_PREFIX = `${STORAGE_PREFIX}offline_tourn_`;

export interface OfflineCacheMeta {
  lastSyncedAt: string | null;
  savedTournamentIds: string[];
}

export interface OfflineQueueItem {
  id: string;
  kind: 'match_set' | 'tournament_set';
  docId: string;
  payload: Record<string, unknown>;
  queuedAt: string;
}

export interface OfflineTournamentSnapshot {
  tournament: Tournament;
  matches: CarromMatch[];
  registrations: TournamentRegistration[];
  savedAt: string;
}

const listeners = new Set<() => void>();

const emitChange = () => {
  listeners.forEach((cb) => cb());
};

const safeReadJson = <T,>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};

const safeWriteJson = (key: string, value: unknown): boolean => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (e) {
    console.warn('localStorage write skipped (storage quota or privacy mode):', e);
    return false;
  }
};

export const getOfflineMeta = (): OfflineCacheMeta => {
  const meta = safeReadJson<Partial<OfflineCacheMeta>>(META_KEY, {});
  return {
    lastSyncedAt: typeof meta.lastSyncedAt === 'string' ? meta.lastSyncedAt : null,
    savedTournamentIds: Array.isArray(meta.savedTournamentIds) ? meta.savedTournamentIds : []
  };
};

export const recordOfflineSync = (timestampIso: string = new Date().toISOString()): void => {
  const current = getOfflineMeta();
  safeWriteJson(META_KEY, {
    ...current,
    lastSyncedAt: timestampIso
  });
  emitChange();
};

export const saveOfflineTournamentSnapshot = (
  tournament: Tournament,
  matches: CarromMatch[],
  registrations: TournamentRegistration[]
): boolean => {
  const snapshot: OfflineTournamentSnapshot = {
    tournament,
    matches,
    registrations,
    savedAt: new Date().toISOString()
  };
  const ok = safeWriteJson(`${SNAPSHOT_PREFIX}${tournament.id}`, snapshot);
  if (!ok) return false;

  const meta = getOfflineMeta();
  const nextIds = meta.savedTournamentIds.includes(tournament.id)
    ? meta.savedTournamentIds
    : [...meta.savedTournamentIds, tournament.id];

  safeWriteJson(META_KEY, {
    lastSyncedAt: snapshot.savedAt,
    savedTournamentIds: nextIds
  });
  emitChange();
  return true;
};

export const removeOfflineTournamentSnapshot = (tournamentId: string): void => {
  try {
    localStorage.removeItem(`${SNAPSHOT_PREFIX}${tournamentId}`);
  } catch {
    // Ignore storage errors
  }
  const meta = getOfflineMeta();
  safeWriteJson(META_KEY, {
    ...meta,
    savedTournamentIds: meta.savedTournamentIds.filter((id) => id !== tournamentId)
  });
  emitChange();
};

export const getOfflineTournamentSnapshot = (
  tournamentId: string
): OfflineTournamentSnapshot | null => {
  return safeReadJson<OfflineTournamentSnapshot | null>(`${SNAPSHOT_PREFIX}${tournamentId}`, null);
};

export const getOfflineQueue = (): OfflineQueueItem[] => {
  const items = safeReadJson<OfflineQueueItem[]>(QUEUE_KEY, []);
  return Array.isArray(items) ? items : [];
};

export const enqueueOfflineSync = (item: Omit<OfflineQueueItem, 'id' | 'queuedAt'>): void => {
  const current = getOfflineQueue();
  // Deduplicate latest state for the same collection + document ID
  const filtered = current.filter(
    (entry) => !(entry.kind === item.kind && entry.docId === item.docId)
  );
  filtered.push({
    ...item,
    id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    queuedAt: new Date().toISOString()
  });
  safeWriteJson(QUEUE_KEY, filtered);
  emitChange();
};

export const removeOfflineQueueItems = (ids: Set<string>): void => {
  if (ids.size === 0) return;
  const remaining = getOfflineQueue().filter((entry) => !ids.has(entry.id));
  safeWriteJson(QUEUE_KEY, remaining);
  emitChange();
};

export const isLikelyOfflineError = (error: unknown): boolean => {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return true;
  }
  if (!error || typeof error !== 'object') return false;
  const errObj = error as { code?: string; message?: string };
  const code = (errObj.code || '').toLowerCase();
  const msg = (errObj.message || '').toLowerCase();
  return (
    code === 'unavailable' ||
    code === 'failed-precondition' ||
    code === 'deadline-exceeded' ||
    msg.includes('offline') ||
    msg.includes('network') ||
    msg.includes('failed to fetch') ||
    msg.includes('could not reach cloud firestore')
  );
};

export const formatLastSavedLabel = (iso: string | null): string => {
  if (!iso) return 'Cached locally';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Cached locally';
  const diffMins = Math.floor((Date.now() - date.getTime()) / 60000);
  if (diffMins < 1) return 'Saved just now';
  if (diffMins < 60) return `Saved ${diffMins}m ago`;
  return `Saved ${date.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}`;
};

export const useOfflineStatus = () => {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [meta, setMeta] = useState<OfflineCacheMeta>(() => getOfflineMeta());
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(() => getOfflineQueue().length);

  useEffect(() => {
    const refresh = () => {
      setMeta(getOfflineMeta());
      setPendingSyncCount(getOfflineQueue().length);
    };

    const handleOnline = () => {
      setIsOnline(true);
      refresh();
    };
    const handleOffline = () => {
      setIsOnline(false);
      refresh();
    };

    listeners.add(refresh);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('storage', refresh);

    return () => {
      listeners.delete(refresh);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('storage', refresh);
    };
  }, []);

  return {
    isOnline,
    lastSyncedAt: meta.lastSyncedAt,
    savedTournamentIds: meta.savedTournamentIds,
    pendingSyncCount
  };
};
