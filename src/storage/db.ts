import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { AppSettings, LocalStats, MatchRecord, PlayerProfile } from '@/core/player/types';
import type { SessionRecord } from '@/core/session/types';
import { randomId, randomNickname } from '@/utils/id';
import { DEFAULT_BGM_TRACK, isValidBgmTrack } from '@/utils/sound';

interface HostRoomSnapshotRecord {
  roomId: string;
  gameId: string;
  updatedAt: number;
  data: unknown;
}

interface SuiJuDB extends DBSchema {
  kv: {
    key: string;
    value: unknown;
  };
  matchHistory: {
    key: string;
    value: MatchRecord;
    indexes: { 'by-timestamp': number };
  };
  sessions: {
    key: string;
    value: SessionRecord;
  };
  roomSnapshots: {
    key: string;
    value: HostRoomSnapshotRecord;
  };
}

const DB_NAME = 'suiju-game-db';
const DB_VERSION = 1;

const memoryStore = new Map<string, unknown>();
const memoryHistory = new Map<string, MatchRecord>();
const memorySessions = new Map<string, SessionRecord>();
const memorySnapshots = new Map<string, HostRoomSnapshotRecord>();

let dbPromise: Promise<IDBPDatabase<SuiJuDB> | null> | null = null;
let profileLoadPromise: Promise<PlayerProfile> | null = null;

async function getDb(): Promise<IDBPDatabase<SuiJuDB> | null> {
  if (typeof indexedDB === 'undefined') return null;
  if (!dbPromise) {
    dbPromise = openDB<SuiJuDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('kv')) {
          db.createObjectStore('kv');
        }
        if (!db.objectStoreNames.contains('matchHistory')) {
          const store = db.createObjectStore('matchHistory', { keyPath: 'id' });
          store.createIndex('by-timestamp', 'timestamp');
        }
        if (!db.objectStoreNames.contains('sessions')) {
          db.createObjectStore('sessions', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('roomSnapshots')) {
          db.createObjectStore('roomSnapshots', { keyPath: 'roomId' });
        }
      }
    }).catch(() => {
      dbPromise = null;
      return null;
    });
  }
  return dbPromise;
}

function plainClone<T>(val: T): T {
  return JSON.parse(JSON.stringify(val)) as T;
}

export async function kvGet<T>(key: string): Promise<T | null> {
  const db = await getDb();
  if (db) {
    const val = await db.get('kv', key);
    return (val as T | undefined) ?? null;
  }
  return (memoryStore.get(key) as T | undefined) ?? null;
}

export async function kvSet<T>(key: string, value: T): Promise<void> {
  const clean = plainClone(value);
  const db = await getDb();
  if (db) {
    await db.put('kv', clean, key);
  } else {
    memoryStore.set(key, clean);
  }
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'light',
  sfxEnabled: true,
  bgmEnabled: true,
  bgmTrack: DEFAULT_BGM_TRACK,
  vibrateEnabled: true,
  reducedMotion: false,
  preferredNetworkMode: 'hotspot',
  onboardingDone: false
};

export const DEFAULT_STATS: LocalStats = {
  totalGames: 0,
  wins: 0,
  firstPlaceCount: 0,
  doubleWinCount: 0,
  lastPlayedAt: 0
};

export async function loadOrCreateProfile(): Promise<PlayerProfile> {
  if (profileLoadPromise) return profileLoadPromise;
  profileLoadPromise = (async () => {
    const existing = await kvGet<PlayerProfile>('profile');
    if (existing && existing.playerId) return existing;

    const now = Date.now();
    const profile: PlayerProfile = {
      playerId: randomId('p', 12),
      nickname: randomNickname(),
      avatar: 'av1',
      isRandomNickname: true,
      createdAt: now,
      updatedAt: now
    };
    await kvSet('profile', profile);
    return profile;
  })().finally(() => {
    profileLoadPromise = null;
  });
  return profileLoadPromise;
}

export async function saveProfile(profile: PlayerProfile): Promise<void> {
  await kvSet('profile', { ...profile, updatedAt: Date.now() });
}

export async function loadSettings(): Promise<AppSettings> {
  const saved = await kvGet<Partial<AppSettings>>('settings');
  const merged = { ...DEFAULT_SETTINGS, ...(saved ?? {}) };
  merged.bgmTrack = isValidBgmTrack(merged.bgmTrack) ? merged.bgmTrack : DEFAULT_BGM_TRACK;
  return merged;
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  await kvSet('settings', settings);
}

export async function loadRulePreferences<T extends Record<string, unknown>>(gameId: string): Promise<Partial<T> | null> {
  return kvGet<Partial<T>>(`rules:${gameId}`);
}

export async function saveRulePreferences<T extends Record<string, unknown>>(gameId: string, prefs: T): Promise<void> {
  await kvSet(`rules:${gameId}`, prefs);
}

export async function loadStats(): Promise<LocalStats> {
  const saved = await kvGet<Partial<LocalStats>>('stats');
  return { ...DEFAULT_STATS, ...(saved ?? {}) };
}

export async function saveStats(stats: LocalStats): Promise<void> {
  await kvSet('stats', stats);
}

export async function appendMatchRecord(record: MatchRecord): Promise<void> {
  const clean = plainClone(record);
  const db = await getDb();
  if (db) {
    await db.put('matchHistory', clean);
    const all = await db.getAllFromIndex('matchHistory', 'by-timestamp');
    if (all.length > 50) {
      const excess = all.slice(0, all.length - 50);
      for (const item of excess) {
        await db.delete('matchHistory', item.id);
      }
    }
  } else {
    memoryHistory.set(clean.id, clean);
    if (memoryHistory.size > 50) {
      const sorted = Array.from(memoryHistory.values()).sort((a, b) => a.timestamp - b.timestamp);
      const excess = sorted.slice(0, sorted.length - 50);
      for (const item of excess) {
        memoryHistory.delete(item.id);
      }
    }
  }
}

export async function loadMatchHistory(limit = 20): Promise<MatchRecord[]> {
  const db = await getDb();
  if (db) {
    const all = await db.getAllFromIndex('matchHistory', 'by-timestamp');
    return all.reverse().slice(0, limit);
  }
  return Array.from(memoryHistory.values())
    .sort((a, b) => b.timestamp - a.timestamp)
    .slice(0, limit);
}

export async function saveSessionRecord(session: SessionRecord): Promise<void> {
  const clean = plainClone(session);
  const db = await getDb();
  if (db) {
    await db.put('sessions', clean);
  } else {
    memorySessions.set(clean.key, clean);
  }
  // Keep lightweight backup in sessionStorage/localStorage for fast Web reload recovery
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(`suiju_session_${clean.key}`, JSON.stringify(clean));
    }
  } catch {
    // ignore quota errors
  }
}

export async function loadSessionRecord(key: string): Promise<SessionRecord | null> {
  const db = await getDb();
  if (db) {
    const item = await db.get('sessions', key);
    if (item) return item;
  } else if (memorySessions.has(key)) {
    return memorySessions.get(key) ?? null;
  }
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(`suiju_session_${key}`);
      if (raw) return JSON.parse(raw) as SessionRecord;
    }
  } catch {
    // ignore parse errors
  }
  return null;
}

export async function deleteSessionRecord(key: string): Promise<void> {
  const db = await getDb();
  if (db) {
    await db.delete('sessions', key);
  } else {
    memorySessions.delete(key);
  }
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(`suiju_session_${key}`);
    }
  } catch {
    // ignore
  }
}

export async function saveRecentRoom(room: {
  roomId: string;
  hostAddress: string;
  wsUrl: string;
  inviteToken?: string;
  gameName: string;
  hostNickname: string;
  joinedAt: number;
}): Promise<void> {
  const existing = (await kvGet<Array<typeof room>>('recentRooms')) ?? [];
  const filtered = existing.filter((r) => !(r.roomId === room.roomId && r.hostAddress === room.hostAddress));
  filtered.unshift(room);
  await kvSet('recentRooms', filtered.slice(0, 10));
}

export async function loadRecentRooms() {
  return (
    (await kvGet<
      Array<{
        roomId: string;
        hostAddress: string;
        wsUrl: string;
        inviteToken?: string;
        gameName: string;
        hostNickname: string;
        joinedAt: number;
      }>
    >('recentRooms')) ?? []
  );
}

export async function saveHostRoomSnapshot(record: HostRoomSnapshotRecord): Promise<void> {
  const clean = plainClone(record);
  const db = await getDb();
  if (db) {
    await db.put('roomSnapshots', clean);
  } else {
    memorySnapshots.set(clean.roomId, clean);
  }
}

export async function loadHostRoomSnapshot(roomId: string): Promise<HostRoomSnapshotRecord | null> {
  const db = await getDb();
  if (db) {
    return (await db.get('roomSnapshots', roomId)) ?? null;
  }
  return memorySnapshots.get(roomId) ?? null;
}

export async function deleteHostRoomSnapshot(roomId: string): Promise<void> {
  const db = await getDb();
  if (db) {
    await db.delete('roomSnapshots', roomId);
  } else {
    memorySnapshots.delete(roomId);
  }
}
