import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import {
  Dumbbell,
  Home,
  Moon,
  Newspaper,
  Settings,
  Sun,
  User as UserIcon,
  Utensils,
} from 'lucide-react';
import { auth } from './services/firebase';
import {
  addCheckIn,
  addFoodLog,
  addWorkoutLog,
  deleteFoodLog,
  ensureUserAccount,
  flushOfflineSyncQueue,
  getActiveWorkoutPlan,
  getBodyProfile,
  getCheckIns,
  getDailyBriefing,
  getFoodLogs,
  getHabits,
  getMemories,
  getProgressPhotos,
  getWaterLog,
  getWorkoutLogs,
  saveBodyProfile,
  saveDailyBriefing,
  saveWaterLog,
  saveWorkoutPlan,
  updateHabit,
  updateUserAccount,
} from './services/dataService';
import { getSyncQueue } from './services/offlineDb';
import {
  AppTab,
  BodyProfile,
  BriefingLength,
  CheckInEntry,
  DailyBriefing,
  DigiMemory,
  FoodLog,
  HabitItem,
  MealType,
  ProgressPhoto,
  ScreenContextPayload,
  UserAccount,
  WaterLog,
  WorkoutLog,
  WorkoutPlan,
} from './types';
import { getTodayDateKey } from './utils/nutrition';
import { findSafeExerciseAlternative } from './utils/exercises';
import { useTheme } from './hooks/useTheme';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { DigiChatDrawer } from './components/DigiChatDrawer';
import { LandingPage } from './screens/LandingPage';
import { AuthScreen } from './screens/AuthScreen';
import { OnboardingWizard } from './screens/OnboardingWizard';
import { TodayScreen } from './screens/TodayScreen';
import { BriefingScreen } from './screens/BriefingScreen';
import { FitnessScreen } from './screens/FitnessScreen';
import { FoodScreen } from './screens/FoodScreen';
import { MeScreen } from './screens/MeScreen';

type AppRoute = '/' | '/auth' | '/app';

function parseRoute(pathname: string): AppRoute {
  if (pathname.startsWith('/app')) return '/app';
  if (pathname.startsWith('/auth') || pathname.startsWith('/login') || pathname.startsWith('/signup')) return '/auth';
  return '/';
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(() => parseRoute(window.location.pathname));
  const [authMode, setAuthMode] = useState<'signup' | 'login'>('signup');
  const [authReady, setAuthReady] = useState(false);
  const [fbUser, setFbUser] = useState<User | null>(null);

  const [account, setAccount] = useState<UserAccount | null>(null);
  const [profile, setProfile] = useState<BodyProfile | null>(null);
  const [briefing, setBriefing] = useState<DailyBriefing | null>(null);
  const [workoutPlan, setWorkoutPlan] = useState<WorkoutPlan | null>(null);
  const [workoutLogs, setWorkoutLogs] = useState<WorkoutLog[]>([]);
  const [foodLogs, setFoodLogs] = useState<FoodLog[]>([]);
  const [waterLog, setWaterLog] = useState<WaterLog>({ userId: '', dateKey: getTodayDateKey(), ml: 0, targetMl: 2200 });
  const [habits, setHabits] = useState<HabitItem[]>([]);
  const [checkIns, setCheckIns] = useState<CheckInEntry[]>([]);
  const [photos, setPhotos] = useState<ProgressPhoto[]>([]);
  const [memories, setMemories] = useState<DigiMemory[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState('');

  const [activeTab, setActiveTab] = useState<AppTab>('today');
  const [launchGuidedWorkout, setLaunchGuidedWorkout] = useState(false);
  const [screenContext, setScreenContext] = useState<ScreenContextPayload>({
    currentScreen: 'today',
    selectedItem: null,
  });
  const [externalDigiPrompt, setExternalDigiPrompt] = useState<{ text: string; seq: number } | null>(null);

  const isOnline = useOnlineStatus();
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);
  const { setTheme, toggleTheme } = useTheme('system');

  const navigate = useCallback((next: AppRoute) => {
    window.history.pushState({}, '', next);
    setRoute(next);
  }, []);

  useEffect(() => {
    const onPop = () => setRoute(parseRoute(window.location.pathname));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFbUser(user);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Guard /app route
  useEffect(() => {
    if (!authReady) return;
    if (route === '/app' && !fbUser) {
      setAuthMode('signup');
      navigate('/auth');
    }
  }, [authReady, fbUser, route, navigate]);

  // Load user app data when signed in
  const loadUserWorkspace = useCallback(async (user: User) => {
    setLoadingData(true);
    setDataError('');
    try {
      const acc = await ensureUserAccount(user.uid, user.email || '', user.displayName);
      setAccount(acc);
      if (acc.preferences?.theme) setTheme(acc.preferences.theme);

      if (!acc.onboardingComplete) {
        setLoadingData(false);
        return;
      }

      const todayKey = getTodayDateKey();
      const [prof, wPlan, wLogs, fLogs, hList, cList, pList, mList, bToday] = await Promise.all([
        getBodyProfile(user.uid),
        getActiveWorkoutPlan(user.uid),
        getWorkoutLogs(user.uid, 60),
        getFoodLogs(user.uid),
        getHabits(user.uid),
        getCheckIns(user.uid),
        getProgressPhotos(user.uid),
        getMemories(user.uid),
        getDailyBriefing(user.uid, todayKey),
      ]);
      const water = await getWaterLog(user.uid, todayKey, prof?.waterTargetMl || 2200);

      setProfile(prof);
      setWorkoutPlan(wPlan);
      setWorkoutLogs(wLogs);
      setFoodLogs(fLogs);
      setWaterLog(water);
      setHabits(hList);
      setCheckIns(cList);
      setPhotos(pList);
      setMemories(mList);
      setBriefing(bToday);
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Unable to load your workspace.');
    } finally {
      setLoadingData(false);
    }
  }, [setTheme]);

  useEffect(() => {
    if (fbUser) {
      void loadUserWorkspace(fbUser);
    } else {
      setAccount(null);
      setProfile(null);
    }
  }, [fbUser, loadUserWorkspace]);

  // Sync IndexedDB offline queue on reconnect
  const refreshPendingCount = useCallback(async () => {
    if (!fbUser) return;
    const q = await getSyncQueue(fbUser.uid);
    setPendingSyncCount(q.length);
  }, [fbUser]);

  const handleSyncNow = useCallback(async () => {
    if (!fbUser || !isOnline) return;
    setIsSyncing(true);
    try {
      await flushOfflineSyncQueue(fbUser.uid);
      await refreshPendingCount();
    } finally {
      setIsSyncing(false);
    }
  }, [fbUser, isOnline, refreshPendingCount]);

  useEffect(() => {
    void refreshPendingCount();
    if (isOnline && fbUser) {
      void handleSyncNow();
    }
  }, [isOnline, fbUser, handleSyncNow, refreshPendingCount]);

  // Keep screenContext aligned with active tab
  useEffect(() => {
    setScreenContext((prev) => ({
      currentScreen: activeTab,
      selectedItem: prev.currentScreen === activeTab ? prev.selectedItem : null,
    }));
  }, [activeTab]);

  const todayKey = getTodayDateKey();
  const todayFoodLogs = foodLogs.filter((f) => f.dateKey === todayKey);
  const todayCheckIn = checkIns.find((c) => c.dateKey === todayKey && c.type === 'daily') || null;
  const workoutCaloriesToday = workoutLogs
    .filter((w) => w.dateKey === todayKey && w.caloriesBurned)
    .reduce((s, w) => s + (w.caloriesBurned || 0), 0);

  const handleAddWater = async (ml: number) => {
    if (!fbUser) return;
    const nextMl = Math.max(0, waterLog.ml + ml);
    const updated = { ...waterLog, ml: nextMl };
    setWaterLog(updated);
    await saveWaterLog(fbUser.uid, todayKey, nextMl, waterLog.targetMl || 2200, isOnline);
    void refreshPendingCount();
  };

  const handleToggleHabit = async (habit: HabitItem) => {
    if (!fbUser) return;
    const exists = habit.completedDates.includes(todayKey);
    const nextDates = exists
      ? habit.completedDates.filter((d) => d !== todayKey)
      : [...habit.completedDates, todayKey];
    const nextStreak = exists ? Math.max(0, habit.streak - 1) : habit.streak + 1;
    const updated: HabitItem = { ...habit, completedDates: nextDates, streak: nextStreak };
    setHabits((prev) => prev.map((h) => (h.id === habit.id ? updated : h)));
    await updateHabit(fbUser.uid, updated, isOnline);
    void refreshPendingCount();
  };

  const handleSaveDailyCheckIn = async (patch: { energy?: number; sleep?: number; mood?: number }) => {
    if (!fbUser) return;
    const entry = await addCheckIn(
      fbUser.uid,
      {
        dateKey: todayKey,
        type: 'daily',
        energy: patch.energy ?? todayCheckIn?.energy,
        sleep: patch.sleep ?? todayCheckIn?.sleep,
        mood: patch.mood ?? todayCheckIn?.mood,
      },
      isOnline
    );
    setCheckIns((prev) => [entry, ...prev]);
    void refreshPendingCount();
  };

  const handleUpdatePreferences = async (patch: Partial<UserAccount['preferences']>) => {
    if (!fbUser || !account) return;
    const nextPrefs = { ...account.preferences, ...patch };
    setAccount({ ...account, preferences: nextPrefs });
    if (patch.theme) setTheme(patch.theme);
    await updateUserAccount(fbUser.uid, { preferences: nextPrefs });
  };

  const handleIncrementUsage = async (field: 'briefingCount' | 'photoScanCount' | 'chatCount') => {
    if (!fbUser || !account) return;
    const currentUsage = account.usage?.dateKey === todayKey
      ? account.usage
      : { dateKey: todayKey, briefingCount: 0, photoScanCount: 0, chatCount: 0 };
    const nextUsage = { ...currentUsage, [field]: (currentUsage[field] || 0) + 1 };
    setAccount({ ...account, usage: nextUsage });
    await updateUserAccount(fbUser.uid, { usage: nextUsage });
  };

  const handlePlayBriefingAudio = () => {
    if (!briefing || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const script = [
      briefing.intro,
      ...briefing.sections.map((s) => `${s.topic}. ${s.headline}. ${s.bullets.join('. ')}`),
    ].join(' ');
    const u = new SpeechSynthesisUtterance(script);
    u.rate = account?.preferences.voiceSpeed || 1.0;
    window.speechSynthesis.speak(u);
  };

  // Execute confirmed Digi AI tool calls
  const executeDigiToolAction = async (
    toolName: string,
    args: Record<string, unknown>
  ): Promise<{ summary: string; undo?: () => Promise<void> }> => {
    if (!fbUser || !profile || !account) throw new Error('Account not ready.');

    if (toolName === 'log_water') {
      const ml = Number(args.ml || 250);
      const prevMl = waterLog.ml;
      await handleAddWater(ml);
      return {
        summary: `Added ${ml} ml water`,
        undo: async () => {
          setWaterLog((w) => ({ ...w, ml: prevMl }));
          await saveWaterLog(fbUser.uid, todayKey, prevMl, waterLog.targetMl, isOnline);
        },
      };
    }

    if (toolName === 'log_food') {
      const saved = await addFoodLog(
        fbUser.uid,
        {
          dateKey: todayKey,
          mealType: (args.mealType as MealType) || 'snack',
          items: [
            {
              name: String(args.name || 'Meal'),
              portion: '1 serving',
              grams: 150,
              calories: Number(args.calories || 300),
              protein_g: Number(args.protein_g || 15),
              carbs_g: Number(args.carbs_g || 30),
              fat_g: Number(args.fat_g || 10),
              confidence: 0.9,
            },
          ],
          totalCalories: Number(args.calories || 300),
          proteinG: Number(args.protein_g || 15),
          carbsG: Number(args.carbs_g || 30),
          fatG: Number(args.fat_g || 10),
          source: 'chat',
        },
        isOnline
      );
      setFoodLogs((prev) => [saved, ...prev]);
      return {
        summary: `Logged ${args.name || 'meal'} (${args.calories || 300} kcal)`,
        undo: async () => {
          if (saved.id) {
            await deleteFoodLog(fbUser.uid, saved.id);
            setFoodLogs((prev) => prev.filter((x) => x.id !== saved.id));
          }
        },
      };
    }

    if (toolName === 'update_habit') {
      const targetName = String(args.habit_name || '').toLowerCase();
      const targetHabit =
        habits.find((h) => h.id === args.habit_id || h.name.toLowerCase().includes(targetName)) || habits[0];
      if (targetHabit) {
        const snapshot = { ...targetHabit };
        await handleToggleHabit(targetHabit);
        return {
          summary: `Updated habit: ${targetHabit.name}`,
          undo: async () => {
            setHabits((prev) => prev.map((h) => (h.id === snapshot.id ? snapshot : h)));
            await updateHabit(fbUser.uid, snapshot, isOnline);
          },
        };
      }
    }

    if (toolName === 'swap_exercise' && workoutPlan) {
      const exId = String(args.exercise_id || '');
      const alt = findSafeExerciseAlternative(exId, profile.injuries, profile.equipment);
      const prevPlan = workoutPlan;
      const nextDays = workoutPlan.days.map((d) => ({
        ...d,
        exercises: d.exercises.map((e) =>
          e.exerciseId === exId || e.name.toLowerCase().includes(exId.toLowerCase())
            ? { ...e, exerciseId: alt.id, name: alt.name, reps: alt.defaultReps, restSec: alt.defaultRestSec }
            : e
        ),
      }));
      const saved = await saveWorkoutPlan(fbUser.uid, { ...workoutPlan, days: nextDays });
      setWorkoutPlan(saved);
      return {
        summary: `Swapped exercise to ${alt.name}`,
        undo: async () => {
          const restored = await saveWorkoutPlan(fbUser.uid, prevPlan);
          setWorkoutPlan(restored);
        },
      };
    }

    if (toolName === 'log_set') {
      const saved = await addWorkoutLog(
        fbUser.uid,
        {
          dateKey: todayKey,
          exerciseId: String(args.exercise_id || 'custom'),
          exerciseName: String(args.exercise_name || args.exercise_id || 'Exercise'),
          reps: Number(args.reps || 10),
          weightKg: Number(args.weight || 0),
          effort: (args.effort as WorkoutLog['effort']) || 'just_right',
        },
        isOnline
      );
      setWorkoutLogs((prev) => [saved, ...prev]);
      return { summary: `Logged ${saved.reps} reps of ${saved.exerciseName}` };
    }

    if (toolName === 'update_goal') {
      const prevProfile = { ...profile };
      const minSafe = profile.sex === 'male' ? 1500 : 1200;
      const nextCalories = args.calorieTarget
        ? Math.max(minSafe, Number(args.calorieTarget))
        : profile.calorieTarget;
      const nextProfile: BodyProfile = {
        ...profile,
        ...(args.goal ? { goal: args.goal as BodyProfile['goal'] } : {}),
        ...(nextCalories && !profile.isUnder18 ? { calorieTarget: nextCalories } : {}),
        ...(args.waterTargetMl ? { waterTargetMl: Number(args.waterTargetMl) } : {}),
      };
      await saveBodyProfile(fbUser.uid, nextProfile);
      setProfile(nextProfile);
      return {
        summary: 'Updated your goals safely',
        undo: async () => {
          await saveBodyProfile(fbUser.uid, prevProfile);
          setProfile(prevProfile);
        },
      };
    }

    if (toolName === 'set_reminder') {
      const time = String(args.time || '08:00');
      await handleUpdatePreferences({ workoutReminderTime: time, notificationsEnabled: true });
      return { summary: `Set daily reminder for ${time}` };
    }

    if (toolName === 'start_workout') {
      setActiveTab('fitness');
      setLaunchGuidedWorkout(true);
      return { summary: 'Opened guided workout mode' };
    }

    if (toolName === 'delete_entry' && args.id) {
      await deleteFoodLog(fbUser.uid, String(args.id));
      setFoodLogs((prev) => prev.filter((f) => f.id !== args.id));
      return { summary: 'Deleted entry' };
    }

    return { summary: `Completed ${toolName.replace(/_/g, ' ')}` };
  };

  // ROUTE 1: PUBLIC LANDING PAGE ("/")
  if (route === '/') {
    return (
      <ErrorBoundary>
        <LandingPage
          isLoggedIn={!!fbUser}
          onStartFree={() => {
            setAuthMode('signup');
            navigate('/auth');
          }}
          onLogin={() => {
            setAuthMode('login');
            navigate('/auth');
          }}
          onGoToApp={() => navigate('/app')}
          onToggleTheme={toggleTheme}
        />
      </ErrorBoundary>
    );
  }

  // ROUTE 2: AUTHENTICATION ("/auth")
  if (route === '/auth') {
    return (
      <ErrorBoundary>
        <AuthScreen
          initialMode={authMode}
          onBackToLanding={() => navigate('/')}
          onSuccess={() => navigate('/app')}
        />
      </ErrorBoundary>
    );
  }

  // ROUTE 3: APP ("/app")
  if (!authReady || loadingData) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-6 flex items-center justify-center">
        <div className="max-w-md w-full space-y-4">
          <div className="h-8 w-44 rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
          <div className="h-36 rounded-2xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
          <div className="h-36 rounded-2xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
        </div>
      </div>
    );
  }

  if (dataError) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 text-center space-y-4">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Could not load Ultimate Health</h2>
          <p className="text-xs text-slate-600 dark:text-slate-300">{dataError}</p>
          <button
            type="button"
            onClick={() => fbUser && void loadUserWorkspace(fbUser)}
            className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold min-h-[44px]"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  // First-login 5-step onboarding gate
  if (fbUser && account && (!account.onboardingComplete || !profile)) {
    return (
      <ErrorBoundary>
        <OfflineIndicator
          isOnline={isOnline}
          pendingCount={pendingSyncCount}
          isSyncing={isSyncing}
          onSyncNow={() => void handleSyncNow()}
        />
        <OnboardingWizard
          userId={fbUser.uid}
          userName={account.displayName || 'friend'}
          onComplete={(savedProfile, savedPlan) => {
            setProfile(savedProfile);
            setWorkoutPlan(savedPlan);
            setAccount((prev) => (prev ? { ...prev, onboardingComplete: true } : prev));
            setActiveTab('today');
          }}
        />
      </ErrorBoundary>
    );
  }

  if (!fbUser || !account || !profile) {
    return null;
  }

  const dailySummaryForDigi = {
    caloriesGoal: profile.calorieTarget,
    caloriesEaten: todayFoodLogs.reduce((s, f) => s + f.totalCalories, 0),
    caloriesLeft: Math.max(
      0,
      (profile.calorieTarget || 2000) - todayFoodLogs.reduce((s, f) => s + f.totalCalories, 0)
    ),
    proteinLeft: Math.max(
      0,
      (profile.proteinTarget || 110) - todayFoodLogs.reduce((s, f) => s + f.proteinG, 0)
    ),
    waterMl: waterLog.ml,
    waterTargetMl: waterLog.targetMl,
    habitsDoneToday: habits.filter((h) => h.completedDates.includes(todayKey)).length,
    totalHabits: habits.length,
    todayEnergy: todayCheckIn?.energy,
    todaySleep: todayCheckIn?.sleep,
  };

  const navItems: Array<{ id: AppTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'today', label: 'Today', icon: Home },
    { id: 'briefing', label: 'Briefing', icon: Newspaper },
    { id: 'fitness', label: 'Fitness', icon: Dumbbell },
    { id: 'food', label: 'Food', icon: Utensils },
    { id: 'me', label: 'Me', icon: UserIcon },
  ];

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
        <OfflineIndicator
          isOnline={isOnline}
          pendingCount={pendingSyncCount}
          isSyncing={isSyncing}
          onSyncNow={() => void handleSyncNow()}
        />

        {/* Desktop Left Sidebar */}
        <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 justify-between">
          <div className="space-y-6">
            <div className="flex items-center justify-between px-2">
              <button
                type="button"
                onClick={() => navigate('/')}
                className="text-lg font-extrabold tracking-tight flex items-center gap-2"
              >
                <span className="h-7 w-7 rounded-lg bg-indigo-600 text-white text-[11px] font-bold flex items-center justify-center">
                  UH
                </span>
                Ultimate Health
              </button>
              <button
                type="button"
                onClick={toggleTheme}
                aria-label="Toggle theme"
                className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Sun className="w-4 h-4 hidden dark:block" />
                <Moon className="w-4 h-4 block dark:hidden" />
              </button>
            </div>

            <nav aria-label="App navigation" className="space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setLaunchGuidedWorkout(false);
                      setActiveTab(item.id);
                    }}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-colors min-h-[44px] ${
                      active
                        ? 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {item.label}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-4">
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => setActiveTab('me')}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[40px]"
            >
              <Settings className="w-4 h-4" />
              Settings & Account
            </button>
          </div>
        </aside>

        {/* Main Content Area */}
        <main className="flex-1 md:pl-64 pb-24 md:pb-12">
          {/* Mobile Top Bar */}
          <div className="md:hidden sticky top-0 z-30 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-4 h-14 flex items-center justify-between">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="text-base font-extrabold flex items-center gap-2"
            >
              <span className="h-6 w-6 rounded-lg bg-indigo-600 text-white text-[10px] font-bold flex items-center justify-center">
                UH
              </span>
              Ultimate Health
            </button>
            <div className="flex items-center gap-1.5">
              <PWAInstallButton compact />
              <button
                type="button"
                onClick={toggleTheme}
                aria-label="Toggle theme"
                className="p-2 rounded-xl min-h-[44px] min-w-[44px] flex items-center justify-center"
              >
                <Sun className="w-4 h-4 hidden dark:block" />
                <Moon className="w-4 h-4 block dark:hidden" />
              </button>
            </div>
          </div>

          <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6">
            {activeTab === 'today' && (
              <TodayScreen
                userName={account.displayName || 'friend'}
                profile={profile}
                briefing={briefing}
                workoutPlan={workoutPlan}
                foodLogs={todayFoodLogs}
                waterLog={waterLog}
                habits={habits}
                todayCheckIn={todayCheckIn}
                onNavigate={setActiveTab}
                onOpenFoodScanner={() => setActiveTab('food')}
                onStartWorkout={() => {
                  setLaunchGuidedWorkout(true);
                  setActiveTab('fitness');
                }}
                onOpenDigi={(prompt) => {
                  if (prompt) setExternalDigiPrompt({ text: prompt, seq: Date.now() });
                }}
                onAddWater={(ml) => void handleAddWater(ml)}
                onToggleHabit={(h) => void handleToggleHabit(h)}
                onSaveDailyCheckIn={(patch) => void handleSaveDailyCheckIn(patch)}
                onPlayBriefingAudio={handlePlayBriefingAudio}
              />
            )}

            {activeTab === 'briefing' && (
              <BriefingScreen
                userId={fbUser.uid}
                profile={profile}
                briefing={briefing}
                topics={account.preferences.briefingTopics || ['Technology', 'Health & Science', 'World News']}
                length={account.preferences.briefingLength || '2min'}
                workoutPlan={workoutPlan}
                foodLogs={todayFoodLogs}
                onBriefingUpdated={setBriefing}
                onUpdateTopicsAndLength={(topics, length: BriefingLength) =>
                  void handleUpdatePreferences({ briefingTopics: topics, briefingLength: length })
                }
                onIncrementUsage={() => void handleIncrementUsage('briefingCount')}
                onSelectArticleForDigi={(sec) => {
                  setScreenContext({
                    currentScreen: 'briefing',
                    selectedItem: `${sec.headline} (${sec.sourceName})`,
                  });
                  setExternalDigiPrompt({
                    text: `Explain this briefing story simply: "${sec.headline}"`,
                    seq: Date.now(),
                  });
                }}
              />
            )}

            {activeTab === 'fitness' && (
              <FitnessScreen
                userId={fbUser.uid}
                profile={profile}
                workoutPlan={workoutPlan}
                workoutLogs={workoutLogs}
                checkIns={checkIns}
                photos={photos}
                foodLogs={todayFoodLogs}
                habits={habits}
                isOnline={isOnline}
                initialLaunchGuided={launchGuidedWorkout}
                onPlanUpdated={setWorkoutPlan}
                onProfileUpdated={setProfile}
                onWorkoutLogAdded={(log) => setWorkoutLogs((prev) => [log, ...prev])}
                onCheckInAdded={(c) => setCheckIns((prev) => [c, ...prev])}
                onPhotosChanged={setPhotos}
                onGuidedStateChange={(active, exName) => {
                  setScreenContext({
                    currentScreen: active ? 'workout_mode' : 'fitness',
                    selectedItem: exName || null,
                  });
                }}
              />
            )}

            {activeTab === 'food' && (
              <FoodScreen
                userId={fbUser.uid}
                profile={profile}
                foodLogs={todayFoodLogs}
                allFoodLogs={foodLogs}
                waterLog={waterLog}
                addBackWorkoutCalories={account.preferences.addBackWorkoutCalories}
                workoutCaloriesToday={workoutCaloriesToday}
                isOnline={isOnline}
                onFoodAdded={(f) => setFoodLogs((prev) => [f, ...prev])}
                onFoodDeleted={(id) => setFoodLogs((prev) => prev.filter((x) => x.id !== id))}
                onAddWater={(ml) => void handleAddWater(ml)}
                onToggleAddBackCalories={() =>
                  void handleUpdatePreferences({
                    addBackWorkoutCalories: !account.preferences.addBackWorkoutCalories,
                  })
                }
                onIncrementPhotoScan={() => void handleIncrementUsage('photoScanCount')}
                onSelectFoodForDigi={(summary) => {
                  setScreenContext({ currentScreen: 'food', selectedItem: summary });
                  setExternalDigiPrompt({ text: `Check this meal: ${summary}`, seq: Date.now() });
                }}
              />
            )}

            {activeTab === 'me' && (
              <MeScreen
                account={account}
                profile={profile}
                habits={habits}
                memories={memories}
                workoutLogs={workoutLogs}
                foodLogs={foodLogs}
                isOnline={isOnline}
                onHabitsChanged={setHabits}
                onToggleHabit={(h) => void handleToggleHabit(h)}
                onMemoriesChanged={setMemories}
                onUpdatePreferences={(patch) => void handleUpdatePreferences(patch)}
                onLogout={async () => {
                  await signOut(auth);
                  navigate('/');
                }}
                onAccountDeleted={async () => {
                  try {
                    await auth.currentUser?.delete();
                  } catch {
                    // Fallback to signOut if recent login is required for Auth user deletion
                  }
                  await signOut(auth);
                  navigate('/');
                }}
              />
            )}
          </div>
        </main>

        {/* Mobile Bottom Tab Bar */}
        <nav
          aria-label="Mobile tabs"
          className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-5 h-16 pb-safe"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setLaunchGuidedWorkout(false);
                  setActiveTab(item.id);
                }}
                className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] ${
                  active ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-semibold">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Always-On AI Chatbot "Digi" (behind login only!) */}
        <DigiChatDrawer
          account={account}
          profile={profile}
          memories={memories}
          screenContext={screenContext}
          dailySummary={dailySummaryForDigi}
          isOnline={isOnline}
          externalPrompt={externalDigiPrompt}
          onExecuteToolAction={executeDigiToolAction}
          onIncrementChatUsage={() => void handleIncrementUsage('chatCount')}
          onUpdatePreferences={(patch) => void handleUpdatePreferences(patch)}
          onMemoryAdded={(mem) => setMemories((prev) => [mem, ...prev])}
        />
      </div>
    </ErrorBoundary>
  );
}
