import React from 'react';
import {
  Camera,
  CheckCircle2,
  Circle,
  Droplets,
  Dumbbell,
  MessageCircle,
  Newspaper,
  Play,
  Plus,
} from 'lucide-react';
import {
  AppTab,
  BodyProfile,
  CheckInEntry,
  DailyBriefing,
  FoodLog,
  HabitItem,
  WaterLog,
  WorkoutPlan,
} from '../types';
import { getTodayDateKey } from '../utils/nutrition';

interface TodayScreenProps {
  userName: string;
  profile: BodyProfile;
  briefing: DailyBriefing | null;
  workoutPlan: WorkoutPlan | null;
  foodLogs: FoodLog[];
  waterLog: WaterLog;
  habits: HabitItem[];
  todayCheckIn: CheckInEntry | null;
  onNavigate: (tab: AppTab) => void;
  onOpenFoodScanner: () => void;
  onStartWorkout: () => void;
  onOpenDigi: (prompt?: string) => void;
  onAddWater: (ml: number) => void;
  onToggleHabit: (habit: HabitItem) => void;
  onSaveDailyCheckIn: (patch: { energy?: number; sleep?: number; mood?: number }) => void;
  onPlayBriefingAudio: () => void;
}

export const TodayScreen: React.FC<TodayScreenProps> = ({
  userName,
  profile,
  briefing,
  workoutPlan,
  foodLogs,
  waterLog,
  habits,
  todayCheckIn,
  onNavigate,
  onOpenFoodScanner,
  onStartWorkout,
  onOpenDigi,
  onAddWater,
  onToggleHabit,
  onSaveDailyCheckIn,
  onPlayBriefingAudio,
}) => {
  const todayKey = getTodayDateKey();
  const formattedDate = new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });

  const caloriesEaten = foodLogs.reduce((sum, f) => sum + (f.totalCalories || 0), 0);
  const calorieGoal = profile.calorieTarget || 2000;
  const caloriesLeft = Math.max(0, calorieGoal - caloriesEaten);
  const calorieRatio = Math.min(1, caloriesEaten / Math.max(1, calorieGoal));
  const ringCircumference = 2 * Math.PI * 36;

  const waterTarget = waterLog.targetMl || profile.waterTargetMl || 2200;
  const waterPct = Math.min(100, Math.round((waterLog.ml / Math.max(1, waterTarget)) * 100));

  const nextWorkoutDay = workoutPlan?.days?.[0];
  const activeHabits = habits.filter((h) => !h.paused);
  const completedTodayCount = activeHabits.filter((h) => h.completedDates.includes(todayKey)).length;
  const topStreak = activeHabits.reduce((max, h) => Math.max(max, h.streak || 0), 0);

  const isTiredDay =
    (todayCheckIn?.energy !== undefined && todayCheckIn.energy <= 2) ||
    (todayCheckIn?.sleep !== undefined && todayCheckIn.sleep <= 2);

  return (
    <div className="space-y-6">
      {/* Greeting & Quick Add */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {formattedDate} · Top habit streak: {topStreak}d
          </p>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Good day, {userName}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenFoodScanner}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-3.5 py-2 text-xs font-semibold min-h-[44px] whitespace-nowrap"
          >
            <Camera className="w-4 h-4" />
            Scan food
          </button>
          <button
            type="button"
            onClick={() => onAddWater(250)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-3.5 py-2 text-xs font-semibold min-h-[44px] whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5 text-sky-500" />
            250 ml water
          </button>
          <button
            type="button"
            onClick={onStartWorkout}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-3.5 py-2 text-xs font-semibold min-h-[44px] whitespace-nowrap"
          >
            <Dumbbell className="w-4 h-4 text-orange-500" />
            Start workout
          </button>
          <button
            type="button"
            onClick={() => onOpenDigi('Plan my day')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-3.5 py-2 text-xs font-semibold min-h-[44px] whitespace-nowrap"
          >
            <MessageCircle className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            Ask Digi
          </button>
        </div>
      </div>

      {/* Main Grid */}
      <div className="grid lg:grid-cols-12 gap-5">
        {/* Today's Briefing Card */}
        <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                Today’s briefing · {briefing?.length || '2min'}
              </p>
              <h2 className="mt-1 text-lg font-bold text-slate-900 dark:text-white">
                {briefing?.sections?.[0]?.headline || 'Your 2-minute morning digest is ready'}
              </h2>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 line-clamp-2">
                {briefing?.intro ||
                  'Catch up on your selected topics with verified source links and audio playback.'}
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <Newspaper className="w-5 h-5" />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {briefing && (
              <button
                type="button"
                onClick={onPlayBriefingAudio}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 text-xs font-semibold min-h-[44px]"
              >
                <Play className="w-3.5 h-3.5" />
                Play audio
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('briefing')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 px-4 py-2 text-xs font-semibold min-h-[44px]"
            >
              {briefing ? 'Read full briefing' : 'Generate today’s briefing'}
            </button>
          </div>
        </div>

        {/* Calories Goal Ring */}
        <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm flex items-center gap-5">
          {profile.isUnder18 ? (
            <div>
              <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">Balanced fuel</p>
              <h2 className="mt-1 text-lg font-bold text-slate-900 dark:text-white">
                {foodLogs.length} meals logged today
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                Focus on nourishing meals, colorful veggies, and plenty of water.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('food')}
                className="mt-3 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                Open food diary
              </button>
            </div>
          ) : (
            <>
              <svg viewBox="0 0 88 88" className="w-24 h-24 shrink-0" aria-label="Calorie goal ring">
                <circle
                  cx="44"
                  cy="44"
                  r="36"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="8"
                  className="text-slate-100 dark:text-slate-800"
                />
                <circle
                  cx="44"
                  cy="44"
                  r="36"
                  fill="none"
                  stroke="#4F46E5"
                  strokeWidth="8"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringCircumference * (1 - calorieRatio)}
                  strokeLinecap="round"
                  transform="rotate(-90 44 44)"
                />
                <text
                  x="44"
                  y="42"
                  textAnchor="middle"
                  className="fill-slate-900 dark:fill-white text-sm font-bold font-mono"
                >
                  {caloriesLeft}
                </text>
                <text
                  x="44"
                  y="56"
                  textAnchor="middle"
                  className="fill-slate-500 dark:fill-slate-400 text-[9px]"
                >
                  kcal left
                </text>
              </svg>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Nutrition today</p>
                <p className="mt-0.5 text-sm font-bold font-mono text-slate-900 dark:text-white tabular-nums">
                  {calorieGoal} kcal goal · {caloriesEaten} eaten · {caloriesLeft} left
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('food')}
                  className="mt-2.5 inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline min-h-[36px]"
                >
                  Log food or scan plate
                </button>
              </div>
            </>
          )}
        </div>

        {/* Today's Workout */}
        <div className="lg:col-span-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-4">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-semibold text-orange-600 dark:text-orange-400">
                Today’s workout · Week {workoutPlan?.weekNumber || 1}
              </p>
              <h2 className="mt-1 text-lg font-bold text-slate-900 dark:text-white">
                {nextWorkoutDay?.dayName || 'Balanced Movement Session'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {nextWorkoutDay
                  ? `${nextWorkoutDay.exercises.length} exercises · ${nextWorkoutDay.durationMin} min`
                  : 'Quick 15-minute routine ready'}
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-orange-50 dark:bg-orange-950/40 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0">
              <Dumbbell className="w-5 h-5" />
            </div>
          </div>

          {isTiredDay && (
            <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 p-3 text-xs text-amber-900 dark:text-amber-200">
              Low energy or short sleep logged today — feel free to swap for a gentle 10-minute stretch or lighter session.
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onStartWorkout}
              className="rounded-xl bg-orange-500 hover:bg-orange-600 text-white px-4 py-2 text-xs font-semibold min-h-[44px]"
            >
              Start guided workout
            </button>
            <button
              type="button"
              onClick={() => onNavigate('fitness')}
              className="rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 px-4 py-2 text-xs font-semibold min-h-[44px]"
            >
              View plan & library
            </button>
          </div>
        </div>

        {/* Water + Daily Check-in */}
        <div className="lg:col-span-6 space-y-5">
          {/* Water */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Droplets className="w-5 h-5 text-sky-500" />
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">Water tracker</h2>
                  <p className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                    {waterLog.ml} / {waterTarget} ml ({waterPct}%)
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onAddWater(250)}
                  className="px-3 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 text-xs font-semibold min-h-[40px]"
                >
                  +250 ml
                </button>
                <button
                  type="button"
                  onClick={() => onAddWater(500)}
                  className="px-3 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 text-xs font-semibold min-h-[40px]"
                >
                  +500 ml
                </button>
              </div>
            </div>
            <div className="mt-3 h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-sky-500 transition-all duration-200"
                style={{ width: `${waterPct}%` }}
              />
            </div>
          </div>

          {/* 1-tap Daily Check-in */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Quick check-in (1 tap each)
            </h2>
            <div className="mt-3 grid grid-cols-3 gap-3 text-xs">
              {([
                { key: 'energy', label: 'Energy', val: todayCheckIn?.energy },
                { key: 'sleep', label: 'Sleep', val: todayCheckIn?.sleep },
                { key: 'mood', label: 'Mood', val: todayCheckIn?.mood },
              ] as const).map((metric) => (
                <div key={metric.key}>
                  <p className="font-medium text-slate-500 dark:text-slate-400 mb-1.5">{metric.label}</p>
                  <div className="flex gap-1">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => onSaveDailyCheckIn({ [metric.key]: n })}
                        aria-label={`${metric.label} ${n} of 5`}
                        className={`flex-1 py-1.5 rounded-lg font-mono font-semibold text-xs min-h-[36px] transition-colors ${
                          metric.val === n
                            ? 'bg-indigo-600 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Habits checklist */}
        <div className="lg:col-span-12 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Today’s habits</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {completedTodayCount} of {activeHabits.length} checked off today
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('me')}
              className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline min-h-[36px]"
            >
              Manage habits
            </button>
          </div>
          {activeHabits.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-3">
              No active habits yet. Add one inside the Me tab.
            </p>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {activeHabits.map((h) => {
                const done = h.completedDates.includes(todayKey);
                return (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => onToggleHabit(h)}
                    className={`flex items-center justify-between gap-3 rounded-xl border p-3.5 text-left transition-colors min-h-[52px] ${
                      done
                        ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30'
                        : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {done ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                      ) : (
                        <Circle className="w-5 h-5 text-slate-300 dark:text-slate-600 shrink-0" />
                      )}
                      <span className={`text-sm font-medium truncate ${done ? 'line-through text-slate-500' : 'text-slate-800 dark:text-slate-100'}`}>
                        {h.name}
                      </span>
                    </div>
                    <span className="text-xs font-mono text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
                      {h.streak}d
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
