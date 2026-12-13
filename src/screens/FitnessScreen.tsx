import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Award,
  Camera,
  Check,
  ChevronRight,
  Dumbbell,
  Flame,
  Mic,
  MicOff,
  Play,
  RefreshCw,
  Search,
  SkipForward,
  Sparkles,
  Square,
  Timer,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  BarChart,
  Bar,
} from 'recharts';
import {
  BodyProfile,
  CheckInEntry,
  EffortLevel,
  ExerciseLibraryItem,
  FoodLog,
  HabitItem,
  ProgressPhoto,
  WorkoutDay,
  WorkoutLog,
  WorkoutPlan,
} from '../types';
import { EXERCISE_LIBRARY, findSafeExerciseAlternative } from '../utils/exercises';
import { generateWorkoutPlanApi } from '../services/api';
import {
  addCheckIn,
  addWorkoutLog,
  deleteProgressPhoto,
  saveBodyProfile,
  saveProgressPhoto,
  saveWorkoutPlan,
} from '../services/dataService';
import { calculateNutritionTargets, getTodayDateKey } from '../utils/nutrition';

interface FitnessScreenProps {
  userId: string;
  profile: BodyProfile;
  workoutPlan: WorkoutPlan | null;
  workoutLogs: WorkoutLog[];
  checkIns: CheckInEntry[];
  photos: ProgressPhoto[];
  foodLogs: FoodLog[];
  habits: HabitItem[];
  isOnline: boolean;
  initialLaunchGuided?: boolean;
  onPlanUpdated: (plan: WorkoutPlan) => void;
  onProfileUpdated: (profile: BodyProfile) => void;
  onWorkoutLogAdded: (log: WorkoutLog) => void;
  onCheckInAdded: (c: CheckInEntry) => void;
  onPhotosChanged: (photos: ProgressPhoto[]) => void;
  onGuidedStateChange: (active: boolean, currentExercise?: string) => void;
}

const QUICK_ROUTINES: Array<{ title: string; minutes: number; tag: string; ids: string[] }> = [
  { title: '5-Min Desk Stretch', minutes: 5, tag: 'Desk break', ids: ['neck_shoulder_release', 'cat_cow', 'wall_slide'] },
  { title: '10-Min No-Equipment Core', minutes: 10, tag: 'Core', ids: ['dead_bug', 'forearm_plank', 'bird_dog', 'glute_bridge'] },
  { title: '10-Min Beginner Yoga Flow', minutes: 10, tag: 'Yoga', ids: ['cat_cow', 'downward_dog', 'worlds_greatest_stretch', 'childs_pose'] },
  { title: '20-Min Low-Impact HIIT', minutes: 20, tag: 'HIIT', ids: ['step_jacks', 'bodyweight_squat', 'incline_push_up', 'shadow_boxing', 'mountain_climbers'] },
];

function playBeep() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = 660;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.18);
  } catch {
    // ignore audio block
  }
}

export const FitnessScreen: React.FC<FitnessScreenProps> = ({
  userId,
  profile,
  workoutPlan,
  workoutLogs,
  checkIns,
  photos,
  foodLogs,
  habits,
  isOnline,
  initialLaunchGuided = false,
  onPlanUpdated,
  onProfileUpdated,
  onWorkoutLogAdded,
  onCheckInAdded,
  onPhotosChanged,
  onGuidedStateChange,
}) => {
  const [subTab, setSubTab] = useState<'plan' | 'quick' | 'library' | 'progress'>('plan');
  const [selectedDayIdx, setSelectedDayIdx] = useState(0);

  // Library state
  const [searchQuery, setSearchQuery] = useState('');
  const [muscleFilter, setMuscleFilter] = useState('All');
  const [equipFilter, setEquipFilter] = useState('All');
  const [activeExerciseModal, setActiveExerciseModal] = useState<ExerciseLibraryItem | null>(null);

  // Guided Mode state
  const [guidedDay, setGuidedDay] = useState<WorkoutDay | null>(null);
  const [exerciseIdx, setExerciseIdx] = useState(0);
  const [setNum, setSetNum] = useState(1);
  const [repsInput, setRepsInput] = useState(10);
  const [weightInput, setWeightInput] = useState(0);
  const [effortInput, setEffortInput] = useState<EffortLevel>('just_right');
  const [restSeconds, setRestSeconds] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [voiceCuesOn, setVoiceCuesOn] = useState(true);
  const [voiceCmdListening, setVoiceCmdListening] = useState(false);
  const [finishedSummary, setFinishedSummary] = useState<{ durationSec: number; caloriesBurned: number; rating: number } | null>(null);

  // Weekly Check-in state
  const [showWeeklyCheckIn, setShowWeeklyCheckIn] = useState(false);
  const [weeklyWeight, setWeeklyWeight] = useState(profile.weightKg || 70);
  const [weeklyWaist, setWeeklyWaist] = useState(profile.measurements?.waistCm || 0);
  const [weeklyNotes, setWeeklyNotes] = useState('');
  const [adapting, setAdapting] = useState(false);
  const [stepsInput, setStepsInput] = useState(6500);
  const [stepsSavedToast, setStepsSavedToast] = useState('');

  // Shareable report options
  const [hidePhotoWeightInShare, setHidePhotoWeightInShare] = useState(true);
  const [shareMsg, setShareMsg] = useState('');

  const recognitionRef = useRef<unknown>(null);

  useEffect(() => {
    if (initialLaunchGuided && workoutPlan?.days?.[0] && !guidedDay) {
      startGuidedDay(workoutPlan.days[0]);
    }
  }, [initialLaunchGuided]);

  useEffect(() => {
    if (!guidedDay || finishedSummary) return;
    const t = setInterval(() => {
      setElapsedSec((s) => s + 1);
      setRestSeconds((r) => {
        if (r === 1) {
          playBeep();
          if (navigator.vibrate) navigator.vibrate(150);
        }
        return r > 0 ? r - 1 : 0;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [guidedDay, finishedSummary]);

  const currentGuidedEx = guidedDay?.exercises[exerciseIdx];

  useEffect(() => {
    onGuidedStateChange(!!guidedDay, currentGuidedEx?.name);
  }, [guidedDay, currentGuidedEx?.name]);

  const speakCue = (text: string) => {
    if (!voiceCuesOn || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    window.speechSynthesis.speak(u);
  };

  const startGuidedDay = (day: WorkoutDay) => {
    setGuidedDay(day);
    setExerciseIdx(0);
    setSetNum(1);
    setRestSeconds(0);
    setElapsedSec(0);
    setFinishedSummary(null);
    const first = day.exercises[0];
    if (first) {
      setRepsInput(parseInt(first.reps, 10) || 10);
      setWeightInput(first.weightKg || 0);
      speakCue(`Starting ${day.dayName}. First exercise: ${first.name}.`);
    }
  };

  const handleLogSetAndNext = async () => {
    if (!guidedDay || !currentGuidedEx) return;
    const todayKey = getTodayDateKey();
    const log = await addWorkoutLog(
      userId,
      {
        dateKey: todayKey,
        planId: workoutPlan?.id || 'quick',
        dayName: guidedDay.dayName,
        exerciseId: currentGuidedEx.exerciseId,
        exerciseName: currentGuidedEx.name,
        reps: repsInput,
        weightKg: weightInput,
        effort: effortInput,
      },
      isOnline
    );
    onWorkoutLogAdded(log);

    if (setNum < currentGuidedEx.sets) {
      setSetNum((s) => s + 1);
      setRestSeconds(currentGuidedEx.restSec || 45);
      speakCue(`Rest for ${currentGuidedEx.restSec || 45} seconds.`);
    } else if (exerciseIdx < guidedDay.exercises.length - 1) {
      const nextEx = guidedDay.exercises[exerciseIdx + 1];
      setExerciseIdx((i) => i + 1);
      setSetNum(1);
      setRestSeconds(currentGuidedEx.restSec || 45);
      setRepsInput(parseInt(nextEx.reps, 10) || 10);
      speakCue(`Great set. Next up: ${nextEx.name}.`);
    } else {
      const burned = Math.max(40, Math.round((elapsedSec / 60) * 6));
      setFinishedSummary({ durationSec: elapsedSec, caloriesBurned: burned, rating: 4 });
      speakCue('Workout complete! Awesome job.');
    }
  };

  const handleSwapGuidedExercise = () => {
    if (!guidedDay || !currentGuidedEx) return;
    const alt = findSafeExerciseAlternative(
      currentGuidedEx.exerciseId,
      profile.injuries || [],
      profile.equipment
    );
    const updatedExercises = guidedDay.exercises.map((ex, i) =>
      i === exerciseIdx
        ? {
            ...ex,
            exerciseId: alt.id,
            name: alt.name,
            reps: alt.defaultReps,
            restSec: alt.defaultRestSec,
            notes: alt.steps[0],
          }
        : ex
    );
    setGuidedDay({ ...guidedDay, exercises: updatedExercises });
    speakCue(`Swapped to ${alt.name}.`);
  };

  const toggleWorkoutVoiceCommands = () => {
    const SpeechRec = (window as unknown as Record<string, unknown>).SpeechRecognition ||
      (window as unknown as Record<string, unknown>).webkitSpeechRecognition;
    if (!SpeechRec) return;

    if (voiceCmdListening && recognitionRef.current) {
      (recognitionRef.current as { stop: () => void }).stop();
      setVoiceCmdListening(false);
      return;
    }

    const rec = new (SpeechRec as new () => {
      continuous: boolean;
      lang: string;
      onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
      onend: () => void;
      start: () => void;
      stop: () => void;
    })();
    rec.continuous = true;
    rec.lang = 'en-US';
    rec.onresult = (e) => {
      const last = e.results[e.results.length - 1][0].transcript.toLowerCase();
      if (last.includes('next')) void handleLogSetAndNext();
      else if (last.includes('skip')) {
        if (guidedDay && exerciseIdx < guidedDay.exercises.length - 1) {
          setExerciseIdx((i) => i + 1);
          setSetNum(1);
        }
      } else if (last.includes('swap')) handleSwapGuidedExercise();
      else if (last.includes('rest')) setRestSeconds(30);
      else if (last.includes('how many left') && guidedDay) {
        speakCue(`${guidedDay.exercises.length - exerciseIdx} exercises left.`);
      }
    };
    rec.onend = () => setVoiceCmdListening(false);
    recognitionRef.current = rec;
    rec.start();
    setVoiceCmdListening(true);
  };

  const handleFinishRating = async (rating: number) => {
    if (!finishedSummary || !guidedDay) return;
    const todayKey = getTodayDateKey();
    const summaryLog = await addWorkoutLog(
      userId,
      {
        dateKey: todayKey,
        planId: workoutPlan?.id || 'quick',
        dayName: guidedDay.dayName,
        exerciseId: 'session_complete',
        exerciseName: `${guidedDay.dayName} Complete`,
        reps: guidedDay.exercises.length,
        weightKg: 0,
        effort: 'just_right',
        durationSec: finishedSummary.durationSec,
        caloriesBurned: finishedSummary.caloriesBurned,
        rating,
      },
      isOnline
    );
    onWorkoutLogAdded(summaryLog);
    setGuidedDay(null);
    setFinishedSummary(null);
  };

  const handleWeeklyCheckInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdapting(true);
    try {
      const todayKey = getTodayDateKey();
      const recentLogs = workoutLogs.slice(0, 20);
      const easyCount = recentLogs.filter((l) => l.effort === 'too_easy').length;
      const hardCount = recentLogs.filter((l) => l.effort === 'too_hard').length;
      const prevWeek = workoutPlan?.weekNumber || 1;
      const nextWeek = prevWeek + 1;
      const isDeload = nextWeek % 5 === 0 || hardCount >= 4;

      // Progressive overload / calorie micro-adjustment (100-150 kcal)
      const prevWeight = profile.weightKg || weeklyWeight;
      const weightDiff = weeklyWeight - prevWeight;
      let calorieDelta = 0;
      let whatChanged = '';

      if (!profile.isUnder18 && profile.calorieTarget) {
        if (profile.goal === 'lose_fat' && weightDiff >= 0.1) {
          calorieDelta = -100;
          whatChanged = 'Lowered daily target by 100 kcal gently based on weight trend.';
        } else if (profile.goal === 'build_muscle' && weightDiff <= -0.1) {
          calorieDelta = 120;
          whatChanged = 'Added 120 kcal to support recovery and muscle building.';
        } else {
          whatChanged = 'Kept calories steady — progress is right on pace.';
        }
      }

      if (isDeload) {
        whatChanged += ' Scheduled a recovery deload week (-30% volume).';
      } else if (easyCount >= 2) {
        whatChanged += ' Progressed sets/reps slightly because recent sets felt "Too easy".';
      } else if (hardCount >= 2) {
        whatChanged += ' Reduced load slightly because recent sessions felt "Too hard".';
      }

      const targets = calculateNutritionTargets({ ...profile, weightKg: weeklyWeight });
      const updatedProfile: BodyProfile = {
        ...profile,
        weightKg: weeklyWeight,
        measurements: {
          ...(profile.measurements || {}),
          ...(weeklyWaist > 0 ? { waistCm: weeklyWaist } : {}),
        },
        calorieTarget: profile.isUnder18
          ? undefined
          : Math.max(
              profile.sex === 'male' ? 1500 : 1200,
              (profile.calorieTarget || targets.calorieTarget || 1850) + calorieDelta
            ),
        lastCheckInAt: todayKey,
      };
      await saveBodyProfile(userId, updatedProfile);
      onProfileUpdated(updatedProfile);

      const checkIn = await addCheckIn(
        userId,
        {
          dateKey: todayKey,
          type: 'weekly',
          weightKg: weeklyWeight,
          measurements: weeklyWaist > 0 ? { waistCm: weeklyWaist } : undefined,
          notes: weeklyNotes,
          whatChanged: whatChanged.trim(),
        },
        isOnline
      );
      onCheckInAdded(checkIn);

      try {
        const nextPlanRaw = await generateWorkoutPlanApi({
          profile: updatedProfile,
          performanceSummary: `Week ${nextWeek}. Easy logs: ${easyCount}, Hard logs: ${hardCount}. ${whatChanged}`,
          weekNumber: nextWeek,
          isDeload,
        });
        const saved = await saveWorkoutPlan(userId, {
          ...nextPlanRaw,
          id: workoutPlan?.id,
          adaptationNote: whatChanged.trim(),
        });
        onPlanUpdated(saved);
      } catch {
        if (workoutPlan) {
          const saved = await saveWorkoutPlan(userId, {
            ...workoutPlan,
            weekNumber: nextWeek,
            deloadWeek: isDeload,
            adaptationNote: whatChanged.trim(),
          });
          onPlanUpdated(saved);
        }
      }

      setShowWeeklyCheckIn(false);
    } finally {
      setAdapting(false);
    }
  };

  const handleSaveSteps = async () => {
    const log = await addWorkoutLog(
      userId,
      {
        dateKey: getTodayDateKey(),
        exerciseId: 'daily_steps',
        exerciseName: 'Daily Steps',
        reps: 1,
        weightKg: 0,
        effort: 'just_right',
        steps: stepsInput,
      },
      isOnline
    );
    onWorkoutLogAdded(log);
    setStepsSavedToast(`Saved ${stepsInput.toLocaleString()} steps`);
    setTimeout(() => setStepsSavedToast(''), 2500);
  };

  const handleUploadNewPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const compressed = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const maxDim = 720;
          const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(String(reader.result));
            return;
          }
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.72));
        };
        img.src = String(reader.result);
      };
      reader.readAsDataURL(file);
    });
    const saved = await saveProgressPhoto(userId, {
      view: 'front',
      dateKey: getTodayDateKey(),
      imageData: compressed,
      weightKg: profile.weightKg,
      roughEstimateNote: 'Private progress check-in photo.',
    });
    onPhotosChanged([saved, ...photos]);
  };

  const handleDeletePhoto = async (id: string) => {
    await deleteProgressPhoto(userId, id);
    onPhotosChanged(photos.filter((p) => p.id !== id));
  };

  const filteredLibrary = useMemo(() => {
    return EXERCISE_LIBRARY.filter((item) => {
      const matchesQuery = item.name.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesMuscle = muscleFilter === 'All' || item.muscleGroup === muscleFilter;
      const matchesEquip = equipFilter === 'All' || item.equipment === equipFilter;
      return matchesQuery && matchesMuscle && matchesEquip;
    });
  }, [searchQuery, muscleFilter, equipFilter]);

  const weightChartData = useMemo(() => {
    const entries = checkIns
      .filter((c) => c.weightKg)
      .slice()
      .reverse()
      .map((c) => ({ date: c.dateKey.slice(5), weight: c.weightKg }));
    if (entries.length === 0 && profile.weightKg) {
      return [{ date: 'Start', weight: profile.weightKg }];
    }
    return entries;
  }, [checkIns, profile.weightKg]);

  const weeklyWorkoutChartData = useMemo(() => {
    const byDate: Record<string, number> = {};
    workoutLogs.forEach((l) => {
      if (l.exerciseId === 'session_complete') {
        byDate[l.dateKey] = (byDate[l.dateKey] || 0) + 1;
      }
    });
    return Object.entries(byDate)
      .slice(0, 7)
      .reverse()
      .map(([date, sessions]) => ({ date: date.slice(5), sessions }));
  }, [workoutLogs]);

  // Personal bests
  const bestLift = useMemo(() => {
    let top: WorkoutLog | null = null;
    for (const l of workoutLogs) {
      if (l.weightKg > (top?.weightKg || 0)) top = l;
    }
    return top;
  }, [workoutLogs]);

  // Full-screen Guided Workout Mode overlay
  if (guidedDay) {
    const libInfo = EXERCISE_LIBRARY.find((e) => e.id === currentGuidedEx?.exerciseId);
    return (
      <div className="fixed inset-0 z-50 bg-slate-950 text-white flex flex-col justify-between p-4 sm:p-6 overflow-y-auto">
        <div className="max-w-2xl w-full mx-auto space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-400">{guidedDay.dayName}</p>
              <p className="text-xs font-mono text-indigo-400 tabular-nums">
                {Math.floor(elapsedSec / 60)}:{String(elapsedSec % 60).padStart(2, '0')} elapsed · Exercise {exerciseIdx + 1}/{guidedDay.exercises.length}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleWorkoutVoiceCommands}
                aria-label="Toggle hands-free voice commands"
                className={`p-2.5 rounded-xl min-h-[44px] min-w-[44px] flex items-center justify-center ${
                  voiceCmdListening ? 'bg-orange-500 text-white' : 'bg-slate-800 text-slate-300'
                }`}
              >
                {voiceCmdListening ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => setVoiceCuesOn((v) => !v)}
                aria-label="Toggle voice cues"
                className={`p-2.5 rounded-xl min-h-[44px] min-w-[44px] flex items-center justify-center ${
                  voiceCuesOn ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-300'
                }`}
              >
                <Volume2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setGuidedDay(null)}
                aria-label="Exit workout mode"
                className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 min-h-[44px] min-w-[44px] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {finishedSummary ? (
            <div className="rounded-3xl bg-slate-900 border border-slate-800 p-6 sm:p-8 text-center space-y-5">
              <Award className="w-12 h-12 text-emerald-400 mx-auto" />
              <h2 className="text-2xl font-extrabold">Session complete!</h2>
              <p className="text-sm text-slate-300 font-mono tabular-nums">
                Duration: {Math.max(1, Math.round(finishedSummary.durationSec / 60))} min · ~{finishedSummary.caloriesBurned} kcal burned
              </p>
              <div>
                <p className="text-xs text-slate-400 mb-2">How did today’s workout feel?</p>
                <div className="flex justify-center gap-2">
                  {[1, 2, 3, 4, 5].map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => void handleFinishRating(r)}
                      className="h-12 w-12 rounded-xl bg-indigo-600 hover:bg-indigo-500 font-bold text-base"
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : currentGuidedEx ? (
            <div className="rounded-3xl bg-slate-900 border border-slate-800 p-6 space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="text-2xl sm:text-3xl font-extrabold">{currentGuidedEx.name}</h2>
                <span className="font-mono text-sm text-orange-400 font-bold tabular-nums">
                  Set {setNum}/{currentGuidedEx.sets}
                </span>
              </div>

              {/* Animated SVG Exercise Demo */}
              <div className="rounded-2xl bg-slate-800/70 p-4 flex items-center gap-4">
                <svg viewBox="0 0 64 64" className="w-16 h-16 shrink-0 animate-exercise-bob text-indigo-400" aria-hidden="true">
                  <circle cx="32" cy="14" r="7" fill="currentColor" />
                  <path d="M20 26 L44 26 L40 44 L24 44 Z" fill="currentColor" opacity="0.85" />
                  <line x1="25" y1="44" x2="22" y2="58" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
                  <line x1="39" y1="44" x2="42" y2="58" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
                </svg>
                <div className="text-xs text-slate-300 space-y-1">
                  <p className="font-semibold text-white">Target: {currentGuidedEx.reps} reps</p>
                  <p>{libInfo?.steps[0] || currentGuidedEx.notes}</p>
                  <p className="text-slate-400">Stop and see a professional if anything hurts.</p>
                </div>
              </div>

              {restSeconds > 0 && (
                <div className="rounded-2xl bg-indigo-950/60 border border-indigo-700 p-4 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Timer className="w-5 h-5 text-indigo-400" />
                    <span className="font-mono text-xl font-bold tabular-nums">{restSeconds}s rest</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRestSeconds(0)}
                    className="px-3 py-1.5 rounded-lg bg-indigo-600 text-xs font-semibold min-h-[36px]"
                  >
                    Skip rest
                  </button>
                </div>
              )}

              {/* Set logging */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Reps done</label>
                  <input
                    type="number"
                    min={0}
                    value={repsInput}
                    onChange={(e) => setRepsInput(Number(e.target.value))}
                    className="w-full rounded-xl bg-slate-800 border border-slate-700 px-3 py-2.5 text-base font-mono min-h-[44px]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Weight (kg)</label>
                  <input
                    type="number"
                    min={0}
                    step={0.5}
                    value={weightInput}
                    onChange={(e) => setWeightInput(Number(e.target.value))}
                    className="w-full rounded-xl bg-slate-800 border border-slate-700 px-3 py-2.5 text-base font-mono min-h-[44px]"
                  />
                </div>
              </div>

              <div>
                <p className="text-xs text-slate-400 mb-1.5">How did this set feel?</p>
                <div className="grid grid-cols-3 gap-2">
                  {([
                    { id: 'too_easy', label: 'Too easy' },
                    { id: 'just_right', label: 'Just right' },
                    { id: 'too_hard', label: 'Too hard' },
                  ] as const).map((eff) => (
                    <button
                      key={eff.id}
                      type="button"
                      onClick={() => setEffortInput(eff.id)}
                      className={`py-2.5 rounded-xl text-xs font-semibold border min-h-[44px] ${
                        effortInput === eff.id
                          ? 'bg-indigo-600 border-indigo-500 text-white'
                          : 'bg-slate-800 border-slate-700 text-slate-300'
                      }`}
                    >
                      {eff.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-2">
                <button
                  type="button"
                  onClick={handleSwapGuidedExercise}
                  className="px-4 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold min-h-[48px]"
                >
                  Swap safe alt
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (exerciseIdx < guidedDay.exercises.length - 1) {
                      setExerciseIdx((i) => i + 1);
                      setSetNum(1);
                    } else {
                      setFinishedSummary({
                        durationSec: elapsedSec,
                        caloriesBurned: Math.max(30, Math.round((elapsedSec / 60) * 5)),
                        rating: 3,
                      });
                    }
                  }}
                  className="inline-flex items-center gap-1 px-4 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold min-h-[48px]"
                >
                  <SkipForward className="w-4 h-4" />
                  Skip
                </button>
                <button
                  type="button"
                  onClick={() => void handleLogSetAndNext()}
                  className="flex-1 py-3 rounded-xl bg-orange-500 hover:bg-orange-600 text-white font-bold text-sm min-h-[48px]"
                >
                  Log set & Next
                </button>
              </div>
              {voiceCmdListening && (
                <p className="text-[11px] text-orange-300">
                  Listening for: "next", "skip", "swap", "rest 30 seconds", "how many left?"
                </p>
              )}
            </div>
          ) : null}
        </div>
      </div>
    );
  }

  const activeDay = workoutPlan?.days?.[selectedDayIdx] || workoutPlan?.days?.[0];

  return (
    <div className="space-y-6">
      {/* Header & Sub-tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">Adaptive Fitness</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Week {workoutPlan?.weekNumber || 1} {workoutPlan?.deloadWeek ? '· Recovery Deload' : ''} · {profile.level}
          </p>
        </div>

        <div className="flex flex-wrap gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
          {([
            { id: 'plan', label: 'My Plan' },
            { id: 'quick', label: 'Quick 5-20m' },
            { id: 'library', label: 'Exercises (64)' },
            { id: 'progress', label: 'Charts & Photos' },
          ] as const).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold min-h-[38px] ${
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

      {/* MY PLAN */}
      {subTab === 'plan' && (
        <div className="space-y-5">
          {workoutPlan && (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">{workoutPlan.title}</h2>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                    <strong>Why chosen:</strong> {workoutPlan.whyChosen}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowWeeklyCheckIn(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 text-xs font-semibold min-h-[44px]"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Weekly check-in & adapt
                </button>
              </div>
              {workoutPlan.adaptationNote && (
                <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 p-3 text-xs text-emerald-800 dark:text-emerald-200">
                  <strong>What changed & why:</strong> {workoutPlan.adaptationNote}
                </div>
              )}
            </div>
          )}

          {/* Day switcher */}
          {workoutPlan && workoutPlan.days.length > 0 && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {workoutPlan.days.map((d, idx) => (
                <button
                  key={d.dayIndex}
                  type="button"
                  onClick={() => setSelectedDayIdx(idx)}
                  className={`px-4 py-2.5 rounded-xl border text-xs font-semibold whitespace-nowrap min-h-[44px] ${
                    selectedDayIdx === idx
                      ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                  }`}
                >
                  {d.dayName}
                </button>
              ))}
            </div>
          )}

          {activeDay && (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">{activeDay.dayName}</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {activeDay.focus} · {activeDay.durationMin} min
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => startGuidedDay({
                      ...activeDay,
                      dayName: `${activeDay.dayName} (10m Mini)`,
                      durationMin: 10,
                      exercises: activeDay.exercises.slice(0, 2),
                    })}
                    className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold min-h-[44px]"
                  >
                    10-min mini option
                  </button>
                  <button
                    type="button"
                    onClick={() => startGuidedDay(activeDay)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-semibold min-h-[44px]"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Start guided mode
                  </button>
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3 text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-200">Warm-up: </span>
                <span className="text-slate-600 dark:text-slate-300">{activeDay.warmUp.join(' · ')}</span>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {activeDay.exercises.map((ex, i) => (
                  <div key={`${ex.exerciseId}_${i}`} className="py-3 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">{ex.name}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        {ex.sets} sets × {ex.reps} · {ex.restSec}s rest
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{ex.notes}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const lib = EXERCISE_LIBRARY.find((l) => l.id === ex.exerciseId || l.name === ex.name);
                        if (lib) setActiveExerciseModal(lib);
                      }}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium min-h-[36px] shrink-0"
                    >
                      Form
                    </button>
                  </div>
                ))}
              </div>

              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3 text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-200">Cool-down: </span>
                <span className="text-slate-600 dark:text-slate-300">{activeDay.coolDown.join(' · ')}</span>
              </div>
            </div>
          )}

          {/* Steps & Cardio manual entry */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Daily steps & cardio</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">Log your daily steps toward your 8,000+ step goal</p>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={0}
                step={500}
                value={stepsInput}
                onChange={(e) => setStepsInput(Number(e.target.value))}
                className="w-28 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm font-mono min-h-[44px]"
              />
              <button
                type="button"
                onClick={() => void handleSaveSteps()}
                className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold min-h-[44px]"
              >
                Save steps
              </button>
            </div>
            {stepsSavedToast && <p className="w-full text-xs text-emerald-600">{stepsSavedToast}</p>}
          </div>
        </div>
      )}

      {/* QUICK WORKOUTS */}
      {subTab === 'quick' && (
        <div className="grid sm:grid-cols-2 gap-4">
          {QUICK_ROUTINES.map((qr) => {
            const exercises = qr.ids
              .map((id) => EXERCISE_LIBRARY.find((e) => e.id === id)!)
              .filter(Boolean);
            return (
              <div
                key={qr.title}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm flex flex-col justify-between gap-4"
              >
                <div>
                  <p className="text-xs font-semibold text-orange-600 dark:text-orange-400">
                    {qr.tag} · {qr.minutes} min · No equipment
                  </p>
                  <h3 className="mt-1 text-lg font-bold text-slate-900 dark:text-white">{qr.title}</h3>
                  <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                    {exercises.map((e) => e.name).join(' · ')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    startGuidedDay({
                      dayIndex: 0,
                      dayName: qr.title,
                      focus: qr.tag,
                      durationMin: qr.minutes,
                      warmUp: ['1 min easy breathing & shoulder rolls'],
                      exercises: exercises.map((e) => ({
                        exerciseId: e.id,
                        name: e.name,
                        sets: 2,
                        reps: e.defaultReps,
                        restSec: e.defaultRestSec,
                        notes: e.steps[0],
                      })),
                      coolDown: ['30s calm stretch'],
                    })
                  }
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white py-2.5 text-xs font-semibold min-h-[44px]"
                >
                  <Play className="w-3.5 h-3.5" />
                  Start {qr.minutes}-min session
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* EXERCISE LIBRARY (64) */}
      {subTab === 'library' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search 64 exercises..."
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-10 pr-3.5 py-2.5 text-sm min-h-[44px]"
              />
            </div>
            <select
              value={muscleFilter}
              onChange={(e) => setMuscleFilter(e.target.value)}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm min-h-[44px]"
            >
              {['All', 'Chest', 'Back', 'Legs', 'Shoulders', 'Arms', 'Core', 'Cardio', 'Mobility'].map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
            <select
              value={equipFilter}
              onChange={(e) => setEquipFilter(e.target.value)}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm min-h-[44px]"
            >
              {['All', 'none', 'dumbbells', 'bands', 'gym'].map((eq) => (
                <option key={eq} value={eq}>
                  {eq === 'All' ? 'All equipment' : eq}
                </option>
              ))}
            </select>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {filteredLibrary.map((ex) => (
              <button
                key={ex.id}
                type="button"
                onClick={() => setActiveExerciseModal(ex)}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 text-left hover:border-indigo-500 transition-colors flex items-center justify-between gap-3"
              >
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {ex.muscleGroup} · {ex.equipment} · {ex.difficulty}
                  </p>
                  <h3 className="mt-1 text-sm font-bold text-slate-900 dark:text-white">{ex.name}</h3>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* PROGRESS CHARTS & PHOTOS */}
      {subTab === 'progress' && (
        <div className="space-y-6">
          <div className="grid sm:grid-cols-3 gap-4">
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Logged sets</p>
              <p className="mt-1 text-2xl font-extrabold font-mono text-slate-900 dark:text-white tabular-nums">
                {workoutLogs.length}
              </p>
            </div>
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Personal best weight</p>
              <p className="mt-1 text-lg font-bold text-indigo-600 dark:text-indigo-400">
                {bestLift ? `${bestLift.exerciseName} (${bestLift.weightKg} kg)` : 'Log sets to track PBs'}
              </p>
            </div>
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Habit completion</p>
              <p className="mt-1 text-2xl font-extrabold font-mono text-emerald-600 dark:text-emerald-400 tabular-nums">
                {habits.filter((h) => h.completedDates.includes(getTodayDateKey())).length}/{habits.length}
              </p>
            </div>
          </div>

          {/* Charts */}
          <div className="grid lg:grid-cols-2 gap-5">
            {!profile.isUnder18 && (
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-4">Weight trend (kg)</h3>
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={weightChartData}>
                      <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                      <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                      <YAxis domain={['auto', 'auto']} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Line type="monotone" dataKey="weight" stroke="#4F46E5" strokeWidth={2.5} dot={{ r: 4 }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-4">Workouts completed</h3>
              <div className="h-56">
                {weeklyWorkoutChartData.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-slate-500">
                    Complete a workout to see your consistency bars here.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={weeklyWorkoutChartData}>
                      <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                      <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="sessions" fill="#F97316" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>
          </div>

          {/* Private Progress Photos */}
          {!profile.isUnder18 && (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Private progress photos</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Visible only to you. Side-by-side comparison over time.
                  </p>
                </div>
                <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 text-white px-4 py-2 text-xs font-semibold min-h-[40px]">
                  <Camera className="w-3.5 h-3.5" />
                  Add check-in photo
                  <input type="file" accept="image/*" className="sr-only" onChange={(e) => void handleUploadNewPhoto(e)} />
                </label>
              </div>

              {photos.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  No progress photos saved yet. Adding one is completely optional.
                </p>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                  {photos.map((p) => (
                    <div key={p.id} className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-50 dark:bg-slate-800/50">
                      <img src={p.imageData} alt={`${p.view} ${p.dateKey}`} className="h-44 w-full object-cover" />
                      <div className="p-2.5 flex items-center justify-between text-xs">
                        <div>
                          <p className="font-semibold capitalize">{p.view}</p>
                          <p className="text-slate-500 font-mono">{p.dateKey}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleDeletePhoto(p.id)}
                          aria-label="Delete photo"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-500"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Shareable weekly report (hides photos & weight by default) */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Shareable weekly report</h3>
              <label className="mt-1 inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={hidePhotoWeightInShare}
                  onChange={(e) => setHidePhotoWeightInShare(e.target.checked)}
                />
                Hide photos and body weight (recommended)
              </label>
            </div>
            <button
              type="button"
              onClick={async () => {
                const summary = `Ultimate Health Weekly Summary: ${workoutLogs.filter((l) => l.exerciseId === 'session_complete').length} workouts completed, ${foodLogs.length} meals logged${!hidePhotoWeightInShare && profile.weightKg ? `, weight ${profile.weightKg} kg` : ''}.`;
                await navigator.clipboard.writeText(summary);
                setShareMsg('Copied privacy-safe weekly summary!');
                setTimeout(() => setShareMsg(''), 2500);
              }}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold min-h-[40px]"
            >
              Copy weekly report
            </button>
            {shareMsg && <p className="w-full text-xs text-emerald-600">{shareMsg}</p>}
          </div>
        </div>
      )}

      {/* Exercise Detail Modal */}
      {activeExerciseModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xl space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs text-indigo-600 dark:text-indigo-400 font-semibold">
                  {activeExerciseModal.muscleGroup} · {activeExerciseModal.equipment}
                </p>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">{activeExerciseModal.name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveExerciseModal(null)}
                aria-label="Close"
                className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[40px] min-w-[40px] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">Step-by-step form</h4>
              <ol className="list-decimal pl-5 space-y-1 text-sm text-slate-600 dark:text-slate-300">
                {activeExerciseModal.steps.map((s, idx) => (
                  <li key={idx}>{s}</li>
                ))}
              </ol>
            </div>

            <div>
              <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">Common mistakes</h4>
              <ul className="list-disc pl-5 space-y-1 text-xs text-slate-600 dark:text-slate-400">
                {activeExerciseModal.commonMistakes.map((m, idx) => (
                  <li key={idx}>{m}</li>
                ))}
              </ul>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800 p-3">
                <p className="font-semibold text-slate-700 dark:text-slate-200">Easier version</p>
                <p className="mt-1 text-slate-600 dark:text-slate-400">{activeExerciseModal.easierVersion}</p>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800 p-3">
                <p className="font-semibold text-slate-700 dark:text-slate-200">Harder version</p>
                <p className="mt-1 text-slate-600 dark:text-slate-400">{activeExerciseModal.harderVersion}</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Weekly Check-In Modal */}
      {showWeeklyCheckIn && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleWeeklyCheckInSubmit}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">Weekly Check-In</h3>
              <button type="button" onClick={() => setShowWeeklyCheckIn(false)} className="p-2">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Share your current weight and how training felt. Ultimate Health gently updates your next week’s plan and nutrition targets.
            </p>
            {!profile.isUnder18 && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Current weight (kg)</label>
                  <input
                    type="number"
                    step={0.1}
                    value={weeklyWeight}
                    onChange={(e) => setWeeklyWeight(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Waist (cm, optional)</label>
                  <input
                    type="number"
                    value={weeklyWaist || ''}
                    onChange={(e) => setWeeklyWaist(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold mb-1">Notes (fatigue, soreness, schedule)</label>
              <textarea
                rows={2}
                value={weeklyNotes}
                onChange={(e) => setWeeklyNotes(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={adapting}
              className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold min-h-[44px]"
            >
              {adapting ? 'Adapting plan...' : 'Update & generate next week'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
