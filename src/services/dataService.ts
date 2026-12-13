import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  BodyProfile,
  ChatMessage,
  ChatSession,
  CheckInEntry,
  DailyBriefing,
  DigiMemory,
  FoodLog,
  HabitItem,
  ProgressPhoto,
  UserAccount,
  UserPreferences,
  WaterLog,
  WorkoutLog,
  WorkoutPlan,
} from '../types';
import { getTodayDateKey } from '../utils/nutrition';
import {
  enqueueSyncItem,
  getOfflineCache,
  getSyncQueue,
  removeSyncItem,
  setOfflineCache,
} from './offlineDb';

export const DEFAULT_PREFERENCES: UserPreferences = {
  theme: 'system',
  units: 'metric',
  language: 'English',
  notificationsEnabled: true,
  proactiveCoaching: true,
  voiceReplies: false,
  voiceSpeed: 1.0,
  quietHoursStart: '22:00',
  quietHoursEnd: '07:00',
  workoutReminderTime: '08:00',
  addBackWorkoutCalories: false,
  briefingTopics: ['Technology', 'Health & Science', 'World News'],
  briefingLength: '2min',
};

export function makeSafeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function isPlainObject(val: unknown): val is Record<string, unknown> {
  if (typeof val !== 'object' || val === null) return false;
  const proto = Object.getPrototypeOf(val);
  return proto === Object.prototype || proto === null;
}

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (isPlainObject(value)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

function isFirestoreOfflineError(error: unknown): boolean {
  const code = typeof error === 'object' && error !== null ? (error as { code?: string }).code : '';
  const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  if (code === 'permission-denied' || msg.includes('missing or insufficient permissions')) {
    return false;
  }
  return (
    code === 'unavailable' ||
    msg.includes('client is offline') ||
    msg.includes('could not reach cloud firestore backend') ||
    msg.includes('failed to get document because the client is offline')
  );
}

export async function ensureUserAccount(
  uid: string,
  email: string,
  displayName?: string | null
): Promise<UserAccount> {
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    const snap = await getDoc(ref);
    const todayKey = getTodayDateKey();

    if (snap.exists()) {
      const data = snap.data() as UserAccount;
      const usage =
        data.usage?.dateKey === todayKey
          ? data.usage
          : { dateKey: todayKey, briefingCount: 0, photoScanCount: 0, chatCount: 0 };
      if (data.usage?.dateKey !== todayKey) {
        await updateDoc(ref, { usage, updatedAt: serverTimestamp() });
      }
      const account: UserAccount = {
        ...data,
        usage,
        preferences: { ...DEFAULT_PREFERENCES, ...(data.preferences || {}) },
      };
      await setOfflineCache(`user_${uid}`, account);
      return account;
    }

    const newAccount: UserAccount = {
      uid,
      email: email || 'user@ultimatehealth.app',
      displayName: displayName || email?.split('@')[0] || 'Friend',
      plan: 'free',
      onboardingComplete: false,
      usage: {
        dateKey: todayKey,
        briefingCount: 0,
        photoScanCount: 0,
        chatCount: 0,
      },
      preferences: DEFAULT_PREFERENCES,
    };

    await setDoc(ref, stripUndefined({
      ...newAccount,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }));
    await setOfflineCache(`user_${uid}`, newAccount);
    return newAccount;
  } catch (error) {
    const cached = await getOfflineCache<UserAccount>(`user_${uid}`);
    if (cached) return cached;
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserAccount(
  uid: string,
  updates: Partial<Pick<UserAccount, 'displayName' | 'plan' | 'onboardingComplete' | 'usage' | 'preferences'>>
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), stripUndefined({
      ...updates,
      updatedAt: serverTimestamp(),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function getBodyProfile(uid: string): Promise<BodyProfile | null> {
  const path = `users/${uid}/profile/body`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'profile', 'body'));
    if (!snap.exists()) return null;
    const data = snap.data() as BodyProfile;
    await setOfflineCache(`profile_${uid}`, data);
    return data;
  } catch (error) {
    const cached = await getOfflineCache<BodyProfile>(`profile_${uid}`);
    if (cached) return cached;
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveBodyProfile(uid: string, profile: BodyProfile): Promise<void> {
  const path = `users/${uid}/profile/body`;
  try {
    const ref = doc(db, 'users', uid, 'profile', 'body');
    const existing = await getDoc(ref);
    const { updatedAt: _oldUpdated, ...cleanProfile } = profile;
    const payload = stripUndefined({
      ...cleanProfile,
      userId: uid,
      updatedAt: serverTimestamp(),
    });
    if (existing.exists()) {
      const { userId: _omit, ...updatable } = payload;
      await updateDoc(ref, updatable);
    } else {
      await setDoc(ref, payload);
    }
    await setOfflineCache(`profile_${uid}`, profile);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function getActiveWorkoutPlan(uid: string): Promise<WorkoutPlan | null> {
  const path = `users/${uid}/workouts`;
  try {
    const q = query(collection(db, 'users', uid, 'workouts'), orderBy('createdAt', 'desc'), limit(1));
    const snap = await getDocs(q);
    if (snap.empty) return null;
    const d = snap.docs[0];
    const plan = { id: d.id, ...(d.data() as WorkoutPlan) };
    await setOfflineCache(`workout_plan_${uid}`, plan);
    return plan;
  } catch (error) {
    const cached = await getOfflineCache<WorkoutPlan>(`workout_plan_${uid}`);
    if (cached) return cached;
    if (isFirestoreOfflineError(error)) return null;
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveWorkoutPlan(uid: string, plan: Omit<WorkoutPlan, 'userId'>): Promise<WorkoutPlan> {
  const planId = plan.id || makeSafeId('plan');
  const path = `users/${uid}/workouts/${planId}`;
  try {
    const ref = doc(db, 'users', uid, 'workouts', planId);
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, stripUndefined({
        title: plan.title,
        whyChosen: plan.whyChosen,
        weekNumber: plan.weekNumber,
        deloadWeek: !!plan.deloadWeek,
        adaptationNote: plan.adaptationNote || '',
        days: plan.days,
        updatedAt: serverTimestamp(),
      }));
    } else {
      await setDoc(ref, stripUndefined({
        userId: uid,
        title: plan.title,
        whyChosen: plan.whyChosen,
        weekNumber: plan.weekNumber,
        deloadWeek: !!plan.deloadWeek,
        adaptationNote: plan.adaptationNote || '',
        days: plan.days,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }));
    }
    const saved = { ...plan, id: planId, userId: uid };
    await setOfflineCache(`workout_plan_${uid}`, saved);
    return saved;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function getWorkoutLogs(uid: string, maxCount = 60): Promise<WorkoutLog[]> {
  const path = `users/${uid}/workoutLogs`;
  try {
    const q = query(collection(db, 'users', uid, 'workoutLogs'), orderBy('createdAt', 'desc'), limit(maxCount));
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as WorkoutLog) }));
    await setOfflineCache(`workout_logs_${uid}`, list);
    return list;
  } catch (error) {
    const cached = await getOfflineCache<WorkoutLog[]>(`workout_logs_${uid}`);
    if (cached) return cached;
    if (isFirestoreOfflineError(error)) return [];
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addWorkoutLog(
  uid: string,
  entry: Omit<WorkoutLog, 'id' | 'userId' | 'createdAt'>,
  isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true
): Promise<WorkoutLog> {
  const logId = makeSafeId('wlog');
  const fullLocal: WorkoutLog = { id: logId, userId: uid, ...entry };

  const existingCache = (await getOfflineCache<WorkoutLog[]>(`workout_logs_${uid}`)) || [];
  await setOfflineCache(`workout_logs_${uid}`, [fullLocal, ...existingCache].slice(0, 80));

  if (!isOnline) {
    await enqueueSyncItem(uid, 'workout_log', { logId, entry });
    return fullLocal;
  }

  const path = `users/${uid}/workoutLogs/${logId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'workoutLogs', logId), stripUndefined({
      ...entry,
      userId: uid,
      createdAt: serverTimestamp(),
    }));
    return fullLocal;
  } catch (error) {
    if (!navigator.onLine) {
      await enqueueSyncItem(uid, 'workout_log', { logId, entry });
      return fullLocal;
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function getFoodLogs(uid: string, dateKey?: string): Promise<FoodLog[]> {
  const path = `users/${uid}/foodLogs`;
  try {
    const q = dateKey
      ? query(collection(db, 'users', uid, 'foodLogs'), where('dateKey', '==', dateKey), limit(50))
      : query(collection(db, 'users', uid, 'foodLogs'), orderBy('createdAt', 'desc'), limit(60));
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as FoodLog) }));
    await setOfflineCache(`food_logs_${uid}_${dateKey || 'all'}`, list);
    return list;
  } catch (error) {
    const cached = await getOfflineCache<FoodLog[]>(`food_logs_${uid}_${dateKey || 'all'}`);
    if (cached) return cached;
    if (isFirestoreOfflineError(error)) return [];
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addFoodLog(
  uid: string,
  entry: Omit<FoodLog, 'id' | 'userId' | 'createdAt'>,
  isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true
): Promise<FoodLog> {
  const logId = makeSafeId('flog');
  const localItem: FoodLog = { id: logId, userId: uid, ...entry };
  const cacheKey = `food_logs_${uid}_${entry.dateKey}`;
  const prev = (await getOfflineCache<FoodLog[]>(cacheKey)) || [];
  await setOfflineCache(cacheKey, [localItem, ...prev]);

  if (!isOnline) {
    await enqueueSyncItem(uid, 'food_log', { logId, entry });
    return localItem;
  }

  const path = `users/${uid}/foodLogs/${logId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'foodLogs', logId), stripUndefined({
      ...entry,
      userId: uid,
      createdAt: serverTimestamp(),
    }));
    return localItem;
  } catch (error) {
    if (!navigator.onLine) {
      await enqueueSyncItem(uid, 'food_log', { logId, entry });
      return localItem;
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteFoodLog(uid: string, logId: string): Promise<void> {
  const path = `users/${uid}/foodLogs/${logId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'foodLogs', logId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function getWaterLog(uid: string, dateKey: string, defaultTargetMl = 2200): Promise<WaterLog> {
  const path = `users/${uid}/waterLogs/${dateKey}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'waterLogs', dateKey));
    if (snap.exists()) {
      const data = snap.data() as WaterLog;
      await setOfflineCache(`water_${uid}_${dateKey}`, data);
      return data;
    }
    return { userId: uid, dateKey, ml: 0, targetMl: defaultTargetMl };
  } catch (error) {
    const cached = await getOfflineCache<WaterLog>(`water_${uid}_${dateKey}`);
    if (cached) return cached;
    if (isFirestoreOfflineError(error)) return { userId: uid, dateKey, ml: 0, targetMl: defaultTargetMl };
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveWaterLog(
  uid: string,
  dateKey: string,
  ml: number,
  targetMl: number,
  isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true
): Promise<WaterLog> {
  const safeMl = Math.max(0, Math.min(15000, ml));
  const local: WaterLog = { userId: uid, dateKey, ml: safeMl, targetMl };
  await setOfflineCache(`water_${uid}_${dateKey}`, local);

  if (!isOnline) {
    await enqueueSyncItem(uid, 'water_log', { dateKey, ml: safeMl, targetMl });
    return local;
  }

  const path = `users/${uid}/waterLogs/${dateKey}`;
  try {
    const ref = doc(db, 'users', uid, 'waterLogs', dateKey);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, { ml: safeMl, targetMl, updatedAt: serverTimestamp() });
    } else {
      await setDoc(ref, { userId: uid, dateKey, ml: safeMl, targetMl, updatedAt: serverTimestamp() });
    }
    return local;
  } catch (error) {
    if (!navigator.onLine) {
      await enqueueSyncItem(uid, 'water_log', { dateKey, ml: safeMl, targetMl });
      return local;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function getHabits(uid: string): Promise<HabitItem[]> {
  const path = `users/${uid}/habits`;
  try {
    const q = query(collection(db, 'users', uid, 'habits'), limit(30));
    const snap = await getDocs(q);
    if (snap.empty) {
      const starter: HabitItem[] = [
        {
          id: 'habit_water',
          userId: uid,
          name: 'Hydrate throughout the day',
          category: 'Health',
          target: 1,
          unit: 'goal',
          streak: 0,
          completedDates: [],
          paused: false,
        },
        {
          id: 'habit_steps',
          userId: uid,
          name: 'Walk or move 8,000+ steps',
          category: 'Movement',
          target: 8000,
          unit: 'steps',
          streak: 0,
          completedDates: [],
          paused: false,
        },
        {
          id: 'habit_stretch',
          userId: uid,
          name: '5-minute stretch break',
          category: 'Mobility',
          target: 5,
          unit: 'min',
          streak: 0,
          completedDates: [],
          paused: false,
        },
        {
          id: 'habit_sleep',
          userId: uid,
          name: 'Wind down before bed',
          category: 'Sleep',
          target: 7,
          unit: 'hours',
          streak: 0,
          completedDates: [],
          paused: false,
        },
        {
          id: 'habit_reading',
          userId: uid,
          name: 'Read 2-minute briefing',
          category: 'Mind',
          target: 1,
          unit: 'session',
          streak: 0,
          completedDates: [],
          paused: false,
        },
      ];
      for (const h of starter) {
        const { id: habitDocId, ...habitBody } = h;
        await setDoc(doc(db, 'users', uid, 'habits', habitDocId), stripUndefined({
          ...habitBody,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }));
      }
      await setOfflineCache(`habits_${uid}`, starter);
      return starter;
    }
    const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<HabitItem, 'id'>) }));
    await setOfflineCache(`habits_${uid}`, list);
    return list;
  } catch (error) {
    const cached = await getOfflineCache<HabitItem[]>(`habits_${uid}`);
    if (cached) return cached;
    if (isFirestoreOfflineError(error)) return [];
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createHabit(
  uid: string,
  habit: { name: string; category?: string; target: number; unit: string; reminderTime?: string }
): Promise<HabitItem> {
  const id = makeSafeId('habit');
  const item: HabitItem = {
    id,
    userId: uid,
    name: habit.name.slice(0, 100),
    category: habit.category || 'Custom',
    target: habit.target,
    unit: habit.unit,
    streak: 0,
    completedDates: [],
    reminderTime: habit.reminderTime || '',
    paused: false,
  };
  const path = `users/${uid}/habits/${id}`;
  try {
    const { id: _omitId, ...habitBody } = item;
    await setDoc(doc(db, 'users', uid, 'habits', id), stripUndefined({
      ...habitBody,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }));
    return item;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateHabit(
  uid: string,
  habit: HabitItem,
  isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true
): Promise<void> {
  const cached = (await getOfflineCache<HabitItem[]>(`habits_${uid}`)) || [];
  const nextCache = cached.map((h) => (h.id === habit.id ? habit : h));
  await setOfflineCache(`habits_${uid}`, nextCache);

  if (!isOnline) {
    await enqueueSyncItem(uid, 'habit_toggle', { habit });
    return;
  }

  const path = `users/${uid}/habits/${habit.id}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'habits', habit.id), {
      name: habit.name,
      category: habit.category || 'Custom',
      target: habit.target,
      unit: habit.unit,
      streak: habit.streak,
      completedDates: habit.completedDates.slice(-366),
      reminderTime: habit.reminderTime || '',
      paused: habit.paused,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (!navigator.onLine) {
      await enqueueSyncItem(uid, 'habit_toggle', { habit });
      return;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteHabit(uid: string, habitId: string): Promise<void> {
  const path = `users/${uid}/habits/${habitId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'habits', habitId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function getCheckIns(uid: string): Promise<CheckInEntry[]> {
  const path = `users/${uid}/checkIns`;
  try {
    const q = query(collection(db, 'users', uid, 'checkIns'), orderBy('createdAt', 'desc'), limit(40));
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as CheckInEntry) }));
    await setOfflineCache(`checkins_${uid}`, list);
    return list;
  } catch (error) {
    const cached = await getOfflineCache<CheckInEntry[]>(`checkins_${uid}`);
    if (cached) return cached;
    if (isFirestoreOfflineError(error)) return [];
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addCheckIn(
  uid: string,
  entry: Omit<CheckInEntry, 'id' | 'userId' | 'createdAt'>,
  isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true
): Promise<CheckInEntry> {
  const id = makeSafeId('chk');
  const local: CheckInEntry = { id, userId: uid, ...entry };
  const prev = (await getOfflineCache<CheckInEntry[]>(`checkins_${uid}`)) || [];
  await setOfflineCache(`checkins_${uid}`, [local, ...prev]);

  if (!isOnline) {
    await enqueueSyncItem(uid, 'checkin_log', { id, entry });
    return local;
  }

  const path = `users/${uid}/checkIns/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'checkIns', id), stripUndefined({
      ...entry,
      userId: uid,
      createdAt: serverTimestamp(),
    }));
    return local;
  } catch (error) {
    if (!navigator.onLine) {
      await enqueueSyncItem(uid, 'checkin_log', { id, entry });
      return local;
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function getProgressPhotos(uid: string): Promise<ProgressPhoto[]> {
  const path = `users/${uid}/progressPhotos`;
  try {
    const q = query(collection(db, 'users', uid, 'progressPhotos'), orderBy('createdAt', 'desc'), limit(24));
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ProgressPhoto, 'id'>) }));
    await setOfflineCache(`photos_${uid}`, list);
    return list;
  } catch (error) {
    const cached = await getOfflineCache<ProgressPhoto[]>(`photos_${uid}`);
    if (cached) return cached;
    if (isFirestoreOfflineError(error)) return [];
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveProgressPhoto(
  uid: string,
  photo: Omit<ProgressPhoto, 'id' | 'userId' | 'createdAt'>
): Promise<ProgressPhoto> {
  const id = makeSafeId('photo');
  const path = `users/${uid}/progressPhotos/${id}`;
  try {
    const item: ProgressPhoto = { id, userId: uid, ...photo };
    await setDoc(doc(db, 'users', uid, 'progressPhotos', id), stripUndefined({
      ...photo,
      userId: uid,
      createdAt: serverTimestamp(),
    }));
    return item;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteProgressPhoto(uid: string, photoId: string): Promise<void> {
  const path = `users/${uid}/progressPhotos/${photoId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'progressPhotos', photoId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteAllProgressPhotos(uid: string): Promise<void> {
  const photos = await getProgressPhotos(uid);
  for (const p of photos) {
    await deleteProgressPhoto(uid, p.id);
  }
}

export async function getDailyBriefing(uid: string, dateKey: string): Promise<DailyBriefing | null> {
  const path = `users/${uid}/briefings/${dateKey}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'briefings', dateKey));
    if (!snap.exists()) return null;
    const data = snap.data() as DailyBriefing;
    await setOfflineCache(`briefing_${uid}_${dateKey}`, data);
    return data;
  } catch (error) {
    const cached = await getOfflineCache<DailyBriefing>(`briefing_${uid}_${dateKey}`);
    if (cached) return cached;
    if (isFirestoreOfflineError(error)) return null;
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveDailyBriefing(uid: string, briefing: DailyBriefing): Promise<void> {
  const path = `users/${uid}/briefings/${briefing.dateKey}`;
  try {
    const ref = doc(db, 'users', uid, 'briefings', briefing.dateKey);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, stripUndefined({
        length: briefing.length,
        topics: briefing.topics,
        intro: briefing.intro,
        sections: briefing.sections,
        sources: briefing.sources,
        motivationalNote: briefing.motivationalNote || '',
        savedArticleIds: briefing.savedArticleIds || [],
        highlightedIds: briefing.highlightedIds || [],
      }));
    } else {
      const { createdAt: _omitCreated, ...rest } = briefing;
      await setDoc(ref, stripUndefined({
        ...rest,
        userId: uid,
        createdAt: serverTimestamp(),
      }));
    }
    await setOfflineCache(`briefing_${uid}_${briefing.dateKey}`, briefing);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// Digi Chat Sessions & Messages
export async function getChatSessions(uid: string): Promise<ChatSession[]> {
  const path = `users/${uid}/chats`;
  try {
    const q = query(collection(db, 'users', uid, 'chats'), orderBy('updatedAt', 'desc'), limit(30));
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ChatSession, 'id'>) }));
    await setOfflineCache(`chats_${uid}`, list);
    return list;
  } catch (error) {
    const cached = await getOfflineCache<ChatSession[]>(`chats_${uid}`);
    if (cached) return cached;
    if (isFirestoreOfflineError(error)) return [];
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createChatSession(uid: string, title = 'New conversation'): Promise<ChatSession> {
  const id = makeSafeId('chat');
  const session: ChatSession = { id, userId: uid, title, lastMessagePreview: '' };
  const path = `users/${uid}/chats/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'chats', id), {
      userId: uid,
      title,
      lastMessagePreview: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return session;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function renameChatSession(uid: string, chatId: string, title: string): Promise<void> {
  const path = `users/${uid}/chats/${chatId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'chats', chatId), {
      title: title.slice(0, 120),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteChatSession(uid: string, chatId: string): Promise<void> {
  const path = `users/${uid}/chats/${chatId}`;
  try {
    const msgs = await getChatMessages(uid, chatId);
    for (const m of msgs) {
      await deleteDoc(doc(db, 'users', uid, 'chats', chatId, 'messages', m.id));
    }
    await deleteDoc(doc(db, 'users', uid, 'chats', chatId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function getChatMessages(uid: string, chatId: string): Promise<ChatMessage[]> {
  const path = `users/${uid}/chats/${chatId}/messages`;
  try {
    const q = query(
      collection(db, 'users', uid, 'chats', chatId, 'messages'),
      orderBy('createdAt', 'asc'),
      limit(60)
    );
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ChatMessage, 'id'>) }));
    await setOfflineCache(`chat_msgs_${uid}_${chatId}`, list);
    return list;
  } catch (error) {
    const cached = await getOfflineCache<ChatMessage[]>(`chat_msgs_${uid}_${chatId}`);
    if (cached) return cached;
    if (isFirestoreOfflineError(error)) return [];
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveChatMessage(uid: string, msg: ChatMessage): Promise<void> {
  const path = `users/${uid}/chats/${msg.chatId}/messages/${msg.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'chats', msg.chatId, 'messages', msg.id), {
      userId: uid,
      chatId: msg.chatId,
      role: msg.role,
      content: msg.content.slice(0, 8000),
      screenContext: msg.screenContext || 'today',
      cards: msg.cards || [],
      sources: msg.sources || [],
      createdAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'users', uid, 'chats', msg.chatId), {
      lastMessagePreview: msg.content.slice(0, 140),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateChatMessageFeedback(
  uid: string,
  chatId: string,
  messageId: string,
  feedback: string
): Promise<void> {
  const path = `users/${uid}/chats/${chatId}/messages/${messageId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'chats', chatId, 'messages', messageId), {
      feedback: feedback.slice(0, 400),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// Digi Long-Term Memory
export async function getMemories(uid: string): Promise<DigiMemory[]> {
  const path = `users/${uid}/memories`;
  try {
    const q = query(collection(db, 'users', uid, 'memories'), limit(50));
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DigiMemory, 'id'>) }));
    await setOfflineCache(`memories_${uid}`, list);
    return list;
  } catch (error) {
    const cached = await getOfflineCache<DigiMemory[]>(`memories_${uid}`);
    if (cached) return cached;
    if (isFirestoreOfflineError(error)) return [];
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function upsertMemory(
  uid: string,
  memory: { id?: string; key: string; value: string; category: string }
): Promise<DigiMemory> {
  const id = memory.id || makeSafeId('mem');
  const path = `users/${uid}/memories/${id}`;
  try {
    const ref = doc(db, 'users', uid, 'memories', id);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        key: memory.key.slice(0, 80),
        value: memory.value.slice(0, 400),
        category: memory.category.slice(0, 40),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        userId: uid,
        key: memory.key.slice(0, 80),
        value: memory.value.slice(0, 400),
        category: memory.category.slice(0, 40),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return { id, userId: uid, key: memory.key, value: memory.value, category: memory.category };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteMemory(uid: string, memoryId: string): Promise<void> {
  const path = `users/${uid}/memories/${memoryId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'memories', memoryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteAllChatsAndMemories(uid: string): Promise<void> {
  const chats = await getChatSessions(uid);
  for (const c of chats) {
    await deleteChatSession(uid, c.id);
  }
  const memories = await getMemories(uid);
  for (const m of memories) {
    await deleteMemory(uid, m.id);
  }
}

export async function submitFeedback(
  message: string,
  category: string,
  rating: string,
  userId?: string
): Promise<void> {
  const id = makeSafeId('fb');
  const path = `feedback/${id}`;
  try {
    await setDoc(doc(db, 'feedback', id), {
      ...(userId ? { userId } : {}),
      category: category.slice(0, 60),
      rating: rating.slice(0, 20),
      message: message.slice(0, 1000),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function exportAllUserData(uid: string): Promise<Record<string, unknown>> {
  const [accountSnap, profile, workoutPlan, workoutLogs, foodLogs, habits, checkIns, memories] =
    await Promise.all([
      getDoc(doc(db, 'users', uid)),
      getBodyProfile(uid),
      getActiveWorkoutPlan(uid),
      getWorkoutLogs(uid, 200),
      getFoodLogs(uid),
      getHabits(uid),
      getCheckIns(uid),
      getMemories(uid),
    ]);
  return {
    exportedAt: new Date().toISOString(),
    account: accountSnap.exists() ? accountSnap.data() : null,
    profile,
    workoutPlan,
    workoutLogs,
    foodLogs,
    habits,
    checkIns,
    memories,
  };
}

export async function deleteAllUserData(uid: string): Promise<void> {
  await deleteAllProgressPhotos(uid);
  await deleteAllChatsAndMemories(uid);
  const subcollections = ['workouts', 'workoutLogs', 'foodLogs', 'waterLogs', 'habits', 'checkIns', 'briefings', 'profile'];
  for (const col of subcollections) {
    const snap = await getDocs(collection(db, 'users', uid, col));
    for (const d of snap.docs) {
      await deleteDoc(d.ref);
    }
  }
  await deleteDoc(doc(db, 'users', uid));
}

// Replay queued offline mutations to Firestore
export async function flushOfflineSyncQueue(uid: string): Promise<number> {
  if (!navigator.onLine) return 0;
  const items = await getSyncQueue(uid);
  let synced = 0;

  for (const item of items) {
    try {
      if (item.type === 'habit_toggle') {
        const habit = item.payload.habit as HabitItem;
        await updateHabit(uid, habit, true);
      } else if (item.type === 'workout_log') {
        const entry = item.payload.entry as Omit<WorkoutLog, 'id' | 'userId' | 'createdAt'>;
        await addWorkoutLog(uid, entry, true);
      } else if (item.type === 'water_log') {
        const { dateKey, ml, targetMl } = item.payload as { dateKey: string; ml: number; targetMl: number };
        await saveWaterLog(uid, dateKey, ml, targetMl, true);
      } else if (item.type === 'food_log') {
        const entry = item.payload.entry as Omit<FoodLog, 'id' | 'userId' | 'createdAt'>;
        await addFoodLog(uid, entry, true);
      } else if (item.type === 'checkin_log') {
        const entry = item.payload.entry as Omit<CheckInEntry, 'id' | 'userId' | 'createdAt'>;
        await addCheckIn(uid, entry, true);
      }
      await removeSyncItem(item.id);
      synced += 1;
    } catch (err) {
      console.warn('Sync item retry deferred:', item.id, err);
    }
  }
  return synced;
}
