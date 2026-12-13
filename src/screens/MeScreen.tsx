import React, { useState } from 'react';
import {
  Award,
  CheckCircle2,
  Circle,
  Download,
  LogOut,
  Pause,
  Play,
  Plus,
  Send,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react';
import {
  BodyProfile,
  DigiMemory,
  FoodLog,
  HabitItem,
  UserAccount,
  WorkoutLog,
} from '../types';
import {
  createHabit,
  deleteAllChatsAndMemories,
  deleteAllProgressPhotos,
  deleteAllUserData,
  deleteHabit,
  deleteMemory,
  exportAllUserData,
  submitFeedback,
  updateHabit,
  upsertMemory,
} from '../services/dataService';
import { getTodayDateKey } from '../utils/nutrition';
import { PWAInstallButton } from '../components/PWAInstallButton';

interface MeScreenProps {
  account: UserAccount;
  profile: BodyProfile;
  habits: HabitItem[];
  memories: DigiMemory[];
  workoutLogs: WorkoutLog[];
  foodLogs: FoodLog[];
  isOnline: boolean;
  onHabitsChanged: (habits: HabitItem[]) => void;
  onToggleHabit: (habit: HabitItem) => void;
  onMemoriesChanged: (mems: DigiMemory[]) => void;
  onUpdatePreferences: (patch: Partial<UserAccount['preferences']>) => void;
  onLogout: () => void;
  onAccountDeleted: () => void;
}

const RECIPES = [
  {
    name: '10-Min Greek Yogurt & Berry Crunch',
    calories: 320,
    protein: 24,
    swap: 'Use soy yogurt for dairy-free / vegan.',
    tags: ['Vegetarian', 'Quick'],
  },
  {
    name: 'Herb Lemon Chicken or Tofu Bowl',
    calories: 460,
    protein: 36,
    swap: 'Swap rice for quinoa or extra roasted veggies.',
    tags: ['Halal', 'High-protein'],
  },
  {
    name: 'Warm Lentil & Spinach Skillet',
    calories: 390,
    protein: 21,
    swap: 'Add a poached egg for extra protein if vegetarian.',
    tags: ['Vegan', 'Gluten-free'],
  },
];

export const MeScreen: React.FC<MeScreenProps> = ({
  account,
  profile,
  habits,
  memories,
  workoutLogs,
  foodLogs,
  isOnline,
  onHabitsChanged,
  onToggleHabit,
  onMemoriesChanged,
  onUpdatePreferences,
  onLogout,
  onAccountDeleted,
}) => {
  const [subTab, setSubTab] = useState<'habits' | 'recipes' | 'settings'>('habits');
  const [newHabitName, setNewHabitName] = useState('');
  const [newHabitReminder, setNewHabitReminder] = useState('09:00');
  const [editingMemoryId, setEditingMemoryId] = useState<string | null>(null);
  const [editingMemoryVal, setEditingMemoryVal] = useState('');
  const [feedbackText, setFeedbackText] = useState('');
  const [feedbackSent, setFeedbackSent] = useState(false);
  const [statusBanner, setStatusBanner] = useState('');
  const [confirmDeleteAccount, setConfirmDeleteAccount] = useState(false);

  const todayKey = getTodayDateKey();
  const topStreak = habits.reduce((m, h) => Math.max(m, h.streak || 0), 0);
  const workoutsCompleted = workoutLogs.filter((l) => l.exerciseId === 'session_complete').length;

  const handleAddHabit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newHabitName.trim()) return;
    const created = await createHabit(account.uid, {
      name: newHabitName.trim(),
      target: 1,
      unit: 'check-in',
      reminderTime: newHabitReminder,
    });
    onHabitsChanged([...habits, created]);
    setNewHabitName('');
  };

  const handlePauseToggle = async (h: HabitItem) => {
    const updated = { ...h, paused: !h.paused };
    onHabitsChanged(habits.map((x) => (x.id === h.id ? updated : x)));
    await updateHabit(account.uid, updated, isOnline);
  };

  const handleDeleteHabit = async (id: string) => {
    onHabitsChanged(habits.filter((h) => h.id !== id));
    await deleteHabit(account.uid, id);
  };

  const handleSaveMemoryEdit = async (mem: DigiMemory) => {
    if (!editingMemoryVal.trim()) return;
    const saved = await upsertMemory(account.uid, {
      id: mem.id,
      key: mem.key,
      value: editingMemoryVal.trim(),
      category: mem.category,
    });
    onMemoriesChanged(memories.map((m) => (m.id === mem.id ? saved : m)));
    setEditingMemoryId(null);
  };

  const handleDeleteMemory = async (id: string) => {
    onMemoriesChanged(memories.filter((m) => m.id !== id));
    await deleteMemory(account.uid, id);
  };

  const handleExport = async (format: 'json' | 'csv') => {
    const data = await exportAllUserData(account.uid);
    let content = '';
    let mime = 'application/json';
    let filename = `ultimate-health-export-${todayKey}.json`;
    if (format === 'json') {
      content = JSON.stringify(data, null, 2);
    } else {
      const rows = ['type,date,detail,value'];
      foodLogs.forEach((f) => rows.push(`food,${f.dateKey},"${f.mealType}",${f.totalCalories} kcal`));
      workoutLogs.forEach((w) => rows.push(`workout,${w.dateKey},"${w.exerciseName}",${w.reps} reps`));
      content = rows.join('\n');
      mime = 'text/csv';
      filename = `ultimate-health-export-${todayKey}.csv`;
    }
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    setStatusBanner(`Exported ${filename}`);
  };

  const handleSendFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!feedbackText.trim()) return;
    await submitFeedback(feedbackText.trim(), 'app', 'general', account.uid);
    setFeedbackText('');
    setFeedbackSent(true);
    setTimeout(() => setFeedbackSent(false), 3000);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">Me & Habits</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {account.email} · 100% Free
          </p>
        </div>

        <div className="flex flex-wrap gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
          {([
            { id: 'habits', label: 'Habits & Review' },
            { id: 'recipes', label: 'Recipes' },
            { id: 'settings', label: 'Settings' },
          ] as const).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold min-h-[36px] ${
                subTab === t.id
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {statusBanner && (
        <div className="rounded-xl bg-emerald-600 text-white px-4 py-2.5 text-xs font-semibold">
          {statusBanner}
        </div>
      )}

      {/* HABITS & WEEKLY REVIEW */}
      {subTab === 'habits' && (
        <div className="space-y-5">
          {/* Weekly Review Card */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Weekly Review</h2>
            <div className="grid sm:grid-cols-3 gap-3 text-xs">
              <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 p-3.5">
                <p className="font-bold text-emerald-700 dark:text-emerald-300">What went well</p>
                <p className="mt-1 text-slate-700 dark:text-slate-300">
                  {workoutsCompleted} sessions logged and a {topStreak}-day habit streak.
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 p-3.5">
                <p className="font-bold text-slate-800 dark:text-slate-200">Focus area</p>
                <p className="mt-1 text-slate-600 dark:text-slate-300">
                  Keep hydration steady on busy afternoons.
                </p>
              </div>
              <div className="rounded-xl bg-indigo-50 dark:bg-indigo-950/30 p-3.5">
                <p className="font-bold text-indigo-700 dark:text-indigo-300">One gentle goal</p>
                <p className="mt-1 text-slate-700 dark:text-slate-300">
                  Check off 3 habits before dinner each day this week.
                </p>
              </div>
            </div>
          </div>

          {/* Challenges & Badges */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
            <h2 className="text-base font-bold text-slate-900 dark:text-white mb-3">Challenges & Milestone Badges</h2>
            <div className="grid sm:grid-cols-3 gap-3">
              {[
                { name: '7-Day Water Flow', unlocked: topStreak >= 1, hint: 'Check water habit 7 days' },
                { name: '30-Day Plank Builder', unlocked: workoutsCompleted >= 5, hint: 'Complete 5+ core or full workouts' },
                { name: '10k Steps Week', unlocked: workoutLogs.some((l) => (l.steps || 0) >= 10000), hint: 'Log a 10,000+ step day' },
              ].map((b) => (
                <div
                  key={b.name}
                  className={`rounded-xl border p-3.5 flex items-center gap-3 ${
                    b.unlocked
                      ? 'border-amber-300 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/20'
                      : 'border-slate-200 dark:border-slate-800 opacity-75'
                  }`}
                >
                  <Award className={`w-6 h-6 shrink-0 ${b.unlocked ? 'text-amber-500' : 'text-slate-400'}`} />
                  <div>
                    <p className="text-xs font-bold text-slate-900 dark:text-white">{b.name}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">{b.hint}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Habit Tracker */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Daily Habits</h2>
            <form onSubmit={handleAddHabit} className="flex flex-wrap gap-2">
              <input
                type="text"
                value={newHabitName}
                onChange={(e) => setNewHabitName(e.target.value)}
                placeholder="Add custom habit (e.g. 10 min walk after lunch)"
                className="flex-1 min-w-[200px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2 text-sm min-h-[44px]"
              />
              <input
                type="time"
                value={newHabitReminder}
                onChange={(e) => setNewHabitReminder(e.target.value)}
                aria-label="Reminder time"
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-mono min-h-[44px]"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold min-h-[44px]"
              >
                <Plus className="w-4 h-4" />
                Add habit
              </button>
            </form>

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {habits.map((h) => {
                const done = h.completedDates.includes(todayKey);
                return (
                  <div key={h.id} className="py-3 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => onToggleHabit(h)}
                      className="flex items-center gap-3 text-left flex-1 min-w-0 min-h-[44px]"
                    >
                      {done ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                      ) : (
                        <Circle className="w-5 h-5 text-slate-300 dark:text-slate-600 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <p className={`text-sm font-semibold truncate ${h.paused ? 'text-slate-400' : 'text-slate-900 dark:text-white'}`}>
                          {h.name} {h.paused ? '(Paused)' : ''}
                        </p>
                        <p className="text-xs text-slate-500 font-mono tabular-nums">
                          {h.streak}d gentle streak {h.reminderTime ? `· ${h.reminderTime}` : ''}
                        </p>
                      </div>
                    </button>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void handlePauseToggle(h)}
                        aria-label={h.paused ? 'Resume habit' : 'Pause habit'}
                        className="p-2 rounded-lg text-slate-400 hover:text-indigo-600 min-h-[40px] min-w-[40px] flex items-center justify-center"
                      >
                        {h.paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteHabit(h.id)}
                        aria-label="Delete habit"
                        className="p-2 rounded-lg text-slate-400 hover:text-red-500 min-h-[40px] min-w-[40px] flex items-center justify-center"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* RECIPE FINDER */}
      {subTab === 'recipes' && (
        <div className="grid sm:grid-cols-3 gap-4">
          {RECIPES.map((r) => (
            <div key={r.name} className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-2.5">
              <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 text-xs font-semibold">
                <UtensilsCrossed className="w-4 h-4" />
                <span>{r.tags.join(' · ')}</span>
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">{r.name}</h3>
              {!profile.isUnder18 && (
                <p className="text-xs font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                  ~{r.calories} kcal · {r.protein}g protein
                </p>
              )}
              <p className="text-xs text-slate-500 dark:text-slate-400">
                <strong>Healthy swap:</strong> {r.swap}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* SETTINGS */}
      {subTab === 'settings' && (
        <div className="space-y-5">
          {/* App Preferences */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Preferences & Notifications</h2>
              <PWAInstallButton compact />
            </div>

            <div className="grid sm:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Theme</label>
                <select
                  value={account.preferences.theme}
                  onChange={(e) => onUpdatePreferences({ theme: e.target.value as 'system' | 'light' | 'dark' })}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 min-h-[40px]"
                >
                  <option value="system">System default</option>
                  <option value="light">Light</option>
                  <option value="dark">Dark</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Units</label>
                <select
                  value={account.preferences.units}
                  onChange={(e) => onUpdatePreferences({ units: e.target.value as 'metric' | 'imperial' })}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 min-h-[40px]"
                >
                  <option value="metric">Metric (kg, cm, ml)</option>
                  <option value="imperial">Imperial (lb, ft, oz)</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Language</label>
                <select
                  value={account.preferences.language}
                  onChange={(e) => onUpdatePreferences({ language: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 min-h-[40px]"
                >
                  {['English', 'Spanish', 'French', 'German', 'Hindi', 'Japanese'].map((l) => (
                    <option key={l}>{l}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3 text-xs pt-2 border-t border-slate-100 dark:border-slate-800">
              <label className="flex items-center justify-between p-2 rounded-xl bg-slate-50 dark:bg-slate-800/50 cursor-pointer">
                <span>Daily reminders & notifications</span>
                <input
                  type="checkbox"
                  checked={account.preferences.notificationsEnabled}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    if (checked && 'Notification' in window && Notification.permission === 'default') {
                      void Notification.requestPermission();
                    }
                    onUpdatePreferences({ notificationsEnabled: checked });
                  }}
                />
              </label>
              <label className="flex items-center justify-between p-2 rounded-xl bg-slate-50 dark:bg-slate-800/50 cursor-pointer">
                <span>Digi proactive daily nudge (max 1/day)</span>
                <input
                  type="checkbox"
                  checked={account.preferences.proactiveCoaching}
                  onChange={(e) => onUpdatePreferences({ proactiveCoaching: e.target.checked })}
                />
              </label>
              <div>
                <label className="block font-semibold mb-1">Quiet hours start</label>
                <input
                  type="time"
                  value={account.preferences.quietHoursStart}
                  onChange={(e) => onUpdatePreferences({ quietHoursStart: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Quiet hours end</label>
                <input
                  type="time"
                  value={account.preferences.quietHoursEnd}
                  onChange={(e) => onUpdatePreferences({ quietHoursEnd: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 font-mono"
                />
              </div>
            </div>
          </div>

          {/* What Digi Remembers */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">What Digi remembers</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Saved from your profile and conversations. Edit or delete anytime.
                </p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await deleteAllChatsAndMemories(account.uid);
                  onMemoriesChanged([]);
                  setStatusBanner("Cleared all of Digi's chats and memory.");
                }}
                className="px-3 py-1.5 rounded-xl border border-red-200 dark:border-red-900/50 text-red-600 text-xs font-semibold min-h-[36px]"
              >
                Clear Digi’s memory & chats
              </button>
            </div>

            {memories.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">No saved memory items.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {memories.map((m) => (
                  <div key={m.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div className="flex-1 min-w-0">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">{m.key}: </span>
                      {editingMemoryId === m.id ? (
                        <input
                          type="text"
                          value={editingMemoryVal}
                          onChange={(e) => setEditingMemoryVal(e.target.value)}
                          className="rounded-lg border border-indigo-500 bg-slate-50 dark:bg-slate-800 px-2 py-1 text-xs w-64"
                        />
                      ) : (
                        <span className="text-slate-600 dark:text-slate-300">{m.value}</span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {editingMemoryId === m.id ? (
                        <button
                          type="button"
                          onClick={() => void handleSaveMemoryEdit(m)}
                          className="text-indigo-600 font-semibold"
                        >
                          Save
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingMemoryId(m.id);
                            setEditingMemoryVal(m.value);
                          }}
                          className="text-slate-500 hover:text-indigo-600 font-medium"
                        >
                          Edit
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleDeleteMemory(m.id)}
                        className="text-slate-400 hover:text-red-500"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Data, Privacy & Feedback */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Account, Data & Feedback</h2>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleExport('json')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold min-h-[40px]"
              >
                <Download className="w-3.5 h-3.5" />
                Export JSON
              </button>
              <button
                type="button"
                onClick={() => void handleExport('csv')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold min-h-[40px]"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </button>
              <button
                type="button"
                onClick={async () => {
                  await deleteAllProgressPhotos(account.uid);
                  setStatusBanner('Deleted all private progress photos.');
                }}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold min-h-[40px]"
              >
                Delete my photos
              </button>
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold min-h-[40px]"
              >
                <LogOut className="w-3.5 h-3.5" />
                Log out
              </button>
            </div>

            <form onSubmit={handleSendFeedback} className="pt-2 border-t border-slate-100 dark:border-slate-800 flex gap-2">
              <input
                type="text"
                value={feedbackText}
                onChange={(e) => setFeedbackText(e.target.value)}
                placeholder="Send app feedback or feature request..."
                className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2 text-xs min-h-[40px]"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold min-h-[40px]"
              >
                <Send className="w-3.5 h-3.5" />
                Send
              </button>
            </form>
            {feedbackSent && <p className="text-xs text-emerald-600">Thank you for your feedback!</p>}

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
              {!confirmDeleteAccount ? (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteAccount(true)}
                  className="text-xs font-semibold text-red-600 hover:underline"
                >
                  Delete my account and all data
                </button>
              ) : (
                <div className="rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 p-3 space-y-2">
                  <p className="text-xs text-red-800 dark:text-red-200">
                    This permanently deletes your profile, logs, photos, and chat history. Continue?
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteAllUserData(account.uid);
                        onAccountDeleted();
                      }}
                      className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold"
                    >
                      Yes, delete everything
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteAccount(false)}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
