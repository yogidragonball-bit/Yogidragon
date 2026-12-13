import { openDB, DBSchema, IDBPDatabase } from 'idb';

export type OfflineQueueType =
  | 'habit_toggle'
  | 'workout_log'
  | 'water_log'
  | 'food_log'
  | 'checkin_log'
  | 'chat_message';

export interface OfflineQueueItem {
  id: string;
  userId: string;
  type: OfflineQueueType;
  payload: Record<string, unknown>;
  createdAt: number;
  retries: number;
}

interface DailyDigestDB extends DBSchema {
  syncQueue: {
    key: string;
    value: OfflineQueueItem;
    indexes: { 'by-user': string; 'by-created': number };
  };
  cache: {
    key: string;
    value: {
      key: string;
      value: unknown;
      updatedAt: number;
    };
  };
}

let dbPromise: Promise<IDBPDatabase<DailyDigestDB>> | null = null;

function getDb() {
  if (!dbPromise) {
    dbPromise = openDB<DailyDigestDB>('dailydigest-offline', 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('syncQueue')) {
          const queueStore = db.createObjectStore('syncQueue', { keyPath: 'id' });
          queueStore.createIndex('by-user', 'userId');
          queueStore.createIndex('by-created', 'createdAt');
        }
        if (!db.objectStoreNames.contains('cache')) {
          db.createObjectStore('cache', { keyPath: 'key' });
        }
      },
    });
  }
  return dbPromise;
}

export async function enqueueSyncItem(
  userId: string,
  type: OfflineQueueType,
  payload: Record<string, unknown>
): Promise<OfflineQueueItem> {
  const db = await getDb();
  const item: OfflineQueueItem = {
    id: `${type}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    userId,
    type,
    payload,
    createdAt: Date.now(),
    retries: 0,
  };
  await db.put('syncQueue', item);
  return item;
}

export async function getSyncQueue(userId?: string): Promise<OfflineQueueItem[]> {
  const db = await getDb();
  const all = await db.getAllFromIndex('syncQueue', 'by-created');
  return userId ? all.filter((i) => i.userId === userId) : all;
}

export async function removeSyncItem(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('syncQueue', id);
}

export async function setOfflineCache<T>(key: string, value: T): Promise<void> {
  try {
    const db = await getDb();
    await db.put('cache', { key, value, updatedAt: Date.now() });
  } catch (err) {
    console.warn('IndexedDB cache write skipped:', err);
  }
}

export async function getOfflineCache<T>(key: string): Promise<T | null> {
  try {
    const db = await getDb();
    const record = await db.get('cache', key);
    return record ? (record.value as T) : null;
  } catch {
    return null;
  }
}

export async function clearOfflineStorage(): Promise<void> {
  try {
    const db = await getDb();
    await db.clear('syncQueue');
    await db.clear('cache');
  } catch (err) {
    console.warn('Failed clearing offline storage:', err);
  }
}
